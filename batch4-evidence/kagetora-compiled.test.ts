import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
const library=JSON.parse(readFileSync('batch4-evidence/out-kagetora/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:library}));
const hero='servant.kagetora';
const skills=['1','2','3'].map(n=>hero+'.skill.sc-kagetora-'+n);
const deck=['card.cardb1','card.cardb2','card.cardb4','card.cardq1','card.cardq1','card.cardq1','card.cardq2','card.cardq2','card.carda1','basic.luck','basic.luck','basic.surveil'].sort();
const cfg={persistenceSecret:'b4-kagetora-pilot',persistenceScope:'b4:kagetora-pilot'};
it('starts seven players with all three original skills and exact deck; signed restore keeps the mana share route',async()=>{
 const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
 const m=createMatchSession({seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],startingServantIds:[hero,'servant.jaguarman','servant.diarmuid','servant.angra','servant.enkidu','servant.gil','servant.robin'],...cfg});
 for(const s of [m.state,restoreMatchSession(m.serializeSession(),cfg).state]){
  expect(s.players).toHaveLength(7);
  const p=s.players.find(p=>p.servantCardId===hero)!;
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='skill'&&c.definitionId.startsWith(hero+'.')).map(c=>c.definitionId).sort()).toEqual(skills);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&['hand','deck'].includes(c.zone)).map(c=>c.definitionId).sort()).toEqual(deck);
  expect(s.abilityRuntime!.pack.cards[skills[1]!]!.abilities.map(a=>a.id)).toContain('sc-kagetora-2.share-mana');
  expect(s.cards.some(c=>c.definitionId===hero+'.extra.ruler-seal')).toBe(false);
  expect(s.abilityRuntime!.pack.cards[hero+'.extra.ruler-seal']?.playTiming.mode).toBe('ability_only');
 }
});
