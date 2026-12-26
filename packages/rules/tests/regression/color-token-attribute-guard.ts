import ts from 'typescript';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { normalize } from './gate-ast-guard.ts';

export type AttrGuardCategory = 'hardcoded-attribute-predicate' | 'raw-attribute-membership';
export type AttrGuardStatus = 'printed_identity' | 'deferred_topic' | 'non_card_constant';
export type AttrFinding = {
  file: string;
  function: string;
  normalizedExpression: string;
  category: AttrGuardCategory;
  line: number;
};
export type AttrBaselineEntry = Omit<AttrFinding, 'line'> & {
  count: number;
  baselineLine?: number;
  status: AttrGuardStatus;
  reason: string;
};

const FD_ATTRIBUTES = new Set(['力量', '敏捷', '迅捷', '魔术', '魔法', '特殊', '宝具']);
const COMPARISONS = new Set([
  ts.SyntaxKind.EqualsEqualsToken,
  ts.SyntaxKind.EqualsEqualsEqualsToken,
  ts.SyntaxKind.ExclamationEqualsToken,
  ts.SyntaxKind.ExclamationEqualsEqualsToken,
]);
const EXCLUDED_FILES = new Set(['loader.ts', 'executable-card-pack.ts', 'color-token.ts']);

function unwrap(node: ts.Node): ts.Node {
  while (
    ts.isParenthesizedExpression(node) ||
    ts.isNonNullExpression(node) ||
    ts.isAsExpression(node) ||
    ts.isTypeAssertionExpression(node) ||
    ts.isSatisfiesExpression(node)
  ) {
    node = node.expression;
  }
  return node;
}

function literal(node: ts.Node): string | undefined {
  const value = unwrap(node);
  return ts.isStringLiteralLike(value) ? value.text : undefined;
}

function member(node: ts.Node): string | undefined {
  const value = unwrap(node);
  if (ts.isPropertyAccessExpression(value)) return value.name.text;
  if (ts.isElementAccessExpression(value)) return literal(value.argumentExpression);
  return undefined;
}

function nameOf(node: ts.Node): string | undefined {
  if ((ts.isClassDeclaration(node) || ts.isClassExpression(node) || ts.isModuleDeclaration(node)) && node.name) {
    return node.name.getText();
  }
  if (
    (ts.isFunctionDeclaration(node) ||
      ts.isFunctionExpression(node) ||
      ts.isMethodDeclaration(node) ||
      ts.isGetAccessorDeclaration(node) ||
      ts.isSetAccessorDeclaration(node)) &&
    node.name
  ) {
    return node.name.getText();
  }
  if (ts.isArrowFunction(node) || ts.isFunctionExpression(node)) {
    const p = node.parent;
    if (ts.isVariableDeclaration(p) || ts.isPropertyAssignment(p) || ts.isPropertyDeclaration(p)) {
      return p.name.getText();
    }
  }
  return undefined;
}

function enclosingFunction(node: ts.Node): string {
  const names: string[] = [];
  for (let p: ts.Node | undefined = node.parent; p; p = p.parent) {
    const name = nameOf(p);
    if (name) names.unshift(name);
  }
  return names.join('.') || '<module>';
}

function isObjectIsCall(node: ts.CallExpression): boolean {
  const call = unwrap(node.expression);
  return (
    (ts.isPropertyAccessExpression(call) || ts.isElementAccessExpression(call)) &&
    member(call) === 'is' &&
    ts.isIdentifier(call.expression) &&
    call.expression.text === 'Object'
  );
}

type StaticAliases = ReadonlyMap<ts.Symbol, readonly string[]>;
type SymbolLookup = (identifier: ts.Identifier) => ts.Symbol | undefined;

// Bind lexical names in a single in-memory file. Do not resolve external
// imports/libraries or execute runtime code simply to identify aliases.
function symbolLookup(file: string, source: ts.SourceFile): SymbolLookup {
  const program = ts.createProgram([file], { noLib: true, noResolve: true }, {
    getSourceFile: (name) => name === file ? source : undefined,
    getDefaultLibFileName: () => '',
    writeFile: () => {},
    getCurrentDirectory: () => '',
    getDirectories: () => [],
    fileExists: (name) => name === file,
    readFile: (name) => name === file ? source.text : undefined,
    getCanonicalFileName: (name) => name,
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
  });
  const checker = program.getTypeChecker();
  return (identifier) => checker.getSymbolAtLocation(identifier);
}

function staticValues(node: ts.Node, values: StaticAliases, lookup: SymbolLookup): string[] {
  const n = unwrap(node);
  const direct = literal(n);
  if (direct !== undefined) return [direct];
  if (ts.isIdentifier(n)) {
    const symbol = lookup(n);
    return symbol ? [...(values.get(symbol) ?? [])] : [];
  }
  if (ts.isArrayLiteralExpression(n)) return n.elements.flatMap((el) => staticValues(el, values, lookup));
  if (ts.isNewExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'Set' && n.arguments?.length === 1) {
    return staticValues(n.arguments[0]!, values, lookup);
  }
  return [];
}

function comparedAttrLiterals(node: ts.Node, aliases: StaticAliases, lookup: SymbolLookup): string[] {
  if (ts.isBinaryExpression(node) && COMPARISONS.has(node.operatorToken.kind)) {
    return [...staticValues(node.left, aliases, lookup), ...staticValues(node.right, aliases, lookup)];
  }
  if (ts.isCaseClause(node)) return staticValues(node.expression, aliases, lookup);
  if (ts.isCallExpression(node)) {
    if (isObjectIsCall(node)) return node.arguments.flatMap((arg) => staticValues(arg, aliases, lookup));
    const call = unwrap(node.expression);
    if (ts.isPropertyAccessExpression(call) || ts.isElementAccessExpression(call)) {
      const op = member(call);
      if (!['includes', 'some', 'has', 'indexOf'].includes(op ?? '')) return [];
      return [...staticValues(call.expression, aliases, lookup), ...node.arguments.flatMap((arg) => staticValues(arg, aliases, lookup))];
    }
  }
  return [];
}

function isRawAttributeCollectionAccess(node: ts.Node, aliases: ReadonlySet<ts.Symbol>, lookup: SymbolLookup): boolean {
  const n = unwrap(node);
  if (ts.isIdentifier(n)) {
    const symbol = lookup(n);
    return symbol !== undefined && aliases.has(symbol);
  }
  if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'getEffectiveCardAttributes') {
    return true;
  }
  return member(n) === 'attributes';
}

export function scanAttributeSource(file: string, text: string): AttrFinding[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const lookup = symbolLookup(file, source);
  const result: AttrFinding[] = [];
  const seen = new Set<string>();

  const declarations: (ts.VariableDeclaration | ts.ParameterDeclaration | ts.BinaryExpression)[] = [];
  const collect = (node: ts.Node) => {
    if (
      ts.isVariableDeclaration(node) ||
      ts.isParameter(node) ||
      (ts.isBinaryExpression(node) &&
        node.operatorToken.kind === ts.SyntaxKind.EqualsToken &&
        ts.isIdentifier(node.left))
    ) {
      declarations.push(node);
    }
    ts.forEachChild(node, collect);
  };
  collect(source);

  const literalAliases = new Map<ts.Symbol, string[]>();
  const rawCollections = new Set<ts.Symbol>();
  // Conservative union across assignments to the same lexical binding, never
  // across a shadowing parameter or block-local declaration.
  let changed = true;
  while (changed) {
    changed = false;
    for (const declaration of declarations) {
      const name = ts.isBinaryExpression(declaration) ? declaration.left : declaration.name;
      const initializer = ts.isBinaryExpression(declaration) ? declaration.right : declaration.initializer;
      if (!ts.isIdentifier(name) || !initializer) continue;
      const symbol = lookup(name);
      if (!symbol) continue;
      const items = staticValues(initializer, literalAliases, lookup);
      const old = literalAliases.get(symbol) ?? [];
      const all = [...new Set([...old, ...items])];
      if (all.length !== old.length) {
        literalAliases.set(symbol, all);
        changed = true;
      }
      if (!rawCollections.has(symbol) && isRawAttributeCollectionAccess(initializer, rawCollections, lookup)) {
        rawCollections.add(symbol);
        changed = true;
      }
    }
  }

  const add = (node: ts.Node, category: AttrGuardCategory) => {
    const index = node.getStart(source);
    const id = `${category}:${index}:${node.end}`;
    if (seen.has(id)) return;
    seen.add(id);
    const exprText =
      ts.isCaseClause(node) && ts.isCaseBlock(node.parent) && ts.isSwitchStatement(node.parent.parent)
        ? `switch (${node.parent.parent.expression.getText(source)}) case ${node.expression.getText(source)}`
        : node.getText(source);
    result.push({
      file,
      function: enclosingFunction(node),
      normalizedExpression: normalize(exprText),
      category,
      line: source.getLineAndCharacterOfPosition(index).line + 1,
    });
  };

  const visit = (node: ts.Node) => {
    // Shared calls are valid, but their argument subexpressions are still
    // inspected. Comments and ancestor helper names grant no exemption.
    if (ts.isBinaryExpression(node) || ts.isCaseClause(node) || ts.isCallExpression(node)) {
      // A raw collection and nonliteral membership argument is the more
      // specific category even when lexical alias resolution knows that value.
      // Direct literal predicates keep their hardcoded category.
      const call = ts.isCallExpression(node) ? unwrap(node.expression) : undefined;
      if (
        ts.isCallExpression(node) && call &&
        (ts.isPropertyAccessExpression(call) || ts.isElementAccessExpression(call)) &&
        member(call) === 'includes' &&
        isRawAttributeCollectionAccess(call.expression, rawCollections, lookup) &&
        node.arguments.length === 1 &&
        !ts.isStringLiteralLike(unwrap(node.arguments[0]!))
      ) {
        add(node, 'raw-attribute-membership');
      } else if (comparedAttrLiterals(node, literalAliases, lookup).some((v) => FD_ATTRIBUTES.has(v))) {
        add(node, 'hardcoded-attribute-predicate');
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(source);

  return result.sort((a, b) => a.line - b.line || a.category.localeCompare(b.category));
}

export function scanAbilityAttributeRuntime(root: string): AttrFinding[] {
  const abilityDir = join(root, 'ability');
  const out: AttrFinding[] = [];
  for (const name of readdirSync(abilityDir).sort()) {
    if (!name.endsWith('.ts') || EXCLUDED_FILES.has(name)) continue;
    const full = join(abilityDir, name);
    const rel = relative(root, full).split(sep).join('/');
    out.push(...scanAttributeSource(rel, readFileSync(full, 'utf8')));
  }
  return out;
}

const key = (item: Pick<AttrFinding, 'file' | 'function' | 'normalizedExpression' | 'category'>) =>
  `${item.file}\0${item.function}\0${item.normalizedExpression}\0${item.category}`;

const ENTRY_KEYS = new Set(['file', 'function', 'normalizedExpression', 'category', 'count', 'baselineLine', 'status', 'reason']);
const VALID_CATEGORIES: readonly AttrGuardCategory[] = ['hardcoded-attribute-predicate', 'raw-attribute-membership'];
const VALID_STATUSES: readonly AttrGuardStatus[] = ['printed_identity', 'deferred_topic', 'non_card_constant'];
function validEntry(entry: AttrBaselineEntry): boolean {
  return !!entry && Object.keys(entry).every(k => ENTRY_KEYS.has(k)) &&
    [entry.file, entry.function, entry.normalizedExpression, entry.reason].every(v => typeof v === 'string' && !!v.trim()) &&
    /^ability\/(?:[\w.-]+\/)*[\w.-]+\.ts$/.test(entry.file) && !entry.file.split('/').some(part => part === '..' || part === '.') &&
    VALID_CATEGORIES.includes(entry.category) && VALID_STATUSES.includes(entry.status) &&
    Number.isSafeInteger(entry.count) && entry.count > 0 &&
    (entry.baselineLine === undefined || (Number.isSafeInteger(entry.baselineLine) && entry.baselineLine > 0));
}

export function compareAttributeGuard(findings: readonly AttrFinding[], baseline: readonly AttrBaselineEntry[]): string[] {
  const errors: string[] = [];
  if (!Array.isArray(baseline)) return ['颜色门禁白名单必须是数组'];
  const counts = new Map<string, number>();
  const entryByKey = new Map<string, AttrBaselineEntry>();

  for (const entry of baseline) {
    if (!validEntry(entry)) {
      errors.push('Invalid color-token baseline identity, status, count or reason: ' + JSON.stringify(entry));
      continue;
    }
    const k = key(entry);
    if (entryByKey.has(k)) {
      errors.push(`白名单重复登记：${entry.file} / ${entry.function} / ${entry.normalizedExpression}`);
    }
    entryByKey.set(k, entry);
  }

  const foundCounts = new Map<string, number>();
  for (const f of findings) {
    const k = key(f);
    foundCounts.set(k, (foundCounts.get(k) ?? 0) + 1);
  }

  for (const f of findings) {
    const k = key(f);
    const seen = (counts.get(k) ?? 0) + 1;
    counts.set(k, seen);
    const registered = entryByKey.get(k);
    if (!registered || seen > registered.count) {
      errors.push(
        `位置：packages/rules/src/${f.file}:${f.line} / ${f.function}\n` +
          `原因：绕过【颜色】标记动态属性门禁的未登记属性判断（${f.normalizedExpression}）；风险：硬编码属性或裸 includes 可能忽略迅捷/敏捷别名或【颜色】标记覆写。\n` +
          `替代：请改用共享入口 effectiveSourceAttribute / cardMatchesSourceAttribute / sameColorTokenAttribute（packages/rules/src/ability/color-token.ts）；若属印刷身份或独立专题，请在 color-token-attribute-guard-baseline.json 精确登记。`,
      );
    }
  }

  for (const entry of entryByKey.values()) {
    const actual = foundCounts.get(key(entry)) ?? 0;
    if (actual < entry.count) {
      errors.push(
        `过期白名单：packages/rules/src/${entry.file} / ${entry.function}（登记 ${entry.count} 处，实际 ${actual} 处）：${entry.normalizedExpression}`,
      );
    }
  }

  return errors;
}
