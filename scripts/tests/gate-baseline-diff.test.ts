import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { scanSource } from '../../packages/rules/tests/regression/gate-ast-guard';
import { compareBaselines, declarationWitness, matchWitness } from '../testing/gate-baseline-diff.mjs';

const row = (extra = {}) => ({
  file: 'ability/a.ts', function: 'oldFn', normalizedExpression: '! c . faceDown', category: 'face-state',
  status: 'legacy_baseline', reason: 'frozen rule check', count: 1, ...extra,
});
const old = 'function oldFn(c: Card) { return !c.faceDown; }\n';
const moved = 'export function newFn(c: Card) { /* relocation */ return !c.faceDown; }\n';
const a = 'ability/a.ts', b = 'ability/b.ts';
const next = { file: b, function: 'newFn' };
function proof(before: Record<string,string>, after: Record<string,string>) {
  const src = (side:string, file:string) => (side === 'before' ? before : after)[file];
  return matchWitness((side:string, file:string) => declarationWitness(ts, src(side,file) ?? null, file),
    (side:string, r:ReturnType<typeof row>) => scanSource(r.file,src(side,r.file) ?? '').filter(h =>
      h.function === r.function && h.normalizedExpression === r.normalizedExpression && h.category === r.category).length);
}

describe('gate baseline differential (offline, no Git, network, credentials or game runtime)', () => {
  it('allows no change, line churn and removal; never hard-codes a revision or baseline size', () => {
    for (const candidate of [[], [row({ baselineLine: 900 })]]) {
      expect(compareBaselines([row()], candidate)).toEqual({ errors: [], approvals: [], moves: [] });
    }
  });
  it.each(['legacy_debt', 'legacy_baseline'])('rejects any new/increased %s, even with offsetting reductions', status => {
    expect(compareBaselines([row({ status, count: 2 })], [row({ status }), row({ status, ...next })]).errors).toHaveLength(1);
    expect(compareBaselines([row({ status })], [row({ status, count: 2 })]).errors).toHaveLength(1);
  });
  it('does not treat a category or legacy status change as a move', () => {
    expect(compareBaselines([row()], [row({ status: 'legacy_debt' })]).errors).toHaveLength(1);
    expect(compareBaselines([row()], [row({ category: 'red-skill', status:'verified_allow' })], () => true).errors).toContainEqual(expect.stringContaining('gate category transfer'));
  });
  it.each(['legacy_baseline','legacy_debt','verified_allow'])('allows proven 1:1 %s moves, including function renames', status => {
    const result = compareBaselines([row({ status })], [row({ status, ...next, reason:'same check after rename', baselineLine: 500 })], proof({[a]:old},{[b]:moved}));
    expect(result.errors).toEqual([]); expect(result.approvals).toEqual([]);
    expect(result.moves).toEqual([expect.stringContaining('oldFn / face-state')]);
    expect(result.moves[0]).toContain('newFn / face-state');
  });
  it('rejects same-expression laundering, remaining old implementation, pre-existing destination or split moves', () => {
    for (const gate of [proof({[a]:old},{[b]:moved.replace('return','audit(c); return')}),
      proof({[a]:old},{[a]:old,[b]:moved}), proof({[a]:old},{[a]:'let oldFn = c => !c.faceDown;', [b]:moved}), proof({[a]:old,[b]:moved},{[b]:moved})]) {
      expect(compareBaselines([row()], [row(next)], gate).errors).toHaveLength(1);
    }
    expect(compareBaselines([row({count:2})], [row(next)], () => true).errors).toHaveLength(1);
  });
  it('accepts an old forwarding wrapper only after its real expression is gone', () => {
    expect(compareBaselines([row()], [row(next)], proof({[a]:old},{
      [a]:'function oldFn(c:Card) { return newFn(c) }', [b]:moved})).moves).toHaveLength(1);
  });
  it('checks actual nested hits, not a similarly shaped sibling in the same moved outer helper', () => {
    const body = 'function oldFn(c:Card){ const a = () => !c.faceDown; const b = () => !c.faceDown; return a() || b() }';
    const witness = proof({[a]:body}, {[b]:body.replace('oldFn','newFn')});
    const original = row({function:'oldFn.a'});
    expect(compareBaselines([original], [row({...next,function:'newFn.a'})], witness).moves).toHaveLength(1);
    expect(compareBaselines([original], [row({...next,function:'newFn.b'})], witness).errors).toHaveLength(1);
  });
  it('does not let one old row pay for two new sites or guess ambiguous move pairs', () => {
    const two = [row(next),row({...next,file:'ability/c.ts'})];
    expect(compareBaselines([row()], two, () => true).errors).toHaveLength(2);
    expect(compareBaselines(two, [row()], () => true).errors).toHaveLength(1);
  });
  it('requires external approval for verified additions, exact-key promotions and multiplicity increases', () => {
    const verified = row({status:'verified_allow'});
    for (const [base, head] of [[[], [verified]], [[row()], [verified]], [[verified],[{...verified,count:2}]]]) {
      const r = compareBaselines(base,head);
      expect(r.approvals).toHaveLength(1); expect(r.errors).toEqual([]);
      expect(r.approvals[0]).toContain('"reason"'); expect(r.approvals[0]).toContain('"count"');
    }
    expect(compareBaselines([verified],[{...verified,status:'legacy_debt'}]).errors).toHaveLength(1);
  });
  it('refuses self-certification, invalid counts, duplicate identities or untrusted path shapes', () => {
    for (const bad of [{ approvedBy: 'owner' }, { count: 0 }, { count: 0.5 }, { status:'ok' }, {file:'core/../../outside.ts'}]) {
      expect(() => compareBaselines([], [row(bad)])).toThrow();
    }
    expect(() => compareBaselines([row(),row({status:'verified_allow'})], [])).toThrow(/Duplicate/);
  });
  it('proves const arrows but does not infer equality from a function name or changed type/signature', () => {
    const arrow = 'const oldFn = (c: Card) => !c.faceDown;';
    const gate = (dest:string) => proof({[a]:arrow},{[b]:dest})(row(),row(next));
    expect(gate('export const newFn = (c: Card) => !c.faceDown;')).toBe(true);
    expect(gate('export const newFn = (c: Other) => !c.faceDown;')).toBe(false);
  });
});
