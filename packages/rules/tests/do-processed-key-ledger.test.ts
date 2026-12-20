import { describe, expect, it } from 'vitest';
import { DoProcessedKeyLedger, reconstructDoProcessedKeys, type DoProcessedKeyOp } from '../src/do-processed-key-ledger';

describe('isolated DO processed-key ledger', () => {
  it('preserves legacy chronological multiplicity and exact round cleanup semantics', () => {
    const ledger = new DoProcessedKeyLedger();
    const first = ledger.fork();
    const ids = ['battle:1:miyama', 'battle:10:keep', 'battle-phase:10:legacy-match',
      'battle-terminal:11:legacy-match', 'morgan-avalon-seal:x', 'duplicate', 'duplicate', '🙂:key'];
    for (const id of ids) first.append(id);
    first.pruneRound(1);
    first.append('battle:1:miyama');
    first.append('morgan-avalon-seal:y');
    first.append('morgan-avalon-seal:x');
    const archived = first.archiveOps();
    first.publishAfterDurableCommit();

    const expected = ['battle:10:keep', 'morgan-avalon-seal:x', 'duplicate', 'duplicate', '🙂:key',
      'battle:1:miyama', 'morgan-avalon-seal:y', 'morgan-avalon-seal:x'];
    expect(ledger.read().materializeForColdValidation()).toEqual(expected);
    expect(ledger.read().activeCount).toBe(expected.length);
    expect(ledger.read().byPrefix('morgan-avalon-seal:')).toEqual(expected.filter(id => id.startsWith('morgan-avalon-seal:')));
    expect(ledger.read().has('battle-phase:10:legacy-match')).toBe(false);
    expect(reconstructDoProcessedKeys([archived]).read().materializeForColdValidation()).toEqual(expected);
  });

  it('forks without touching the prefix, prunes a subtree, and isolates failed or stale publication', () => {
    const ledger = new DoProcessedKeyLedger();
    const genesis = ledger.fork();
    for (let i = 0; i < 10020; i++) genesis.append('other:' + i);
    for (let i = 0; i < 10000; i++) genesis.append('battle:7:old:' + i);
    genesis.publishAfterDurableCommit();
    const prior = ledger.read();
    const before = ledger.diagnostics().nodeWrites;
    const rejected = ledger.fork();
    const stale = ledger.fork();
    expect(ledger.diagnostics().nodeWrites).toBe(before);
    rejected.pruneRound(7);
    expect(rejected.reader.has('battle:7:old:99')).toBe(false);
    rejected.discard();
    expect(() => rejected.publishAfterDurableCommit()).toThrow(/Closed/);
    expect(prior.activeCount).toBe(20020);
    const next = ledger.fork();
    next.pruneRound(7);
    next.append('next:accepted');
    expect(next.archiveOps()).toEqual([
      { kind: 'prune_round_processed_ids', round: 7 },
      { kind: 'append_processed_id', id: 'next:accepted' },
    ] satisfies DoProcessedKeyOp[]);
    next.publishAfterDurableCommit();
    expect(() => stale.publishAfterDurableCommit()).toThrow(/Stale/);
    expect(prior.has('battle:7:old:99')).toBe(true);
    expect(ledger.read().has('battle:7:old:99')).toBe(false);
    expect(ledger.read().activeCount).toBe(10021);
    expect(ledger.diagnostics().nodeWrites - before).toBeLessThan(40);
  });

  it.each([
    null, { kind: 'append_processed_id' }, { kind: 'append_processed_id', id: '' },
    { kind: 'prune_round_processed_ids', round: 0 },
    { kind: 'prune_round_processed_ids', round: '7' },
    { kind: 'replace', ids: [] },
    { kind: 'append_processed_id', id: 'id', extra: true },
  ])('rejects invalid cold op %j', value => {
    expect(() => reconstructDoProcessedKeys([[{ kind: 'append_processed_id', id: 'valid' }, value]])).toThrow(/Invalid durable/);
  });
});
