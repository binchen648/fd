
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { chromium } from '@playwright/test';

const types = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const root = resolve('apps/client/dist');
const server = createServer((req,res) => {
  const path = new URL(req.url,'http://localhost').pathname;
  if (!path.startsWith('/fd/')) { res.writeHead(404).end(); return; }
  const relative = decodeURIComponent(path.slice(4)) || 'index.html';
  const file = resolve(root,relative);
  if (!file.startsWith(root+sep) || !existsSync(file) || !statSync(file).isFile()) { res.writeHead(404).end(); return; }
  res.setHeader('Content-Type',types[extname(file)] || 'application/octet-stream');
  createReadStream(file).pipe(res);
});
await new Promise(ok => server.listen(0,'127.0.0.1',ok));
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({viewport:{width:1440,height:900}});
  const assetFailures=[];
  page.on('response',r=>{if(r.url().includes('/assets/fd/') && r.status()>=400 && !r.url().includes('fd-test-error')) assetFailures.push(r.url());});
  await page.goto('http://127.0.0.1:'+server.address().port+'/fd/?prototype=roster-sandbox',{waitUntil:'networkidle'});
  const select = page.getByRole('combobox',{name:'P1 从者'});
  const names=await select.locator('option').evaluateAll(options=>options.map(option=>option.value).filter(Boolean));
  const {rules} = JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json','utf8'));
  const expected = Object.values(rules.characters).filter(c => c.kind === 'servant'
    && c.publicInformation?.initialRoster !== 'replacement_only'
    && rules.decks[c.id]?.length === 12).map(c => c.id);
  assert.deepEqual(names.toSorted(),expected.toSorted());
  await page.getByRole('button',{name:'一键填入默认 7 席'}).click();
  await select.selectOption(expected.includes('servant.medusa') ? 'servant.medusa' : expected[0]);
  await page.getByRole('button',{name:/开始 7 人全手动真机测试局/}).click();
  await page.getByLabel('FD Arcane Table 真实对局牌桌').waitFor();
  await page.waitForLoadState('networkidle');
  assert.deepEqual(assetFailures,[]);
  const images=await page.locator('img[src*="assets/fd/"]').evaluateAll(imgs=>imgs.map(i=>({src:i.currentSrc,loaded:i.complete&&i.naturalWidth>0})));
  assert.ok(images.length>0);
  assert.ok(images.every(i=>new URL(i.src).pathname.startsWith('/fd/assets/fd/')&&i.loaded),JSON.stringify(images));
  const avatar=page.locator('.v3-master-hud__avatar').filter({visible:true}).first();
  await avatar.waitFor();
  const before=await avatar.boundingBox();
  await page.route('**/*fd-test-error*',r=>r.fulfill({status:404,body:''}));
  await avatar.evaluate(img=>{img.src=img.src+'?fd-test-error';});
  await page.waitForFunction(()=>[...document.querySelectorAll('.v3-master-hud__avatar')].some(i=>i.src.startsWith('data:image/svg+xml,')&&i.complete&&i.naturalWidth>0));
  const after=await avatar.boundingBox();
  assert.deepEqual(after,before);assert.ok(Math.abs(after.width-after.height)<=2);
  console.log('Pages smoke: '+names.length+' selectables, '+images.length+' loaded FD images, /fd/ paths and stable forced-failure avatar');
} finally {
  await browser?.close();
  await new Promise(ok=>server.close(ok));
}
