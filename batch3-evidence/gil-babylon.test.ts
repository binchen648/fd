import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {initializeActionTurns,initializeAbilityRuntime} from '../packages/rules/src/ability/interpreter';
import {getEffectiveCardAttributes} from '../packages/rules/src/ability/card-instance-state';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';

const pilot=JSON.parse(readFileSync('batch3-evidence/gil-babylon-pilot.json','utf8'));
const lib=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
const id='servant.gil.skill.sc-gil-2';
const players=['p1','p2','p3','p4','p5','p6','p7'];
const groups=[
 ['servant.gil','servant.saber','servant.robin','servant.boudica','servant.shuten','servant.nero','servant.arthur'],
 ['servant.gil','servant.sitonai','servant.chiron','servant.tristan','servant.iskandar','servant.vlad','servant.cu'],
];

async function setup(mana=12, stagePair=false){
 const api=await import('../packages/rules/src/match-session');
 const m=api.createMatchSession({seed:20261205,humanPlayerIds:players,startingServantIds:groups[0]!});
 const s=m.state;
 const p=s.players.find(p=>p.servantCardId==='servant.gil')!;
 const other=s.players.find(q=>q.id!==p.id)!;
 const source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===id)!;
 const partner=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='card.cardb3'&&['hand','deck'].includes(c.zone))!;
 expect(partner).toBeDefined();
 for(const c of s.cards) if(c.ownerPlayerId===p.id&&c.zone==='hand') c.zone='deck';
 partner.zone='hand';
 partner.visibility={scope:'owner_only',ownerPlayerId:p.id};
 const flags=(s as unknown as {modeState:Record<string,unknown>}).modeState;
 delete flags.roundOpening;delete flags.matchReveal;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='action';s.round.prioritySeat=p.seat;
 p.locationId='shinto';other.locationId='shinto';p.mana=mana;
 const pack=s.abilityRuntime!.pack;delete s.abilityRuntime;
 initializeAbilityRuntime(s,pack);initializeActionTurns(s);
 type Cmd=Parameters<typeof m.dispatchPlayerAction>[1];
 const send=(action:Cmd)=>m.dispatchPlayerAction(p.id,action);
 const must=(action:Cmd)=>{const r=send(action);expect(r.ok,JSON.stringify({action,rejection:r.rejection})).toBe(true);return r;};
 must({type:'skip_normal_move'});
 if(stagePair) must({type:'stage_attack_card',cardInstanceId:partner.instanceId});
 const stage={type:'stage_attack_card',cardInstanceId:source.instanceId} as const;
 return {m,p,other,source,partner,send,must,stage,api};
}
it('admits only the exact X selection contract at authoring',()=>{
 expect(loadAuthoringJson(pilot).report).toEqual([]);
 for(const mutate of [
  (c:any)=>{c.playSelection.costPerAttribute=2;},
  (c:any)=>{c.playSelection.attributes=['力量','魔术','特殊'];},
  (c:any)=>{c.playSelection.attributes=['力量','力量','魔术'];},
  (c:any)=>{c.cardFace.cost.formula={op:'const',value:0};},
  (c:any)=>{delete c.playSelection;},
  (c:any)=>{c.id='servant.gil.skill.spoof';},
 ]){
  const pack=structuredClone(pilot);
  mutate(pack.cards.find((c:{id:string})=>c.id===id));
  expect(loadAuthoringJson(pack).report).toEqual(expect.arrayContaining([expect.objectContaining({status:'unsupported'})]));
 }
});
it.each([0,3,7])('commits X and printed attributes only when confirming the exact built batch (choice %s)',async mask=>{
 const {m,p,other,source,partner,send,must,stage}=await setup(12,true);
 expect(send({type:'play_card',cardInstanceId:source.instanceId}).ok).toBe(false);
 expect(send({...stage,faceDown:true}).ok).toBe(false);
 must(stage);
 const pending=m.getPlayerView(p.id).pendingDecision!;
 expect(pending.candidates).toContain('gil-babylon:'+mask);
 expect(m.getPlayerView(other.id).pendingDecision).toBeUndefined();
 expect(m.getPlayerView(other.id).cards.some(c=>c.instanceId===source.instanceId)).toBe(false);
 expect(m.dispatchPlayerAction(other.id,{type:'choose_target',decisionId:pending.id,selectedIds:['gil-babylon:'+mask]}).ok).toBe(false);
 expect(send({type:'choose_target',decisionId:pending.id,selectedIds:['gil-babylon:0','gil-babylon:7']}).ok).toBe(false);
 expect(send({type:'choose_target',decisionId:pending.id,selectedIds:['特殊']}).ok).toBe(false);
 must({type:'choose_target',decisionId:pending.id,selectedIds:['gil-babylon:'+mask]});
 expect(m.getPlayerView(other.id).stagedAttacks).toBeUndefined();
 expect(m.state.players.find(q=>q.id===p.id)?.mana).toBe(12);
 expect(m.state.cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe('skill');
 expect(getEffectiveCardAttributes(m.state,source.instanceId)).toEqual(['宝具']);
 must({type:'confirm_staged_attack'});
 const attrs=['力量','敏捷','魔术'].filter((_,i)=>(mask&(1<<i))!==0);
 expect(getEffectiveCardAttributes(m.state,source.instanceId)).toEqual(['宝具',...attrs]);
 expect(m.state.abilityRuntime!.cardState[source.instanceId]?.paidManaOnPlay).toBe(attrs.length);
 expect(m.state.abilityRuntime!.noblePhantasmCostsThisRound[p.id]).toContainEqual({cardId:source.instanceId,cost:attrs.length});
 expect(m.state.players.find(q=>q.id===p.id)?.mana).toBe(12-attrs.length-m.state.abilityRuntime!.cardState[partner.instanceId]!.paidManaOnPlay!);
 expect(m.getPlayerView(other.id).cards.find(c=>c.instanceId===source.instanceId)?.attributeOverrides).toEqual(['宝具',...attrs]);
 });
it('can abandon a private choice without spending or changing the prior staging',async()=>{
 const {m,p,source,partner,must,stage}=await setup(12,true);
 must(stage);
 const pending=m.getPlayerView(p.id).pendingDecision!;
 must({type:'choose_target',decisionId:pending.id,selectedIds:['gil-babylon-cancel']});
 expect(m.getPlayerView(p.id).stagedAttacks?.[0]?.cards.map(c=>c.cardInstanceId)).toEqual([partner.instanceId]);
 must({type:'cancel_staged_attack'});
 expect(m.state.players.find(q=>q.id===p.id)?.mana).toBe(12);
 expect(m.state.cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe('skill');
});
it('opens and restores the thirteen-candidate compiled package in two legal seven-seat groups',async()=>{
 const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
 for(const ids of groups){
  const m=createMatchSession({seed:20261205,humanPlayerIds:players,startingServantIds:ids});
  const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
  for(const id of ids){
   const p=restored.state.players.find(p=>p.servantCardId===id)!;
   expect(p).toBeDefined();
   const cards=restored.state.cards.filter(c=>c.ownerPlayerId===p.id);
   expect(cards.filter(c=>c.zone==='skill'&&c.definitionId.startsWith(id+'.'))).toHaveLength(3);
   expect(cards.filter(c=>c.zone==='hand'||c.zone==='deck')).toHaveLength(12);
  }
  const p=restored.state.players.find(p=>p.servantCardId==='servant.gil')!;
  const viewer=players.find(x=>x!==p.id)!;
  expect(restored.getPlayerView(viewer).players.find(q=>q.id===p.id)?.servantPackage).toBeUndefined();
 }
});


it('resumes both the private choice and the selected staging from signed session state',async()=>{
 const {m,p,other,source,must,stage,api}=await setup(12,true);
 must(stage);
 let restored=api.restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
 const pending=restored.getPlayerView(p.id).pendingDecision!;
 expect(pending.candidates).toContain('gil-babylon:7');
 const window=restored.getClientProjection(p.id).interactionWindows.find(w=>w.id===pending.id);
 expect(window?.title).toBe('巴比伦之门：选择属性与魔力消耗');
 expect(window?.candidates).toContainEqual({id:'gil-babylon:7',label:'力量、敏捷、魔术（X = 3）',kind:'option'});
 expect(restored.getClientProjection(other.id).interactionWindows.some(w=>w.id===pending.id)).toBe(false);
 expect(restored.getPlayerView(other.id).pendingDecision).toBeUndefined();
 const chosen=restored.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:pending.id,selectedIds:['gil-babylon:7']});
 expect(chosen.ok,JSON.stringify(chosen.rejection)).toBe(true);
 const choiceLog=restored.serializeSession().logs.slice().reverse().find(l=>l.type==='dispatch_ok'&&l.message===p.id+':choose_target');
 expect(choiceLog?.payload?.command).toEqual({type:'choose_target',privateSelection:'redacted'});
 restored=api.restoreMatchSession(JSON.parse(JSON.stringify(restored.serializeSession())));
 expect(restored.getPlayerView(other.id).cards.some(c=>c.instanceId===source.instanceId)).toBe(false);
 expect(restored.getPlayerView(p.id).cards.find(c=>c.instanceId===source.instanceId)?.currentManaCost).toBe(3);
 const confirmed=restored.dispatchPlayerAction(p.id,{type:'confirm_staged_attack'});
 expect(confirmed.ok,JSON.stringify(confirmed.rejection)).toBe(true);
 const completed=JSON.parse(JSON.stringify(restored.serializeSession()));
 restored=api.restoreMatchSession(completed);
 expect(restored.state.abilityRuntime!.cardState[source.instanceId]?.paidManaOnPlay).toBe(3);
 expect(restored.getPlayerView(other.id).cards.find(c=>c.instanceId===source.instanceId)?.currentManaCost).toBe(3);
 expect(getEffectiveCardAttributes(restored.state,source.instanceId)).toEqual(['宝具','力量','敏捷','魔术']);
});
it('rechecks aggregate mana at confirmation without charging mana or exposing the card',async()=>{
 const {m,p,other,source,must,send,stage}=await setup(8,true);
 must(stage);
 const pending=m.getPlayerView(p.id).pendingDecision!;
 must({type:'choose_target',decisionId:pending.id,selectedIds:['gil-babylon:7']});
 m.state.players.find(q=>q.id===p.id)!.mana=2;
 expect(send({type:'confirm_staged_attack'}).ok).toBe(false);
 expect(m.state.players.find(q=>q.id===p.id)?.mana).toBe(2);
 expect(m.getPlayerView(other.id).cards.some(c=>c.instanceId===source.instanceId)).toBe(false);
 expect(m.getPlayerView(p.id).stagedAttacks?.[0]?.cards).toHaveLength(2);
});
