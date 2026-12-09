import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
const library=JSON.parse(readFileSync('batch4-evidence/out-diarmuid/fd-playtest-v1.content-library.json','utf8'));
vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:library}));

it('starts the compiled isolated Diarmuid with the source-verified 3 skills and 12 cards, then restores', async()=>{
 const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
 const hero='servant.diarmuid';
 const session=createMatchSession({seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingServantIds:[hero,'servant.angra','servant.enkidu','servant.mordred','servant.atalanta','servant.gil','servant.robin']});
 const ids=['sc-diarmuid-1','sc-diarmuid-2','sc-diarmuid-3'].map(id=>hero+'.skill.'+id);
 const actor=(state:typeof session.state)=>state.players.find(p=>p.servantCardId===hero)!;
 const assertStart=(state:typeof session.state)=>{
  const p=actor(state);
  expect(state.players).toHaveLength(7);
  expect(p).toBeDefined();
  const owned=state.cards.filter(c=>c.ownerPlayerId===p.id);
  expect(owned.filter(c=>c.zone==='skill'&&c.definitionId.startsWith(hero+'.skill.')).map(c=>c.definitionId).sort()).toEqual(ids);
  expect(owned.filter(c=>['deck','hand'].includes(c.zone)).map(c=>c.definitionId).sort()).toEqual([
   'basic.surveil','card.cardb2','card.cardb3','card.cardb4','card.cardq1','card.cardq2','card.cardq2',
   'card.cardq3','card.cardq3','card.cardq3','card.cardq4','card.cardq4',
  ]);
  expect(state.abilityRuntime!.pack.cards[ids[0]!]!.abilities.find(a=>a.id==='sc-diarmuid-1.set-aside')?.effects[0]).toMatchObject({
    type:'move_card',scope:{subject:'actual_battle_losers'},returnWhen:'controller_eliminated',
  });
 };
 assertStart(session.state);
 assertStart(restoreMatchSession(session.serializeSession()).state);
});
