import {compilePlaytestContentPack} from '../scripts/compile-playtest-content-pack';
import {readFileSync,mkdtempSync,readdirSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {expect,it,vi} from 'vitest';
import {compileLoadedPlaytestPack,loadPlaytestContentPack} from '../packages/content/src/playtest-pack-loader';

it('admits exactly the verified fifth-batch roster, each with 3 skills and 12 starting cards',()=>{
 const workspaceRoot=fileURLToPath(new URL('../',import.meta.url));
 const file=join(workspaceRoot,'batch5-evidence','pack.json');
 const inventory=JSON.parse(readFileSync(join(workspaceRoot,'batch5-evidence','roster-inventory.json'),'utf8')) as {
   rows:Array<{ id:string; phase:string }>
 };
 expect(inventory.rows).toHaveLength(21);
 const allIds=inventory.rows.map(row=>row.id);
 expect(new Set(allIds).size).toBe(allIds.length);
 const admitted=inventory.rows.filter(row=>row.phase==='candidate_pack_verified').map(row=>row.id).sort();
 const readServantIds=(paths:string[])=>paths.map(path=>JSON.parse(readFileSync(join(workspaceRoot,path),'utf8')).id as string);

 const melt='batch5-evidence/servant.meltryllis.candidate.json';
 const manifest=JSON.parse(readFileSync(file,'utf8'));
 const defaults=JSON.parse(readFileSync(join(workspaceRoot,'data/packs/fd-playtest-v1/pack.json'),'utf8'));
 expect(manifest.authoringServantFiles).toContain('batch5-evidence/servant.altera.candidate.json');
 expect(manifest.authoringServantFiles.filter((path:string)=>path===melt)).toHaveLength(1);
 const baselineIds=readServantIds(defaults.authoringServantFiles);
 const listed=readServantIds(manifest.authoringServantFiles);
 // Promote only characters with an explicit production-roster verification.
 const productionPromoted=allIds.slice().sort();
 expect(baselineIds.filter(id=>allIds.includes(id)).sort()).toEqual(productionPromoted);
 expect(new Set(listed).size).toBe(listed.length);
 const expectedIds=[...new Set([...baselineIds,...admitted])].sort();
 expect(listed.slice().sort()).toEqual(expectedIds);

 const tmp=mkdtempSync(join(tmpdir(),'fd-b5-priority-'));
 try {
   const result=compilePlaytestContentPack({packPath:file,workspaceRoot,outputDirectory:tmp,validateOnly:true});
   expect(result.summary).toMatchObject({servants:expectedIds.length,blockingIssues:0});
   const {library}=compileLoadedPlaytestPack(loadPlaytestContentPack(file,{workspaceRoot}));
   expect(library.servants.filter(servant=>allIds.includes(servant.id)).map(servant=>servant.id).sort()).toEqual(admitted);
   for(const id of admitted){
     const archive=library.rules.archives.find(a=>a.id===id);
     const selectable=library.servants.find(servant=>servant.id===id);
     expect(archive?.deck,id).toHaveLength(12);
     expect(archive?.cards.filter(card=>card.cardType==='servant_skill'),id).toHaveLength(3);
     expect(selectable?.startingDeck.size,id).toBe(12);
     expect(selectable?.skillCardIds,id).toHaveLength(3);
   }
   expect(library.cards.find(c=>c.id==='servant.altera.skill.sc-altera-2')).toMatchObject({printedCost:12,printedValue:15});
   const meltSkills=library.cards.filter(c=>c.id.startsWith('servant.meltryllis.skill.'));
   expect(meltSkills).toHaveLength(3);
   for(const [id,cost,power] of [['1',1,5],['2',4,7],['3',2,3]] as const)
     expect(meltSkills.find(c=>c.id.endsWith('sc-meltryllis-'+id))).toMatchObject({printedCost:cost,printedValue:power});
   const ruins=library.cards.filter(c=>c.id.startsWith('event.civilization-ruins.'));
   expect(ruins).toHaveLength(3);
   expect(ruins.every(c=>c.printedReward===4 && library.eventSets.every(set=>!set.cardIds.includes(c.id)))).toBe(true);
 } finally {
   rmdirSync(tmp);
 }
});

it('starts a real candidate-pack match with newly admitted Okita Alter and restores all opening cards',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));
 const outputDirectory=mkdtempSync(join(tmpdir(),'fd-b5-okita-opening-'));
 const okita='servant.okita-alt';
 try {
   const r=compilePlaytestContentPack({packPath:join(root,'batch5-evidence','pack.json'),workspaceRoot:root,outputDirectory});
   expect(r.summary.blockingIssues).toBe(0);
   const library=JSON.parse(readFileSync(r.outputPaths.library,'utf8'));
   vi.resetModules();
   vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:library}));
   const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
   const config={seed:20261210,persistenceSecret:'fd-b5-okita-opening',persistenceScope:'fd-b5-okita-opening',
     startingServantIds:[okita,'servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki','servant.drake'],
     humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']};
   const initial=createMatchSession(config);
   const s=restoreMatchSession(initial.serializeSession(),config).state;
   const owner=s.players.find(p=>p.servantCardId===okita)!;
   const cards=s.cards.filter(c=>c.ownerPlayerId===owner.id);
   expect(cards.filter(c=>c.definitionId.startsWith(okita+'.skill.'))).toHaveLength(3);
   const deck=library.rules.decks[okita] as string[];
   expect(deck).toHaveLength(12);
   expect(cards.filter(c=>deck.includes(c.definitionId)).map(c=>c.definitionId).sort()).toEqual(deck.slice().sort());
   expect(library.cards.find((c:{id:string})=>c.id===okita+'.skill.sc-okita-alt-2')).toMatchObject({printedCost:4,printedValue:4});
 } finally {
   vi.doUnmock('../data/generated/fd-playtest-v1.content-library.json');
   for(const artifact of readdirSync(outputDirectory)) unlinkSync(join(outputDirectory,artifact));
   rmdirSync(outputDirectory);
 }
},20000);
