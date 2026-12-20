// node --import tsx e2e/draft-ascension.mjs; two real rooms, bounded at initial table.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';
import { chromium } from 'playwright';
import { createMatchRoom } from '../packages/rules/src/match-room.ts';
import { createMatchServer } from '../apps/server/src/match-server.ts';

const out = resolve(process.env.FD_DRAFT_OUT ?? 'artifacts/draft-ascension');
mkdirSync(out, {recursive: true});
function sampleSeed() {
  for (let seed = 100002; seed < 102002; seed++) {
    const room = createMatchRoom({seed, hostClientId: 'host', emptySeats: true});
    room.manageBotSeat('host', 'fill_all');
    room.startDraft('host', {});
    const { masterChoices } = room.getProjection('host').draft.myDraft;
    if (masterChoices.includes('master.alice') && masterChoices.includes('master.maiya')) return seed;
  }
  throw new Error('Missing real Alice / Maiya offer');
}
const seed = sampleSeed();
const server = createMatchServer();
const port = await server.listen(0);
let vite, browser;
const errors = [];
const evidence = [];
try {
  vite = await createServer({ root: 'apps/client', cacheDir: resolve(out, 'vite'), logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, strictPort: true } });
  await vite.listen();
  browser = await chromium.launch();
  await run('local', '爱丽丝', 1280, 720);
  await run('remote', '久宇舞弥', 1440, 900);
  assert.deepEqual(errors, []);
  writeFileSync(resolve(out, 'verified.json'), JSON.stringify({seed, evidence, errors}, null, 2));
  console.log({seed, evidence, errors});
} finally {
  await browser?.close();
  await vite?.close();
  await server.close();
}

async function run(mode, chosen, width, height) {
  const page = await browser.newPage({ viewport: {width, height}, reducedMotion: 'reduce' });
  const local = mode === 'local';
  const picks = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('websocket', ws => ws.on('framesent', f => {
    let action;
    try { action = JSON.parse(String(f.payload)); } catch { return; }
    if (/^client:draft_pick_/.test(action.type)) picks.push(action.type);
  }));
  page.setDefaultTimeout(12000);
  const button = name => page.getByRole('button', { name });
  const select = name => page.getByRole('radio', { name: '御主 ' + name, exact: true }).click();
  const assertClosed = async () => {
    assert.doesNotMatch(await page.locator('body').innerHTML(), /女王城堡|master-alice\/05\.png|master\.alice\.skill\.ascension/);
    assert.equal(await button(/预览升华技/).count(), 0);
  };
  try {
    if (!local) await page.route('http://127.0.0.1:' + port + '/rooms', async route => {
      const req = route.request();
      if (req.method() !== 'POST') return route.continue();
      await route.continue({postData: JSON.stringify({...req.postDataJSON(), seed})});
    });
    await page.goto(vite.resolvedUrls.local[0] + '?prototype=peripheral-ui&server=http://127.0.0.1:' + port);
    await button(/开始游戏/).click({ timeout: 45000 });
    if (local) {
      await page.getByText('连接设置 · 多人联机').click();
      await page.getByLabel('对局模式').selectOption('local_7p');
      // Pin only local room creation entropy for the synchronous click, not a projection or game action.
      await button(/创建房间/).evaluate((el, seed) => {
        const original = Math.random;
        try { Math.random = () => (seed - 100000 + 0.5) / 899999; el.click(); }
        finally { Math.random = original; }
      }, seed);
    } else {
      await page.getByText('多人联机 · 已连接').waitFor();
      await button(/创建房间/).click();
      await button(/一键填充 6 个 AI/).click();
    }
    await button(/开始抽卡选人/).click();
    await select('爱丽丝');
    const preview = button('预览升华技：女王城堡');
    await preview.waitFor();
    assert.equal(await page.locator('.fd-draft-skill-list .fd-draft-skill-item').count(), 2);
    await page.getByText('专属卡 2 张').waitFor();
    const box = await preview.boundingBox();
    assert(box && box.y >= 0 && box.y + box.height <= height);
    await preview.locator('img').evaluate(img => img.decode());
    await page.locator('.fd-draft-inspector').screenshot({ path: resolve(out, mode + '-alice.jpg'), quality: 85 });
    await preview.click();
    const modal = page.getByRole('dialog', {name: '检视卡面：女王城堡'});
    await modal.waitFor();
    assert.match(await modal.innerText(), /升华技 · 解锁后可用/);
    await modal.locator('img').evaluate(img => img.decode());
    if (local) await page.locator('.fd-draft-zoom-modal').screenshot({ path: resolve(out, 'inspect.jpg'), quality: 85 });
    await page.keyboard.press('Escape');
    assert(await preview.evaluate(el => el === document.activeElement));
    await select('久宇舞弥');
    await assertClosed();
    if (!local) await page.locator('.fd-draft-inspector').screenshot({ path: resolve(out, 'maiya.jpg'), quality: 85 });
    await select(chosen);
    assert.deepEqual(picks, []);
    await button(new RegExp('锁定御主「' + chosen + '」')).click();
    await page.getByRole('radiogroup', { name: '从者候选卡' }).waitFor();
    await assertClosed();
    await page.locator('.fd-draft-locked-pill').click();
    await page.getByRole('dialog').waitFor();
    await assertClosed();
    await page.keyboard.press('Escape');
    await button(/确认从者/).click();
    await button(/立即进入战局/).click();
    await page.locator('.v3-table-root').waitFor();
    await assertClosed();
    if (!local) assert.deepEqual(picks, ['client:draft_pick_master', 'client:draft_pick_servant']);
    evidence.push({mode, width, height, chosen, privatePreview: true, ordinaryAliceCards: 2,
      previewGoneAfterLock: true, liveTableNoPreview: true, picks});
  } catch (err) {
    console.log(mode, errors.slice(0, 4), (await page.locator('body').innerText()).slice(0, 300));
    throw err;
  } finally { await page.close(); }
}
