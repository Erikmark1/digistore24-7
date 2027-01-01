import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveApi,requestWaitlist,initialize,readLink,matchingStatus} from '../dmo-waitlist.mjs';

const origin='https://deploy-preview-100--digistore24-7.netlify.app';
const api='https://digital-marketing-os-test.onrender.com';
const html=readFileSync(new URL('../digital-marketing-os.html',import.meta.url),'utf8');

test('existing public page preserves prices, map, canonical and language controls',()=>{
 assert.match(html,/9,99 €/);assert.match(html,/€9\.99/);assert.match(html,/19,99 €/);assert.match(html,/€19\.99\/month/);
 assert.match(html,/Avamise sihtkuupäev on 5\. jaanuar 2027/);assert.match(html,/target launch date is 5 January 2027/);
 assert.match(html,/alates 5\. veebruarist 2027: 19,99 €/);assert.match(html,/from 5 February 2027: €19\.99/);
 assert.match(html,/5\. jaanuarist kuni 4\. veebruarini registreerunud/);assert.match(html,/register from 5 January through 4 February/);
 assert.match(html,/id="world"/);assert.match(html,/data-lang="et"/);assert.match(html,/data-lang="en"/);
 assert.match(html,/href="https:\/\/digistore247\.shop\/digital-marketing-os\.html"/);
 assert.match(html,/id="waitlist-form" method="post" hidden/);
 assert.match(html,/name="privacy_consent" type="checkbox" required disabled/);
 assert.match(html,/data-release="preview"/);
});
test('test and production origins are strictly separated',()=>{
 assert.equal(resolveApi(origin),api);
 assert.equal(resolveApi('https://digistore247.shop'),null);
 assert.equal(resolveApi('https://digistore247.shop','production'),null);
 for(const host of ['https://digistore24-7.netlify.app','https://deploy-preview-100--digistore24-7.netlify.app.evil.com','https://other.example'])assert.equal(resolveApi(host,'production'),null);
});
test('request does not transmit credentials or follow redirects',async()=>{
 const payload={name:'QA',email:'synthetic@example.test',privacy_consent:true,launch_notifications:false,language:'et'};
 assert.deepEqual(await requestWaitlist(api,'join',payload,async(url,o)=>{
  assert.equal(url,api+'/api/waitlist/join');assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.equal(o.method,'POST');
  assert.deepEqual(JSON.parse(o.body),payload);return {ok:true,json:async()=>({accepted:true})};
 }),{accepted:true});
});
function page({host=origin,hash='',language='et',release='preview'}={}){
 const nodes=Object.fromEntries(['dmo-waitlist','waitlist-email-fallback','waitlist-form','waitlist-confirm','waitlist-status','waitlist-test-note','waitlist-email-label','waitlist-consent-label','waitlist-privacy','waitlist-submit','waitlist-name-label','waitlist-notifications-label','waitlist-delete-form','waitlist-delete-panel','waitlist-delete-title','waitlist-delete-help','waitlist-delete-email-label','waitlist-delete-submit'].map(id=>[id,{hidden:true,disabled:true,textContent:'',addEventListener(key,fn){this[key]=fn;}}]));
 const fields={name:{value:'QA'},email:{value:'synthetic@example.test'},privacy_consent:{checked:true},launch_notifications:{checked:false}};
 nodes['dmo-waitlist'].dataset={release};
 nodes['waitlist-email-fallback'].hidden=false;
 Object.assign(nodes['waitlist-form'],{elements:Object.assign(Object.values(fields),{namedItem:key=>fields[key]}),reportValidity:()=>true,reset(){fields.email.value='';}});
 Object.assign(nodes['waitlist-delete-form'],{elements:Object.assign([fields.email],{namedItem:key=>fields[key]}),reportValidity:()=>true,reset(){fields.email.value='';}});
 const listeners={},content={};
 const doc={documentElement:{lang:language},getElementById:id=>nodes[id],addEventListener:(key,fn)=>listeners[key]=fn,querySelector:key=>content[key]??(content[key]={textContent:''})};
 const win={location:{origin:host,hash,pathname:'/digital-marketing-os.html',search:'?lang='+language},history:{replaceState(){win.location.hash='';}}};
 return {nodes,doc,win,listeners,content};
}
const ready={enabled:true,actions_enabled:true,page_path:'/digital-marketing-os.html',currency:'EUR',early_price_cents:999,standard_price_cents:1999,consent_version:'prelaunch-2026-12-24-v1',cutoff:'2027-02-04T22:00:00+00:00'};
const response=data=>({ok:true,json:async()=>data});
test('production preview code never calls backend; form remains hidden',async()=>{
 const p=page({host:'https://digistore247.shop'});await initialize(p.doc,p.win,()=>assert.fail('network call'));assert.equal(p.nodes['waitlist-form'].hidden,true);
});
test('preview origin with non-preview or missing release never contacts backend',async()=>{
 for(const release of ['production','', 'unknown']){
  const p=page({release,hash:'#waitlist-confirm?token='+'x'.repeat(43)});
  await initialize(p.doc,p.win,()=>assert.fail('network call'));
  assert.equal(p.nodes['waitlist-form'].hidden,true);
  assert.equal(p.nodes['waitlist-confirm'].hidden,true);
  assert.equal(p.nodes['waitlist-delete-panel'].hidden,true);
  assert.equal(p.win.location.hash,'');
 }
});
test('status accepts only GET and state-changing operations require a JSON POST',async()=>{
 for(const [operation,body] of [['status',{}],['join',undefined],['confirm',undefined],['unsubscribe',null],['delete-request',[]],['delete-confirm','token']]){
  await assert.rejects(requestWaitlist(api,operation,body,()=>assert.fail('network call')),/unavailable/);
 }
});
test('closed or wrong-route backend never enables form',async()=>{
 for(const data of [{enabled:false},{enabled:true,page_path:'/prelaunch-preview.html'}]){
  const p=page();await initialize(p.doc,p.win,async()=>response(data));assert.equal(p.nodes['waitlist-form'].hidden,true);
 }
});
test('open backend enables form with accurate bilingual status and consent',async()=>{
 const p=page();const calls=[];await initialize(p.doc,p.win,async(url,o)=>{calls.push([url,o]);return response(url.endsWith('status')?ready:{accepted:true});});
 assert.equal(p.nodes['waitlist-form'].hidden,false);
 p.doc.documentElement.lang='en';p.listeners['dmo-language-change']();
 assert.match(p.content['[data-i="launchNote"]'].textContent,/€9\.99/);
 await p.nodes['waitlist-form'].submit({preventDefault(){}});
 assert.deepEqual(JSON.parse(calls[1][1].body),{name:'QA',email:'synthetic@example.test',language:'en',privacy_consent:true,launch_notifications:false});assert.match(p.nodes['waitlist-status'].textContent,/confirmation email/);
 assert.equal(p.nodes['waitlist-form'].elements.namedItem('email').value,'');
});
test('confirmation requires explicit click and clears fragment',async()=>{
 const token='x'.repeat(43),p=page({hash:'#waitlist-confirm?token='+token});const calls=[];
 await initialize(p.doc,p.win,async(url,o)=>{calls.push([url,o]);return response(url.endsWith('status')?ready:{confirmed:true});});
 assert.equal(p.win.location.hash,'');assert.equal(calls.length,1);assert.equal(p.nodes['waitlist-form'].hidden,true);assert.equal(p.nodes['waitlist-confirm'].hidden,false);
 await p.nodes['waitlist-confirm'].click();assert.deepEqual(JSON.parse(calls[1][1].body),{token});assert.equal(p.nodes['waitlist-confirm'].hidden,true);assert.match(p.nodes['waitlist-status'].textContent,/Liitumine kinnitatud/);
});

test('wrong price or consent version closes all forms',async()=>{
 for(const data of [{...ready,early_price_cents:990},{...ready,consent_version:'old'},{...ready,actions_enabled:false}]){
  const p=page();await initialize(p.doc,p.win,async()=>response(data));
  assert.equal(p.nodes['waitlist-form'].hidden,true);assert.equal(p.nodes['waitlist-delete-panel'].hidden,true);
 }
});
test('existing links remain usable after the signup cutoff',async()=>{
 const p=page({hash:'#waitlist-unsubscribe?token='+'x'.repeat(43)}),calls=[];
 await initialize(p.doc,p.win,async(url,o)=>{calls.push([url,o]);return response(url.endsWith('status')?{...ready,enabled:false}:{accepted:true});});
 assert.equal(p.nodes['waitlist-form'].hidden,true);assert.equal(p.nodes['waitlist-confirm'].hidden,false);assert.equal(calls.length,1);
 await p.nodes['waitlist-confirm'].click();assert.equal(calls[1][0],api+'/api/waitlist/unsubscribe');
});
test('verified deletion uses separate explicit actions, never automatic POST',async()=>{
 const p=page(),calls=[];
 await initialize(p.doc,p.win,async(url,o)=>{calls.push([url,o]);return response(url.endsWith('status')?ready:{accepted:true});});
 assert.equal(p.nodes['waitlist-delete-panel'].hidden,false);
 await p.nodes['waitlist-delete-form'].submit({preventDefault(){}});
 assert.equal(calls[1][0],api+'/api/waitlist/delete-request');assert.deepEqual(JSON.parse(calls[1][1].body),{email:'synthetic@example.test'});
 const token='1.1234567890.'+'a'.repeat(64),q=page({hash:'#waitlist-delete?token='+token}),requests=[];
 await initialize(q.doc,q.win,async(url,o)=>{requests.push([url,o]);return response(url.endsWith('status')?{...ready,enabled:false}:{deleted:true});});
 assert.equal(requests.length,1);await q.nodes['waitlist-confirm'].click();assert.equal(requests[1][0],api+'/api/waitlist/delete-confirm');
 assert.deepEqual(JSON.parse(requests[1][1].body),{token});
});
test('invalid fragments are rejected',()=>{
 assert.equal(readLink('#waitlist-confirm?token=short'),null);
 assert.equal(readLink('#waitlist-delete?token='+'a'.repeat(43)),null);
 assert.equal(matchingStatus(ready),true);
});

test('QA status exposes only explicit token action, never signup or deletion requests',async()=>{
 const qa={...ready,enabled:false,actions_enabled:false,qa_actions_enabled:true},p=page(),calls=[];
 await initialize(p.doc,p.win,async(url,o)=>{calls.push([url,o]);return response(qa);});
 assert.equal(p.nodes['waitlist-form'].hidden,true);assert.equal(p.nodes['waitlist-delete-panel'].hidden,true);
 await p.nodes['waitlist-delete-form'].submit({preventDefault(){}});assert.equal(calls.length,1);
 const token='x'.repeat(43),q=page({hash:'#waitlist-confirm?token='+token}),requests=[];
 await initialize(q.doc,q.win,async(url,o)=>{requests.push([url,o]);return response(url.endsWith('status')?qa:{confirmed:true});});
 assert.equal(q.nodes['waitlist-form'].hidden,true);assert.equal(q.nodes['waitlist-confirm'].hidden,false);assert.equal(requests.length,1);
 await q.nodes['waitlist-confirm'].click();assert.equal(requests[1][0],api+'/api/waitlist/confirm');
 assert.equal(q.nodes['waitlist-delete-panel'].hidden,true);
});

test('standard pricing closes signup even with a stale open status and keeps privacy actions',async()=>{
 const p=page();
 await initialize(p.doc,p.win,async()=>response(ready));
 assert.equal(p.nodes['waitlist-form'].hidden,false);
 p.doc.documentElement.dataset={offerPhase:'standard'};
 p.listeners['dmo-offer-change']();
 assert.equal(p.nodes['waitlist-form'].hidden,true);
 assert.equal(p.nodes['waitlist-delete-panel'].hidden,false);
 assert.match(p.nodes['waitlist-status'].textContent,/suletud/);
});

test('approved cutoff is required for new joins but existing token actions remain available',async()=>{
 for(const cutoff of [undefined,'2027-01-25T00:00:00Z','2027-02-04T22:00:01Z']){
  const p=page();await initialize(p.doc,p.win,async()=>response({...ready,cutoff}));
  assert.equal(p.nodes['waitlist-form'].hidden,true);assert.equal(p.nodes['waitlist-delete-panel'].hidden,false);
 }
 const p=page();await initialize(p.doc,p.win,async()=>response({...ready,cutoff:'2027-02-04T22:00:00Z'}));assert.equal(p.nodes['waitlist-form'].hidden,false);
});
test('public email fallback remains visible with no API and isolated preview hides it',async()=>{
 const p=page({host:'https://digistore247.shop'});await initialize(p.doc,p.win,()=>assert.fail('network call'));assert.equal(p.nodes['dmo-waitlist'].hidden,true);assert.equal(p.nodes['waitlist-email-fallback'].hidden,false);
 const q=page();await initialize(q.doc,q.win,async()=>response({...ready,enabled:false}));assert.equal(q.nodes['dmo-waitlist'].hidden,false);assert.equal(q.nodes['waitlist-email-fallback'].hidden,true);
 assert.match(html,/data-i="priceCta">Liitu kohe</);assert.match(html,/data-i="launchCta">Liitu kohe</);assert.match(html,/id="waitlist-submit"[^>]*>Liitu kohe</);
});
