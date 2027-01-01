const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('fs');
const path=require('path');
const origin='https://deploy-preview-11--digistore24-7.netlify.app';
const api='https://digital-marketing-os-test.onrender.com';
const html=fs.readFileSync(path.join(__dirname,'../digital-marketing-os.html'),'utf8');
const js=fs.readFileSync(path.join(__dirname,'../dmo-waitlist.mjs'),'utf8');
const status={enabled:false,actions_enabled:false,qa_actions_enabled:true,page_path:'/digital-marketing-os.html',currency:'EUR',early_price_cents:999,standard_price_cents:1999,consent_version:'prelaunch-2026-12-24-v1',cutoff:'2027-02-04T22:00:00+00:00'};
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 try{
 for(const width of [320,375,600,768,1280]){
  const page=await browser.newPage({viewport:{width,height:900}});
  await page.clock.install({time:new Date('2027-02-04T21:59:30Z')});
  const calls=[];
  await page.route('**/*',async r=>{
    const u=new URL(r.request().url());
    if(u.origin===origin&&u.pathname==='/digital-marketing-os.html')return r.fulfill({contentType:'text/html',body:html});
    if(u.origin===origin&&u.pathname==='/dmo-waitlist.mjs')return r.fulfill({contentType:'text/javascript',body:js});
    if(u.origin===api){calls.push(r.request().method()+' '+u.pathname);return r.fulfill({contentType:'application/json',headers:{'Access-Control-Allow-Origin':origin},body:JSON.stringify(u.pathname.endsWith('/status')?status:{confirmed:true})});}
    return r.abort();
  });
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await Promise.all([page.waitForResponse(r=>r.url()===api+'/api/waitlist/status'),page.goto(origin+'/digital-marketing-os.html')]);
  await page.waitForFunction(()=>document.querySelector('#waitlist-status')?.textContent.includes('suletud'));
  assert.equal(await page.locator('#waitlist-form').isVisible(),false);
  assert.equal(await page.locator('#waitlist-delete-panel').isVisible(),false);
  assert.equal(await page.locator('#waitlist-email-fallback').isVisible(),false);
  for(const lang of ['en','et']){
    await page.locator('[data-lang="'+lang+'"]').click();
    assert.equal(await page.locator('html').getAttribute('lang'),lang);
    assert.match(await page.locator('[data-i="a1"]').innerText(),lang==='et'?/5\. jaanuar 2027/:/5 January 2027/);
    assert.match(await page.locator('[data-i="standardPrice"]').innerText(),lang==='et'?/5\. veebruarist 2027: 19,99 €/:/5 February 2027: €19\.99/);
    const dimensions=await page.evaluate(()=>{const w=document.documentElement.clientWidth,scroll=document.documentElement.scrollWidth;return {w,scroll,overflow:scroll>w+1?[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();return r.width>0&&r.right>w+1;}).slice(0,12).map(el=>({tag:el.tagName,id:el.id,cls:typeof el.className==='string'?el.className:'svg',right:Math.round(el.getBoundingClientRect().right)})):[]};});
    assert.ok(dimensions.scroll<=dimensions.w+1,'horizontal overflow '+width+' '+lang+' '+JSON.stringify(dimensions));
    assert.ok(await page.locator('#world').isVisible());
    await page.locator('[data-country="FI"]').click();
    assert.match(await page.locator('#mapLabel').innerText(),/Soome|Finland/);
  }
  assert.equal(await page.locator('#amount').innerText(),'9,99 €');
  await page.clock.fastForward(31000);
  assert.equal(await page.locator('#amount').innerText(),'19,99 €');
  for(const lang of ['en','et']){
    await page.locator('[data-lang="'+lang+'"]').click();
    assert.equal(await page.locator('#amount').innerText(),lang==='et'?'19,99 €':'€19.99');
    assert.match(await page.locator('[data-i="billingNote"]').innerText(),/9,99 €|€9\.99/);
    assert.equal(await page.locator('#waitlist-form').isVisible(),false);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  assert.ok(calls.includes('GET /api/waitlist/status'));
  assert.equal(calls.filter(x=>x.startsWith('POST')).length,0);
  assert.equal(errors.length,0,errors.join(','));
  console.log('PASS',width,'px bilingual map, no overflow, waitlist closed, no POST');
  await page.close();
 }
 // Test the explicit, synthetic link action on the actual mobile DOM.
 const page=await browser.newPage({viewport:{width:375,height:812}});
 let calls=[];
 await page.route('**/*',async r=>{
 const u=new URL(r.request().url());
 if(u.origin===origin&&u.pathname==='/digital-marketing-os.html')return r.fulfill({contentType:'text/html',body:html});
 if(u.origin===origin&&u.pathname==='/dmo-waitlist.mjs')return r.fulfill({contentType:'text/javascript',body:js});
 if(u.origin===api){if(r.request().method()!=='OPTIONS')calls.push(r.request().method()+' '+u.pathname);return r.fulfill({contentType:'application/json',headers:{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'content-type'},body:JSON.stringify(u.pathname.endsWith('/status')?status:{confirmed:true})});}
 return r.abort();
 });
 await page.goto(origin+'/digital-marketing-os.html#waitlist-confirm?token='+'x'.repeat(43));
 await page.locator('#waitlist-confirm').waitFor({state:'visible'});
 assert.equal(calls.filter(x=>x.startsWith('POST')).length,0);
 assert.equal(new URL(page.url()).hash,'');
 await page.locator('#waitlist-confirm').click();
 await page.waitForFunction(()=>document.querySelector('#waitlist-status').textContent.includes('kinnitatud'));
 assert.equal(calls.filter(x=>x.startsWith('POST')).length,1);
 assert.equal(await page.locator('#waitlist-form').isVisible(),false);
 console.log('PASS synthetic mobile confirmation, explicit click only');
 await page.close();
 // The public domain must keep the actual email CTA, never contact the test API, and fit narrow mobile screens.
 const pub=await browser.newPage({viewport:{width:320,height:812}});
 const publicOrigin='https://digistore247.shop',publicCalls=[];
 await pub.route('**/*',async r=>{
  const u=new URL(r.request().url());
  if(u.origin===publicOrigin&&u.pathname==='/digital-marketing-os.html')return r.fulfill({contentType:'text/html',body:html});
  if(u.origin===publicOrigin&&u.pathname==='/dmo-waitlist.mjs')return r.fulfill({contentType:'text/javascript',body:js});
  if(u.origin===api)publicCalls.push(r.request().method()+' '+u.pathname);
  return r.abort();
 });
 await pub.goto(publicOrigin+'/digital-marketing-os.html');
 await pub.waitForLoadState('networkidle');
 assert.equal(await pub.locator('#dmo-waitlist').isVisible(),false);
 assert.equal(await pub.locator('#waitlist-email-fallback').isVisible(),true);
 for(const lang of ['en','et']){
  await pub.locator('[data-lang="'+lang+'"]').click();
  assert.equal(await pub.locator('[data-i="launchCta"]').innerText(),lang==='en'?'Join now':'Liitu kohe');
  assert.match(await pub.locator('[data-i="launchCta"]').getAttribute('href'),/^mailto:digitalstartlabanna@gmail\.com\?subject=/);
  assert.ok(await pub.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'public mobile overflow '+lang);
 }
 assert.deepEqual(publicCalls,[]);
 console.log('PASS public 320 px bilingual email CTA, zero test API calls');
 await pub.close();
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
