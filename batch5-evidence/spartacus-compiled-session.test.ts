import {mkdtempSync,readFileSync,readdirSync,rmdirSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {expect,it,vi} from 'vitest';
import {compilePlaytestContentPack} from '../scripts/compile-playtest-content-pack';

it('compiled opening and signed restore; real Melt infection and double-source seal pay the acting player only',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),tmp=mkdtempSync(join(tmpdir(),'fd-b5-spartacus-'));
 try{
  const compiled=compilePlaytestContentPack({packPath:join(root,'batch5-evidence','pack.json'),workspaceRoot:root,outputDirectory:tmp});
  expect(compiled.summary.blockingIssues).toBe(0);
  const lib=JSON.parse(readFileSync(compiled.outputPaths.library,'utf8'));
  vi.resetModules();vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
  const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
  const {advanceAbilityPhase,dispatchAbilityCommand,processAbilityEvent}=await import('../packages/rules/src/ability/interpreter');
  const {projectCurrentPlayerPowerBreakdowns}=await import('../packages/rules/src/core/combat-resolver');
  const config={seed:20261210,persistenceSecret:'spartacus-batch5-opening',persistenceScope:'spartacus-batch5-opening',
    startingServantIds:['servant.meltryllis','servant.spartacus','servant.jeanne','servant.kagetora','servant.oberon','servant.tomoe','servant.kintoki'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']};
  const room=restoreMatchSession(createMatchSession(config).serializeSession(),config);const s=room.state;
  const pl=(id:string)=>s.players.find(p=>p.servantCardId==='servant.'+id)!;
  const native=pl('spartacus'),melt=pl('meltryllis'),sp=native.id,me=melt.id;
  const card=(id:string)=>s.cards.find(c=>c.instanceId===id)!;
  const skill='servant.spartacus.skill.sc-spartacus-1',will=sp+'-'+skill,virus=me+'-servant.meltryllis.skill.sc-meltryllis-1';
  const deck:string[]=lib.rules.decks['servant.spartacus']; expect(deck).toHaveLength(12);
  expect(s.cards.filter(c=>c.ownerPlayerId===sp&&deck.includes(c.definitionId)).map(c=>c.definitionId).sort()).toEqual([...deck].sort());
  expect(s.cards.filter(c=>c.ownerPlayerId===sp&&c.definitionId.startsWith('servant.spartacus.skill.'))).toHaveLength(3);
  expect(lib.rules.cards[skill].playTiming).toMatchObject({mode:'ability_only'});
  const face=lib.cards.find((c:{id:string})=>c.id===skill); expect(face.printedCost).toBeUndefined();expect(face.printedValue).toBeUndefined();
  const mode=(s as typeof s & {modeState:Record<string,unknown>}).modeState;delete mode.roundOpening;delete mode.matchReveal;
  for(const p of s.players)if(p.id===sp||p.id===me)p.locationId='shinto';else delete p.locationId;
  card(virus).zone='attack_area';card(virus).visibility={scope:'public'};
  s.abilityRuntime!.cardState[virus]={active:true,faceDown:false,playedRound:1,reversed:true};
  delete s.abilityRuntime!.pendingDecision;s.abilityRuntime!.responseWindows=[];s.abilityRuntime!.hostRequests=[];s.eventPlacements=[];s.currentSituationModifiers=[];
  const send=(p:string,a:Parameters<typeof dispatchAbilityCommand>[2])=>{
    const result=dispatchAbilityCommand(s,p,a);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  const activate=(p:string,cardInstanceId:string,abilityId:string)=>send(p,{type:'activate_ability',cardInstanceId,abilityId});
  const choose=(p:string,...selectedIds:string[])=>send(p,{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds});
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=melt.seat;activate(me,virus,'sc-meltryllis-1.absorb');
  advanceAbilityPhase(s,'action',2);s.round.prioritySeat=native.seat;
  const alternatives=s.cards.filter(c=>c.ownerPlayerId===sp&&c.instanceId!==will&&c.zone==='skill');
  for(const c of alternatives)c.zone='removed_from_game';
  processAbilityEvent(s,{id:'action-turn-start:2:'+sp,type:'on_controller_action_turn_start',playerId:sp});
  for(const c of alternatives)c.zone='skill';
  const copy=s.abilityRuntime!.pendingSkillInfections!.find(x=>x.targetPlayerId===sp)!.copiedCardId!;
  expect(card(copy)).toMatchObject({definitionId:skill,ownerPlayerId:me,zone:'skill'});
  // Isolate the two affected players and give the actual compiled grant card to Melt.
  // The native grant, selection, binding and subsequent use are all dispatched normally.
  const grant=s.cards.find(c=>c.definitionId==='servant.jeanne.skill.sc-jeanne-1')!;
  grant.controllerPlayerId=me;grant.ownerPlayerId=me;grant.zone='skill';
  s.round.prioritySeat=melt.seat;
  activate(me,grant.instanceId,'sc-jeanne-1.ruler-binding');choose(me,sp,pl('tomoe').id);
  const use=s.cards.find(c=>c.controllerPlayerId===me&&c.zone==='skill'&&s.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some(a=>a.effects.some(e=>e.type==='use_ruler_seal')))!;
  const useId=s.abilityRuntime!.pack.cards[use.definitionId]!.abilities.find(a=>a.effects.some(e=>e.type==='use_ruler_seal'))!.id;
  const power=(p:string)=>projectCurrentPlayerPowerBreakdowns(s,[p])[p]!.effectivePower;
  const before=[power(me),power(sp)];
  activate(me,use.instanceId,useId);expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual(['seal_power_plus_four']);
  choose(me,'seal_power_plus_four');choose(me,sp);
  expect([power(me),power(sp)]).toEqual([before[0]!+4,before[1]]);
  expect(s.abilityRuntime!.rulerSealBindings!.filter(b=>b.spent)).toHaveLength(1);
  const restored=restoreMatchSession(room.serializeSession(),config).state;
  expect(restored.abilityRuntime!.rulerSealBindings!.filter(b=>b.spent)).toHaveLength(1);
  expect(restored.cards.find(c=>c.instanceId===copy)).toMatchObject({definitionId:skill,ownerPlayerId:me});
  expect(projectCurrentPlayerPowerBreakdowns(restored,[me])[me]!.effectivePower).toBe(before[0]!+4);
  // Reverse seal fixture corresponds to a Kagetora grant: the holder, not distributor, operates it.
  const source=s.cards.find(c=>c.definitionId==='servant.kagetora.skill.sc-kagetora-1')!;
  source.controllerPlayerId=me;source.ownerPlayerId=me;
  const rev='spartacus-test-reverse',def='servant.kagetora.extra.ruler-seal';
  s.cards.push({instanceId:rev,definitionId:def,ownerPlayerId:sp,controllerPlayerId:sp,zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:sp},generatedBy:source.instanceId});
  s.abilityRuntime!.rulerSealBindings!.push({id:'ruler-seal-901',issuerPlayerId:sp,boundPlayerId:me,sourceCardId:source.instanceId,abilityId:'sc-kagetora-1.grant-ruler-seal',grantedRound:2,spent:false});
  s.round.prioritySeat=native.seat;
  activate(sp,rev,'sc-kagetora-seal.use');expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual(['seal_power_plus_four']);
  choose(sp,'seal_power_plus_four');expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual([me]);choose(sp,me);
  expect([power(me),power(sp)]).toEqual([before[0]!+4,before[1]!+4]);
  expect(s.abilityRuntime!.rulerSealBindings!.filter(b=>b.spent)).toHaveLength(2);
 }finally{
  vi.doUnmock('../data/generated/fd-playtest-v1.content-library.json');
  for(const f of readdirSync(tmp)) unlinkSync(join(tmp,f));rmdirSync(tmp);
 }
},20000);
