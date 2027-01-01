// Test-only AST inventory. Never imports the game or changes its rules.
import ts from 'typescript';
import {fixtureRoots as roots, fixtureKey as key, indexFixtureBaseline as index} from './roster-fixture-baseline-policy.mjs';
export {compareFixtureBaseline} from './roster-fixture-baseline-policy.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, posix } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const HELPER = 'packages/rules/tests/acceptance/seven-roster-test-helpers.ts';
const BASELINE = 'scripts/tests/roster-fixture-guard-baseline.json';
const catalogHelper='createProductionServantArtCatalogSessions';
const catalogFile='apps/client/src/state/fd-production-servant-art.test.ts';
const catalogScope='production servant art identity / carries exact mapped images through actual Session projections for all selectable servants';
const catalogConstructor="createMatchSession ( { humanPlayerId : 'p1' , startingMasterIds : [ 'master.sieg' , 'master.gatou' , 'master.dan' , 'master.olga-marie' , 'master.alice' , 'master.amakusa' , 'master.fiore' ] , startingServantIds : group , preserveRosterOrder : true , seed : 20261130 } )";
const constructors = new Set(['createMatchSession', 'createMatchRoom']);
const incompleteOpening = new Set(['afterKiritsuguSetup', 'afterRoomKiritsuguSetup']);
const helperFunctions = new Set(['createPostOpeningSession', 'createRandomRosterSession', 'createHistoricalFixtureSession','createScenarioSession','createIntentionalRandomSession']);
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
const fixedRosterHelper = 'e2e/support/fixed-roster-fixture.ts';
function fixtureImportPath(file,statement){
  if(!ts.isStringLiteral(statement.moduleSpecifier))return '';
  const raw=statement.moduleSpecifier.text;
  if(!raw.startsWith('.'))return '';
  return posix.normalize(posix.join(posix.dirname(file),raw)).replace(/\.(?:ts|js|mjs)$/,'')+'.ts';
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
    if (ts.isFunctionDeclaration(p) && p.name) {
      if (p.name.text===catalogHelper) return target==='createMatchSession' && !!p.asteriskToken && p.parameters.length===0 && normalized(node,node.getSourceFile())===catalogConstructor;
      return target === 'createMatchSession' ? helperFunctions.has(p.name.text) : target === 'createMatchRoom' && ['draftOfferingMaster','createScenarioRoom','createIntentionalRandomRoom'].includes(p.name.text);
    }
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
        if (['historicalFixtureRoster','scenarioFixtureOptions'].includes(original) && fixtureImportPath(file,s)===fixedRosterHelper) trustedRoster.add(e.name.text);
      }
  }
  // A named import is not proof for a shadowed/reassigned local binding.
  function invalidateShadowedRoster(node){
    if((ts.isVariableDeclaration(node)||ts.isParameter(node)||ts.isBindingElement(node)||ts.isFunctionDeclaration(node))&&node.name&&ts.isIdentifier(node.name))trustedRoster.delete(node.name.text);
    if(ts.isBinaryExpression(node)&&node.operatorToken.kind>=ts.SyntaxKind.FirstAssignment&&node.operatorToken.kind<=ts.SyntaxKind.LastAssignment&&ts.isIdentifier(node.left))trustedRoster.delete(node.left.text);
    ts.forEachChild(node,invalidateShadowedRoster);
  }
  // This pass only removes trusted imports. The empty set cannot change.
  if (trustedRoster.size) invalidateShadowedRoster(sf);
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
/** New contracts are checked against the actual PR base, never allowed by
 * adding rows to the old frozen manifest. Existing risky forms are grandfathered
 * by exact source identity only until migrated. */
export function scanProspectiveFixtureSource(file,code) {
  const sf=ts.createSourceFile(file,code,ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:file.endsWith('.ts')?ts.ScriptKind.TS:ts.ScriptKind.JS);
  const sharedNames=new Set(['createPostOpeningSession','createHistoricalFixtureSession','createRandomRosterSession','draftOfferingMaster',
    'createScenarioSession','createScenarioRoom','createIntentionalRandomSession','createIntentionalRandomRoom',catalogHelper]);
  const trusted=new Map(), aliases=new Map(), namespaces=new Map(), constants=new Map(), hits=[];
  const canonicalPath=statement=>fixtureImportPath(file,statement);
  const fixedPath=fixedRosterHelper;
  const rawNames=new Set([...constructors,'MatchSession','MatchRoom','createRoom']);
  for(const statement of sf.statements){
    if(!ts.isImportDeclaration(statement)||!ts.isStringLiteral(statement.moduleSpecifier))continue;
    const path=canonicalPath(statement),bindings=statement.importClause?.namedBindings;
    if(bindings&&ts.isNamespaceImport(bindings))namespaces.set(bindings.name.text,path);
    if(bindings&&ts.isNamedImports(bindings))for(const e of bindings.elements){
      const original=e.propertyName?.text??e.name.text;
      if(rawNames.has(original))aliases.set(e.name.text,original);
      if((path===HELPER&&(sharedNames.has(original)||['referenceSevenMasters','referenceSevenServants'].includes(original)))||
        (path===fixedPath&&['historicalFixtureRoster','scenarioFixtureOptions'].includes(original))){
        trusted.set(e.name.text,original);aliases.set(e.name.text,original);
      }
    }
  }
  function nameOf(expr) {
    if(ts.isIdentifier(expr))return {name:trusted.get(expr.text)??aliases.get(expr.text)??expr.text,trusted:trusted.has(expr.text)};
    if(ts.isPropertyAccessExpression(expr)||ts.isElementAccessExpression(expr)){
      const name=ts.isPropertyAccessExpression(expr)?expr.name.text:ts.isStringLiteral(expr.argumentExpression)?expr.argumentExpression.text:undefined;
      if(!name)return {};
      const path=ts.isIdentifier(expr.expression)?namespaces.get(expr.expression.text):undefined;
      return {name,trusted:(path===HELPER&&sharedNames.has(name))||(path===fixedPath&&['historicalFixtureRoster','scenarioFixtureOptions'].includes(name))};
    }
    return {};
  }
  function unwrap(node){while(node&&(ts.isParenthesizedExpression(node)||ts.isAsExpression(node)||ts.isSatisfiesExpression(node)))node=node.expression;return node;}
  function stableArray(node,seen=new Set()){
    node=unwrap(node);
    if(!node)return false;
    if(ts.isArrayLiteralExpression(node))return node.elements.length>0&&node.elements.every(e=>ts.isStringLiteral(e)||(ts.isSpreadElement(e)&&stableArray(e.expression,new Set(seen))));
    if(ts.isIdentifier(node)){
      if(['referenceSevenMasters','referenceSevenServants'].includes(trusted.get(node.text)))return true;
      if(seen.has(node.text))return false;seen.add(node.text);
      return stableArray(constants.get(node.text),seen);
    }
    return false;
  }
  // Only top-level immutable definitions qualify; local parameter shadowing or
  // an arbitrary function result must use the explicit scenario factory instead.
  for(const statement of sf.statements)if(ts.isVariableStatement(statement)&&(statement.declarationList.flags&ts.NodeFlags.Const))
    for(const d of statement.declarationList.declarations)if(ts.isIdentifier(d.name)&&d.initializer)constants.set(d.name.text,d.initializer);
  // A top-level const alone does not prove its value never changed. Reject
  // shadowed or explicitly mutated array bindings conservatively.
  const shadows=new Set();
  function inspectBindings(node){
    if((ts.isVariableDeclaration(node)||ts.isParameter(node)||ts.isBindingElement(node)||ts.isFunctionDeclaration(node))&&node.name&&ts.isIdentifier(node.name)){
      if(constants.has(node.name.text)&&constants.get(node.name.text)!==node.initializer)shadows.add(node.name.text);
      if(trusted.has(node.name.text)||namespaces.has(node.name.text))shadows.add(node.name.text);
    }
    if(ts.isCallExpression(node)&&(ts.isPropertyAccessExpression(node.expression)||ts.isElementAccessExpression(node.expression))&&ts.isIdentifier(node.expression.expression)){
      const method=ts.isPropertyAccessExpression(node.expression)?node.expression.name.text:ts.isStringLiteral(node.expression.argumentExpression)?node.expression.argumentExpression.text:'';
      if(['push','pop','shift','unshift','splice','sort','reverse','fill','copyWithin'].includes(method))shadows.add(node.expression.expression.text);
    }
    if(ts.isBinaryExpression(node)&&node.operatorToken.kind>=ts.SyntaxKind.FirstAssignment&&node.operatorToken.kind<=ts.SyntaxKind.LastAssignment&&
      (ts.isElementAccessExpression(node.left)||ts.isPropertyAccessExpression(node.left))&&ts.isIdentifier(node.left.expression))shadows.add(node.left.expression.text);
    if(ts.isBinaryExpression(node)&&node.operatorToken.kind>=ts.SyntaxKind.FirstAssignment&&node.operatorToken.kind<=ts.SyntaxKind.LastAssignment&&ts.isIdentifier(node.left))shadows.add(node.left.text);
    ts.forEachChild(node,inspectBindings);
  }
  inspectBindings(sf);for(const name of shadows){constants.delete(name);trusted.delete(name);namespaces.delete(name);}
  // Renaming a constructor locally must not bypass the prospective scanner.
  // Only a genuine import can establish a trusted fixture helper identity.
  function collectLocalAliases(node){
    if(ts.isVariableDeclaration(node)&&node.initializer){
      if(ts.isIdentifier(node.name)){
        const resolved=nameOf(unwrap(node.initializer));
        if(rawNames.has(resolved.name)||sharedNames.has(resolved.name))aliases.set(node.name.text,resolved.name);
      }else if(ts.isObjectBindingPattern(node.name))for(const binding of node.name.elements){
        const original=binding.propertyName?.text??(ts.isIdentifier(binding.name)?binding.name.text:'');
        if(ts.isIdentifier(binding.name)&&(rawNames.has(original)||sharedNames.has(original)))aliases.set(binding.name.text,original);
      }
    }
    ts.forEachChild(node,collectLocalAliases);
  }
  collectLocalAliases(sf);
  function optionsMap(arg){
    if(!arg||!ts.isObjectLiteralExpression(arg))return undefined;
    const map=new Map();
    for(const p of arg.properties){
      if(ts.isSpreadAssignment(p)||!p.name||ts.isComputedPropertyName(p.name)) {map.clear();map.set('*',true);continue;}
      const name=propertyName(p.name), value=ts.isPropertyAssignment(p)?p.initializer:ts.isShorthandPropertyAssignment(p)?p.name:undefined;
      map.set(name,value);
    }
    return map;
  }
  const fixedSeatOrder=fields=>fields.get('preserveRosterOrder')?.kind===ts.SyntaxKind.TrueKeyword&&
    (fields.has('randomizeInitialSeats')?fields.get('randomizeInitialSeats')?.kind===ts.SyntaxKind.FalseKeyword:!fields.has('*'));
  const hasPurpose=(purpose,scopeText)=>{
    if(purpose==='draft')return /draft|3x|pick|offered/i.test(scopeText);
    if(purpose==='seat-shuffle')return /seat|shuffle|order/i.test(scopeText);
    return /random|roster|catalog|pool|admission|selection/i.test(scopeText);
  };
  function report(node,category){hits.push({file,scope:scope(node),category,expression:normalized(node,sf),line:sf.getLineAndCharacterOfPosition(node.getStart(sf)).line+1});}
  function visit(n){
    if(ts.isCallExpression(n)||ts.isNewExpression(n)){
      const {name,trusted:isTrusted}=nameOf(n.expression),args=n.arguments??[];
      if(rawNames.has(name)&&!(name==='createRoom'&&!/\bhub\b/.test(n.expression.getText(sf)))&&!isSharedImplementation(file,n,name)){
        const arg=args[0],nested=arg&&ts.isCallExpression(arg)?nameOf(arg.expression):{};
        if(nested.trusted&&nested.name==='historicalFixtureRoster')report(n,'new-unversioned-historical-roster');
        else if(nested.trusted&&nested.name==='scenarioFixtureOptions'){
          const nestedArgs=arg.arguments;
          if(!nestedArgs[0]||!ts.isStringLiteral(nestedArgs[0])||!nestedArgs[1]||!ts.isNumericLiteral(nestedArgs[1]))report(n,'new-unversioned-scenario');
        }else{
          const fields=optionsMap(arg);
          if(!fields||!fields.has('startingMasterIds')||!fields.has('startingServantIds'))report(n,'new-ambiguous-roster');
          else if(!stableArray(fields.get('startingMasterIds'))||!stableArray(fields.get('startingServantIds')))report(n,'new-dynamic-roster');
          else if(!fixedSeatOrder(fields))report(n,'new-unfixed-order');
        }
      }
      if(sharedNames.has(name)){
        if(!isTrusted)report(n,'new-untrusted-fixture-helper');
        else if(name===catalogHelper){
          if(file!==catalogFile||scope(n)!==catalogScope||args.length!==0||!ts.isIdentifier(n.expression)||n.expression.text!==catalogHelper)
            report(n,'new-unproven-catalog-coverage');
        }
        else if(name==='createRandomRosterSession')report(n,'new-legacy-random-route');
        else if(name==='createHistoricalFixtureSession')report(n,'new-unversioned-historical-roster');
        else if(name==='createIntentionalRandomSession'||name==='createIntentionalRandomRoom'){
          const purpose=args[0]&&ts.isStringLiteral(args[0])?args[0].text:undefined;
          if(!['catalog-admission','random-roster','seat-shuffle','draft'].includes(purpose)||!hasPurpose(purpose,scope(n)))report(n,'new-unproven-random-purpose');
        }else if(name==='draftOfferingMaster'&&!hasPurpose('draft',scope(n)))report(n,'new-unproven-draft-purpose');
        else if(name==='createScenarioSession'||name==='createScenarioRoom'){
          if(!args[0]||!ts.isStringLiteral(args[0])||!args[1]||!ts.isNumericLiteral(args[1])||!args[2]||!ts.isStringLiteral(args[2])||
            !(name==='createScenarioSession'?['complete','pending']:['lobby']).includes(args[2].text))report(n,'new-unversioned-scenario');
          const fields=optionsMap(args[3]);
          if(args[3]&&(!fields||fields.has('*')||['seed','startingMasterIds','startingServantIds','preserveRosterOrder','randomizeInitialSeats'].some(k=>fields.has(k))))report(n,'new-scenario-roster-override');
        }else if(name==='createPostOpeningSession'){
          if(!args[0]){report(n,'new-unfixed-helper-order');ts.forEachChild(n,visit);return;}
          const fields=optionsMap(args[0]);
          if(!fields||(fields.has('*')&&!(fields.has('startingMasterIds')&&fields.has('startingServantIds')&&fields.get('preserveRosterOrder')?.kind===ts.SyntaxKind.TrueKeyword))||
            ['startingMasterIds','startingServantIds'].some(k=>fields.has(k)&&!stableArray(fields.get(k))))report(n,'new-dynamic-helper-roster');
          else if(!fixedSeatOrder(fields))report(n,'new-unfixed-helper-order');
        }
      }
    }
    ts.forEachChild(n,visit);
  }
  visit(sf);return hits;
}

export function compareProspectiveFixtureSources(file,before,after){
  const old=counts(scanProspectiveFixtureSource(file,before));
  const next=counts(scanProspectiveFixtureSource(file,after));
  return [...next].filter(([id,row])=>row.count>(old.get(id)?.count??0)).map(([,row])=>`${file} / ${row.scope} / ${row.category}: ${row.expression}`);
}

/** Compare only changed test files in exact available commits. No production
 * runtime, no baseline additions, no shallow/missing-base fallback. */
export function compareProspectiveFixtureGit(base,head,root=ROOT){
  const git=(...args)=>execFileSync('git',args,{cwd:root,encoding:'utf8',maxBuffer:32*1024*1024});
  for(const sha of [base,head])if(!/^[a-f0-9]{40}$/.test(sha??'')||git('rev-parse','--verify',sha+'^{commit}').trim()!==sha)throw new Error('Exact accessible fixture comparison commits required');
  if(git('rev-parse','--is-shallow-repository').trim()!=='false')throw new Error('Fixture comparison requires full history');
  git('merge-base','--is-ancestor',base,head); // exact tested merge parent, never silently choose another baseline
  const files=git('diff','--name-only','--no-renames','-z','--diff-filter=ACMT',base,head).split('\0').filter(Boolean);
  const read=(sha,file)=>{
    const meta=git('ls-tree','-z',sha,'--',file);if(!meta)return '';
    if(!/^100(?:644|755) blob [0-9a-f]{40}\t/.test(meta))throw new Error('Fixture source is not a regular file: '+file);
    return git('cat-file','blob',sha+':'+file);
  };
  return files.filter(file=>roots.some(dir=>file.startsWith(dir+'/'))&&/\.[cm]?[jt]sx?$/.test(file)&&
    (!file.startsWith('apps/')||/(?:\.test\.|\.spec\.|fixture|test-helper|__tests__)/i.test(file)))
    .flatMap(file=>compareProspectiveFixtureSources(file,read(base,file),read(head,file)));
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
  if (process.argv[2]==='--prospective') {
    const errors=compareProspectiveFixtureGit(process.argv[3],process.argv[4]);
    for(const error of errors)console.error(error);
    process.exitCode=errors.length?1:0;
  } else if (process.argv[2]==='--inventory') process.stdout.write(JSON.stringify(baselineEntries(hits),null,2)+'\n');
  else {
    const errors=verifyFixtureInventory(hits,JSON.parse(readFileSync(join(ROOT,BASELINE),'utf8')));
    for (const error of errors) console.error(error);
    console.log('Roster fixture guard: '+hits.length+' frozen candidate occurrences; '+errors.length+' violations.');
    process.exitCode=errors.length?1:0;
  }
}
