import { expect,it } from 'vitest';
import { commitSealInventory } from '../../src/ability/seal-inventory';

it('mutates seal inventory without emitting ordinary-use facts or touching other state',()=>{
  const player={commandSpells:3,mana:5};
  const transitions = [
    {kind:'payment',amount:1,after:2},{kind:'use',amount:1,after:1},
    {kind:'forced_removal',amount:1,after:0},{kind:'grant',amount:3,after:3},
    {kind:'conversion',amount:-2,after:1},
  ] as const;
  for (const transition of transitions) {
    const before=player.commandSpells;
    expect(commitSealInventory(player,transition)).toEqual({before,after:transition.after,delta:transition.after-before});
    expect(player).toEqual({commandSpells:transition.after,mana:5});
  }
});

it('rejects an invalid inventory adjustment without changing the balance',()=>{
  const player={commandSpells:1};
  for (const amount of [2,-1,0.5,NaN]) {
    expect(()=>commitSealInventory(player,{kind:'payment',amount})).toThrow();
    expect(player.commandSpells).toBe(1);
  }
});
