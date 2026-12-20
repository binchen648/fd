import { afterEach, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import type { MatchRoom, MatchRoomProjection } from '@fd/rules/match-room';
import { soloCue, useSoloPlayback } from './useSoloPlayback';

const projection = (seq: number, id = 'p2') => ({
  seats: [{controller:'ai', playerId:'p2'}, {controller:'human', playerId:'p1'}],
  match: {latestVisualEventSeq:seq, recentVisualEvents:[{seq, kind:'card_played', actorPlayerId:id}]},
}) as unknown as MatchRoomProjection;

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

it('does not announce pending payment, history, private decisions or human plays as an AI commit', () => {
  const frame = {revision:1, action:'confirm_staged_attack', playerId:'p2', before:3};
  expect(soloCue(frame, projection(3))?.confirmed).toBeUndefined();
  expect(soloCue(frame, projection(4, 'p1'))?.confirmed).toBeUndefined();
  expect(soloCue({...frame, action:'choose_target'}, projection(3))).toBeUndefined();
  expect(soloCue({...frame, action:'choose_target'}, projection(4))?.confirmed).toBe('p2');
});

it('paints one commit at a time, suspends hidden tabs and stops on human input even after speed changes', () => {
  vi.useFakeTimers();
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false);
  const stepSoloAi = vi.fn()
    .mockReturnValueOnce({acted:true, playerId:'p2', actionType:'confirm_staged_attack'})
    .mockReturnValue({acted:false, pauseReason:'human_input'});
  const room = {status:'running', stepSoloAi} as unknown as MatchRoom;
  const views = [projection(1), projection(2)];
  const {result, rerender, unmount} = renderHook(({speed}:{speed:0|1}) => {
    const [revision, setRevision] = useState(0);
    return useSoloPlayback(room, views[revision]!, revision, setRevision, speed);
  }, {initialProps:{speed:0 as 0|1}});
  act(() => vi.advanceTimersByTime(100));
  expect(result.current?.confirmed).toBe('p2');
  act(() => vi.advanceTimersByTime(370));
  expect(stepSoloAi).toHaveBeenCalledTimes(1);
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event('visibilitychange'));
  act(() => vi.advanceTimersByTime(5000));
  expect(stepSoloAi).toHaveBeenCalledTimes(1);
  hidden.mockReturnValue(false);
  document.dispatchEvent(new Event('visibilitychange'));
  act(() => vi.advanceTimersByTime(500));
  expect(stepSoloAi).toHaveBeenCalledTimes(1);
  act(() => vi.advanceTimersByTime(150));
  expect(result.current).toBeUndefined();
  rerender({speed:1});
  act(() => vi.advanceTimersByTime(5000));
  expect(stepSoloAi).toHaveBeenCalledTimes(2);
  unmount();
});
