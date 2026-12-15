import { expect, it } from 'vitest';
import { restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';

it('preserves the authoritative starting denominator across live draws, signed restore and checkpoint rollback', () => {
  const session = createPostOpeningSession({seed:20260904,humanPlayerIds:humans});
  const id='p1';
  const read=(s:typeof session)=>s.getPlayerView(id).players.find(p=>p.id===id)!;
  const before=read(session);
  expect(before.initialDeckSize).toEqual(expect.any(Number));
  const start=session.getClientProjection(id).replay.find(e=>e.label==='game start')!;
  expect(start).toBeDefined();

  // Exercise the native hand-fill path with room to draw a physical card.
  const hand=session.state.cards.find(c=>c.ownerPlayerId===id && c.zone==='hand');
  expect(hand).toBeDefined();
  hand!.zone='discard';
  const native=session as unknown as {drawToHandLimit(s:typeof session.state,owner:string):boolean};
  expect(native.drawToHandLimit(session.state,id)).toBe(false);
  const after=read(session);
  expect(after.deckCount).toBe(before.deckCount-1);
  expect(after.initialDeckSize).toBe(before.initialDeckSize);

  const durable=JSON.parse(JSON.stringify(session.serializeSession()));
  const restored=restoreMatchSession(durable);
  expect(read(restored)).toMatchObject({deckCount:after.deckCount,initialDeckSize:before.initialDeckSize});
  expect(restored.restoreToCheckpoint(start.id)).toBe(true);
  expect(read(restored).initialDeckSize).toBe(before.initialDeckSize);
});
