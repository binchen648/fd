import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MobileLandscapeShell } from '../components/MobileLandscapeShell';
import { TutorialSpotlightOverlay } from './TutorialSpotlightOverlay';
import { TutorialRoomSession } from './tutorial-room-session';
import {
  evaluateTutorialCommandGuard,
  getTutorialStepBody,
  getTutorialStepDef,
  TUTORIAL_STORAGE_BANNER_DISMISSED_KEY,
  type TutorialStepId,
} from './tutorial-steps';

function setViewport(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  window.dispatchEvent(new Event('resize'));
}

describe('Tutorial Step 2 — Guardrails, Dual-Platform Copy, Inspector Yield & RoomSession', () => {
  afterEach(() => {
    cleanup();
    setViewport(1280, 720);
    localStorage.removeItem(TUTORIAL_STORAGE_BANNER_DISMISSED_KEY);
    vi.restoreAllMocks();
  });

  it('enforces key-action guardrails in TutorialRoomSession without emitting room error events (preserves commandRejectionNotice)', () => {
    let currentStep: TutorialStepId = '1.3_outpost_deploy';
    const guardrailHints: string[] = [];
    const session = new TutorialRoomSession({
      getStepId: () => currentStep,
      onGuardrailBlocked: (reason) => guardrailHints.push(reason),
      onScene1BattleSettled: vi.fn(),
      onScene2Victory: vi.fn(),
      onStateSync: vi.fn(),
    });

    const receivedErrors: string[] = [];
    session.subscribe((ev) => {
      if (ev.type === 'error') receivedErrors.push(ev.message);
    });

    // Advance from preparation -> advance
    session.advancePreparationIfNeeded();

    // Off-script deploy to shinto during Step 1.3 must be intercepted by tutorial guardrail, NOT emitted as server error
    session.dispatch({
      type: 'client:dispatch_command',
      requestId: 'req-offscript-1',
      expectedRevision: session.projection!.match!.view.revision,
      command: { type: 'deploy_player', locationId: 'shinto' },
    });
    expect(guardrailHints).toHaveLength(1);
    expect(guardrailHints[0]).toContain('深山町');
    expect(receivedErrors).toHaveLength(0);

    // On-script deploy to miyama_town succeeds cleanly
    session.dispatch({
      type: 'client:dispatch_command',
      requestId: 'req-miyama-1',
      expectedRevision: session.projection!.match!.view.revision,
      command: { type: 'deploy_player', locationId: 'miyama_town' },
    });
    expect(
      session.projection?.match?.view.players.find((p) => p.id === 'p1')?.locationId,
    ).toBe('miyama_town');

    // Step 1.4 blocks premature client:end_turn before playing Strength attack
    currentStep = '1.4_action_play_strength';
    const earlyEndGuard = evaluateTutorialCommandGuard(
      currentStep,
      {
        type: 'client:end_turn',
        requestId: 'req-early-end',
        expectedRevision: 1,
      },
      session.projection,
    );
    expect(earlyEndGuard.allowed).toBe(false);
    expect(earlyEndGuard.reasonZh).toContain('力量攻击');

    // Step 1.4 also blocks confirm_staged_attack when no face-up Strength card is staged (prevents soft-lock)
    const nonStrengthCommitGuard = evaluateTutorialCommandGuard(
      currentStep,
      {
        type: 'client:dispatch_command',
        requestId: 'req-non-str-commit',
        expectedRevision: 1,
        command: { type: 'confirm_staged_attack' },
      },
      session.projection,
    );
    expect(nonStrengthCommitGuard.allowed).toBe(false);
    expect(nonStrengthCommitGuard.reasonZh).toContain('力量攻击');

    // Once a face-up Strength card IS staged in match.view.stagedAttacks, confirm_staged_attack MUST be allowed!
    session.dispatch({
      type: 'client:dispatch_command',
      requestId: 'req-skip-move',
      expectedRevision: session.projection!.match!.view.revision,
      command: { type: 'skip_normal_move' },
    });
    const strCard = session.projection!.match!.view.cards.find(
      (c) => c.ownerPlayerId === 'p1' && c.zone === 'hand' && c.definitionId === 'card.cardb1',
    );
    expect(strCard).toBeDefined();
    session.dispatch({
      type: 'client:dispatch_command',
      requestId: 'req-stage-str',
      expectedRevision: session.projection!.match!.view.revision,
      command: { type: 'stage_attack_card', cardInstanceId: strCard!.instanceId, faceDown: false },
    });
    const allowedCommitGuard = evaluateTutorialCommandGuard(
      currentStep,
      {
        type: 'client:dispatch_command',
        requestId: 'req-commit-ok',
        expectedRevision: session.projection!.match!.view.revision,
        command: { type: 'confirm_staged_attack' },
      },
      session.projection,
    );
    expect(allowedCommitGuard.allowed).toBe(true);

    session.destroy();
  });

  it('splits desktop vs mobile Tap-to-Focus copy, yields automatically when V3CardInspector dialog opens, and renders compact victory dock on Step 2.6', async () => {
    const step14 = getTutorialStepDef('1.4_action_play_strength');
    expect(getTutorialStepBody(step14, false)).toContain('暂存槽');
    expect(getTutorialStepBody(step14, true)).toContain('450ms');
    expect(getTutorialStepBody(step14, true)).not.toContain('拖进');

    setViewport(852, 393);
    const step12 = getTutorialStepDef('1.2_non_climax_situation');
    const onNext = vi.fn();
    const onSkip = vi.fn();

    const { rerender } = render(
      <MobileLandscapeShell>
        <div className="v3-situation-card-btn" style={{ width: 120, height: 48 }}>
          怒不可遏
        </div>
        <TutorialSpotlightOverlay
          step={step12}
          guardrailHint="示例护栏提示"
          scene2Loading={false}
          onManualNext={onNext}
          onResetStepView={vi.fn()}
          onSkipTutorial={onSkip}
          onReplayTutorial={vi.fn()}
        />
      </MobileLandscapeShell>,
    );

    expect(screen.getByTestId('tutorial-overlay')).toBeTruthy();
    expect(screen.getByTestId('tutorial-guardrail-hint').textContent).toContain('示例护栏提示');

    // Mount a non-tutorial dialog (simulating V3CardInspector opening) -> tutorial overlay MUST yield
    const fakeInspector = document.createElement('div');
    fakeInspector.setAttribute('role', 'dialog');
    fakeInspector.setAttribute('aria-label', '检视卡牌');
    await act(async () => {
      document.body.appendChild(fakeInspector);
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.queryByTestId('tutorial-overlay')).toBeNull();

    // Remove dialog -> tutorial overlay resumes cleanly
    await act(async () => {
      fakeInspector.remove();
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.getByTestId('tutorial-overlay')).toBeTruthy();

    // Step 2.6 renders compact bottom victory dock (never covers official match_end banner)
    const step26 = getTutorialStepDef('2.6_victory_celebration');
    rerender(
      <MobileLandscapeShell>
        <TutorialSpotlightOverlay
          step={step26}
          guardrailHint={null}
          scene2Loading={false}
          onManualNext={onNext}
          onResetStepView={vi.fn()}
          onSkipTutorial={onSkip}
          onReplayTutorial={vi.fn()}
        />
      </MobileLandscapeShell>,
    );
    const victoryDock = screen.getByTestId('tutorial-victory-dock');
    expect(victoryDock.className).toContain('is-compact-dock');
    fireEvent.click(screen.getByTestId('tutorial-finish-lobby-btn'));
    expect(onSkip).toHaveBeenCalledTimes(1);
  });
});
