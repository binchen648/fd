import { expect, it } from 'vitest';
import { advanceAbilityPhase, processAbilityEvent } from '../../src/ability/interpreter';
import { recordActualSealUse } from '../../src/ability/actual-seal-use';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import { createPostOpeningSession, humans, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

const eventId='event.alien_god.interstellar_mountain_range';

function match(){
  const session=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:['master.gatou',...referenceSevenMasters.filter(id=>id!=='master.gatou')]});
  const state=session.state,[actor,other]=state.players;
  actor!.locationId=other!.locationId='miyama_town';
  state.eventPlacements=[{eventCardId:eventId,locationId:'miyama_town',visibility:{scope:'public'},ruleInstanceId:'mountain-printed-fixture'}];
  const settle=(power:number,otherPower:number)=>resolveBattlefield(state,{battlefieldId:'miyama_town',
    participants:[{playerId:actor!.id,totalPower:power},{playerId:other!.id,totalPower:otherPower}]}).nextState.battleResults.at(-1)!;
  return {session,state,actor:actor!,other:other!,settle};
}

it('applies hard defeat to the highest eligible row below 21 when no seal was used, not to 21',()=>{
  const {state,actor,other,settle}=match();
  recordActualSealUse(state,other.id);
  const result=settle(20,18);
  expect(result.excludedPlayerIds).toContain(actor.id);
  expect(result.winnerPlayerIds).toEqual([other.id]);
  expect(settle(21,18).winnerPlayerIds).toEqual([actor.id]);
  state.eventPlacements[0]!.visibility={scope:'hidden_until_trigger'};
  expect(settle(20,18).winnerPlayerIds).toEqual([actor.id]);
  state.eventPlacements[0]!.visibility={scope:'public'};
  state.eventPlacements[0]!.locationId='shinto';
  expect(settle(20,18).winnerPlayerIds).toEqual([actor.id]);
});

it('records an honest no-winner outcome and exempts the formally registered Alien God',()=>{
  const {state,actor,other,settle}=match();
  expect(settle(20,18)).toMatchObject({winnerPlayerIds:[],excludedPlayerIds:[actor.id,other.id]});
  actor.masterCardId='master.u-olga-marie';
  expect(settle(20,18).winnerPlayerIds).toEqual([actor.id]);
});

it.each(['advance','action'] as const)('requires this exact deployment phase despite real Gatou active seal (%s)',phase=>{
  const {session,state,actor,other,settle}=match();
  advanceAbilityPhase(state,phase,3);
  processAbilityEvent(state,{id:'mountain-native-deploy-'+phase,type:'after_player_deployed_to_location',
    playerId:actor.id,locationId:'miyama_town',locationChanged:true});
  advanceAbilityPhase(state,'action',3);
  state.round.prioritySeat=actor.seat;
  const seal=state.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='master.gatou.command-spell')!;
  const use=session.dispatchPlayerAction(actor.id,{type:'activate_ability',cardInstanceId:seal.instanceId,abilityId:'command-spell.gain-mana'});
  expect(use.ok,JSON.stringify(use.rejection)).toBe(true);
  recordActualSealUse(state,other.id);
  const result=settle(20,18);
  expect(result.winnerPlayerIds).toEqual([phase==='advance'?other.id:actor.id]);
});

it('cannot use a real activated Lucky shield to ignore the Mountain event',()=>{
  const {session,state,actor,other,settle}=match();
  advanceAbilityPhase(state,'battle',3);
  state.round.prioritySeat=actor.seat;
  const luck={instanceId:'mountain-formal-luck',definitionId:'basic.luck',ownerPlayerId:actor.id,
    controllerPlayerId:actor.id,zone:'attack_area' as const,visibility:{scope:'public' as const}};
  expect(state.abilityRuntime!.pack.cards[luck.definitionId]).toBeDefined();
  state.cards.push(luck);
  state.abilityRuntime!.cardState[luck.instanceId]={active:true,faceDown:false,playedRound:3};
  const use=session.dispatchPlayerAction(actor.id,{type:'activate_ability',cardInstanceId:luck.instanceId,abilityId:'basic.luck.immune-to-defeat'});
  expect(use.ok,JSON.stringify(use.rejection)).toBe(true);
  recordActualSealUse(state,other.id);
  expect(settle(20,18).winnerPlayerIds).toEqual([other.id]);
});