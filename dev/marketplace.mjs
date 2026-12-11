// Development-only adapter. No public registration, real customer submissions, or notifications.
// Job descriptions are visible to approved pilot contractors when open. Do not enter personal details.
// Use existing provider sessions, not repeated interactive sign-in. Database RLS is authoritative.
export function createMarketplace(db){
 const cols="id,owner_id,category,town,description,timing,budget_band,status,revision,created_at,updated_at";
 const read=({data,error})=>{if(error)throw Error(error.message||"Request failed.");return data};
 const uuid=id=>{if(typeof id!=="string"||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))throw Error("Invalid request ID.");return id;};
 const fields=input=>{const category=String(input.category||"").trim(),town=String(input.town||"").trim(),description=String(input.description||"").trim(),timing=input.timing||"flexible",budget_band=input.budget_band||"open";if(!category||category.length>80||!town||town.length>100||!description||description.length>1000||!["flexible","soon","week","month","recurring"].includes(timing)||!["open","under100","100-500","500-1000","1000-5000","over5000"].includes(budget_band))throw Error("Check the request details.");return {category,town,description,timing,budget_band};};
 async function access(flag){const user=read(await db.auth.getUser())?.user;if(!user||user.is_anonymous||!user.email_confirmed_at)throw Error("A verified account is required.");const member=read(await db.from("marketplace_pilot_members").select("can_request,can_browse_jobs").eq("user_id",user.id).maybeSingle());if(!member?.[flag])throw Error("Marketplace pilot access is not enabled for this account.");return user;}
 async function update(id,revision,patch){uuid(id);if(!Number.isSafeInteger(revision)||revision<1)throw Error("Refresh the request before editing.");const user=await access("can_request");const result=read(await db.from("marketplace_jobs").update(patch).eq("id",id).eq("owner_id",user.id).eq("revision",revision).select(cols));if(result?.length!==1)throw Error("Request changed or is unavailable. Refresh and review your edits.");return result[0];}
 function limitPage(offset,limit){if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error("Invalid page.");}
 return {
  async createDraft(id,input){uuid(id);const record=fields(input);await access("can_request");return read(await db.from("marketplace_jobs").insert({id,...record}).select(cols).single());},
  async ownJobs({offset=0,limit=50}={}){limitPage(offset,limit);const user=await access("can_request");return read(await db.from("marketplace_jobs").select(cols).eq("owner_id",user.id).order("updated_at",{ascending:false}).order("id").range(offset,offset+limit-1));},
  async edit(id,revision,input){return update(id,revision,fields(input));},
  async setStatus(id,revision,status){if(!["draft","open","cancelled"].includes(status))throw Error("Invalid status.");return update(id,revision,{status});},
  async board({town="",category="",offset=0,limit=50}={}){limitPage(offset,limit);await access("can_browse_jobs");let q=db.from("marketplace_jobs").select("id,category,town,description,timing,budget_band,status,revision,created_at,updated_at").eq("status","open");if(town)q=q.eq("town",town);if(category)q=q.eq("category",category);return read(await q.order("created_at",{ascending:false}).order("id").range(offset,offset+limit-1));}
 };
}
