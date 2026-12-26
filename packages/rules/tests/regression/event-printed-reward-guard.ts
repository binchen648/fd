import ts from 'typescript';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { normalize } from './gate-ast-guard.ts';

const FIELD = 'printedReward';
const CATEGORY = 'raw-event-printed-reward-read' as const;
export interface PrintedRewardFinding {
  file: string;
  function: string;
  normalizedExpression: string;
  category: typeof CATEGORY;
  line: number;
}
export type PrintedRewardEntry = Omit<PrintedRewardFinding,'line'> & {
  count: number;
  baselineLine: number;
  status: 'verified_allow' | 'legacy_debt';
  reason: string;
};

function unwrap(n: ts.Node): ts.Node {
  while (ts.isParenthesizedExpression(n) || ts.isNonNullExpression(n) || ts.isAsExpression(n) ||
    ts.isTypeAssertionExpression(n) || ts.isSatisfiesExpression(n)) n=n.expression;
  return n;
}

function namedScope(n: ts.Node): string|undefined {
  if ((ts.isFunctionDeclaration(n)||ts.isFunctionExpression(n)||ts.isMethodDeclaration(n)||
    ts.isGetAccessorDeclaration(n)||ts.isSetAccessorDeclaration(n)||ts.isClassDeclaration(n)||
    ts.isClassExpression(n)||ts.isModuleDeclaration(n)) && n.name) return n.name.getText();
  if (ts.isArrowFunction(n)||ts.isFunctionExpression(n)) {
    const p=n.parent;
    if(ts.isVariableDeclaration(p)||ts.isPropertyAssignment(p)||ts.isPropertyDeclaration(p))return p.name.getText();
  }
}
function scopeOf(n:ts.Node):string {
  const names:string[]=[];
  for(let p:ts.Node|undefined=n.parent;p;p=p.parent){const name=namedScope(p);if(name)names.unshift(name);}
  return names.join('.')||'<module>';
}

/** Single-file lexical binding, only needed for static computed property
 * aliases. No dependency resolution, game imports or runtime execution. */
function symbolLookup(file:string,source:ts.SourceFile) {
  const program=ts.createProgram([file],{noLib:true,noResolve:true},{
    getSourceFile:name=>name===file?source:undefined,
    getDefaultLibFileName:()=>'',writeFile:()=>{},getCurrentDirectory:()=>'',getDirectories:()=>[],
    fileExists:name=>name===file,readFile:name=>name===file?source.text:undefined,
    getCanonicalFileName:name=>name,useCaseSensitiveFileNames:()=>true,getNewLine:()=> '\n',
  });
  const checker=program.getTypeChecker();
  return (name:ts.Identifier)=>checker.getSymbolAtLocation(name);
}

function writeOnly(n:ts.Node):boolean {
  let target=n,p=n.parent;
  while(p&&(ts.isParenthesizedExpression(p)||ts.isNonNullExpression(p)||ts.isAsExpression(p)||
    ts.isTypeAssertionExpression(p)||ts.isSatisfiesExpression(p))){target=p;p=p.parent;}
  if(p && (ts.isPropertyAssignment(p)&&p.initializer===target&&assignmentPattern(p) ||
    ts.isArrayLiteralExpression(p)&&assignmentContainer(p)))return true;
  return !!p && (ts.isBinaryExpression(p)&&p.left===target&&p.operatorToken.kind===ts.SyntaxKind.EqualsToken ||
    ts.isDeleteExpression(p)&&p.expression===target);
}

/** A left-hand object pattern such as ({ printedReward: value } = entry)
 * reads the selected property. A literal { printedReward: value } does not. */
function assignmentPattern(n:ts.Node):boolean {
  return ts.isObjectLiteralExpression(n.parent)&&assignmentContainer(n.parent);
}
function assignmentContainer(root:ts.Node):boolean {
  let child=root;
  for(let p=child.parent;p;p=p.parent){
    if(ts.isBinaryExpression(p))return p.left===child&&p.operatorToken.kind===ts.SyntaxKind.EqualsToken;
    if(ts.isParenthesizedExpression(p)||ts.isObjectLiteralExpression(p)||ts.isArrayLiteralExpression(p)||
      (ts.isPropertyAssignment(p)&&p.initializer===child)){child=p;continue;}
    return false;
  }
  return false;
}

export function scanEventPrintedRewardSource(file:string,text:string):PrintedRewardFinding[] {
  const source=ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
  const rows:PrintedRewardFinding[]=[];
  let hasKeyLiteral=false;
  const assignments:Array<{name:ts.Identifier;value:ts.Expression}>=[];
  function collect(n:ts.Node){
    if(ts.isStringLiteralLike(n)&&n.text===FIELD)hasKeyLiteral=true;
    if(ts.isVariableDeclaration(n)&&ts.isIdentifier(n.name)&&n.initializer)assignments.push({name:n.name,value:n.initializer});
    if(ts.isBinaryExpression(n)&&n.operatorToken.kind===ts.SyntaxKind.EqualsToken&&ts.isIdentifier(n.left))
      assignments.push({name:n.left,value:n.right});
    ts.forEachChild(n,collect);
  }
  collect(source);
  let lookup:ReturnType<typeof symbolLookup>|undefined;
  let aliases:Map<ts.Symbol,ts.Expression[]>|undefined;
  function key(n:ts.Node|undefined,seen=new Set<ts.Symbol>()):boolean {
    if(!n)return false;
    const v=unwrap(n);
    if(ts.isStringLiteralLike(v))return v.text===FIELD;
    if(!ts.isIdentifier(v)||!hasKeyLiteral)return false;
    if(!lookup){
      lookup=symbolLookup(file,source);aliases=new Map();
      for(const {name,value} of assignments){const sym=lookup(name);if(sym)aliases.set(sym,[...(aliases.get(sym)??[]),value]);}
    }
    const sym=lookup(v);
    if(!sym||seen.has(sym))return false;
    // Conservative for mutable aliases: any lexically bound static write of
    // this key is a candidate. Arbitrary cross-file/runtime-computed keys
    // are not inferred.
    return (aliases!.get(sym)??[]).some(value=>key(value,new Set([...seen,sym])));
  }
  function property(n:ts.PropertyName|ts.BindingName):boolean {
    return ts.isIdentifier(n)?n.text===FIELD:ts.isStringLiteralLike(n)?n.text===FIELD:
      ts.isComputedPropertyName(n)?key(n.expression):false;
  }
  function report(n:ts.Node){
    rows.push({file,function:scopeOf(n),normalizedExpression:normalize(n.getText(source)),category:CATEGORY,
      line:source.getLineAndCharacterOfPosition(n.getStart(source)).line+1});
  }
  function visit(n:ts.Node){
    if((ts.isPropertyAccessExpression(n)&&n.name.text===FIELD||ts.isElementAccessExpression(n)&&key(n.argumentExpression))
      &&!writeOnly(n))report(n);
    else if(ts.isBindingElement(n)&&ts.isObjectBindingPattern(n.parent)&&!n.dotDotDotToken&&property(n.propertyName??n.name))report(n);
    else if((ts.isPropertyAssignment(n)||ts.isShorthandPropertyAssignment(n))&&assignmentPattern(n)&&property(n.name))report(n);
    ts.forEachChild(n,visit);
  }
  visit(source);
  return rows;
}

export function scanEventPrintedRewards(root:string):PrintedRewardFinding[] {
  function walk(dir:string):string[]{
    return readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(e=>{
      const path=join(dir,e.name);
      if(e.isDirectory())return e.name==='__tests__'||e.name==='tests'?[]:walk(path);
      return e.isFile()&&e.name.endsWith('.ts')&&!/\.(?:d|test|spec)\.ts$/.test(e.name)?[path]:[];
    });
  }
  return walk(root).flatMap(path=>scanEventPrintedRewardSource(relative(root,path).split(sep).join('/'),readFileSync(path,'utf8')));
}

const ENTRY_KEYS=new Set(['file','function','normalizedExpression','category','baselineLine','count','status','reason']);
const identity=(r:Omit<PrintedRewardFinding,'line'>)=>JSON.stringify([r.file,r.function,r.normalizedExpression,r.category]);
const message=(r:Pick<PrintedRewardFinding,'file'|'function'|'normalizedExpression'>,line:number,reason:string)=>
  `位置：packages/rules/src/${r.file}:${line} / ${r.function}\n原因：${reason}（${r.normalizedExpression}）\n替代：请改用共享入口 getEventPrintedReward(pack, eventCardId)（packages/rules/src/ability/event-printed-reward.ts）；已迁移则删除过期登记。`;

export function compareEventPrintedRewards(actual:readonly PrintedRewardFinding[],baseline:readonly PrintedRewardEntry[]):string[]{
  const errors:string[]=[], found=new Map<string,PrintedRewardFinding[]>(), registered=new Map<string,PrintedRewardEntry>();
  for(const row of actual){const id=identity(row);found.set(id,[...(found.get(id)??[]),row]);}
  for(const row of baseline){
    const id=identity(row);
    if(registered.has(id)){
      errors.push(message(row,row.baselineLine,'白名单重复：不能重复登记同一个印刷战果读取'));
      continue;
    }
    if(Object.keys(row).some(key=>!ENTRY_KEYS.has(key))||row.category!==CATEGORY||!['verified_allow','legacy_debt'].includes(row.status)||
      !Number.isSafeInteger(row.count)||row.count<1||!Number.isSafeInteger(row.baselineLine)||row.baselineLine<1||
      typeof row.reason!=='string'||!row.reason.trim()){
      errors.push(message(row,row.baselineLine,'无效白名单条目：必须精确分类、计数及记录原因'));
      continue;
    }
    registered.set(id,row);
  }
  for(const [id,hits] of found){
    const count=registered.get(id)?.count??0;
    if(hits.length>count)errors.push(message(hits[count]!,hits[count]!.line,
      '绕过事件印刷战果公共门禁：新增或增量原始读取，可能混淆印刷值、变量X、当前效果与实际结算'));
  }
  for(const [id,row] of registered){
    if((found.get(id)?.length??0)<row.count)errors.push(message(row,row.baselineLine,
      '过期白名单：原始读取已消失或减少，必须同步收缩登记'));
  }
  return errors;
}
