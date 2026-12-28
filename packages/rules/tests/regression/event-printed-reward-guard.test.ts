import { expect, it } from 'vitest';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import baseline from './event-printed-reward-guard-baseline.json';
import { compareEventPrintedRewards, scanEventPrintedRewardSource, scanEventPrintedRewards, type PrintedRewardEntry } from './event-printed-reward-guard';

const file='ability/example.ts';
const scan=(source:string)=>scanEventPrintedRewardSource(file,source);

it('recognizes property, optional, bracket, lexically bound static aliases, destructure and assignment-pattern reads',()=>{
  const rows=scan(`
function rule(pack:any) {
  const entry=pack.eventCatalog?.['id'];
  const key='printedReward'; let alias:any; alias=key;
  const direct=entry?.printedReward;
  const literal=entry['printedReward'];
  const computed=entry[alias];
  const {printedReward: value}=entry;
  const {nested:{['printedReward']: inner}}=pack;
  let dest; ({printedReward: dest}=entry);
  function shadow(alias:any){return entry[alias]}
  return direct+literal+computed+value+inner+dest;
}
`);
  expect(rows.map(r=>r.normalizedExpression)).toEqual([
    'entry ?. printedReward',
    "entry [ 'printedReward' ]",
    'entry [ alias ]',
    'printedReward : value',
    "[ 'printedReward' ] : inner",
    'printedReward : dest',
  ]);
  expect(rows.every(r=>r.function==='rule')).toBe(true);
});

it('ignores declared or write-only metadata and a shared query; compound assignment is a value read',()=>{
  expect(scan(`
interface Face{printedReward?:number}
const data={printedReward:4};
function writeOnly(face:Face) { face.printedReward=3; delete face.printedReward; ({other:face.printedReward}=data); ([face.printedReward]=[2]); }
function shared(pack:any,id:string){return getEventPrintedReward(pack,id);}
function label(data:any){return data.other;}
`)).toEqual([]);
  expect(scan('function readBeforeWrite(x:any){x.printedReward+=1;}').map(r=>r.normalizedExpression)).toEqual(['x . printedReward']);
});

it('takes scope from a real named helper, including nested and class methods',()=>{
  const rows=scan('class Match { gate(c:any){const read=()=>c.printedReward; return read();} }');
  expect(rows).toMatchObject([{function:'Match.gate.read',line:1}]);
});

it('blocks an additional raw read with exact three-part repair guidance',()=>{
  const rows=scan('function rule(data:any){return data.printedReward <= 2;}');
  const errors=compareEventPrintedRewards(rows,[]);
  expect(errors).toHaveLength(1);
  expect(errors[0]!.split('\n')).toEqual([
    expect.stringContaining('位置：packages/rules/src/ability/example.ts:1 / rule'),
    expect.stringContaining('原因：绕过事件印刷战果公共门禁'),
    expect.stringContaining('替代：请改用共享入口 getEventPrintedReward(pack, eventCardId)（packages/rules/src/ability/event-printed-reward.ts）'),
  ]);
});

it('requires an exact multiset; duplicates, additions, reduced/deleted reads and stale entries fail',()=>{
  const [hit]=scan('function rule(data:any){return data.printedReward;}');
  const {line,...identity}=hit!;
  const row:PrintedRewardEntry={...identity,baselineLine:line,count:1,status:'legacy_debt',reason:'reviewed deferred read'};
  expect(compareEventPrintedRewards([hit!],[row])).toEqual([]);
  expect(compareEventPrintedRewards([hit!,hit!],[row])[0]).toContain('新增或增量原始读取');
  expect(compareEventPrintedRewards([hit!],[{...row,count:2}])[0]).toContain('过期白名单');
  expect(compareEventPrintedRewards([],[row])[0]).toContain('过期白名单');
  expect(compareEventPrintedRewards([hit!],[row,row])[0]).toContain('白名单重复');
  expect(compareEventPrintedRewards([hit!],[{...row,reason:''}])[0]).toContain('无效白名单条目');
  expect(compareEventPrintedRewards([hit!],[{...row,approvedBy:'self'} as PrintedRewardEntry])[0]).toContain('无效白名单条目');
});

it('freezes only the independently reviewed exact printed-value read sites of production rules/src',()=>{
  const root=fileURLToPath(new URL('../../src/',import.meta.url));
  const findings=scanEventPrintedRewards(root);
  expect(findings.some(f=>f.file.includes('/__tests__/')||path.basename(f.file).endsWith('.test.ts'))).toBe(false);
  expect(compareEventPrintedRewards(findings,baseline as PrintedRewardEntry[])).toEqual([]);
});

// Physical event insertion shares one identity registration path. The exact
// residual raw writers are ordinary opening, offline deferred opening, ruins
// (not executable event rules), and restoration of an already buried entity.
import ts from 'typescript';
import { readFileSync, readdirSync } from 'node:fs';
function rawEventPlacementWriters(file: string, source: string): string[] {
  const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true);
  const hits:string[]=[];
  const access=(node:ts.Node):{name:string;receiver:ts.Expression}|undefined=>
    ts.isPropertyAccessExpression(node)?{name:node.name.text,receiver:node.expression}:
    ts.isElementAccessExpression(node)&&ts.isStringLiteral(node.argumentExpression)?{name:node.argumentExpression.text,receiver:node.expression}:undefined;
  const property=(node:ts.Node,name:string):boolean=>access(node)?.name===name;
  function placementArray(node:ts.Node):boolean {
    if(property(node,'eventPlacements'))return true;
    const chain=ts.isCallExpression(node)?access(node.expression):undefined;
    return !!chain&&['filter','map','slice'].includes(chain.name)&&placementArray(chain.receiver);
  }
  function visit(node:ts.Node,fn='') {
    if ((ts.isFunctionDeclaration(node)||ts.isMethodDeclaration(node))&&node.name) fn=node.name.getText(tree);
    const record=(kind:string)=>hits.push(`${file}:${fn}:${kind}`);
    if(ts.isCallExpression(node)) {
      const method=access(node.expression);
      if(method&&placementArray(method.receiver)&&(['push','unshift','concat','fill','copyWithin'].includes(method.name)||method.name==='splice'&&node.arguments.length>2))record(method.name);
    }
    if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.EqualsToken&&ts.isElementAccessExpression(node.left)&&property(node.left.expression,'eventPlacements')) record('replace');
    if(ts.isBinaryExpression(node)&&node.operatorToken.kind===ts.SyntaxKind.EqualsToken&&property(node.left,'eventPlacements')&&ts.isArrayLiteralExpression(node.right)&&node.right.elements.length) record('array-replace');
    ts.forEachChild(node,child=>visit(child,fn));
  }
  visit(tree);return hits;
}
it('confines physical special event insertion to registerEventRulePlacement without granting visibility or changing offline reveal ordering',()=>{
  expect(rawEventPlacementWriters('probe.ts',`function append(s:any){s.eventPlacements.push({});s.eventPlacements['push']({});s['eventPlacements'].unshift({});s.eventPlacements.splice(1,0,{});s.eventPlacements[0]={};s.eventPlacements=[...s.eventPlacements,{}];s.eventPlacements.splice(0,1);}`)).toEqual([
    'probe.ts:append:push','probe.ts:append:push','probe.ts:append:unshift','probe.ts:append:splice','probe.ts:append:replace','probe.ts:append:array-replace',
  ]);
  const root=fileURLToPath(new URL('../../src/',import.meta.url));
  function files(folder:string):string[]{return readdirSync(folder,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()&&entry.name!=='__tests__'?files(path.join(folder,entry.name)):entry.isFile()&&entry.name.endsWith('.ts')&&!entry.name.endsWith('.test.ts')?[path.join(folder,entry.name)]:[]);}
  const hits=files(root).flatMap(file=>{const text=readFileSync(file,'utf8');return text.includes('eventPlacements')?rawEventPlacementWriters(path.relative(root,file).replaceAll('\\','/'),text):[];});
  expect(hits.sort()).toEqual([
    'ability/event-rule.ts:registerEventRulePlacement:push',
    'ability/interpreter.ts:finishNitocrisRestoration:push',
    'ability/interpreter.ts:settleCivilizationRuins:concat',
    'core/game-loop.ts:finishCoreActionReveal:replace',
    'core/game-loop.ts:runRoundStartSystems:concat',
    'match-session.ts:startRound:push',
    'match-session.ts:recordEventPlacement:push',
    'match-session.ts:recordEventPlacement:replace',
  ].sort());
  const core=readFileSync(path.join(root,'core/game-loop.ts'),'utf8');
  const entry=core.slice(core.indexOf('function finishCoreActionReveal('),core.indexOf('function finishCoreActionReveal(')+3500);
  expect(entry.indexOf('initializeEventRulePlacements(')).toBeGreaterThanOrEqual(0);
  expect(entry.indexOf('initializeEventRulePlacements(')).toBeLessThan(entry.indexOf('continueActionReveals('));
  const session=readFileSync(path.join(root,'match-session.ts'),'utf8');
  const opening=session.slice(session.indexOf('private recordEventPlacement('),session.indexOf('private recordEventPlacement(')+3000);
  expect(opening.indexOf('initializeEventRulePlacements(')).toBeGreaterThanOrEqual(0);
  expect(opening.indexOf('initializeEventRulePlacements(')).toBeLessThan(opening.indexOf('announceEventPlacementReveal('));
});
