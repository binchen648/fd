import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { describe, expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { loadAuthoringJson } from '../../src/ability/loader';
import { initializeAbilityRuntime, advanceAbilityPhase, processAbilityEvent } from '../../src/ability/interpreter';
import { restoreTrustedAuthoringFixtureSession } from '../trusted-authoring-fixture';
const common={conditions:[],targets:[],cost:[],creates:[],ruleModifiers:[],lifecycle:{},responseWindow:{},limit:{},visibility:{},execution:{mode:'automatic'}};
const potentialPlay=(tail:unknown[])=>({type:'branch',branches:[{if:{type:'gt',left:0,right:1},then:[{type:'play_source_card',face:'face_up'}]},{else:true,then:tail}]});
function setup(forced=true,failed=false){
 const session=afterKiritsuguSetup(createMatchSession({seed:20260907,startingMasterIds:referenceSevenMasters,startingServantIds:referenceSevenServants})),s=session.state,canonical=s.abilityRuntime!.pack;
 const abilities=[{...common,id:'reveal',kind:'phase_action',printedClause:'test host hand reveal',activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},effects:[{type:'set_zone_visibility',zone:'hand',owner:'controller',visibility:'public'}],lifecycle:{duration:'this_round'}}];
 if(forced)abilities.push({...common,id:'first-forced',kind:'forced_trigger',printedClause:'potential effect play forces native clone',activation:{trigger:'round_end',requiresSourceState:'active'},effects:[potentialPlay(failed?[{type:'pay_mana',amount:99}]:[{type:'adjust_victory_points',amount:1}])]} as never);
 abilities.push({...common,id:'later-choice',kind:'optional_trigger',printedClause:'real optional response after native clone',activation:{trigger:'round_end',requiresSourceState:'active'},effects:[potentialPlay([{type:'adjust_mana',amount:1}])],responseWindow:{opens:'round_end',order:'turn_order',passBehavior:'decline_this_window'}} as never);
 const loaded=loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.clone-dispatch',name:'clone fixture',class:'Saber',cards:[{id:'fixture.clone-host',name:'clone host',cardType:'servant_skill',cardFace:{cost:0,basePower:0,attributes:[]},playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],abilities}]});expect(loaded.report).toEqual([]);
 delete s.abilityRuntime;initializeAbilityRuntime(s,{...canonical,cards:{...canonical.cards,...loaded.cards}});s.round.activePhase='action';s.round.prioritySeat=1;s.players.find(p=>p.id==='p1')!.mana=4;
 s.cards.push({instanceId:'clone-host',definitionId:'fixture.clone-host',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'field',visibility:{scope:'public'}});s.abilityRuntime!.cardState['clone-host']={active:true,faceDown:false,playedRound:1};
 expect(session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'clone-host',abilityId:'reveal'}).ok).toBe(true);
 return session;
}
const handVisible=(s:ReturnType<typeof setup>)=>s.getPlayerView('p2').cards.some(c=>c.zone==='hand'&&c.ownerPlayerId==='p1'&&c.definitionId);
describe('EVT-005 authoritative event queues across native transaction clones',()=>{
 it('retains a later optional response and public hand after a forced transactional effect',()=>{
  const session=setup(),vp=session.state.players.find(p=>p.id==='p1')!.vp;advanceAbilityPhase(session.state,'round_end');
  expect(session.state.players.find(p=>p.id==='p1')!.vp).toBe(vp+1);expect(session.getPlayerView('p1').responseWindow).toBeDefined();expect(handVisible(session)).toBe(true);
  const restored=restoreTrustedAuthoringFixtureSession(session.serializeSession()),window=restored.getPlayerView('p1').responseWindow!;
  expect(handVisible(restored)).toBe(true);expect(restored.dispatchPlayerAction('p1',{type:'decline_this_window',windowId:window.id}).ok).toBe(true);expect(handVisible(restored)).toBe(false);
 });
 it('removes the authoritative response exactly once when its own effect uses a native transaction clone',()=>{
  const session=setup(false);advanceAbilityPhase(session.state,'round_end');const w=session.getPlayerView('p1').responseWindow!,beforeMana=session.state.players.find(p=>p.id==='p1')!.mana;
  const command={type:'resolve_response',windowId:w.id,cardInstanceId:'clone-host',abilityId:'later-choice'} as const;
  expect(session.dispatchPlayerAction('p1',command).ok).toBe(true);expect(session.state.players.find(p=>p.id==='p1')!.mana).toBe(beforeMana+1);expect(session.getPlayerView('p1').responseWindow).toBeUndefined();expect(handVisible(session)).toBe(false);
  const before=session.getState();expect(session.dispatchPlayerAction('p1',command).ok).toBe(false);expect(session.getState()).toEqual(before);
 });
 it('deduplicates the original server event without repeating resources or response entries',()=>{
  const session=setup();advanceAbilityPhase(session.state,'round_end');const event=session.state.abilityRuntime!.responseWindows[0]!.event,before=session.getState();
  processAbilityEvent(session.state,event);expect(session.getState()).toEqual(before);expect(session.state.abilityRuntime!.responseWindows).toHaveLength(1);
 });
 it('rolls a failed forced dispatch back and releases ephemeral scope for the next valid dispatch',()=>{
  const session=setup(true,true),before=session.getState();expect(()=>advanceAbilityPhase(session.state,'round_end')).toThrow();expect(session.getState()).toEqual(before);
  // Controlled resource fixture permits the exact same canonical failed ability on retry.
  session.state.abilityRuntime!.manaCaps.p1=100;session.state.players.find(p=>p.id==='p1')!.mana=100;
  advanceAbilityPhase(session.state,'round_end');expect(session.state.players.find(p=>p.id==='p1')!.mana).toBe(1);expect(session.getPlayerView('p1').responseWindow).toBeDefined();
  const w=session.getPlayerView('p1').responseWindow!;expect(session.dispatchPlayerAction('p1',{type:'decline_this_window',windowId:w.id}).ok).toBe(true);expect(handVisible(session)).toBe(false);
 });
});
