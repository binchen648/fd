import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  compareAttributeGuard,
  scanAbilityAttributeRuntime,
  scanAttributeSource,
  type AttrBaselineEntry,
  type AttrGuardCategory,
} from './color-token-attribute-guard';

const root = fileURLToPath(new URL('../../src/', import.meta.url));
const baselineUrl = new URL('./color-token-attribute-guard-baseline.json', import.meta.url);
const scan = (code: string) => scanAttributeSource('ability/example.ts', code);
const exprs = (code: string, category: AttrGuardCategory) =>
  scan(code)
    .filter((f) => f.category === category)
    .map((f) => f.normalizedExpression);

describe('color-token TypeScript AST attribute guard', () => {
  it('catches multi-line, Unicode-escaped, aliased, and literal-free attribute predicates without inline comment exemptions', () => {
    const input = `
      function multiLineCheck(s: any, c: any, attrVar: string) {
        // color-token-exempt: inline comment must NOT bypass AST guard
        const multiline = getEffectiveCardAttributes(
          s,
          c.instanceId
        ).includes('\\u9b54\\u672f');
        const unicodeEq = c.tag === '\\u5b9d\\u5177';
        const aliased = '特殊';
        const aliasHit = c.attrs.includes(aliased);
        const literalFree = getEffectiveCardAttributes(s, c.instanceId).includes(attrVar);
        return multiline || unicodeEq || aliasHit || literalFree;
      }
    `;
    expect(exprs(input, 'hardcoded-attribute-predicate')).toEqual([
      "getEffectiveCardAttributes ( s , c . instanceId ) . includes ( '\\u9b54\\u672f' )",
      "c . tag === '\\u5b9d\\u5177'",
      'c . attrs . includes ( aliased )',
    ]);
    expect(exprs(input, 'raw-attribute-membership')).toEqual([
      'getEffectiveCardAttributes ( s , c . instanceId ) . includes ( attrVar )',
    ]);
  });

  it('allows shared color-token helpers without false positives', () => {
    const safe = `
      function safeCheck(s: any, srcId: string, c: any, attrVar: string) {
        return cardMatchesSourceAttribute(s, srcId, getEffectiveCardAttributes(s, c.instanceId), '魔术')
          || sameColorTokenAttribute(attrVar, effectiveSourceAttribute(s, srcId, '力量'));
      }
    `;
    expect(scan(safe)).toEqual([]);
  });

  it('reports three-part Chinese diagnostics and rejects duplicate/stale baseline entries', () => {
    const found = scan(`function demo(c: any) { return c.attr === '力量'; }`);
    const diag = compareAttributeGuard(found, []);
    expect(diag).toHaveLength(1);
    const lines = diag[0]!.split('\n');
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe('位置：packages/rules/src/ability/example.ts:1 / demo');
    expect(lines[1]).toContain('原因：绕过【颜色】标记动态属性门禁的未登记属性判断');
    expect(lines[2]).toMatch(/^替代：请改用共享入口/);

    const { line: _line, ...identity } = found[0]!;
    const entry: AttrBaselineEntry = { ...identity, count: 1, status: 'printed_identity', reason: '印刷身份校验' };
    expect(compareAttributeGuard(found, [entry])).toEqual([]);
    expect(compareAttributeGuard(found, [entry, entry])[0]).toContain('白名单重复登记');
    expect(compareAttributeGuard([], [entry])[0]).toContain('过期白名单');
  });


  it('resolves module, block and enclosing-function aliases without conflating shadowed names', () => {
    const input = `
      const key = '力量';
      const unused = '特殊';
      function moduleAlias(attrs: string[]) { return attrs.includes(key); }
      function nested(attrs: string[]) {
        const alias = key;
        function checked() { return attrs.includes(alias); }
        return checked();
      }
      function shadow(attrs: string[], key: string) { return attrs.includes(key); }
      function block(attrs: string[]) {
        { const key = 'unrelated'; attrs.includes(key); }
        return attrs.includes(key);
      }
    `;
    expect(scan(input).map(x => x.function)).toEqual(['moduleAlias','nested.checked','block']);
  });

  it('tracks real raw attribute collection aliases, not variable names or arbitrary comments', () => {
    const input = `
      function f(s: any, attr: string) {
        const attrs = getEffectiveCardAttributes(s, 'id');
        const next = attrs;
        const ordinary = ['other'];
        const a = attrs.includes(attr);
        const b = next.includes(/* sameColorTokenAttribute */ attr);
        const c = getEffectiveCardAttributes(s, 'id').includes(/* sameColorTokenAttribute */ attr);
        const d = ordinary.includes(attr);
        function shadow(attrs: string[]) { return attrs.includes(attr); }
        return a || b || c || d;
      }
    `;
    expect(exprs(input, 'raw-attribute-membership')).toEqual([
      'attrs . includes ( attr )',
      'next . includes ( attr )',
      "getEffectiveCardAttributes ( s , 'id' ) . includes ( attr )",
    ]);
  });

  it('keeps resolved nonliteral membership in the more specific raw category', () => {
    const input = "const key = '敏捷'; function f(s: any) { return getEffectiveCardAttributes(s, 'id').includes(key); }";
    expect(exprs(input, 'raw-attribute-membership')).toEqual(["getEffectiveCardAttributes ( s , 'id' ) . includes ( key )"]);
    expect(exprs(input, 'hardcoded-attribute-predicate')).toEqual([]);
  });

  it('does not exempt raw predicates merely nested within helper arguments', () => {
    expect(exprs(
      "function f(attrs: string[]) { return sameColorTokenAttribute(attrs.includes('力量') ? '力量' : '特殊', '力量'); }",
      'hardcoded-attribute-predicate',
    )).toEqual(["attrs . includes ( '力量' )"]);
  });

  it('rejects malformed baseline identity, status, reason and count without trusting assertions in JSON', () => {
    const found = scan("function demo(c: any) { return c.attr === '力量'; }");
    const { line: _line, ...identity } = found[0]!;
    const valid = { ...identity, count: 1, status: 'printed_identity', reason: 'known identity' };
    for (const change of [
      { status: 'whatever' }, { count: 1.5 }, { count: 0 }, { count: -1 }, { count: '1' },
      { category: 'wrong' }, { file: '../ability/example.ts' }, { function: '' },
      { reason: undefined }, { approval: 'self asserted' },
    ]) {
      expect(compareAttributeGuard(found, [{ ...valid, ...change } as AttrBaselineEntry]).length).toBeGreaterThan(0);
    }
  });

  it('freezes the reviewed attribute predicate inventory of rules ability/*.ts', () => {
    const baseline: AttrBaselineEntry[] = JSON.parse(readFileSync(baselineUrl, 'utf8'));
    expect(compareAttributeGuard(scanAbilityAttributeRuntime(root), baseline)).toEqual([]);
  });
});
