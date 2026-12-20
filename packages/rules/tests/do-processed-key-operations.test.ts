import { describe, expect, it } from 'vitest';
import {
  appendProcessedKey, captureDoProcessedUpdate, cloneDoExecutionState, commitDoExecutionLedger,
  doHasProcessedEvent, processedKeyCount, processedKeysWithPrefix, pruneProcessedRound, someProcessedKeyWithPrefix,
} from '../src/do-incremental-capture';
import type { GameState } from '../src/schema/game';

describe('real array-compatible processed-key adapters', () => {
  it('preserves plain legacy append called twice, membership, order, and short-circuit prefix rules', () => {
    const ids = ['unrelated:p1', 'deploy-location:east:p1', 'deploy-location:west:p1'];
    appendProcessedKey(ids, 'deploy-location:east:p1');
    expect(processedKeyCount(ids)).toBe(4);
    expect(doHasProcessedEvent(ids, 'deploy-location:east:p1')).toBe(true);
    expect(doHasProcessedEvent(undefined, 'anything')).toBe(false);
    expect(processedKeysWithPrefix(ids, 'deploy-location:')).toEqual([
      'deploy-location:east:p1', 'deploy-location:west:p1', 'deploy-location:east:p1',
    ]);
    const tested: string[] = [];
    expect(someProcessedKeyWithPrefix(ids, 'deploy-location:', id => {
      tested.push(id); return id.endsWith(':p1');
    })).toBe(true);
    expect(tested).toEqual(['deploy-location:east:p1']);
  });

  it('returns an independent array using exact old delimiter and order semantics', () => {
    const ids = ['battle:1:remove', 'battle:10:retain', 'battle-power:1:remove', 'before-lose:1:remove',
      'battle-result:1:remove', 'battle-phase:10:remove', 'battle-terminal:11:remove', 'x', 'x', 'battle-terminal:2:retain'];
    const legacyPrefixes = ['battle:1:', 'battle-power:1:', 'battle-result:1:', 'before-lose:1:', 'battle-phase:1', 'battle-terminal:1'];
    const expected = ids.filter(id => !legacyPrefixes.some(prefix => id.startsWith(prefix)));
    expect(expected).toEqual(['battle:10:retain', 'x', 'x', 'battle-terminal:2:retain']);
    const result = pruneProcessedRound(ids, 1);
    expect(result).toEqual(expected);
    expect(result).not.toBe(ids);
    expect(ids).toHaveLength(10);
  });

  it('keeps same old array serialization and isolated native DO index/archival updates', () => {
    const original = { log: [], abilityRuntime: { pack: {}, events: [],
      processedEvents: ['battle:1:remove', 'prior:1', 'prior:1'],
    } } as unknown as GameState;
    const prior = cloneDoExecutionState(original, true)!;
    const candidate = cloneDoExecutionState(prior)!;
    appendProcessedKey(candidate.abilityRuntime!.processedEvents, 'tail:attempt');
    expect(doHasProcessedEvent(prior.abilityRuntime!.processedEvents, 'tail:attempt')).toBe(false);
    expect(doHasProcessedEvent(candidate.abilityRuntime!.processedEvents, 'tail:attempt')).toBe(true);
    expect(captureDoProcessedUpdate(prior.abilityRuntime!.processedEvents, candidate.abilityRuntime!.processedEvents))
      .toEqual([{ kind: 'append', ids: ['tail:attempt'] }]);
    candidate.abilityRuntime!.processedEvents = pruneProcessedRound(candidate.abilityRuntime!.processedEvents, 1);
    expect(doHasProcessedEvent(candidate.abilityRuntime!.processedEvents, 'battle:1:remove')).toBe(false);
    expect(captureDoProcessedUpdate(prior.abilityRuntime!.processedEvents, candidate.abilityRuntime!.processedEvents))
      .toEqual([{ kind: 'replace', ids: ['prior:1', 'prior:1', 'tail:attempt'] }]);
    commitDoExecutionLedger(candidate);
    expect(JSON.stringify(candidate.abilityRuntime!.processedEvents)).toBe('["prior:1","prior:1","tail:attempt"]');
    expect(prior.abilityRuntime!.processedEvents).toEqual(['battle:1:remove', 'prior:1', 'prior:1']);
  });
});
