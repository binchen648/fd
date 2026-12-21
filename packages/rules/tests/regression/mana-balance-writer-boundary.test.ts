import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../src/', import.meta.url));
const normalized = (text: string): string => text.replace(/\s+/g, ' ').trim();
const balanceAccess = (node: ts.Expression): boolean =>
  (ts.isPropertyAccessExpression(node) && node.name.text === 'mana') ||
  (ts.isElementAccessExpression(node) && ts.isStringLiteral(node.argumentExpression) && node.argumentExpression.text === 'mana');

function writes(file: string, text: string): string[] {
  const source = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
  const result: string[] = [];
  const visit = (expr: ts.Node): void => {
    if (
      (ts.isBinaryExpression(expr) && balanceAccess(expr.left) &&
        expr.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && expr.operatorToken.kind <= ts.SyntaxKind.LastAssignment) ||
      ((ts.isPrefixUnaryExpression(expr) || ts.isPostfixUnaryExpression(expr)) &&
        (expr.operator === ts.SyntaxKind.PlusPlusToken || expr.operator === ts.SyntaxKind.MinusMinusToken) && balanceAccess(expr.operand))
    ) result.push(normalized(expr.getText(source)));
    ts.forEachChild(expr, visit);
  };
  visit(source);
  return result;
}

function sourceFiles(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return entry.name === '__tests__' ? [] : sourceFiles(path);
    return entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts') ? [path] : [];
  });
}

// The central settlement authority is the only place new in-game debits/credits belong.
const authority = {
  'core/rule-overrides.ts': ['player.mana = after', 'player.mana=after', 'player.mana=after', 'player.mana -= actual'],
};
// These are legacy seat creation/replacement and one detached cost-preview clone;
// they do not report that a player paid or gained mana in a continuing match.
const explicitExceptions = {
  'match-session.ts': ['player.mana = 4'],
  'ability/extended-effects.ts': [
    'controller.mana = Number((state as any).abilityRuntime.pack.cards[sakuraMasterId].cardFace?.initialMana ?? 4)',
    'controller.mana = 4',
  ],
  'ability/interpreter.ts': ['previewPlayer.mana -= manaCost'],
};
// Migration debt: exact grandfathered writers, not authorization to add another.
// The guard remains useful during the staged migration and does not claim these
// routes already respect every mana override. Remove an entry when migrated.
const migrationDebt = {
  'ability/amakusa-mana-payment.ts': ['leader.mana--'],
  'ability/definition-declaration-deck-capability.ts': ['controller.mana -= paid'],
  'ability/definition-resource-binding-capability.ts': ['controller.mana-=manaLost'],
  'ability/extended-effects.ts': ['p.mana=Number(effect.amount)'],
  'ability/interpreter.ts': [
    'owner.mana -= cost.amount',
    'actor.mana=Math.max(0,before-requested)',
  ],
  'ability/round-skill-profile-capability.ts': ['controller.mana = Math.max(0, controller.mana - 4)'],
};

/** Allow migration/removal, but never a new expression or an extra copy of one. */
function unexpectedWrites(actual: readonly string[], allowed: readonly string[]): string[] {
  const remaining = new Map<string, number>();
  for (const writer of allowed) remaining.set(writer, (remaining.get(writer) ?? 0) + 1);
  return actual.filter(writer => {
    const count = remaining.get(writer) ?? 0;
    if (count === 0) return true;
    remaining.set(writer, count - 1);
    return false;
  });
}

it('detects mana mutations without treating comparisons or unrelated properties as writers', () => {
  expect(writes('sample.ts', "p.mana === 0; p['mana'] -= 1; ++p.mana; p.vp -= 1;")).toEqual(["p['mana'] -= 1", '++p.mana']);
});

it('prevents additional direct mana writers in runtime source', () => {
  const actual = sourceFiles(root).flatMap(file =>
    writes(file, readFileSync(file, 'utf8')).map(writer => relative(root, file).split(sep).join('/') + ': ' + writer));
  const allowed = [authority, explicitExceptions, migrationDebt].flatMap(group =>
    Object.entries(group).flatMap(([file, expressions]) => expressions.map(expression => file + ': ' + expression)));
  expect(unexpectedWrites(actual.sort(), allowed)).toEqual([]);
});

it('allows retired mana writers but rejects new writers and duplicates of grandfathered expressions', () => {
  const old = 'ability/old.ts: owner.mana -= amount';
  const another = 'ability/old.ts: ++owner.mana';
  const added = 'ability/new.ts: owner.mana -= amount';
  expect(unexpectedWrites([old], [old, another])).toEqual([]);
  expect(unexpectedWrites([old, old, added], [old, another])).toEqual([old, added]);
});
