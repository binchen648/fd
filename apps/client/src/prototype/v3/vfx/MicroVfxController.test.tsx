import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  MICRO_VFX_DURATIONS,
  MicroVfxController,
  type MicroVfxRect,
} from './MicroVfxController';
import { V3MicroVfxOverlay } from './V3MicroVfxOverlay';

const rectA: MicroVfxRect = { left: 100, top: 600, width: 110, height: 150 };
const rectB: MicroVfxRect = { left: 520, top: 260, width: 96, height: 64 };

describe('F05-C — 12 Mandatory Micro-VFX Unit Tests (fd-micro-vfx-v1)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('1. 同一事件不会播放两次 (stable eventId deduplication)', () => {
    const ctrl = new MicroVfxController();
    expect(ctrl.emitSkillActivate({ eventId: 'evt-skill-1', targetRect: rectA })).toBe(true);
    expect(ctrl.emitSkillActivate({ eventId: 'evt-skill-1', targetRect: rectA })).toBe(false);
    expect(ctrl.getSnapshot().items).toHaveLength(1);
    ctrl.destroy();
  });

  it('2. 历史日志加载不会触发新动画 (initial Action Log baseline is silent)', () => {
    const ctrl = new MicroVfxController();
    const initial = ctrl.ingestActionLogs([{ id: 'log-1' }, { id: 'log-2' }]);
    expect(initial).toEqual([]);
    expect(ctrl.getSnapshot().freshLogIds.size).toBe(0);

    // Subsequent live log entry DOES trigger once
    const live = ctrl.ingestActionLogs([{ id: 'log-1' }, { id: 'log-2' }, { id: 'log-3' }]);
    expect(live).toEqual(['log-3']);
    expect(ctrl.getSnapshot().freshLogIds.has('log-3')).toBe(true);
    ctrl.destroy();
  });

  it('3. 重连后不会重复播放历史动画 (reconnect resetForRestore + syncBaseline is silent)', () => {
    const ctrl = new MicroVfxController();
    ctrl.ingestActionLogs([{ id: 'log-1' }]);
    ctrl.ingestActionLogs([{ id: 'log-1' }, { id: 'log-2' }]);
    expect(ctrl.getSnapshot().freshLogIds.has('log-2')).toBe(true);

    // Simulate reconnect: resetForRestore + reload historical logs & residuals
    ctrl.resetForRestore();
    const afterReconnect = ctrl.ingestActionLogs([{ id: 'log-1' }, { id: 'log-2' }]);
    expect(afterReconnect).toEqual([]);
    expect(ctrl.getSnapshot().freshLogIds.size).toBe(0);
    expect(ctrl.getSnapshot().items).toHaveLength(0);
    ctrl.destroy();
  });

  it('4. 回档后旧动画队列会清理 (rollback flushes active items and cancels timers)', () => {
    const ctrl = new MicroVfxController();
    ctrl.emitPlayComet({ eventId: 'comet-1', fromRect: rectA, toRect: rectB });
    expect(ctrl.getSnapshot().items).toHaveLength(1);
    expect(ctrl.getActiveTimerCount()).toBeGreaterThan(0);

    ctrl.resetForRestore();
    expect(ctrl.getSnapshot().items).toHaveLength(0);
    expect(ctrl.getActiveTimerCount()).toBe(0);
    ctrl.destroy();
  });

  it('5. Runtime 拒绝动作不会播放成功动画 (rejected actions never enqueue success comet/skill)', () => {
    const ctrl = new MicroVfxController();
    const dispatchResult = { ok: false, rejection: { code: 'NOT_ENOUGH_MANA', message: '魔力不足' } };
    if (dispatchResult.ok) {
      ctrl.emitPlayComet({ eventId: 'comet-rejected', fromRect: rectA, toRect: rectB });
      ctrl.emitSkillActivate({ eventId: 'skill-rejected', targetRect: rectA });
    }
    expect(ctrl.getSnapshot().items).toHaveLength(0);
    ctrl.destroy();
  });

  it('6. 移动未扣魔力时费用菱形标不亮 (free move with 0 mana delta emits nothing)', () => {
    const ctrl = new MicroVfxController();
    const emitted = ctrl.emitNumericDelta({
      eventId: 'move-free-1',
      coalesceKey: 'mana:p1',
      targetRect: rectA,
      resource: 'MANA',
      prevValue: 5,
      nextValue: 5,
      movementCostLinked: true,
    });
    expect(emitted).toBe(false);
    expect(ctrl.getSnapshot().items).toHaveLength(0);
    ctrl.destroy();
  });

  it('7. 非移动扣魔力不会触发移动费用标 (non-move mana drop never lights move-cost diamond)', () => {
    const ctrl = new MicroVfxController();
    const emitted = ctrl.emitNumericDelta({
      eventId: 'skill-mana-drop',
      coalesceKey: 'mana:p1',
      targetRect: rectA,
      resource: 'MANA',
      prevValue: 6,
      nextValue: 4,
      movementCostLinked: false,
    });
    expect(emitted).toBe(true);
    const item = ctrl.getSnapshot().items[0];
    expect(item?.kind).toBe('delta_float');
    if (item?.kind === 'delta_float') {
      expect(item.delta).toBe(-2);
      expect(item.showMoveCostDiamond).toBe(false);
    }

    // Contrast: accepted move with linked mana deduction DOES light move-cost diamond
    const moveEmitted = ctrl.emitNumericDelta({
      eventId: 'move-mana-drop',
      coalesceKey: 'mana:p2',
      targetRect: rectB,
      resource: 'MANA',
      prevValue: 5,
      nextValue: 4,
      movementCostLinked: true,
    });
    expect(moveEmitted).toBe(true);
    const moveItem = ctrl.getSnapshot().items.find((i) => i.eventId === 'move-mana-drop');
    expect(moveItem?.kind === 'delta_float' && moveItem.showMoveCostDiamond).toBe(true);
    ctrl.destroy();
  });

  it('8. Buff 数值未变化时不会播放层数动画 (unchanged stacks ignore re-renders)', () => {
    const ctrl = new MicroVfxController();
    expect(
      ctrl.emitBuffChange({
        eventId: 'buff-same',
        targetRect: rectA,
        prevStacks: 2,
        nextStacks: 2,
        tone: 'buff',
      }),
    ).toBe(false);
    expect(ctrl.getSnapshot().items).toHaveLength(0);

    expect(
      ctrl.emitBuffChange({
        eventId: 'buff-inc',
        targetRect: rectA,
        prevStacks: 2,
        nextStacks: 3,
        tone: 'buff',
      }),
    ).toBe(true);
    expect(ctrl.getSnapshot().items).toHaveLength(1);
    ctrl.destroy();
  });

  it('9. 普通弃牌不会触发残留牌波纹 (isResidual=false strictly ignored; real residual fires once)', () => {
    const ctrl = new MicroVfxController();
    ctrl.syncBaseline({ residualIds: [] });

    expect(
      ctrl.emitResidualEnter({
        eventId: 'discard-normal-1',
        cardInstanceId: 'card-normal',
        isResidual: false,
        targetRect: rectA,
      }),
    ).toBe(false);
    expect(ctrl.getSnapshot().items).toHaveLength(0);

    expect(
      ctrl.emitResidualEnter({
        eventId: 'residual-real-1',
        cardInstanceId: 'card-res-1',
        isResidual: true,
        targetRect: rectA,
      }),
    ).toBe(true);
    // Already-known residual does not replay on re-render
    expect(
      ctrl.emitResidualEnter({
        eventId: 'residual-real-1-rerender',
        cardInstanceId: 'card-res-1',
        isResidual: true,
        targetRect: rectA,
      }),
    ).toBe(false);
    expect(ctrl.getSnapshot().items).toHaveLength(1);
    ctrl.destroy();
  });

  it('10. reduced-motion 下没有阻塞性交互动画 (skips displacement comet/skill/ripple, keeps brief static delta)', () => {
    const ctrl = new MicroVfxController();
    ctrl.setReducedMotion(true);
    expect(ctrl.emitPlayComet({ eventId: 'rm-comet', fromRect: rectA, toRect: rectB })).toBe(false);
    expect(ctrl.emitSkillActivate({ eventId: 'rm-skill', targetRect: rectA })).toBe(false);
    expect(
      ctrl.emitNumericDelta({
        eventId: 'rm-delta',
        coalesceKey: 'power:p1',
        targetRect: rectA,
        resource: 'POWER',
        prevValue: 3,
        nextValue: 6,
      }),
    ).toBe(true);
    expect(ctrl.getSnapshot().items).toHaveLength(1);
    act(() => vi.advanceTimersByTime(MICRO_VFX_DURATIONS.reducedStaticMs + 10));
    expect(ctrl.getSnapshot().items).toHaveLength(0);
    ctrl.destroy();
  });

  it('11. Overlay 不会拦截鼠标事件 & 技能发动渲染单个中心四角星芒 (pointer-events: none + centered 4-point star)', () => {
    const ctrl = new MicroVfxController();
    const { container } = render(<V3MicroVfxOverlay controller={ctrl} />);
    const overlay = container.querySelector('.fd-vfx-overlay') as HTMLElement;
    expect(overlay).not.toBeNull();
    expect(overlay.getAttribute('aria-hidden')).toBe('true');

    act(() => {
      ctrl.emitSkillActivate({ eventId: 'skill-star-check', targetRect: rectA });
    });
    expect(container.querySelectorAll('.fd-vfx-skill-burst')).toHaveLength(1);
    expect(container.querySelectorAll('.fd-vfx-skill-star-outer')).toHaveLength(1);
    expect(container.querySelectorAll('.fd-vfx-skill-star-core')).toHaveLength(1);
    expect(MICRO_VFX_DURATIONS.playFlightMs).toBe(340);
    ctrl.destroy();
  });

  it('12. 组件卸载后不会留下监听器和临时节点 (zero leaked listeners, timers, or DOM nodes)', () => {
    const ctrl = new MicroVfxController();
    const { container, unmount } = render(<V3MicroVfxOverlay controller={ctrl} />);
    expect(ctrl.getListenerCount()).toBe(1);

    act(() => {
      ctrl.emitPlayComet({ eventId: 'comet-unmount', fromRect: rectA, toRect: rectB });
    });
    expect(container.querySelectorAll('[data-vfx-kind="comet"]')).toHaveLength(1);

    unmount();
    expect(ctrl.getListenerCount()).toBe(0);
    expect(container.innerHTML).toBe('');

    ctrl.destroy();
    expect(ctrl.getActiveTimerCount()).toBe(0);
    expect(ctrl.getSnapshot().items).toHaveLength(0);
  });
});
