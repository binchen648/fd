import {chromium} from 'playwright';
import {createServer} from 'vite';
const home=process.cwd();
const root=home+'/apps/client';
const captureDir=process.env.FD_BEAT_EVIDENCE || home+'/artifacts/phase-beats';
await (await import('node:fs/promises')).mkdir(captureDir,{recursive:true});
const server=await createServer({root,configFile:false,plugins:[(await import('@vitejs/plugin-react')).default()],resolve:{alias:{'@':root+'/src'}},cacheDir:home+'/apps/client/node_modules/.vite-live',server:{watch:null,hmr:false,host:'127.0.0.1',port:32561,strictPort:true}});
await server.listen();
const browser=await chromium.launch({headless:true});
try {
const page=await browser.newPage({baseURL:'http://127.0.0.1:32561',viewport:{width:1440,height:900},reducedMotion:'no-preference'});
page.setDefaultTimeout(14000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,240))});
await page.addInitScript(()=>{Math.random=()=>0.314159;});
await page.goto('/?prototype=peripheral-ui');
const url=(await (await page.request.get('/src/prototype/peripheral/FdPeripheralApp.tsx')).text()).match(/from\s+["']([^"']*\/match-room\.ts(?:\?[^"']*)?)["']/)?.[1];
await page.evaluate(async url=>{
 const {MatchRoom}=await import(url);

 const step=MatchRoom.prototype.stepSoloAi;
 window.rows=[];window.beats=[];
 MatchRoom.prototype.stepSoloAi=function(...args){
   window.live=this;
   const result=step.apply(this,args);
   window.rows.push([this.session.state.round.roundNumber,this.session.state.round.activePhase,result.playerId,result.actionType||result.pauseReason]);
   return result;
 };
 let last;
 const observe=()=>{
   const beat=document.querySelector('[data-table-beat]');
   const content=beat?.querySelector('.fd-beat-content');
   if(content&&last!==content){
     last=content;
     window.beats.push([beat.dataset.tableBeat,content.textContent]);
   }
 };
 new MutationObserver(observe).observe(document.body,{childList:true,subtree:true});
},url);
await page.getByLabel('主菜单核心入口').getByRole('button').first().click();
await page.getByText('连接设置 · 多人联机').click();
await page.getByLabel('对局模式').selectOption('local_7p');
await page.getByRole('button',{name:/创建房间/}).click();
await page.getByRole('button',{name:/盛夏/}).click();
await page.getByRole('button',{name:/开始抽卡选人/}).click();
for(const unit of ['御主','从者']) {
 await page.getByLabel(unit+'候选卡').getByRole('radio').first().click();
 await page.locator('.fd-draft-actions button').click();
}
await page.getByLabel("AI 行动速度").selectOption("0");

await page.getByLabel('特效倍速设置').selectOption('1.5');
const captures=['event','flip','power','award'].map(kind=>page.locator('[data-table-beat='+kind+']').waitFor({timeout:65000}).then(async()=>{
  await page.waitForTimeout(270);await page.screenshot({path:captureDir+'/beat-'+kind+'.jpg',quality:75});
}).catch(()=>{}));
let seen=0;
for(let k=0;k<28;k++){
 await page.waitForFunction(n=>{const rows=window.rows;return rows.length>n&&(rows.at(-1)[0]>1||['human_input','host_directive','no_legal_action','backend_rejection'].includes(rows.at(-1)[3]))},seen,{timeout:25000});
 const rows=await page.evaluate(()=>window.rows);seen=rows.length;console.log('latest',rows.at(-1));
 if(rows.at(-1)[0]>1||rows.at(-1)[3]!=='human_input')break;
 const sel=['.v3-f05d-primary-btn.is-end:enabled','.v3-f05d-primary-btn.is-confirm:enabled','.v3-f05d-sec-btn:not(:has-text("撤回"))','.v3-target-banner','.v3-hand-card[data-table-submit=stage_attack_card]','.v3-hand-card:enabled','[data-table-submit=decline_this_window]'];
 let hit=false;
 for(const candidate of sel){
  const el=page.locator(candidate).first();if(!await el.isVisible())continue;
  await el.focus();await page.keyboard.press('Enter');
  if(candidate==='.v3-hand-card:enabled'){
   const choice=page.locator('[role=menuitem][data-table-submit=stage_attack_card]').first();if(await choice.isVisible())await choice.click();
  }
  hit=true;break;
 }
 if(!hit){console.log(await page.locator('button:enabled').evaluateAll(btn=>btn.slice(-20).map(b=>b.className+':'+b.textContent.slice(0,16))));break}
}

await page.waitForFunction(()=>!document.querySelector('[data-table-beat]'),null,{timeout:50000});
const frames=await page.evaluate(()=>window.beats);
console.log('frames',JSON.stringify(frames));
console.log('errors',JSON.stringify(errors));
const facts=await page.evaluate(()=>window.live.getProjection(window.live.hostClientId).match.logs
 .filter(x=>x.round===1&&['event_placed','situation_applied','event_revealed','battle_resolved','battle_scored','phase_started','battle_decisions_completed'].includes(x.type))
 .map(x=>[x.type,x.phase,x.payload?.extraSituationId,x.payload?.placement?.visibility?.scope]));
console.log('public facts',JSON.stringify(facts));
const openLog=page.locator('.v3-right-log__expand-btn');
if (await openLog.isVisible()) await openLog.click();
await page.getByRole('tab',{name:/行动与被动日志/}).click();
const journal=page.locator('.v3-f06a-log-root');
await journal.getByRole('tab',{name:'R1',exact:true}).click();
const history=await journal.innerText();
const required=[/你[^\n]*[\s\S]*打出《/,/暗置打出一张牌/,/获胜/,/战力对比/,/战果到账|胜利与地点战果|已列战果合计/,/人类神话·雷电降临/,/魔力 \+2/,/海上飞行者/];
const missing=required.filter(text=>!text.test(history)).map(String);
const noise=history.match(/提交选择|提交攻击|提交出牌|提交发动请求|准备出牌|操作未获准|对局进展|进入战后处理/);
if(missing.length||noise)throw Error(JSON.stringify({missing,noise:noise?.[0],history:history.slice(0,1750)}));
const logged=await journal.locator('[data-f06a-log-id]').allInnerTexts();
const playedBy=logged.filter(line=>/打出《|暗置打出一张牌/.test(line));
const sevenSeats=[/远野秋叶/, ...Array.from({length:6},(_,i)=>new RegExp('P'+(i+2)+' '))];
if(sevenSeats.some(name=>!playedBy.some(row=>name.test(row))))throw Error('a seat has no confirmed play in the R1 journal');
if(playedBy.some(row=>/暗置打出一张牌《/.test(row)))throw Error('a hidden card face leaked into the journal');
if(frames.some(([,line])=>line.includes('未记录到效果变化') && /魔力 [+-]\d/.test(line)))throw Error('mana settlement labelled as no change');
console.log('player journal: earlier R1 plays, anonymous dark play, event face, Tesla mana, wins and credited awards; no command rows');
if(errors.length||['situation','event','deploy','action','flip','power','winner','award'].some(kind=>!frames.some(x=>x[0]===kind))||frames.filter(x=>x[0]==='phase').length!==2)throw Error('missing live beats');
}finally{await browser.close();await server.close()}
