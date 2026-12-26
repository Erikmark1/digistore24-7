// Only Netlify deploy previews may contact the test service. The public
// origin requires an explicit later release decision and a separate backend gate.
const TEST_API = 'https://digital-marketing-os-test.onrender.com';
const PROD_API = 'https://digital-marketing-os-1.onrender.com';
export function resolveApi(origin, release = 'preview') {
  if (/^https:\/\/deploy-preview-[0-9]+--digistore24-7\.netlify\.app$/.test(origin)) return TEST_API;
  if (release === 'production' && origin === 'https://digistore247.shop') return PROD_API;
  return null;
}
export async function requestWaitlist(api, operation, body, fetchImpl = globalThis.fetch) {
  if (![TEST_API, PROD_API].includes(api) || !['status','join','confirm'].includes(operation)) throw new Error('unavailable');
  const controller = new AbortController();
  const timeout = setTimeout(()=>controller.abort(), 90000);
  try {
    const response = await fetchImpl(api+'/api/waitlist/'+operation, {
      method:body === undefined?'GET':'POST',
      ...(body === undefined?{}:{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),
      credentials:'omit',cache:'no-store',redirect:'error',signal:controller.signal,
    });
    if(!response.ok) throw new Error(response.status===429?'rate':'request');
    return await response.json();
  } finally {clearTimeout(timeout);}
}
const copy = {
 et:{closed:'Ootenimekiri on praegu suletud.',ready:'Liitu tasuta. Praegu makset ei võeta.',busy:'Palun oota…',accepted:'Kui taotlus on uus ja sobiv, saad kinnituskirja. Kinnita oma aadress 24 tunni jooksul.',confirm:'Kinnita liitumine, et salvestada varajase liituja pakkumine.',confirmed:'Liitumine kinnitatud. Makset ei võetud.',error:'Toiming ei õnnestunud. Proovi hiljem uuesti.',rate:'Liiga palju päringuid. Proovi mõne minuti pärast.',email:'E-posti aadress',consent:'Soovin saada liitumise kinnituse ja avamise teate. Olen tutvunud',privacy:'privaatsustingimustega',submit:'Liitu ootenimekirjaga tasuta',confirmButton:'Kinnita liitumine',heroOpen:'Varajase liituja hind 9,99 € kuus. Tavahind 35 € kuus. Liitu tasuta ootenimekirjaga.',faqOpen:'Ootenimekiri on avatud. Avalik kliendiks registreerimine on veel suletud. Praegu ei toimu pärismakseid.'},
 en:{closed:'The waitlist is currently closed.',ready:'Join for free. No payment is taken today.',busy:'Please wait…',accepted:'If this is a new eligible request, a confirmation email will follow. Confirm within 24 hours.',confirm:'Confirm your membership to save the early-member offer.',confirmed:'Membership confirmed. No payment was taken.',error:'Request failed. Please try again later.',rate:'Too many requests. Try again in a few minutes.',email:'Email address',consent:'I want to receive confirmation and launch messages. I have read the',privacy:'privacy policy',submit:'Join the waitlist for free',confirmButton:'Confirm membership',heroOpen:'Early member price €9.99/month. Standard price €35/month. Join the free waitlist.',faqOpen:'The waitlist is open. Public customer registration is still closed. No live payments are being collected now.'}
};
export async function initialize(doc,win,fetchImpl=globalThis.fetch){
 const byId=id=>doc.getElementById(id);
 const root=byId('dmo-waitlist'),form=byId('waitlist-form'),confirm=byId('waitlist-confirm'),status=byId('waitlist-status');
 if(!root||!form||!confirm||!status)return;
 const api=resolveApi(win.location.origin,root.dataset.release);
 const hash=win.location.hash.match(/^#confirm=([A-Za-z0-9_-]{43})$/);
 let token=hash?.[1]||null,available=false,busy=false,phase='closed';
 // Remove the token from the visible URL. The fragment never becomes an API
 // query parameter. Keep it in memory only, and require an explicit click.
 if(token){win.history.replaceState(null,'',win.location.pathname+win.location.search);}
 const lang=()=>doc.documentElement.lang==='en'?'en':'et';
 function render(){
  const m=copy[lang()];
  status.textContent=m[phase];
  const note=byId('waitlist-test-note');note.hidden=api!==TEST_API;note.textContent=lang()==='et'?'Testversioon. Ära sisesta pärisandmeid.':'Test preview. Do not enter real personal data.';
  for(const [id,key] of [['waitlist-email-label','email'],['waitlist-consent-label','consent'],['waitlist-privacy','privacy'],['waitlist-submit','submit'],['waitlist-confirm','confirmButton']])byId(id).textContent=m[key];
  form.hidden=!available||Boolean(token)||phase==='confirmed';
  confirm.hidden=!available||!token;
  for(const control of form.elements)control.disabled=form.hidden||busy;
  confirm.disabled=confirm.hidden||busy;
  if(available){
   doc.querySelector('[data-i="launchNote"]').textContent=m.heroOpen;
   doc.querySelector('[data-i="a1"]').textContent=m.faqOpen;
  }
 }
 doc.addEventListener('dmo-language-change',render);
 render();
 if(!api)return;
 try{const result=await requestWaitlist(api,'status',undefined,fetchImpl);available=result.enabled===true&&result.page_path==='/digital-marketing-os.html';}catch{}
 if(!available)return;
 phase=token?'confirm':'ready';render();
 form.addEventListener('submit',async event=>{
  event.preventDefault();
  if(!available||busy||token||!form.reportValidity())return;
  const body={email:form.elements.namedItem('email').value,language:lang(),consent:form.elements.namedItem('consent').checked};
  busy=true;phase='busy';render();
  try{
   if((await requestWaitlist(api,'join',body,fetchImpl)).accepted!==true)throw new Error('request');
   form.reset();phase='accepted';
  }catch(e){phase=e.message==='rate'?'rate':'error';}
  finally{busy=false;render();}
 });
 confirm.addEventListener('click',async()=>{
  if(!available||busy||!token)return;
  busy=true;phase='busy';render();
  try{
   if((await requestWaitlist(api,'confirm',{token},fetchImpl)).confirmed!==true)throw new Error('request');
   token=null;phase='confirmed';
  }catch(e){phase=e.message==='rate'?'rate':'error';}
  finally{busy=false;render();}
 });
}
if(typeof document!=='undefined')initialize(document,window);
