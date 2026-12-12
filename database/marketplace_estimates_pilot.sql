create table public.marketplace_estimates (
 id uuid primary key default gen_random_uuid(),
 job_id uuid not null references public.marketplace_jobs(id) on delete restrict,
 contractor_id uuid not null default auth.uid() references auth.users(id) on delete restrict,
 job_revision integer not null check(job_revision>0),
 amount_cents integer not null check(amount_cents between 1 and 100000000),
 scope text not null check(length(btrim(scope)) between 1 and 2000),
 status text not null default 'submitted' check(status in ('submitted','withdrawn')),
 revision integer not null default 1 check(revision>0),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 unique(job_id,contractor_id)
);
alter table public.marketplace_estimates enable row level security;
revoke all on public.marketplace_estimates from public, anon, authenticated;
grant select on public.marketplace_estimates to authenticated;
grant insert(id,job_id,job_revision,amount_cents,scope) on public.marketplace_estimates to authenticated;
grant update(job_revision,amount_cents,scope,status) on public.marketplace_estimates to authenticated;
create index marketplace_estimates_contractor_idx on public.marketplace_estimates(contractor_id);
create policy estimate_contractor_read on public.marketplace_estimates for select to authenticated using (
 contractor_id=(select auth.uid()) and exists(select 1 from public.marketplace_pilot_members m where m.user_id=(select auth.uid()) and m.can_browse_jobs)
);
create policy estimate_customer_read on public.marketplace_estimates for select to authenticated using (
 exists(select 1 from public.marketplace_jobs j where j.id=job_id and j.owner_id=(select auth.uid()))
 and exists(select 1 from public.marketplace_pilot_members m where m.user_id=(select auth.uid()) and m.can_request)
);
create policy estimate_contractor_insert on public.marketplace_estimates for insert to authenticated with check (
 contractor_id=(select auth.uid()) and status='submitted' and exists(select 1 from public.marketplace_pilot_members m where m.user_id=(select auth.uid()) and m.can_browse_jobs)
);
create policy estimate_contractor_update on public.marketplace_estimates for update to authenticated using (
 contractor_id=(select auth.uid()) and exists(select 1 from public.marketplace_pilot_members m where m.user_id=(select auth.uid()) and m.can_browse_jobs)
) with check (
 contractor_id=(select auth.uid()) and exists(select 1 from public.marketplace_pilot_members m where m.user_id=(select auth.uid()) and m.can_browse_jobs)
);
create function marketplace_internal.validate_estimate() returns trigger language plpgsql security definer set search_path='' as $$
declare j public.marketplace_jobs%rowtype;
begin
 if auth.uid() is null or new.contractor_id<>auth.uid() or not exists(select 1 from public.marketplace_pilot_members m where m.user_id=auth.uid() and m.can_browse_jobs) then raise exception 'Contractor pilot access required'; end if;
 if TG_OP='UPDATE' then
   if new.id<>old.id or new.job_id<>old.job_id or new.contractor_id<>old.contractor_id or new.created_at<>old.created_at then raise exception 'Estimate identity cannot change'; end if;
   new.revision=old.revision+1;
   new.updated_at=now();
   if new.status='withdrawn' then
     if new.amount_cents<>old.amount_cents or new.scope<>old.scope or new.job_revision<>old.job_revision then raise exception 'Withdraw separately from revising estimate'; end if;
     return new;
   end if;
 end if;
 select * into j from public.marketplace_jobs where id=new.job_id for share;
 if not found or j.owner_id=auth.uid() or j.status<>'open' then raise exception 'Job is unavailable for estimates'; end if;
 if new.job_revision<>j.revision then raise exception 'Request changed; review the latest job details'; end if;
 return new;
end $$;
revoke all on function marketplace_internal.validate_estimate() from public, anon, authenticated;
create trigger marketplace_estimate_validation before insert or update on public.marketplace_estimates for each row execute function marketplace_internal.validate_estimate();
