import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { ProjectedVisualEvent } from '@fd/rules/match-session';
import type {
  InspectableCard,
  PlaytestClientFixture,
} from '../../../state/playtest-fixture-loader';
import {
  classifyActivateAbilityOutcome,
  ResidualTransitionTracker,
  routeProjectedVisualEvents,
  type VisualEventAnchorResolver,
} from './authoritative-vfx-router';
import { VfxDispatcher } from './VfxDispatcher';
import { AnimationManager } from './AnimationManager';
import { MicroVfxController } from './MicroVfxController';
import { V3LiveRuntimeTable } from '../V3LiveRuntimeTable';

const RECT = { left: 100, top: 100, width: 80, height: 110 };

const stubAnchors: VisualEventAnchorResolver = {
  measureCard: () => RECT,
  measurePlayer: () => RECT,
  measureLocation: () => RECT,
  measureCommandSeals: () => RECT,
};

function makePlayer(
  id: string,
  extra: Partial<PlaytestClientFixture['players'][number]> = {},
): PlaytestClientFixture['players'][number] {
  return {
    id,
    seat: 1,
    masterName: `御主-${id}`,
    mana: 6,
    vp: 2,
    commandSpells: 3,
    servantRevealed: false,
    servantName: '隐藏从者',
    ...extra,
  } as PlaytestClientFixture['players'][number];
}

function makeCard(id: string, extra: Partial<InspectableCard> = {}): InspectableCard {
  return {
    instanceId: id,
    definitionId: `def:${id}`,
    name: '测试技能',
    cardType: '从者技能',
    ownerLabel: 'P1',
    visibility: '公开',
    rulesSummaryZh: '规则说明',
    ...extra,
  };
}

describe('FD F06-B Authoritative Event-Driven VFX Audit (B1–B7)', () => {
  it('B1: classifies activate_ability with pending decision/response as pending_selection (no premature activation VFX)', () => {
    expect(
      classifyActivateAbilityOutcome({ hasPendingDecision: true, hasResponseWindow: false }),
    ).toBe('pending_selection');
    expect(
      classifyActivateAbilityOutcome({ hasPendingDecision: false, hasResponseWindow: true }),
    ).toBe('pending_selection');
    expect(
      classifyActivateAbilityOutcome({ hasPendingDecision: false, hasResponseWindow: false }),
    ).toBe('activated');
  });

  it('B3: aggregates multi-seal command_spell_used into ONE restrained crimson feedback (-N) and never emits skill_activate', () => {
    const p1 = makePlayer('p1', { isSelf: true, commandSpells: 1 });
    const events: ProjectedVisualEvent[] = [
      { eventId: 'cs-1', seq: 11, kind: 'command_spell_used', actorPlayerId: 'p1', sealIndex: 2 },
      { eventId: 'cs-2', seq: 12, kind: 'command_spell_used', actorPlayerId: 'p1', sealIndex: 1 },
    ];

    const batch = routeProjectedVisualEvents({
      matchScope: 'm1',
      recentVisualEvents: events,
      lastSeq: 10,
      players: [p1],
      cardsById: new Map(),
      viewerPlayerId: 'p1',
      anchors: stubAnchors,
    });

    expect(batch.events).toHaveLength(1);
    expect(batch.events[0]!.kind).toBe('command_spell');
    if (batch.events[0]!.kind === 'command_spell') {
      expect(batch.events[0]!.effectLabel).toBe('令咒 -2');
      expect(batch.events[0]!.playerId).toBe('p1');
    }
    expect(batch.nextLastSeq).toBe(12);
  });

  it('B2 & B6: routes passive ability_activated, immunity_shield, and strictly gates true_name_revealed on authoritative servantRevealed', () => {
    const unrevealedP2 = makePlayer('p2', { servantRevealed: false, servantName: '阿尔托莉雅' });
    const revealedP3 = makePlayer('p3', { servantRevealed: true, servantName: '冲田总司' });
    const hiddenCard = makeCard('c-hidden', { visibility: '暗置' });
    const passiveCard = makeCard('c-passive', { cardType: '被动技能', visibility: '公开' });

    const batch = routeProjectedVisualEvents({
      matchScope: 'm2',
      recentVisualEvents: [
        {
          eventId: 'ev-passive',
          seq: 21,
          kind: 'ability_activated',
          actorPlayerId: 'p3',
          cardInstanceId: 'c-passive',
          targetPlayerIds: ['p2'],
        },
        {
          eventId: 'ev-immune',
          seq: 22,
          kind: 'immunity_shield',
          actorPlayerId: 'p2',
          immunityKind: 'immune_to_other_player_abilities',
        },
        {
          eventId: 'ev-tn-blocked',
          seq: 23,
          kind: 'true_name_revealed',
          actorPlayerId: 'p2',
        },
        {
          eventId: 'ev-tn-ok',
          seq: 24,
          kind: 'true_name_revealed',
          actorPlayerId: 'p3',
        },
        {
          eventId: 'ev-hidden-card',
          seq: 25,
          kind: 'ability_activated',
          actorPlayerId: 'p2',
          cardInstanceId: 'c-hidden',
        },
      ],
      lastSeq: 20,
      players: [unrevealedP2, revealedP3],
      cardsById: new Map([
        ['c-passive', passiveCard],
        ['c-hidden', hiddenCard],
      ]),
      viewerPlayerId: 'p1',
      anchors: stubAnchors,
    });

    // Passive trigger routed with gold tone
    const passiveEv = batch.events.find((e) => e.eventId === 'm2:seq:21:ev-passive');
    expect(passiveEv?.kind).toBe('skill_activate');
    if (passiveEv?.kind === 'skill_activate') {
      expect(passiveEv.isPassive).toBe(true);
      expect(passiveEv.tone).toBe('gold');
      expect(passiveEv.cardId).toBe('c-passive');
    }

    // Immunity shield routed cleanly
    const shieldEv = batch.events.find((e) => e.eventId === 'm2:seq:22:ev-immune');
    expect(shieldEv?.kind).toBe('causal_link');

    // Unrevealed p2 NEVER leaks true_name_reveal even if name string lacks '未知'
    expect(batch.events.find((e) => e.eventId === 'm2:seq:23:ev-tn-blocked')).toBeUndefined();
    const tnEv = batch.events.find((e) => e.eventId === 'm2:seq:24:ev-tn-ok');
    expect(tnEv?.kind).toBe('true_name_reveal');
    expect(batch.coveredTrueNamePlayerIds.has('p3')).toBe(true);

    // Hidden card instanceId is stripped from VFX payload
    const hiddenEv = batch.events.find((e) => e.eventId === 'm2:seq:25:ev-hidden-card');
    expect(hiddenEv?.kind).toBe('skill_activate');
    if (hiddenEv?.kind === 'skill_activate') {
      expect(hiddenEv.cardId).toBeUndefined();
    }
  });

  it('B4: ResidualTransitionTracker supports same-round leave & re-entry and silently baselines on mount/reset', () => {
    const tracker = new ResidualTransitionTracker();

    // Initial mount: silent baseline (does NOT emit entry ripples for existing residuals)
    expect(tracker.sync(['card-1:p1'])).toEqual([]);
    // Steady state: no duplicate entry
    expect(tracker.sync(['card-1:p1'])).toEqual([]);
    // Leaves field in same round
    expect(tracker.sync([])).toEqual([]);
    // Re-enters field in SAME round -> new epoch (2), NOT falsely deduplicated!
    expect(tracker.sync(['card-1:p1'])).toEqual([{ key: 'card-1:p1', epoch: 2 }]);

    // After restore/reconnect reset: silent baseline again
    tracker.reset();
    expect(tracker.sync(['card-1:p1'])).toEqual([]);
  });

  it('routes a fresh card-route receipt once and stays silent on reconnect', () => {
    const summaryZh = '从牌库抽 2 张 → 暗置加入攻击';
    const args = {
      matchScope: 'route-feedback',
      players: [makePlayer('p1')],
      cardsById: new Map([['public-source',makeCard('public-source')]]),
      viewerPlayerId: 'p2',
      anchors: stubAnchors,
      recentVisualEvents: [
        { kind: 'skill_effect_feedback', eventId: 'route-4', cardInstanceId: 'public-source', seq: 4, actorPlayerId: 'p1', summaryZh,
          attackCardRoutes: [{ deckPlayerId: 'p1', destinationPlayerId: 'p1', destination: 'attack_area', count: 2 }] },
      ] as ProjectedVisualEvent[],
    };
    const live = routeProjectedVisualEvents({ ...args, lastSeq: 3 });
    // No invented deck/attack origins when zones are absent: the text stays.
    expect(live.events).toEqual([expect.objectContaining({ kind: 'skill_effect_feedback', summaryZh })]);
    const visible = routeProjectedVisualEvents({ ...args, lastSeq: 3, anchors: {
      ...stubAnchors, measureAttackRouteZone: (_player, zone) =>
        zone === 'deck' ? RECT : { ...RECT, left: 300 },
    } });
    expect(visible.events).toEqual([
      expect.objectContaining({ kind: 'skill_effect_feedback', summaryZh }),
      expect.objectContaining({ kind: 'card_zone_route', label: '2 张' }),
    ]);
    const manager = new AnimationManager();
    manager.updateSettings({ reduceMotion: true });
    const flights: unknown[] = [];
    const notices: unknown[] = [];
    manager.onCardFlight(flight => flights.push(flight));
    manager.onSkillEffectFeedback(notice => notices.push(notice));
    new VfxDispatcher(manager, new MicroVfxController()).dispatchBatch(visible.events);
    expect(flights).toEqual([]);
    expect(notices).toEqual([expect.objectContaining({ summaryZh })]);
    expect(routeProjectedVisualEvents({ ...args, lastSeq: live.nextLastSeq }).events).toEqual([]);
    expect(routeProjectedVisualEvents({ ...args, lastSeq: null }).events).toEqual([]);
  });

  it('B4 & B5: silent baseline on null lastSeq, deduplicates scoped events, and never sets movementCostLinked', () => {
    const p1 = makePlayer('p1', { mana: 4 });
    const rawEvents: ProjectedVisualEvent[] = [
      { eventId: 'm-1', seq: 5, kind: 'resource_delta', actorPlayerId: 'p1', resource: 'MANA', delta: -2 },
    ];

    // First mount / reconnect (lastSeq === null): silently advances cursor, emits 0 VFX
    const baseline = routeProjectedVisualEvents({
      matchScope: 'm3',
      recentVisualEvents: rawEvents,
      lastSeq: null,
      players: [p1],
      cardsById: new Map(),
      anchors: stubAnchors,
    });
    expect(baseline.events).toEqual([]);
    expect(baseline.nextLastSeq).toBe(5);

    // Live delta: emits resource_delta with movementCostLinked: false and marks coveredResourceKeys
    const live = routeProjectedVisualEvents({
      matchScope: 'm3',
      recentVisualEvents: [
        ...rawEvents,
        { eventId: 'm-2', seq: 6, kind: 'resource_delta', actorPlayerId: 'p1', resource: 'MANA', delta: -1 },
      ],
      lastSeq: 5,
      players: [p1],
      cardsById: new Map(),
      anchors: stubAnchors,
    });
    expect(live.events).toHaveLength(1);
    expect(live.coveredResourceKeys.has('p1:MANA')).toBe(true);
    if (live.events[0]!.kind === 'resource_delta') {
      expect(live.events[0]!.movementCostLinked).toBe(false);
    }

    // Dispatcher deduplicates identical scoped eventId
    const dispatcher = new VfxDispatcher(new AnimationManager(), new MicroVfxController());
    expect(dispatcher.dispatch(live.events[0]!)).toBe(true);
    expect(dispatcher.dispatch(live.events[0]!)).toBe(false);
  });

  it('B3 & B7: live V3LiveRuntimeTable removes the local demo dropdown and binds --fd-vfx-speed-scale', () => {
    const { container } = render(<V3LiveRuntimeTable />);
    expect(screen.queryByLabelText('Phaser特效实机演示')).toBeNull();
    expect(screen.queryByText(/微特效演示/)).toBeNull();
    const root = container.querySelector('.v3-table-root') as HTMLElement | null;
    expect(root).not.toBeNull();
    expect(root!.style.getPropertyValue('--fd-vfx-speed-scale')).toBeTruthy();
  });
});

it('chains actual resource deltas per player and resource within one projection', () => {
  const delta = (seq: number, actorPlayerId: string, resource: 'MANA' | 'VP', amount: number): ProjectedVisualEvent =>
    ({ seq, actorPlayerId, kind: 'resource_delta', resource, delta: amount, eventId: String(seq) });
  const batch = routeProjectedVisualEvents({
    matchScope: 'batch',
    recentVisualEvents: [delta(10, 'p1', 'MANA', 3), delta(11, 'p1', 'MANA', -2),
      delta(12, 'p1', 'VP', 2), delta(13, 'p2', 'MANA', 1), delta(14, 'p1', 'MANA', 1)],
    lastSeq: 10,
    players: [makePlayer('p1', { mana: 5, vp: 4 }), makePlayer('p2', { mana: 8 })],
    cardsById: new Map(),
    anchors: stubAnchors,
  });
  expect(batch.events.map(e => e.kind === 'resource_delta' && [e.playerId, e.resource, e.prevValue, e.nextValue]))
    .toEqual([['p1', 'MANA', 6, 4], ['p1', 'VP', 2, 4], ['p2', 'MANA', 7, 8], ['p1', 'MANA', 4, 5]]);
});
