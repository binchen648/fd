import { afterEach, describe, expect, it, vi } from 'vitest';
import { AnimationManager } from './AnimationManager';

describe('AnimationManager — FD VFX Scheduler (Batch 1 + 2 + 3)', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('Batch 1: merges rapid same-target resource deltas within 150ms window with hitCount', () => {
    vi.useFakeTimers();
    const mgr = new AnimationManager();
    const received: Array<{ totalDelta: number; hitCount: number; resource: string }> = [];
    mgr.onResourceFloater((f) =>
      received.push({ totalDelta: f.totalDelta, hitCount: f.hitCount, resource: f.resource }),
    );

    mgr.enqueueResourceDelta('p1', 'MANA', -1, 150, 'P1');
    vi.advanceTimersByTime(50);
    mgr.enqueueResourceDelta('p1', 'MANA', -1, 150, 'P1');
    vi.advanceTimersByTime(50);
    mgr.enqueueResourceDelta('p1', 'MANA', -1, 150, 'P1');

    expect(received).toHaveLength(0);
    vi.advanceTimersByTime(150);
    expect(received).toEqual([{ totalDelta: -3, hitCount: 3, resource: 'MANA' }]);
  });

  it('Batch 1: scales durations by speed and suppresses output when speed=0 or reduceMotion=true', () => {
    const mgr = new AnimationManager();
    expect(mgr.duration(1000)).toBe(1000);

    mgr.updateSettings({ speed: 1.5 });
    expect(mgr.duration(1500)).toBe(1000);

    mgr.updateSettings({ speed: 0.5 });
    expect(mgr.duration(1000)).toBe(2000);

    mgr.updateSettings({ reduceMotion: true });
    expect(mgr.isEnabled()).toBe(false);
    expect(mgr.duration(1000)).toBe(0);

    mgr.updateSettings({ reduceMotion: false, speed: 0 });
    expect(mgr.isEnabled()).toBe(false);
    expect(mgr.duration(1000)).toBe(0);
  });

  it('Batch 1: deduplicates events by stable id and flushAll cancels pending timers on reconnect/reset', () => {
    vi.useFakeTimers();
    const mgr = new AnimationManager();
    const cutIns: string[] = [];
    const floaters: number[] = [];
    mgr.onTrueNameCutIn((c) => cutIns.push(c.id));
    mgr.onResourceFloater((f) => floaters.push(f.totalDelta));

    mgr.dispatchVisualEvents([
      { id: 'ev-1', type: 'TRUE_NAME_REVEAL', playerId: 'p1', servantId: 's1', servantName: '弗朗西斯·德雷克' },
      { id: 'ev-1', type: 'TRUE_NAME_REVEAL', playerId: 'p1', servantId: 's1', servantName: '弗朗西斯·德雷克' },
    ]);
    expect(cutIns).toEqual(['ev-1']);

    mgr.enqueueResourceDelta('p1', 'VP', 2, 150);
    mgr.flushAll();
    vi.advanceTimersByTime(200);
    expect(floaters).toEqual([]);
  });

  it('Batch 2: dispatches SHINTO_EVENTS_REVEAL and MOON_CELL_STATE with deduplication', () => {
    const mgr = new AnimationManager();
    const shinto: string[][] = [];
    const moons: Array<{ active: boolean; side: string }> = [];
    mgr.onShintoEventsReveal((e) => shinto.push(e.eventIds));
    mgr.onMoonCellState((m) => moons.push({ active: m.active, side: m.side }));

    mgr.dispatchVisualEvents([
      { id: 'shinto-1', type: 'SHINTO_EVENTS_REVEAL', eventIds: ['ev-a', 'ev-b'] },
      { id: 'shinto-1', type: 'SHINTO_EVENTS_REVEAL', eventIds: ['ev-a', 'ev-b'] },
      { id: 'moon-1', type: 'MOON_CELL_STATE', active: true, side: 'FRONT' },
      { id: 'moon-2', type: 'MOON_CELL_STATE', active: true, side: 'BACK' },
    ]);

    expect(shinto).toEqual([['ev-a', 'ev-b']]);
    expect(moons).toEqual([
      { active: true, side: 'FRONT' },
      { active: true, side: 'BACK' },
    ]);
  });

  it('Batch 3: enforces 3-tier causal link anti-spiderweb rule (>=3 targets auto-upgrades SINGLE to AOE_LOCATION)', () => {
    const mgr = new AnimationManager();
    const links: Array<{ id: string; scope: string; tone: string }> = [];
    mgr.onCausalLink((l) => links.push({ id: l.id, scope: l.scope, tone: l.tone }));

    mgr.dispatchVisualEvents([
      {
        id: 'cl-single',
        type: 'CAUSAL_LINK',
        sourcePlayerId: 'p1',
        scope: 'SINGLE',
        targetPlayerIds: ['p2'],
        tone: 'DEBUFF',
      },
      {
        id: 'cl-aoe-upgrade',
        type: 'CAUSAL_LINK',
        sourcePlayerId: 'p1',
        scope: 'SINGLE',
        targetPlayerIds: ['p2', 'p3', 'p4'],
        targetLocationId: 'shinto',
        tone: 'DEBUFF',
      },
      {
        id: 'cl-global',
        type: 'CAUSAL_LINK',
        scope: 'GLOBAL',
        targetPlayerIds: ['p1', 'p2', 'p3'],
        tone: 'SITUATION',
      },
    ]);

    expect(links).toEqual([
      { id: 'cl-single', scope: 'SINGLE', tone: 'DEBUFF' },
      { id: 'cl-aoe-upgrade', scope: 'AOE_LOCATION', tone: 'DEBUFF' },
      { id: 'cl-global', scope: 'GLOBAL', tone: 'SITUATION' },
    ]);
  });

  it('dispatches SKILL_EFFECT_FEEDBACK with revealed discard cards and deduplication', () => {
    const mgr = new AnimationManager();
    const received: Array<{ id: string; cardName?: string; count: number; powerDelta?: number }> = [];
    mgr.onSkillEffectFeedback((item) =>
      received.push({
        id: item.id,
        cardName: item.cardName,
        count: item.revealedDiscardCards?.length ?? 0,
        powerDelta: item.powerDelta,
      }),
    );

    const ev = {
      id: 'fb-1',
      type: 'SKILL_EFFECT_FEEDBACK' as const,
      playerId: 'p1',
      cardName: '三千大千世界',
      costDelta: 1,
      newCost: 1,
      powerDelta: 1,
      matched: true,
      revealedDiscardCards: [
        { cardInstanceId: 'c1', definitionId: 'card.cardq3', cardName: '中位魔术', basePower: 4, matched: true },
      ],
    };
    mgr.dispatchVisualEvents([ev, ev]);

    expect(received).toEqual([
      { id: 'fb-1', cardName: '三千大千世界', count: 1, powerDelta: 1 },
    ]);
  });

  it('F05-01: dispatches CARD_FLIGHT when enabled, suppresses under reduceMotion/speed=0, and notifies onFlush', () => {
    const mgr = new AnimationManager();
    const flights: Array<{ id: string; kind: string; isFaceDown: boolean; label?: string }> = [];
    let flushed = 0;
    mgr.onCardFlight((f) =>
      flights.push({ id: f.id, kind: f.kind, isFaceDown: f.isFaceDown, label: f.label }),
    );
    mgr.onFlush(() => {
      flushed += 1;
    });

    const rect = { left: 10, top: 20, width: 80, height: 110 };
    mgr.enqueueCardFlight({
      id: 'flight-fd',
      kind: 'stage',
      isFaceDown: true,
      fromRect: rect,
      toRect: { left: 200, top: 40, width: 80, height: 110 },
    });
    expect(flights).toEqual([{ id: 'flight-fd', kind: 'stage', isFaceDown: true, label: undefined }]);

    mgr.updateSettings({ reduceMotion: true });
    mgr.enqueueCardFlight({
      id: 'flight-suppressed',
      kind: 'return',
      isFaceDown: true,
      fromRect: rect,
      toRect: rect,
    });
    expect(flights).toHaveLength(1);

    mgr.flushAll();
    expect(flushed).toBe(1);
  });
});
