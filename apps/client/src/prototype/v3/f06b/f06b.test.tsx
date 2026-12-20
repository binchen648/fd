import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';
import {
  buildAttackVisibilitySnapshot,
  classifyAttackCardVisibility,
  detectCardRevealFlips,
  toFxCardFront,
} from './f06b-card-fx-bridge';
import { V3FlippableAttackCard } from './V3FlippableAttackCard';

function makeCard(id: string, name: string, extra: Partial<InspectableCard> = {}): InspectableCard {
  return {
    instanceId: id,
    definitionId: `def:${id}`,
    name,
    cardType: '基础攻击',
    ownerLabel: 'P1',
    visibility: '公开',
    power: 5,
    currentPower: 5,
    cost: 1,
    imageUrl: '/assets/fd/real/basic-attacks/basic-agility-3.png',
    rulesSummaryZh: `${name} 规则说明`,
    ...extra,
  };
}

describe('FD F06-B Card Flip, Reveal & Privacy Bridge', () => {
  it('detects hidden/owner_face_down -> public transitions and never replays when prev snapshot is null', () => {
    const hidden = makeCard('c-opp', '暗置卡', { visibility: '暗置' });
    const ownerFd = makeCard('c-self', '誓约胜利之剑', { visibility: '仅本人' });
    const alreadyPub = makeCard('c-pub', '力量攻击5', { visibility: '公开' });

    const snap1 = buildAttackVisibilitySnapshot(
      [{ attackAreaCardIds: ['c-opp', 'c-self', 'c-pub'] }],
      new Map([
        ['c-opp', hidden],
        ['c-self', ownerFd],
        ['c-pub', alreadyPub],
      ]),
    );

    // Initial mount / reconnect / restore: prev === null -> NEVER replays historical reveals
    expect(detectCardRevealFlips(null, snap1)).toEqual([]);
    expect(snap1.get('c-opp')).toBe('hidden');
    expect(snap1.get('c-self')).toBe('owner_face_down');
    expect(snap1.get('c-pub')).toBe('public');

    // Combat reveal: c-opp and c-self become public
    const snap2 = buildAttackVisibilitySnapshot(
      [{ attackAreaCardIds: ['c-opp', 'c-self', 'c-pub'] }],
      new Map([
        ['c-opp', makeCard('c-opp', '刺穿死棘之枪', { visibility: '公开' })],
        ['c-self', makeCard('c-self', '誓约胜利之剑', { visibility: '公开' })],
        ['c-pub', alreadyPub],
      ]),
    );
    expect(detectCardRevealFlips(snap1, snap2)).toEqual(['c-opp', 'c-self']);
    // Steady-state next tick emits nothing
    expect(detectCardRevealFlips(snap2, snap2)).toEqual([]);
  });

  it('strictly hides opponent face-down card data in DOM/ARIA and plays 3D reveal sequence on flip to public', () => {
    vi.useFakeTimers();
    try {
      const hiddenCard = makeCard('c-secret', '绝密宝具·不可泄露', { visibility: '暗置' });
      expect(toFxCardFront(hiddenCard)).toBeNull();
      expect(classifyAttackCardVisibility(hiddenCard)).toBe('hidden');

      const { container, rerender } = render(
        <V3FlippableAttackCard cardId="c-secret" card={hiddenCard} motion />,
      );

      // Zero leakage of private card name, rules, or art URL
      expect(container.innerHTML).not.toContain('绝密宝具·不可泄露');
      expect(container.innerHTML).not.toContain('basic-agility-3.png');
      expect(container.innerHTML).not.toContain('c-secret');
      const el = container.querySelector('[data-f06b-face="back"]')!;
      expect(el.getAttribute('data-f06b-face')).toBe('back');
      expect(el.getAttribute('aria-label')).toBe('本轮战场出牌：暗置卡');

      // Runtime reveals the card to public
      const revealedCard = makeCard('c-secret', '绝密宝具·已公开', { visibility: '公开', currentPower: 9 });
      rerender(
        <V3FlippableAttackCard cardId="c-secret" card={revealedCard} justRevealed motion />,
      );

      // Enters reveal-out (280ms) -> midpoint swaps to front in reveal-in (320ms) -> reveal-shock (360ms) -> idle
      expect(container.querySelector('[data-card-id="c-secret"]')?.getAttribute('data-f06b-phase')).toBe('reveal-out');
      act(() => {
        vi.advanceTimersByTime(280);
      });
      expect(container.querySelector('[data-card-id="c-secret"]')?.getAttribute('data-f06b-phase')).toBe('reveal-in');
      expect(container.querySelector('[data-card-id="c-secret"]')?.getAttribute('data-f06b-face')).toBe('front');

      act(() => {
        vi.advanceTimersByTime(320);
      });
      expect(container.querySelector('[data-card-id="c-secret"]')?.getAttribute('data-f06b-phase')).toBe('reveal-shock');

      act(() => {
        vi.advanceTimersByTime(360);
      });
      expect(container.querySelector('[data-card-id="c-secret"]')?.getAttribute('data-f06b-phase')).toBe('idle');
      expect(screen.getByLabelText('当前威力 9')).toHaveTextContent(/^9$/);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps owner face-down card inspectable with owner-peek styling and honors reduced motion', () => {
    const onInspect = vi.fn();
    const ownerCard = makeCard('c-own-fd', '无明三段突', { visibility: '仅本人' });

    const { container, rerender } = render(
      <V3FlippableAttackCard cardId="c-own-fd" card={ownerCard} motion={false} onInspect={onInspect} />,
    );

    const btn = screen.getByRole('button', { name: '本轮战场出牌：无明三段突（暗置·仅你可见）' });
    expect(btn.classList.contains('is-owner-peek')).toBe(true);
    fireEvent.click(btn);
    expect(onInspect).toHaveBeenCalledWith(ownerCard);

    // Reduced-motion reveal immediately shows front face without long spin phases
    const pubCard = makeCard('c-own-fd', '无明三段突', { visibility: '公开', currentPower: 8 });
    rerender(
      <V3FlippableAttackCard cardId="c-own-fd" card={pubCard} justRevealed motion={false} onInspect={onInspect} />,
    );
    expect(container.querySelector('[data-card-id="c-own-fd"]')?.getAttribute('data-f06b-face')).toBe('front');
  });

  it.each([
    [undefined, 5, '印刷威力 5', 'normal'],
    [undefined, '10', '印刷威力 10', 'normal'],
    [5, 5, '当前威力 5', 'normal'],
    [12, 5, '当前威力 12', 'up'],
    [0, 5, '当前威力 0', 'down'],
    [3, undefined, '当前威力 3', 'normal'],
  ] as const)('shows current %s over printed %s', (currentPower, power, label, tone) => {
    const card = makeCard('c', '明牌', { currentPower, power });
    render(<V3FlippableAttackCard cardId="c" card={card} motion={false} />);
    const badge = screen.getByLabelText(label);
    expect(badge.textContent).toBe(String(currentPower ?? power));
    expect(badge).toHaveClass('is-' + tone);
  });

  it.each(['暗置', '仅本人', '公开'] as const)('omits hidden or absent power for %s', (visibility) => {
    const values = visibility === '公开' ? { currentPower: undefined, power: undefined } : {};
    const card = makeCard('c', '牌', { visibility, ...values });
    const { container } = render(<V3FlippableAttackCard cardId="c" card={card} motion={false} />);
    expect(container.querySelector('[aria-label*="威力"]')).toBeNull();
  });
});

it('shows current attributes only on the revealed face and clears them on restore', () => {
  const card = makeCard('paint', '迅捷攻击', { printedAttributes:['迅捷'], keywords:['魔术'] });
  const view = render(<V3FlippableAttackCard cardId="paint" card={card} motion={false} />);
  expect(view.container.querySelector('.v3-attribute-badge')?.textContent).toBe('魔术');
  expect(view.container.querySelector('button')?.getAttribute('aria-label')).toContain('当前属性 魔术');
  view.rerender(<V3FlippableAttackCard cardId="paint" card={{...card, visibility:'暗置'}} motion={false} />);
  expect(view.container.innerHTML).not.toContain('魔术');
  view.rerender(<V3FlippableAttackCard cardId="paint" card={makeCard('paint','迅捷攻击')} motion={false} />);
  expect(view.container.querySelector('.v3-attribute-badge')).toBeNull();
  view.unmount();
});
