import ts from 'typescript';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { compare, scanRuntime, scanSource, type Category, type Entry } from './gate-ast-guard';

const root=fileURLToPath(new URL('../../src/',import.meta.url));
const baselineUrl=new URL('./gate-ast-guard-baseline.json',import.meta.url);
const scan=(code:string)=>scanSource('ability/example.ts',code);
const expressions=(code:string,category:Category)=>scan(code).filter(f=>f.category===category).map(f=>f.normalizedExpression);

it('finds raw face truth tests, optional/computed access, reverse comparisons, combinations and direct/ destructured aliases',()=>{
  const input=`function test(c:any,s:any) {
    if (c?.faceDown === false || false === c['faceDown']) return true;
    const {faceDown: dark}=s; const alias=c.faceDown;
    if (!!dark && !alias) return true;
    return c?.['revealedByFaceUpPlay'] ? true : false;
  }`;
  expect(expressions(input,'face-state')).toEqual([
    'c ?. faceDown === false', "false === c [ 'faceDown' ]", '! ! dark', '! alias', "c ?. [ 'revealedByFaceUpPlay' ]",
  ]);
  expect(scan(input).every(f=>f.function==='test'&&f.line>0)).toBe(true);
  expect(expressions('function f(c:any) { c.faceDown = true; const dto={faceDown:false}; return skillCurrentlyFaceUp(s,c) && isActiveCardSource(s,c.id); }','face-state')).toEqual([]);
});
it('finds red-skill comparison and literal membership without treating shared gate calls, definitions or other types as bypasses',()=>{
  expect(expressions(`function f(d:any) {return d?.cardType === 'master_skill' || 'servant_skill' === d['cardType'] || ['servant_skill','master_skill'].includes(d.cardType) || new Set(['master_skill']).has(d.cardType);}`,'red-skill')).toEqual([
    "d ?. cardType === 'master_skill'", "'servant_skill' === d [ 'cardType' ]", "[ 'servant_skill' , 'master_skill' ] . includes ( d . cardType )", "new Set ( [ 'master_skill' ] ) . has ( d . cardType )",
  ]);
  expect(expressions(`function f(d:any){const example={cardType:'master_skill'};return isRedSkillCard(d) || d.cardType==='event';}`,'red-skill')).toEqual([]);
});
it('finds native passive label/ability-only inference, including reverse and bracket access, but not actual shared eligibility checks',()=>{
  expect(expressions(`function f(d:any) {if ('ability_only' === d?.playTiming.mode && d['cardFace']['typeLabel'] === '\\u88ab\\u52a8') return true; return d.cardFace.typeLabel.includes('被动');}`,'passive-source')).toEqual([
    "'ability_only' === d ?. playTiming . mode", "d [ 'cardFace' ] [ 'typeLabel' ] === '\\u88ab\\u52a8'", "d . cardFace . typeLabel . includes ( '被动' )",
  ]);
  expect(expressions(`function f(s:any,c:any,a:any){const data={mode:'ability_only',typeLabel:'被动'};return isOwnedNativeSkillSlot(s,c)&&canActivateWithAvailableValues(s,c.id,a);}`,'passive-source')).toEqual([]);
});
it('guards local parameter and nested destructuring, assignment aliases, direct Object.is, literal and Set aliases and switch cases',()=>{
  const face=`function f({faceDown:dark}:any,c:any){const {state:{faceDown:hidden}}=c;let x;x=c.faceDown;return !dark&&!hidden&&!x&&Object.is(c.faceDown,false);}`;
  expect(expressions(face,'face-state')).toEqual(['! dark','! hidden','! x','Object . is ( c . faceDown , false )']);
  const red=`function f(d:any){const types=['servant_skill','master_skill'];const set=new Set(['master_skill']);return types.includes(d.cardType)||set.has(d.cardType);}`;
  expect(expressions(red,'red-skill')).toEqual(['types . includes ( d . cardType )','set . has ( d . cardType )']);
  expect(expressions(`function f(d:any){switch(d.cardType){case 'master_skill':case 'servant_skill':return true;default:return false;}}`,'red-skill')).toEqual(["switch ( d . cardType ) case 'master_skill'","switch ( d . cardType ) case 'servant_skill'"]);
  expect(expressions(`function f(d:any){const only='ability_only';return d.playTiming.mode===only;}`,'passive-source')).toEqual(['d . playTiming . mode === only']);
  expect(scan(`class A{gate(c:any){return !c.faceDown}} class B{gate(c:any){return !c.faceDown}}`).map(f=>f.function)).toEqual(['A.gate','B.gate']);
  expect(expressions(`function f(d:any){const types=['event'];return types.includes(d.cardType) || isRedSkillCard(d);}`,'red-skill')).toEqual([]);
});
it('enforces exact multiset, duplicate entries, additions, duplicates of a hit and stale registrations with Chinese diagnostics',()=>{
  const found=scan(`function native(c:any) {return !c.faceDown;}`);
  const {line,...identity}=found[0]!;
  const entry:Entry={...identity,count:1,status:'legacy_debt',reason:'已有结构缺口，等待正式可达性复现'};
  expect(compare(found,[entry])).toEqual([]);
  const newHit=compare([...found,...found],[entry]);
  expect(newHit).toHaveLength(1);expect(newHit[0]).toContain('位置：packages/rules/src/ability/example.ts:1 / native');expect(newHit[0]).toContain('原因：');expect(newHit[0]).toContain('替代：');expect(newHit[0]).toContain('#856');expect(newHit[0]).toContain('packages/rules/src/ability/interpreter.ts');
  expect(compare(found,[entry,entry])[0]).toContain('白名单重复');
  expect(compare([],[entry])[0]).toContain('过期白名单');
  expect(compare(scan(`function changed(c:any){return !c.faceDown;}`),[entry])).toHaveLength(2);
  expect(compare(found,[{...entry,reason:''}])).toHaveLength(2);
  expect(compare(found,[{...entry,count:2}])[0]).toContain('过期白名单');
});
it.each([
  ['#856', 'function test(c:any){return !c.faceDown;}', 'skillCurrentlyFaceUp','packages/rules/src/ability/interpreter.ts','未授权牌面'],
  ['#857', "function test(d:any){return d.cardType==='master_skill';}", 'isRedSkillCard','packages/rules/src/ability/skill-copy-stance.ts','非红背原生御主能力'],
  ['#860', "function test(d:any){return d.playTiming.mode==='ability_only';}", 'isActiveAbilitySource','packages/rules/src/core/card-source-state.ts','非本人来源'],
])('reports a three-part diagnostic for %s', (gate,code,shared,path,risk)=>{
  const lines=compare(scan(code),[])[0]!.split('\n');
  expect(lines).toHaveLength(3);
  expect(lines[0]).toBe('位置：packages/rules/src/ability/example.ts:1 / test');
  expect(lines[1]).toContain('原因：绕过 '+gate);expect(lines[1]).toContain('疑似候选');expect(lines[1]).toContain(risk);
  expect(lines[2]).toMatch(/^替代：请改用共享入口/);expect(lines[2]).toContain(shared);expect(lines[2]).toContain(path);
});
it('freezes the reviewed exact predicate inventory of rules ability/core production TypeScript',()=>{
  const baseline:Entry[]=JSON.parse(readFileSync(baselineUrl,'utf8'));
  expect(compare(scanRuntime(root),baseline)).toEqual([]);
});
it('keeps #998 battlefield locks in the shared edge predicate and its movement consumers',()=>{
  const path= root+'ability/interpreter.ts';
  const file=ts.createSourceFile(path,readFileSync(path,'utf8'),ts.ScriptTarget.Latest,true);
  const find=(predicate:(node:ts.Node)=>boolean):ts.Node=>{
    const found:ts.Node[]=[];
    const visit=(node:ts.Node)=>{if(predicate(node))found.push(node);ts.forEachChild(node,visit);};
    visit(file);
    expect(found, '#998 exact production consumer must exist once').toHaveLength(1);
    return found[0]!;
  };
  const fun=(name:string)=>find(n=>ts.isFunctionDeclaration(n)&&n.name?.text===name);
  const clause=(label:string)=>find(n=>ts.isCaseClause(n)&&ts.isStringLiteral(n.expression)&&n.expression.text===label);
  const calls=(node:ts.Node,name:string)=>{
    const result:ts.CallExpression[]=[];
    const visit=(n:ts.Node)=>{if(ts.isCallExpression(n)&&ts.isIdentifier(n.expression)&&n.expression.text===name)result.push(n);ts.forEachChild(n,visit);};
    visit(node);return result;
  };
  const central=fun('isMovementEdgeForbidden');
  const lockCalls=calls(central,'lockedBattlefieldIdsForMovement');
  expect(lockCalls).toHaveLength(1);
  expect(lockCalls[0]!.arguments.map(a=>a.getText(file))).toEqual(['s','playerId']);
  // A mere mention of the helper is not enough: both endpoints must contribute
  // to the rejecting branch, only for a real change of battlefield.
  const id=(node:ts.Node,name:string)=>ts.isIdentifier(node)&&node.text===name;
  const edgeChange=(node:ts.Expression)=>ts.isBinaryExpression(node)&&
    node.operatorToken.kind===ts.SyntaxKind.ExclamationEqualsEqualsToken&&id(node.left,'from')&&id(node.right,'to');
  const gate=lockCalls[0]!.parent;
  expect(ts.isVariableDeclaration(gate)&&ts.isIdentifier(gate.name)).toBe(true);
  if(!ts.isVariableDeclaration(gate)||!ts.isIdentifier(gate.name))throw new Error('Missing #998 lock result');
  const lockedName=gate.name.text;
  const outer=gate.parent.parent.parent;
  expect(ts.isBlock(outer)&&ts.isIfStatement(outer.parent)&&edgeChange(outer.parent.expression)).toBe(true);
  if(!ts.isBlock(outer))throw new Error('Missing #998 cross-field guard');
  const membership=(node:ts.Expression,endpoint:string)=>ts.isCallExpression(node)&&
    ts.isPropertyAccessExpression(node.expression)&&id(node.expression.expression,lockedName)&&
    node.expression.name.text==='has'&&node.arguments.length===1&&id(node.arguments[0]!,endpoint);
  expect(outer.statements.some(stmt=>ts.isIfStatement(stmt)&&ts.isBinaryExpression(stmt.expression)&&
    stmt.expression.operatorToken.kind===ts.SyntaxKind.BarBarToken&&
    membership(stmt.expression.left,'from')&&membership(stmt.expression.right,'to')&&
    ts.isReturnStatement(stmt.thenStatement)&&stmt.thenStatement.expression?.kind===ts.SyntaxKind.TrueKeyword),
    '#998 entering or leaving locked battlefield must actually reject').toBe(true);
  // Hassan's native recon alternative has its own availability check;
  // require the actual return branch, not an unrelated mention in the case.
  const reconCase=clause('unspent_combat_alternative');
  expect(ts.isCaseClause(reconCase)).toBe(true);
  if(!ts.isCaseClause(reconCase))throw new Error('Missing Hassan combat alternative');
  const block=reconCase.statements.find(ts.isBlock);
  expect(block).toBeDefined();
  const recon=block?.statements.find((stmt):stmt is ts.IfStatement=>ts.isIfStatement(stmt)&&
    ts.isBinaryExpression(stmt.expression)&&stmt.expression.operatorToken.kind===ts.SyntaxKind.EqualsEqualsEqualsToken&&
    stmt.expression.left.getText(file)==='ctx.abilityId'&&
    ts.isStringLiteral(stmt.expression.right)&&stmt.expression.right.text==='sc-hassanhf-2.recon');
  expect(recon&&ts.isReturnStatement(recon.thenStatement),'Hassan recon eligibility branch').toBeTruthy();
  if(!recon||!ts.isReturnStatement(recon.thenStatement))throw new Error('Missing Hassan recon return');
  const reconCalls=calls(recon.thenStatement,'isMovementEdgeForbidden');
  expect(reconCalls).toHaveLength(1);
  expect(reconCalls[0]!.arguments.map(a=>a.getText(file))).toEqual(['s','p.id','p.locationId',"'recon'"]);
  const negated=reconCalls[0]!.parent;
  expect(ts.isPrefixUnaryExpression(negated)&&negated.operator===ts.SyntaxKind.ExclamationToken).toBe(true);
  for(const consumer of [fun('canMoveEncounteredOpponent'),fun('getReachableLocationsAlongArrows'),clause('move_player'),clause('exchange_if_higher_current_power')]){
    expect(calls(consumer,'isMovementEdgeForbidden').length, '#998 movement consumer must consult shared edge authority').toBeGreaterThan(0);
  }
});

it('preserves nested named scopes and fixed-point alias discoveries across independent scans',()=>{
  const input=`namespace N {class A { f(c:any,d:any){
    let raw:any; const linked=raw; raw=c.faceDown;
    const base=['master_skill']; const kinds=base;
    return !linked || kinds.includes(d.cardType);
  }} class B {f(c:any){const linked=c.faceDown;return !linked;}}}`;
  const expected=[
    {function:'N.A.f',normalizedExpression:'! linked',category:'face-state',line:4},
    {function:'N.A.f',normalizedExpression:'kinds . includes ( d . cardType )',category:'red-skill',line:4},
    {function:'N.B.f',normalizedExpression:'! linked',category:'face-state',line:5},
  ];
  const result=()=>scan(input).map(({file,...finding})=>finding);
  expect(result()).toEqual(expected);
  expect(scan(`namespace N {class A{f(){const linked=false;return !linked;}}}`)).toEqual([]);
  expect(result()).toEqual(expected);
});
