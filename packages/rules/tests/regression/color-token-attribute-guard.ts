import ts from 'typescript';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { normalize } from './gate-ast-guard';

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
const SAFE_COLOR_TOKEN_HELPERS = new Set([
  'sameColorTokenAttribute',
  'effectiveSourceAttribute',
  'cardMatchesSourceAttribute',
  'anyCardAttrMatchesSource',
  'placementMatchesAttribute',
  'mapReplaceableAttribute',
  'mapReplaceableAttributes',
  'isColorTokenReplaceableAttribute',
  'normalizeColorTokenAttribute',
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

function insideSafeHelperCall(node: ts.Node): boolean {
  for (let p: ts.Node | undefined = node.parent; p; p = p.parent) {
    if (ts.isCallExpression(p) && ts.isIdentifier(p.expression) && SAFE_COLOR_TOKEN_HELPERS.has(p.expression.text)) {
      return true;
    }
  }
  return false;
}

type StaticAliases = ReadonlyMap<string, ReadonlyMap<string, readonly string[]>>;

function staticValues(node: ts.Node, values: StaticAliases): string[] {
  const n = unwrap(node);
  const direct = literal(n);
  if (direct !== undefined) return [direct];
  if (ts.isIdentifier(n)) return [...(values.get(n.text)?.get(enclosingFunction(n)) ?? [])];
  if (ts.isArrayLiteralExpression(n)) return n.elements.flatMap((el) => staticValues(el, values));
  if (ts.isNewExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'Set' && n.arguments?.length === 1) {
    return staticValues(n.arguments[0]!, values);
  }
  return [];
}

function comparedAttrLiterals(node: ts.Node, aliases: StaticAliases): string[] {
  if (ts.isBinaryExpression(node) && COMPARISONS.has(node.operatorToken.kind)) {
    return [...staticValues(node.left, aliases), ...staticValues(node.right, aliases)];
  }
  if (ts.isCaseClause(node)) return staticValues(node.expression, aliases);
  if (ts.isCallExpression(node)) {
    if (isObjectIsCall(node)) return node.arguments.flatMap((arg) => staticValues(arg, aliases));
    const call = unwrap(node.expression);
    if (ts.isPropertyAccessExpression(call) || ts.isElementAccessExpression(call)) {
      const op = member(call);
      if (!['includes', 'some', 'has', 'indexOf'].includes(op ?? '')) return [];
      return [...staticValues(call.expression, aliases), ...node.arguments.flatMap((arg) => staticValues(arg, aliases))];
    }
  }
  return [];
}

function isRawAttributeCollectionAccess(node: ts.Node): boolean {
  const n = unwrap(node);
  if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'getEffectiveCardAttributes') {
    return true;
  }
  return member(n) === 'attributes';
}

export function scanAttributeSource(file: string, text: string): AttrFinding[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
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

  const literalAliases = new Map<string, Map<string, string[]>>();
  let changed = true;
  while (changed) {
    changed = false;
    for (const declaration of declarations) {
      const scope = enclosingFunction(declaration);
      const rememberLiterals = (name: string, items: readonly string[]) => {
        if (items.length === 0) return;
        const scopes = literalAliases.get(name) ?? new Map<string, string[]>();
        const old = scopes.get(scope) ?? [];
        const all = [...new Set([...old, ...items])];
        if (all.length !== old.length) {
          scopes.set(scope, all);
          literalAliases.set(name, scopes);
          changed = true;
        }
      };
      const name = ts.isBinaryExpression(declaration) ? declaration.left : declaration.name;
      const initializer = ts.isBinaryExpression(declaration) ? declaration.right : declaration.initializer;
      if (ts.isIdentifier(name) && initializer) {
        rememberLiterals(name.text, staticValues(initializer, literalAliases));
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
    if (!insideSafeHelperCall(node)) {
      if (ts.isBinaryExpression(node) || ts.isCaseClause(node) || ts.isCallExpression(node)) {
        const vals = comparedAttrLiterals(node, literalAliases);
        if (vals.some((v) => FD_ATTRIBUTES.has(v))) {
          add(node, 'hardcoded-attribute-predicate');
        } else if (ts.isCallExpression(node)) {
          const call = unwrap(node.expression);
          if (
            (ts.isPropertyAccessExpression(call) || ts.isElementAccessExpression(call)) &&
            member(call) === 'includes' &&
            isRawAttributeCollectionAccess(call.expression) &&
            node.arguments.length === 1 &&
            !ts.isStringLiteralLike(unwrap(node.arguments[0]!))
          ) {
            // Literal-free raw attribute comparison (e.g. getEffectiveCardAttributes(s, id).includes(attrVar))
            const fnText = node.getText(source);
            if (!fnText.includes('sameColorTokenAttribute')) {
              add(node, 'raw-attribute-membership');
            }
          }
        }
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

export function compareAttributeGuard(findings: readonly AttrFinding[], baseline: readonly AttrBaselineEntry[]): string[] {
  const errors: string[] = [];
  const counts = new Map<string, number>();
  const entryByKey = new Map<string, AttrBaselineEntry>();

  for (const entry of baseline) {
    const k = key(entry);
    if (entryByKey.has(k)) {
      errors.push(`白名单重复登记：${entry.file} / ${entry.function} / ${entry.normalizedExpression}`);
    }
    if (!entry.reason.trim()) {
      errors.push(`白名单缺少理由：${entry.file} / ${entry.function} / ${entry.normalizedExpression}`);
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

  for (const entry of baseline) {
    const actual = foundCounts.get(key(entry)) ?? 0;
    if (actual < entry.count) {
      errors.push(
        `过期白名单：packages/rules/src/${entry.file} / ${entry.function}（登记 ${entry.count} 处，实际 ${actual} 处）：${entry.normalizedExpression}`,
      );
    }
  }

  return errors;
}
