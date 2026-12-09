import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
const library=JSON.parse(readFileSync('batch4-evidence/out-jaguarman/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:library}));
const hero='servant.jaguarman';
const skills=['1','2','3'].map(n=>hero+'.skill.sc-jaguarman-'+n);
const deck=['card.cardb1','card.cardb1','card.cardb2','card.cardb3','card.cardq1','card.cardq1','card.cardq3','card.cardq3','card.cardq4','basic.luck','basic.surveil','basic.surveil'].sort();
const cfg={persistenceSecret:'b4-jaguarman-pilot',persistenceScope:'b4:jaguarman-pilot'};
it('starts seven players with all three original skills and exact deck; signed restore keeps the Claw routes',async()=>{
 const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
 const m=createMatchSession({seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],startingServantIds:[hero,'servant.andersen','servant.diarmuid','servant.angra','servant.enkidu','servant.gil','servant.robin'],...cfg});
 for(const s of [m.state,restoreMatchSession(m.serializeSession(),cfg).state]){
  expect(s.players).toHaveLength(7);
  const p=s.players.find(p=>p.servantCardId===hero)!;
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='skill'&&c.definitionId.startsWith(hero+'.')).map(c=>c.definitionId).sort()).toEqual(skills);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&['hand','deck'].includes(c.zone)).map(c=>c.definitionId).sort()).toEqual(deck);
  expect(s.abilityRuntime!.pack.cards[skills[2]!]!.abilities.map(a=>a.id)).toEqual(['sc-jaguarman-3.reveal','sc-jaguarman-3.pull','sc-jaguarman-3.battle-end-vp']);
 }
});
