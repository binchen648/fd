import { expect, it } from 'vitest';
import { createPostOpeningSession, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { calculateCardPower, processAbilityEvent } from '../../src/ability/interpreter';

it('resolves every distinct opponent at exactly zero after Nobunaga is activated, without requiring a power floor',()=>{
  const servants=[...referenceSevenServants] as string[];
  servants.splice(0,3,'servant.leonidas','servant.nobunaga','servant.mordred');
  const room=createPostOpeningSession({startingMasterIds:referenceSevenMasters,startingServantIds:servants,preserveRosterOrder:true,seed:73});
  const state=room.state,r=state.abilityRuntime!;
  state.round.activePhase='battle';state.round.prioritySeat=2;
  state.eventPlacements=[];state.currentSituationModifiers=[];
  Object.assign(state.modeState!,{closedLocations:[],terrainAssignments:{}});
  const ids=['p1','p2','p3'];
  for(const p of state.players)p.locationId=ids.includes(p.id)?'shinto':'magic_workshop';
  const exposed=['servant.leonidas.skill.sc-leonidas-2','servant.nobunaga.skill.sc-nobunaga-2','servant.mordred.skill.sc-mordred-1'].map(id=>{
    const card=state.cards.find(c=>c.definitionId===id)!;card.zone='attack_area';card.visibility={scope:'public'};
    r.cardState[card.instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};return card;
  });
  const [leo,nobu,mordred]=exposed;
  state.round.prioritySeat=state.players.find(p=>p.id===nobu!.controllerPlayerId)!.seat;
  const values=()=>[leo,mordred].map(c=>calculateCardPower(room.state,c!.instanceId).value);
  expect(values()).toEqual([2,2]);
  const declare=room.dispatchPlayerAction(nobu!.controllerPlayerId,{type:'activate_ability',cardInstanceId:nobu!.instanceId,abilityId:'sc-nobunaga-2.non-magecraft-debuff'});
  expect(declare.ok,JSON.stringify(declare.rejection)).toBe(true);expect(values()).toEqual([0,0]);
  const current=room.state,n=current.round.roundNumber;
  const settle=()=>processAbilityEvent(current,{id:'exact-zero-benchmark',type:'after_battle_power_calculated',battlefieldId:'shinto',
    battleId:'battle:'+n+':shinto',battlePhaseResolutionId:'battle-phase:'+n,battleParticipantIds:ids,
    battleParticipantPowers:Object.fromEntries(exposed.map(c=>[c.controllerPlayerId,calculateCardPower(current,c.instanceId).value]))});
  const affected=()=>current.abilityRuntime!.effectDefeats?.filter(e=>e.sourceCardId===nobu!.instanceId).map(e=>e.targetPlayerIds);
  settle(); expect(affected()).toEqual([['p1','p3']]);
  settle(); expect(affected()).toEqual([['p1','p3']]);
});