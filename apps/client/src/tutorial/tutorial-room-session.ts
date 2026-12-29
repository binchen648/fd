import type { MatchRoomProjection } from '@fd/rules/match-room';
import type { ClientRoomMessage } from '@fd/rules/match-room-protocol';
import type { MatchSession } from '@fd/rules/match-session';
import type {
  RoomConnectionState,
  RoomSession,
  RoomSessionEvent,
  RoomSessionListener,
} from '../session/room-session';
import {
  createTutorialScene1Session,
  createTutorialScene2ClimaxSession,
  dispatchTutorialHumanCommand,
  isTutorialMatchEnded,
  runTutorialAiUntilHumanTurn,
  TUTORIAL_HUMAN_PLAYER_ID,
  TUTORIAL_SCENE1_SEED,
} from './tutorial-scenarios';
import {
  evaluateTutorialCommandGuard,
  type TutorialStepId,
} from './tutorial-steps';

export interface TutorialSessionCallbacks {
  readonly getStepId: () => TutorialStepId;
  readonly onGuardrailBlocked: (reasonZh: string) => void;
  readonly onScene1BattleSettled: () => void;
  readonly onScene2Victory: () => void;
  readonly onStateSync: (projection: MatchRoomProjection) => void;
}

const AI_SEAT_NAMES = [
  '新手御主（你）',
  '肯尼斯 · AI',
  '间桐慎二 · AI',
  '久宇舞弥 · AI',
  '卧藤门司 · AI',
  '爱丽丝菲尔 · AI',
  '考列斯 · AI',
];

function buildTutorialProjection(
  roomId: string,
  clientId: string,
  session: MatchSession,
  scene: 'scene1' | 'scene2',
): MatchRoomProjection {
  const rawMatchClient = session.projectToClientState(TUTORIAL_HUMAN_PLAYER_ID);
  const humanLoc = rawMatchClient.view.players.find(
    (p) => p.id === TUTORIAL_HUMAN_PLAYER_ID,
  )?.locationId;
  // Settle non-player-battlefield AI actions directly to final board state without queueing
  // step-by-step animations for unrelated AI seats/battlefields.
  const filteredVisualEvents = rawMatchClient.recentVisualEvents?.filter((ev) => {
    if (ev.actorPlayerId === TUTORIAL_HUMAN_PLAYER_ID) return true;
    if (!ev.locationId) return ev.actorPlayerId === undefined;
    return Boolean(humanLoc && ev.locationId === humanLoc);
  });
  const matchClient = filteredVisualEvents
    ? { ...rawMatchClient, recentVisualEvents: filteredVisualEvents }
    : rawMatchClient;
  const seats: MatchRoomProjection['seats'] = session.state.players.map((p, idx) => ({
    seat: p.seat,
    playerId: p.id,
    controller: p.id === TUTORIAL_HUMAN_PLAYER_ID ? 'human' : 'ai',
    displayName: AI_SEAT_NAMES[idx] ?? `AI 席位 ${p.seat}`,
    clientId: p.id === TUTORIAL_HUMAN_PLAYER_ID ? clientId : undefined,
    connected: true,
    ready: true,
  }));

  return {
    roomId,
    roomName: scene === 'scene1' ? '新手教学 · 第 1 天' : '新手教学 · 第 11 天（天之杯）',
    status: 'running',
    hostClientId: clientId,
    seats,
    clients: [
      {
        id: clientId,
        displayName: AI_SEAT_NAMES[0]!,
        role: 'player',
        connected: true,
      },
    ],
    viewer: {
      clientId,
      role: 'player',
      playerId: TUTORIAL_HUMAN_PLAYER_ID,
      isHost: true,
    },
    match: matchClient,
  };
}

/**
 * Isolated local-only RoomSession driving the real MatchSession for the 2-act tutorial.
 * - Zero remote/DO network traffic, zero mutation of MatchRoom or packages/rules.
 * - Keeps the live MatchSession + custom gentle tutorial AI policy intact (never drops aiPolicy
 *   via cross-thread restoreMatchSession, and avoids duplicating a 4.8MB worker in PWA precache).
 * - Enforces tutorial guardrails cleanly before dispatch without polluting V3's commandRejectionNotice.
 */
export class TutorialRoomSession implements RoomSession {
  readonly mode = 'local' as const;
  readonly roomId = 'FD-TUTORIAL';
  readonly clientId = 'tutorial-human';
  connectionState: RoomConnectionState = 'connected';
  connectionGeneration = 1;
  projection: MatchRoomProjection | null = null;

  private session: MatchSession;
  private scene: 'scene1' | 'scene2' = 'scene1';
  private version = 1;
  private listeners = new Set<RoomSessionListener>();
  private callbacks: TutorialSessionCallbacks;
  private destroyed = false;
  private scene1SettledNotified = false;
  private scene2VictoryNotified = false;

  constructor(callbacks: TutorialSessionCallbacks) {
    this.callbacks = callbacks;
    this.session = createTutorialScene1Session(TUTORIAL_SCENE1_SEED);
    this.projection = buildTutorialProjection(
      this.roomId,
      this.clientId,
      this.session,
      'scene1',
    );
  }

  async connect(): Promise<void> {
    this.emit({ type: 'connection', state: 'connected', generation: this.connectionGeneration });
    if (this.projection) {
      this.emit({
        type: 'projection',
        roomId: this.roomId,
        version: this.version,
        projection: this.projection,
      });
    }
  }

  subscribe(listener: RoomSessionListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Advance from Preparation -> Advance when player clicks the Scene 1.2 / Scene 2.1 CTA. */
  advancePreparationIfNeeded(): void {
    if (this.destroyed) return;
    if (this.session.state.round.activePhase === 'preparation') {
      dispatchTutorialHumanCommand(this.session, { type: 'pass_turn' });
      runTutorialAiUntilHumanTurn(this.session, 120, false);
      this.broadcastCurrentProjection();
    }
  }

  /** Smoothly transition to Scene 2 (Round 11 Heavens Cup), keeping live scene2 gentle AI policy intact. */
  async enterScene2Climax(): Promise<void> {
    if (this.destroyed) return;
    // Yield a macrotask so the intermission button's loading label paints cleanly before building R11
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    if (this.destroyed) return;
    const nextSession = createTutorialScene2ClimaxSession(TUTORIAL_SCENE1_SEED);
    if (this.destroyed) return;
    this.scene = 'scene2';
    this.session = nextSession;
    this.scene2VictoryNotified = false;
    this.broadcastCurrentProjection();
  }

  dispatch(message: ClientRoomMessage): void {
    if (this.destroyed) return;

    if (message.type === 'client:request_projection') {
      this.broadcastCurrentProjection(message.requestId);
      return;
    }

    if (message.type === 'client:consume_directive') {
      this.session.consumeDirective(message.directiveId);
      runTutorialAiUntilHumanTurn(this.session, 120, this.scene === 'scene2');
      this.broadcastCurrentProjection(message.requestId);
      return;
    }

    if (message.type !== 'client:dispatch_command' && message.type !== 'client:end_turn') {
      return;
    }

    // 1. Apply tutorial guardrail before touching MatchSession (never overwrites commandRejectionNotice)
    const guard = evaluateTutorialCommandGuard(
      this.callbacks.getStepId(),
      message,
      this.projection,
    );
    if (!guard.allowed) {
      this.callbacks.onGuardrailBlocked(guard.reasonZh ?? '请按照当前教学提示完成本步操作。');
      // Re-broadcast current projection with matching requestId so V3's submitting state unlocks cleanly
      this.broadcastCurrentProjection(message.requestId);
      return;
    }

    // 2. Dispatch real command to MatchSession
    const res =
      message.type === 'client:end_turn'
        ? this.session.passPriority(TUTORIAL_HUMAN_PLAYER_ID)
        : this.session.dispatchPlayerCommand(TUTORIAL_HUMAN_PLAYER_ID, message.command);

    if (!res.ok) {
      if (res.rejection?.code === 'battle_settling') {
        this.session.stepAiOnce(this.scene === 'scene2');
      } else {
        this.emit({
          type: 'error',
          requestId: message.requestId,
          roomId: this.roomId,
          code: res.rejection?.code ?? 'ILLEGAL_ACTION',
          message: res.rejection?.message ?? '当前无法执行该操作',
        });
        return;
      }
    }

    // 3. Advance gentle AI turns. In Scene 1, stop before Round 2 so battle settlement stays on screen for Step 1.6!
    const continuePastRoundEnd = this.scene === 'scene2';
    runTutorialAiUntilHumanTurn(this.session, 120, continuePastRoundEnd);

    // If battle settlement is pending in Scene 1 or Scene 2, finish settling the battle cleanly
    for (let i = 0; i < 12; i++) {
      if (isTutorialMatchEnded(this.session)) break;
      if (this.scene === 'scene1' && this.session.battleHistory.length > 0) break;
      const view = this.session.getPlayerView(TUTORIAL_HUMAN_PLAYER_ID);
      if (view.legalActions.length > 0) break;
      const step = this.session.stepAiOnce(continuePastRoundEnd);
      if (!step.acted) break;
    }

    this.broadcastCurrentProjection(message.requestId);

    // 4. Notify Scene 1 battle settled (hold for Step 1.6!) or Scene 2 Victory
    if (
      this.scene === 'scene1' &&
      !this.scene1SettledNotified &&
      this.session.battleHistory.some((b) => b.battlefieldId === 'miyama_town')
    ) {
      this.scene1SettledNotified = true;
      this.callbacks.onScene1BattleSettled();
    }
    if (this.scene === 'scene2' && !this.scene2VictoryNotified && isTutorialMatchEnded(this.session)) {
      this.scene2VictoryNotified = true;
      this.callbacks.onScene2Victory();
    }
  }

  private broadcastCurrentProjection(requestId?: string): void {
    this.version += 1;
    this.projection = buildTutorialProjection(
      this.roomId,
      this.clientId,
      this.session,
      this.scene,
    );
    this.callbacks.onStateSync(this.projection);
    this.emit({
      type: 'projection',
      ...(requestId ? { requestId } : {}),
      roomId: this.roomId,
      version: this.version,
      projection: this.projection,
    });
  }

  private emit(event: RoomSessionEvent): void {
    for (const listener of this.listeners) {
      listener(event);
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.listeners.clear();
  }
}
