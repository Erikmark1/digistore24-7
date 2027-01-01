const TEST_API = 'https://digital-marketing-os-test.onrender.com';
const CONSENT_VERSION = 'prelaunch-2026-12-24-v1';
const PAGE = '/digital-marketing-os.html';
const APPROVED_CUTOFFS = new Set(['2027-02-04T22:00:00Z','2027-02-04T22:00:00+00:00']);
// Preview-only. Production requires a separate, reviewed release.
export function resolveApi(origin) {
  return /^https:\/\/deploy-preview-[0-9]+--digistore24-7\.netlify\.app$/.test(origin) ? TEST_API : null;
}
export async function requestWaitlist(api, operation, body, fetchImpl=globalThis.fetch) {
  if(api!==TEST_API||!['status','join','confirm','unsubscribe','delete-request','delete-confirm'].includes(operation))throw new Error('unavailable');
  // Status is read-only. Every user action requires an explicit JSON POST.
  if((operation==='status')!==(body===undefined)||
     (body!==undefined&&(!body||typeof body!=='object'||Array.isArray(body))))throw new Error('unavailable');
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),90000);
  try{
    const response=await fetchImpl(api+'/api/waitlist/'+operation,{
      method:body===undefined?'GET':'POST',
      ...(body===undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),
      credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal,
    });
    if(!response.ok)throw new Error(response.status===429?'rate':'request');
    return await response.json();
  }finally{clearTimeout(timeout);}
}
export function readLink(hash){
  const m=/^#waitlist-(confirm|unsubscribe|delete)\?token=([A-Za-z0-9_.-]+)$/.exec(hash);
  return m&&(m[1]==='delete'?/^[1-9][0-9]{0,9}\.[0-9]{10}\.[0-9a-f]{64}$/:/^[A-Za-z0-9_-]{43}$/).test(m[2])?{action:m[1],token:m[2]}:null;
}
export function matchingStatus(s){
  return s?.page_path===PAGE&&s.currency==='EUR'&&s.early_price_cents===999&&s.standard_price_cents===1999&&s.consent_version===CONSENT_VERSION;
}
const copy={
 et:{closed:'Ootenimekiri on praegu suletud.',ready:'Liitu tasuta. Praegu makset ei võeta.',busy:'Palun oota…',accepted:'Kui taotlus on uus ja sobiv, saad kinnituskirja. Kinnita oma aadress 24 tunni jooksul.',confirm:'Kinnita liitumine, et salvestada varajase liituja pakkumine.',unsubscribe:'Loobu avamisteadetest.',delete:'Kinnita ootenimekirja kirje ja varajase hinna nõude kustutamine.',confirmed:'Liitumine kinnitatud. Makset ei võetud.',unsubscribed:'Loobumistaotlus vastu võetud.',deleted:'Ootenimekirja kirje ja hinnanõue kustutatud.',deletionRequested:'Kui aadress on ootenimekirjas, saadetakse kustutamise kinnituslink.',error:'Toiming ei õnnestunud. Proovi hiljem uuesti.',rate:'Liiga palju päringuid. Proovi mõne minuti pärast.',name:'Nimi',email:'E-posti aadress',consent:'Nõustun andmete töötlemisega liitumise ja hinnapakkumise haldamiseks. Olen tutvunud',privacy:'privaatsustingimustega',notifications:'Soovin avamisteateid (vabatahtlik).',submit:'Liitu kohe',confirmButton:'Kinnita liitumine',unsubscribeButton:'Loobu avamisteadetest',deleteButton:'Kinnita kustutamine',deleteTitle:'Ootenimekirja andmete kustutamine',deleteHelp:'Kustutamine eemaldab ka varajase hinna nõude. Ainult avamisteadetest loobumiseks kasuta e-kirjas olevat linki.',deleteSubmit:'Saada kustutamise kinnituslink',heroOpen:'Varajase liituja hind 9,99 € kuus. Tavahind uutele klientidele alates 5. veebruarist 2027: 19,99 € kuus. Liitu tasuta ootenimekirjaga.',faqOpen:'Ootenimekiri on avatud. Avalik kliendiks registreerimine on veel suletud. Avamise sihtkuupäev on 5. jaanuar 2027, sõltuvalt lõputestidest. Praegu ei toimu pärismakseid.'},
 en:{closed:'The waitlist is currently closed.',ready:'Join for free. No payment is taken today.',busy:'Please wait…',accepted:'If this is a new eligible request, a confirmation email will follow. Confirm within 24 hours.',confirm:'Confirm your membership to save the early-member offer.',unsubscribe:'Opt out of launch notifications.',delete:'Confirm deletion of your waitlist record and early-price claim.',confirmed:'Membership confirmed. No payment was taken.',unsubscribed:'Opt-out request accepted.',deleted:'Waitlist data and early-price claim deleted.',deletionRequested:'If the address is on the waitlist, a deletion confirmation link will be sent.',error:'Request failed. Please try again later.',rate:'Too many requests. Try again in a few minutes.',name:'Name',email:'Email address',consent:'I consent to data processing to administer the waitlist and price offer. I have read the',privacy:'privacy policy',notifications:'I want launch updates (optional).',submit:'Join now',confirmButton:'Confirm membership',unsubscribeButton:'Opt out of launch updates',deleteButton:'Confirm deletion',deleteTitle:'Delete waitlist data',deleteHelp:'Deletion also removes the early-price claim. To opt out of launch updates only, use the link in your email.',deleteSubmit:'Send deletion confirmation link',heroOpen:'Early member price €9.99/month. Standard price for new customers from 5 February 2027: €19.99/month. Join the free waitlist.',faqOpen:'The waitlist is open. Public customer registration is still closed. The target launch date is 5 January 2027, subject to final testing. No live payments are being collected now.'}
};
export async function initialize(doc,win,fetchImpl=globalThis.fetch){
 const byId=id=>doc.getElementById(id);
 const root=byId('dmo-waitlist'),form=byId('waitlist-form'),action=byId('waitlist-confirm'),status=byId('waitlist-status'),deletion=byId('waitlist-delete-form'),deletePanel=byId('waitlist-delete-panel');
 if(!root||!form||!action||!status||!deletion||!deletePanel)return;
 // Require both an explicit preview release and its isolated origin.
 const api=root.dataset.release==='preview'?resolveApi(win.location.origin):null;
 // Preview never displays a real-email CTA; the public static fallback remains visible.
 const fallback=byId('waitlist-email-fallback');
 root.hidden=!api;
 if(fallback)fallback.hidden=Boolean(api);
 let link=readLink(win.location.hash),available=false,actions=false,publicActions=false,busy=false,phase='closed';
 // The fragment never becomes an API query parameter. No POST on page load.
 if(win.location.hash.startsWith('#waitlist-')||win.location.hash.startsWith('#confirm='))win.history.replaceState(null,'',win.location.pathname+win.location.search);
 const lang=()=>doc.documentElement.lang==='en'?'en':'et';
 const offerEnded=()=>doc.documentElement.dataset?.offerPhase==='standard';
 function render(){
  if(offerEnded()){
   available=false;
   if(phase==='ready')phase='closed';
  }
  const m=copy[lang()];
  status.textContent=m[phase];
  const note=byId('waitlist-test-note');note.hidden=api!==TEST_API;note.textContent=lang()==='et'?'Testversioon. Ära sisesta pärisandmeid.':'Test preview. Do not enter real personal data.';
  for(const [id,key] of [['waitlist-name-label','name'],['waitlist-email-label','email'],['waitlist-consent-label','consent'],['waitlist-privacy','privacy'],['waitlist-notifications-label','notifications'],['waitlist-submit','submit'],['waitlist-delete-title','deleteTitle'],['waitlist-delete-help','deleteHelp'],['waitlist-delete-email-label','email'],['waitlist-delete-submit','deleteSubmit']])byId(id).textContent=m[key];
  action.textContent=m[(link?.action||'confirm')+'Button'];
  form.hidden=!available||Boolean(link);
  action.hidden=!actions||!link;
  deletePanel.hidden=!publicActions||Boolean(link);
  for(const control of form.elements)control.disabled=form.hidden||busy;
  for(const control of deletion.elements)control.disabled=deletePanel.hidden||busy;
  action.disabled=action.hidden||busy;
  if(available){doc.querySelector('[data-i="launchNote"]').textContent=m.heroOpen;doc.querySelector('[data-i="a1"]').textContent=m.faqOpen;}
 }
 doc.addEventListener('dmo-offer-change',render);
 doc.addEventListener('dmo-language-change',render);render();
 if(!api)return;
 try{const result=await requestWaitlist(api,'status',undefined,fetchImpl);
  if(matchingStatus(result)){publicActions=result.actions_enabled===true;actions=publicActions||(Boolean(link)&&result.qa_actions_enabled===true);available=result.enabled===true&&publicActions&&APPROVED_CUTOFFS.has(result.cutoff);}
 }catch{}
 phase=link&&actions?link.action:available?'ready':'closed';render();
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(offerEnded()||!available||busy||link||!form.reportValidity())return;
  const field=name=>form.elements.namedItem(name);
  const body={name:field('name').value.trim(),email:field('email').value.trim(),language:lang(),privacy_consent:field('privacy_consent').checked,launch_notifications:field('launch_notifications').checked};
  if(!body.name||!body.email||body.privacy_consent!==true)return;
  busy=true;phase='busy';render();
  try{if((await requestWaitlist(api,'join',body,fetchImpl)).accepted!==true)throw new Error('request');form.reset();phase='accepted';}
  catch(e){phase=e.message==='rate'?'rate':'error';}finally{busy=false;render();}
 });
 action.addEventListener('click',async()=>{
  if(!actions||busy||!link)return;
  busy=true;phase='busy';render();
  const kind=link.action,operation=kind==='delete'?'delete-confirm':kind;
  try{const result=await requestWaitlist(api,operation,{token:link.token},fetchImpl);
   if(result[kind==='confirm'?'confirmed':kind==='delete'?'deleted':'accepted']!==true)throw new Error('request');
   link=null;phase={confirm:'confirmed',unsubscribe:'unsubscribed',delete:'deleted'}[kind];
  }catch(e){phase=e.message==='rate'?'rate':'error';}finally{busy=false;render();}
 });
 deletion.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!publicActions||busy||link||!deletion.reportValidity())return;
  const email=deletion.elements.namedItem('email').value.trim();if(!email)return;
  busy=true;phase='busy';render();
  try{if((await requestWaitlist(api,'delete-request',{email},fetchImpl)).accepted!==true)throw new Error('request');deletion.reset();phase='deletionRequested';}
  catch(e){phase=e.message==='rate'?'rate':'error';}finally{busy=false;render();}
 });
}
if(typeof document!=='undefined')initialize(document,window);
