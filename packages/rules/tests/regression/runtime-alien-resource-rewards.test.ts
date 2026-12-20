import { expect,it } from 'vitest';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';
import { processAbilityEvent, announceEventPlacementReveal } from '../../src/ability/interpreter';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import type { GameState } from '../../src/schema/game';

function fixture(id:string,hidden=false) {
  const session=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true});
  const state=session.state;
  const [a,b,away]=state.players;
  a!.locationId=b!.locationId='miyama_town';
  away!.locationId='magic_workshop';
  state.round.activePhase='action';
  state.eventPlacements=[{eventCardId:id,locationId:'miyama_town',visibility:{scope:hidden?'hidden_until_trigger':'public'},
    ruleInstanceId:'lostbelt-fixture',battleModifiers:[]}];
  const battle=()=>resolveBattlefield(state,{battlefieldId:'miyama_town',participants:[
    {playerId:a!.id,totalPower:20},{playerId:b!.id,totalPower:10},
  ]}).nextState.battleResults.at(-1)!;
  return {session,state,a:a!,b:b!,away:away!,battle};
}

it('debits public Permafrost arrivals and reveal once, then debits losers and absent players at combat end',()=>{
  const {session,state,a,b,away,battle}=fixture('event.alien_god.permafrost_empire',true);
  a.mana=5;b.mana=1;away.mana=5;a.vp=b.vp=away.vp=4;
  const entry={id:'permafrost-entry-fixture',type:'after_controller_enters_location',playerId:a.id,
    locationId:'miyama_town' as const,locationChanged:true};
  processAbilityEvent(state,entry);
  expect(state.players[0]!.mana).toBe(5);
  state.eventPlacements[0]!.visibility={scope:'public'};
  announceEventPlacementReveal(state,0);
  announceEventPlacementReveal(state,0);
  expect(state.players.slice(0,3).map(p=>p.mana)).toEqual([3,0,5]);
  processAbilityEvent(state,{...entry,id:'permafrost-reentry-fixture'});
  processAbilityEvent(state,{...entry,id:'permafrost-reentry-fixture'});
  expect(state.players[0]!.mana).toBe(1);
  state.battleResults=[battle()];
  state.round.activePhase='battle';
  (session as unknown as {finishBattleRound():void}).finishBattleRound();
  expect(state.players.slice(0,3).map(p=>p.vp)).toEqual([4,2,2]);
  const facts=session.logs.flatMap(log=>Array.isArray(log.payload?.automaticReceipts)?log.payload!.automaticReceipts:[]);
  expect(facts.filter(f=>f.source?.id==='lostbelt-fixture'&&[b.id,away.id].includes(f.playerId)).map(f=>f.change.delta)).toEqual([-2,-2]);
});

it('grants the Fairy event award once to the qualifying real battle loser',()=>{
  const {session,state,a,b,battle}=fixture('event.alien_god.fairy_round_table');
  const runtime=state.abilityRuntime!, id='master.u-olga-marie';
  const original=runtime.pack.characters![b.masterCardId!]!;
  runtime.pack={...runtime.pack,characters:{...runtime.pack.characters,[id]:{...original,id,
    publicInformation:{...original.publicInformation,initialRoster:'replacement_only'}}}};
  b.masterCardId=id;
  b.mana=1;b.vp=2;
  const result=battle();
  expect(result.winnerPlayerIds).toContain(a.id);
  state.battleResults=[result];
  const hook=session as unknown as {recordCommittedBattle(result:GameState['battleResults'][number]):void};
  hook.recordCommittedBattle(result);
  hook.recordCommittedBattle(result);
  expect([b.mana,b.vp]).toEqual([4,5]);
  const facts=session.logs.flatMap(log=>Array.isArray(log.payload?.automaticReceipts)?log.payload!.automaticReceipts:[]);
  expect(facts.filter(f=>f.source?.id==='lostbelt-fixture').map(f=>[f.change.resource,f.change.delta])).toEqual([['mana',3],['vp',3]]);
});
