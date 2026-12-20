import { addPhaseSeal } from './phase-gate-fixture';
import { describe, expect, it } from 'vitest';
import {createMatchSession} from '../../src/match-session';
function setup(servant:string,phase:'action'|'battle'='action'){
 const sess=createMatchSession({seed:20260907,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:[servant,'servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=sess.state,r=s.abilityRuntime!;
 delete r.pendingDecision;r.responseWindows=[];r.hostRequests=[];s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:2,activePhase:phase,prioritySeat:1};
 Object.assign(s,{modeState:{...((s as unknown as {modeState:object}).modeState),moonMerge:undefined}});
 s.players.forEach((p,i)=>{p.locationId=i===0||i===2?'miyama_town':i===1?'moon_holy_grail':'shinto';p.mana=10;});
 const put=(id:string,owner='p1')=>{const c=s.cards.find(c=>c.definitionId===id&&c.controllerPlayerId===owner)!;
 Object.assign(c,{zone:'attack_area',visibility:{scope:'public'}});r.cardState[c.instanceId]={active:true,faceDown:false,playedRound:2,revealedByFaceUpPlay:true};return c.instanceId;};
 return {sess,s,put};
}
describe('formal Valkyrie Swan Mystic Code pending move',()=>{
 it.each([['action','sc-valkyrie-2.forward-action'],['battle','sc-valkyrie-2.forward-combat']] as const)('cancels a stale %s move without blocking subsequent actions', (phase,abilityId)=>{
  const {sess,s,put}=setup('servant.valkyrie',phase);
  const cardInstanceId=put('servant.valkyrie.skill.sc-valkyrie-2');
  const activate=sess.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId,abilityId});
  expect(activate.ok, JSON.stringify(activate.rejection)).toBe(true);
  const decision=s.abilityRuntime!.pendingDecision!;
  expect(decision.candidates).toContain('shinto');
  sess.state.cards.find(c=>c.instanceId===cardInstanceId)!.zone='skill';
  sess.state.abilityRuntime!.cardState[cardInstanceId]!.active=false;
  expect(sess.dispatchPlayerAction('p1',{type:'choose_target',decisionId:decision.id,selectedIds:['shinto']}).ok).toBe(true);
  expect(s.players[0]!.locationId).toBe('miyama_town');
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  if (phase === 'action') expect(sess.getPlayerView('p1').legalActions.some(a=>a.type!=='choose_target')).toBe(true);
 });
 it.each([false,true])('still moves after committing the ability (sealed later: %s)',sealed=>{
  const {sess,s,put}=setup('servant.valkyrie');
  const cardInstanceId=put('servant.valkyrie.skill.sc-valkyrie-2');
  expect(sess.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId,abilityId:'sc-valkyrie-2.forward-action'}).ok).toBe(true);
  const d=s.abilityRuntime!.pendingDecision!;
  expect(s.abilityRuntime!.usedAbilities[cardInstanceId+':sc-valkyrie-2.forward-action']).toBe(s.round.roundNumber);
  if (sealed) addPhaseSeal(s,'p1');
  expect(sess.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']}).ok).toBe(true);
  expect(s.players[0]!.locationId).toBe('shinto');
 });
});
