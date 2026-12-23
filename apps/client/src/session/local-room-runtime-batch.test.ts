import { describe, expect, it, vi } from 'vitest';
import { LocalRoomRuntime } from './local-room-runtime';

type MockStep = {
  acted?: boolean;
  pauseReason?: string;
  actionType?: string;
  playerId?: string;
  confirmed?: boolean;
  phase?: string;
  round?: number;
  ownerOnlySecret?: string;
  noMutation?: boolean;
};

function createRunningRuntime() {
  const runtime = LocalRoomRuntime.create({
    roomId: 'FD-BATCH-TEST',
    roomName: '批处理测试',
    seed: 20260904,
    hostClientId: 'host',
    hostName: '御主',
    soloAiDifficulty: 'standard',
  });
  runtime.dispatch({ type: 'client:start_draft', masterChoiceCount: 3, servantChoiceCount: 4, requestId: 'draft' });
  const first = runtime.getProjection().draft!.myDraft!;
  runtime.dispatch({ type: 'client:draft_pick_master', masterId: first.masterChoices[0]!, requestId: 'master' });
  const second = runtime.getProjection().draft!.myDraft!;
  runtime.dispatch({ type: 'client:draft_pick_servant', servantId: second.servantChoices[0]!, requestId: 'servant' });
  expect(runtime.getProjection().status).toBe('running');
  return runtime;
}

function installSteps(runtime: LocalRoomRuntime, steps: MockStep[]) {
  const room = (runtime as unknown as { room: Record<string, any> }).room;
  const session = room.session;
  const queue = [...steps];
  const fn = vi.fn((_clientId: string) => {
    const spec = queue.shift();
    if (!spec) throw new Error('Unexpected extra AI step');
    if (spec.acted !== false && !spec.noMutation) {
      session.state.abilityRuntime.revision += 1;
    }
    if (spec.phase) session.state.round.activePhase = spec.phase;
    if (spec.round) session.state.round.roundNumber = spec.round;
    if (spec.confirmed || spec.ownerOnlySecret) {
      session.visualEventSeq = (session.visualEventSeq ?? 0) + 1;
      session.visualEvents.push({
        kind: 'card_played',
        actorPlayerId: spec.playerId ?? 'p2',
        seq: session.visualEventSeq,
        eventId: `evt:batch:${session.visualEventSeq}`,
        ...(spec.ownerOnlySecret
          ? { visibility: 'owner_only', cardInstanceId: spec.ownerOnlySecret }
          : {}),
      });
    }
    return {
      acted: spec.acted ?? true,
      ...(spec.pauseReason ? { pauseReason: spec.pauseReason } : {}),
      ...(spec.actionType ? { actionType: spec.actionType } : {}),
      ...(spec.playerId ? { playerId: spec.playerId } : {}),
    };
  });
  room.stepSoloAi = fn;
  return { room, session, fn };
}

describe('LocalRoomRuntime stepAiBatch', () => {
  it('folds skip/stage/pass steps and stops on every confirmed play with cues and one projection per batch', () => {
    const runtime = createRunningRuntime();
    const { room, fn } = installSteps(runtime, [
      { actionType: 'skip_normal_move', playerId: 'p2' },
      { actionType: 'pass_turn', playerId: 'p2' },
      { actionType: 'stage_attack_card', playerId: 'p3' },
      { actionType: 'confirm_staged_attack', playerId: 'p3', confirmed: true },
      { actionType: 'stage_attack_card', playerId: 'p4' },
      { actionType: 'confirm_staged_attack', playerId: 'p4', confirmed: true },
    ]);
    const projectionSpy = vi.spyOn(room, 'getProjection');
    const first = runtime.stepAiBatch();
    expect(first.boundary).toBe('confirmed');
    expect(first.steps).toBe(4);
    expect(first.acted).toBe(true);
    expect(first.stopped).toBe(false);
    expect(fn).toHaveBeenCalledTimes(4);
    expect(projectionSpy).toHaveBeenCalledTimes(1);
    expect(first.cues.map((cue) => cue.label)).toEqual([
      'AI P2 · 留在原地',
      'AI P2 · 结束行动',
      'AI P3 · 准备出牌',
      'AI P3 · 确认出牌',
    ]);
    expect(first.cue?.confirmed).toBe('p3');

    const second = runtime.stepAiBatch();
    expect(second.boundary).toBe('confirmed');
    expect(second.steps).toBe(2);
    expect(second.cues.map((cue) => cue.label)).toEqual([
      'AI P4 · 准备出牌',
      'AI P4 · 确认出牌',
    ]);
    expect(second.cue?.confirmed).toBe('p4');
    expect(fn).toHaveBeenCalledTimes(6);
    expect(projectionSpy).toHaveBeenCalledTimes(2);
  });

  it.each([
    ['phase', { phase: 'advance' }, (projection: any) => projection.match?.phase === 'advance'],
    ['round', { round: 2 }, (projection: any) => projection.match?.round === 2],
  ] as const)('stops at an AI %s boundary before the next microstep', (_kind, change, projectionCheck) => {
    const runtime = createRunningRuntime();
    const { fn } = installSteps(runtime, [
      { actionType: 'pass_turn', playerId: 'p2', ...change },
      { actionType: 'pass_turn', playerId: 'p3' },
    ]);
    const outcome = runtime.stepAiBatch();
    expect(outcome.steps).toBe(1);
    expect(outcome.boundary).toBe('phase_or_round');
    expect(outcome.stopped).toBe(false);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(projectionCheck(outcome.projection)).toBe(true);
  });

  it('never crosses a human_input stop and does not expose an owner-only AI target choice', () => {
    const runtime = createRunningRuntime();
    const { fn } = installSteps(runtime, [
      { actionType: 'choose_target', playerId: 'p2', ownerOnlySecret: 'secret-card-instance' },
      { acted: false, pauseReason: 'human_input' },
      { actionType: 'pass_turn', playerId: 'p2' },
    ]);
    const outcome = runtime.stepAiBatch();
    expect(outcome.steps).toBe(2);
    expect(outcome.acted).toBe(true);
    expect(outcome.stopped).toBe(true);
    expect(outcome.error).toBe(false);
    expect(outcome.boundary).toBe('paused');
    expect(fn).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(outcome.cues)).not.toContain('secret-card-instance');
    expect(outcome.projection.match?.recentVisualEvents?.some((event: any) =>
      JSON.stringify(event).includes('secret-card-instance'))).toBe(false);
  });

  it('stops on terminal AI errors and marks the batch as failed', () => {
    const runtime = createRunningRuntime();
    const { fn } = installSteps(runtime, [
      { acted: false, pauseReason: 'state_loop', playerId: 'p2' },
      { actionType: 'pass_turn', playerId: 'p3' },
    ]);
    const outcome = runtime.stepAiBatch();
    expect(outcome.steps).toBe(1);
    expect(outcome.stopped).toBe(true);
    expect(outcome.error).toBe(true);
    expect(outcome.circuitBroken).toBe(true);
    expect(outcome.boundary).toBe('error');
    expect(outcome.cues.some((cue) => cue.error)).toBe(true);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('enforces the max-steps limit within one batch', () => {
    const runtime = createRunningRuntime();
    const { fn } = installSteps(runtime, [
      { actionType: 'skip_normal_move', playerId: 'p2' },
      { actionType: 'skip_normal_move', playerId: 'p2' },
      { actionType: 'skip_normal_move', playerId: 'p2' },
    ]);
    const outcome = runtime.stepAiBatch({ maxSteps: 2 });
    expect(outcome.steps).toBe(2);
    expect(outcome.boundary).toBe('max_steps');
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('enforces the time budget before starting an extra microstep', () => {
    const runtime = createRunningRuntime();
    const { fn } = installSteps(runtime, [
      { actionType: 'skip_normal_move', playerId: 'p2' },
      { actionType: 'skip_normal_move', playerId: 'p2' },
    ]);
    const outcome = runtime.stepAiBatch({ budgetMs: 0 });
    expect(outcome.steps).toBe(1);
    expect(outcome.boundary).toBe('time_budget');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('preserves consecutive no-op circuit breaking across batches', () => {
    const runtime = createRunningRuntime();
    const { fn } = installSteps(runtime, [
      { actionType: 'pass_turn', playerId: 'p2', noMutation: true },
      { actionType: 'pass_turn', playerId: 'p2', noMutation: true },
      { actionType: 'pass_turn', playerId: 'p2', noMutation: true },
    ]);
    const first = runtime.stepAiBatch();
    const second = runtime.stepAiBatch();
    const third = runtime.stepAiBatch();
    expect(first.boundary).toBe('paused');
    expect(first.circuitBroken).toBe(false);
    expect(second.circuitBroken).toBe(false);
    expect(third.boundary).toBe('error');
    expect(third.error).toBe(true);
    expect(third.circuitBroken).toBe(true);
    expect(third.cue?.label).toContain('熔断');
    expect(fn).toHaveBeenCalledTimes(3);
    const stopped = runtime.stepAiBatch();
    expect(stopped.steps).toBe(0);
    expect(stopped.boundary).toBe('error');
    expect(fn).toHaveBeenCalledTimes(3);
  });
});
