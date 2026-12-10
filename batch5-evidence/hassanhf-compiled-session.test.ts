import {mkdtempSync,readFileSync,readdirSync,rmdirSync,unlinkSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {expect,it,vi} from 'vitest';
import {compilePlaytestContentPack} from '../scripts/compile-playtest-content-pack';

it('candidate pack: actual Hundred Faces 3 skills, 12 starters, printed values, signed opening',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),tmp=mkdtempSync(join(tmpdir(),'fd-b5-hassanhf-'));
 try{
  const packPath=join(root,'batch5-evidence','pack.json');
  const compiled=compilePlaytestContentPack({packPath,workspaceRoot:root,outputDirectory:tmp});
  expect(compiled.summary.blockingIssues).toBe(0);console.info('candidate-summary',compiled.summary);
  const lib=JSON.parse(readFileSync(compiled.outputPaths.library,'utf8'));
  vi.resetModules();vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:lib}));
  const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
  const config={seed:20261210,persistenceSecret:'hassanhf-batch5-opening',persistenceScope:'hassanhf-batch5-opening',
    startingServantIds:['servant.meltryllis','servant.hassanhf','servant.jeanne','servant.kagetora','servant.oberon','servant.tomoe','servant.kintoki'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']};
  const room=restoreMatchSession(createMatchSession(config).serializeSession(),config);const s=room.state;
  const pl=(id:string)=>s.players.find(p=>p.servantCardId==='servant.'+id)!;

  const p=pl('hassanhf');expect(p).toBeDefined();const def=JSON.parse(readFileSync(join(root,'batch5-evidence','servant.hassanhf.candidate.json'),'utf8'));
  const deck=def.deck.map((c:{cardId:string})=>({'card.cardluck':'basic.luck','card.cardsurveil':'basic.surveil'} as Record<string,string>)[c.cardId]??c.cardId).sort();
  expect(deck).toHaveLength(12);expect([...lib.rules.decks['servant.hassanhf']].sort()).toEqual(deck);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&deck.includes(c.definitionId)).map(c=>c.definitionId).sort()).toEqual(deck);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.definitionId.startsWith('servant.hassanhf.skill.')).map(c=>c.definitionId).sort()).toEqual(def.cards.slice(0,3).map((c:{id:string})=>c.id).sort());
  for(const [n,fee,value] of [[1,2,4],[2,5,6],[3,3,4]]){
    const c=lib.cards.find((c:{id:string})=>c.id==='servant.hassanhf.skill.sc-hassanhf-'+n);expect(c).toMatchObject({printedCost:fee,printedValue:value});
  }
  const original=JSON.parse(readFileSync(join(root,'batch5-evidence','hassanhf-original-evidence.json'),'utf8'));
  expect(def.deck.map((x:{cardId:string})=>x.cardId).sort()).toEqual([...original.deck].sort()); for(const row of original.cards){const author=def.cards.find((x:{id:string})=>x.id===row.id);expect(author.cardFace).toEqual(row.cardFace);expect(author.printedText).toBe(row.printedText);}
 }finally{vi.doUnmock('../data/generated/fd-playtest-v1.content-library.json');vi.resetModules();for(const f of readdirSync(tmp))unlinkSync(join(tmp,f));rmdirSync(tmp);}
});
