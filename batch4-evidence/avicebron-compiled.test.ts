import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
const library=JSON.parse(readFileSync('batch4-evidence/out-avicebron/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:library}));
const hero='servant.avicebron';
const skills=[1,2,3].map(n=>hero+'.skill.sc-avicebron-'+n);
const lesser=hero+'.skill.sc-avicebron-4',common=hero+'.skill.sc-avicebron-5';
const expectedDeck=[lesser,lesser,common,common,common,'card.carda1','card.carda1','card.carda2','card.carda3','basic.surveil','basic.preparation','basic.preparation'].sort();
const cfg={persistenceSecret:'b4-avicebron',persistenceScope:'b4:avicebron'};

it('compiled Avicebron has three native skills, the exact original 12, and survives signed restore',async()=>{
 const { createMatchSession, restoreMatchSession }=await import('../packages/rules/src/match-session');
 const m=createMatchSession({seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
  startingServantIds:[hero,'servant.andersen','servant.diarmuid','servant.angra','servant.enkidu','servant.gil','servant.robin'],...cfg});
 for(const s of [m.state,restoreMatchSession(m.serializeSession(),cfg).state]){
  expect(s.players).toHaveLength(7);
  const p=s.players.find(p=>p.servantCardId===hero)!;
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='skill'&&c.definitionId.startsWith(hero+'.')).map(c=>c.definitionId).sort()).toEqual(skills);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&['hand','deck'].includes(c.zone)).map(c=>c.definitionId).sort()).toEqual(expectedDeck);
  expect(s.abilityRuntime!.pack.cards[skills[1]!]!.abilities.map(a=>a.id)).toContain('sc-avicebron-2.join-golem');
 }
});
