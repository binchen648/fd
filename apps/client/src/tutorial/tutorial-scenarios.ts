import {
  createMatchSession,
  restoreMatchSession,
  type MatchSession,
  type MatchSessionSnapshot,
} from '@fd/rules/match-session';
import type { AbilityCommand } from '@fd/rules/ability-client';
import { createTutorialAiPolicy } from './tutorial-ai';

export type TutorialDispatchResult = ReturnType<MatchSession['dispatchPlayerCommand']>;

export const TUTORIAL_HUMAN_PLAYER_ID = 'p1';

/**
 * Fixed 7-seat tutorial roster:
 * - Seat 1 (human): Shirou Emiya + Artoria Pendragon (Saber)
 * - Seats 2–7 (gentle AI): 6 straightforward masters/servants without complex opening popups.
 */
export const TUTORIAL_MASTER_IDS = [
  'master.shirou-emiya',
  'master.kayneth',
  'master.shinji',
  'master.maiya',
  'master.gatou',
  'master.irisviel',
  'master.caules',
] as const;

export const TUTORIAL_SERVANT_IDS = [
  'servant.saber',
  'servant.drake',
  'servant.achilles',
  'servant.tomoe',
  'servant.kintoki',
  'servant.euryale',
  'servant.artoria-alt',
] as const;

export const TUTORIAL_SCENE1_SITUATION_ID = 'situation.furious';
export const TUTORIAL_SCENE2_SITUATION_ID = 'situation.heavens_cup';
export const TUTORIAL_EXCALIBUR_DEF_ID = 'servant.saber.skill.sc-saber-np';
/** Use one of the 3 formally integrated event pools (Midsummer) instead of the legacy default pool. */
export const TUTORIAL_EVENT_POOL_ID = 'event-set.midsummer';
/** Red-buff (Strength +3 power) formal Midsummer event placed face-up on Miyama Town in R1. */
export const TUTORIAL_SCENE1_RED_EVENT_ID = 'event.midsummer.like_a_bird';

/** Verified deterministic seed: R1 draws `situation.furious`, Miyama Town flips `event.midsummer.like_a_bird` (《好似飞鸟》红放+3), and p1 starts with `card.cardb1` (力量攻击2) in hand. */
export const TUTORIAL_SCENE1_SEED = 45;

export const TUTORIAL_STRENGTH_DEF_IDS = new Set([
  'basic.strength.2',
  'basic.strength.3',
  'basic.strength.4',
  'basic.strength.5',
  'card.cardb1',
  'card.cardb2',
  'card.cardb3',
  'card.cardb4',
]);

export function dispatchTutorialHumanCommand(
  session: MatchSession,
  command: AbilityCommand | { type: 'pass_turn' },
): TutorialDispatchResult {
  if (command.type === 'pass_turn') {
    return session.passPriority(TUTORIAL_HUMAN_PLAYER_ID);
  }
  return session.dispatchPlayerCommand(TUTORIAL_HUMAN_PLAYER_ID, command);
}

function hasAiOwnedPendingWindow(session: MatchSession): boolean {
  const runtime = session.state.abilityRuntime;
  if (!runtime) return false;
  if (
    runtime.pendingDecision &&
    runtime.pendingDecision.controllerId !== TUTORIAL_HUMAN_PLAYER_ID
  ) {
    return true;
  }
  const topResp = runtime.responseWindows?.[0];
  if (topResp && topResp.controllerId && topResp.controllerId !== TUTORIAL_HUMAN_PLAYER_ID) {
    return true;
  }
  return false;
}

function isHumanInteractiveTurn(session: MatchSession): boolean {
  if (hasAiOwnedPendingWindow(session)) return false;
  const humanView = session.getPlayerView(TUTORIAL_HUMAN_PLAYER_ID);
  if (humanView.legalActions.length > 0) return true;
  const priority = session.state.players.find(
    (p) => p.seat === session.state.round.prioritySeat,
  );
  return (
    priority?.id === TUTORIAL_HUMAN_PLAYER_ID &&
    (session.state.round.activePhase === 'preparation' ||
      session.state.round.activePhase === 'advance' ||
      session.state.round.activePhase === 'action' ||
      session.state.round.activePhase === 'battle')
  );
}

export function isTutorialMatchEnded(session: MatchSession): boolean {
  // O(1) at end of match: ensureFinalScoring() appends 'final_scoring' as soon as match outcome is decided.
  const logs = session.logs;
  for (let i = logs.length - 1; i >= 0; i--) {
    if (logs[i]?.type === 'final_scoring') return true;
  }
  return false;
}

/**
 * Advances gentle AI actors until either the human player has a legal action (or priority to pass),
 * the match ends (authoritative `outcome` is set), or maxSteps is reached.
 */
export function runTutorialAiUntilHumanTurn(
  session: MatchSession,
  maxSteps = 120,
  continuePastRoundEnd = true,
): { steps: number; pausedForHuman: boolean; matchEnded: boolean } {
  let steps = 0;
  while (steps < maxSteps) {
    if (isTutorialMatchEnded(session)) {
      return { steps, pausedForHuman: false, matchEnded: true };
    }
    if (isHumanInteractiveTurn(session)) {
      return { steps, pausedForHuman: true, matchEnded: false };
    }
    const result = session.stepAiOnce(continuePastRoundEnd);
    if (!result.acted) {
      break;
    }
    steps++;
  }
  const matchEnded = isTutorialMatchEnded(session);
  return {
    steps,
    pausedForHuman: !matchEnded && isHumanInteractiveTurn(session),
    matchEnded,
  };
}

/**
 * Scene 1: Round 1 under non-climax situation `situation.furious` (《怒不可遏》).
 * - Shirou Emiya + Saber (p1, Seat 1, 4 mana: 2 starting + 2 from Furious)
 * - Opening hand guaranteed to contain `card.cardb3` (力量攻击4)
 * - Gentle AI leaves Miyama Town's +3 terrain seat for p1 and provides 1 sparring opponent
 */
export function createTutorialScene1Session(seedOverride = TUTORIAL_SCENE1_SEED): MatchSession {
  const session = createMatchSession({
    seed: seedOverride,
    eventPoolId: TUTORIAL_EVENT_POOL_ID,
    startingMasterIds: TUTORIAL_MASTER_IDS,
    startingServantIds: TUTORIAL_SERVANT_IDS,
    preserveRosterOrder: true,
    randomizeInitialSeats: false,
    humanPlayerId: TUTORIAL_HUMAN_PLAYER_ID,
    humanPlayerIds: [TUTORIAL_HUMAN_PLAYER_ID],
    aiPolicy: createTutorialAiPolicy({ mode: 'scene1', humanPlayerId: TUTORIAL_HUMAN_PLAYER_ID }),
    autoSkipAiHostDirectives: true,
    manualAiSteps: true,
    offlineReplaySnapshots: 'none',
  });
  runTutorialAiUntilHumanTurn(session);
  return session;
}

function chooseFastForwardHumanAction(
  session: MatchSession,
): AbilityCommand | { type: 'pass_turn' } | { type: 'consume_directive'; directiveId: string } | null {
  if (hasAiOwnedPendingWindow(session)) return null;

  // Only inspect host directives via full projection when hostRequests exist (avoids per-tick full projection cost)
  if ((session.state.abilityRuntime?.hostRequests?.length ?? 0) > 0) {
    const clientState = session.projectToClientState(TUTORIAL_HUMAN_PLAYER_ID);
    const pendingDirective = clientState.directives.find((d) => d.status === 'pending');
    if (pendingDirective) {
      if (!pendingDirective.controllerId || pendingDirective.controllerId === TUTORIAL_HUMAN_PLAYER_ID) {
        return { type: 'consume_directive', directiveId: pendingDirective.id };
      }
      return null;
    }
  }

  const view = session.getPlayerView(TUTORIAL_HUMAN_PLAYER_ID);
  const actions = view.legalActions;
  if (!actions.length) {
    const priority = session.state.players.find(
      (p) => p.seat === session.state.round.prioritySeat,
    );
    if (
      priority?.id === TUTORIAL_HUMAN_PLAYER_ID &&
      (session.state.round.activePhase === 'preparation' ||
        session.state.round.activePhase === 'action' ||
        session.state.round.activePhase === 'battle')
    ) {
      return { type: 'pass_turn' };
    }
    return null;
  }

  const decline = actions.find((a) => a.type === 'decline_this_window');
  if (decline) return decline;

  const mandatoryResp = actions.find((a) => a.type === 'resolve_response');
  if (mandatoryResp) return mandatoryResp;

  const choose = actions.find((a) => a.type === 'choose_target');
  if (choose && view.pendingDecision) {
    const selectedIds =
      view.pendingDecision.min === 0
        ? []
        : view.pendingDecision.candidates.slice(0, view.pendingDecision.min);
    return {
      type: 'choose_target',
      decisionId: view.pendingDecision.id,
      selectedIds,
    };
  }

  // Deploy to Miyama Town during R1–R10 fast-forward so p1 scores VP and survives rounds 7–10 eliminations
  // while accumulating full mana from round situation recoveries (+2/+4/+6).
  const deployActions = actions.filter(
    (a): a is Extract<AbilityCommand, { type: 'deploy_player' }> => a.type === 'deploy_player',
  );
  const miyama = deployActions.find((a) => a.locationId === 'miyama_town');
  if (miyama) return miyama;
  if (deployActions[0]) return deployActions[0];

  const skipMove = actions.find(
    (a): a is Extract<AbilityCommand, { type: 'skip_normal_move' }> => a.type === 'skip_normal_move',
  );
  if (skipMove) return skipMove;

  const confirmStaged = actions.find(
    (a): a is Extract<AbilityCommand, { type: 'confirm_staged_attack' }> =>
      a.type === 'confirm_staged_attack',
  );
  if (confirmStaged) return confirmStaged;

  // In FD action phase, a player must stage regular attacks (prefer 0-mana face-down) before ending turn
  const stageActions = actions.filter(
    (a): a is Extract<AbilityCommand, { type: 'stage_attack_card' }> =>
      a.type === 'stage_attack_card',
  );
  const regularStage = stageActions.find((a) => a.faceDown === true) ?? stageActions[0];
  if (regularStage && session.state.round.activePhase === 'action') return regularStage;

  return { type: 'pass_turn' };
}

/**
 * Scene 2: Deterministic Round 11 under climax situation `situation.heavens_cup` (《天之杯》).
 * Constructed strictly by driving a real `MatchSession` through rounds 1..10 (zero hand-written state JSON),
 * using `createTutorialAiPolicy({ mode: 'scene2' })` which automatically switches from fast-forward (R1..R10)
 * to climax sparring behavior on R11.
 */
export function createTutorialScene2ClimaxSession(
  seedOverride = TUTORIAL_SCENE1_SEED,
): MatchSession {
  const session = createMatchSession({
    seed: seedOverride,
    eventPoolId: TUTORIAL_EVENT_POOL_ID,
    startingMasterIds: TUTORIAL_MASTER_IDS,
    startingServantIds: TUTORIAL_SERVANT_IDS,
    preserveRosterOrder: true,
    randomizeInitialSeats: false,
    humanPlayerId: TUTORIAL_HUMAN_PLAYER_ID,
    humanPlayerIds: [TUTORIAL_HUMAN_PLAYER_ID],
    aiPolicy: createTutorialAiPolicy({
      mode: 'scene2',
      humanPlayerId: TUTORIAL_HUMAN_PLAYER_ID,
    }),
    autoSkipAiHostDirectives: true,
    manualAiSteps: true,
    offlineReplaySnapshots: 'none',
  });

  // Drive real MatchSession cleanly through R1..R10 until Round 11 Preparation/Advance opens
  let lastProgressKey = '';
  let stallCount = 0;
  for (let guard = 0; guard < 1500; guard++) {
    if (
      session.state.round.roundNumber >= 11 &&
      (session.state.round.activePhase === 'preparation' ||
        session.state.round.activePhase === 'advance')
    ) {
      break;
    }
    if (isTutorialMatchEnded(session)) {
      throw new Error('Tutorial Scene 2 builder ended unexpectedly before Round 11');
    }
    const progressKey = `${session.state.round.roundNumber}:${session.state.round.activePhase}:${session.state.abilityRuntime?.revision ?? 0}:${session.state.round.prioritySeat}`;
    if (progressKey === lastProgressKey) {
      stallCount++;
      if (stallCount > 20) {
        throw new Error(
          `Tutorial Scene 2 builder stalled at ${progressKey} (pending=${session.state.abilityRuntime?.pendingDecision?.id ?? 'none'}, resp=${session.state.abilityRuntime?.responseWindows?.[0]?.id ?? 'none'})`,
        );
      }
    } else {
      lastProgressKey = progressKey;
      stallCount = 0;
    }
    const humanAction = chooseFastForwardHumanAction(session);
    if (humanAction) {
      if (humanAction.type === 'consume_directive') {
        session.consumeDirective(humanAction.directiveId);
        continue;
      }
      const res = dispatchTutorialHumanCommand(session, humanAction);
      if (!res.ok) {
        const legalTypes = session.getPlayerView(TUTORIAL_HUMAN_PLAYER_ID).legalActions.map((a) => a.type);
        throw new Error(
          `Tutorial Scene 2 builder human dispatch failed at R${session.state.round.roundNumber} ${session.state.round.activePhase} (${humanAction.type}, legal=[${legalTypes.join(',')}]): ${res.rejection?.message ?? 'unknown'}`,
        );
      }
      continue;
    }
    const aiRes = session.stepAiOnce(true);
    if (!aiRes.acted) {
      throw new Error(
        `Tutorial Scene 2 builder stalled at R${session.state.round.roundNumber} ${session.state.round.activePhase}`,
      );
    }
  }

  if (
    session.state.round.roundNumber !== 11 ||
    session.state.currentSituationCardId !== TUTORIAL_SCENE2_SITUATION_ID
  ) {
    throw new Error(
      `Expected R11 ${TUTORIAL_SCENE2_SITUATION_ID}, got R${session.state.round.roundNumber} ${session.state.currentSituationCardId}`,
    );
  }

  runTutorialAiUntilHumanTurn(session);
  return session;
}

/**
 * Verifies that a tutorial MatchSession snapshot round-trips cleanly through `restoreMatchSession`
 * in `local_offline` mode without schema/contract drift.
 */
export function verifyTutorialSnapshotRoundTrip(session: MatchSession): {
  snapshot: MatchSessionSnapshot;
  restored: MatchSession;
} {
  const snapshot = session.serializeSession(false);
  const restored = restoreMatchSession(snapshot, {}, true, 'in_process', 'local_offline');
  return { snapshot, restored };
}
