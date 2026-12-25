import { describe, expect, it } from 'vitest';
import { actionTurnProgress, currentRoundMovementLogs, extraAttackPlayAllowance, initializeActionTurns, modeState, writeActionTurn } from '../../src/ability/round-ledgers';
import { actionTurnProgress as legacyProgress, initializeActionTurns as legacyInitialize } from '../../src/ability/interpreter';
import type { GameState } from '../../src/schema/game';
import type { ActionTurnProgress } from '../../src/ability/types';

function state(): GameState {
  return { round: { roundNumber: 2 }, log: [] } as unknown as GameState;
}

describe('round ledger relocation: existing storage and query semantics', () => {
  it('preserves absent carrier, undefined progress, and compatibility exports', () => {
    const s = state();
    expect(legacyInitialize).toBe(initializeActionTurns);
    expect(legacyProgress).toBe(actionTurnProgress);
    expect(actionTurnProgress(s, 'a')).toBeUndefined();
    expect(modeState(s)).toEqual({});
    expect(modeState(s)).toBe(modeState(s));
    expect(extraAttackPlayAllowance(s, 'a')).toBe(0);
  });

  it('replaces only the action ledger on initialization, copies reads, and writes per player in place', () => {
    const s = state();
    const carrier = modeState(s);
    carrier.extraAttackPlaysThisRound = { a: 2 };
    carrier.unrelated = { retained: true };
    initializeActionTurns(s);
    expect(carrier.actionTurns).toEqual({ version: 1, round: 2, byPlayer: {} });
    expect(actionTurnProgress(s, 'a')).toEqual({ movement: 'pending', regularPlay: 'pending' });
    const progress: ActionTurnProgress = { movement: 'moved', regularPlay: 'complete' };
    writeActionTurn(s, 'a', progress);
    expect(carrier.actionTurns.byPlayer.a).toBe(progress);
    expect(actionTurnProgress(s, 'a')).toEqual(progress);
    expect(actionTurnProgress(s, 'a')).not.toBe(progress);
    writeActionTurn(s, 'b', { movement: 'skipped', regularPlay: 'pending' });
    expect(Object.keys(carrier.actionTurns.byPlayer)).toEqual(['a', 'b']);
    const existing = carrier.actionTurns;
    s.round.roundNumber++;
    expect(actionTurnProgress(s, 'a')).toEqual({ movement: 'pending', regularPlay: 'pending' });
    expect(existing.round).toBe(2);
    writeActionTurn(s, 'b', progress);
    expect(carrier.actionTurns).toBe(existing);
    expect(existing).toEqual({ version: 1, round: 3, byPlayer: { b: progress } });
    expect(carrier.unrelated).toEqual({ retained: true });
    expect(extraAttackPlayAllowance(s, 'a')).toBe(2);
    initializeActionTurns(s);
    expect(carrier.actionTurns).not.toBe(existing);
    expect(carrier.actionTurns).toEqual({ version: 1, round: 3, byPlayer: {} });
    expect(carrier.unrelated).toEqual({ retained: true });
  });

  it('preserves zero and nonpositive/noninteger allowance filtering without changing the ledger', () => {
    const s = state();
    const allowances = { a: 0, b: -1, c: 1.5, d: '2', e: 3 };
    modeState(s).extraAttackPlaysThisRound = allowances;
    for (const id of ['a', 'b', 'c', 'd', 'missing']) expect(extraAttackPlayAllowance(s, id)).toBe(0);
    expect(extraAttackPlayAllowance(s, 'e')).toBe(3);
    expect(modeState(s).extraAttackPlaysThisRound).toBe(allowances);
  });

  it('reads movement logs in order, distinguishing legacy unbounded logs and real moves', () => {
    const s = state();
    const move = (playerId: string, to: string, extra: Record<string, unknown> = {}) =>
      ({ type: 'movement', message: 'move', payload: { playerId, to, ...extra } });
    s.log = [move('old', 'x', { movementKind: 'normal', from: 'y' })];
    expect(currentRoundMovementLogs(s)).toEqual([{ playerId: 'old', to: 'x' }]);
    expect(currentRoundMovementLogs(s, true)).toEqual([]);
    s.log.push({ type: 'phase_transition', message: 'cleanup -> round_start' },
      move('wrongRound', 'x', { roundNumber: 1, movementKind: 'normal', from: 'y' }),
      move('a', 'x', { movementKind: 'normal', from: 'y' }),
      move('b', 'y', { roundNumber: 2, movementKind: 'effect', from: 'x' }),
      move('a', 'x', { movementKind: 'normal', from: 'x' }),
      move('c', 'x', { movementKind: 'deploy' }),
      { type: 'movement', message: 'empty' });
    const before = structuredClone(s.log);
    expect(currentRoundMovementLogs(s)).toEqual([{ playerId: 'a', to: 'x' }, { playerId: 'b', to: 'y' }, { playerId: 'a', to: 'x' }, { playerId: 'c', to: 'x' }]);
    expect(currentRoundMovementLogs(s, true)).toEqual([{ playerId: 'a', to: 'x' }, { playerId: 'b', to: 'y' }]);
    expect(s.log).toEqual(before);
  });
});
