import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, act } from '@testing-library/react';
import { AnimationManager } from './AnimationManager';
import { MicroVfxController } from './MicroVfxController';
import { VfxDispatcher, vfxDispatcher } from './VfxDispatcher';
import { V3VfxOverlay } from './V3VfxOverlay';
import { V3MicroVfxOverlay } from './V3MicroVfxOverlay';
import { V3RollingNumber } from './V3RollingNumber';
import { V3SeatPublicTokenStrip, V3SelfStatusTokenBar } from '../f05b/V3TokenSystem';
import {
  V3Zone1OpponentResiduals,
  V3Zone2SelfResidualTray,
  V3Zone3LocationResiduals,
} from '../f05b/V3ResidualZones';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';

const RECT_A = { left: 120, top: 200, width: 84, height: 112 };
const RECT_B = { left: 640, top: 320, width: 96, height: 64 };
const RECT_P1 = { left: 80, top: 60, width: 140, height: 48 };
const RECT_P2 = { left: 920, top: 60, width: 140, height: 48 };

function makeResidualCard(id: string, name: string, owner = 'p1', controller = 'p1'): InspectableCard {
  return {
    instanceId: id,
    definitionId: `def:${id}`,
    name,
    category: 'servant_skill',
    manaCost: 1,
    power: 0,
    residual: {
      isResidual: true,
      ownerPlayerId: owner,
      controllerPlayerId: controller,
      bindingTarget: { kind: 'player', playerId: controller },
      cleanupPolicy: 'round_end',
    },
  } as unknown as InspectableCard;
}

describe('F05-C.1 Unified VFX Integration (C1-01 .. C1-05)', () => {
  let anim: AnimationManager;
  let micro: MicroVfxController;
  let dispatcher: VfxDispatcher;

  beforeEach(() => {
    vi.useFakeTimers();
    anim = new AnimationManager();
    micro = new MicroVfxController();
    dispatcher = new VfxDispatcher(anim, micro);
  });

  afterEach(() => {
    dispatcher.resetForRestore();
    micro.destroy();
    vfxDispatcher.resetForRestore();
    vfxDispatcher.setSpeed(1);
    vfxDispatcher.setReducedMotion(false);
    vi.useRealTimers();
  });

  it('renders an authoritative opaque card-route flight and clears it on restore', () => {
    const { container, getByText } = render(<V3VfxOverlay manager={anim} />);
    const summaryZh = '从牌库抽 2 张 → 暗置加入攻击';
    act(() => {
      dispatcher.dispatchBatch([
        { kind: 'skill_effect_feedback', eventId: 'route-feedback', summaryZh },
        { kind: 'card_zone_route', eventId: 'route-flight', fromRect: RECT_A, toRect: RECT_B, label: '2 张' },
      ]);
    });
    expect(getByText(summaryZh)).toBeTruthy();
    const flight = container.querySelector('.v3-vfx-card-flight.is-route.is-face-down');
    expect(flight?.textContent).toBe('2 张');
    act(() => dispatcher.resetForRestore());
    expect(container.querySelector('.v3-vfx-card-flight.is-route')).toBeNull();
  });

  it('1. Separates normal skill activation (cyan rings) from Command Spell (crimson burst)', () => {
    const { container } = render(
      <>
        <V3VfxOverlay manager={anim} />
        <V3MicroVfxOverlay controller={micro} />
      </>,
    );

    act(() => {
      dispatcher.dispatch({
        kind: 'skill_activate',
        eventId: 'ev-skill-1',
        targetRect: RECT_A,
        cardId: 'card-1',
      });
    });

    expect(container.querySelectorAll('[data-vfx-kind="skill_burst"]').length).toBe(1);
    expect(container.querySelectorAll('.v3-vfx-seal-burst').length).toBe(0);

    act(() => {
      dispatcher.flushAll();
      dispatcher.dispatch({
        kind: 'command_spell',
        eventId: 'ev-seal-1',
        playerId: 'p1',
        playerName: '卫宫士郎',
        sealIndex: 2,
        effectLabel: '令咒消耗',
      });
    });

    expect(container.querySelectorAll('.v3-vfx-seal-burst').length).toBe(1);
    expect(container.querySelectorAll('[data-vfx-kind="skill_burst"]').length).toBe(0);
  });

  it('2. Unifies resource delta (MANA/VP) to a single player-adjacent float with per-player coalescing', () => {
    const { container } = render(
      <>
        <V3VfxOverlay manager={anim} />
        <V3MicroVfxOverlay controller={micro} />
      </>,
    );

    act(() => {
      dispatcher.dispatch({
        kind: 'resource_delta',
        eventId: 'ev-mana-p1-a',
        playerId: 'p1',
        resource: 'MANA',
        prevValue: 6,
        nextValue: 4,
        targetRect: RECT_P1,
      });
      dispatcher.dispatch({
        kind: 'resource_delta',
        eventId: 'ev-mana-p1-b',
        playerId: 'p1',
        resource: 'MANA',
        prevValue: 4,
        nextValue: 3,
        targetRect: RECT_P1,
      });
      dispatcher.dispatch({
        kind: 'resource_delta',
        eventId: 'ev-mana-p2-a',
        playerId: 'p2',
        resource: 'MANA',
        prevValue: 5,
        nextValue: 7,
        targetRect: RECT_P2,
      });
      dispatcher.dispatch({
        kind: 'resource_delta',
        eventId: 'ev-vp-p1-a',
        playerId: 'p1',
        resource: 'VP',
        prevValue: 1,
        nextValue: 3,
        targetRect: RECT_P1,
      });
    });

    // Zero legacy AnimationManager resource floaters
    expect(container.querySelectorAll('.v3-vfx-floater').length).toBe(0);

    // 3 distinct player-adjacent floats: p1 MANA (-3 coalesced), p2 MANA (+2), p1 VP (+2)
    const floats = Array.from(container.querySelectorAll('[data-vfx-kind="delta_float"]'));
    expect(floats.length).toBe(3);
    const texts = floats.map((el) => el.textContent?.trim() ?? '');
    expect(texts.some((t) => t.includes('魔力 -3'))).toBe(true);
    expect(texts.some((t) => t.includes('魔力 +2'))).toBe(true);
    expect(texts.some((t) => t.includes('VP +2'))).toBe(true);
  });

  it('3. Marks movement mana diamond ONLY when movementCostLinked is true on mana loss', () => {
    const { container } = render(<V3MicroVfxOverlay controller={micro} />);

    act(() => {
      dispatcher.dispatch({
        kind: 'resource_delta',
        eventId: 'ev-skill-mana',
        playerId: 'p1',
        resource: 'MANA',
        prevValue: 6,
        nextValue: 4,
        targetRect: RECT_P1,
        movementCostLinked: false,
      });
      dispatcher.dispatch({
        kind: 'resource_delta',
        eventId: 'ev-move-mana',
        playerId: 'p2',
        resource: 'MANA',
        prevValue: 6,
        nextValue: 5,
        targetRect: RECT_P2,
        movementCostLinked: true,
      });
    });

    const moveDiamonds = container.querySelectorAll('[data-testid="vfx-move-cost-diamond"]');
    expect(moveDiamonds.length).toBe(1);
    const floats = Array.from(container.querySelectorAll('[data-vfx-kind="delta_float"]'));
    expect(floats.filter((el) => el.getAttribute('data-vfx-move-cost') === 'true').length).toBe(1);
    expect(floats.filter((el) => el.getAttribute('data-vfx-move-cost') === 'false').length).toBe(1);
  });

  it('4. Eliminates dual firing on confirm play: face-up -> polished comet ONLY; face-down -> dark flight ONLY', () => {
    const { container } = render(
      <>
        <V3VfxOverlay manager={anim} />
        <V3MicroVfxOverlay controller={micro} />
      </>,
    );

    // Face-up confirm play -> comet + head ONLY (no duplicate card flight)
    act(() => {
      dispatcher.dispatch({
        kind: 'card_play_confirm',
        eventId: 'ev-confirm-up',
        fromRect: RECT_A,
        toRect: RECT_B,
        isFaceDown: false,
      });
    });
    expect(container.querySelectorAll('[data-vfx-kind="comet"]').length).toBe(1);
    expect(container.querySelectorAll('[data-vfx-comet-head="true"]').length).toBe(1);
    expect(container.querySelectorAll('.v3-vfx-card-flight').length).toBe(0);

    // Advance to impact frame
    act(() => {
      vi.advanceTimersByTime(260);
    });
    expect(container.querySelectorAll('[data-vfx-kind="impact_frame"]').length).toBe(1);

    // Face-down confirm play -> single dark card flight ONLY (no comet)
    act(() => {
      dispatcher.flushAll();
      dispatcher.dispatch({
        kind: 'card_play_confirm',
        eventId: 'ev-confirm-down',
        fromRect: RECT_A,
        toRect: RECT_B,
        isFaceDown: true,
      });
    });
    expect(container.querySelectorAll('.v3-vfx-card-flight.is-face-down').length).toBe(1);
    expect(container.querySelectorAll('[data-vfx-kind="comet"]').length).toBe(0);
  });

  it('5. Anchors Buff/Debuff strictly by ownerPlayerId across multiple players with same token ID', () => {
    vfxDispatcher.resetForRestore();
    const tokenP1Initial = [{ id: 'ruler.seal', labelZh: '令咒印记', stacks: 1, tone: 'buff', visibility: 'public', cleanup: 'expire_at_round_end' }];
    const tokenP2Initial = [{ id: 'ruler.seal', labelZh: '令咒印记', stacks: 1, tone: 'debuff', visibility: 'public', cleanup: 'expire_at_round_end' }];
    const tokenP2Updated = [{ id: 'ruler.seal', labelZh: '令咒印记', stacks: 2, tone: 'debuff', visibility: 'public', cleanup: 'expire_at_round_end' }];

    const { container, rerender } = render(
      <div>
        <V3SeatPublicTokenStrip rawTokens={tokenP1Initial} playerLabel="P1" ownerPlayerId="p1" />
        <V3SelfStatusTokenBar rawTokens={tokenP2Initial} ownerPlayerId="p2" />
        <V3MicroVfxOverlay />
      </div>,
    );

    const p1Chip = container.querySelector('[data-token-owner="p1"][data-token-id="ruler.seal"]') as HTMLElement;
    const p2Chip = container.querySelector('[data-token-owner="p2"][data-token-id="ruler.seal"]') as HTMLElement;
    expect(p1Chip).toBeTruthy();
    expect(p2Chip).toBeTruthy();

    vi.spyOn(p1Chip, 'getBoundingClientRect').mockReturnValue({
      ...RECT_P1,
      right: RECT_P1.left + RECT_P1.width,
      bottom: RECT_P1.top + RECT_P1.height,
      x: RECT_P1.left,
      y: RECT_P1.top,
      toJSON: () => ({}),
    });
    vi.spyOn(p2Chip, 'getBoundingClientRect').mockReturnValue({
      ...RECT_P2,
      right: RECT_P2.left + RECT_P2.width,
      bottom: RECT_P2.top + RECT_P2.height,
      x: RECT_P2.left,
      y: RECT_P2.top,
      toJSON: () => ({}),
    });

    // Only p2's token increases -> must anchor at p2's X (920 + 70 = 990), NOT p1's X (80 + 70 = 150)
    rerender(
      <div>
        <V3SeatPublicTokenStrip rawTokens={tokenP1Initial} playerLabel="P1" ownerPlayerId="p1" />
        <V3SelfStatusTokenBar rawTokens={tokenP2Updated} ownerPlayerId="p2" />
        <V3MicroVfxOverlay />
      </div>,
    );

    const rays = container.querySelectorAll('[data-vfx-kind="buff_rays"]');
    expect(rays.length).toBe(1);
    expect(rays[0]!.getAttribute('data-vfx-tone')).toBe('debuff');
    expect((rays[0] as HTMLElement).style.left).toBe('990px');
  });

  it('6. Unifies Residual Zones 1/2/3 with single ripple, static remain tag, and zero duplicate CSS enter class', () => {
    const c1 = makeResidualCard('res-z1', '对手残留', 'p2', 'p2');
    const c2 = makeResidualCard('res-z2', '本家残留', 'p1', 'p1');
    const c3 = makeResidualCard('res-z3', '地点残留', 'p1', 'p1');
    const noop = () => {};

    const { container } = render(
      <div>
        <V3Zone1OpponentResiduals cards={[c1]} playerLabel="P2" onInspect={noop} />
        <V3Zone2SelfResidualTray cards={[c2]} availableActions={[]} onInspect={noop} />
        <V3Zone3LocationResiduals locationId="shinto" locationName="新都" cards={[c3]} onInspect={noop} />
        <V3MicroVfxOverlay controller={micro} />
      </div>,
    );

    // All 3 zones expose stable data-residual-card-id and NEVER apply legacy .is-residual-anchor
    expect(container.querySelector('[data-residual-card-id="res-z1"]')).toBeTruthy();
    expect(container.querySelector('[data-residual-card-id="res-z2"]')).toBeTruthy();
    expect(container.querySelector('[data-residual-card-id="res-z3"]')).toBeTruthy();
    expect(container.querySelectorAll('.is-residual-anchor').length).toBe(0);
    expect(container.querySelectorAll('.fd-vfx-residual-static-tag').length).toBe(1);

    // Seed baseline empty, then enter c2 once -> exactly 1 ripple; duplicate dispatch is rejected
    act(() => {
      dispatcher.syncActiveResiduals([]);
      dispatcher.dispatch({
        kind: 'residual_enter',
        eventId: 'res-enter-1',
        cardInstanceId: 'res-z2',
        isResidual: true,
        targetRect: RECT_A,
      });
      dispatcher.dispatch({
        kind: 'residual_enter',
        eventId: 'res-enter-dup',
        cardInstanceId: 'res-z2',
        isResidual: true,
        targetRect: RECT_A,
      });
    });
    expect(container.querySelectorAll('[data-vfx-kind="residual_ripple"]').length).toBe(1);
  });

  it('7. Preserves legacy True Name golden slash banner and Moon Cell cyber scan banner', () => {
    const { container } = render(<V3VfxOverlay manager={anim} />);

    act(() => {
      dispatcher.dispatch({
        kind: 'true_name_reveal',
        eventId: 'tn-1',
        playerId: 'p1',
        playerName: '卫宫士郎',
        servantId: 'saber',
        servantName: '阿尔托莉雅',
        servantClass: 'Saber',
        noblePhantasmName: '誓约胜利之剑',
      });
      dispatcher.dispatch({
        kind: 'moon_cell_state',
        eventId: 'mc-1',
        active: true,
        side: 'BACK',
      });
    });

    expect(container.querySelectorAll('.v3-vfx-cutin').length).toBe(1);
    expect(container.querySelectorAll('.v3-vfx-mooncell-banner.is-back').length).toBe(1);
  });

  it('8. Synchronizes speed (0.5x / 1x / 1.5x / 0) and reduced-motion across BOTH controllers & V3RollingNumber', () => {
    const { container, rerender } = render(
      <>
        <V3VfxOverlay manager={anim} />
        <V3MicroVfxOverlay controller={micro} />
        <V3RollingNumber value={4} manager={anim} />
      </>,
    );

    act(() => {
      dispatcher.setSpeed(1.5);
    });
    expect(anim.getSettings().speed).toBe(1.5);
    expect(micro.getSpeed()).toBe(1.5);
    expect(container.querySelector('.v3-vfx-layer')?.getAttribute('data-vfx-speed')).toBe('1.5');
    expect(container.querySelector('.fd-vfx-overlay')?.getAttribute('data-vfx-speed')).toBe('1.5');
    expect(micro.scaleDuration(480)).toBe(320);
    expect(anim.duration(480)).toBe(320);

    // Enable reduced-motion: motion VFX suppressed, essential static info preserved
    act(() => {
      dispatcher.setReducedMotion(true);
    });
    expect(container.querySelector('.v3-vfx-layer')?.getAttribute('data-reduced-motion')).toBe('true');
    expect(container.querySelector('.fd-vfx-overlay')?.getAttribute('data-reduced-motion')).toBe('true');

    // Rolling number snaps immediately in reduced-motion
    rerender(
      <>
        <V3VfxOverlay manager={anim} />
        <V3MicroVfxOverlay controller={micro} />
        <V3RollingNumber value={9} manager={anim} />
      </>,
    );
    const numEl = container.querySelector('.fd-vfx-rolling-num');
    expect(numEl?.textContent).toBe('9');
    expect(numEl?.getAttribute('data-authoritative-value')).toBe('9');

    act(() => {
      // Motion comet suppressed, static resource delta & static True Name banner preserved
      dispatcher.dispatch({
        kind: 'card_play_confirm',
        eventId: 'rm-comet',
        fromRect: RECT_A,
        toRect: RECT_B,
        isFaceDown: false,
      });
      dispatcher.dispatch({
        kind: 'resource_delta',
        eventId: 'rm-delta',
        playerId: 'p1',
        resource: 'MANA',
        prevValue: 4,
        nextValue: 9,
        targetRect: RECT_P1,
      });
      dispatcher.dispatch({
        kind: 'true_name_reveal',
        eventId: 'rm-tn',
        playerId: 'p1',
        servantId: 'saber',
        servantName: '阿尔托莉雅',
      });
    });
    expect(container.querySelectorAll('[data-vfx-kind="comet"]').length).toBe(0);
    expect(container.querySelectorAll('[data-vfx-kind="delta_float"]').length).toBe(1);
    expect(container.querySelectorAll('.v3-vfx-cutin').length).toBe(1);

    // Speed = 0 (off) suppresses everything & clears timers on BOTH overlays
    act(() => {
      dispatcher.setSpeed(0);
    });
    expect(micro.getActiveTimerCount()).toBe(0);
    expect(container.querySelectorAll('[data-vfx-kind="delta_float"]').length).toBe(0);
    expect(container.querySelectorAll('.v3-vfx-cutin').length).toBe(0);
  });

  it('9. Bounds dedup history and cleans up all active timers on resetForRestore', () => {
    for (let i = 0; i < 600; i += 1) {
      dispatcher.dispatch({
        kind: 'skill_activate',
        eventId: `flood-${i}`,
        targetRect: RECT_A,
      });
    }
    expect(dispatcher.getSeenEventCount()).toBeLessThanOrEqual(512);
    expect(micro.getActiveTimerCount()).toBeGreaterThan(0);

    dispatcher.resetForRestore();
    expect(dispatcher.getSeenEventCount()).toBe(0);
    expect(micro.getActiveTimerCount()).toBe(0);
  });
});
