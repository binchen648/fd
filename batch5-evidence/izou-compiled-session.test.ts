import {mkdtempSync,readFileSync,readdirSync,rmdirSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {expect,it,vi} from 'vitest';
import {compilePlaytestContentPack} from '../scripts/compile-playtest-content-pack';

it('candidate pack: actual Izou 3 skills, 12 starters, printed values, signed opening',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),tmp=mkdtempSync(join(tmpdir(),'fd-b5-izou-'));
 try{
  const packPath=join(root,'batch5-evidence','pack.json');
  const compiled=compilePlaytestContentPack({packPath,workspaceRoot:root,outputDirectory:tmp});
  expect(compiled.summary.blockingIssues).toBe(0);console.info('candidate-summary',compiled.summary);
  const lib=JSON.parse(readFileSync(compiled.outputPaths.library,'utf8'));
  vi.resetModules();vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
  const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
  const config={seed:20261210,persistenceSecret:'izou-batch5-opening',persistenceScope:'izou-batch5-opening',
    startingServantIds:['servant.meltryllis','servant.izou','servant.jeanne','servant.kagetora','servant.oberon','servant.tomoe','servant.kintoki'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']};
  let room=restoreMatchSession(createMatchSession(config).serializeSession(),config);const s=room.state;
  const pl=(id:string)=>s.players.find(p=>p.servantCardId==='servant.'+id)!;

  const p=pl('izou');expect(p).toBeDefined();const def=JSON.parse(readFileSync(join(root,'batch5-evidence','servant.izou.candidate.json'),'utf8'));
  const deck=def.deck.map((c:{cardId:string})=>({'card.cardluck':'basic.luck','card.cardsurveil':'basic.surveil'} as Record<string,string>)[c.cardId]??c.cardId).sort();
  expect(deck).toHaveLength(12);expect([...lib.rules.decks['servant.izou']].sort()).toEqual(deck);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&deck.includes(c.definitionId)).map(c=>c.definitionId).sort()).toEqual(deck);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.definitionId.startsWith('servant.izou.skill.')).map(c=>c.definitionId).sort()).toEqual(def.cards.slice(0,3).map((c:{id:string})=>c.id).sort());
  for(const [n,fee,value] of [[3,3,4],[1,1,2],[2,2,5]]){
    const c=lib.cards.find((c:{id:string})=>c.id==='servant.izou.skill.sc-izou-'+n);expect(c).toMatchObject({printedCost:fee,printedValue:value});
  }
  const original=JSON.parse(readFileSync(join(root,'batch5-evidence','izou-original-evidence.json'),'utf8'));
  expect(def.deck.map((x:{cardId:string})=>x.cardId).sort()).toEqual([...original.deck].sort()); for(const row of original.cards){const author=def.cards.find((x:{id:string})=>(x as unknown as {name:string}).name===row.name);expect(author.cardFace.cost??null).toBe(row.cost??row.cardFace?.cost??null);expect(author.cardFace.basePower??null).toBe(row.basePower??row.cardFace?.basePower??null);expect(author.printedText).toBe(row.printedText);}
  const {dispatchAbilityCommand,getLegalActions}=await import('../packages/rules/src/ability/interpreter');
  const md=(s as typeof s & {modeState:Record<string,unknown>}).modeState;delete md.roundOpening;delete md.matchReveal;delete s.abilityRuntime!.pendingDecision;s.abilityRuntime!.responseWindows=[];s.abilityRuntime!.hostRequests=[];
  const foe=s.players.find(x=>x.id!==p.id)!,other=s.players.find(x=>x.id!==p.id&&x.id!==foe.id)!;
  p.locationId=foe.locationId='shinto';for(const x of s.players)if(x.id!==p.id&&x.id!==foe.id)x.locationId='magic_workshop';p.mana=16;foe.vp=10;
  s.round.activePhase='action';s.round.prioritySeat=foe.seat;
  s.cards.push({instanceId:'dash',definitionId:'card.x-divine-core',controllerPlayerId:foe.id,ownerPlayerId:foe.id,zone:'attack_area',visibility:{scope:'public'}});
  s.abilityRuntime!.cardState.dash={active:true,faceDown:false,playedRound:s.round.roundNumber};
  const move={type:'activate_ability' as const,cardInstanceId:'dash',abilityId:'divine-core.dash'};expect(dispatchAbilityCommand(s,foe.id,move).rejection).toBeUndefined();
  const mdest=s.abilityRuntime!.pendingDecision!;expect(dispatchAbilityCommand(s,foe.id,{type:'choose_target',decisionId:mdest.id,selectedIds:[mdest.candidates[0]!]}).rejection).toBeUndefined();
  room=restoreMatchSession(room.serializeSession(),config);const first=room.state.abilityRuntime!.pendingDecision!;expect(first.controllerId).toBe(p.id);expect(getLegalActions(room.state,other.id)).toEqual([]);
  expect(dispatchAbilityCommand(room.state,p.id,{type:'choose_target',decisionId:first.id,selectedIds:[]}).rejection).toBeUndefined();
  room=restoreMatchSession(room.serializeSession(),config);const second=room.state.abilityRuntime!.pendingDecision!;expect(second.candidates).toEqual(['defeat','decline']);
  const choose={type:'choose_target' as const,decisionId:second.id,selectedIds:['defeat']};expect(dispatchAbilityCommand(room.state,p.id,choose).rejection).toBeUndefined();
  room=restoreMatchSession(room.serializeSession(),config);expect(room.state.players.find(x=>x.id===foe.id)?.vp).toBe(7);expect(room.state.abilityRuntime!.effectDefeats?.flatMap(x=>x.targetPlayerIds)).toEqual([foe.id]);expect(dispatchAbilityCommand(room.state,p.id,choose).ok).toBe(false);
 }finally{vi.doUnmock('../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();for(const f of readdirSync(tmp))unlinkSync(join(tmp,f));rmdirSync(tmp);}
});
