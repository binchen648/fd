import {describe, expect, it} from 'vitest';
import {createMatchSession, restoreMatchSession, initializeAbilityRuntime, loadAuthoringJson, getLegalActions, projectAbilityState, advanceAbilityPhase} from '../../src/index';
import {createSeededGameState} from '../../src/tools/seeded-state';
import {hasEffectDefeat} from '../../src/ability/effect-defeat';
import {CARMILLA_BLOODBATH_PRINT} from '../../src/ability/carmilla-native-bloodbath';
import tesla from '../../../../data/authoring/servants/servant.tesla.json';

const carmilla='servant.carmilla', blood=carmilla+'.skill.sc-carmilla-1', bath=blood+'.bloodbath-rebirth';
const hostile='fixture.carmilla-defeat', hostileAbility=hostile+'.strike';
const secret='carmilla-independent-fixture-secret', scope='carmilla-independent-fixture-scope';
const persist={persistenceSecret:secret,persistenceScope:scope,restorePackKind:'trusted_authoring_fixture' as const};
function fixture(vp=3, mark=true, repeated=false, consumesVp=false, writer:'apply'|'drain'|'close'|'overflow'='apply', automate=false) {
  const room=createMatchSession({...persist,humanPlayerId:automate?'p2':'p1',humanPlayerIds:automate?['p2']:['p1','p2'], ...(automate?{aiSeatConfigs:{p1:{difficulty:'standard' as const}}}:{})});
  const state=createSeededGameState({activeSeats:[1,2]});
  state.round.activePhase='battle';state.round.prioritySeat=2;
  state.players[0]!.servantCardId=carmilla;
  state.players[0]!.vp=vp;
  state.players.slice(0,2).forEach(p=>{p.locationId='miyama_town';});
  const timing={phase:'action',window:'controller_play_card_window'};
  state.players[0]!.mana=writer==='overflow'?11:3;
  if(writer==='overflow')state.players[1]!.servantCardId=tesla.id;
  const pack=loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.carmilla-bloodbath',name:'Carmilla Bloodbath',
  cards:[
    {id:blood,name:'吸血',cardType:'servant_skill',cardFace:{cost:0,basePower:1,attributes:['力量']},playTiming:timing,
      abilities:mark?[{id:bath,kind:'passive',printedClause:CARMILLA_BLOODBATH_PRINT,activation:{},effects:[],execution:{mode:'automatic'}}]:[]},
    {id:'fixture.bloodbath-matching',name:'Matching',cardType:'basic_attack',cardFace:{cost:1,basePower:2,attributes:['Match']},playTiming:timing,abilities:[]},
    ...(writer==='overflow'?[tesla.cards.find(c=>c.id==='servant.tesla.skill.sc-tesla-2')!]:[]),
    {id:hostile,name:'Native defeat',cardType:'servant_skill',cardFace:{cost:0,basePower:2,attributes:['力量']},
      playTiming:timing,abilities:[{id:hostileAbility,kind:'phase_action',
        activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},
        targets:writer==='apply'||writer==='overflow'?[{id:'target',type:'player',selector:'opponents_at_same_battlefield',count:{min:1,max:1}}]:[],
        effects:writer==='overflow'?[{type:'adjust_mana',targetRef:'target',amount:2}]:writer==='drain'?[{type:'drain_engaged_opponents_mana_or_defeat',manaLossThreshold:8}]:writer==='close'?[{type:'defeat_and_close_attribute_controllers_at_battlefield',attribute:'Match'}]:[...Array.from({length:repeated?2:1},()=>({type:'apply_defeat_status',targetRef:'target'})), ...(consumesVp ? [{type:'adjust_victory_points',targetRef:'target',amount:-2}] : [])],execution:{mode:'automatic'}}]},
  ]});
  expect(pack.report).toEqual([]);
  state.cards=[
   {instanceId:'blood',definitionId:blood,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
   {instanceId:'hostile',definitionId:hostile,ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'attack_area',visibility:{scope:'public'}},
  ];
  if(writer==='close') state.cards.push({instanceId:'matching',definitionId:'fixture.bloodbath-matching',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
  if(writer==='overflow')state.cards.push({instanceId:'tesla-overflow',definitionId:'servant.tesla.skill.sc-tesla-2',ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'attack_area',visibility:{scope:'public'}});
  initializeAbilityRuntime(state,pack,{seed:8});
  if(writer==='overflow')state.abilityRuntime!.cardState['tesla-overflow']={active:true,faceDown:false,playedRound:1};
  if(writer==='close') state.abilityRuntime!.cardState.matching={active:true,faceDown:false,playedRound:1};
  state.abilityRuntime!.cardState.hostile={active:true,faceDown:false,playedRound:1};
  room.state=state;room.logs=[];room.replay=[];room.replaySnapshots=[];room.battleHistory=[];
  return room;
}
function inflict(room:ReturnType<typeof fixture>) {
  expect(room.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:'hostile',abilityId:hostileAbility}).ok).toBe(true);
  const d=room.state.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toEqual(['p1']);
  expect(room.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:['p1']}).ok).toBe(true);
  expect(hasEffectDefeat(room.state,'p1')).toBe(true);
}
const response=(room:ReturnType<typeof fixture>)=>getLegalActions(room.state,'p1').find(a=>a.type==='resolve_response'&&a.abilityId===bath);
describe('native source-bound Carmilla Bloodbath',()=>{
 it('opens only for its owner, accepts exact payment after signed restore and rejects replay',()=>{
   let room=fixture(4);inflict(room);
   expect(response(room)).toBeDefined();
   expect(room.state.players[0]!.vp).toBe(4);
   expect(projectAbilityState(room.state,'p2').responseWindow).toBeUndefined();
   expect(projectAbilityState(room.state,'spectator').responseWindow).toBeUndefined();
   expect(projectAbilityState(room.state,'p2').cards.find(c=>c.instanceId==='blood')?.definitionId).toBeUndefined();
   const stale=structuredClone(room.serializeSession());
   stale.state.abilityRuntime!.responseWindows[0]!.event.lossOrdinal=99;
   expect(()=>restoreMatchSession(stale,persist)).toThrow();
   room=restoreMatchSession(room.serializeSession(),persist);
   const act=response(room)!;
   expect(room.dispatchPlayerAction('p2',act).ok).toBe(false);
   expect(room.dispatchPlayerAction('p1',act).ok).toBe(true);
   expect(room.state.players[0]!.vp).toBe(1);
   expect(hasEffectDefeat(room.state,'p1')).toBe(false);
   expect(room.state.abilityRuntime!.effectDefeats).toHaveLength(1);
   for (const viewer of ['p1','p2','spectator:trace']) {
     const journal=room.projectToClientState(viewer).logs.flatMap(l=>l.payload?.tableJournal??[]);
     expect(journal.filter(f=>f && typeof f==='object' && 'immunePlayers' in f)).toEqual([
       {kind:'resolution',actor:'p1',players:['p1'],immunePlayers:['p1'],outcome:'applied'},
     ]);
   }
   expect(room.state.cards.find(c=>c.instanceId==='blood')).toMatchObject({zone:'removed_from_game',visibility:{scope:'public'}});
   expect(room.state.abilityRuntime!.revealedServants).not.toContain('p1');
   room=restoreMatchSession(room.serializeSession(),persist);
   expect(hasEffectDefeat(room.state,'p1')).toBe(false);
   expect(room.dispatchPlayerAction('p1',act).ok).toBe(false);
   expect(room.state.players[0]!.vp).toBe(1);
   const forged=structuredClone(room.serializeSession());
   const receipt=forged.state.abilityRuntime!.events.find(e=>e.type==='carmilla_bloodbath_paid')!;
   receipt.delta=-2;
   expect(()=>restoreMatchSession(forged,persist)).toThrow();
   // A forged receipt retained before the host seals still fails semantic restore validation.
   const activeReceipt=room.state.abilityRuntime!.events.find(e=>e.type==='carmilla_bloodbath_paid')!;
   const original=structuredClone(activeReceipt);
   activeReceipt.delta=-2;
   expect(()=>restoreMatchSession(room.serializeSession(),persist)).toThrow();
   Object.assign(activeReceipt,original);
   room.state.abilityRuntime!.events.push(structuredClone(activeReceipt));
   expect(()=>restoreMatchSession(room.serializeSession(),persist)).toThrow();
   room.state.abilityRuntime!.events.pop();
   advanceAbilityPhase(room.state,'round_start',2);
   expect(room.state.abilityRuntime!.effectDefeatImmunityRoundByPlayer?.p1).toBeUndefined();
   expect(room.state.abilityRuntime!.effectDefeats??[]).toHaveLength(0);
   expect(room.state.cards.find(c=>c.instanceId==='blood')?.zone).toBe('removed_from_game');
 });
 it.each([{vp:2,marker:true},{vp:4,marker:false}])('does not offer without exact marker and funds ($vp, $marker)',({vp,marker})=>{
   const room=fixture(vp,marker);inflict(room);
   expect(response(room)).toBeUndefined();
   expect(room.state.players[0]!.vp).toBe(vp);
 });
 it('declining does not spend, expose or ignore the actual defeat',()=>{
   const room=fixture();inflict(room);
   const decline=getLegalActions(room.state,'p1').find(a=>a.type==='decline_this_window');
   expect(decline).toBeDefined();
   expect(room.dispatchPlayerAction('p1',decline!).ok).toBe(true);
   expect(response(room)).toBeUndefined();
   expect(room.state.players[0]!.vp).toBe(3);
   expect(hasEffectDefeat(room.state,'p1')).toBe(true);
   expect(room.state.cards.find(c=>c.instanceId==='blood')).toMatchObject({zone:'hand',visibility:{scope:'owner_only'}});
 });
});
it('uses a single optional Bloodbath for consecutive applications in one native resolution and restores after accepting', () => {
  let room=fixture(6,true,true);
  inflict(room);
  expect(room.state.abilityRuntime!.effectDefeats).toHaveLength(2);
  const first=response(room);
  expect(first).toBeDefined();
  expect(room.state.abilityRuntime!.responseWindows).toHaveLength(1);
  expect(room.dispatchPlayerAction('p1',first!).ok).toBe(true);
  expect(room.state.players[0]!.vp).toBe(3);
  room=restoreMatchSession(room.serializeSession(),persist);
  expect(response(room)).toBeUndefined();
  expect(hasEffectDefeat(room.state,'p1')).toBe(false);
});

it('drops an unavailable optional offer before signed restore when a later effect in the same native resolution spends the VP', () => {
  let room=fixture(4,true,false,true);
  inflict(room);
  expect(room.state.players[0]!.vp).toBe(2);
  expect(room.state.abilityRuntime!.responseWindows).toHaveLength(0);
  room=restoreMatchSession(room.serializeSession(),persist);
  expect(response(room)).toBeUndefined();
  expect(hasEffectDefeat(room.state,'p1')).toBe(true);
});
it.each(['drain','close'] as const)('routes the direct %s producer to the canonical private Bloodbath response',writer=>{
  let room=fixture(5,true,false,false,writer);
  expect(room.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:'hostile',abilityId:hostileAbility}).ok).toBe(true);
  expect(hasEffectDefeat(room.state,'p1')).toBe(true);
  if(writer==='drain') expect(room.state.players[0]!.mana).toBe(0);
  if(writer==='close') expect(room.state.abilityRuntime!.cardState.matching).toMatchObject({active:false,faceDown:true});
  const offer=response(room)!;
  expect(offer).toBeDefined();
  expect(projectAbilityState(room.state,'p2').responseWindow).toBeUndefined();
  room=restoreMatchSession(room.serializeSession(),persist);
  expect(room.dispatchPlayerAction('p1',offer).ok).toBe(true);
  expect(room.state.players[0]!.vp).toBe(2);
  room=restoreMatchSession(room.serializeSession(),persist);
  expect(hasEffectDefeat(room.state,'p1')).toBe(false);
});
it('does not offer Bloodbath on normal computed battle loss alone', () => {
  const room=fixture(4);
  room.state.currentSituationModifiers=[];
  room.state.eventPlacements=[];
  const result=room.passPriority('p2');
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(room.battleHistory.some(battle=>battle.winnerPlayerIds.includes('p2') && !battle.winnerPlayerIds.includes('p1') && battle.participantBreakdowns.some(participant=>participant.playerId==='p1'))).toBe(true);
  expect(hasEffectDefeat(room.state,'p1')).toBe(false);
  expect(response(room)).toBeUndefined();
  expect(room.state.players[0]!.vp).toBe(4);
  expect(room.state.cards.find(c=>c.instanceId==='blood')?.zone).toBe('hand');
});
it('offers a private Bloodbath for a real authored Tesla mana overflow without undoing credited mana', () => {
  let room=fixture(5,true,false,false,'overflow');
  inflict(room);
  expect(room.state.players[0]!.mana).toBe(12);
  expect(room.state.abilityRuntime!.effectDefeats).toContainEqual(expect.objectContaining({sourceCardId:'tesla-overflow',abilityId:'sc-tesla-2.overload-defeat',targetPlayerIds:['p1']}));
  const offer=response(room)!;
  expect(offer).toBeDefined();
  expect(projectAbilityState(room.state,'p2').responseWindow).toBeUndefined();
  room=restoreMatchSession(room.serializeSession(),persist);
  expect(room.dispatchPlayerAction('p1',offer).ok).toBe(true);
  expect(room.state.players[0]).toMatchObject({vp:2,mana:12});
  expect(hasEffectDefeat(room.state,'p1')).toBe(false);
  room=restoreMatchSession(room.serializeSession(),persist);
  expect(response(room)).toBeUndefined();
});


it.each([0,4])('prices the 3-VP Bloodbath against an actual pre-scoring win (event prize %s)', eventVp=>{
  const room=fixture(7,true,false,false,'apply',true);
  const state=room.state;
  state.currentSituationModifiers=[];
  state.eventPlacements=eventVp?[{locationId:'miyama_town',eventCardId:'event.waxing_moon_ritual.yokosuka',
    victoryPoints:eventVp,visibility:{scope:'public'}}]:[];
  for (const instanceId of ['lead-a','lead-b']) {
    state.cards.push({instanceId,definitionId:'fixture.bloodbath-matching',ownerPlayerId:'p1',controllerPlayerId:'p1',
      zone:'attack_area',visibility:{scope:'public'}});
    state.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:1};
  }
  inflict(room);
  const use=eventVp>0;
  const step=room.stepAiOnce();
  expect(step).toMatchObject({acted:true,playerId:'p1',actionType:use?'resolve_response':'decline_this_window',
    summary:use?'response.bloodbath':'response.save'});
  expect(room.state.players.find(p=>p.id==='p1')!.vp).toBe(use?4:7);
  expect(hasEffectDefeat(room.state,'p1')).toBe(!use);
  expect(room.state.cards.find(c=>c.instanceId==='blood')?.zone).toBe(use?'removed_from_game':'hand');
  (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(room.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toEqual([use?'p1':'p2']);
});