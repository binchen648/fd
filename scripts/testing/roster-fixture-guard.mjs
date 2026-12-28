// Test-only AST inventory. Never imports the game or changes its rules.
import ts from 'typescript';
import {fixtureRoots as roots, fixtureKey as key, indexFixtureBaseline as index} from './roster-fixture-baseline-policy.mjs';
export {compareFixtureBaseline} from './roster-fixture-baseline-policy.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const HELPER = 'packages/rules/tests/acceptance/seven-roster-test-helpers.ts';
const BASELINE = 'scripts/tests/roster-fixture-guard-baseline.json';
const constructors = new Set(['createMatchSession', 'createMatchRoom']);
const incompleteOpening = new Set(['afterKiritsuguSetup', 'afterRoomKiritsuguSetup']);
const helperFunctions = new Set(['createPostOpeningSession', 'createRandomRosterSession', 'createHistoricalFixtureSession']);
const fileKey = f => f.split(String.fromCharCode(92)).join('/');
const sort = (a,b) => a < b ? -1 : a > b ? 1 : 0;

function scope(node) {
  const parts = [];
  for (let n = node.parent; n; n = n.parent) {
    if (ts.isFunctionDeclaration(n) && n.name) parts.push(n.name.text);
    else if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name)) parts.push(n.name.text);
    else if (ts.isCallExpression(n) && n.arguments.length && ts.isStringLiteralLike(n.arguments[0]) &&
        /^(it|test|describe)(\.|$)/.test(n.expression.getText())) parts.push(n.arguments[0].text);
  }
  return parts.reverse().join(' / ') || '<module>';
}
function normalized(node, sf) {
  const tokens = [];
  function visit(n) {
    const children = n.getChildren(sf);
    if (children.length) children.forEach(visit);
    else if (!ts.isJSDoc(n)) tokens.push(n.getText(sf));
  }
  visit(node);
  return tokens.join(' ');
}
function propertyName(n) {
  if (!n || ts.isComputedPropertyName(n)) return undefined;
  return n.text;
}
function fixedOptions(arg, trustedRoster) {
  if (arg && ts.isCallExpression(arg) && ts.isIdentifier(arg.expression) && trustedRoster.has(arg.expression.text)) return true;
  if (!arg || !ts.isObjectLiteralExpression(arg)) return false;
  const fixed = new Set();
  for (const p of arg.properties) {
    if (ts.isSpreadAssignment(p) || (p.name && ts.isComputedPropertyName(p.name))) {
      fixed.clear(); // later spread can override either roster
      continue;
    }
    const name = propertyName(p.name);
    if (!['startingMasterIds', 'startingServantIds'].includes(name)) continue;
    const value = ts.isPropertyAssignment(p) ? p.initializer : ts.isShorthandPropertyAssignment(p) ? p.name : undefined;
    const missing = !value || (ts.isIdentifier(value) && value.text === 'undefined') ||
      value.kind === ts.SyntaxKind.NullKeyword || (ts.isArrayLiteralExpression(value) && !value.elements.length);
    if (missing) fixed.delete(name); else fixed.add(name);
  }
  return fixed.size === 2;
}
function isSharedImplementation(file, node, target) {
  // Only these exact shared implementations construct default or deliberately random fixtures.
  if (file !== HELPER) return false;
  for (let p = node.parent; p; p = p.parent)
    if (ts.isFunctionDeclaration(p) && p.name) return target === 'createMatchSession'
      ? helperFunctions.has(p.name.text) : target === 'createMatchRoom' && p.name.text === 'draftOfferingMaster';
  return false;
}
export function scanFixtureSource(file, code) {
  const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true,
    file.endsWith('.tsx') ? ts.ScriptKind.TSX : file.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS);
  const aliases = new Map(), trustedRoster = new Set(), hits = [];
  const names = new Set([...constructors, ...incompleteOpening, 'MatchSession', 'MatchRoom']);
  // Recognize named imports renamed locally as well as ordinary direct references.
  for (const s of sf.statements) if (ts.isImportDeclaration(s)) {
    const bindings = s.importClause?.namedBindings;
    if (bindings && ts.isNamedImports(bindings))
      for (const e of bindings.elements) {
        const original = e.propertyName?.text ?? e.name.text;
        if (names.has(original)) aliases.set(e.name.text, original);
        if (original === 'historicalFixtureRoster' && ts.isStringLiteral(s.moduleSpecifier) && /(?:^|\/)support\/fixed-roster-fixture(?:\.ts)?$/.test(s.moduleSpecifier.text)) trustedRoster.add(e.name.text);
      }
  }
  function report(node, category) {
    hits.push({file, scope:scope(node), category, expression:normalized(node, sf),
      line:sf.getLineAndCharacterOfPosition(node.getStart(sf)).line+1});
  }
  function visit(n) {
    if (ts.isCallExpression(n) || ts.isNewExpression(n)) {
      const callee = n.expression;
      const name = ts.isIdentifier(callee) ? aliases.get(callee.text) ?? callee.text :
        ts.isPropertyAccessExpression(callee) && names.has(callee.name.text) ? callee.name.text :
        ts.isPropertyAccessExpression(callee) && callee.name.text === 'createRoom' &&
        /(?:^|\.)hub$/.test(callee.expression.getText(sf)) ? 'createMatchRoom' : undefined;
      if (incompleteOpening.has(name)) report(n, 'partial-opening');
      if ((constructors.has(name) || (ts.isNewExpression(n) && ['MatchSession','MatchRoom'].includes(name))) && !isSharedImplementation(file,n,name) && !fixedOptions(n.arguments?.[0], trustedRoster))
        report(n, 'unfixed-roster');
    }
    ts.forEachChild(n,visit);
  }
  visit(sf);
  return hits;
}
export function scanFixtureTree(root = ROOT) {
  const hits = [];
  function walk(dir, relativeRoot) {
    for (const item of readdirSync(dir, {withFileTypes:true})) {
      if (item.isSymbolicLink() || ['node_modules','dist','coverage','.git'].includes(item.name)) continue;
      const p = join(dir,item.name);
      if (item.isDirectory()) walk(p,relativeRoot);
      else if (/\.[cm]?[jt]sx?$/.test(item.name) &&
        (!relativeRoot.startsWith('apps/') || /(?:\.test\.|\.spec\.|fixture|test-helper|__tests__)/i.test(fileKey(relative(root,p))))) {
        const code = readFileSync(p, 'utf8');
        if (!/createMatchSession|createMatchRoom|afterKiritsuguSetup|afterRoomKiritsuguSetup|\bMatchSession\b|\bMatchRoom\b|\.createRoom\s*\(/.test(code)) continue;
        hits.push(...scanFixtureSource(fileKey(relative(root,p)),code));
      }
    }
  }
  for (const d of roots) walk(join(root,d),d);
  return hits;
}
function counts(hits) {
  const m = new Map();
  for (const hit of hits) {
    const k = key(hit), old = m.get(k);
    if (old) old.count++;
    else { const {line,...id}=hit; m.set(k,{...id,count:1,baselineLine:line}); }
  }
  return m;
}
export const baselineEntries = hits => [...counts(hits).values()].sort((a,b)=>sort(key(a),key(b)));
export function verifyFixtureInventory(hits,baseline) {
  const actual=counts(hits), allow=index(baseline), errors=[];
  for (const [id,row] of actual) {
    const old=allow.get(id);
    if (!old || row.count>old.count) {
      const hit=hits.find(h=>key(h)===id);
      const partial=row.category==='partial-opening';
      errors.push('位置：'+row.file+':'+hit.line+' / '+row.scope+'\n原因：'+(partial?'旧开局入口仅处理切嗣，其他开局选择可能未完成':'角色夹具依赖随机池；新角色会改变相同种子的阵容')+
        '\n替代：'+(partial?'调用 finishOpening（真实选择/拒绝后才进入后续阶段）':'使用 createPostOpeningSession 或显式两类固定阵容；随机探索使用 createRandomRosterSession'));
    }
  }
  for (const [id,row] of allow) if ((actual.get(id)?.count ?? 0)<row.count)
    errors.push('过期夹具基线，删除或缩减：'+row.file+' / '+row.scope+' / '+row.category+' / '+row.expression);
  return errors;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const hits=scanFixtureTree();
  if (process.argv[2]==='--inventory') process.stdout.write(JSON.stringify(baselineEntries(hits),null,2)+'\n');
  else {
    const errors=verifyFixtureInventory(hits,JSON.parse(readFileSync(join(ROOT,BASELINE),'utf8')));
    for (const error of errors) console.error(error);
    console.log('Roster fixture guard: '+hits.length+' frozen candidate occurrences; '+errors.length+' violations.');
    process.exitCode=errors.length?1:0;
  }
}
