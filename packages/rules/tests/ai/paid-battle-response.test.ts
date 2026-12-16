import { expect, it } from 'vitest';
import { createPostOpeningSession } from '../acceptance/seven-roster-test-helpers';
import { processAbilityEvent } from '../../src/ability/interpreter';
import { projectCurrentPlayerPowers } from '../../src/core/combat-resolver';

const definition='master.kayneth.deck.volumen-hydrargyrum';
function prepare(rivalPower:4|6|7|10|null){
  const s=createPostOpeningSession({ seed:73,preserveRosterOrder:true,humanPlayerIds:[],
    aiSeatConfigs:{p1:{difficulty:'standard',archetype:'balanced'}} });
  const state=s.state;
  const me=state.players.find(p=>p.masterCardId==='master.kayneth')!;
  const peer=state.players.find(p=>p.id!==me.id)!;
  me.mana=5;
  state.round.activePhase='battle'; state.round.prioritySeat=me.seat;
  state.eventPlacements=[]; state.currentSituationModifiers=[]; delete state.currentSituationCardId;
  for(const p of state.players) p.locationId=p===me||(p===peer&&rivalPower!==null)?'shinto':'magic_workshop';
  state.abilityRuntime!.hostRequests=[]; state.abilityRuntime!.responseWindows=[];
  delete state.abilityRuntime!.pendingDecision;
  const v=state.cards.find(c=>c.definitionId===definition&&c.controllerPlayerId===me.id)!;
  expect(v).toBeDefined();
  for(const c of state.cards.filter(c=>c.controllerPlayerId===me.id&&c.zone==='hand')) c.zone='deck';
  v.zone='hand';v.visibility={scope:'owner_only',ownerPlayerId:me.id};
  const add=(id:string, def:string, owner:string)=>{
    state.cards.push({instanceId:id,definitionId:def,ownerPlayerId:owner,controllerPlayerId:owner,
      zone:'attack_area',visibility:{scope:'public'}});
    state.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:state.round.roundNumber};
  };
  add('face-up-own','basic.strength.5',me.id);
  if(rivalPower===4)add('face-up-peer','basic.strength.4',peer.id);
  if(rivalPower!==null&&rivalPower>=6){
    add('face-up-peer','basic.strength.5',peer.id);
    add('face-up-peer-extra',rivalPower===6?'basic.agility.1':rivalPower===7?'basic.agility.2':'basic.strength.5',peer.id);
  }
  processAbilityEvent(state,{id:'native-ai-volumen-window',type:'controller_combat_action_window'});
  expect(s.getPlayerView(me.id).legalActions).toContainEqual(expect.objectContaining({type:'resolve_response',abilityId:'volumen.extra-play',cardInstanceId:v.instanceId}));
  expect(s.getPlayerView(peer.id).legalActions.some(a=>a.type==='resolve_response'&&a.cardInstanceId===v.instanceId)).toBe(false);
  return {s,state,me,peer,v};
}
it.each([4,6,7,10,null] as const)('buys the native 2-mana Volumen response only when it improves the current field (rival %s)',(rivalPower)=>{
  const {s,me,peer,v}=prepare(rivalPower);
  const flip=rivalPower===6||rivalPower===7;
  const step=s.stepAiOnce();
  expect(step).toMatchObject({acted:true,playerId:me.id,
    actionType:flip?'resolve_response':'decline_this_window',summary:flip?'response.paid-flip':'response.save'});
  expect(s.state.players.find(p=>p.id===me.id)!.mana).toBe(flip?3:5);
  expect(s.state.cards.find(c=>c.instanceId===v.instanceId)?.zone).toBe(flip?'attack_area':'hand');
  expect(projectCurrentPlayerPowers(s.state,[me.id,peer.id])[me.id]).toBe(flip?7:5);
  if(flip){
    (s as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    expect(new Set(s.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds)).toEqual(new Set(rivalPower===7?[me.id,peer.id]:[me.id]));
  }
});
