import { expect,it } from 'vitest';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase,processAbilityEvent } from '../../src/ability/interpreter';
import { finishOpening,referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { STARTING_ALIEN_APOSTLES } from '../../src/ability/starting-alien-god';
import { ALIEN_CLIMAX_IDS,ALIEN_GOD_MASTER as U,alienClimaxAtRound } from '../../src/ability/olga-olive-branch';
import { climaxSituations,nonClimaxSituations,situationById } from '../../src/core/match-situations';

function setup(round=4,native=true) {
 const g=new MatchSession({seed:17,preserveRosterOrder:true,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
 startingMasterIds:[native?U:'master.olga-marie','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
 startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)]});
 finishOpening(g);const s=g.state;
 if(!native)s.players[0]!.masterCardId=U; // controlled pre-climax replacement, NOT the normal R8 transformation
 advanceAbilityPhase(s,'action',round);s.players[0]!.locationId='miyama_town';s.round.prioritySeat=s.players[0]!.seat;
 s.currentSituationCardId=(round>=9?climaxSituations:nonClimaxSituations)[0]!.id;
 const src=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 const unlock=()=>g.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:src.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 return {g,s,unlock};
}
function choose(g:MatchSession,id:string){const d=g.state.abilityRuntime!.pendingDecision!;const result=g.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[id]});expect(result.ok,result.rejection?.message).toBe(true);}
it('real Shakespeare unlock offers 0–3 private one-for-one exchanges; restore and commit only selected cards',()=>{
 const {g,s,unlock}=setup();expect(unlock().ok).toBe(true);
 const a=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===STARTING_ALIEN_APOSTLES[0])!;
 const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(a.instanceId);
 expect(g.getPlayerView('p2').legalActions.some(x=>x.type==='choose_target'&&x.decisionId===d.id)).toBe(false);
 choose(g,a.instanceId);const resumed=restoreMatchSession(g.serializeSession());
 const skill=resumed.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-1')!;
 const choice=resumed.state.abilityRuntime!.pendingDecision!;
 for(const viewer of ['p2','spectator:gravity']){
   const serialized=JSON.stringify(resumed.getClientProjection(viewer));
   expect(serialized).not.toContain(choice.id);expect(serialized).not.toContain(skill.instanceId);
 }
 choose(resumed,skill.instanceId);choose(resumed,'finish');
 const paid=resumed.state.cards.filter(c=>[a.instanceId,skill.instanceId].includes(c.instanceId));
 expect(paid.map(c=>c.zone)).toEqual(['removed_from_game','removed_from_game']);
 expect(resumed.state.cards.filter(c=>c.definitionId===U+'.skill.np-muramasa'&&c.zone==='skill')).toHaveLength(1);
 const settled=restoreMatchSession(resumed.serializeSession());expect(settled.state.abilityRuntime!.pendingDecision).toBeUndefined();
 const generated=settled.state.cards.find(c=>c.definitionId===U+'.skill.np-muramasa'&&c.zone==='skill')!;
 expect(JSON.stringify(settled.getClientProjection('p1'))).toContain(generated.instanceId);
 for(const viewer of ['p2','spectator:gravity']){
   const serialized=JSON.stringify(settled.getClientProjection(viewer));expect(serialized).toContain(generated.instanceId);expect(serialized).not.toContain(skill.instanceId);
 }
});
it('can keep all six cards; R9 unlock is refused',()=>{
 const {g,s,unlock}=setup();expect(unlock().ok).toBe(true);choose(g,'finish');
 expect(s.cards.filter(c=>STARTING_ALIEN_APOSTLES.includes(c.definitionId)&&c.zone==='skill')).toHaveLength(3);
 expect(setup(9).unlock().ok).toBe(false);
});
it('non-starting controlled pre-climax unlock grants all three once and counts proven contest and solo wins, not losses',()=>{
 const {s,g,unlock}=setup(4,false);s.situationDeck=climaxSituations.map(c=>c.id);
 for(const [i,ids,winners] of [[1,['p1','p2'],['p1','p2']],[2,['p1'],['p1']],[3,['p1','p2'],['p2']]] as const){
 const phase='battle-phase:3',battleId=phase+':battle:miyama_town:'+i,resultId=battleId+':result';
 processAbilityEvent(s,{id:resultId,type:'after_battle_result_determined',battlePhaseResolutionId:phase,battleId,resultId,battlefieldId:'miyama_town',battleParticipantIds:[...ids],battleResult:{winners:[...winners],loserIds:ids.filter(x=>!(winners as readonly string[]).includes(x))}});
 }
 expect(unlock().ok).toBe(true);expect(s.cards.filter(c=>STARTING_ALIEN_APOSTLES.includes(c.definitionId)&&c.zone==='skill')).toHaveLength(3);
 choose(g,ALIEN_CLIMAX_IDS[2]);expect(s.situationDeck?.at(-1)).toBe(ALIEN_CLIMAX_IDS[2]);expect(alienClimaxAtRound(s,11,situationById)).toBe(ALIEN_CLIMAX_IDS[2]);expect(alienClimaxAtRound(s,9,situationById)).toBeUndefined();
 // A proven solo win is still a battle win (§12.4.5); the losing third battle is not.
 const second=s.abilityRuntime!.pendingDecision!;
 expect(second.candidates).not.toContain(ALIEN_CLIMAX_IDS[2]);
 expect(second.candidates).toContain(ALIEN_CLIMAX_IDS[0]);
 const restored=restoreMatchSession(g.serializeSession());
 choose(restored,ALIEN_CLIMAX_IDS[0]);
 expect(alienClimaxAtRound(restored.state,11,situationById)).toBe(ALIEN_CLIMAX_IDS[2]);
 expect(alienClimaxAtRound(restored.state,9,situationById)).toBe(ALIEN_CLIMAX_IDS[0]);
 expect(alienClimaxAtRound(restored.state,10,situationById)).toBeUndefined();
 expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
});
it.each(['field','attack_area'] as const)('exchanges three distinct original pairs, keeps facedown %s or private discard private, and cannot replay',hiddenZone=>{
 const {g,s,unlock}=setup();expect(unlock().ok).toBe(true);
 const originals=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId.startsWith('servant.shakespeare.skill.')&&c.zone==='skill');expect(originals).toHaveLength(3);
 // These are original player-owned cards in legal alternate zones, not new fixtures.
 originals[0]!.zone='attack_area';originals[0]!.visibility={scope:'public'};
 s.abilityRuntime!.cardState[originals[0]!.instanceId]={active:true,faceDown:false,playedRound:4};
 originals[1]!.zone=hiddenZone; originals[1]!.visibility={scope:'public'};
 s.abilityRuntime!.cardState[originals[1]!.instanceId]={active:true,faceDown:true,playedRound:4};
 originals[2]!.zone='discard';originals[2]!.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 for(let n=0;n<3;n++){
   const apostle=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===STARTING_ALIEN_APOSTLES[n])!;
   choose(g,apostle.instanceId);const d=s.abilityRuntime!.pendingDecision!;
   const bad=g.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[apostle.instanceId]});
   expect(bad.ok).toBe(false);expect(d.candidates).toContain(originals[n]!.instanceId);
   choose(g,originals[n]!.instanceId);
 }
 const last=s.abilityRuntime!.pendingDecision!.id;choose(g,'finish');
 expect(s.cards.filter(c=>c.definitionId.startsWith(U+'.skill.np-')&&c.zone==='skill')).toHaveLength(3);
 expect(s.abilityRuntime!.cardState[originals[0]!.instanceId]?.active).toBe(false);
 for(const [i,expected] of [[0,'public'],[1,'p1'],[2,'p1']] as const){
  const cardId=originals[i]!.instanceId;
  const transition=s.abilityRuntime!.events.find(e=>e.type==='visual_card_transition_committed'&&e.cardInstanceId===cardId&&e.toZone==='removed_from_game');
  expect(transition?.visibility).toBe(expected);
  expect(s.cards.find(c=>c.instanceId===cardId)?.visibility.scope).toBe(i===0?'public':'owner_only');
 }
 expect(g.dispatchPlayerAction('p1',{type:'choose_target',decisionId:last,selectedIds:['finish']}).ok).toBe(false);
});
it('consumes a pair of partial, independent non-starting expansions from two distinct trusted result IDs',()=>{
 const {g,s,unlock}=setup(5,false);s.situationDeck=climaxSituations.map(c=>c.id);
 for(const n of [1,1,2]){
  const phase='battle-phase:'+n,battleId=phase+':battle:shinto:1',resultId=battleId+':result';
  processAbilityEvent(s,{id:resultId,type:'after_battle_result_determined',battlePhaseResolutionId:phase,battleId,resultId,battlefieldId:'shinto',battleParticipantIds:['p1','p3'],battleResult:{winners:['p1'],loserIds:['p3']}});
 }
 expect(unlock().ok).toBe(true);choose(g,ALIEN_CLIMAX_IDS[1]);
 const second=s.abilityRuntime!.pendingDecision!;expect(second.candidates).not.toContain(ALIEN_CLIMAX_IDS[1]);choose(g,ALIEN_CLIMAX_IDS[0]);
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();expect(alienClimaxAtRound(s,9,situationById)).toBe(ALIEN_CLIMAX_IDS[0]);
 expect(alienClimaxAtRound(s,10,situationById)).toBe(ALIEN_CLIMAX_IDS[1]);expect(alienClimaxAtRound(s,11,situationById)).toBeUndefined();
});
