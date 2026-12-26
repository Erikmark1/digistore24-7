import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolveApi,requestWaitlist,initialize} from '../dmo-waitlist.mjs';

const origin='https://deploy-preview-100--digistore24-7.netlify.app';
const api='https://digital-marketing-os-test.onrender.com';
const html=readFileSync(new URL('../digital-marketing-os.html',import.meta.url),'utf8');

test('existing public page preserves prices, map, canonical and language controls',()=>{
 assert.match(html,/9,99 €/);assert.match(html,/€9\.99/);assert.match(html,/35 €/);assert.match(html,/€35\/month/);
 assert.match(html,/id="world"/);assert.match(html,/data-lang="et"/);assert.match(html,/data-lang="en"/);
 assert.match(html,/href="https:\/\/digistore247\.shop\/digital-marketing-os\.html"/);
 assert.match(html,/id="waitlist-form" method="post" hidden/);
 assert.match(html,/name="consent" type="checkbox" required disabled/);
 assert.match(html,/data-release="preview"/);
});
test('test and production origins are strictly separated',()=>{
 assert.equal(resolveApi(origin),api);
 assert.equal(resolveApi('https://digistore247.shop'),null);
 assert.equal(resolveApi('https://digistore247.shop','production'),'https://digital-marketing-os-1.onrender.com');
 for(const host of ['https://digistore24-7.netlify.app','https://deploy-preview-100--digistore24-7.netlify.app.evil.com','https://other.example'])assert.equal(resolveApi(host,'production'),null);
});
test('request does not transmit credentials or follow redirects',async()=>{
 const payload={email:'synthetic@example.test',consent:true,language:'et'};
 assert.deepEqual(await requestWaitlist(api,'join',payload,async(url,o)=>{
  assert.equal(url,api+'/api/waitlist/join');assert.equal(o.credentials,'omit');assert.equal(o.redirect,'error');assert.equal(o.method,'POST');
  assert.deepEqual(JSON.parse(o.body),payload);return {ok:true,json:async()=>({accepted:true})};
 }),{accepted:true});
});
function page({host=origin,hash='',language='et'}={}){
 const nodes=Object.fromEntries(['dmo-waitlist','waitlist-form','waitlist-confirm','waitlist-status','waitlist-test-note','waitlist-email-label','waitlist-consent-label','waitlist-privacy','waitlist-submit'].map(id=>[id,{hidden:true,disabled:true,textContent:'',addEventListener(key,fn){this[key]=fn;}}]));
 const fields={email:{value:'synthetic@example.test'},consent:{checked:true}};
 nodes['dmo-waitlist'].dataset={release:'preview'};
 Object.assign(nodes['waitlist-form'],{elements:Object.assign(Object.values(fields),{namedItem:key=>fields[key]}),reportValidity:()=>true,reset(){fields.email.value='';}});
 const listeners={},content={};
 const doc={documentElement:{lang:language},getElementById:id=>nodes[id],addEventListener:(key,fn)=>listeners[key]=fn,querySelector:key=>content[key]??(content[key]={textContent:''})};
 const win={location:{origin:host,hash,pathname:'/digital-marketing-os.html',search:'?lang='+language},history:{replaceState(){win.location.hash='';}}};
 return {nodes,doc,win,listeners,content};
}
const response=data=>({ok:true,json:async()=>data});
test('production preview code never calls backend; form remains hidden',async()=>{
 const p=page({host:'https://digistore247.shop'});await initialize(p.doc,p.win,()=>assert.fail('network call'));assert.equal(p.nodes['waitlist-form'].hidden,true);
});
test('closed or wrong-route backend never enables form',async()=>{
 for(const data of [{enabled:false},{enabled:true,page_path:'/prelaunch-preview.html'}]){
  const p=page();await initialize(p.doc,p.win,async()=>response(data));assert.equal(p.nodes['waitlist-form'].hidden,true);
 }
});
test('open backend enables form with accurate bilingual status and consent',async()=>{
 const p=page();const calls=[];await initialize(p.doc,p.win,async(url,o)=>{calls.push([url,o]);return response(url.endsWith('status')?{enabled:true,page_path:'/digital-marketing-os.html'}:{accepted:true});});
 assert.equal(p.nodes['waitlist-form'].hidden,false);
 p.doc.documentElement.lang='en';p.listeners['dmo-language-change']();
 assert.match(p.content['[data-i="launchNote"]'].textContent,/€9\.99/);
 await p.nodes['waitlist-form'].submit({preventDefault(){}});
 assert.deepEqual(JSON.parse(calls[1][1].body),{email:'synthetic@example.test',language:'en',consent:true});assert.match(p.nodes['waitlist-status'].textContent,/confirmation email/);
 assert.equal(p.nodes['waitlist-form'].elements.namedItem('email').value,'');
});
test('confirmation requires explicit click and clears fragment',async()=>{
 const token='x'.repeat(43),p=page({hash:'#confirm='+token});const calls=[];
 await initialize(p.doc,p.win,async(url,o)=>{calls.push([url,o]);return response(url.endsWith('status')?{enabled:true,page_path:'/digital-marketing-os.html'}:{confirmed:true});});
 assert.equal(p.win.location.hash,'');assert.equal(calls.length,1);assert.equal(p.nodes['waitlist-form'].hidden,true);assert.equal(p.nodes['waitlist-confirm'].hidden,false);
 await p.nodes['waitlist-confirm'].click();assert.deepEqual(JSON.parse(calls[1][1].body),{token});assert.equal(p.nodes['waitlist-confirm'].hidden,true);assert.match(p.nodes['waitlist-status'].textContent,/Liitumine kinnitatud/);
});
