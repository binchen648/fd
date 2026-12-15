import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { MatchClientState } from '@fd/rules/match-session';
import { BattleCue, TablePower } from './TableFeedback';

type Battle = MatchClientState['battleBreakdowns'][number];
function record(battlefieldId: Battle['battlefieldId']): Battle {
  return { battlefieldId, winnerPlayerIds:['p1'], winnerPlayerId:'p1', tied:false, margin:3, vpReward:1,
    participantBreakdowns:[{playerId:'p1',basePower:5,totalModifier:2,effectivePower:7,modifiers:[]}] };
}
const first = record('miyama_town');
const second = record('shinto');
const cue = (battles:Battle[], speed=1, viewer='p1') =>
  <BattleCue key={viewer} battles={battles} speed={speed} players={new Map([['p1','玩家甲']])} locations={new Map()}/>;

it('silently establishes a baseline and skips remaining battles on request', () => {
  const {rerender} = render(cue([first]));
  expect(screen.queryByRole('status')).toBeNull();
  rerender(cue([first,second]));
  expect(screen.getByRole('status')).toHaveTextContent('玩家甲 5 +2 → 7 · 胜');
  fireEvent.click(screen.getByRole('button',{name:'跳过结算演出'}));
  rerender(cue([first,second]));
  expect(screen.queryByRole('status')).toBeNull();
});

it('advances at playback speed and clears on viewer change and disabled playback', () => {
  vi.useFakeTimers();
  try {
    const {rerender} = render(cue([]));
    rerender(cue([first,second],1.5));
    expect(screen.getByText('miyama_town')).toBeTruthy();
    act(()=>vi.advanceTimersByTime(950));
    expect(screen.getByText('shinto')).toBeTruthy();
    rerender(cue([first,second],1,'p2'));
    expect(screen.queryByRole('status')).toBeNull();
    rerender(cue([first,second,first],0,'p2'));
    rerender(cue([first,second,first],1,'p2'));
    expect(screen.queryByRole('status')).toBeNull();
  } finally { vi.useRealTimers(); }
});

it('shows authoritative power, including zero, without a delta on mount', () => {
  const {rerender} = render(<TablePower value={0}/>);
  expect(screen.getByLabelText('合计威力 0').querySelector('i')).toBeNull();
  rerender(<TablePower value={12}/>);
  expect(screen.getByText('+12')).toBeTruthy();
  rerender(<TablePower value={0}/>);
  expect(screen.getByText('-12')).toBeTruthy();
});
