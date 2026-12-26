import { describe, expect, it } from 'vitest';
import ts from 'typescript';
import { scanSource } from '../../packages/rules/tests/regression/gate-ast-guard';
import { scanAttributeSource } from '../../packages/rules/tests/regression/color-token-attribute-guard';
import { scanEventPrintedRewardSource } from '../../packages/rules/tests/regression/event-printed-reward-guard';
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

describe('color-token attribute manifest differential (independent schema)', () => {
  const name = 'color-token-attribute';
  const source = 'function oldFn(card: Card) { return card.cardFace.attributes.includes("\\u9b54\\u672f"); }';
  // Use the real scanner when constructing both the key and move witness.
  const program = source.replace('\\u9b54\\u672f', '\u9b54\u672f');
  const hit = scanAttributeSource(a,program)[0]!;
  const colorRow = (extra = {}) => ({ file: hit.file, function: hit.function,
    normalizedExpression: hit.normalizedExpression, category: hit.category, status: 'deferred_topic',
    reason:'known deferred topic', count:1, ...extra });
  const check = (before: any[], after: any[], witness = () => false) => compareBaselines(before,after,witness,name);
  it('allows exact removals, count decrease and line churn; freezes debt and requires approval for identity additions or growth', () => {
    const oldRow=colorRow({count:2});
    expect(check([oldRow],[colorRow({baselineLine:900})])).toEqual({errors:[], approvals:[], moves:[]});
    expect(check([oldRow],[])).toEqual({errors:[], approvals:[], moves:[]});
    for (const status of ['printed_identity','deferred_topic','non_card_constant']) {
      const r=colorRow({status});
      for (const [before,after] of [[[],[r]],[[r],[{...r,count:2}]]]) {
        const result=check(before,after);
        const deferred = status === 'deferred_topic';
        expect(result.errors).toHaveLength(deferred ? 1 : 0);
        expect(result.approvals).toHaveLength(deferred ? 0 : 1);
      }
    }
    expect(check([colorRow()],[colorRow({status:'printed_identity'})]).approvals).toHaveLength(1);
    expect(check([colorRow({status:'printed_identity'})],[colorRow()]).errors).toHaveLength(1);
    expect(check([colorRow()],[colorRow({reason:'rewritten debt reason'})]).errors).toHaveLength(1);
    const printed = colorRow({status:'printed_identity'});
    expect(check([printed],[{...printed,reason:'rewritten classification'}]).approvals).toHaveLength(1);
  });
  it('rejects forged status/category, cross-guard schema, duplicates and category transfer', () => {
    for (const malformed of [colorRow({status:'verified_allow'}), colorRow({category:'face-state'}),
      colorRow({count:0}),colorRow({approvedBy:'owner'}),colorRow({status:'fake'}),colorRow({file:'core/not-scanned.ts'}),colorRow({file:'ability/../outside.ts'})]) {
      expect(() => check([], [malformed])).toThrow();
      expect(() => check([malformed], [])).toThrow();
    }
    expect(() => compareBaselines([], [colorRow()])).toThrow();
    expect(() => check([colorRow(), colorRow()], [])).toThrow(/Duplicate/);
    expect(check([colorRow()], [colorRow({category:'raw-attribute-membership'})]).errors).toContainEqual(expect.stringContaining('gate category transfer'));
  });
  it('allows only proven one-to-one relocation without renewed approval; never pools reduced debt', () => {
    const relocated=program.replace('oldFn','newFn');
    const witness=matchWitness((side:string,file:string) => declarationWitness(ts,
      side==='before' ? (file===a ? program : null) : (file===b ? relocated : null),file),
      (side:string,r:ReturnType<typeof colorRow>) => scanAttributeSource(r.file,
        side==='before' ? (r.file===a ? program : '') : (r.file===b ? relocated : '')).filter(h =>
          h.function===r.function && h.category===r.category && h.normalizedExpression===r.normalizedExpression).length);
    for (const status of ['printed_identity','deferred_topic','non_card_constant']) {
      const result=check([colorRow({status})],[colorRow({...next,status})],witness);
      expect(result.errors).toEqual([]); expect(result.approvals).toEqual([]); expect(result.moves).toHaveLength(1);
    }
    expect(check([colorRow()],[colorRow({...next,reason:'rewritten debt'})],witness).errors).toHaveLength(1);
    const printed = colorRow({status:'printed_identity'});
    expect(check([printed],[{...printed,...next,reason:'rewritten identity'}],witness).approvals).toHaveLength(1);
    const changed=check([colorRow()],[colorRow({...next,status:'printed_identity'})],witness);
    expect(changed.approvals).toHaveLength(1); expect(changed.moves).toEqual([]);
    expect(check([colorRow({count:2})],[colorRow(),colorRow(next)],witness).errors).toHaveLength(1);
    expect(check([colorRow()],[colorRow(next)],()=>false).errors).toHaveLength(1);
  });
});

describe('event printed-reward manifest differential (independent schema)',()=>{
  const name='event-printed-reward';
  const source='function oldFn(entry: Event) { return entry.printedReward; }';
  const hit=scanEventPrintedRewardSource(a,source)[0]!;
  const printedRow=(extra={})=>({
    file:hit.file,function:hit.function,normalizedExpression:hit.normalizedExpression,category:hit.category,
    status:'legacy_debt',reason:'reviewed deferred read',count:1,...extra,
  });
  const check=(before:any[],after:any[],witness=()=>false)=>compareBaselines(before,after,witness,name);

  it('allows exact shrink/removal and line churn; never grows or relabels debt without authority',()=>{
    const original=printedRow({file:'match-session.ts',count:2});
    expect(check([original],[{...original,count:1,baselineLine:100}])).toEqual({errors:[],approvals:[],moves:[]});
    expect(check([original],[])).toEqual({errors:[],approvals:[],moves:[]});
    expect(check([],[original]).errors).toHaveLength(1);
    expect(check([original],[{...original,count:3}]).errors).toHaveLength(1);
    expect(check([original],[{...original,reason:'rewritten debt'}]).errors).toHaveLength(1);
    expect(check([original],[{...original,status:'verified_allow'}]).approvals).toHaveLength(1);
  });

  it('requires independent exact-head approval for new/growing/changed verified entries',()=>{
    const verified=printedRow({status:'verified_allow'});
    for(const [before,after] of [[[],[verified]],[[verified],[{...verified,count:2}]],[[verified],[{...verified,reason:'new scope'}]]]){
      const result=check(before,after);
      expect(result.errors).toEqual([]);expect(result.approvals).toHaveLength(1);
    }
    expect(check([verified],[{...verified,status:'legacy_debt'}]).errors).toHaveLength(1);
  });

  it('rejects other policy statuses, self-certification, duplicate keys and non-production paths',()=>{
    for(const bad of [printedRow({status:'legacy_baseline'}),printedRow({status:'printed_identity'}),
      printedRow({category:'face-state'}),printedRow({approvedBy:'self'}),printedRow({count:0}),
      printedRow({file:'../outside.ts'}),printedRow({file:'ability/__tests__/fixture.ts'}),printedRow({file:'core/a.test.ts'})]){
      expect(()=>check([],[bad])).toThrow();
    }
    expect(()=>check([printedRow(),printedRow()],[])).toThrow(/Duplicate/);
    expect(()=>compareBaselines([],[printedRow()])).toThrow();
  });

  it('proves an exact AST and full-declaration one-to-one move, not a same-expression laundering',()=>{
    const from=printedRow(), dest=printedRow({...next});
    const move=source.replace('oldFn','newFn');
    const witness=(destination:string)=>{
      const texts=[{[a]:source},{[b]:destination}];
      return matchWitness((side:string,file:string)=>declarationWitness(ts,texts[side==='before'?0:1]?.[file]??null,file),
        (side:string,r:typeof from)=>scanEventPrintedRewardSource(r.file,texts[side==='before'?0:1]?.[r.file]??'')
          .filter(h=>h.function===r.function&&h.category===r.category&&h.normalizedExpression===r.normalizedExpression).length);
    };
    expect(check([from],[dest],witness(move))).toMatchObject({errors:[],approvals:[],moves:[expect.any(String)]});
    expect(check([from],[dest],witness(move.replace('return','audit(entry); return'))).errors).toHaveLength(1);
    expect(check([from],[{...dest,reason:'changed'}],witness(move)).errors).toHaveLength(1);
  });
});
