"use strict";
const $=id=>document.getElementById(id);
function formatRequest(data){return [data.service+" — "+data.town,data.description,"Timing: "+data.timing,"Budget: "+data.budget].join("\n\n");}
const form=$("requestForm");
function updateSmallTask(){const info=$("smallTaskInfo");if(info)info.hidden=$("service").value!=="Small jobs & everyday help";}
if(new URLSearchParams(location.search).get("service")==="small"&&Array.from($("service").options).some(o=>o.value==="Small jobs & everyday help"))$("service").value="Small jobs & everyday help";
$("service").addEventListener("change",updateSmallTask);updateSmallTask();
document.querySelectorAll(".task-example").forEach(button=>button.addEventListener("click",()=>{const field=$("description"),task=button.dataset.task,existing=field.value.trim();if(!existing){field.value=task+".";}else if(!existing.split("\n").includes(task+".")){const next=existing+"\n"+task+".";if(next.length>field.maxLength){field.setCustomValidity("Your description is full. Edit it before adding another task.");field.reportValidity();return;}field.value=next;}field.setCustomValidity("");field.focus();}));
$("otherTask")?.addEventListener("click",()=>{$("description").focus();$("description").scrollIntoView({block:"center"});});
form.addEventListener("submit",e=>{e.preventDefault();const description=$("description").value.trim();if(!description){$("description").setCustomValidity("Describe the work.");$("description").reportValidity();return;}const data={service:$("service").value,town:$("town").value,description,timing:$("timing").value,budget:$("budget").value};$("summary").textContent=formatRequest(data);$("project").hidden=false;$("project").scrollIntoView({block:"start"});});
$("description").addEventListener("input",()=>{$("description").setCustomValidity("");});
$("example").addEventListener("click",()=>{$("service").selectedIndex=1;updateSmallTask();$("town").value="Elizabethtown";$("description").value="Plow a two-car driveway after snowfall. Looking for recurring service this winter.";$("description").setCustomValidity("");$("timing").value="Recurring service";$("budget").value="Open to estimates";});
$("edit").addEventListener("click",()=>{$("project").hidden=true;$("request").scrollIntoView({block:"start"});$("service").focus();});
$("discard").addEventListener("click",()=>{form.reset();updateSmallTask();$("description").setCustomValidity("");$("summary").textContent="";$("project").hidden=true;$("request").scrollIntoView({block:"start"});});
