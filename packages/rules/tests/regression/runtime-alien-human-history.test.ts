import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { announceEventPlacementReveal } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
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

it('reveals exactly one ordinary room-pool event at the physical source location and removes only that instance',()=>{
  const eventPoolId='event-set.moon_holy_grail';
  const ordinary=pack.eventSets.find(pool=>pool.id===eventPoolId)!.cardIds;
  const [first,second]=[...new Set(ordinary)] as [string,string];
  const otherSet='event.midsummer.ice_thunder_fist';
  const session=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true,eventPoolId});
  const state=session.state;
  state.eventDeck=[otherSet,first,second];
  state.eventOutsideGame=[second];
  state.eventPlacements=[
    {eventCardId:eventId,locationId:'miyama_town',visibility:{scope:'hidden_until_trigger'},ruleInstanceId:'history-printed-fixture'},
    {eventCardId:first,locationId:'shinto',visibility:{scope:'public'},ruleInstanceId:'unrelated-same-face'},
  ];
  announceEventPlacementReveal(state,0,eventPoolId);
  expect(state.eventDeck).toEqual([otherSet,first,second]);
  state.eventPlacements[0]!.visibility={scope:'public'};
  announceEventPlacementReveal(state,0,eventPoolId);
  announceEventPlacementReveal(state,0,eventPoolId);
  expect(state.eventDeck).toEqual([otherSet,second]);
  expect(state.eventOutsideGame).toEqual([second]);
  expect(state.eventPlacements).toHaveLength(3);
  const child=state.eventPlacements[2]!;
  expect(child).toMatchObject({eventCardId:first,locationId:'miyama_town',visibility:{scope:'public'}});
  expect(child.ruleInstanceId).toBeTruthy();
  expect(child.ruleInstanceId).not.toBe('unrelated-same-face');
  // Keep the ordinary borrowed card, but take the unreleased test-only Alien source out
  // before the normal signed restore. This does not bypass the full Lostbelt restore gate.
  state.eventPlacements.shift();
  const restored=restoreMatchSession(session.serializeSession());
  expect(restored.state.eventPlacements.some(card=>card.ruleInstanceId===child.ruleInstanceId)).toBe(true);
  (restored as unknown as {discardRoundSituationAndEvents():void}).discardRoundSituationAndEvents();
  expect(restored.state.eventOutsideGame).toEqual([second,first]);
  expect(restored.state.eventPlacements).toEqual([]);
  expect([...(restored.state.eventDeck??[]),...(restored.state.eventDiscardPile??[]).map(value=>value.eventCardId)]
    .filter(value=>value===first)).toHaveLength(1);
});
it('uses the actual MatchSession pool and does not revive an empty reveal from another location',()=>{
  const eventPoolId='event-set.witch_on_the_holy_night';
  const selected='event.witch_on_the_holy_night.surprise';
  const other='event.moon_holy_grail.last_laugh';
  const session=createPostOpeningSession({seed:19,humanPlayerIds:humans,preserveRosterOrder:true,eventPoolId});
  const state=session.state, runtime=state.abilityRuntime!;
  const standard=Object.values(runtime.pack.eventRules!).find(rule=>rule.cardType==='event')!;
  // The dedicated event itself is still unpublished. Only the source registration
  // is controlled; room-pool validation and placement use production entry points.
  runtime.pack={...runtime.pack,eventRules:{...runtime.pack.eventRules,
    [eventId]:{...standard,id:eventId,abilities:[]}}};
  state.eventDeck=[other,selected];
  state.eventPlacements=[];
  const hooks=session as unknown as {
    recordEventPlacement(target:typeof state,id:string,field:'miyama_town'|'shinto',visibility:'public'):void;
  };
  hooks.recordEventPlacement(state,eventId,'miyama_town','public');
  expect(state.eventPlacements.map(p=>[p.eventCardId,p.locationId])).toEqual([[eventId,'miyama_town'],[selected,'miyama_town']]);
  expect(state.eventDeck).toEqual([other]);
  hooks.recordEventPlacement(state,eventId,'shinto','public');
  expect(state.eventPlacements.map(p=>p.eventCardId)).toEqual([eventId,selected,eventId]);
  state.eventDeck.push(selected);
  announceEventPlacementReveal(state,2,eventPoolId);
  expect(state.eventDeck).toEqual([other,selected]);
  expect(state.eventPlacements.map(p=>[p.eventCardId,p.locationId])).toEqual([[eventId,'miyama_town'],[selected,'miyama_town'],[eventId,'shinto']]);
});