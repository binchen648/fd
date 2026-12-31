import { hasNativeRoundAttemptMarker, nativeRoundAttemptEventId, setNativeRoundAttemptMarker } from '../ability/round-attempt-event';
import {observeCielRoundVpCredits,resetCielLegacyRoundVpLedger} from '../ability/ciel-doctrine';
import { jinakoCommittedWorkshopDepartureSource } from '../ability/jinako-opening-power';
import { appendDoNativeLog, pushDoNativeLog } from '../do-incremental-capture';
import { doHasProcessedEvent } from '../do-incremental-capture';
import { workshopActive } from '../ability/taiga-stamps';
import { drawCivilizationRuinCard, isCivilizationRuinBattlefield } from '../ability/altera-tear';
import { preEntryEngagedPlayerIds } from '../ability/event-location-equals-controller';
import starterPack from "../data/cards/starter-pack.json";
import type { BattleDeclarationState, GameState, PhaseName } from "../schema/game";
import type { AbilityEvent } from "../ability/types";
import { createRoundStartEventPlacements, type RoundStartEventDraw } from "./event-engine";
import { buildTransition } from "./phase-machine";
import { battleEffectConditions, type BattleEffectCondition, type EffectDescriptor, type EffectStackItem } from "../schema/effect";
import {
  applyBattleScoring,
  applyEliminationAndThresholdLog,
  applyOccupiedLocationRewards,
} from "./scoring-resolver";
import {
  applySituationAtRoundStart,
  canUseSituationForRemainingPlayers,
  type SituationCardRuntime,
} from "./situation-engine";
import { playServantCardPair } from "./card-play";
import { assignInitialPlayerLocations, movePlayer } from "./movement";
import { resolveBattlefield } from "./combat-resolver";
import { resolveEffectsForWindow } from "./effect-resolver";
import { getEnabledLocations } from "./map-engine";
import { copyBattleCloseDrawPlayServerAuthority, isBattleCloseDrawPlayServerAuthorityConsistent } from '../ability/battle-close-draw-play-authority';
import { copyBattlefieldAttackOfferServerAuthority, isBattlefieldAttackOfferServerAuthorityConsistent } from '../ability/battlefield-attack-offer-authority';
import { copyOpponentCloseToOneServerAuthority, getOpponentCloseToOneServerAuthority } from '../ability/opponent-close-to-one-authority';
import { advanceAbilityPhase, announceEventPlacementReveal, battleDrawnPhaseWindow, cloneGameStateSharingPack, drainPostScoringWinObligations, processAbilityEvent, processAbilitySystemEvent, recordBattlefieldEncounters, settleCommittedLocationDeparture, sionMoonRestartPlan } from '../ability/interpreter';
import { flushBattleTerminalEvent, stageBattleTerminalEvent } from '../ability/battle-terminal';
import { continueActionReveals, openChaldeasReveal } from '../ability/chaldeas-reveal';
import { initializeEventRulePlacements } from '../ability/event-rule';
import { isBorrowedEvent } from '../ability/borrowed-event-identity';
import { refreshDerivedCardPlayForbids } from '../ability/color-token';

function hasPendingAbilityResolution(state: GameState): boolean {
  return !!state.abilityRuntime && (!!state.abilityRuntime.pendingDecision || state.abilityRuntime.responseWindows.length > 0 || state.abilityRuntime.hostRequests.length > 0 || !!battleDrawnPhaseWindow(state) || !!sionMoonRestartPlan(state));
}

export interface GameLoopResult {
  nextState: GameState;
  /** Resolve the exposed ability window on nextState before resuming this step. */
  pauseReason?: 'ability_resolution' | 'action_reveal';
  transition: {
    from: PhaseName;
    to: PhaseName;
  };
}

export interface ActionMovementInput {
  type: "move";
  playerId: string;
  to: "miyama_town" | "shinto" | "magic_workshop" | "recon" | "moon_holy_grail";
  movementKind: "normal" | "effect";
}

export interface ActionPlayInput {
  type: "play";
  playerId: string;
  cardInstanceIds: string[];
  revealedCardInstanceIds: string[];
}

export interface GameLoopInput {
  situationCard?: SituationCardRuntime;
  eventDraws?: RoundStartEventDraw[];
  action?: ActionMovementInput | ActionPlayInput;
}

interface StarterPackEffectCandidate {
  id?: unknown;
  timing?: unknown;
  handler?: unknown;
  conditions?: unknown;
  payload?: unknown;
}

function isBattleEffectDescriptor(effect: StarterPackEffectCandidate): effect is EffectDescriptor {
  return (
    typeof effect.id === 'string' &&
    effect.timing === 'battle' &&
    typeof effect.handler === 'string' &&
    (effect.conditions === undefined || Array.isArray(effect.conditions)) &&
    (effect.payload === undefined || typeof effect.payload === 'object')
  );
}

function normalizeBattleEffectDescriptor(
  effect: StarterPackEffectCandidate,
): EffectDescriptor {
  const normalizedConditions = Array.isArray(effect.conditions)
    ? effect.conditions.filter(
        (condition): condition is BattleEffectCondition =>
          typeof condition === 'string' && battleEffectConditions.includes(condition as BattleEffectCondition),
      )
    : undefined;

  return {
    id: String(effect.id),
    timing: 'battle',
    handler: String(effect.handler),
    ...(normalizedConditions ? { conditions: normalizedConditions } : {}),
    ...(effect.payload && typeof effect.payload === 'object' ? { payload: effect.payload as Record<string, unknown> } : {}),
  };
}

interface BattleEffectContext {
  battlefieldId: GameState["map"]["locations"][number]["id"];
  controllerPlayerId: string;
  declaredBattlefieldIds: GameState["map"]["locations"][number]["id"][];
  controllerAtBattlefield: boolean;
  hasPublicAttackCardAtBattlefield: boolean;
}

function getDeclaredBattlefieldIds(state: GameState): GameState["map"]["locations"][number]["id"][] {
  return (state.battleDeclarations ?? []).map((declaration) => declaration.battlefieldId);
}

function hasCondition(effect: EffectDescriptor, condition: BattleEffectCondition): boolean {
  return effect.conditions?.includes(condition) ?? false;
}

function evaluateBattleEffectConditions(
  effect: EffectDescriptor,
  context: BattleEffectContext,
): boolean {
  if (hasCondition(effect, "same_battlefield") && !context.controllerAtBattlefield) {
    return false;
  }

  if (hasCondition(effect, "requires_public_attack") && !context.hasPublicAttackCardAtBattlefield) {
    return false;
  }

  if (
    hasCondition(effect, "requires_declared_battle") &&
    !context.declaredBattlefieldIds.includes(context.battlefieldId)
  ) {
    return false;
  }

  return true;
}

function buildBattleEffectContext(
  state: GameState,
  battlefieldId: GameState["map"]["locations"][number]["id"],
  controllerPlayerId: string,
): BattleEffectContext {
  const controller = state.players.find((player) => player.id === controllerPlayerId);
  const controllerAtBattlefield = controller?.locationId === battlefieldId;
  const hasPublicAttackCardAtBattlefield = state.cards.some((candidate) => {
    if (
      candidate.controllerPlayerId !== controllerPlayerId ||
      candidate.zone !== "field" ||
      candidate.visibility.scope !== "public"
    ) {
      return false;
    }

    const definition = starterPack.servants.find((entry) => entry.id === candidate.definitionId);
    return definition?.type === "servant_attack" && controllerAtBattlefield;
  });

  return {
    battlefieldId,
    controllerPlayerId,
    declaredBattlefieldIds: getDeclaredBattlefieldIds(state),
    controllerAtBattlefield,
    hasPublicAttackCardAtBattlefield,
  };
}

function shouldResolveBattlefield(
  locationId: GameState["map"]["locations"][number]["id"],
  declarations?: BattleDeclarationState[],
): boolean {
  if (!declarations?.length) {
    return true;
  }

  return declarations.some((declaration) => declaration.battlefieldId === locationId);
}

function buildBattleEffectStack(
  state: GameState,
  battlefieldId: GameState["map"]["locations"][number]["id"],
): EffectStackItem[] {
  const publicSkillCards = state.cards.filter((card) => card.zone === "field" && card.visibility.scope === "public");

  return publicSkillCards.flatMap((card) => {
    const definition = starterPack.servants.find((entry) => entry.id === card.definitionId);
    if (definition?.type !== "servant_skill") {
      return [];
    }

    const context = buildBattleEffectContext(state, battlefieldId, card.controllerPlayerId);

    return definition.effects
      .filter(isBattleEffectDescriptor)
      .map(normalizeBattleEffectDescriptor)
      .filter((effect) => evaluateBattleEffectConditions(effect, context))
      .map((effect) => ({
        sourceCardId: card.instanceId,
        controllerPlayerId: card.controllerPlayerId,
        effect: {
          ...effect,
          timing: "battle",
          payload: {
            ...effect.payload,
            targetPlayerId: card.controllerPlayerId,
            sourceCardDefinitionId: definition.id,
            skillId: definition.id,
          },
        },
      }));
  });
}

function getScheduledSituationForRound(state: GameState): SituationCardRuntime | undefined {
  const scheduledSituation = state.contentRuntime?.situations.find(
    (candidate) => candidate.round === state.round.roundNumber,
  );

  if (!scheduledSituation) {
    return undefined;
  }

  return {
    cardId: scheduledSituation.cardId,
    ...(scheduledSituation.minimumRemainingPlayers !== undefined
      ? { minimumRemainingPlayers: scheduledSituation.minimumRemainingPlayers }
      : {}),
    ...(scheduledSituation.sharedManaReward !== undefined
      ? { sharedManaReward: scheduledSituation.sharedManaReward }
      : {}),
    ...(scheduledSituation.battleModifiers?.length
      ? { battleModifiers: scheduledSituation.battleModifiers }
      : {}),
  };
}

function getScheduledEventDrawsForRound(state: GameState): RoundStartEventDraw[] {
  return (state.contentRuntime?.eventDraws ?? [])
    .filter((candidate) => candidate.round === state.round.roundNumber)
    .map((candidate) => ({
      locationId: candidate.locationId,
      eventCardId: candidate.eventCardId,
      ...(candidate.victoryPoints !== undefined ? { victoryPoints: candidate.victoryPoints } : {}),
      ...(candidate.battleModifiers?.length ? { battleModifiers: candidate.battleModifiers } : {}),
    }));
}

function runRoundStartSystems(
  state: GameState,
  input?: GameLoopInput,
): GameState {
  let nextState = applyEliminationAndThresholdLog(state).nextState;
  nextState = applyOccupiedLocationRewards(nextState).nextState;
  observeCielRoundVpCredits(nextState);
  const activePlayers = nextState.players.filter((player) => player.status === "active").length;
  const situationCard = input?.situationCard ?? getScheduledSituationForRound(nextState);

  if (situationCard && canUseSituationForRemainingPlayers(activePlayers, situationCard)) {
    nextState = applySituationAtRoundStart(nextState, situationCard).nextState;
  }

  const scheduledDraws = input?.eventDraws ?? getScheduledEventDrawsForRound(nextState);
  const eventDraws: RoundStartEventDraw[] = [];
  const ruinPlacements: GameState['eventPlacements'] = [];
  const ruinHost = nextState as GameState & { modeState?: Record<string, unknown> };
  if (ruinHost.modeState) ruinHost.modeState = structuredClone(ruinHost.modeState);
  for (const draw of scheduledDraws) {
    if (isCivilizationRuinBattlefield(nextState, draw.locationId)) {
      const ruinId = drawCivilizationRuinCard(nextState);
      if (ruinId) {
        ruinPlacements.push({
          locationId: draw.locationId,
          eventCardId: ruinId,
          visibility: { scope: 'public' },
          victoryPoints: 4,
        });
      }
      continue;
    }
    eventDraws.push(draw);
  }
  if (eventDraws.length || ruinPlacements.length) {
    const placements = createRoundStartEventPlacements(nextState, eventDraws).concat(ruinPlacements);

    nextState = {
      ...nextState,
      eventPlacements: nextState.eventPlacements.concat(placements),
      log: appendDoNativeLog(nextState.log,
        placements.map((placement) => ({
          type: "event_placed",
          message: `event:${placement.eventCardId}@${placement.locationId}`,
        })),
      ),
    };
  }

  return nextState;
}

function battleResultLoserIds(result: GameState['battleResults'][number]): string[] {
  const suppressed = new Set(result.lossEffectSuppressedPlayerIds ?? []);
  return result.participantBreakdowns
    .map((participant) => participant.playerId)
    .filter((playerId) => !result.winnerPlayerIds.includes(playerId) && !suppressed.has(playerId));
}

function queuePostScoringBattleResultEvents(
  state: GameState,
  results: GameState['battleResults'],
): GameState {
  const runtime = state.abilityRuntime;
  if (!runtime) return state;
  const battlePhaseResolutionId = `battle-phase:${state.round.roundNumber}`;
  const pending = runtime.pendingPostBattleEvents ??= [];
  const resultIds: string[] = [];
  const battleIds: string[] = [];
  const battleParticipantIds: string[] = [];

  for (const [index, result] of results.entries()) {
    const battleId = `${battlePhaseResolutionId}:battle:${result.battlefieldId}:${index + 1}`;
    const resultId = `${battleId}:result`;
    battleIds.push(battleId);
    resultIds.push(resultId);
    const loserIds = battleResultLoserIds(result);
    const participants = result.participantBreakdowns.map((participant) => participant.playerId);
    battleParticipantIds.push(...participants);
    if (!doHasProcessedEvent(runtime.processedEvents, resultId) && !pending.some((event) => event.id === resultId)) {
      pending.push({
        id: resultId,
        type: 'after_battle_result_determined',
        battlePhaseResolutionId,
        battleId,
        resultId,
        battleParticipantIds: participants,
        battleParticipantPowers: Object.fromEntries(result.participantBreakdowns.map((participant) => [participant.playerId, participant.effectivePower])),
        ...(result.battleEventEffectiveVp!==undefined?{battleEventEffectiveVp:result.battleEventEffectiveVp}:{}),
        battlefieldId: result.battlefieldId,
        locationId: result.battlefieldId,
        battleResult: { winners: [...result.winnerPlayerIds], loserIds },
      });
    }
  }

  if (results.length > 0) {
    pushDoNativeLog(state.log, {
      type: 'battle_post_scoring_barrier_open',
      message: battlePhaseResolutionId,
      payload: {
        battlePhaseResolutionId,
        scoredBattlefieldIds: results.map((result) => result.battlefieldId),
        resultIds,
      },
    });
  }
  stageBattleTerminalEvent(state, {
    battlePhaseResolutionId,
    battleIds,
    resultIds,
    scoringReceiptIds: results.map((result) => `${battlePhaseResolutionId}:score:${result.battlefieldId}`),
    battleParticipantIds: [...new Set(battleParticipantIds)],
    battleOutcomes: results.map((result) => ({
      battlefieldId: result.battlefieldId,
      participantPlayerIds: result.participantBreakdowns.map((participant) => participant.playerId),
      winnerPlayerIds: [...result.winnerPlayerIds],
      ...(result.strongerMatchingAttackWinnerIds ? { strongerMatchingAttackWinnerIds: result.strongerMatchingAttackWinnerIds } : {}),
    })),
  });
  return state;
}

function flushPostScoringBattleResultEvents(state: GameState): GameState {
  if (!state.abilityRuntime) return state;
  state.abilityRuntime.pendingPostBattleEvents ??= [];
  while ((state.abilityRuntime.pendingPostBattleEvents?.length ?? 0) > 0) {
    if (hasPendingAbilityResolution(state)) break;
    drainPostScoringWinObligations(state);
    if (hasPendingAbilityResolution(state)) break;
    const event:AbilityEvent = structuredClone(state.abilityRuntime.pendingPostBattleEvents![0]!);
    if (event.locationId === undefined && event.battlefieldId !== undefined) event.locationId = event.battlefieldId;
    processAbilityEvent(state, event);
    if(state.abilityRuntime?.pendingPostScoringCursor?.rootId===event.id){
      if(hasPendingAbilityResolution(state))break;
      continue;
    }
    if(state.abilityRuntime?.pendingPostBattleEvents?.[0]?.id!==event.id)break;
    state.abilityRuntime!.pendingPostBattleEvents!.shift();
    pushDoNativeLog(state.log, {
      type: 'battle_result_event_dispatched',
      message: event.id,
      payload: {
        battlePhaseResolutionId: event.battlePhaseResolutionId,
        battleId: event.battleId,
        resultId: event.resultId,
        battlefieldId: event.battlefieldId,
      },
    });
  }
  const terminal = flushBattleTerminalEvent(state);
  if (terminal) {
    pushDoNativeLog(state.log, {
      type: 'battle_terminal_event_dispatched',
      message: terminal.id,
      payload: {
        battlePhaseResolutionId: terminal.battlePhaseResolutionId,
        battleIds: terminal.battleIds,
        resultIds: terminal.resultIds,
        scoringReceiptIds: terminal.scoringReceiptIds,
        battleParticipantIds: terminal.battleParticipantIds,
      },
    });
  }
  return state;
}

function runBattlePhase(state: GameState): GameState {
  const flushed = flushPostScoringBattleResultEvents(state);
  if (hasPendingAbilityResolution(flushed) || flushed.abilityRuntime?.pendingPostScoringCursor || (flushed.abilityRuntime?.pendingPostBattleEvents?.length ?? 0) > 0) return flushed;

  const enabledLocations = getEnabledLocations(flushed.map, flushed.locationConfig);
  const contestedBattlefields = enabledLocations.filter((location) => {
    const supportsBattle =
      location.rewardHooks.includes("battle_rewards") || location.tags.includes("battlefield") || workshopActive(flushed,location.id);

    if (!supportsBattle || !shouldResolveBattlefield(location.id, flushed.battleDeclarations)) {
      return false;
    }

    const activeOccupants = flushed.players.filter(
      (player) => player.status === "active" && player.locationId === location.id,
    );

    return activeOccupants.length >= 1;
  });

  const resolvedState = contestedBattlefields.reduce((nextState, location) => {
    if (hasPendingAbilityResolution(nextState) || doHasProcessedEvent(nextState.abilityRuntime?.processedEvents, `battle:${nextState.round.roundNumber}:${location.id}`)) return nextState;
    const applicableBattleEffects = nextState.effectStack.filter((item) => {
      if (item.effect.timing !== "battle") {
        return false;
      }

      const context = buildBattleEffectContext(nextState, location.id, item.controllerPlayerId);
      return evaluateBattleEffectConditions(item.effect, context);
    });
    const deferredEffects = nextState.effectStack.filter((item) => !applicableBattleEffects.includes(item));
    const nonBattleDeferredEffects = deferredEffects.filter((item) => item.effect.timing !== "battle");
    const battleEffectStack = buildBattleEffectStack(nextState, location.id);
    const stateWithBattleEffects = {
      ...nextState,
      effectStack: nonBattleDeferredEffects.concat(applicableBattleEffects, battleEffectStack),
    };
    copyLoopAuthorities(nextState,stateWithBattleEffects);
    const afterEffects = resolveEffectsForWindow(stateWithBattleEffects, "battle").nextState;
    carryLoopAuthorities(stateWithBattleEffects,afterEffects);
    const resolved=resolveBattlefield(afterEffects, {
      battlefieldId: location.id,
      revealHiddenEvents: true,
    }).nextState;
    carryLoopAuthorities(afterEffects,resolved);
    return resolved;
  }, flushed);

  const cleanedState: GameState = {
    ...resolvedState,
    battleDeclarations: hasPendingAbilityResolution(resolvedState) ? resolvedState.battleDeclarations ?? [] : [],
    effectStack: resolvedState.effectStack.filter((item) => item.effect.timing !== "battle"),
  };
  copyLoopAuthorities(resolvedState,cleanedState);
  if (hasPendingAbilityResolution(cleanedState)) return cleanedState;

  const resolvedBattles = structuredClone(cleanedState.battleResults);
  if (resolvedBattles.length === 0) {
    queuePostScoringBattleResultEvents(cleanedState, resolvedBattles);
    return flushPostScoringBattleResultEvents(cleanedState);
  }
  const scoredState = applyBattleScoring(cleanedState).nextState;
  carryLoopAuthorities(cleanedState,scoredState);
  observeCielRoundVpCredits(scoredState);
  queuePostScoringBattleResultEvents(scoredState, resolvedBattles);
  return flushPostScoringBattleResultEvents(scoredState);
}

function runCleanupPhase(state: GameState): GameState {
  const scoredState = state.battleResults.length > 0 ? applyBattleScoring(state).nextState : state;
  carryLoopAuthorities(state,scoredState);
  observeCielRoundVpCredits(scoredState);
  const cleaned={...scoredState,battleSkillEffects:[]};
  copyLoopAuthorities(scoredState,cleaned);
  return cleaned;
}

const coreActionReveal = 'core-action-reveal-entry';
const coreActionRevealComplete = 'core-action-reveal-complete';
const coreMovePending = 'core-action-move-pending';

function coreActionRevealPending(state:GameState):boolean {
  return state.round.activePhase==='action'&&hasNativeRoundAttemptMarker(state,coreActionReveal)&&!hasNativeRoundAttemptMarker(state,coreActionRevealComplete);
}

function finishCoreActionReveal(state:GameState):boolean {
  const round=state.round.roundNumber;
  initializeEventRulePlacements(state,state.abilityRuntime!.pack);
  const status=continueActionReveals(state,{
    open:(id,target,borrowedId)=>openChaldeasReveal(state,id,target,borrowedId,()=>true,processAbilityEvent),
    reveal:(id,location,index,borrowedId)=>{
      const prior=state.eventPlacements[index]!;
      const metadata=state.abilityRuntime!.pack.eventCatalog?.[id];
      const placement:GameState['eventPlacements'][number]=id===prior.eventCardId
        ? {...prior,visibility:{scope:'public',revealReason:'action_start'}}
        : {eventCardId:id,locationId:location,visibility:{scope:'public',revealReason:'action_start'},
          ...(isBorrowedEvent(state,borrowedId)?{ruleInstanceId:borrowedId}:{}),
          ...(metadata?.printedReward!==undefined?{victoryPoints:metadata.printedReward}:{}),
          ...(metadata?.battleModifiers?.length?{battleModifiers:structuredClone(metadata.battleModifiers)}:{})};
      // A same-definition swap still exchanges physical occurrences. Borrowed identity
      // follows the revealed occurrence, never the definition or former board slot.
      if (isBorrowedEvent(state,borrowedId)) placement.ruleInstanceId=borrowedId;
      else if (isBorrowedEvent(state,placement.ruleInstanceId)) delete placement.ruleInstanceId;
      state.eventPlacements[index]=placement;
      initializeEventRulePlacements(state,state.abilityRuntime!.pack);
      pushDoNativeLog(state.log,{type:'event_revealed',message:'shinto action start reveal',
        payload:{locationId:location,count:1,placement:structuredClone(placement)}});
      announceEventPlacementReveal(state,index);
    },
  });
  if(status!=='complete')return false;
  refreshDerivedCardPlayForbids(state);
  advanceAbilityPhase(state,'action',round,undefined,'action_reveal_settle');
  if(hasPendingAbilityResolution(state))return false;
  const first=state.players.find(p=>p.status==='active'&&p.seat===state.round.prioritySeat);
  if(first)processAbilityEvent(state,{id:nativeRoundAttemptEventId(state,'action-turn-start',first.id),type:'on_controller_action_turn_start',playerId:first.id});
  setNativeRoundAttemptMarker(state,coreActionRevealComplete);
  return !hasPendingAbilityResolution(state);
}

function copyLoopAuthorities(from:GameState,to:GameState):void {
  if(from===to)return;
  copyBattleCloseDrawPlayServerAuthority(from,to);
  copyBattlefieldAttackOfferServerAuthority(from,to);
  copyOpponentCloseToOneServerAuthority(from,to);
}
// Resolvers may have established or retired authority on their own returned state.
// Never replace authority that already matches the live transaction.
function carryLoopAuthorities(from:GameState,to:GameState):void {
  if(from===to)return;
  if(!isBattleCloseDrawPlayServerAuthorityConsistent(to))copyBattleCloseDrawPlayServerAuthority(from,to);
  if(!isBattlefieldAttackOfferServerAuthorityConsistent(to))copyBattlefieldAttackOfferServerAuthority(from,to);
  if(to.abilityRuntime?.pendingOpponentCloseToOne?.length&&!getOpponentCloseToOneServerAuthority(to))copyOpponentCloseToOneServerAuthority(from,to);
}
export function stepGameLoop(
  state: GameState,
  input?: GameLoopInput,
): GameLoopResult {
  if (hasPendingAbilityResolution(state)) return { nextState: state, transition: { from: state.round.activePhase, to: state.round.activePhase },
    pauseReason:coreActionRevealPending(state)?'action_reveal':'ability_resolution' };
  if(coreActionRevealPending(state)){
    const resumed=cloneGameStateSharingPack(state);
    copyLoopAuthorities(state,resumed);
    const complete=finishCoreActionReveal(resumed);
    return {nextState:resumed,transition:{from:'action',to:'action'},...(!complete?{pauseReason:'action_reveal' as const}:{})};
  }
  const transition = buildTransition(state.round.activePhase);
  const roundNumber =
    transition.to === "round_start"
      ? state.round.roundNumber + 1
      : state.round.roundNumber;

  let nextState: GameState = {
    ...state,
    round: {
      ...state.round,
      ...(!state.abilityRuntime ? {roundNumber,activePhase:transition.to} : {}),
    },
    log: appendDoNativeLog(state.log, {
      type: "phase_transition",
      message: `${transition.from} -> ${transition.to}`,
    }),
  };

  copyLoopAuthorities(state,nextState);
  if (transition.to === "round_start") {
    resetCielLegacyRoundVpLedger(nextState);
    if (nextState.abilityRuntime) {
      // The shared phase owner must see the old round before new opening grants.
      advanceAbilityPhase(nextState,'round_start',roundNumber,undefined,'round_start_entry');
    }
    const entered = nextState;
    nextState = runRoundStartSystems(nextState, input);
    const { nextState: afterPlacement } = assignInitialPlayerLocations(nextState);
    nextState = afterPlacement;
    if (nextState.abilityRuntime) {
      carryLoopAuthorities(entered,nextState);
      refreshDerivedCardPlayForbids(nextState);
      advanceAbilityPhase(nextState,'round_start',roundNumber,undefined,'round_start_settle');
      const locations = new Set(nextState.players.map(player => player.locationId));
      for (const location of locations) recordBattlefieldEncounters(nextState, location);
    }
    return {nextState,transition,...(hasPendingAbilityResolution(nextState)?{pauseReason:'ability_resolution' as const}:{})};
  }

  if (state.round.activePhase==='advance' && transition.to==='action' && nextState.abilityRuntime) {
    const entered=cloneGameStateSharingPack(nextState);
    copyLoopAuthorities(nextState,entered);
    advanceAbilityPhase(entered,'action',roundNumber,undefined,'action_reveal_entry');
    setNativeRoundAttemptMarker(entered,coreActionReveal);
    const complete=finishCoreActionReveal(entered);
    return {nextState:entered,transition,...(!complete?{pauseReason:'action_reveal' as const}:{})};
  }
  const resumeMove=state.round.activePhase==='action'&&state.abilityRuntime?.abilityUsage[coreMovePending]===roundNumber;
  if(resumeMove){
    // Only finish the already committed action. Ignore any replayed or new action payload.
    const previous=nextState;
    nextState=cloneGameStateSharingPack(previous);
    copyLoopAuthorities(previous,nextState);
    delete nextState.abilityRuntime!.abilityUsage[coreMovePending];
  }
  if (!resumeMove && state.round.activePhase === "action" && input?.action?.type === "move") {
    const movingPlayerId = input.action.playerId;
    const origin = state.players.find(player => player.id === movingPlayerId)?.locationId;
    const preEntry = preEntryEngagedPlayerIds(state, origin, input.action.to);
    const movement = movePlayer(state, {
      playerId: input.action.playerId,
      to: input.action.to,
      movementKind: input.action.movementKind,
    });
    nextState = movement.nextState;
    copyLoopAuthorities(state,nextState);
    if (movement.moved && nextState.abilityRuntime) {
      if(jinakoCommittedWorkshopDepartureSource(nextState,movingPlayerId,origin,input.action.to)){
        const previous=nextState;
        nextState=cloneGameStateSharingPack(previous);
        copyLoopAuthorities(previous,nextState);
        settleCommittedLocationDeparture(nextState,movingPlayerId,origin,input.action.to);
      }
      if(movement.lastEntrySealSpent)processAbilitySystemEvent(nextState,'empty-seals-entry',{type:'after_controller_loses_all_command_seals',playerId:movingPlayerId});
      processAbilitySystemEvent(nextState, 'enter-location', {
        type: 'after_controller_enters_location',
        playerId: input.action.playerId,
        locationId: input.action.to,
        preEntryEngagedPlayerIds: preEntry,
        locationChanged: origin !== input.action.to,
      });
    }
    if(movement.moved&&hasPendingAbilityResolution(nextState)){
      nextState.abilityRuntime!.abilityUsage[coreMovePending]=roundNumber;
      return {nextState,transition:{from:'action',to:'action'},pauseReason:'ability_resolution'};
    }
    const previous=nextState;
    nextState = {
      ...previous,
      round: {
        ...nextState.round,
        ...(!nextState.abilityRuntime ? {roundNumber,activePhase:transition.to} : {}),
      },
      log: appendDoNativeLog(nextState.log, {
        type: "phase_transition",
        message: `${transition.from} -> ${transition.to}`,
      }),
    };
    copyLoopAuthorities(previous,nextState);
  }

  if (!resumeMove && state.round.activePhase === "action" && input?.action?.type === "play") {
    nextState = playServantCardPair(state, {
      playerId: input.action.playerId,
      cardInstanceIds: input.action.cardInstanceIds,
      revealedCardInstanceIds: input.action.revealedCardInstanceIds,
    }).nextState;
    carryLoopAuthorities(state,nextState);
    const previous=nextState;
    nextState = {
      ...previous,
      round: {
        ...nextState.round,
        ...(!nextState.abilityRuntime ? {roundNumber,activePhase:transition.to} : {}),
      },
      log: appendDoNativeLog(nextState.log, {
        type: "phase_transition",
        message: `${transition.from} -> ${transition.to}`,
      }),
    };
    copyLoopAuthorities(previous,nextState);
  }

  if (state.round.activePhase === "battle") {
    nextState = runBattlePhase(state);
    if (hasPendingAbilityResolution(nextState)||nextState.abilityRuntime?.pendingPostScoringCursor||nextState.abilityRuntime?.pendingPostBattleEvents?.length) {
      return { nextState, transition: { from: 'battle', to: 'battle' }, pauseReason:'ability_resolution' };
    }
    const previous=nextState;
    nextState = {
      ...previous,
      round: {
        ...nextState.round,
        ...(!nextState.abilityRuntime ? {roundNumber,activePhase:transition.to} : {}),
      },
      log: appendDoNativeLog(nextState.log, {
        type: "phase_transition",
        message: `${transition.from} -> ${transition.to}`,
      }),
    };
    copyLoopAuthorities(previous,nextState);
  }

  if (state.round.activePhase === "cleanup") {
    nextState = runCleanupPhase(state);
    const previous=nextState;
    nextState = {
      ...previous,
      round: {
        ...nextState.round,
        ...(!nextState.abilityRuntime ? {roundNumber,activePhase:transition.to} : {}),
      },
      log: appendDoNativeLog(nextState.log, {
        type: "phase_transition",
        message: `${transition.from} -> ${transition.to}`,
      }),
    };
    copyLoopAuthorities(previous,nextState);
  }

  if (nextState.abilityRuntime) {
    if (state.round.activePhase==='preparation'&&transition.to==='advance')
      advanceAbilityPhase(nextState,'advance',roundNumber,undefined,'advance_entry');
    else advanceAbilityPhase(nextState,transition.to,roundNumber);

  }
  return {
    nextState,
    transition,
    ...(hasPendingAbilityResolution(nextState)?{pauseReason:'ability_resolution' as const}:{}),
  };
}
