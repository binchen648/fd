import {mkdtempSync,readFileSync,readdirSync,rmdirSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {expect,it,vi} from 'vitest';
import {compilePlaytestContentPack} from '../scripts/compile-playtest-content-pack';

it('candidate pack: actual Saitou 3 skills, 12 starters, printed values, signed opening',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),tmp=mkdtempSync(join(tmpdir(),'fd-b5-saitou-'));
 try{
  const packPath=join(root,'batch5-evidence','pack.json');
  const compiled=compilePlaytestContentPack({packPath,workspaceRoot:root,outputDirectory:tmp});
  expect(compiled.summary.blockingIssues).toBe(0);console.info('candidate-summary',compiled.summary);
  const lib=JSON.parse(readFileSync(compiled.outputPaths.library,'utf8'));
  vi.resetModules();vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
  const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
  const config={seed:20261210,persistenceSecret:'saitou-batch5-opening',persistenceScope:'saitou-batch5-opening',
    startingServantIds:['servant.meltryllis','servant.saitou','servant.jeanne','servant.kagetora','servant.oberon','servant.tomoe','servant.kintoki'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']};
  let room=restoreMatchSession(createMatchSession(config).serializeSession(),config);const s=room.state;
  const pl=(id:string)=>s.players.find(p=>p.servantCardId==='servant.'+id)!;

  const p=pl('saitou');expect(p).toBeDefined();const def=JSON.parse(readFileSync(join(root,'batch5-evidence','servant.saitou.candidate.json'),'utf8'));
  const deck=def.deck.map((c:{cardId:string})=>({'card.cardluck':'basic.luck','card.cardsurveil':'basic.surveil'} as Record<string,string>)[c.cardId]??c.cardId).sort();
  expect(deck).toHaveLength(12);expect([...lib.rules.decks['servant.saitou']].sort()).toEqual(deck);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&deck.includes(c.definitionId)).map(c=>c.definitionId).sort()).toEqual(deck);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.definitionId.startsWith('servant.saitou.skill.')).map(c=>c.definitionId).sort()).toEqual(def.cards.slice(0,3).map((c:{id:string})=>c.id).sort());
  for(const [n,fee,value] of [[1,3,3],[2,3,0]]){
    const c=lib.cards.find((c:{id:string})=>c.id==='servant.saitou.skill.sc-saitou-'+n);expect(c).toMatchObject({printedCost:fee,printedValue:value});
  }
  const original=JSON.parse(readFileSync(join(root,'batch5-evidence','saitou-original-evidence.json'),'utf8'));
  expect(def.deck.map((x:{cardId:string})=>x.cardId).sort()).toEqual([...original.deck].sort()); for(const row of original.cards){const author=def.cards.find((x:{id:string})=>(x as unknown as {name:string}).name===row.name);expect(author.cardFace.cost??null).toBe(row.cost??row.cardFace?.cost??null);expect(author.cardFace.basePower??null).toBe(row.basePower??row.cardFace?.basePower??null);expect(author.printedText).toBe(row.printedText);}
  const noFace=lib.cards.find((c:{id:string})=>c.id==='servant.saitou.skill.sc-saitou-3');expect(noFace.printedValue).toBeUndefined();expect(noFace.printedCost).toBeUndefined();
  const {calculateCardPower,dispatchAbilityCommand}=await import('../packages/rules/src/ability/interpreter');
  const md=(s as typeof s & {modeState:Record<string,unknown>}).modeState;delete md.roundOpening;delete md.matchReveal;delete s.abilityRuntime!.pendingDecision;s.abilityRuntime!.responseWindows=[];s.abilityRuntime!.hostRequests=[];
  s.round.activePhase='battle';s.round.prioritySeat=p.seat;p.mana=10;const others=s.players.filter(o=>o.id!==p.id);const victim=others[0]!;victim.locationId=p.locationId='shinto';
  const src=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId.endsWith('sc-saitou-3'))!;
  const own=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='card.cardb1')!;
  const enemy=s.cards.find(c=>c.ownerPlayerId===victim.id&&c.definitionId.startsWith('card.cardb')&&c.definitionId!=='card.cardb1')!;
  for(const item of [own,enemy]){item.zone='attack_area';item.visibility={scope:'public'};s.abilityRuntime!.cardState[item.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};}
  const cmd={type:'activate_ability' as const,cardInstanceId:src.instanceId,abilityId:'sc-saitou-3.strength'};
  expect(dispatchAbilityCommand(s,p.id,cmd).rejection).toBeUndefined();expect(calculateCardPower(s,enemy.instanceId).value).toBe(0);
  room=restoreMatchSession(room.serializeSession(),config);expect(room.state.players.find(o=>o.id===p.id)?.mana).toBe(7);
  expect(calculateCardPower(room.state,enemy.instanceId).value).toBe(0);expect(dispatchAbilityCommand(room.state,p.id,cmd).ok).toBe(false);expect(room.state.players.find(o=>o.id===p.id)?.mana).toBe(7);
 }finally{vi.doUnmock('../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();for(const f of readdirSync(tmp))unlinkSync(join(tmp,f));rmdirSync(tmp);}
});
