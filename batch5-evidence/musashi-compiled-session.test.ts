import {mkdtempSync,readFileSync,readdirSync,rmdirSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {expect,it,vi} from 'vitest';
import {compilePlaytestContentPack} from '../scripts/compile-playtest-content-pack';

it('production pack: actual Musashi 3 skills, 12 starters, passive faces, signed opening',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),tmp=mkdtempSync(join(tmpdir(),'fd-b5-musashi-'));
 try{
  const compiled=compilePlaytestContentPack({packPath:join(root,'data','packs','fd-playtest-v1','pack.json'),workspaceRoot:root,outputDirectory:tmp});
  expect(compiled.summary.blockingIssues).toBe(0);console.info('production-summary',compiled.summary);
  const lib=JSON.parse(readFileSync(compiled.outputPaths.library,'utf8'));
  vi.resetModules();vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
  const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
  const {advanceAbilityPhase,dispatchAbilityCommand,processAbilityEvent}=await import('../packages/rules/src/ability/interpreter');
  const {projectCurrentPlayerPowerBreakdowns}=await import('../packages/rules/src/core/combat-resolver');
  const config={seed:20261210,persistenceSecret:'musashi-batch5-opening',persistenceScope:'musashi-batch5-opening',
    startingServantIds:['servant.meltryllis','servant.musashi','servant.jeanne','servant.kagetora','servant.oberon','servant.tomoe','servant.kintoki'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']};
  const room=restoreMatchSession(createMatchSession(config).serializeSession(),config);const s=room.state;
  const pl=(id:string)=>s.players.find(p=>p.servantCardId==='servant.'+id)!;

  const p=pl('musashi');expect(p).toBeDefined();const def=JSON.parse(readFileSync(join(root,'batch5-evidence','servant.musashi.candidate.json'),'utf8'));
  const deck=def.deck.map((c:{cardId:string})=>c.cardId).sort();
  expect(deck).toHaveLength(12);expect([...lib.rules.decks['servant.musashi']].sort()).toEqual(deck);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&deck.includes(c.definitionId)).map(c=>c.definitionId).sort()).toEqual(deck);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.definitionId.startsWith('servant.musashi.skill.')).map(c=>c.definitionId).sort()).toEqual(def.cards.slice(0,3).map((c:{id:string})=>c.id).sort());
  for(const card of def.cards.slice(1,3)){const actual=lib.cards.find((c:{id:string})=>c.id===card.id);expect(actual.printedCost).toBeUndefined();expect(actual.printedValue).toBeUndefined();}
 }finally{vi.doUnmock('../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();for(const f of readdirSync(tmp))unlinkSync(join(tmp,f));rmdirSync(tmp);}
});
