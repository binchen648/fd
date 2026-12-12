import {compilePlaytestContentPack} from '../scripts/compile-playtest-content-pack';
import {readFileSync,mkdtempSync,readdirSync,unlinkSync,rmdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {expect,it,vi} from 'vitest';

const ownerId='servant.altera';
const skill=(n:number)=>ownerId+'.skill.sc-altera-'+n;
it('opens and restores a seven-human Altera and Saitou match from the compiled default registration',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));
 const outputDirectory=mkdtempSync(join(tmpdir(),'fd-b5-altera-opening-'));
 try {
   const result=compilePlaytestContentPack({packPath:join(root,'data/packs/fd-playtest-v1/pack.json'),workspaceRoot:root,outputDirectory});
   expect(result.summary.blockingIssues).toBe(0);
   const library=JSON.parse(readFileSync(result.outputPaths.library,'utf8'));
   expect(library.servants.filter((s:{id:string})=>s.id===ownerId)).toHaveLength(1);
   expect(library.cards.find((c:{id:string})=>c.id===skill(2))).toMatchObject({printedCost:12,printedValue:15});
   const ruins=library.cards.filter((c:{id:string})=>c.id.startsWith('event.civilization-ruins.'));
   expect(ruins).toHaveLength(3);
   for(const ruin of ruins) {
     expect(ruin.printedReward).toBe(4);
     expect(library.eventSets.every((set:{cardIds:string[]})=>!set.cardIds.includes(ruin.id))).toBe(true);
   }
   vi.resetModules();
   vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:library}));
   const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
   const config={seed:20261211,persistenceSecret:'fd-b5-altera-opening',persistenceScope:'fd-b5-altera-opening',
     startingServantIds:[ownerId,'servant.saitou','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki','servant.drake'],
     humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']};
   const initial=createMatchSession(config);
   const owner=initial.state.players.find(p=>p.servantCardId===ownerId);
   expect(owner).toBeDefined();
   const own=initial.state.cards.filter(c=>c.ownerPlayerId===owner!.id);
   const expectedDeck=['card.cardb1','card.cardb2','card.cardb3','card.cardb4','card.cardb4','card.cardq1','card.cardq2','card.cardq2','card.cardq4','card.cardq4','basic.luck','basic.surveil'].sort();
   expect(own.filter(c=>expectedDeck.includes(c.definitionId)).map(c=>c.definitionId).sort()).toEqual(expectedDeck);
   expect(own.filter(c=>[1,2,3].map(skill).includes(c.definitionId)).map(c=>[c.definitionId,c.zone]).sort()).toEqual([1,2,3].map(n=>[skill(n),'skill']));
   const restored=restoreMatchSession(initial.serializeSession(),config).state;
   expect(restored.cards.filter(c=>c.ownerPlayerId===owner!.id)).toEqual(own);
   const saitou=initial.state.players.find(p=>p.servantCardId==='servant.saitou');
   expect(saitou).toBeDefined();
   const saitouCards=initial.state.cards.filter(c=>c.ownerPlayerId===saitou!.id);
   expect(saitouCards.filter(c=>c.zone==='skill'&&c.definitionId.startsWith('servant.saitou.skill.')).map(c=>c.definitionId).sort()).toEqual([1,2,3].map(n=>'servant.saitou.skill.sc-saitou-'+n));
   const saitouDeck=['card.cardb1','card.cardb2','card.cardb2','card.cardb4','card.cardq1','card.cardq1','card.cardq2','card.cardq3','card.cardq4','basic.luck','basic.surveil','basic.surveil'].sort();
   expect(saitouCards.filter(c=>saitouDeck.includes(c.definitionId)).map(c=>c.definitionId).sort()).toEqual(saitouDeck);
   expect(restored.cards.filter(c=>c.ownerPlayerId===saitou!.id)).toEqual(saitouCards);
   expect(restored.eventPlacements.some(e=>e.eventCardId.startsWith('event.civilization-ruins.'))).toBe(false);
 } finally {
   vi.doUnmock('../data/generated/fd-playtest-v1.content-library.json');
   for(const item of readdirSync(outputDirectory)) unlinkSync(join(outputDirectory,item));
   rmdirSync(outputDirectory);
 }
},20000);

it('selects all 21 promoted servants in three actual seven-seat games and signed restores',async()=>{
 const root=fileURLToPath(new URL('../',import.meta.url));
 const manifest=JSON.parse(readFileSync(join(root,'data/packs/fd-playtest-v1/pack.json'),'utf8'));
 const batch=JSON.parse(readFileSync(join(root,'batch5-evidence/roster-inventory.json'),'utf8'));
 const ids=batch.rows.map((r:{id:string})=>r.id).sort();
 expect(ids).toHaveLength(21);
 const byId=new Map<string,{id:string;deck:Array<{cardId:string}>;cards:Array<{id:string;cardType:string}>}>();
 for(const path of manifest.authoringServantFiles){
   const archive=JSON.parse(readFileSync(join(root,path),'utf8'));
   if(ids.includes(archive.id)) {
     expect(byId.has(archive.id)).toBe(false);
     byId.set(archive.id,archive);
   }
 }
 expect([...byId.keys()].sort()).toEqual(ids);
 const library=JSON.parse(readFileSync(join(root,'data/generated/fd-playtest-v1.content-library.json'),'utf8'));
 expect(library.servants).toHaveLength(101);
 expect(library.eventSets[0].cardIds).toHaveLength(20);
 expect(library.eventSets[0].cardIds.some((id:string)=>id.startsWith('event.civilization-ruins.'))).toBe(false);
 vi.resetModules();
 vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:library}));
 try {
   const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
   const verified:string[]=[];
   for(let offset=0;offset<ids.length;offset+=7) {
     const group=ids.slice(offset,offset+7);
     const config={seed:20261211+offset,persistenceSecret:'fd-b5-all-21',persistenceScope:'fd-b5-all-21-'+offset,
       startingServantIds:group,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']};
     const session=createMatchSession(config);
     const saved=restoreMatchSession(session.serializeSession(),config).state;
     expect(session.state.players.map(p=>p.servantCardId).sort()).toEqual(group);
     expect(saved.players.map(p=>p.servantCardId).sort()).toEqual(group);
     for(const player of session.state.players){
       const id=player.servantCardId!;
       const own=session.state.cards.filter(c=>c.ownerPlayerId===player.id);
       const archive=byId.get(id)!;
       const skills=archive.cards.filter(c=>c.cardType==='servant_skill').map(c=>c.id).sort();
       const deck=archive.deck.map(x=>x.cardId==='card.cardluck'?'basic.luck':x.cardId==='card.cardsurveil'?'basic.surveil':x.cardId==='card.cardpreparation'?'basic.preparation':x.cardId).sort();
       expect(deck,id).toHaveLength(12);
       expect(skills,id).toHaveLength(3);
       expect(own.filter(c=>skills.includes(c.definitionId)).map(c=>c.definitionId).sort(),id).toEqual(skills);
       expect(own.filter(c=>deck.includes(c.definitionId)).map(c=>c.definitionId).sort(),id).toEqual(deck);
       expect(saved.cards.filter(c=>c.ownerPlayerId===player.id),id).toEqual(own);
       verified.push(id);
     }
   }
   expect(verified.sort()).toEqual(ids);
 } finally {
   vi.doUnmock('../data/generated/fd-playtest-v1.content-library.json');
 }
},30000);
