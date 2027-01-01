import ts from 'typescript';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

export type Category = 'face-state' | 'red-skill' | 'passive-source';
export type Finding = { file: string; function: string; normalizedExpression: string; category: Category; line: number };
export type Entry = Omit<Finding, 'line'> & { count: number; baselineLine?: number; status: 'verified_allow' | 'legacy_baseline' | 'legacy_debt'; reason: string };
const comparisons = new Set([ts.SyntaxKind.EqualsEqualsToken, ts.SyntaxKind.EqualsEqualsEqualsToken, ts.SyntaxKind.ExclamationEqualsToken, ts.SyntaxKind.ExclamationEqualsEqualsToken]);
const logical = new Set([ts.SyntaxKind.AmpersandAmpersandToken, ts.SyntaxKind.BarBarToken, ts.SyntaxKind.QuestionQuestionToken]);
const skillTypes = new Set(['servant_skill', 'master_skill']);
const faceFields = new Set(['faceDown', 'isFaceDown', 'revealedByFaceUpPlay', 'trueNameRevealed']);

function unwrap(node: ts.Node): ts.Node {
  while (ts.isParenthesizedExpression(node) || ts.isNonNullExpression(node) || ts.isAsExpression(node) || ts.isTypeAssertionExpression(node) || ts.isSatisfiesExpression(node)) node = node.expression;
  return node;
}
function literal(node: ts.Node): string | undefined {
  const value = unwrap(node);
  return ts.isStringLiteralLike(value) ? value.text : undefined;
}
function member(node: ts.Node): string | undefined {
  const value=unwrap(node);
  if (ts.isPropertyAccessExpression(value)) return value.name.text;
  if (ts.isElementAccessExpression(value)) return literal(value.argumentExpression);
  return undefined;
}
function nameOf(node: ts.Node): string | undefined {
  if((ts.isClassDeclaration(node)||ts.isClassExpression(node)||ts.isModuleDeclaration(node))&&node.name)return node.name.getText();
  if ((ts.isFunctionDeclaration(node)||ts.isFunctionExpression(node)||ts.isMethodDeclaration(node)||ts.isGetAccessorDeclaration(node)||ts.isSetAccessorDeclaration(node)) && node.name) return node.name.getText();
  if (ts.isArrowFunction(node)||ts.isFunctionExpression(node)) {
    const p=node.parent;
    if (ts.isVariableDeclaration(p)||ts.isPropertyAssignment(p)||ts.isPropertyDeclaration(p)) return p.name.getText();
  }
  return undefined;
}
type ScopeReader = (node: ts.Node) => string;
/** Scope names depend only on the immutable SourceFile, not the evolving alias maps. */
function makeEnclosingFunction(): ScopeReader {
  const scopes = new WeakMap<ts.Node, string>();
  function through(node: ts.Node | undefined): string {
    if (!node) return '';
    const cached = scopes.get(node);
    if (cached !== undefined) return cached;
    const outer = through(node.parent), name = nameOf(node);
    const scope = name ? (outer ? outer + '.' + name : name) : outer;
    scopes.set(node, scope);
    return scope;
  }
  return node => through(node.parent) || '<module>';
}
/** Token normalization removes trivia, not meaningful string content, operators or identifier spelling. */
export function normalize(text: string): string {
  const scanner=ts.createScanner(ts.ScriptTarget.Latest,true,ts.LanguageVariant.Standard,text);
  const tokens:string[]=[];
  for(let k=scanner.scan();k!==ts.SyntaxKind.EndOfFileToken;k=scanner.scan()) tokens.push(scanner.getTokenText());
  return tokens.join(' ');
}
function aliasedFace(node:ts.Node,aliases:ReadonlyMap<string,ReadonlySet<string>>,enclosingFunction:ScopeReader):boolean {
  const n=unwrap(node);
  if(ts.isIdentifier(n))return aliases.get(n.text)?.has(enclosingFunction(n))??false;
  return faceFields.has(member(n)??'');
}
/** A physical flag read in a predicate; mere field assignments, objects, type declarations and
 * serialization are not predicates. For a comparison/negation report the entire atomic branch. */
function facePredicate(node:ts.Node,aliases:ReadonlyMap<string,ReadonlySet<string>>,enclosingFunction:ScopeReader):ts.Node|undefined {
  if(!aliasedFace(node,aliases,enclosingFunction)) return undefined;
  // Avoid visiting the member's name separately, or a property declaration key.
  if(ts.isIdentifier(node) && (ts.isPropertyAccessExpression(node.parent)&&node.parent.name===node ||
    ts.isPropertyAssignment(node.parent)&&node.parent.name===node || ts.isPropertySignature(node.parent)||ts.isBindingElement(node.parent)||ts.isVariableDeclaration(node.parent)&&node.parent.name===node))return undefined;
  let child=node,p=node.parent;
  while(p&&(ts.isParenthesizedExpression(p)||ts.isNonNullExpression(p)||ts.isAsExpression(p)||ts.isTypeAssertionExpression(p)||ts.isSatisfiesExpression(p))){child=p;p=p.parent;}
  if(!p) return undefined;
  if(ts.isPrefixUnaryExpression(p)&&p.operator===ts.SyntaxKind.ExclamationToken){let negation=p;while(ts.isPrefixUnaryExpression(negation.parent)&&negation.parent.operator===ts.SyntaxKind.ExclamationToken)negation=negation.parent;return negation;}
  if(ts.isBinaryExpression(p)) {
    if(comparisons.has(p.operatorToken.kind)) {
      // Shape checks use typeof, handled separately as non-predicate reads.
      return p;
    }
    if(logical.has(p.operatorToken.kind))return child;
    return undefined;
  }
  if((ts.isIfStatement(p)||ts.isWhileStatement(p)||ts.isDoStatement(p))&&p.expression===child)return child;
  if(ts.isForStatement(p)&&p.condition===child)return child;
  if(ts.isSwitchStatement(p)&&p.expression===child)return child;
  if(ts.isArrowFunction(p)&&p.body===child||ts.isReturnStatement(p)&&p.expression===child)return child;
  if(ts.isConditionalExpression(p)&&p.condition===child)return child;
  // Boolean()/filter callbacks and explicit boolean conversion.
  if(ts.isCallExpression(p)&&((ts.isIdentifier(p.expression)&&p.expression.text==='Boolean')||isObjectIsCall(p)))return p;
  return undefined;
}
function isObjectIsCall(node:ts.CallExpression):boolean {
  const call=unwrap(node.expression);
  return (ts.isPropertyAccessExpression(call)||ts.isElementAccessExpression(call))&&member(call)==='is'&&ts.isIdentifier(call.expression)&&call.expression.text==='Object';
}
type StaticAliases=ReadonlyMap<string,ReadonlyMap<string,readonly string[]>>;
/** Only local literal/array/Set bindings, no arbitrary evaluation of program code. */
function staticValues(node:ts.Node,values:StaticAliases,enclosingFunction:ScopeReader):string[]{
  const n=unwrap(node),direct=literal(n);if(direct!==undefined)return [direct];
  if(ts.isIdentifier(n))return [...(values.get(n.text)?.get(enclosingFunction(n))??[])];
  if(ts.isArrayLiteralExpression(n))return n.elements.flatMap(element=>staticValues(element,values,enclosingFunction));
  if(ts.isNewExpression(n)&&ts.isIdentifier(n.expression)&&n.expression.text==='Set'&&n.arguments?.length===1)return staticValues(n.arguments[0]!,values,enclosingFunction);
  return [];
}
function comparedLiteral(node:ts.Node,aliases:StaticAliases,enclosingFunction:ScopeReader):string[] {
  if(ts.isBinaryExpression(node)&&comparisons.has(node.operatorToken.kind))return [...staticValues(node.left,aliases,enclosingFunction),...staticValues(node.right,aliases,enclosingFunction)];
  if(ts.isCaseClause(node))return staticValues(node.expression,aliases,enclosingFunction);
  if(ts.isCallExpression(node)) {
    if(isObjectIsCall(node))return node.arguments.flatMap(arg=>staticValues(arg,aliases,enclosingFunction));
    const call=unwrap(node.expression);
    if(ts.isPropertyAccessExpression(call)||ts.isElementAccessExpression(call)) {
      const op=member(call);if(!['includes','some','startsWith','endsWith','indexOf','has'].includes(op??''))return [];
      return [...staticValues(call.expression,aliases,enclosingFunction),...node.arguments.flatMap(arg=>staticValues(arg,aliases,enclosingFunction))];
    }
  }
  return [];
}
function categories(node:ts.Node,aliases:StaticAliases,enclosingFunction:ScopeReader):Category[] {
  const values=comparedLiteral(node,aliases,enclosingFunction);
  const labelComparison=ts.isBinaryExpression(node)&&comparisons.has(node.operatorToken.kind)&&[node.left,node.right].some(value=>member(value)==='typeLabel');
  const labelMethod=ts.isCallExpression(node)&&(ts.isPropertyAccessExpression(node.expression)||ts.isElementAccessExpression(node.expression))&&member(node.expression.expression)==='typeLabel'&&['includes','startsWith','endsWith','indexOf'].includes(member(node.expression)??'');
  const result:Category[]=[];
  if(values.some(v=>skillTypes.has(v)))result.push('red-skill');
  if(labelComparison||labelMethod||values.some(v=>v==='ability_only'||v.includes('被动')))result.push('passive-source');
  return result;
}
export function scanSource(file:string,text:string):Finding[] {
  const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
  const enclosingFunction=makeEnclosingFunction();
    const result:Finding[]=[];const seen=new Set<string>();
  // Local direct aliases and destructured property aliases, not global/interprocedural dataflow.
  // Gather first so later references and simple chained aliases are classified consistently.
  const declarations:(ts.VariableDeclaration|ts.ParameterDeclaration|ts.BinaryExpression)[]=[];
  // Preserve preorder while alias resolution runs. Only these nodes can enter
  // facePredicate, comparedLiteral or the typeLabel checks in categories.
  const candidates:ts.Node[]=[];
  const collect=(node:ts.Node)=>{
    if(ts.isIdentifier(node)||ts.isPropertyAccessExpression(node)||ts.isElementAccessExpression(node)||
       ts.isBinaryExpression(node)||ts.isCaseClause(node)||ts.isCallExpression(node)) candidates.push(node);
    if(ts.isVariableDeclaration(node)||ts.isParameter(node)||ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.EqualsToken&&ts.isIdentifier(node.left))declarations.push(node);
    ts.forEachChild(node,collect);
  };collect(source);
  const aliases=new Map<string,Set<string>>();const literalAliases=new Map<string,Map<string,string[]>>();
  const scopedDeclarations=declarations.map(declaration=>({declaration,scope:enclosingFunction(declaration)}));
  let changed=true;
  while(changed){changed=false;
    for(const {declaration,scope} of scopedDeclarations){
      const remember=(name:string)=>{const scopes=aliases.get(name)??new Set<string>();if(!scopes.has(scope)){scopes.add(scope);aliases.set(name,scopes);changed=true;}};
      const rememberLiterals=(name:string,items:readonly string[])=>{if(items.length===0)return;const scopes=literalAliases.get(name)??new Map<string,string[]>();const old=scopes.get(scope)??[];const all=[...new Set([...old,...items])];if(all.length!==old.length){scopes.set(scope,all);literalAliases.set(name,scopes);changed=true;}};
      const binding=(name:ts.BindingName)=>{if(ts.isObjectBindingPattern(name))for(const element of name.elements){
        const property=element.propertyName??element.name;
        if(ts.isIdentifier(element.name)&&(ts.isIdentifier(property)||ts.isStringLiteral(property))&&faceFields.has(property.text))remember(element.name.text);
        else binding(element.name);
      }else if(ts.isArrayBindingPattern(name))for(const element of name.elements)if(ts.isBindingElement(element))binding(element.name);};
      const name=ts.isBinaryExpression(declaration)?declaration.left:declaration.name;
      const initializer=ts.isBinaryExpression(declaration)?declaration.right:declaration.initializer;
      if(ts.isIdentifier(name)&&initializer){if(aliasedFace(initializer,aliases,enclosingFunction))remember(name.text);rememberLiterals(name.text,staticValues(initializer,literalAliases,enclosingFunction));}
      else if(ts.isObjectBindingPattern(name)||ts.isArrayBindingPattern(name))binding(name);
    }
  }
  const add=(node:ts.Node,category:Category)=>{
    const index=node.getStart(source);const id=`${category}:${index}:${node.end}`;
    if(seen.has(id))return;seen.add(id);
    result.push({file,function:enclosingFunction(node),normalizedExpression:normalize(ts.isCaseClause(node)&&ts.isCaseBlock(node.parent)&&ts.isSwitchStatement(node.parent.parent)?'switch ('+node.parent.parent.expression.getText(source)+') case '+node.expression.getText(source):node.getText(source)),category,line:source.getLineAndCharacterOfPosition(index).line+1});
  };
  for(const node of candidates){
    if(ts.isPropertyAccessExpression(node)||ts.isElementAccessExpression(node)||ts.isIdentifier(node)){
      const predicate=facePredicate(node,aliases,enclosingFunction);if(predicate)add(predicate,'face-state');
    } else {
      for(const category of categories(node,literalAliases,enclosingFunction))add(node,category);
    }
  }
  return result;
}
function files(directory:string):string[]{
  return readdirSync(directory,{withFileTypes:true}).flatMap(entry=>{
    const path=join(directory,entry.name);
    return entry.isDirectory()?entry.name==='__tests__'?[]:files(path):entry.name.endsWith('.ts')&&!entry.name.endsWith('.test.ts')&&!entry.name.endsWith('.d.ts')?[path]:[];
  });
}
export function scanRuntime(root:string):Finding[]{
  return ['ability','core'].flatMap(folder=>files(join(root,folder))).sort().flatMap(file=>scanSource(relative(root,file).split(sep).join('/'),readFileSync(file,'utf8')));
}
const key=(row:Pick<Finding,'file'|'function'|'normalizedExpression'|'category'>)=>JSON.stringify([row.file,row.function,row.normalizedExpression,row.category]);
const gateNames:Record<Category,string>={
  'face-state':'#856 明暗/公开检视门禁', 'red-skill':'#857 红背技能分类门禁', 'passive-source':'#860 原生被动/Active来源门禁',
};
const recommendations:Record<Category,string>={
  'face-state':'规则明置请走 skillCurrentlyFaceUp / isSkillZoneFaceDown（packages/rules/src/ability/interpreter.ts）；公开权限仍须复核 visibility 与受众投影；物理攻击使用 isActiveCardSource。',
  'red-skill':'共享入口 isRedSkillCard（packages/rules/src/ability/skill-copy-stance.ts）；区域/所有权或从者专属判定须独立说明。',
  'passive-source':'使用 isActiveAbilitySource / isActiveCardSource（packages/rules/src/core/card-source-state.ts）和 interpreter.ts 现有 canActivate/canActivateWithAvailableValues 阶段入口；外部走合法动作及提交，不直接调用内部函数。',
};
const gateRisks:Record<Category,string>={
  'face-state':'原始暗置标志不证明规则明置或合法公开，可能误选或泄露未授权牌面。',
  'red-skill':'宽泛技能类型可能误选、计数或禁止非红背原生御主能力。',
  'passive-source':'仅按标签推断来源可能让未打出、已关闭或非本人来源误发动。',
};
function diagnostic(f:Finding,reason:string):string {
  return `位置：packages/rules/src/${f.file}:${f.line} / ${f.function}\n原因：绕过 ${gateNames[f.category]} 的疑似候选；${reason}；${f.normalizedExpression}；风险：${gateRisks[f.category]}\n替代：请改用共享入口（或核明独立语义）：${recommendations[f.category]}`;
}
/** Exact multiset. A retired entry is an error too: delete it deliberately with migration. */
export function compare(actual:readonly Finding[],baseline:readonly Entry[]):string[]{
  const errors:string[]=[];const remaining=new Map<string,{entry:Entry;count:number}>();
  for(const entry of baseline){const k=key(entry);
    if(remaining.has(k)||!Number.isInteger(entry.count)||entry.count<1||!entry.reason.trim()||!['verified_allow','legacy_baseline','legacy_debt'].includes(entry.status)){
      errors.push(diagnostic({...entry,line:entry.baselineLine??0},'白名单重复或无有效计数/分类/理由'));continue;}
    remaining.set(k,{entry,count:entry.count});
  }
  for(const f of actual){const row=remaining.get(key(f));if(!row||row.count===0)errors.push(diagnostic(f,'新增或重复的未登记条件读口'));else row.count--;}
  for(const {entry,count} of remaining.values())if(count>0)errors.push(diagnostic({...entry,line:entry.baselineLine??0},`过期白名单（${count}个已不存在）`));
  return errors;
}