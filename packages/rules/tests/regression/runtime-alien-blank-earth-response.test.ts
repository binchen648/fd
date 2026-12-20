import { projectPublicEventResponse } from '../../src/projection/public-event-response';
import { restoreMatchSession } from '../../src/match-session';
import { expect, it } from 'vitest';
import { announceEventPlacementReveal, dispatchAbilityCommand, getLegalActions, projectAbilityState } from '../../src/ability/interpreter';
import { ALIEN_CLIMAX_IDS, ALIEN_GOD_MASTER } from '../../src/ability/olga-olive-branch';
import { cardBattleEnvironment } from '../../src/core/combat-resolver';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';

const ICE='event.alien_god.eternal_ice_flame';
const ID='whiteout.avoid_event';

it('offers a private event-specific decision, revalidates ownership, and never applies a choice to another physical copy',()=>{
  const {state}=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true});
  const [alien,ordinary]=state.players;
  alien!.masterCardId=ALIEN_GOD_MASTER;
  alien!.locationId='miyama_town';
  state.round={...state.round,roundNumber:9,activePhase:'action'};
  state.currentSituationCardId=ALIEN_CLIMAX_IDS[0];
  state.abilityRuntime!.responseWindows=[];
  const make=(id:string,locationId:'miyama_town'|'shinto')=>({eventCardId:ICE,locationId,ruleInstanceId:id,
    visibility:{scope:'public' as const},battleModifiers:[],victoryPoints:4});
  state.eventPlacements=[make('event-rule:1','miyama_town'),make('event-rule:2','shinto')];
  const source='master.sion.skill.s8';
  state.cards.push({instanceId:'u:attack',definitionId:source,ownerPlayerId:alien!.id,
    controllerPlayerId:alien!.id,zone:'attack_area',visibility:{scope:'public'}});
  state.abilityRuntime!.cardState['u:attack']={active:true,faceDown:false,playedRound:9};
  const buff=(field:'miyama_town'|'shinto')=>cardBattleEnvironment(state,field,alien!.id,'u:attack').rows.filter(row=>row.payload?.sourceId===ICE);
  announceEventPlacementReveal(state,0);
  const offer=getLegalActions(state,alien!.id).find(action=>action.type==='resolve_response'&&action.abilityId===ID);
  expect(offer).toBeDefined();
  if(offer?.type!=='resolve_response') throw new Error('Missing U opt-out command');
  expect(projectAbilityState(state,alien!.id).responseWindow?.id).toBe(offer.windowId);
  const projected=projectPublicEventResponse(state,projectAbilityState(state,alien!.id),alien!.id,state.abilityRuntime!.responseWindows[0]);
  expect(projected?.title).toBe('《无间冰焰世纪》· 白纸化响应');
  expect(projected?.candidates).toContainEqual(expect.objectContaining({label:'本回合不受此事件影响'}));
  for(const viewer of [ordinary!.id,'spectator']){
    expect(projectAbilityState(state,viewer).responseWindow).toBeUndefined();
    expect(getLegalActions(state,viewer)).not.toContainEqual(offer);
  }
  expect(dispatchAbilityCommand(state,ordinary!.id,offer).ok).toBe(false);
  expect(dispatchAbilityCommand(state,alien!.id,offer).ok).toBe(true);
  expect(dispatchAbilityCommand(state,alien!.id,offer).ok).toBe(false);
  expect(buff('miyama_town')).toEqual([]);
  state.players.find(player=>player.id===alien!.id)!.locationId='shinto';
  expect(buff('shinto')).toContainEqual(expect.objectContaining({value:4}));
  expect(state.eventPlacements.map(row=>row.victoryPoints)).toEqual([4,4]);
  announceEventPlacementReveal(state,0);
  expect(getLegalActions(state,alien!.id)).not.toContainEqual(offer);
});
it('restores a pending authenticated opening handoff and resumes the native round cursor once',()=>{
  const persistenceSecret='whiteout-opening-functional-fixture';
  const session=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true,persistenceSecret});
  const {state}=session;
  const alien=state.players[0]!;
  alien.masterCardId=ALIEN_GOD_MASTER;
  const runtime=state.abilityRuntime!;
  runtime.responseWindows=[];
  state.round={...state.round,roundNumber:9,activePhase:'round_start',startingSeat:1,prioritySeat:1};
  state.currentSituationCardId=ALIEN_CLIMAX_IDS[0];
  (state as typeof state & {modeState:Record<string,unknown>}).modeState.roundOpening={nextEvent:1};
  state.eventPlacements=[{eventCardId:'event.moon_holy_grail.last_laugh',locationId:'miyama_town',
    ruleInstanceId:'event-rule-5000',visibility:{scope:'public'},battleModifiers:[],victoryPoints:2}];
  announceEventPlacementReveal(state,0);
  const offered=getLegalActions(state,alien.id).find(option=>option.type==='resolve_response'&&option.abilityId===ID);
  expect(offered).toBeDefined();
  if(offered?.type!=='resolve_response')throw new Error('Missing opening opt-out command');
  const restored=restoreMatchSession(session.serializeSession(),{persistenceSecret});
  const retained=restored.getPlayerView(alien.id).legalActions;
  expect(retained).toContainEqual(offered);
  const keep=restoreMatchSession(session.serializeSession(),{persistenceSecret});
  const decline={type:'decline_this_window' as const,windowId:offered.windowId};
  expect(keep.dispatchPlayerAction(alien.id,decline).ok).toBe(true);
  expect(keep.dispatchPlayerAction(alien.id,decline).ok).toBe(false);
  expect(restored.getPlayerView('p2').legalActions).not.toContainEqual(offered);
  expect(restored.dispatchPlayerAction(alien.id,offered).ok).toBe(true);
  expect(restored.dispatchPlayerAction(alien.id,offered).ok).toBe(false);
  const mode=(restored.state as typeof state & {modeState:Record<string,unknown>}).modeState;
  const cursor=mode.roundOpening as {nextEvent:number}|undefined;
  if(cursor)expect(cursor.nextEvent).toBeGreaterThan(1);
  else expect(restored.state.round.activePhase).not.toBe('round_start');
});