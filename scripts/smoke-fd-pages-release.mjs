
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { chromium } from '@playwright/test';

const types = {'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.webp':'image/webp'};
const root = resolve(process.argv[2] ?? 'apps/client/dist');
// Read only whether the legacy URL was forwarded, never its credential.
let credentialReferers = 0;
const server = createServer((req,res) => {
  if (req.headers.referer && new URL(req.headers.referer).searchParams.has('token')) credentialReferers++;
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
  // Keep the release smoke on real server responses: the PWA service worker may
  // otherwise serve precached assets and hide forced-failure fallback checks.
  const page = await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block'});
  const assetFailures=[];
  page.on('response',r=>{if(r.url().includes('/assets/fd/') && r.status()>=400 && !r.url().includes('fd-test-error')) assetFailures.push(r.url());});
  // The release must support a bare page and must not load any retired UI
  // through a bookmarked developer URL. Check the real rendered menu on both.
  const base = 'http://127.0.0.1:'+server.address().port+'/fd/';
  const {rules} = JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json','utf8'));
  const eligible = Object.values(rules.characters).filter(c => c.publicInformation?.initialRoster !== 'replacement_only');
  const playable = eligible.filter(c => c.kind === 'servant' && rules.decks[c.id]?.length === 12);
  const masters = eligible.filter(c => c.kind === 'master');
  assert.match(readFileSync(resolve(root, '_headers'),'utf8'), /Referrer-Policy:\s*no-referrer/i);
  // Serve without a simulated CDN header: the document must also scrub before
  // first-render backgrounds can initiate a request from a legacy invite URL.
  await page.goto(base+'?remote=1&roomId=SMOKE-ROOM&token=obsolete-example',{waitUntil:'networkidle'});
  await page.getByText(/旧链接或原座位已失效/).first().waitFor();
  await page.waitForLoadState('networkidle');
  assert.equal(new URL(page.url()).searchParams.has('token'),false);
  assert.equal(credentialReferers,0,'a subresource received a credential-bearing Referer');
  for (const suffix of ['', '?prototype=roster-sandbox']) {
    await page.goto(base+suffix,{waitUntil:'networkidle'});
    assert.equal(await page.locator('meta[name=referrer]').getAttribute('content'), 'no-referrer');
    await page.getByRole('button',{name:/联机大厅/}).waitFor();
    await page.getByText(`${masters.length} 御主 / ${playable.length} 从者`,{exact:false}).waitFor();
    assert.equal(await page.getByRole('combobox',{name:'P1 从者'}).count(),0);
  }
  // Exercise the selectable catalogue via the real V3 codex, not a QA sandbox.
  await page.getByRole('button',{name:/查看图鉴/}).click();
  await page.getByRole('tab',{name:'从者卡'}).click();
  const list = page.getByLabel('图鉴卡牌列表');
  for (const c of playable) {
    // Codex pagination limits the unfiltered list; search by definition ID.
    await page.getByLabel('搜索卡牌名称或效果').fill(c.id);
    await list.getByText(c.name,{exact:true}).first().waitFor();
  }
  await page.getByRole('button',{name:'返回',exact:true}).click();
  await page.getByRole('button',{name:/联机大厅/}).click();
  await page.getByText('连接设置 · 多人联机').click();
  await page.getByLabel('对局模式').selectOption('local_7p');
  await page.getByRole('button',{name:/创建房间/}).click();
  await page.getByRole('button',{name:/开始抽卡选人/}).click();
  for (const label of ['御主候选卡','从者候选卡']) {
    await page.getByLabel(label).getByRole('radio').first().click();
    await page.locator('.fd-draft-actions button').click();
  }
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
  console.log('Pages smoke: '+playable.length+' selectables, '+images.length+' loaded FD images, /fd/ paths and stable forced-failure avatar');
} finally {
  await browser?.close();
  await new Promise(ok=>server.close(ok));
}
