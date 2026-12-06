import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {advanceAbilityPhase,processAbilityEvent,calculateCardPower,isDeferredAbilityRuntimeProvenanceValidForRestore} from '../packages/rules/src/ability/interpreter';
const lib=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
type Match=ReturnType<typeof createMatchSession>;
const id='servant.chiron.skill.sc-chiron-2',abilityId='sc-chiron-2.exchange.strength';
function enter(m:Match,id:string,definitionId:string,playerId:string,faceDown=false){
 m.state.cards.push({instanceId:id,definitionId,ownerPlayerId:playerId,controllerPlayerId:playerId,zone:'attack_area',
  visibility:faceDown?{scope:'owner_only',ownerPlayerId:playerId}:{scope:'public'}});
 m.state.abilityRuntime!.cardState[id]={active:!faceDown,faceDown,playedRound:m.state.round.roundNumber};
}
function setup(mode='normal'){
 const m=createMatchSession({seed:20261205,startingServantIds:['servant.chiron','servant.tristan','servant.vlad','servant.iskandar','servant.cu','servant.ereshkigal','servant.kintoki'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 for(let i=0;i<12&&m.state.abilityRuntime!.responseWindows.length;i++){
  const w=m.state.abilityRuntime!.responseWindows[0]!;
  expect(m.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
 }
 const me=m.state.players.find(p=>p.servantCardId==='servant.chiron')!;
 const other=m.state.players.find(p=>p.id!==me.id)!;
 const third=m.state.players.find(p=>p.id!==me.id&&p.id!==other.id)!;
 const source=m.state.cards.find(c=>c.ownerPlayerId===me.id&&c.definitionId===id)!.instanceId;
 expect(m.state.cards.filter(c=>c.ownerPlayerId===me.id&&c.zone==='skill'&&c.definitionId.startsWith('servant.chiron.'))).toHaveLength(3);
 expect(m.state.cards.filter(c=>c.ownerPlayerId===me.id&&['hand','deck'].includes(c.zone))).toHaveLength(12);
 m.state.cards=m.state.cards.filter(c=>!['field','attack_area'].includes(c.zone));
 for(const p of m.state.players){p.mana=0;p.locationId=[me.id,other.id].includes(p.id)?'shinto':'miyama_town';p.vp=7;}
 m.state.currentSituationModifiers=[];m.state.eventPlacements=[];
 enter(m,'my-basic','card.cardb4',me.id);
 enter(m,'their-basic',mode==='different'?'card.cardq1':mode==='tie-power'?'card.cardb4':'card.cardb1',other.id,mode==='hidden');
 enter(m,'outside-basic','card.cardb3',third.id);
 advanceAbilityPhase(m.state,'battle');
 m.state.round.prioritySeat=m.state.round.startingSeat??1;
 return {m,me:me.id,other:other.id,third:third.id,source};
}
function nativeBattle(m:Match){
 for(let i=0;i<10&&m.state.round.activePhase==='battle'&&!m.state.abilityRuntime!.responseWindows.length;i++)m.advanceToNextDecision();
}
const open=(m:Match,me:string)=>m.getPlayerView(me).legalActions.find(x=>x.type==='resolve_response'&&x.abilityId===abilityId);
const find=(m:Match,id:string)=>m.state.cards.find(x=>x.instanceId===id)!;
const vp=(m:Match,p:string)=>m.state.players.find(x=>x.id===p)!.vp;
const send=(m:Match,p:string,a:Parameters<Match['dispatchPlayerAction']>[1])=>{
 const v=m.dispatchPlayerAction(p,a);expect(v.ok,JSON.stringify(v.rejection)).toBe(true);
};
it.each(['normal','tie-power'])('opens from native combat and transfers both physical cards privately (%s)',mode=>{
 let {m,me,other,third}=setup(mode);
 if(mode==='normal'){
  const boosted=find(m,'their-basic') as ReturnType<typeof find> & {powerModifiers: Array<{kind:string,value:number,id:string}>};
  boosted.powerModifiers=[{kind:'add',value:10,id:'fixture-current-power-only'}];
  expect(calculateCardPower(m.state,'their-basic').value).toBeGreaterThan(calculateCardPower(m.state,'my-basic').value);
 }
 nativeBattle(m);
 const a=open(m,me);
 expect(a).toBeDefined();
 expect(open(m,other)).toBeUndefined();
 expect(m.state.abilityRuntime!.battleBasicCardFacts!.shinto!.byPlayer[me]).toEqual(['my-basic']);
 expect(m.state.abilityRuntime!.battleBasicCardFacts!.shinto!.byPlayer[other]).toEqual(['their-basic']);
 expect(JSON.stringify(m.getPlayerView(third))).not.toContain('battleBasicCardFacts');
 m=restoreMatchSession(m.serializeSession());
 send(m,me,open(m,me)!);
 let d=m.getPlayerView(me).pendingDecision!;
 expect(d.candidates).toEqual(['my-basic']);
 expect(m.getPlayerView(third).pendingDecision).toBeUndefined();
 send(m,me,{type:'choose_target',decisionId:d.id,selectedIds:['my-basic']});
 expect(find(m,'my-basic').zone).toBe('attack_area');
 m=restoreMatchSession(m.serializeSession());
 d=m.getPlayerView(me).pendingDecision!;
 expect(d.candidates).toEqual(['their-basic']);
 enter(m,'new-basic','card.cardb2',other);
 expect(m.dispatchPlayerAction(me,{type:'choose_target',decisionId:d.id,selectedIds:['new-basic']}).ok).toBe(false);
 const before=vp(m,me), scored=m.state.log.filter(x=>x.type==='battle_scored').length;
 send(m,me,{type:'choose_target',decisionId:d.id,selectedIds:['their-basic']});
 expect(find(m,'my-basic')).toMatchObject({zone:'hand',controllerPlayerId:other,ownerPlayerId:other,visibility:{scope:'owner_only',ownerPlayerId:other}});
 expect(find(m,'their-basic')).toMatchObject({zone:'hand',controllerPlayerId:me,ownerPlayerId:me,visibility:{scope:'owner_only',ownerPlayerId:me}});
 expect(vp(m,me)).toBe(before+(mode==='normal'?2:0));
 expect(m.state.log.filter(x=>x.type==='battle_scored')).toHaveLength(scored);
 expect(m.state.abilityRuntime!.attackPlayFacts?.some(row=>['their-basic','my-basic'].includes(row.instanceId))??false).toBe(false);
});
it.each(['different','hidden'])('cannot select an incompatible or hidden attack (%s)',mode=>{
 const {m,me}=setup(mode); nativeBattle(m);expect(open(m,me)).toBeUndefined();
});
it('permits cancelling after one choice without moving either card',()=>{
 const {m,me}=setup(); nativeBattle(m); send(m,me,open(m,me)!);
 const first=m.getPlayerView(me).pendingDecision!;
 send(m,me,{type:'choose_target',decisionId:first.id,selectedIds:['my-basic']});
 const second=m.getPlayerView(me).pendingDecision!;const before=vp(m,me);
 send(m,me,{type:'choose_target',decisionId:second.id,selectedIds:[]});
 expect(find(m,'my-basic').ownerPlayerId).toBe(me);
 expect(find(m,'their-basic').ownerPlayerId).not.toBe(me);
 expect(vp(m,me)).toBe(before);
 expect(m.getPlayerView(me).pendingDecision).toBeUndefined();
});
it('does not trust a synthetic result without a corresponding native battlefield snapshot',()=>{
 const {m,me,other}=setup();
 processAbilityEvent(m.state,{type:'after_battle_result_determined',id:'fixture',resultId:'fixture',battleId:'fixture',battlePhaseResolutionId:'battle-phase:'+m.state.round.roundNumber,battlefieldId:'shinto',battleParticipantIds:[me,other],battleResult:{winners:[me],loserIds:[other]}});
 expect(open(m,me)).toBeUndefined();
});

it('rejects the second selection if the first card closed, leaving both cards and VP unchanged',()=>{
 const {m,me}=setup();nativeBattle(m);send(m,me,open(m,me)!);
 const first=m.getPlayerView(me).pendingDecision!;
 send(m,me,{type:'choose_target',decisionId:first.id,selectedIds:['my-basic']});
 const second=m.getPlayerView(me).pendingDecision!;
 m.state.abilityRuntime!.cardState['my-basic']!.active=false;
 const before=vp(m,me);
 expect(m.dispatchPlayerAction(me,{type:'choose_target',decisionId:second.id,selectedIds:['their-basic']}).ok).toBe(false);
 expect(find(m,'my-basic')).toMatchObject({zone:'attack_area',ownerPlayerId:me});
 expect(find(m,'their-basic').zone).toBe('attack_area');
 expect(vp(m,me)).toBe(before);
});
it('rejects invalid membership in a restored snapshot',()=>{
 const {m}=setup();nativeBattle(m);
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(m.state)).toBe(true);
 const altered=structuredClone(m.state);
 const owners=Object.keys(altered.abilityRuntime!.battleBasicCardFacts!.shinto!.byPlayer);
 altered.abilityRuntime!.battleBasicCardFacts!.shinto!.byPlayer[owners[1]!]!.push('my-basic');
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(altered)).toBe(false);
});
