const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '../digital-marketing-os.html'), 'utf8');
const url = 'https://digistore247.shop/digital-marketing-os.html';
(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {});
  try {
    const page = await browser.newPage({timezoneId:'America/New_York'});
    const errors = [], writes = [], joins = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.route('**/*', route => {
      const req = route.request();
      if (req.method() !== 'GET') writes.push(req.method());
      if (req.url() === url || req.url().startsWith(url+'?')) return route.fulfill({ contentType:'text/html', body:html });
      if (req.url().startsWith('https://app.digistore247.shop/join.html?lang=')) { joins.push(req.url()); return route.fulfill({contentType:'text/html',body:'<h1>Signup fixture</h1>'}); }
      return route.abort();
    });
    await page.clock.install({time:new Date('2027-02-04T21:59:50Z')});
    await page.clock.pauseAt(new Date('2027-02-04T21:59:59Z'));
    await page.goto(url);
    const copy = key => page.locator('[data-i="'+key+'"]').textContent();
    for (const standard of [false,true]) {
      if (standard) {
        await page.clock.fastForward(1000);
        assert.equal(await page.locator('#amount').innerText(),'19,99 €');
      }
      for (const width of [320,375,600,768,1280]) {
        await page.setViewportSize({width,height:900});
        for (const lang of ['en','et']) {
          const et = lang === 'et';
          await page.locator('[data-lang="'+lang+'"]').click();
          assert.equal(await page.locator('html').getAttribute('lang'),lang);
          assert.equal(await page.locator('#amount').innerText(),standard?(et?'19,99 €':'€19.99'):(et?'9,99 €':'€9.99'));
          assert.match(await copy('launchNote'),et?/19,99 €/:/€19\.99/);
          assert.match(await copy('standardPrice'),et?/5\. veebruarist 2027/:/5 February 2027/);
          assert.match(await copy('billingNote'),et?/9,99 €/:/€9\.99/);
          if (!standard) {
            assert.match(await copy('billingNote'),et?/4\. veebruarini/:/through 4 February/);
            assert.match(await copy('a1'),et?/5\. jaanuar 2027/:/5 January 2027/);
          }
          assert.doesNotMatch(await page.locator('body').innerText(),/35 €|€35/);
          assert.equal(await page.locator('form').count(),0);
          for (const key of ['priceCta','launchCta']) {
            assert.equal(await copy(key),et?'Liitu kohe':'Join now');
            assert.equal(await page.locator('[data-i="'+key+'"]').getAttribute('href'),'https://app.digistore247.shop/join.html?lang='+lang);
          }
          assert.doesNotMatch(await page.locator('body').innerText(),/Ootenimekiri on (veel )?suletud|waitlist is (not open yet|closed)/i);
          assert.ok(await page.locator('#world').isVisible());
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),lang+' '+width);
        }
      }
    }
    for (const lang of ['et','en']) {
      for (const key of ['priceCta','launchCta']) {
        await page.goto(url+'?lang='+lang);
        await page.locator('[data-i="'+key+'"]').click();
        assert.equal(page.url(),'https://app.digistore247.shop/join.html?lang='+lang);
      }
    }
    assert.equal(joins.length,4);
    assert.deepEqual(errors,[]);
    assert.deepEqual(writes,[]);
    console.log('20 price, layout and CTA checks plus four navigations passed, no writes');
  } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
