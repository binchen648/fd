import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
const library=JSON.parse(readFileSync('batch4-evidence/out-bradamante/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:library}));
const hero='servant.bradamante';
const skills=['1','2','3'].map(n=>hero+'.skill.sc-bradamante-'+n);
const deck=['card.cardb2','card.cardb2','card.cardq1','card.cardq3','card.cardq3','card.cardq4','card.carda2','card.carda3','card.carda3','basic.luck','basic.surveil','basic.preparation'].sort();
const cfg={persistenceSecret:'b4-bradamante-pilot',persistenceScope:'b4:bradamante-pilot'};
it('starts the original three skills and twelve-card deck with Curse Guard enabled in the isolated executable pack',async()=>{
 const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
 const m=createMatchSession({seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],startingServantIds:[hero,'servant.kagetora','servant.jaguarman','servant.diarmuid','servant.angra','servant.enkidu','servant.gil'],...cfg});
 const normalized=(id:string)=>({'card.cardluck':'basic.luck','card.cardsurveil':'basic.surveil','card.cardpreparation':'basic.preparation'} as Record<string,string>)[id]??id;
 for(const s of [m.state,restoreMatchSession(m.serializeSession(),cfg).state]){
  expect(s.players).toHaveLength(7);
  const p=s.players.find(p=>p.servantCardId===hero)!;
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='skill'&&c.definitionId.startsWith(hero+'.')).map(c=>c.definitionId).sort()).toEqual(skills);
  expect(s.cards.filter(c=>c.ownerPlayerId===p.id&&['hand','deck'].includes(c.zone)).map(c=>normalized(c.definitionId)).sort()).toEqual(deck);
  const ring=s.abilityRuntime!.pack.cards[skills[1]!]!.abilities;
  expect(ring.map(a=>a.id)).toEqual(['sc-bradamante-2.curse-guard','sc-bradamante-2.magecraft-close']);
  expect(ring[0]!.limit).toMatchObject({type:'per_round',uses:1,scope:'this_card'});
  expect(ring[0]!.effects).toEqual([{type:'offer_skill_use_protection'}]);
  expect(s.abilityRuntime!.pack.cards[skills[2]!]!.abilities.map(a=>a.id))
   .toEqual(['sc-bradamante-3.prevent-positive-environment','sc-bradamante-3.activate-reveal-basic']);
 }
});
