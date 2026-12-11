import { describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import type { ProjectedVisualEvent } from '@fd/rules/match-session';
import { F06CRuleVfxTracker, type F06CRuleVfxPulse } from './f06c-rule-vfx';
import { V3RuleVfxOverlay } from './V3RuleVfxOverlay';

describe('FD F06-C Authoritative Rule-Event Micro-VFX', () => {
  it('silently baselines on initial mount & reset, then emits VFX-16 phase banner, VFX-07 first permanent exhaustion, VFX-15 defeat, VFX-11 shield, and VFX-05 temp remove', () => {
    const tracker = new F06CRuleVfxTracker();

    // 1. Initial mount: silent baseline (NEVER replays existing exhausted skills or historical visual events)
    const initial = tracker.ingest({
      matchScope: 'match-1',
      round: 1,
      phaseLabel: '准备阶段',
      recentVisualEvents: [
        { eventId: 'old-1', seq: 3, kind: 'effect_defeat_timing', actorPlayerId: 'p1', targetPlayerIds: ['p2'] },
      ],
      exhaustedCardIds: ['skill-already-sealed'],
    });
    expect(initial).toEqual([]);

    // 2. Live authoritative transitions emit exact typed pulses
    const liveEvents: ProjectedVisualEvent[] = [
      {
        eventId: 'ev-defeat',
        seq: 4,
        kind: 'effect_defeat_timing',
        actorPlayerId: 'p1',
        targetPlayerIds: ['p3'],
        defeatTiming: 'immediate_in_phase',
      },
      {
        eventId: 'ev-shield',
        seq: 5,
        kind: 'immunity_shield',
        actorPlayerId: 'p4',
        targetPlayerIds: ['p4'],
        immunityKind: 'luck_ignore_defeat',
      },
      {
        eventId: 'ev-temp-start',
        seq: 6,
        kind: 'temporary_remove_started',
        actorPlayerId: 'p2',
        cardInstanceId: 'card-hidden-secret',
        cardName: '不可泄露的暗置卡名',
        visibility: 'owner_only',
      },
      {
        eventId: 'ev-temp-ret',
        seq: 7,
        kind: 'temporary_remove_returned',
        actorPlayerId: 'p2',
        cardInstanceId: 'card-pub-1',
        cardName: '誓约胜利之剑',
        visibility: 'public',
        returnZone: 'skill',
      },
    ];

    const pulses = tracker.ingest({
      matchScope: 'match-1',
      round: 1,
      phaseLabel: '行动阶段',
      recentVisualEvents: liveEvents,
      exhaustedCardIds: ['skill-already-sealed', 'skill-newly-sealed'],
    });

    expect(pulses.map((p) => p.kind)).toEqual([
      'phase_banner',
      'skill_exhausted_stamp',
      'effect_defeat_stamp',
      'immunity_shield_ripple',
      'temp_remove_seal',
      'temp_remove_seal',
    ]);

    // VFX-07 only fires for the newly sealed skill (NOT skill-already-sealed)
    const sealPulse = pulses.find((p) => p.kind === 'skill_exhausted_stamp');
    expect(sealPulse?.kind === 'skill_exhausted_stamp' && sealPulse.cardInstanceId).toBe(
      'skill-newly-sealed',
    );

    // VFX-11 carries exact authoritative label
    const shieldPulse = pulses.find((p) => p.kind === 'immunity_shield_ripple');
    expect(shieldPulse?.kind === 'immunity_shield_ripple' && shieldPulse.labelZh).toBe('免疫败北');

    // VFX-05 privacy guard: non-public temporary remove strips cardName
    const tempPulses = pulses.filter((p) => p.kind === 'temp_remove_seal');
    expect(tempPulses[0]?.kind === 'temp_remove_seal' && tempPulses[0].cardName).toBeUndefined();
    expect(tempPulses[1]?.kind === 'temp_remove_seal' && tempPulses[1].cardName).toBe('誓约胜利之剑');

    // 3. Re-ingesting identical state produces 0 duplicate pulses
    const steady = tracker.ingest({
      matchScope: 'match-1',
      round: 1,
      phaseLabel: '行动阶段',
      recentVisualEvents: liveEvents,
      exhaustedCardIds: ['skill-already-sealed', 'skill-newly-sealed'],
    });
    expect(steady).toEqual([]);

    // 4. After reset (reconnect / undo / perspective switch), baseline is silent again
    tracker.reset();
    const afterReset = tracker.ingest({
      matchScope: 'match-1',
      round: 1,
      phaseLabel: '行动阶段',
      recentVisualEvents: liveEvents,
      exhaustedCardIds: ['skill-already-sealed', 'skill-newly-sealed'],
    });
    expect(afterReset).toEqual([]);
  });

  it('renders non-blocking pointer-events:none overlay, honors reduced-motion, auto-expires timers, and flushes on resetNonce', () => {
    vi.useFakeTimers();
    try {
      const pulses: F06CRuleVfxPulse[] = [
        {
          kind: 'phase_banner',
          level: 'L1',
          defaultDurationMs: 380,
          id: 'm1:phase:2:战斗阶段',
          round: 2,
          phaseLabel: '战斗阶段',
        },
        {
          kind: 'temp_remove_seal',
          level: 'L1',
          defaultDurationMs: 380,
          id: 'm1:temp:1',
          mode: 'started',
        },
      ];

      const { container, rerender } = render(
        <V3RuleVfxOverlay incomingPulses={pulses} speedScale={1} reduceMotion={false} resetNonce={0} />,
      );

      expect(screen.getByText('战斗阶段')).toBeTruthy();
      expect(screen.getByText('临时封存')).toBeTruthy();
      expect(container.querySelector('[data-f06c-rule-vfx-overlay="true"]')).toBeTruthy();

      // Auto-expires after defaultDurationMs + 60ms
      act(() => {
        vi.advanceTimersByTime(500);
      });
      expect(container.querySelector('[data-f06c-rule-vfx-overlay="true"]')).toBeNull();

      // Reduced-motion mode applies class and flushes cleanly on resetNonce increment
      const rmPulses: F06CRuleVfxPulse[] = [
        {
          kind: 'phase_banner',
          level: 'L1',
          defaultDurationMs: 380,
          id: 'm1:phase:3:行动阶段',
          round: 3,
          phaseLabel: '行动阶段',
        },
      ];
      rerender(
        <V3RuleVfxOverlay incomingPulses={rmPulses} speedScale={1} reduceMotion resetNonce={0} />,
      );
      expect(container.querySelector('.v3-f06c-overlay.is-reduced-motion')).toBeTruthy();

      rerender(
        <V3RuleVfxOverlay incomingPulses={[]} speedScale={1} reduceMotion resetNonce={1} />,
      );
      expect(container.querySelector('[data-f06c-rule-vfx-overlay="true"]')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
