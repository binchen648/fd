import { expect, it } from 'vitest';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';
import { cardBattleEnvironment, resolveBattlefield } from '../../src/core/combat-resolver';

const eventId = 'event.alien_god.proper_human_history';
const alienId = 'master.u-olga-marie';

it('applies the printed -7 to the authenticated Alien God total once, not to individual attacks', () => {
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
    const instanceId=`${player.id}-human-history-fixture`;
    state.cards.push({instanceId,definitionId:attack,ownerPlayerId:player.id,controllerPlayerId:player.id,
      zone:'attack_area',visibility:{scope:'public'}});
    runtime.cardState[instanceId]={active:true,faceDown:false,playedRound:state.round.roundNumber};
    expect(cardBattleEnvironment(state,'miyama_town',player.id,instanceId).rows.filter(row=>row.payload?.sourceId===eventId)).toEqual([]);
  }
  const eventRows=()=>resolveBattlefield(state,{battlefieldId:'miyama_town'}).nextState.battleResults.at(-1)?.participantBreakdowns
    .map(row=>[row.playerId,row.modifiers.filter(mod=>mod.payload?.sourceId===eventId).map(mod=>mod.value)] as const).sort(([a],[b])=>a.localeCompare(b));
  expect(eventRows()).toEqual([[alien!.id,[-7]],[ordinary!.id,[]]]);
  state.eventPlacements[0]!.locationId='shinto';
  expect(eventRows()).toEqual([[alien!.id,[]],[ordinary!.id,[]]]);
});

it('includes formal Peperoncino as the printed India Crypter without needing a prior expansion', () => {
  const session=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true});
  const state=session.state;
  const [pepe,other] = state.players;
  pepe!.masterCardId='master.peperoncino';
  expect(state.abilityRuntime!.pack.characters?.[pepe!.masterCardId]?.name).toContain('佩佩隆奇诺');
  pepe!.locationId=other!.locationId='miyama_town';
  state.eventPlacements=[{eventCardId:eventId,locationId:'miyama_town',visibility:{scope:'public'},battleModifiers:[]}];
  const result=resolveBattlefield(state,{battlefieldId:'miyama_town',participants:[
    {playerId:pepe!.id,totalPower:20},{playerId:other!.id,totalPower:1},
  ]}).nextState.battleResults.at(-1);
  const modifiers=(id:string)=>result?.participantBreakdowns.find(row=>row.playerId===id)?.modifiers.filter(mod=>mod.payload?.sourceId===eventId);
  expect(modifiers(pepe!.id)).toMatchObject([{value:-7}]);
  expect(modifiers(pepe!.id)).toHaveLength(1);
  expect(modifiers(other!.id)).toEqual([]);
});
