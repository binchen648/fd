import { expect, it } from 'vitest';
import { ALIEN_CLIMAX_IDS, ALIEN_GOD_MASTER } from '../../src/ability/olga-olive-branch';
import { LAST_LAUGH } from '../../src/ability/event-reward-routing';
import { cardBattleEnvironment, resolveBattlefield } from '../../src/core/combat-resolver';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';

const ICE = 'event.alien_god.eternal_ice_flame';

function blankEarth() {
  const {state} = createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true});
  const [alien, ordinary] = state.players;
  alien!.masterCardId=ALIEN_GOD_MASTER;
  alien!.locationId=ordinary!.locationId='miyama_town';
  state.round={...state.round,roundNumber:9,activePhase:'battle'};
  state.currentSituationCardId=ALIEN_CLIMAX_IDS[0];
  return { state, alien:alien!, ordinary:ordinary! };
}

it('keeps printed battle VP but does not grant the Last Laugh ability bonus to a Whiteout-immune winner',()=>{
  const {state,alien,ordinary}=blankEarth();
  const runtime=state.abilityRuntime!;
  const modifier=runtime.pack.eventRules?.[LAST_LAUGH];
  expect(modifier?.mode).toBe('automatic');
  state.eventPlacements=[{eventCardId:LAST_LAUGH, locationId:'miyama_town',ruleInstanceId:'event-rule:1',
    visibility:{scope:'public'},battleModifiers:[],victoryPoints:4}];
  const settle=(first:number,second:number)=>resolveBattlefield(state,{battlefieldId:'miyama_town',participants:[
    {playerId:alien.id,totalPower:first},{playerId:ordinary.id,totalPower:second}]}).nextState.battleResults.at(-1)!;
  const immuneWin=settle(1,20);
  expect(immuneWin.winnerPlayerIds).toEqual([ordinary.id]);
  expect(immuneWin.eventVpPool).toBe(4);
  expect(immuneWin.vpReward).toBe(4);
  expect(immuneWin.vpAdjustments?.filter(row=>row.playerId===ordinary.id&&row.label?.includes(LAST_LAUGH))??[]).toEqual([]);
  const alienWin=settle(20,1);
  expect(alienWin.winnerPlayerIds).toEqual([alien.id]);
  expect(alienWin.eventVpPool).toBe(4);
  expect(alienWin.vpAdjustments).toContainEqual(expect.objectContaining({playerId:alien.id,delta:2}));
});

it('suppresses only a local event modifier for ordinary players, without suppressing the affected Alien God',()=>{
  const {state,alien,ordinary}=blankEarth();
  const type='master.sion.skill.s8';
  state.eventPlacements=[{eventCardId:ICE,locationId:'miyama_town',visibility:{scope:'public'},battleModifiers:[],victoryPoints:4}];
  for(const player of [alien,ordinary]){
    state.cards.push({instanceId:player.id+':attack',definitionId:type,ownerPlayerId:player.id,
      controllerPlayerId:player.id,zone:'attack_area',visibility:{scope:'public'}});
    state.abilityRuntime!.cardState[player.id+':attack']={active:true,faceDown:false,playedRound:9};
  }
  const rows=(id:string)=>cardBattleEnvironment(state,'miyama_town',id,id+':attack').rows.filter(row=>row.payload?.sourceId===ICE);
  expect(rows(ordinary.id)).toEqual([]);
  expect(rows(alien.id)).toMatchObject([{value:4}]);
});
it('keeps the mountain card revealed and scoring, but Whiteout prevents its otherwise unignorable ability defeat',()=>{
  const {state,alien,ordinary}=blankEarth();
  state.eventPlacements=[{eventCardId:'event.alien_god.interstellar_mountain_range',locationId:'miyama_town',
    visibility:{scope:'public'},battleModifiers:[],victoryPoints:5}];
  const score=()=>resolveBattlefield(state,{battlefieldId:'miyama_town',participants:[
    {playerId:ordinary.id,totalPower:20},{playerId:alien.id,totalPower:12}]}).nextState.battleResults.at(-1)!;
  expect(score()).toMatchObject({winnerPlayerIds:[ordinary.id],eventVpPool:5});
  state.currentSituationCardId=ALIEN_CLIMAX_IDS[1];
  expect(score()).toMatchObject({winnerPlayerIds:[alien.id],eventVpPool:5,excludedPlayerIds:[ordinary.id]});
});
it('ordinary co-winners preserve the normal split of Sleeping Laughter printed VP without applying its recipient ability',()=>{
  const {state,alien,ordinary}=blankEarth();
  const second=state.players[2]!;
  second.locationId='miyama_town';
  alien.locationId='shinto';
  const sleep='event.witch_on_the_holy_night.sleep_not_laugh';
  expect(state.abilityRuntime!.pack.eventRules?.[sleep]?.mode).toBe('automatic');
  state.eventPlacements=[{eventCardId:sleep,locationId:'miyama_town',ruleInstanceId:'event-rule:1',
    visibility:{scope:'public'},battleModifiers:[],victoryPoints:4}];
  const score=()=>resolveBattlefield(state,{battlefieldId:'miyama_town',participants:[
    {playerId:ordinary.id,totalPower:20},{playerId:second.id,totalPower:20}]}).nextState.battleResults.at(-1)!;
  const immuneResult=score();
  expect(immuneResult).toMatchObject({winnerPlayerIds:[ordinary.id,second.id],eventVpPool:4,vpReward:2});
  expect(immuneResult.vpAdjustments?.filter(row=>row.label?.startsWith(sleep))??[]).toEqual([]);
  alien.locationId='miyama_town';
  const mixed=resolveBattlefield(state,{battlefieldId:'miyama_town',participants:[
    {playerId:alien.id,totalPower:20},{playerId:ordinary.id,totalPower:20}]}).nextState.battleResults.at(-1)!;
  expect(mixed.vpReward).toBe(2);
  expect(mixed.vpAdjustments?.filter(row=>row.label?.startsWith(sleep))).toEqual([
    expect.objectContaining({playerId:alien.id,delta:2}),
  ]);
  state.currentSituationCardId=ALIEN_CLIMAX_IDS[1];
  expect(score().vpAdjustments).toEqual(expect.arrayContaining([
    expect.objectContaining({playerId:ordinary.id,delta:4}),
    expect.objectContaining({playerId:second.id,delta:4}),
  ]));
});