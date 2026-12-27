import {expect,it} from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import {timingById} from '../../src/ai/roster';

it('requires complete exact AI timing registration for the current production character catalog',()=>{
  const ids=library.cards.filter(c=>['master_skill','servant_skill','command_spell'].includes(c.cardType)).map(c=>c.id);
  const owners=ids.map(id=>id.replace(/^card\.derived\./,'').split('.').slice(0,2).join('.'));
  expect(new Set(ids).size).toBe(ids.length);
  expect(Object.keys(timingById).sort()).toEqual([...ids].sort());
  const formalOwners=[...library.masters,...library.servants].map(c=>c.id).sort();
  expect([...new Set(owners)].sort()).toEqual(formalOwners);
});
