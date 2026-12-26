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
