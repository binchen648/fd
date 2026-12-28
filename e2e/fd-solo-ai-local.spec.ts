import {expect,test} from '@playwright/test';


type RoomProof = {
  sameRoom:boolean;
  sameMatch:boolean;
  savedMatchId:string;
  restoredMatchId:string;
  seed:number;
  restoredSeed:number;
  host:string;
  viewer:string;
  restoredViewer:string;
  aiSeats:number;
  activeConfig:unknown;
  restoredConfig:unknown;
  defaultConfig:unknown;
  activePool:string;
  restoredPool:string;
  sameNextStep:boolean;
  sameTurn:boolean;
  sameRoster:boolean;
  rejectsEditedPool:boolean;
};

async function instrumentHandoff(page: import('@playwright/test').Page,worker:import('@playwright/test').Worker) {
  // Use Vite's resolved module URL so the probe and the app share the same class.
  // No production diagnostics/export and no serialized game state leave the tab.
  const module = await page.request.get('/src/session/local-room-runtime.ts');
  expect(module.ok()).toBeTruthy();
  const url = (await module.text()).match(/from\s+["']([^"']*match-room(?:\.ts|\.js)(?:\?[^"']*)?)["']/)?.[1];
  expect(url, 'Vite resolved MatchRoom source').toBeTruthy();
  await worker.evaluate(async url=>{
    const {MatchRoom,restoreMatchRoom} = await import(/* @vite-ignore */url);
    const startDraft=MatchRoom.prototype.startDraft;
    const step=MatchRoom.prototype.stepSoloAi;
    let lobbyRoom: InstanceType<typeof MatchRoom> | undefined;
    let entryRoom: InstanceType<typeof MatchRoom> | undefined;
    let entrySession: unknown;
    MatchRoom.prototype.startDraft=function(client:string,...args:unknown[]) {
      lobbyRoom=this;
      return startDraft.call(this,client,...args);
    };
    MatchRoom.prototype.stepSoloAi=function(client:string) {
      if (!entryRoom) {
        entryRoom=this;
        entrySession=this.session;
      }
      return step.call(this,client);
    };
    (globalThis as unknown as Window & {handoffProof?:()=>RoomProof|undefined}).handoffProof=()=>{
      if(!entryRoom || !lobbyRoom) return;
      const active=entryRoom;
      const client=active.hostClientId;
      const live=active.getProjection(client);
      const snapshot=JSON.parse(JSON.stringify(active.serializeRoom()));
      const persistence=active.getPersistenceContext();
      const restored=restoreMatchRoom(snapshot,persistence);
      const rebuilt=restored.getProjection(client);
      let rejectsEditedPool=false;
      try { restoreMatchRoom({...snapshot,eventPoolId:'event-set.moon_holy_grail'},persistence); }
      catch { rejectsEditedPool=true; }
      // Compare the first native action (or human pause) on two freshly restored copies.
      const reference=restoreMatchRoom(snapshot,persistence);
      const one=reference.stepSoloAi(client);
      const two=restored.stepSoloAi(client);
      return {
        sameRoom:lobbyRoom===active, sameMatch:lobbyRoom.session===entrySession,
        savedMatchId:live.match?.matchId,restoredMatchId:rebuilt.match?.matchId,
        seed:active.seed,restoredSeed:restored.seed,host:client,
        viewer:live.viewer.playerId,restoredViewer:rebuilt.viewer.playerId,
        aiSeats:live.seats.filter((seat:{controller:string})=>seat.controller==='ai').length,
        activeConfig:active.session.getAiSeatConfig('p2'),restoredConfig:restored.session.getAiSeatConfig('p2'),
        defaultConfig:restored.session.getAiSeatConfig('p3'),
        activePool:active.session.eventPoolId,restoredPool:restored.session.eventPoolId,
        sameNextStep:JSON.stringify(one)===JSON.stringify(two),
        sameTurn:live.match?.view.revision===rebuilt.match?.view.revision &&
          live.match?.round===rebuilt.match?.round && live.match?.phase===rebuilt.match?.phase &&
          live.match?.priorityPlayerId===rebuilt.match?.priorityPlayerId &&
          JSON.stringify(live.match?.view.legalActions)===JSON.stringify(rebuilt.match?.view.legalActions),
        sameRoster:active.session.pairings.length===7 &&
          JSON.stringify(active.session.pairings)===JSON.stringify(restored.session.pairings),
        rejectsEditedPool,
      };
    };
  },url!);
}
test('local solo lobby drafts once, reuses its room and reaches an isolated human view',async({page})=>{
 const failures:string[]=[];
 page.on('pageerror',error=>failures.push(error.message));
 await page.addInitScript(()=>{ Math.random=()=>0.314159; });
 await page.goto('/?prototype=peripheral-ui');
 const workerReady=page.waitForEvent('worker',w=>w.url().includes('local-room.worker'));
 await page.getByLabel('主菜单核心入口').getByRole('button').first().click();

 await page.getByRole('button',{name:'全部进阶'}).click();
 await page.getByRole('button',{name:/创建房间/}).click();
 await expect(page.getByLabel('房间准备界面')).toBeVisible();
 const worker=await workerReady;
 await instrumentHandoff(page,worker);
 await page.getByRole('button',{name:/盛夏/}).click();
 await expect(page.getByText('已选 · 盛夏')).toBeVisible();
 const modes=page.getByRole('group',{name:'全体 AI 模式'});
 await expect(modes.getByRole('button',{name:'全部进阶'})).toHaveAttribute('aria-pressed','true');
 await page.getByLabel('P2 调整 AI 性格').click();
 const p2Archetype=page.getByLabel('P2 AI 性格');
 await expect(p2Archetype).toHaveValue('auto');
 await p2Archetype.selectOption('control');
 await modes.getByRole('button',{name:'全部普通'}).click();
 await expect(page.getByText(/^普通 ·/)).toHaveCount(6);
 await modes.getByRole('button',{name:'全部进阶'}).click();
 await expect(page.getByText(/^进阶 ·/)).toHaveCount(6);
 await expect(p2Archetype).toHaveValue('control');
 await expect(page.getByLabel('P3 AI 性格')).toHaveValue('auto');
 await page.getByRole('button',{name:/开始抽卡选人/}).click();
 await expect(modes).toHaveCount(0);
 await expect(page.getByLabel('抽取御主界面')).toBeVisible();
 await page.getByLabel('御主候选卡').getByRole('radio').first().click();
 await page.locator('.fd-draft-actions button').click();
 await expect(page.getByLabel('抽取从者界面')).toBeVisible();
 await page.getByLabel('从者候选卡').getByRole('radio').first().click();
 await page.locator('.fd-draft-actions button').click();
 await expect(page.locator('[data-prototype-version="f04-live-runtime"]')).toBeVisible();
 const speed=page.getByLabel('AI 行动速度');
 await expect(speed).toHaveValue('1');
 await speed.selectOption('2');
 await expect(speed).toHaveValue('2');
 await speed.selectOption('0');
 await expect(speed).toHaveValue('0');
 await expect(page.getByLabel('切换视角客户端')).toHaveCount(0);
 await expect(page.getByRole('button',{name:/QA:|保存快照|回档快照/})).toHaveCount(0);
 const checkbox=page.getByRole('checkbox',{name:/跳过 AI 裁定/});
 await expect(checkbox).toHaveCount(0);
 const readProof=()=>worker.evaluate(()=>(globalThis as unknown as Window & {handoffProof?:()=>RoomProof|undefined}).handoffProof?.());
 // The probe returns only identity/config facts from the exact room used by the
 // real table's timer, and the result of native signed restore inside Chromium.
 await expect.poll(async()=>Boolean(await readProof()),{timeout:10000}).toBe(true);
 const proof=await readProof();
 expect(proof).toMatchObject({
   sameRoom:true,sameMatch:true,seed:382742,restoredSeed:382742,host:'local-host',
   viewer:'p1',restoredViewer:'p1',aiSeats:6,
   activeConfig:{difficulty:'advanced',archetype:'control'},
   restoredConfig:{difficulty:'advanced',archetype:'control'},
   defaultConfig:{difficulty:'advanced'},
   activePool:'event-set.midsummer',restoredPool:'event-set.midsummer',
   sameNextStep:true,sameTurn:true,sameRoster:true,rejectsEditedPool:true,
 });
 expect(proof?.savedMatchId).toBeTruthy();
 expect(proof?.restoredMatchId).toBe(proof?.savedMatchId);
 expect(failures).toEqual([]);
});
