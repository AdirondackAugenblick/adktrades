import {createMarketplace} from './marketplace-api.mjs';
const $=id=>document.getElementById(id), config={url:"https://ewwsigropmkvpfuowcvd.supabase.co",key:"sb_publishable_XGHDur_nZfUYOjtFinOipw_ph9xmpz0"};
let db,api,member=null,identity=null,edit=null,draftId=null,ownOffset=0,boardOffset=0,epoch=0,busy=false,categories=new Map(),boardSeq=0;
const status=m=>{$("notice").textContent=m};
const read=({data,error})=>{if(error)throw Error(error.message);return data};
function el(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e}
function resetEditor(){edit=null;draftId=null;HTMLFormElement.prototype.reset.call($("jobForm"));$("editorTitle").textContent="Create a job draft";$("save").textContent="Save draft";}
function clearPrivate(){bookingSection.hidden=true;bookingList.replaceChildren();moreBookings.hidden=true;bookingOffset=0;epoch++;member=null;identity=null;resetEditor();$("own").replaceChildren();$("board").replaceChildren();$("customer").hidden=true;$("contractor").hidden=true;$("signout").hidden=true;}
function fill(id,values,all){const select=$(id),old=select.value;select.replaceChildren();if(all)select.add(new Option("All",""));for(const [value,label] of values)select.add(new Option(label,value));if([...select.options].some(o=>o.value===old))select.value=old;}
async function catalog(){const [c,t]=await Promise.all([db.from("trade_categories").select("slug,label").order("label"),db.from("service_towns").select("name").order("name")]);categories=new Map([["everyday-help","Small jobs & everyday help"],...read(c).map(r=>[r.slug,r.slug==="snow"?"Driveway plowing & snow removal":r.label])]);const towns=read(t).map(r=>[r.name,r.name]);fill("category",categories,false);fill("filterCategory",categories,true);fill("town",towns,false);fill("filterTown",towns,true);}
function button(label,fn){const b=el("button",label);b.type="button";b.onclick=()=>run(fn);return b;}
const money=c=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(c/100);
let bookingOffset=0;
const bookingSection=el("section"), bookingList=el("div"), moreBookings=el("button","More bookings");
bookingSection.className="panel";bookingSection.hidden=true;moreBookings.type="button";moreBookings.hidden=true;
bookingSection.append(el("h2","My bookings"),el("p","Manage accepted work and scheduling here. Appointment times use your device’s local time zone."),bookingList,moreBookings);
document.querySelector("main").append(bookingSection);
moreBookings.onclick=()=>run(()=>loadBookings(true));
const bookingLabels={accepted:"Awaiting appointment",proposed:"Appointment proposed",scheduled:"Appointment confirmed",work_done:"Awaiting customer confirmation",completed:"Completed",cancelled:"Cancelled"};
const dateText=s=>new Date(s).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"});
function bookingCard(b){
 const item=el("article"), isCustomer=b.customer_id===identity;item.className="job";
 item.append(el("h3",b.job_title+" · "+money(b.amount_cents)),el("p",b.scope),el("p",(isCustomer?"Customer":"Contractor")+" · "+(bookingLabels[b.status]||b.status)));
 if(b.starts_at)item.append(el("p",dateText(b.starts_at)+" – "+dateText(b.ends_at)));
 const actions=el("div");actions.className="actions";
 const change=async(next,dates)=>{const e=epoch;await api.bookingAction(b,next,dates);if(e!==epoch)return;await loadBookings();if(next==="cancelled"){if(member?.can_request)await loadOwn();if(member?.can_browse_jobs)await loadBoard();}status("Booking updated.");};
 if(["accepted","proposed","scheduled"].includes(b.status)){
  const form=el("form"),start=el("input"),duration=el("input"),sl=el("label","Appointment start (local time)"),dl=el("label","Duration in minutes"),submit=el("button","Propose appointment");
  form.hidden=true;start.type="datetime-local";start.required=true;duration.type="number";duration.min=15;duration.max=1440;duration.step=15;duration.required=true;duration.value=b.starts_at?String(Math.round((new Date(b.ends_at)-new Date(b.starts_at))/60000)):"60";if(b.starts_at){const d=new Date(b.starts_at);start.value=new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16);}
  sl.append(start);dl.append(duration);submit.type="submit";submit.className="primary";form.append(sl,dl,submit);
  actions.append(button(b.status==="accepted"?"Propose time":"Suggest another time",async()=>{form.hidden=!form.hidden;}));
  form.onsubmit=e=>{e.preventDefault();run(async()=>{if(b.status==="scheduled"&&!confirm("Proposing a new time releases the existing confirmed appointment until the new time is confirmed. Continue?"))return;await change("proposed",{start:start.value,minutes:duration.value});});};
  if(b.status==="proposed"&&b.proposed_by!==identity)actions.append(button("Confirm proposed time",()=>change("scheduled")));
  if(b.status==="scheduled"&&!isCustomer)actions.append(button("Mark work finished",async()=>{if(confirm("Mark this work finished for customer review?"))await change("work_done");}));
  actions.append(button("Cancel booking",async()=>{if(confirm("Cancel this booking? The original job returns to draft for the customer; the booking history remains."))await change("cancelled");}));
  item.append(actions,form);
 }else if(b.status==="work_done"){
  if(isCustomer)actions.append(button("Confirm completion",async()=>{if(confirm("Confirm this work is complete? The accepted booking will remain in your history."))await change("completed");}));
  else actions.append(button("Correct completion status",()=>change("scheduled")));
  item.append(actions);
 }
 return item;
}
async function loadBookings(append=false){const e=epoch;if(!append)bookingOffset=0;const rows=await api.bookings({offset:bookingOffset});if(e!==epoch)return;if(!append)bookingList.replaceChildren();for(const b of rows)bookingList.append(bookingCard(b));if(!append&&!rows.length)bookingList.append(el("p","No accepted bookings yet."));bookingOffset+=rows.length;moreBookings.hidden=rows.length<50;bookingSection.hidden=false;}
function estimatePanel(article,row,owner){
 const area=el("div");area.hidden=true;
 const trigger=button(owner?"Review estimates":"My estimate",async()=>{
  if(!area.hidden){if(area.querySelector("form")&&!confirm("Close this estimate form? Unsaved changes will be lost."))return;area.hidden=true;return;}
  const e=epoch;
  if(owner){
   const quotes=await api.estimatesForJob(row.id);if(e!==epoch||!article.isConnected)return;
   area.replaceChildren();
   if(!quotes.length)area.append(el("p","No estimates yet."));
   for(const q of quotes){const item=el("section");item.className="job";item.append(el("h3",money(q.amount_cents)),el("p",q.scope),el("p",q.status==="withdrawn"?"Withdrawn":q.job_revision!==row.revision?"Needs revision — request has changed":row.status!=="open"?"Request is not open":"Submitted"));if(row.status==="open"&&q.status==="submitted"&&q.job_revision===row.revision)item.append(button("Accept estimate",async()=>{if(!confirm("Accept "+money(q.amount_cents)+" for this scope? No payment is collected by the pilot."))return;const current=epoch;await api.acceptEstimate(q);if(current!==epoch)return;await loadOwn();if(member?.can_browse_jobs)await loadBoard();await loadBookings();status("Estimate accepted. Arrange an appointment in My bookings.");}));area.append(item);}
   if(quotes.length===100)area.append(el("p","Showing the latest 100 estimates."));
  }else{
   let q=await api.myEstimate(row.id);if(e!==epoch||!article.isConnected)return;
   area.replaceChildren();const form=el("form"), price=el("input"),scope=el("textarea"),priceLabel=el("label","Estimate total (USD)"),scopeLabel=el("label","Work included (no personal details)"),save=el("button",q?.status==="submitted"?"Save revised estimate":"Submit estimate"),note=el("p");
   price.type="number";price.min="0.01";price.max="1000000";price.step="0.01";price.required=true;price.inputMode="decimal";price.value=q?(q.amount_cents/100).toFixed(2):"";
   scope.required=true;scope.maxLength=2000;scope.rows=4;scope.value=q?.scope||"";priceLabel.append(price);scopeLabel.append(scope);save.type="submit";save.className="primary";note.textContent=q?.job_revision!==row.revision&&q?"The request changed. Review its current details before resubmitting.":q?.status==="withdrawn"?"Previously withdrawn; you can resubmit.":"Your estimate is private to you and the requesting customer.";
   const actions=el("div");actions.className="actions";actions.append(save);
   const withdraw=button("Withdraw estimate",async()=>{if(!q||!confirm("Withdraw this estimate? You can resubmit while the job remains open."))return;await api.withdrawEstimate(q);if(e!==epoch||!article.isConnected)return;area.replaceChildren(el("p","Estimate withdrawn. Reopen My estimate to resubmit."));status("Estimate withdrawn.");});withdraw.hidden=q?.status!=="submitted";actions.append(withdraw);
   form.append(note,priceLabel,scopeLabel,actions);area.append(form);
   form.onsubmit=ev=>{ev.preventDefault();run(async()=>{const updated=await api.saveEstimate(row,q,{amount:price.value,scope:scope.value});if(e!==epoch||!article.isConnected)return;q=updated;save.textContent="Save revised estimate";withdraw.hidden=false;note.textContent="Estimate submitted. You can revise or withdraw it.";status("Estimate saved.");});};
  }
  area.hidden=false;
 });
 article.append(trigger,area);
}
function card(row,owner){const article=el("article");article.className="job";article.append(el("h3",(categories.get(row.category)||row.category)+" · "+row.town),el("p",row.description),el("p","Timing: "+row.timing+" · Budget: "+row.budget_band+" · "+row.status));if(owner&&row.status!=="assigned"){const actions=el("div");actions.className="actions";actions.append(button("Edit",async()=>{if(edit||draftId||$("description").value.trim()){if(!confirm("Replace the current unfinished form with this saved request?"))return;}edit=row;draftId=null;$("category").value=row.category;$("town").value=row.town;$("description").value=row.description;$("timing").value=row.timing;$("budget").value=row.budget_band;$("editorTitle").textContent="Edit request";$("save").textContent="Save changes";$("jobForm").scrollIntoView({block:"start"});}));for(const [label,next] of row.status==="open"?[["Return to draft","draft"],["Cancel request","cancelled"]]:[["Publish to pilot board","open"]])actions.append(button(label,async()=>{if(next==="open"&&!confirm("Publish this description to approved pilot contractors? Make sure it contains no personal information."))return;if(next==="cancelled"&&!confirm("Cancel this request? You can reopen it later."))return;await api.setStatus(row.id,row.revision,next);await loadOwn();if(member?.can_browse_jobs)await loadBoard();status("Request updated.");}));article.append(actions);}estimatePanel(article,row,owner);return article;
async function loadOwn(append=false){const e=epoch;if(!append)ownOffset=0;const rows=await api.ownJobs({offset:ownOffset,limit:50});if(e!==epoch)return;if(!append)$("own").replaceChildren();for(const r of rows)$("own").append(card(r,true));if(!append&&!rows.length)$("own").append(el("p","No requests yet."));ownOffset+=rows.length;$("moreOwn").hidden=rows.length<50;}
async function loadBoard(append=false){const e=epoch,s=++boardSeq;if(!append)boardOffset=0;const rows=await api.board({town:$("filterTown").value,category:$("filterCategory").value,offset:boardOffset,limit:50});if(e!==epoch||s!==boardSeq)return;if(!append)$("board").replaceChildren();for(const r of rows)$("board").append(card(r,false));if(!append&&!rows.length)$("board").append(el("p","No matching open jobs."));boardOffset+=rows.length;$("moreBoard").hidden=rows.length<50;}
async function connect(){const e=++epoch;const response=await db.auth.getUser();if(e!==epoch)return;if(response.error){if(response.error.name==="AuthSessionMissingError"){clearPrivate();$("signin").hidden=false;status("Sign in with an existing approved account.");return;}throw Error("Could not verify session. Reconnect and try again; no sign-out was requested.");}const user=response.data?.user;if(!user||user.is_anonymous||!user.email_confirmed_at){clearPrivate();$("signin").hidden=false;status("A verified existing account is required.");return;}if(identity&&identity!==user.id){clearPrivate();return connect();}identity=user.id;$("signin").hidden=true;$("signout").hidden=false;const m=read(await db.from("marketplace_pilot_members").select("can_request,can_browse_jobs").eq("user_id",identity).maybeSingle());if(e!==epoch)return;member=m;if(!m?.can_request){$("customer").hidden=true;$("own").replaceChildren();resetEditor();}if(!m?.can_browse_jobs){$("contractor").hidden=true;$("board").replaceChildren();}if(!m?.can_request&&!m?.can_browse_jobs){bookingSection.hidden=true;bookingList.replaceChildren();status("This account is not enrolled in the closed pilot.");return;}await catalog();if(e!==epoch)return;$("customer").hidden=!m.can_request;$("contractor").hidden=!m.can_browse_jobs;if(m.can_request)await loadOwn();if(m.can_browse_jobs)await loadBoard();if(e===epoch)await loadBookings();if(e===epoch)status("Connected to the closed pilot.");}
async function run(fn){if(busy)return;busy=true;try{await fn();}catch(e){status(e.message||"Unable to complete request. Your form remains on screen.");}finally{busy=false;}}
$("refresh").onclick=()=>run(connect);
$("signin").onsubmit=e=>{e.preventDefault();run(async()=>{read(await db.auth.signInWithOtp({email:$("email").value.trim(),options:{shouldCreateUser:false,emailRedirectTo:location.origin+location.pathname}}));status("If this existing account can sign in, check your email.");});};
$("signout").onclick=()=>run(async()=>{read(await db.auth.signOut());clearPrivate();$("signin").hidden=false;status("Signed out.");});
$("reset").onclick=()=>{if((edit||draftId||$("description").value.trim())&&!confirm("Discard unsaved form changes?"))return;resetEditor();};
$("jobForm").onsubmit=e=>{e.preventDefault();run(async()=>{const currentEpoch=epoch;const input={category:$("category").value,town:$("town").value,description:$("description").value,timing:$("timing").value,budget_band:$("budget").value};if(edit)await api.edit(edit.id,edit.revision,input);else{draftId=draftId||crypto.randomUUID();await api.createDraft(draftId,input);}if(currentEpoch!==epoch)return;resetEditor();await loadOwn();if(member?.can_browse_jobs)await loadBoard();status("Request saved.");});};
$("filterTown").onchange=$("filterCategory").onchange=()=>run(()=>loadBoard());$("moreOwn").onclick=()=>run(()=>loadOwn(true));$("moreBoard").onclick=()=>run(()=>loadBoard(true));
try{const {createClient}=await import("https://esm.sh/@supabase/supabase-js@2.49.4");db=createClient(config.url,config.key);api=createMarketplace(db);db.auth.onAuthStateChange((event,session)=>{if(event==="SIGNED_OUT"){clearPrivate();$("signin").hidden=false;status("Signed out.");}else if(event==="SIGNED_IN"&&session?.user?.id!==identity)setTimeout(()=>run(connect),0);});await run(connect);}catch(e){status("Marketplace connection unavailable. Please refresh later.");}
