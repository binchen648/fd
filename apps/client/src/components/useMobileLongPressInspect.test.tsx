import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import {
  MOBILE_LONG_PRESS_MS,
  useMobileLongPressInspect,
} from './useMobileLongPressInspect';

function TestHarness({
  enabled = true,
  onInspect,
  onClickAction,
}: {
  enabled?: boolean;
  onInspect: (id: string) => void;
  onClickAction: () => void;
}) {
  const lp = useMobileLongPressInspect<string>({
    enabled,
    onInspect,
  });

  return (
    <button
      type="button"
      data-testid="card-target"
      onPointerDown={(e) => lp.handlePointerDown(e, 'card-1')}
      onPointerMove={lp.handlePointerMove}
      onPointerUp={lp.handlePointerUp}
      onPointerCancel={lp.handlePointerCancel}
      onClick={() => {
        if (lp.consumeSuppressedClick()) return;
        onClickAction();
      }}
    >
      Card 1
    </button>
  );
}

afterEach(() => {
  vi.useRealTimers();
});

function firePointer(
  target: Element,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  init: { pointerId?: number; pointerType?: string; clientX?: number; clientY?: number; button?: number } = {},
) {
  const evt = new MouseEvent(type, {
    bubbles: true,
    cancelable: true,
    clientX: init.clientX ?? 0,
    clientY: init.clientY ?? 0,
    button: init.button ?? 0,
  });
  Object.defineProperty(evt, 'pointerId', { value: init.pointerId ?? 1 });
  Object.defineProperty(evt, 'pointerType', { value: init.pointerType ?? 'touch' });
  fireEvent(target, evt);
}

describe('useMobileLongPressInspect (P1)', () => {
  it('fires onInspect after 450ms and suppresses the trailing click once, then allows a new tap immediately', () => {
    vi.useFakeTimers();
    const onInspect = vi.fn();
    const onClickAction = vi.fn();
    render(<TestHarness onInspect={onInspect} onClickAction={onClickAction} />);
    const btn = screen.getByTestId('card-target');

    firePointer(btn, 'pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 100 });
    act(() => {
      vi.advanceTimersByTime(MOBILE_LONG_PRESS_MS - 10);
    });
    expect(onInspect).not.toHaveBeenCalled();

    act(() => {
      vi.advanceTimersByTime(20);
    });
    expect(onInspect).toHaveBeenCalledTimes(1);
    expect(onInspect).toHaveBeenCalledWith('card-1');

    // Trailing pointerup + synthesized click MUST be suppressed
    firePointer(btn, 'pointerup', { pointerId: 1, pointerType: 'touch' });
    fireEvent.click(btn);
    expect(onClickAction).not.toHaveBeenCalled();

    // Subsequent normal click works again
    firePointer(btn, 'pointerdown', { pointerId: 2, pointerType: 'touch', clientX: 100, clientY: 100 });
    firePointer(btn, 'pointerup', { pointerId: 2, pointerType: 'touch' });
    fireEvent.click(btn);
    expect(onClickAction).toHaveBeenCalledTimes(1);

    // Even if a long-press did NOT synthesize a trailing click (e.g. backdrop covered card),
    // a brand-new pointerdown clears the suppression so the next tap is NOT swallowed.
    firePointer(btn, 'pointerdown', { pointerId: 3, pointerType: 'touch', clientX: 100, clientY: 100 });
    act(() => vi.advanceTimersByTime(MOBILE_LONG_PRESS_MS + 20));
    expect(onInspect).toHaveBeenCalledTimes(2);
    firePointer(btn, 'pointerup', { pointerId: 3, pointerType: 'touch' });
    // No click synthesized here; immediately start a new tap:
    firePointer(btn, 'pointerdown', { pointerId: 4, pointerType: 'touch', clientX: 100, clientY: 100 });
    firePointer(btn, 'pointerup', { pointerId: 4, pointerType: 'touch' });
    fireEvent.click(btn);
    expect(onClickAction).toHaveBeenCalledTimes(2);

    // Even if the user holds the finger down for 2000ms (well past 450ms) before releasing,
    // click suppression remains bound to the gesture and MUST still suppress the trailing click.
    firePointer(btn, 'pointerdown', { pointerId: 5, pointerType: 'touch', clientX: 100, clientY: 100 });
    act(() => vi.advanceTimersByTime(2000));
    expect(onInspect).toHaveBeenCalledTimes(3);
    firePointer(btn, 'pointerup', { pointerId: 5, pointerType: 'touch' });
    fireEvent.click(btn);
    expect(onClickAction).toHaveBeenCalledTimes(2);
  });

  it('cancels long-press on >10px pointer move, multi-touch, pointercancel, scroll, and resize', () => {
    vi.useFakeTimers();
    const onInspect = vi.fn();
    const onClickAction = vi.fn();
    render(<TestHarness onInspect={onInspect} onClickAction={onClickAction} />);
    const btn = screen.getByTestId('card-target');

    // 1. Move > 10px cancels
    firePointer(btn, 'pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 100 });
    firePointer(btn, 'pointermove', { pointerId: 1, pointerType: 'touch', clientX: 115, clientY: 100 });
    act(() => vi.advanceTimersByTime(600));
    expect(onInspect).not.toHaveBeenCalled();
    firePointer(btn, 'pointerup', { pointerId: 1, pointerType: 'touch' });

    // 2. Multi-touch (2nd finger) cancels
    firePointer(btn, 'pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 100 });
    firePointer(btn, 'pointerdown', { pointerId: 2, pointerType: 'touch', clientX: 140, clientY: 100 });
    act(() => vi.advanceTimersByTime(600));
    expect(onInspect).not.toHaveBeenCalled();
    firePointer(btn, 'pointerup', { pointerId: 1, pointerType: 'touch' });
    firePointer(btn, 'pointerup', { pointerId: 2, pointerType: 'touch' });

    // 3. pointercancel cancels
    firePointer(btn, 'pointerdown', { pointerId: 3, pointerType: 'touch', clientX: 100, clientY: 100 });
    firePointer(btn, 'pointercancel', { pointerId: 3, pointerType: 'touch' });
    act(() => vi.advanceTimersByTime(600));
    expect(onInspect).not.toHaveBeenCalled();

    // 4. window scroll cancels
    firePointer(btn, 'pointerdown', { pointerId: 4, pointerType: 'touch', clientX: 100, clientY: 100 });
    fireEvent.scroll(window);
    act(() => vi.advanceTimersByTime(600));
    expect(onInspect).not.toHaveBeenCalled();

    // 5. window resize / rotation cancels
    firePointer(btn, 'pointerdown', { pointerId: 5, pointerType: 'touch', clientX: 100, clientY: 100 });
    fireEvent(window, new Event('resize'));
    act(() => vi.advanceTimersByTime(600));
    expect(onInspect).not.toHaveBeenCalled();
  });

  it('is completely inactive when enabled is false (desktop)', () => {
    vi.useFakeTimers();
    const onInspect = vi.fn();
    const onClickAction = vi.fn();
    render(<TestHarness enabled={false} onInspect={onInspect} onClickAction={onClickAction} />);
    const btn = screen.getByTestId('card-target');

    firePointer(btn, 'pointerdown', { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 100, clientY: 100 });
    act(() => vi.advanceTimersByTime(600));
    expect(onInspect).not.toHaveBeenCalled();
    fireEvent.click(btn);
    expect(onClickAction).toHaveBeenCalledTimes(1);
  });
});
