// Development-only adapter. Requires an injected Supabase client; do not enable real-data collection before end-to-end tests.
export function createCloudLedger(db){
 const fields="id,owner_id,entry_date,kind,amount_cents,miles_hundredths,category,payment_method,note,revision,voided,created_at,updated_at";
 const check=({data,error})=>{if(error)throw new Error(error.message||"Cloud request failed");return data};
 async function owner(){
  const user=check(await db.auth.getUser())?.user;
  if(!user?.id)throw Error("Sign in to continue.");
  const assurance=check(await db.auth.mfa.getAuthenticatorAssuranceLevel());
  if(assurance?.currentLevel!=="aal2")throw Error("Complete two-step verification to continue.");
  return user.id;
 }
 function payload(row){
  if(!["income","expense","mileage"].includes(row.type)||!Number.isSafeInteger(row.value)||row.value<=0||row.value>999999999)throw Error("Invalid record type or amount.");
  if(!/^\d{4}-\d{2}-\d{2}$/.test(row.date)||typeof row.category!=="string"||!row.category.trim())throw Error("Enter a date and category.");
  if(row.type==="mileage"&&!String(row.note??"").trim())throw Error("Enter the business purpose.");
  if(row.type!=="mileage"&&!["Cash","Check","Card","Bank transfer","Other"].includes(row.method))throw Error("Choose a payment method.");
  return {entry_date:row.date,kind:row.type,amount_cents:row.type==="mileage"?null:row.value,miles_hundredths:row.type==="mileage"?row.value:null,category:row.category,payment_method:row.type==="mileage"?null:row.method,note:String(row.note??"")};
 }
 const map=r=>({id:r.id,date:r.entry_date,type:r.kind,value:Number(r.kind==="mileage"?r.miles_hundredths:r.amount_cents),category:r.category,method:r.payment_method??"",note:r.note,revision:r.revision,voided:r.voided});
 function reasonText(reason){if(typeof reason!=="string"||!reason.trim()||reason.trim().length>300)throw Error("Enter a correction reason (1–300 characters).");return reason.trim();}
 async function modify(id,revision,changes,reason){
  if(!id||!Number.isSafeInteger(revision)||revision<1)throw Error("Refresh the record before changing it.");
  const correction_reason=reasonText(reason),uid=await owner();
  const rows=check(await db.from("business_ledger_entries").update({...changes,correction_reason}).eq("owner_id",uid).eq("id",id).eq("revision",revision).eq("voided",false).select(fields));
  if(rows?.length!==1)throw Error("Record changed or is unavailable. Refresh before retrying.");
  return map(rows[0]);
 }
 return {
  async preference(){const uid=await owner();const r=check(await db.from("business_bookkeeping_preferences").select("enabled").eq("owner_id",uid).maybeSingle());return r?.enabled===true;},
  async setPreference(enabled){if(typeof enabled!=="boolean")throw Error("Choose a bookkeeping preference.");const uid=await owner();const existing=check(await db.from("business_bookkeeping_preferences").select("enabled").eq("owner_id",uid).maybeSingle());const result=existing?await db.from("business_bookkeeping_preferences").update({enabled}).eq("owner_id",uid).select("enabled").single():await db.from("business_bookkeeping_preferences").insert({owner_id:uid,enabled}).select("enabled").single();return check(result).enabled;},
  async listPage({year,offset=0,limit=100,includeVoided=false}){if(!Number.isInteger(year)||year<1900||year>2200||!Number.isSafeInteger(offset)||offset<0||!Number.isInteger(limit)||limit<1||limit>200)throw Error("Invalid page or year.");const uid=await owner();let q=db.from("business_ledger_entries").select(fields).eq("owner_id",uid).gte("entry_date",year+"-01-01").lte("entry_date",year+"-12-31");if(!includeVoided)q=q.eq("voided",false);return check(await q.order("entry_date",{ascending:false}).order("id",{ascending:true}).range(offset,offset+limit-1)).map(map);},
  async add(row){const values=payload(row),uid=await owner();if(!row.id||!/^[0-9a-f-]{36}$/i.test(row.id))throw Error("A stable record ID is required.");return map(check(await db.from("business_ledger_entries").insert({...values,id:row.id,owner_id:uid}).select(fields).single()));},
  async correct(row,reason){return modify(row.id,row.revision,payload(row),reason);},
  async void(id,revision,reason){return modify(id,revision,{voided:true},reason);},
  async history(id){const uid=await owner();return check(await db.from("business_ledger_history").select("revision,changed_at,reason,previous_record,revised_record").eq("owner_id",uid).eq("entry_id",id).order("revision",{ascending:false}).limit(200));}
 };
}
