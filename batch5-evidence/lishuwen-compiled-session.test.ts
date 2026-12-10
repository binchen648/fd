import {mkdtempSync,readFileSync,readdirSync,rmdirSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {expect,it,vi} from 'vitest';
import {compilePlaytestContentPack} from '../scripts/compile-playtest-content-pack';

it('candidate pack: actual Li Shuwen 3 skills, 12 starters, printed values, signed opening',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),tmp=mkdtempSync(join(tmpdir(),'fd-b5-lishuwen-'));
 try{
  const packPath=join(root,'batch5-evidence','pack.json');
  const compiled=compilePlaytestContentPack({packPath,workspaceRoot:root,outputDirectory:tmp});
  expect(compiled.summary.blockingIssues).toBe(0);console.info('candidate-summary',compiled.summary);
  const lib=JSON.parse(readFileSync(compiled.outputPaths.library,'utf8'));
  vi.resetModules();vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
  const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
  const config={seed:20261210,persistenceSecret:'lishuwen-batch5-opening',persistenceScope:'lishuwen-batch5-opening',
    startingServantIds:['servant.meltryllis','servant.lishuwen','servant.jeanne','servant.kagetora','servant.oberon','servant.tomoe','servant.kintoki'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']};
  let room=restoreMatchSession(createMatchSession(config).serializeSession(),config);const s=room.state;
  const pl=(id:string)=>s.players.find(p=>p.servantCardId==='servant.'+id)!;

  const p=pl('lishuwen');expect(p).toBeDefined();const def=JSON.parse(readFileSync(join(root,'batch5-evidence','servant.lishuwen.candidate.json'),'utf8'));
  const deck=def.deck.map((c:{cardId:string})=>({'card.cardluck':'basic.luck','card.cardsurveil':'basic.surveil'} as Record<string,string>)[c.cardId]??c.cardId).sort();
  expect(deck).toHaveLength(12);expect([...lib.rules.decks['servant.lishuwen']].sort()).toEqual(deck);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&deck.includes(c.definitionId)).map(c=>c.definitionId).sort()).toEqual(deck);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.definitionId.startsWith('servant.lishuwen.skill.')).map(c=>c.definitionId).sort()).toEqual(def.cards.slice(0,3).map((c:{id:string})=>c.id).sort());
  for(const [n,fee,value] of [[3,3,5]]){
    const c=lib.cards.find((c:{id:string})=>c.id==='servant.lishuwen.skill.sc-lishuwen-'+n);expect(c).toMatchObject({printedCost:fee,printedValue:value});
  }
  const original=JSON.parse(readFileSync(join(root,'batch5-evidence','lishuwen-original-evidence.json'),'utf8'));
  expect(def.deck.map((x:{cardId:string})=>x.cardId).sort()).toEqual([...original.deck].sort()); for(const row of original.skills){const author=def.cards.find((x:{id:string})=>(x as unknown as {name:string}).name===row.name);expect(author.cardFace.cost??null).toBe(row.cost??row.cardFace?.cost??null);expect(author.cardFace.basePower??null).toBe(row.basePower??row.cardFace?.basePower??null);expect(author.printedText).toBe(row.printedText);}
  for(const n of [1,2]){const row=lib.cards.find((c:{id:string})=>c.id==='servant.lishuwen.skill.sc-lishuwen-'+n);expect(row.printedCost).toBeUndefined();expect(row.printedValue).toBeUndefined();}
  const {dispatchAbilityCommand,initializeActionTurns,advanceAbilityPhase,getLegalActions,projectCurrentPlayerPowers}=await import('../packages/rules/src/index');
  const md=(s as typeof s & {modeState:Record<string,unknown>}).modeState;delete md.roundOpening;delete md.matchReveal;delete s.abilityRuntime!.pendingDecision;s.abilityRuntime!.responseWindows=[];s.abilityRuntime!.hostRequests=[];p.locationId='shinto';p.mana=10;s.round.activePhase='action';s.round.prioritySeat=p.seat;initializeActionTurns(s);
  const circ=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId.endsWith('sc-lishuwen-2'))!,piece=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='card.cardb4')!;
  piece.zone='hand';piece.visibility={scope:'owner_only',ownerPlayerId:p.id};(piece as unknown as {powerModifiers:unknown[]}).powerModifiers=[{kind:'add',value:7}];
  const actor=p.id,act=(n:string)=>dispatchAbilityCommand(room.state,actor,{type:'activate_ability',cardInstanceId:circ.instanceId,abilityId:'sc-lishuwen-2.'+n});
  expect(act('baji').rejection).toBeUndefined();expect(dispatchAbilityCommand(room.state,actor,{type:'skip_normal_move'}).ok).toBe(true);
  const before=projectCurrentPlayerPowers(room.state,[actor])[actor];
  expect(act('set-jin').rejection).toBeUndefined();room=restoreMatchSession(room.serializeSession(),config);
  const choose=(value:string)=>dispatchAbilityCommand(room.state,actor,{type:'choose_target',decisionId:room.state.abilityRuntime!.pendingDecision!.id,selectedIds:[value]});
  expect(getLegalActions(room.state,room.state.players.find(o=>o.id!==actor)!.id)).toEqual([]);expect(choose(piece.instanceId).rejection).toBeUndefined();
  room=restoreMatchSession(room.serializeSession(),config);expect(room.state.players.find(o=>o.id===actor)?.mana).toBe(7);expect(projectCurrentPlayerPowers(room.state,[actor])[actor]).toBe(before);expect(room.state.abilityRuntime!.attackPlayFacts?.some(x=>x.instanceId===piece.instanceId)??false).toBe(false);
  // Fork the same signed escrow without manually requesting release, then try to settle.
  let auto=restoreMatchSession(room.serializeSession(),config);advanceAbilityPhase(auto.state,'battle');
  const go=()=>(auto as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
  auto.state.eventPlacements=[{locationId:'shinto',eventCardId:'event.waxing_moon_ritual.akasaka',visibility:{scope:'public'},victoryPoints:1}];auto.state.currentSituationModifiers=[];
  for(const v of auto.state.players.slice(0,2)){v.locationId='shinto';const c=auto.state.cards.find(c=>c.ownerPlayerId===v.id&&c.definitionId.startsWith('card.card')&&c.instanceId!==piece.instanceId)!;c.zone='attack_area';c.visibility={scope:'public'};auto.state.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:auto.state.round.roundNumber};}
  const scores=()=>auto.state.log.filter(e=>e.type==='battle_scored').map(e=>e.message);
  go();const forceId=auto.state.abilityRuntime!.pendingDecision!.id;expect(scores()).toEqual([]);
  auto=restoreMatchSession(auto.serializeSession(),config);go();expect(auto.state.abilityRuntime!.pendingDecision?.id).toBe(forceId);expect(scores()).toEqual([]);
  const other=auto.state.players.find(v=>v.id!==actor)!.id,answer={type:'choose_target' as const,decisionId:forceId,selectedIds:['discard']};
  expect(dispatchAbilityCommand(auto.state,other,answer).ok).toBe(false);expect(scores()).toEqual([]);
  expect(dispatchAbilityCommand(auto.state,actor,answer).ok).toBe(true);go();const scored=scores();expect(scored.length).toBeGreaterThan(0);expect(new Set(scored).size).toBe(scored.length);
  auto=restoreMatchSession(auto.serializeSession(),config);expect(dispatchAbilityCommand(auto.state,actor,answer).ok).toBe(false);expect(scores()).toEqual(scored);
  advanceAbilityPhase(room.state,'battle');room.state.round.prioritySeat=p.seat;expect(act('release-jin').rejection).toBeUndefined();room=restoreMatchSession(room.serializeSession(),config);expect(choose('reveal-remove').rejection).toBeUndefined();room=restoreMatchSession(room.serializeSession(),config);
  expect(room.state.abilityRuntime!.pendingDecision!.candidates).toEqual(Array.from({length:11},(_,i)=>String(i-5)));const d=room.state.abilityRuntime!.pendingDecision!.id;
  expect(choose('6').ok).toBe(false);expect(choose('5').ok).toBe(true);room=restoreMatchSession(room.serializeSession(),config);expect(projectCurrentPlayerPowers(room.state,[actor])[actor]).toBe(before+5);expect(dispatchAbilityCommand(room.state,actor,{type:'choose_target',decisionId:d,selectedIds:['5']}).ok).toBe(false);
 }finally{vi.doUnmock('../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();for(const f of readdirSync(tmp))unlinkSync(join(tmp,f));rmdirSync(tmp);}
},20000);
