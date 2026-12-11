import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {calculateEstimate,invoiceBalance} from '../dev/estimate-invoice.mjs';

const js=readFileSync(new URL('../public/my-business.js',import.meta.url),'utf8');
const html=readFileSync(new URL('../public/my-business.html',import.meta.url),'utf8');
new vm.Script(js); // parse the complete browser script without running DOM code
const context=vm.createContext({});
const boundary=js.indexOf('const $=id=>document.getElementById(id);');
assert.ok(boundary>0);
vm.runInContext(js.slice(0,boundary),context);
const {parseValue,matchesRecord,changeRecord,validateBackup,mergeBackup,monthlySummary,validateDraft,draftConflict,qbCashCSV,taxWorksheet}=context;
const id='9afc52e4-b8e4-4e85-b3a2-0d292bb66101';
const row={id,date:'2026-12-11',type:'expense',category:'Fuel',value:3500,method:'Cash',note:'Plowing'};
const ledger={enabled:true,rows:[row],history:[]};
const backup={format:'adktrades-ledger',version:1,ledger};
test('browser DOM contract',()=>{for(const m of js.matchAll(/\$\("([^"]+)"\)/g))assert.ok(html.includes('id="'+m[1]+'"'),m[1]);});
test('cent parsing',()=>{assert.equal(parseValue('35.50'),3550);for(const bad of ['0','-1','1e3','1.001'])assert.throws(()=>parseValue(bad));});
test('search and filtering',()=>{assert.equal(matchesRecord(row,{query:'fuel $35.00'}),true);assert.equal(matchesRecord(row,{type:'income'}),false);assert.equal(matchesRecord(row,{month:'12'}),true);});
test('edit, remove, restore and retained history',()=>{const a=changeRecord(ledger,id,{...row,value:4000},'Edited','2026-12-11T20:00:00Z');const b=changeRecord(a,id,null,'Removed','2026-12-11T20:01:00Z');const c=changeRecord(b,id,b.history[1].before,'Restored','2026-12-11T20:02:00Z');assert.equal(c.rows[0].value,4000);assert.equal(c.history[0].before.value,3500);assert.equal(c.history.length,3);});
test('valid backup and no overlapping imports',()=>{assert.equal(validateBackup(backup).rows[0].value,3500);assert.throws(()=>validateBackup({...backup,ledger:{...ledger,rows:[row,row]}}));assert.throws(()=>mergeBackup(ledger,ledger));assert.equal(mergeBackup({enabled:false,rows:[],history:[]},ledger).rows.length,1);});
test('monthly and annual export scope',()=>{assert.equal(monthlySummary([row,{...row,date:'2025-12-11'}],'2026')[11].expense,3500);assert.match(qbCashCSV([row],'2026'),/-35\.00/);assert.match(taxWorksheet([row],'2026'),/35\.00/);});
test('partial draft and stale record conflict',()=>{const d={version:1,id,type:'expense',date:row.date,amount:'40.',category:'Fuel',method:'Cash',note:'',editing:true,original:JSON.stringify(row)};assert.equal(validateDraft(d).amount,'40.');assert.equal(draftConflict(d,[row]),false);assert.equal(draftConflict(d,[{...row,value:4000}]),true);});
test('estimate exact-cent arithmetic and invoice balances',()=>{const a=calculateEstimate({lines:[{description:'Labor',quantityHundredths:150,unitCents:10001,taxable:true}],taxBasisPoints:800});assert.equal(a.totalCents,16202);assert.equal(invoiceBalance({totalCents:10000,payments:[{id:'p',amountCents:2500}]}).balanceCents,7500);assert.throws(()=>invoiceBalance({totalCents:100,payments:[{id:'p',amountCents:100},{id:'p',amountCents:100}]}));});
