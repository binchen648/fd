import type { MatchClientState } from '@fd/rules/match-session';
import { JournalTicker } from '../f06a/JournalTicker';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { resolveGrailCeremony, type GrailSeatInfo } from './grail-victory';
import { V3GrailReplayButton, V3GrailVictoryOverlay } from './V3GrailVictoryOverlay';

const seats: GrailSeatInfo[] = [
  { id: 'p1', name: '你', masterName: '丹·布拉克莫尔', servantName: '尼禄', servantRevealed: true, isSelf: true, servantImageUrl: '/s1.png' },
  { id: 'p2', name: '玩家 2', masterName: '卫宫切嗣', servantName: '真名保密', servantRevealed: false, isSelf: false, masterImageUrl: '/m2.png' },
  { id: 'p3', name: '玩家 3', masterName: '远坂时臣', servantName: '吉尔伽美什', servantRevealed: true, isSelf: false },
];
const ranking = [
  { playerId: 'p2', seat: 2, vp: 31, rank: 1 },
  { playerId: 'p1', seat: 1, vp: 28, rank: 2 },
  { playerId: 'p3', seat: 3, vp: 10, rank: 3 },
];

describe('Grail victory ceremony resolver', () => {
  it('returns null while the match is still running', () => {
    expect(resolveGrailCeremony({ outcome: undefined, seats })).toBeNull();
    expect(resolveGrailCeremony({ outcome: { kind: 'something_else' }, seats })).toBeNull();
  });

  it('names the single winner, uses the authoritative outcome (not VP guessing) and never leaks an unrevealed Servant', () => {
    // p1 wins by an authoritative Morgan-style ending although p2 has more VP.
    const c = resolveGrailCeremony({
      outcome: { kind: 'winner', round: 9, winnerPlayerId: 'p1', tiedTopPlayerIds: [], reason: 'morgan_ideal' },
      finalRanking: ranking,
      seats,
      viewerId: 'p1',
    })!;
    expect(c.kind).toBe('winner');
    expect(c.winners.map((w) => w.playerId)).toEqual(['p1']);
    expect(c.headlineZh).toBe('圣杯归属 · 你 捧杯');
    expect(c.reasonZh).toContain('第 9 回合');
    expect(c.reasonZh).toContain('理想乡');
    expect(c.viewerWon).toBe(true);

    const hidden = resolveGrailCeremony({
      outcome: { kind: 'winner', round: 11, winnerPlayerId: 'p2', tiedTopPlayerIds: [], reason: 'highest_vp' },
      finalRanking: ranking,
      seats,
      viewerId: 'p1',
    })!;
    expect(hidden.winners[0]!.servantName).toBeUndefined();
    expect(hidden.winners[0]!.imageUrl).toBe('/m2.png');
    expect(hidden.viewerWon).toBe(false);
    expect(hidden.standings.map((s) => [s.playerId, s.isWinner])).toEqual([['p2', true], ['p1', false], ['p3', false]]);
  });

  it('supports co-winners and grail overflow', () => {
    const co = resolveGrailCeremony({
      outcome: { kind: 'co_winners', round: 10, winnerPlayerIds: ['p1', 'p3'], reason: 'iliya_heavens_cup' },
      finalRanking: ranking,
      seats,
    })!;
    expect(co.winners.map((w) => w.playerId)).toEqual(['p1', 'p3']);
    expect(co.headlineZh).toBe('圣杯共鸣 · 你、玩家 3 共同捧杯');

    const overflow = resolveGrailCeremony({
      outcome: { kind: 'grail_overflow', round: 11, tiedTopPlayerIds: ['p1', 'p2'], reason: 'unresolved_tie' },
      finalRanking: ranking,
      seats,
    })!;
    expect(overflow.kind).toBe('grail_overflow');
    expect(overflow.winners).toHaveLength(0);
    expect(overflow.headlineZh).toBe('圣杯溢出 · 无人捧杯');
    expect(overflow.tiedTopLabels).toEqual(['你', '玩家 2']);
  });
});

describe('V3GrailVictoryOverlay', () => {
  const winner = resolveGrailCeremony({
    outcome: { kind: 'winner', round: 11, winnerPlayerId: 'p1', tiedTopPlayerIds: [], reason: 'highest_vp' },
    finalRanking: ranking,
    seats,
    viewerId: 'p1',
  })!;

  it('announces the winner, lists standings, closes via button and Esc, and honours reduced motion', () => {
    const onClose = vi.fn();
    const { container } = render(<V3GrailVictoryOverlay ceremony={winner} reduceMotion onClose={onClose} />);
    const root = container.querySelector('[data-grail-ceremony="winner"]')!;
    expect(root.getAttribute('data-motion')).toBe('off');
    expect(screen.getByRole('heading', { name: '圣杯归属 · 你 捧杯' })).toBeTruthy();
    expect(screen.getByText('你捧起了圣杯！')).toBeTruthy();
    expect(screen.getByText('丹·布拉克莫尔 · 尼禄')).toBeTruthy();
    expect(screen.getByRole('list', { name: '终局排名' }).querySelectorAll('li')).toHaveLength(3);
    // The viewer's own label is already "你": no duplicated "·你" marker.
    expect(container.querySelector('.v3-grail__you')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: '查看终局牌桌' }));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('never renders an unrevealed Servant name or image anywhere in the DOM', () => {
    const leaky: GrailSeatInfo[] = [
      { id: 'a', name: '玩家 A', masterName: '御主甲', servantName: '绝密真名甲', servantRevealed: false, isSelf: false, servantImageUrl: '/secret-servant.png', masterImageUrl: '/master-a.png' },
      { id: 'b', name: '你', masterName: '御主乙', servantName: '公开从者乙', servantRevealed: true, isSelf: true },
    ];
    const ceremony = resolveGrailCeremony({
      outcome: { kind: 'winner', round: 11, winnerPlayerId: 'a', tiedTopPlayerIds: [], reason: 'highest_vp' },
      finalRanking: [{ playerId: 'a', seat: 1, vp: 30, rank: 1 }, { playerId: 'b', seat: 2, vp: 20, rank: 2 }],
      seats: leaky,
    })!;
    const { container } = render(<V3GrailVictoryOverlay ceremony={ceremony} onClose={() => {}} />);
    const html = container.innerHTML;
    expect(html).not.toContain('绝密真名甲');
    expect(html).not.toContain('secret-servant.png');
    expect(html).toContain('master-a.png');
  });

  it('does not re-steal focus when the parent re-renders with a new onClose', () => {
    const { rerender } = render(<V3GrailVictoryOverlay ceremony={winner} onClose={() => {}} />);
    const close = screen.getByRole('button', { name: '查看终局牌桌' });
    expect(document.activeElement).toBe(close);
    (document.activeElement as HTMLElement).blur();
    rerender(<V3GrailVictoryOverlay ceremony={winner} onClose={() => {}} />);
    expect(document.activeElement).not.toBe(close);
  });

  it('renders the overflow variant without a winner card and offers a replay entry', () => {
    const overflow = resolveGrailCeremony({
      outcome: { kind: 'grail_overflow', round: 11, tiedTopPlayerIds: ['p1', 'p2'], reason: 'unresolved_tie' },
      finalRanking: ranking,
      seats,
    })!;
    const { container } = render(<V3GrailVictoryOverlay ceremony={overflow} onClose={() => {}} />);
    expect(container.querySelector('.v3-grail.is-overflow')).toBeTruthy();
    expect(container.querySelector('.v3-grail__winner')).toBeNull();
    expect(screen.getByText(/顶端并列：你、玩家 2/)).toBeTruthy();

    const onOpen = vi.fn();
    render(<V3GrailReplayButton ceremony={winner} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole('button', { name: /查看捧杯/ }));
    expect(onOpen).toHaveBeenCalledTimes(1);
  });
});

it('skips directly to the result without closing it and respects zero speed', () => {
  const ceremony = resolveGrailCeremony({
    outcome: { kind: 'winner', round: 11, winnerPlayerId: 'p1', reason: 'highest_vp' },
    finalRanking: ranking, seats,
  })!;
  const onClose = vi.fn();
  const { unmount } = render(<V3GrailVictoryOverlay ceremony={ceremony} onClose={onClose} />);
  fireEvent.click(screen.getByRole('button', { name: '跳过动画' }));
  expect(screen.getByRole('dialog').getAttribute('data-motion')).toBe('off');
  expect(document.activeElement).toBe(screen.getByRole('button', { name: '查看终局牌桌' }));
  expect(onClose).not.toHaveBeenCalled();
  unmount();
  render(<V3GrailVictoryOverlay ceremony={ceremony} speed={0} onClose={onClose} />);
  expect(screen.queryByRole('button', { name: '跳过动画' })).toBeNull();
  expect(screen.getByRole('dialog').getAttribute('aria-modal')).toBe('true');
});

it.each([
  ['saber_excalibur', '誓约胜利之剑'],
  ['alien_fantasy_tree', '空想树'],
  ['miyama_tiebreak', '深山町'],
  ['highest_vp', '战果最高'],
])('announces %s in the spectator view without marking a viewer win', (reason, label) => {
  const result = resolveGrailCeremony({
    seats: seats.map(seat => ({ ...seat, isSelf: false })), finalRanking: ranking,
    outcome: { kind: 'winner', winnerPlayerId: 'p3', reason, round: 11 },
  })!;
  expect(result.reasonZh).toContain(label);
  expect(result.winners[0]?.playerId).toBe('p3');
  expect(result.viewerWon).toBe(false);
});

it('keeps every surviving co-winner even when scores differ', () => {
  const all = Array.from({ length: 7 }, (_, i) => ({
    id: 'p' + i, name: '玩家' + i, masterName: '御主' + i, isSelf: false,
  }));
  const ceremony = resolveGrailCeremony({
    seats: all, outcome: { kind: 'co_winners', reason: 'iliya_heavens_cup',
      winnerPlayerIds: all.map(s => s.id), round: 11 },
    finalRanking: all.map((s, i) => ({ playerId: s.id, vp: i, seat: i + 1, rank: 1 })),
  })!;
  const { container } = render(<V3GrailVictoryOverlay ceremony={ceremony} onClose={() => {}} />);
  expect(container.querySelectorAll('[data-winner-id]')).toHaveLength(7);
  expect(container.querySelectorAll('li.is-winner')).toHaveLength(7);
});

it('does not replay an ended baseline or restore, and rearms on rollback', () => {
  const done = vi.fn();
  const draw = (revision: number, ended: boolean, types: string[]) => {
    const match = {
      view: { revision }, round: 11,
      logs: types.map((type, i) => ({ id: 'log:' + i, type })),
      outcome: ended ? { kind: 'winner', reason: 'highest_vp', winnerPlayerId: 'p1' } : undefined,
    } as MatchClientState;
    return <JournalTicker rows={[]} match={match} speed={0} onFinalPresentation={done} />;
  };
  const { rerender } = render(draw(2, true, ['session_start', 'final_scoring']));
  rerender(draw(1, false, ['session_start']));
  rerender(draw(2, true, ['session_start', 'replay_restored']));
  expect(done.mock.calls).toEqual([['replay'], ['replay']]);
  done.mockClear();
  rerender(draw(1, false, ['session_start']));
  rerender(draw(2, true, ['session_start', 'final_scoring']));
  rerender(draw(2, true, ['session_start', 'final_scoring']));
  expect(done.mock.calls).toEqual([['play']]);
});
