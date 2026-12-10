import { describe, expect, it } from 'vitest';
import { planHigherPowerExchange } from '../packages/rules/src/ability/higher-power-exchange';
import type { PlayerState } from '../packages/rules/src/schema/game';
type Seat = Pick<PlayerState, 'id' | 'status' | 'locationId'>;
const seats: Seat[] = [
  {id:'a',status:'active',locationId:'miyama_town'}, {id:'b',status:'active',locationId:'shinto'},
  {id:'c',status:'active',locationId:'miyama_town'}, {id:'d',status:'eliminated',locationId:'shinto'},
];
const totals = (id: string) => id === 'a' ? 6 : 4;
describe('坛之浦·八艘跳 / exchange preparation', () => {
  it('snapshots both original locations and plans opposite destinations without moving either player', () => {
    const original = structuredClone(seats);
    expect(planHigherPowerExchange(seats,'a','b',totals,()=>true)).toEqual({kind:'exchange',legs:[
      {playerId:'a',from:'miyama_town',to:'shinto'},{playerId:'b',from:'shinto',to:'miyama_town'},
    ]});
    expect(seats).toEqual(original);
  });
  it.each(['a','d','missing'])('rejects invalid choice %s before reading power', target => {
    expect(planHigherPowerExchange(seats,'a',target,()=>{throw Error('not reached')},()=>true)).toEqual({kind:'invalid',reason:'participant'});
  });
  it.each([4,3])('does not move on equal/lower action power %s', power => {
    expect(planHigherPowerExchange(seats,'a','b',id=>id==='a'?power:4,()=>true)).toEqual({kind:'unchanged',reason:'not_higher'});
  });
  it('does not invent exit/entry at an identical position',() => {
    expect(planHigherPowerExchange(seats,'a','c',totals,()=>{throw Error('no edge')})).toEqual({kind:'unchanged',reason:'same_location'});
  });
  it.each(['a','b'])('returns no partial move if either leg is blocked: %s', blocked => {
    expect(planHigherPowerExchange(seats,'a','b',totals,leg=>leg.playerId!==blocked)).toEqual({kind:'unchanged',reason:'blocked'});
  });
  it('does not default missing power or an undeployed target to zero or an arbitrary place',() => {
    expect(planHigherPowerExchange(seats,'a','b',()=>undefined,()=>true)).toEqual({kind:'invalid',reason:'power'});
    expect(planHigherPowerExchange([...seats,{id:'e',status:'active'}],'a','e',totals,()=>true)).toEqual({kind:'invalid',reason:'location'});
  });
});
