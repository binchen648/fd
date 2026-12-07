import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {advanceAbilityPhase,calculateCardPower,cardManaCost,initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
import {getEffectiveCardAttributes} from '../packages/rules/src/ability/card-instance-state';
const lib=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
const enkidu='servant.enkidu',s1=enkidu+'.skill.sc-enkidu-1',s2=enkidu+'.skill.sc-enkidu-2';
const humans=['p1','p2','p3','p4','p5','p6','p7'];
const groups=[
 [enkidu,'servant.mordred','servant.atalanta','servant.gil','servant.saber','servant.robin','servant.boudica'],
 ['servant.shuten','servant.arthur','servant.sitonai','servant.chiron','servant.tristan','servant.iskandar','servant.vlad'],
 ['servant.okita','servant.nero','servant.arthur','servant.atalanta','servant.gil','servant.mordred','servant.cu'],
];
it('publishes the literal ruling on the card details and never sends old Chains copy',()=>{
 const expected='（加强）\n【真名解放】\n下列效果选择一项：\n行动阶段：跟此牌一同打出的另一张攻击威力翻倍\n行动阶段：你的战场除你以外的所有人无法使用宝具';
 const card=lib.cards.find((c:{id:string})=>c.id===s2)!;
 expect(card.printedText).toBe(expected);
 expect(lib.rules.cards[s2].abilities.find((a:{id:string})=>a.id==='sc-enkidu-2.enuma-choice')?.printedClause)
  .toBe(expected.split('\n').slice(2).join('\n'));
 expect(lib.rules.cards[s2].abilities.find((a:{id:string})=>a.id==='sc-enkidu-2.enuma-choice').targets[0].options.map((o:{label:string})=>o.label)).toEqual(expected.split('\n').slice(3).map(line=>line.split('：')[1]));
});
it('opens and restores all seventeen real compiled candidates in three legal seven-seat groups',async()=>{
 const api=await import('../packages/rules/src/match-session');
 expect(new Set(groups.flat()).size).toBe(17);
 for(const group of groups){
  const m=api.createMatchSession({seed:20261205,startingServantIds:group,humanPlayerIds:humans});
  const q=api.restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
  for(const id of group){
   const p=q.state.players.find(x=>x.servantCardId===id)!;
   const cards=q.state.cards.filter(c=>c.ownerPlayerId===p.id);
   expect(cards.filter(c=>c.zone==='skill'&&c.definitionId.startsWith(id+'.'))).toHaveLength(3);
   expect(cards.filter(c=>['hand','deck'].includes(c.zone))).toHaveLength(12);
  }
 }
 expect(lib.rules.cards[s2].abilities.some((a:{id:string})=>a.id==='sc-enkidu-2.enuma-choice')).toBe(true);
 expect(lib.rules.cards[s2].abilities.some((a:{id:string})=>a.id==='sc-enkidu-2.chains-of-heaven')).toBe(false);
});
it('retains two genuine deck cards through native cleanup and signed restores, then replays at the retained top cost with the retained properties',async()=>{
 const api=await import('../packages/rules/src/match-session');
 let m=api.createMatchSession({seed:20261205,startingServantIds:groups[0]!,humanPlayerIds:humans});
 const pid=m.state.players.find(p=>p.servantCardId===enkidu)!.id;
 const source=m.state.cards.find(c=>c.definitionId===s1&&c.ownerPlayerId===pid)!.instanceId;
 const stackZone='enkidu-stack:'+source;
 const stack=()=>m.state.cards.filter(c=>c.zone===stackZone).map(c=>c.instanceId);
 const zone=()=>m.state.cards.find(c=>c.instanceId===source)?.zone;
 const play=(cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const r=m.dispatchPlayerAction(pid,cmd);expect(r.ok,JSON.stringify({cmd,rejection:r.rejection,round:m.state.round,actions:m.getPlayerView(pid).legalActions.slice(0,8)})).toBe(true);
 };
 function setupRound(ids:string[],round:number){
  const st=m.state,p=st.players.find(p=>p.id===pid)!;
  const mode=(st as unknown as {modeState:Record<string,unknown>}).modeState;delete mode.roundOpening;delete mode.matchReveal;
  st.eventPlacements=[];st.currentSituationModifiers=[];st.battleResults=[];st.round.activePhase='action';st.round.prioritySeat=p.seat;st.round.startingSeat=p.seat;
  p.mana=15;p.locationId='shinto';
  if(round===1){
   for(const x of st.players) {x.mana=15;x.vp=10;x.locationId=x.id===pid?'shinto':'magic_workshop';}
   const pack=st.abilityRuntime!.pack;delete st.abilityRuntime;initializeAbilityRuntime(st,pack);
  }
  for(const c of st.cards)if(c.ownerPlayerId===pid&&c.zone==='hand')c.zone='deck';
  const picked=ids.map(id=>{
   const c=st.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId===id&&c.zone==='deck')!;
   expect(c,id).toBeDefined();c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:pid};return c.instanceId;
  });
  expect(st.round.roundNumber).toBe(round);initializeActionTurns(st);
  return picked;
 }
 function closeAndReload(next:number){
  (m as unknown as {discardRoundAttackAreaCards:()=>void}).discardRoundAttackAreaCards();
  expect(zone()).toBe('skill');
  advanceAbilityPhase(m.state,'action',next);
  m=api.restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
  expect(zone()).toBe('skill');
 }
 function playSkill(pair:string){
  const p=m.state.players.find(p=>p.id===pid)!;
  const before=p.mana;
  play({type:'skip_normal_move'});
  for(const cardInstanceId of [pair,source])play({type:'stage_attack_card',cardInstanceId});
  play({type:'confirm_staged_attack'});
  expect(zone()).toBe('attack_area');
  return before-m.state.players.find(p=>p.id===pid)!.mana;
 }
 function attach(cardId:string){
  play({type:'activate_ability',cardInstanceId:source,abilityId:'sc-enkidu-1.stack'});
  play({type:'choose_target',decisionId:m.getPlayerView(pid).pendingDecision!.id,selectedIds:[cardId]});
 }
 let [pair,first]=setupRound(['card.cardb1','card.cardq3','card.cardb2'],1);
 expect(playSkill(pair!)).toBe(1);
 attach(first!);expect(stack()).toEqual([first]);
 closeAndReload(2);expect(stack()).toEqual([first]);
 let second:string|undefined;
 [pair,second]=setupRound(['card.cardq2','card.carda3','card.cardb2'],2);
 expect(cardManaCost(m.state,source)).toBe(0);
 expect(playSkill(pair!)).toBe(0);
 expect(getEffectiveCardAttributes(m.state,source)).toEqual(['迅捷']);
 attach(second!);expect(stack()).toEqual([first,second]);
 closeAndReload(3);expect(stack()).toEqual([first,second]);
 [pair]=setupRound(['card.carda1','card.carda2','card.cardb2'],3);
 expect(playSkill(pair!)).toBe(0);
 expect(getEffectiveCardAttributes(m.state,source)).toEqual(['魔术']);
 expect(calculateCardPower(m.state,source).value).toBe(4);
 expect(stack()).toEqual([first,second]);
 const other=humans.find(x=>x!==pid)!;
 expect(m.getPlayerView(other).cards.some(c=>c.instanceId===first||c.instanceId===second)).toBe(false);
});


it('Maiya Support Shot really joins Enkidu attack but is not his regular pair',async()=>{
 const api=await import('../packages/rules/src/match-session');
 const {finishOpening}=await import('../packages/rules/tests/acceptance/seven-roster-test-helpers');
 const roster=groups[0]!;
 let m=api.createMatchSession({seed:20260907,startingServantIds:roster,humanPlayerIds:humans});
 for(let seed=20260908;seed<20260913 && m.state.players.some(p=>p.servantCardId===enkidu&&p.masterCardId==='master.maiya');seed++)
  m=api.createMatchSession({seed,startingServantIds:roster,humanPlayerIds:humans});
 finishOpening(m);
 const p=m.state.players.find(p=>p.servantCardId===enkidu)!;
 const maiya=m.state.players.find(p=>p.masterCardId==='master.maiya')!;
 expect(maiya.id).not.toBe(p.id);
 const pid=p.id, mid=maiya.id, s=m.state;
 const getter=(id:string)=>m.state.players.find(p=>p.id===id)!;
 const find=(id:string)=>m.state.cards.find(c=>c.instanceId===id)!;
 const send=(pid:string,cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const r=m.dispatchPlayerAction(pid,cmd);expect(r.ok,JSON.stringify({cmd,rejection:r.rejection})).toBe(true);
 };
 const choose=(pid:string,ids:string[])=>{
  const d=m.getPlayerView(pid).pendingDecision!;
  expect(d).toBeDefined();send(pid,{type:'choose_target',decisionId:d.id,selectedIds:ids});
 };
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='advance';s.round.prioritySeat=maiya.seat;s.round.startingSeat=maiya.seat;
 for(const x of s.players){x.mana=15;x.vp=10;x.locationId='magic_workshop';}
 maiya.locationId='recon';p.locationId='shinto';
 const command=s.cards.find(c=>c.definitionId==='master.maiya.skill.military'&&c.ownerPlayerId===mid)!;
 const shot=s.cards.find(c=>c.definitionId==='master.maiya.deck.support-shot'&&c.ownerPlayerId===mid)!;
 const before=maiya.mana;
 send(mid,{type:'activate_ability',cardInstanceId:command.instanceId,abilityId:'military.attach-support-shot'});
 choose(mid,[pid]);
 expect(getter(mid).mana).toBe(before-2);
 expect(find(shot.instanceId)).toMatchObject({zone:'attack_area',ownerPlayerId:mid,controllerPlayerId:pid});
 expect(m.state.abilityRuntime!.cardState[shot.instanceId]?.active).toBe(true);
 expect((m.state.abilityRuntime!.attackPlayFacts??[]).some(f=>f.instanceId===shot.instanceId)).toBe(false);
 advanceAbilityPhase(m.state,'action');
 m.state.round.prioritySeat=getter(pid).seat;
 m.state.round.startingSeat=getter(pid).seat;
 initializeActionTurns(m.state);
 for(const c of m.state.cards)if(c.ownerPlayerId===pid&&c.zone==='hand')c.zone='deck';
 const partner=m.state.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId==='card.cardb2'&&c.zone==='deck')!;
 partner.zone='hand';partner.visibility={scope:'owner_only',ownerPlayerId:pid};
 const np=m.state.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId===s2)!;
 send(pid,{type:'skip_normal_move'});
 for(const cardInstanceId of [partner.instanceId,np.instanceId])
  send(pid,{type:'stage_attack_card',cardInstanceId});
 send(pid,{type:'confirm_staged_attack'});
 const shotPower=calculateCardPower(m.state,shot.instanceId).value, regular=calculateCardPower(m.state,partner.instanceId).value;
 expect(shotPower).toBe(0);
 send(pid,{type:'activate_ability',cardInstanceId:np.instanceId,abilityId:'sc-enkidu-2.enuma-choice'});
 choose(pid,['double']);
 expect(m.state.abilityRuntime!.pendingDecision?.candidates).toEqual([partner.instanceId]);
 const pending=m.getPlayerView(pid).pendingDecision!;
 expect(m.dispatchPlayerAction(pid,{type:'choose_target',decisionId:pending.id,selectedIds:[shot.instanceId]}).ok).toBe(false);
 choose(pid,[partner.instanceId]);
 expect(calculateCardPower(m.state,partner.instanceId).value).toBe(2*regular);
 expect(calculateCardPower(m.state,shot.instanceId).value).toBe(shotPower);
});
