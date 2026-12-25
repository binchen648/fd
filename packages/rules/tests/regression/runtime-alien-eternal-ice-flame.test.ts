import { expect, it } from 'vitest';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';
import { cardBattleEnvironment, resolveBattlefield } from '../../src/core/combat-resolver';

const eventId = 'event.alien_god.eternal_ice_flame';
const dual = 'master.sion.skill.s8';
const other = 'servant.artoriac.skill.sc-artoriac-1';

function fixture() {
  const session = createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true});
  const state = session.state;
  const player = state.players[0]!;
  player.locationId = 'miyama_town';
  state.eventPlacements = [{eventCardId:eventId,locationId:'miyama_town',visibility:{scope:'public'},battleModifiers:[]}];
  for (const id of [dual, other]) {
    const definition = state.abilityRuntime!.pack.cards[id]!;
    expect(definition).toBeDefined();
    state.cards.push({instanceId:id,definitionId:id,ownerPlayerId:player.id,controllerPlayerId:player.id,zone:'attack_area',visibility:{scope:'public'}});
    state.abilityRuntime!.cardState[id] = {active:true,faceDown:false,playedRound:state.round.roundNumber};
  }
  return {state,player};
}

it('applies only one same-field bonus to a multi-attribute printed physical attack',()=>{
  const {state,player} = fixture();
  const env = (field: 'miyama_town'|'shinto', id: string) => cardBattleEnvironment(state,field,player.id,id).rows.filter(row=>row.payload?.sourceId===eventId);
  expect(env('miyama_town',dual)).toMatchObject([{value:2,eventDisclosure:{definitionId:eventId,placementLocationId:'miyama_town',name:'无间冰焰世纪'}}]);
  expect(env('miyama_town',other)).toEqual([]);
  expect(env('shinto',dual)).toEqual([]);
  const result = resolveBattlefield(state,{battlefieldId:'miyama_town'}).nextState.battleResults.at(-1);
  expect(result?.participantBreakdowns.find(row=>row.playerId===player.id)?.modifiers.filter(row=>row.payload?.sourceId===eventId)).toMatchObject([{value:2}]);
});

it('uses +4 only for the authenticated Alien God role, and a hidden source stays inert',()=>{
  const {state,player} = fixture();
  const env = () => cardBattleEnvironment(state,'miyama_town',player.id,dual).rows.filter(row=>row.payload?.sourceId===eventId);
  const id = 'master.u-olga-marie';
  const runtime = state.abilityRuntime!;
  expect(runtime.pack.characters?.[id]?.publicInformation?.role).toBe('alien_god');
  player.masterCardId = id;
  expect(env()).toMatchObject([{value:4}]);
  state.eventPlacements[0]!.battleModifiers = [{sourceId:eventId,targetTag:'力量',value:2}];
  expect(env()).toMatchObject([{value:4}]);
  expect(env()).toHaveLength(1);
  const result = resolveBattlefield(state,{battlefieldId:'miyama_town'}).nextState.battleResults.at(-1);
  expect(result?.participantBreakdowns.find(row=>row.playerId===player.id)?.modifiers.filter(row=>row.payload?.sourceId===eventId)).toMatchObject([{value:4}]);
  state.eventPlacements[0]!.visibility={scope:'hidden_until_trigger'};
  expect(env()).toEqual([]);
});

it('grants Eternal Ice Flame bonus to production swift basic attack (card.cardq3)', () => {
  const { state, player } = fixture();
  const swiftId = 'card.cardq3';
  const def = state.abilityRuntime!.pack.cards[swiftId]!;
  expect(def.cardFace.attributes).toEqual(['迅捷']);
  state.cards.push({
    instanceId: swiftId,
    definitionId: swiftId,
    ownerPlayerId: player.id,
    controllerPlayerId: player.id,
    zone: 'attack_area',
    visibility: { scope: 'public' },
  });
  state.abilityRuntime!.cardState[swiftId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };

  const env = () => cardBattleEnvironment(state, 'miyama_town', player.id, swiftId).rows.filter(row => row.payload?.sourceId === eventId);
  expect(env()).toMatchObject([{ value: 2, eventDisclosure: { definitionId: eventId, placementLocationId: 'miyama_town', name: '无间冰焰世纪' } }]);

  player.masterCardId = 'master.u-olga-marie';
  expect(env()).toMatchObject([{ value: 4 }]);
});
