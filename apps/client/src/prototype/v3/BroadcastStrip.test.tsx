import {act, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, expect, it, vi} from 'vitest';
import {BroadcastStrip, settlementText} from './BroadcastStrip';

afterEach(() => { vi.useRealTimers(); });

it('uses public location and round labels, never raw receipts', () => {
  const battle = {round:1,type:'battle_resolved',message:'shinto',payload:{battlefieldId:'shinto'}};
  const end = {round:1,type:'standard_round_end_resolved',message:'standard-end:1'};
  expect(settlementText([battle,end],new Map([['shinto','新都']]))).toBe('新都战斗结算完成 · 第 1 回合结算完成');
  expect(settlementText([battle],new Map())).toBe('战斗结算完成');
  expect(settlementText([{...end,type:'private_decision'}],new Map())).toBe('');
});

it('keeps the notice readable on hover and keyboard focus, then clears it', () => {
  vi.useFakeTimers();
  const clear = vi.fn();
  render(<BroadcastStrip settlement="新都战斗结算完成" vp={null} defeat={null} shield={null}
    clearSettlement={clear} clearVp={vi.fn()} clearDefeat={vi.fn()} clearShield={vi.fn()}/>);
  const strip = screen.getByRole('status');
  const button = screen.getByRole('button',{name:'关闭结算播报'});
  fireEvent.mouseEnter(strip);
  act(()=>vi.advanceTimersByTime(7000));
  fireEvent.focus(button);
  fireEvent.mouseLeave(strip);
  act(()=>vi.advanceTimersByTime(7000));
  expect(clear).not.toHaveBeenCalled();
  fireEvent.blur(button);
  act(()=>vi.advanceTimersByTime(6200));
  expect(clear).toHaveBeenCalledTimes(1);
  expect(clear).toHaveBeenCalledWith(null);
});
