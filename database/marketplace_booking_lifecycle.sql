create extension if not exists btree_gist with schema extensions;
set local search_path = public, extensions;
alter table public.marketplace_jobs drop constraint marketplace_jobs_status_check;
alter table public.marketplace_jobs add constraint marketplace_jobs_status_check check(status in ('draft','open','cancelled','assigned'));
create table public.marketplace_bookings(
 id uuid primary key default gen_random_uuid(),
 job_id uuid not null references public.marketplace_jobs(id) on delete restrict,
 estimate_id uuid not null references public.marketplace_estimates(id) on delete restrict,
 estimate_revision integer not null check(estimate_revision>0),
 customer_id uuid not null references auth.users(id) on delete restrict,
 contractor_id uuid not null references auth.users(id) on delete restrict,
 amount_cents integer not null,
 scope text not null,
 job_title text not null,
 town text not null,
 status text not null default 'accepted' check(status in ('accepted','proposed','scheduled','work_done','completed','cancelled')),
 starts_at timestamptz,
 ends_at timestamptz,
 proposed_by uuid,
 revision integer not null default 1,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(customer_id<>contractor_id),
 check((starts_at is null and ends_at is null) or (ends_at>starts_at and ends_at-starts_at<=interval '24 hours')),
 exclude using gist(contractor_id with =, tstzrange(starts_at,ends_at,'[)') with &&) where(status='scheduled')
);
create unique index marketplace_one_active_booking on public.marketplace_bookings(job_id) where status<>'cancelled';
create index marketplace_booking_customer on public.marketplace_bookings(customer_id);
create index marketplace_booking_contractor on public.marketplace_bookings(contractor_id);
alter table public.marketplace_bookings enable row level security;
revoke all on public.marketplace_bookings from public,anon,authenticated;
grant select on public.marketplace_bookings to authenticated;
grant insert(id,estimate_id,estimate_revision) on public.marketplace_bookings to authenticated;
grant update(status,starts_at,ends_at) on public.marketplace_bookings to authenticated;
create policy booking_read on public.marketplace_bookings for select to authenticated using (
 exists(select 1 from public.marketplace_pilot_members m where m.user_id=(select auth.uid()) and ((m.can_request and customer_id=m.user_id) or (m.can_browse_jobs and contractor_id=m.user_id)))
);
create policy booking_insert on public.marketplace_bookings for insert to authenticated with check(customer_id=(select auth.uid()) and exists(select 1 from public.marketplace_pilot_members m where m.user_id=(select auth.uid()) and m.can_request));
create policy booking_update on public.marketplace_bookings for update to authenticated using (
 exists(select 1 from public.marketplace_pilot_members m where m.user_id=(select auth.uid()) and ((m.can_request and customer_id=m.user_id) or (m.can_browse_jobs and contractor_id=m.user_id)))
) with check (
 exists(select 1 from public.marketplace_pilot_members m where m.user_id=(select auth.uid()) and ((m.can_request and customer_id=m.user_id) or (m.can_browse_jobs and contractor_id=m.user_id)))
);
create function marketplace_internal.booking_validate() returns trigger language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); q public.marketplace_estimates%rowtype; j public.marketplace_jobs%rowtype;
begin
 if u is null then raise exception 'Sign in required'; end if;
 if TG_OP='INSERT' then
   select * into q from public.marketplace_estimates where id=new.estimate_id for update;
   if not found then raise exception 'Estimate unavailable'; end if;
   select * into j from public.marketplace_jobs where id=q.job_id for update;
   if not found or j.owner_id<>u or j.status<>'open' or not exists(select 1 from public.marketplace_pilot_members where user_id=u and can_request) then raise exception 'Request unavailable'; end if;
   if q.status<>'submitted' or q.revision<>new.estimate_revision or q.job_revision<>j.revision or not exists(select 1 from public.marketplace_pilot_members where user_id=q.contractor_id and can_browse_jobs) then raise exception 'Estimate changed or unavailable'; end if;
   new.job_id=j.id; new.customer_id=u; new.contractor_id=q.contractor_id; new.amount_cents=q.amount_cents; new.scope=q.scope; new.job_title=j.category||' · '||j.town; new.town=j.town;
   new.status='accepted'; new.starts_at=null; new.ends_at=null; new.proposed_by=null;
   return new;
 end if;
 if not exists(select 1 from public.marketplace_pilot_members m where m.user_id=u and ((u=old.customer_id and m.can_request) or (u=old.contractor_id and m.can_browse_jobs))) then raise exception 'Booking participant required'; end if;
 if old.status in ('completed','cancelled') then raise exception 'Booking closed'; end if;
 if new.status='proposed' and old.status in ('accepted','proposed','scheduled') then
   if new.starts_at is null or new.ends_at is null or new.starts_at<=now() or new.ends_at<=new.starts_at or new.ends_at-new.starts_at>interval '24 hours' then raise exception 'Choose a future time and valid duration'; end if;
   new.proposed_by=u;
 elsif new.status='scheduled' and old.status='proposed' and old.proposed_by<>u then
   if old.starts_at<=now() or new.starts_at is distinct from old.starts_at or new.ends_at is distinct from old.ends_at then raise exception 'Confirm the proposed time or propose another'; end if;
 elsif new.status='work_done' and old.status='scheduled' and u=old.contractor_id then null;
 elsif new.status='scheduled' and old.status='work_done' and u=old.contractor_id then null;
 elsif new.status='completed' and old.status='work_done' and u=old.customer_id then null;
 elsif new.status='cancelled' and old.status in ('accepted','proposed','scheduled') then null;
 else raise exception 'Invalid booking action'; end if;
 if new.status<>'proposed' and (new.starts_at is distinct from old.starts_at or new.ends_at is distinct from old.ends_at) then raise exception 'Propose schedule changes separately'; end if;
 new.revision=old.revision+1; new.updated_at=now(); return new;
end $$;
revoke all on function marketplace_internal.booking_validate() from public,anon,authenticated;
create trigger booking_validate before insert or update on public.marketplace_bookings for each row execute function marketplace_internal.booking_validate();
create function marketplace_internal.booking_sync_job() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if TG_OP='INSERT' then update public.marketplace_jobs set status='assigned' where id=new.job_id;
 elsif new.status='cancelled' and old.status<>'cancelled' then update public.marketplace_jobs set status='draft' where id=new.job_id;
 end if;
 return new;
end $$;
revoke all on function marketplace_internal.booking_sync_job() from public,anon,authenticated;
create trigger booking_sync_job after insert or update on public.marketplace_bookings for each row execute function marketplace_internal.booking_sync_job();
create function marketplace_internal.job_booking_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare active boolean;
begin
 select exists(select 1 from public.marketplace_bookings b where b.job_id=new.id and b.status<>'cancelled') into active;
 if active and (new.status<>'assigned' or row(new.category,new.town,new.description,new.timing,new.budget_band) is distinct from row(old.category,old.town,old.description,old.timing,old.budget_band)) then raise exception 'Accepted work must be managed in the booking'; end if;
 if new.status='assigned' and not active then raise exception 'Accept an estimate first'; end if;
 return new;
end $$;
revoke all on function marketplace_internal.job_booking_guard() from public,anon,authenticated;
create trigger job_booking_guard before update on public.marketplace_jobs for each row execute function marketplace_internal.job_booking_guard();
create or replace function marketplace_internal.validate_estimate() returns trigger language plpgsql security definer set search_path='' as $$
declare j public.marketplace_jobs%rowtype;
begin
 if auth.uid() is null or new.contractor_id<>auth.uid() or not exists(select 1 from public.marketplace_pilot_members m where m.user_id=auth.uid() and m.can_browse_jobs) then raise exception 'Contractor pilot access required'; end if;
 select * into j from public.marketplace_jobs where id=new.job_id for share;
 if not found or j.owner_id=auth.uid() then raise exception 'Job unavailable'; end if;
 if TG_OP='UPDATE' then
   if new.id<>old.id or new.job_id<>old.job_id or new.contractor_id<>old.contractor_id or new.created_at<>old.created_at then raise exception 'Estimate identity cannot change'; end if;
   if exists(select 1 from public.marketplace_bookings b where b.estimate_id=old.id and b.status<>'cancelled') then raise exception 'Accepted estimate is recorded in the booking'; end if;
   new.revision=old.revision+1; new.updated_at=now();
   if new.status='withdrawn' then
     if new.amount_cents<>old.amount_cents or new.scope<>old.scope or new.job_revision<>old.job_revision then raise exception 'Withdraw separately from revising estimate'; end if;
     return new;
   end if;
 end if;
 if j.status<>'open' then raise exception 'Job is unavailable for estimates'; end if;
 if new.job_revision<>j.revision then raise exception 'Request changed; review the latest job details'; end if;
 return new;
end $$;
