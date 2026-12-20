import { expect, it } from 'vitest';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';
import { cardBattleEnvironment, resolveBattlefield } from '../../src/core/combat-resolver';

const eventId = 'event.alien_god.fairy_round_table';
const alienId = 'master.u-olga-marie';

it('adds the printed +3 to the authenticated Alien God total once, not to individual attacks', () => {
  const state=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true}).state;
  const [alien,ordinary]=state.players;
  const runtime=state.abilityRuntime!;
  alien!.locationId='miyama_town';
  ordinary!.locationId='miyama_town';
  const original=runtime.pack.characters![alien!.masterCardId!]!;
  runtime.pack={...runtime.pack, characters:{...runtime.pack.characters,[alienId]:{...original,id:alienId,
    publicInformation:{...original.publicInformation,initialRoster:'replacement_only'}}}};
  alien!.masterCardId=alienId;
  state.eventPlacements=[{eventCardId:eventId, locationId:'miyama_town', visibility:{scope:'public'}, battleModifiers:[]}];
  const attack='basic.strength.3';
  for (const player of [alien!,ordinary!]) {
    const instanceId=`${player.id}-fairy-fixture`;
    state.cards.push({instanceId,definitionId:attack,ownerPlayerId:player.id,controllerPlayerId:player.id,
      zone:'attack_area',visibility:{scope:'public'}});
    runtime.cardState[instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};
    expect(cardBattleEnvironment(state,'miyama_town',player.id,instanceId).rows.filter(row=>row.payload?.sourceId===eventId)).toEqual([]);
  }
  const eventRows=()=>resolveBattlefield(state,{battlefieldId:'miyama_town'}).nextState.battleResults.at(-1)?.participantBreakdowns
    .map(row=>[row.playerId,row.modifiers.filter(mod=>mod.payload?.sourceId===eventId).map(mod=>mod.value)]);
  expect(eventRows()).toEqual([[alien!.id,[3]],[ordinary!.id,[]]]);
  state.eventPlacements[0]!.locationId='shinto';
  expect(eventRows()).toEqual([[alien!.id,[]],[ordinary!.id,[]]]);
});

it('selects a real battle participant even if they lost, but never an uncontested visitor', async () => {
  const { fairyRoundTableBattleRecipients }=await import('../../src/ability/event-fairy-round-table');
  const state=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true}).state;
  const [alien,opponent]=state.players;
  alien!.locationId=opponent!.locationId='miyama_town';
  const runtime=state.abilityRuntime!;
  const original=runtime.pack.characters![alien!.masterCardId!]!;
  runtime.pack={...runtime.pack,characters:{...runtime.pack.characters,[alienId]:{...original,id:alienId,
    publicInformation:{...original.publicInformation,initialRoster:'replacement_only'}}}};
  alien!.masterCardId=alienId;
  state.eventPlacements=[{eventCardId:eventId, locationId:'miyama_town', visibility:{scope:'public'},
    battleModifiers:[],ruleInstanceId:'printed-event-fixture'}];
  const battle=resolveBattlefield(state,{battlefieldId:'miyama_town',participants:[
    {playerId:alien!.id,totalPower:1},{playerId:opponent!.id,totalPower:30},
  ]}).nextState.battleResults.at(-1)!;
  expect(battle.winnerPlayerIds).not.toContain(alien!.id);
  expect(fairyRoundTableBattleRecipients(state,battle)).toEqual([{playerId:alien!.id,placementId:'printed-event-fixture'}]);
  const solo=resolveBattlefield(state,{battlefieldId:'miyama_town',participants:[
    {playerId:alien!.id,totalPower:10},
  ]}).nextState.battleResults.at(-1)!;
  expect(fairyRoundTableBattleRecipients(state,solo)).toEqual([]);
  state.eventPlacements[0]!.visibility={scope:'hidden_until_trigger'};
  expect(fairyRoundTableBattleRecipients(state,battle)).toEqual([]);
});
