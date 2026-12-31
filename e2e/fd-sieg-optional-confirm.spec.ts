import { expect, test, type Locator, type Page } from '@playwright/test';
import { spawn, type ChildProcess } from 'node:child_process';
import type { MatchRoomProjection, ClientRoomMessage, ServerRoomMessage } from '@fd/rules';

type Fixture = { origin: string; roomId: string; clientId: string; reconnectToken: string; sourceHead: string };
let child: ChildProcess | undefined;
async function startFixture(): Promise<Fixture> {
  child = spawn(process.execPath, ['--import','tsx','e2e/support/start-sieg-optional-fixture-server.ts'], { cwd: process.cwd(), stdio:['ignore','pipe','pipe'] });
  return new Promise((resolve,reject) => {
    let out='', errors='';
    child!.stderr!.on('data', chunk => { errors += String(chunk); });
    child!.once('error', reject);
    child!.once('exit', code => reject(Error(`Fixture exited ${code}: ${out}\n${errors}`)));
    child!.stdout!.on('data', chunk => {
      out += String(chunk);
      const match = out.match(/SIEG_FIXTURE_READY (\{[^\n]+\})\n/);
      if(match) { try { resolve(JSON.parse(match[1]!)); } catch(error) { reject(error); } }
    });
  });
}
test.afterEach(async () => {
  const p = child; child = undefined;
  if(p && p.exitCode===null && p.signalCode===null) await new Promise<void>(resolve => { p.once('exit',()=>resolve()); p.kill(); });
});

async function hitAndClick(locator: Locator, phone: boolean) {
  await expect(locator).toBeVisible();
  await expect(locator).toBeEnabled();
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  if(phone) { expect(box!.width).toBeGreaterThanOrEqual(44); expect(box!.height).toBeGreaterThanOrEqual(44); }
  expect(await locator.evaluate(el => { const r=el.getBoundingClientRect(); const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2); return !!hit && el.contains(hit); })).toBe(true);
  if(phone) await locator.tap(); else await locator.click();
}

for (const phone of [false,true]) {
  test.describe(phone ? 'Mobile real touch' : 'Desktop',()=>{
    test.use({ viewport: phone ? {width:852,height:393} : {width:1440,height:900}, hasTouch: phone });
    test('native Sieg at eleven mana confirms exactly two attacks although a third is legal, after reload', async ({page},testInfo)=>{
      const fixture=await startFixture();
      const projections: MatchRoomProjection[]=[];
      const commands: ClientRoomMessage[]=[];
      const errors: Extract<ServerRoomMessage,{type:'server:error'}>[]=[];
      page.on('websocket', socket=>{
        if(!socket.url().includes(`/rooms/${fixture.roomId}`)) return;
        socket.on('framesent',frame=>{ const m=JSON.parse(String(frame.payload)); if(m.type==='client:dispatch_command'||m.type==='client:end_turn') commands.push(m); });
        socket.on('framereceived',frame=>{ const m=JSON.parse(String(frame.payload)); if(m.type==='server:projection') projections.push(m.projection); if(m.type==='server:error') errors.push(m); });
      });
      // Legitimate room credential issued by the local server, same-origin entry;
      // the real app itself persists and reconnects this seat on browser reload.
      const params=new URLSearchParams({roomId:fixture.roomId,clientId:fixture.clientId,token:fixture.reconnectToken});
      await page.goto(`${fixture.origin}/?${params}`);
      const latest=()=>projections.at(-1)!;
      const view=()=>latest()?.match?.view;
      await expect.poll(()=>latest()?.viewer.playerId).toBe('p1');
      await expect.poll(()=>latest()?.match?.priorityPlayerId).toBe('p1');
      await expect(page.locator('[data-prototype-version="f04-live-runtime"]')).toBeVisible();
      expect(view()?.players.find(p=>p.id==='p1')?.mana).toBe(11);
      expect(view()?.playSummary?.attackAllowance).toBe(3);
      const skip=page.getByRole('button',{name:'不进行常规移动',exact:true});
      await skip.click();
      await expect.poll(()=>view()?.actionTurn?.movement).toBe('skipped');
      if(phone) await page.getByTestId('mobile-tab-hand').tap();
      const handIds=()=>new Set(view()!.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId));
      const stageOptions=()=> view()!.legalActions.filter(a=>a.type==='stage_attack_card'&&!a.faceDown&&handIds().has(a.cardInstanceId));
      const ids:string[]=[];
      for(let n=0;n<2;n++) {
        const option=stageOptions().find(a=>a.type==='stage_attack_card'&&!ids.includes(a.cardInstanceId));
        if(!option || option.type!=='stage_attack_card') throw Error('Expected a genuine hand card staging option');
        ids.push(option.cardInstanceId);
        const card=page.locator(`.v3-hand-card[data-card-id="${option.cardInstanceId}"]`);
        await expect(card).toBeVisible();
        if(phone) {
          await card.tap();
          await hitAndClick(page.getByTestId('mobile-hand-action-play').and(page.locator('.is-face-up')),true);
        } else {
          await card.click();
          const menu=page.locator('.v3-card-mode-popover__btn.is-face-up');
          if(await menu.isVisible()) await menu.click();
        }
        await expect.poll(()=>view()?.stagedAttacks?.find(s=>s.playerId==='p1')?.cards.length).toBe(n+1);
      }
      const third=stageOptions().find(a=>a.type==='stage_attack_card'&&!ids.includes(a.cardInstanceId));
      if(!third||third.type!=='stage_attack_card') throw Error('Third attack must actually remain legal');
      const confirmOffered=()=>view()?.legalActions.some(a=>a.type==='confirm_staged_attack');
      expect(confirmOffered()).toBe(true);
      const beforeReload=projections.length;
      await page.reload();
      await expect.poll(()=>projections.length).toBeGreaterThan(beforeReload);
      await expect.poll(()=>view()?.stagedAttacks?.find(s=>s.playerId==='p1')?.cards.length).toBe(2);
      expect(stageOptions().some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===third.cardInstanceId)).toBe(true);
      expect(confirmOffered()).toBe(true);
      if(phone) await page.getByTestId('mobile-tab-hand').tap();
      const thirdCard=page.locator(`.v3-hand-card[data-card-id=\"${third.cardInstanceId}\"]`);
      await expect(thirdCard).toBeVisible();
      await expect(thirdCard).not.toHaveClass(/is-unplayable/);
      const confirm=phone ? page.getByTestId('mobile-action-confirm-staged') : page.getByRole('button',{name:'确认出牌',exact:true});
      await page.screenshot({path:testInfo.outputPath('two-staged-third-optional.png')});
      await hitAndClick(confirm,phone);
      await expect.poll(()=>view()?.actionTurn?.regularPlay).toBe('complete');
      expect(view()?.playSummary?.attacksDeclaredThisRound).toBe(2);
      expect(view()?.cards.filter(c=>ids.includes(c.instanceId)&&c.zone==='attack_area')).toHaveLength(2);
      expect(view()?.cards.find(c=>c.instanceId===third.cardInstanceId)?.zone).toBe('hand');
      expect(view()?.stagedAttacks?.find(s=>s.playerId==='p1')?.cards??[]).toEqual([]);
      expect(commands.filter(m=>m.type==='client:dispatch_command'&&m.command.type==='stage_attack_card')).toHaveLength(2);
      expect(commands.filter(m=>m.type==='client:dispatch_command'&&m.command.type==='confirm_staged_attack')).toHaveLength(1);
      expect(errors).toEqual([]);
      await testInfo.attach('real-ws-evidence',{body:JSON.stringify({sourceHead:fixture.sourceHead,phone,staged:ids,optionalThird:third.cardInstanceId,confirmed:1,finalCount:view()?.playSummary?.attacksDeclaredThisRound,regularPlay:view()?.actionTurn?.regularPlay}),contentType:'application/json'});
    });
  });
}
