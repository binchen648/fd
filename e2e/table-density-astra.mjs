import { createServer } from 'vite';
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';

const out = resolve(process.env.FD_TABLE_DENSITY_OUT || 'artifacts/table-density') + '/';
mkdirSync(out, { recursive: true });
const sizes = [[1440, 900], [1280, 720], [1920, 1080]];
const sha = execFileSync('git', ['-c', 'safe.directory=' + process.cwd().replaceAll('\\','/'), 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const pool = 'event-set.midsummer';
process.chdir('apps/client');

// Test-only sample. The first page is a normal seven-seat local room. Hash cases
// stress geometry, not rule legality (e.g. seven occupants in Recon intentionally).
const s = await createServer({
  server: { host: '127.0.0.1', port: 5298, strictPort: true },
  plugins: [{
    name: 'table-layout-sample', enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/V3LiveRuntimeTable.tsx')) {
        const room = 'const room = createMatchRoom({';
        assert.ok(code.includes(room), 'update the test-only pool hook');
        return code.replace(room, room + " startingMasterIds: ['master.alice','master.fujino','master.sieg','master.fiore','master.bazett','master.akasha','master.akiha'], startingServantIds: ['servant.jaguarman','servant.shuten','servant.sigurd','servant.molay','servant.achilles','servant.baobhan','servant.amakusa'], preserveRosterOrder: true, eventPoolId: '" + pool + "',");
      }
      if (id.endsWith('/seven-authoring-smoke-fixture.ts')) {
        return code.replace('export function projectSevenAuthoringSessionFixture(', `export function projectSevenAuthoringSessionFixture(...args) {
          const f = original(...args), n = Number(location.hash.slice(1));
          if (!n) return f;
          f.locations.find(l => l.id === (n === 7 ? 'recon' : 'magic_workshop')).occupants = f.players.slice(0,n).map(p => p.id);
          for (const p of f.players.slice(0,n)) {
            p.totalPower = 28;
            p.attackAreaCardIds = Array.from({length:12}, (_,i) => {
              const instanceId = p.id + 'fan-' + i;
              f.cards.push({...f.cards[0], instanceId, power:5, currentPower:[12,3,5,6,5,0][i%6], visibility:i === 3 ? '暗置' : '公开'});
              return instanceId;
            });
          }
          if (n === 4) {
            f.players[6].masterName = '席位长名称显示与可读性测试';
            f.players[6].tokens = Array.from({length:7}, (_,i) => ({
              id:'sample-' + i, labelZh:'公开标记' + i, visibility:'public', tone:'buff', stacks:1, cleanup:'manual',
            }));
            for (const zone of ['hand','skills']) {
              const template = f.cards.find(c => c.instanceId === f.self[zone][0]);
              if (!template) throw Error('No projected card template for ' + zone);
              for (let i = 0; i < 22; i++) {
                const instanceId = 'extra-' + zone + i;
                f.cards.push({...template, instanceId});
                f.self[zone].push(instanceId);
              }
            }
          }
          return f;
        }
        function original(`);
      }
    },
  }],
});

function measure({ n, panel }) {
  const all = selector => Array.from(document.querySelectorAll(selector));
  const box = node => node.getBoundingClientRect();
  const inView = r => r.width > 0 && r.height > 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1;
  const check = (ok, message) => { if (!ok) throw Error(innerWidth + ' ' + n + '/' + panel + ': ' + message) };
  const clickable = node => {
    const r = box(node);
    check(inView(r) && node.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)), 'covered ' + node.className);
  };
  const seats = all('.v3-opp-capsule');
  const rail = box(document.querySelector('.v3-right-log'));
  const cards = all('.v3-loc-card').map(box);
  const desktop = document.documentElement;
  const tools = box(document.querySelector('.v3-proto-switcher'));
  check(desktop.scrollWidth <= innerWidth && desktop.scrollHeight <= innerHeight, 'page overflow');
  check(seats.length === 7 && cards.length === 4, 'seat or location count');
  for (const seat of seats) {
    const r = box(seat);
    check(inView(r) && r.top >= tools.bottom, 'seat under toolbar');
    for (const resource of seat.querySelectorAll('.v3-opp-capsule__seat,.v3-opp-capsule__name,.v3-opp-capsule__mana-row,.v3-opp-capsule__seals')) {
      const q = box(resource);
      check(q.top >= r.top-1 && q.bottom <= r.bottom+1 && q.right <= r.right+1 && q.left >= r.left-1, 'seat resource ' + resource.className);
    }
  }
  for (const r of cards) {
    check(inView(r) && Math.abs(r.width - cards[0].width) <= 1 && r.top === cards[0].top, 'four equal locations');
    check(r.width >= 180 && (r.right <= rail.left || r.top >= rail.bottom), 'location/rail overlap');
  }
  for (const node of all('.v3-loc-title-button,.v3-opp-capsule__tarot,.v3-f05d-primary-btn,.v3-right-log__toggle,.v3-right-log__expand-btn,.v3-right-tab,.v3-f05d-step-arrow')) clickable(node);
  const field = box(document.querySelector('.v3-battlefield-stage'));
  check(field.right <= rail.left || field.top >= rail.bottom, 'overlay on battlefield strip');
  const tracks = [];
  for (const [selector, minimum] of [['.v3-f05d-hand-track',46],['.v3-f05d-skill-fan__track',36]]) {
    const track = document.querySelector(selector);
    const items = Array.from(track.children);
    const steps = items.slice(1).map((el,i) => el.offsetLeft - items[i].offsetLeft);
    const step = Math.min(...steps);
    check(step >= minimum, selector + ' step ' + step);
    if (n === 4) {
      check(items.length >= 22 && track.scrollWidth > track.clientWidth, selector + ' crowding not exercised');
      for (const item of items) {
        item.scrollIntoView({block:'nearest',inline:'center',behavior:'instant'});
        const r = box(item);
        check(item.contains(document.elementFromPoint(r.left+12,r.y+r.height/2)), selector + ' unreachable ' + item.className);
      }
      track.scrollLeft = 0;
    }
    tracks.push({selector, count:items.length, step, width:track.clientWidth, scroll:track.scrollWidth});
  }
  return { n, panel, viewport:[innerWidth, innerHeight], phase:document.querySelector('.v3-table-root').dataset.phase,
    width:cards[0].width, height:cards[0].height, seats:seats.length, tracks, pageWidth:desktop.scrollWidth };
}
await s.listen();
const b = await chromium.launch();
const report = { base:sha, browser:'Chromium ' + b.version(), pool, view:'local P1, layout samples are not full matches', cases:[] };
try {
  const p = await b.newPage({ reducedMotion:'reduce' });
  const errors = [];
  p.on('pageerror', e => { console.error('Page error:', e.stack); errors.push(e.message.slice(0,150)); });
  const url = s.resolvedUrls.local[0] + '?prototype=f04-live';
  for (const n of [4,7,0,1,2]) {
    await p.goto(url + (n ? '#' + n : ''), {waitUntil:'domcontentloaded'});
    if (n) await p.reload({waitUntil:'domcontentloaded'});
    const fan = p.locator('.v3-public-cards').first();
    await (n ? fan : p.locator('.v3-ground-row')).waitFor({timeout:22000});
    // The console now rests collapsed. Exercise the open layout by the same
    // control a player uses, and measure only after that state is visible.
    const consoleState = state => p.locator('.v3-right-log[data-console-state="' + state + '"]');
    await consoleState('S0').waitFor({timeout:3000});
    await p.locator('.v3-right-log__expand-btn').click({timeout:3000});
    for (const [width,height] of sizes) {
      await p.setViewportSize({width,height});
      await p.mouse.move(1,1);
      await p.waitForTimeout(350);
      for (const panel of ['open','closed']) {
        await consoleState(panel === 'open' ? 'S1' : 'S0').waitFor({timeout:3000});
        const result = await p.evaluate(measure, { n,panel });
        report.cases.push(result);
        if (!n || n === 4) await p.screenshot({path:out + (n ? 'stress-' : 'table-') + width + '-' + panel + '.png'});
        if (panel === 'closed') assert.ok(result.width > report.cases.at(-2).width, 'rail space not restored');
        await p.locator(panel === 'open' ? '.v3-right-log__toggle' : '.v3-right-log__expand-btn').click({timeout:3000});
        await p.mouse.move(1,1);
        await p.waitForTimeout(90);
      }
      if (!n) {
        const title = p.locator('.v3-loc-title-button').nth(1);
        await title.focus();
        await p.keyboard.press('Enter');
        await p.locator('.v3-f06a-inline-bf').waitFor({timeout:3000});
        await p.locator('.v3-right-tab').last().click();
        const scroll = await p.locator('.v3-right-tab-body').evaluate(el => {
          const tabs = el.previousElementSibling;
          const top = tabs.getBoundingClientRect().top;
          el.scrollTop = el.scrollHeight;
          return el.scrollTop > 0 && tabs.getBoundingClientRect().top === top;
        });
        assert.ok(scroll, 'long log must scroll internally');
        await p.locator('.v3-right-tab').first().click();
        await title.click();
        const event = p.locator('.v3-event-banner').first();
        await event.click();
        await p.locator('.v3-inspector-card__close').waitFor({timeout:3000});
        await p.keyboard.press('Escape');
        await p.waitForFunction(() => document.activeElement?.matches('.v3-event-banner'), null, {timeout:2000});
        continue;
      }
      if (n === 4) {
        const more = p.locator('.v3-opp-capsule').last().locator('.v3-f05b-more-btn');
        await more.click({timeout:2500});
        const close = p.locator('.v3-f05b-seat-extras .v3-f05b-popover__close');
        await close.click({timeout:2500});
        const hand = p.locator('.v3-f05d-hand-track .v3-hand-card').last();
        await hand.focus();
        await p.keyboard.press('Enter');
        await p.locator('.v3-card-mode-popover .is-inspect').click({timeout:2500});
        await p.locator('.v3-inspector-card__close').waitFor({timeout:2500});
        await p.keyboard.press('Escape');
        await p.mouse.move(1,1);
      }
      await fan.locator('.v3-mini-pub-card').nth(2).hover();
      await p.waitForTimeout(200);
      console.log(n,width,await fan.evaluate(el=>{
      const cs=[...el.children],rects=cs.map(c=>c.getBoundingClientRect());
      cs[3].classList.add('is-response-source-pulse');
      const r=rects[3],hit=cs[3].contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
      cs[3].classList.remove('is-response-source-pulse');
      const stage=el.closest('.v3-residents-stage'),seat=el.closest('.v3-medallion-unit');
      for(const unit of stage.querySelectorAll('.v3-medallion-unit')){
      if(unit.scrollWidth>unit.clientWidth+1||stage.scrollWidth>stage.clientWidth+1) throw Error('horizontal overflow');
      const ps=[...unit.querySelectorAll('.v3-attack-power')].map(c=>c.getBoundingClientRect());
      if(ps.some((r,i)=>ps.slice(i+1).some(q=>r.y===q.y&&q.x<r.right))) throw Error('pip overlap '+JSON.stringify(ps.map(p=>[p.left,p.right,p.y])));
      }
      if(stage.scrollHeight>stage.clientHeight+1) throw Error('vertical overflow '+stage.scrollHeight+'/'+stage.clientHeight);if(!hit) throw Error('response occluded');
      for(const c of stage.querySelectorAll('.v3-mini-pub-card')){
       c.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
       const box=c.getBoundingClientRect();
       if(!c.contains(document.elementFromPoint(box.x+6,box.y+8)))throw Error('card covered '+c.dataset.cardId);
      }
      stage.scrollTop=0;
      return [stage.clientWidth,stage.scrollWidth,stage.clientHeight,stage.scrollHeight,seat.clientWidth,seat.scrollWidth,cs.length,new Set(rects.map(r=>r.y)).size,rects[1].x-rects[0].x,hit]}));
      await p.mouse.move(1,1);
      await p.locator('.v3-residents-stage:has(.v3-public-cards)').first().screenshot({path:out+'compact-'+n+'-'+width+'.png',timeout:3000})
      {
      await fan.locator('.v3-mini-pub-card').first().focus();
      if(!await fan.locator('.v3-mini-pub-card').first().evaluate(el=>el === document.activeElement))throw Error('No keyboard focus');
      await p.locator('.v3-medallion-unit:has(.v3-public-cards) .v3-medallion-core-btn').first().click({timeout:2500});
      const panel=p.locator('.table-inspect-fan').filter({has:p.locator('.table-inspect-back')});
      if(await panel.locator('.table-inspect-back').count()!==1)throw Error('hidden back');
      await panel.screenshot({path:out+'inspect-'+n+'-'+width+'.png',timeout:3000});
      await p.keyboard.press('Escape');
      await panel.waitFor({state:'hidden',timeout:2500});
      if(errors.length)throw Error(errors.join(';'));
      await p.getByRole('slider').first().focus();
      await p.keyboard.press('ArrowRight');
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log('Verified', report.cases.length, 'layouts on', report.browser);
} finally {
  writeFileSync(out + 'metrics.json', JSON.stringify(report, null, 2));
  await b.close();
  await s.close();
}
