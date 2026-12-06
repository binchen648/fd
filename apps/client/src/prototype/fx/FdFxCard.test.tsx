import { act, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FdFxCard, type FdFxCardHandle, type FxCardFront } from './FdFxCard';
import { FdFxButton } from './FdFxButton';
import { FLIP_TOTAL_MS, ACTIVATION_TOTAL_MS } from './card-fx-state';
import { getFxStats } from './fx-runtime';

const SECRET: FxCardFront = {
  name: '秘密卡名',
  typeLabel: '从者技能',
  cost: 2,
  artUrl: '/assets/fd/skills/riding.png',
  text: '秘密文本',
};

function root(container: HTMLElement) {
  return container.querySelector('.fdfx-card') as HTMLElement;
}

describe('FdFxCard', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('swaps face only at the flip midpoint and ends on the requested face', () => {
    const { container, rerender } = render(<FdFxCard front={SECRET} face="front" />);
    expect(root(container).dataset.face).toBe('front');
    rerender(<FdFxCard front={SECRET} face="back" />);
    expect(root(container).dataset.phase).toBe('flip-out');
    expect(root(container).dataset.face).toBe('front');
    act(() => vi.advanceTimersByTime(200));
    expect(root(container).dataset.phase).toBe('flip-in');
    expect(root(container).dataset.face).toBe('back');
    act(() => vi.advanceTimersByTime(FLIP_TOTAL_MS - 200));
    expect(root(container).dataset.phase).toBe('idle');
    expect(screen.queryByText('秘密卡名')).toBeNull();
  });

  it('uses a distinct reveal sequence with shockwave', () => {
    const { container, rerender } = render(<FdFxCard front={SECRET} face="back" faceTransition="reveal" />);
    rerender(<FdFxCard front={SECRET} face="front" faceTransition="reveal" />);
    expect(root(container).dataset.phase).toBe('reveal-out');
    act(() => vi.advanceTimersByTime(280));
    expect(root(container).dataset.phase).toBe('reveal-in');
    act(() => vi.advanceTimersByTime(320));
    expect(root(container).dataset.phase).toBe('reveal-shock');
    expect(container.querySelector('.fdfx-shockwave')).not.toBeNull();
  });

  it('never puts hidden front data into the DOM or accessible name', () => {
    const { container } = render(<FdFxCard front={null} face="front" />);
    expect(root(container).dataset.face).toBe('back');
    expect(container.innerHTML).not.toContain('秘密');
    expect(container.innerHTML).not.toContain('riding.png');
    expect(root(container).getAttribute('aria-label')).toContain('背面朝上');
  });

  it('removes front data instantly (no flip-out) when visibility is lost', () => {
    const { container, rerender } = render(<FdFxCard front={SECRET} face="front" />);
    rerender(<FdFxCard front={null} face="front" />);
    expect(container.innerHTML).not.toContain('秘密');
    expect(root(container).dataset.phase).toBe('idle');
  });

  it('shows the back for staged face-down even for the owner', () => {
    const { container } = render(<FdFxCard front={SECRET} staged="face_down" />);
    expect(root(container).dataset.face).toBe('back');
    expect(screen.getByText('暗置')).toBeTruthy();
  });

  it('disabled cards ignore hover and clicks', () => {
    const onClick = vi.fn();
    const { container } = render(<FdFxCard front={SECRET} disabled onClick={onClick} />);
    const el = root(container);
    fireEvent.pointerEnter(el);
    expect(el.classList.contains('is-hover')).toBe(false);
    fireEvent.click(el);
    fireEvent.keyDown(el, { key: 'Enter' });
    expect(onClick).not.toHaveBeenCalled();
  });

  it('selected persists after pointer leaves', () => {
    const { container } = render(<FdFxCard front={SECRET} selected />);
    const el = root(container);
    fireEvent.pointerEnter(el);
    fireEvent.pointerLeave(el);
    expect(el.classList.contains('is-selected')).toBe(true);
  });

  it('blocks re-trigger during activation and while resolving', () => {
    const ref = createRef<FdFxCardHandle>();
    const blocked = vi.fn();
    const { container, rerender } = render(<FdFxCard ref={ref} front={SECRET} onTriggerBlocked={blocked} />);
    act(() => {
      expect(ref.current!.activate().ok).toBe(true);
      expect(ref.current!.activate().ok).toBe(false);
    });
    expect(root(container).dataset.phase).toBe('charge');
    const seen: string[] = [];
    for (const ms of [260, 200, 240, 320]) {
      seen.push(root(container).dataset.phase!);
      act(() => vi.advanceTimersByTime(ms));
    }
    expect(seen).toEqual(['charge', 'activation', 'impact', 'settle']);
    expect(ACTIVATION_TOTAL_MS).toBe(1020);
    expect(root(container).dataset.phase).toBe('idle');
    rerender(<FdFxCard ref={ref} front={SECRET} resolving onTriggerBlocked={blocked} />);
    act(() => {
      expect(ref.current!.activate().ok).toBe(false);
    });
    expect(blocked).toHaveBeenCalledTimes(2);
  });

  it('rejection interrupts an activation and never shows success visuals', () => {
    const ref = createRef<FdFxCardHandle>();
    const { container } = render(<FdFxCard ref={ref} front={SECRET} />);
    act(() => {
      ref.current!.activate();
    });
    act(() => vi.advanceTimersByTime(100));
    act(() => {
      ref.current!.reject('魔力不足');
    });
    expect(root(container).dataset.phase).toBe('rejected');
    expect(container.querySelector('.fdfx-sparks')).toBeNull();
    expect(screen.getByText('魔力不足')).toBeTruthy();
  });

  it('reduced motion flips instantly', () => {
    const { container, rerender } = render(<FdFxCard front={SECRET} face="front" motion={false} />);
    rerender(<FdFxCard front={SECRET} face="back" motion={false} />);
    expect(root(container).dataset.phase).toBe('idle');
    expect(root(container).dataset.face).toBe('back');
  });

  it('releases all timers and instances on unmount', () => {
    const ref = createRef<FdFxCardHandle>();
    const before = getFxStats();
    const { unmount } = render(<FdFxCard ref={ref} front={SECRET} />);
    act(() => {
      ref.current!.activate();
    });
    expect(getFxStats().activeTimers).toBeGreaterThan(before.activeTimers);
    expect(getFxStats().mountedInstances).toBe(before.mountedInstances + 1);
    unmount();
    expect(getFxStats()).toEqual(before);
  });
});

describe('FdFxButton', () => {
  it('passes clicks to React and blocks them while disabled or pending', () => {
    const onClick = vi.fn();
    const { rerender } = render(<FdFxButton onClick={onClick}>确认</FdFxButton>);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
    rerender(<FdFxButton onClick={onClick} status="pending">确认</FdFxButton>);
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByRole('button').getAttribute('aria-busy')).toBe('true');
    rerender(<FdFxButton onClick={onClick} disabled>确认</FdFxButton>);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('shows pressed state for keyboard and rejected feedback text', () => {
    const { rerender } = render(<FdFxButton>确认</FdFxButton>);
    const btn = screen.getByRole('button');
    fireEvent.keyDown(btn, { key: ' ' });
    expect(btn.classList.contains('is-pressed')).toBe(true);
    fireEvent.keyUp(btn, { key: ' ' });
    expect(btn.classList.contains('is-pressed')).toBe(false);
    rerender(<FdFxButton status="rejected" feedback="魔力不足">确认</FdFxButton>);
    expect(screen.getByRole('status').textContent).toBe('魔力不足');
  });
});
