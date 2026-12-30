import {describe,expect,it} from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { PRINTED_ASCENSION,availableFood,payFood,settleRecycle,validateFoodLedger,type FoodLedger } from './shirou-meal-subcontract.fixture';

function fixture(){
  const session=createMatchSession({seed:20260907,startingMasterIds:referenceSevenMasters,startingServantIds:referenceSevenServants,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
  const state=session.state, actor=state.players[0]!.id;
  state.players[0]!.mana=8; state.players[0]!.vp=5;
  // Explicit bounded owned-token precondition, not fake successful procurement.
  const ledger:FoodLedger={owner:actor,tokens:[{id:'m1',kind:'meat'},{id:'m2',kind:'meat'},{id:'m3',kind:'meat'},{id:'v1',kind:'vegetable'},{id:'f1',kind:'fish'}],payments:[],recycles:[]};
  return {state,actor,ledger};
}
const balance=(s:ReturnType<typeof fixture>['state'],actor:string)=>s.players.find(p=>p.id===actor)!;

describe('Shirou Meal unregistered bounded resource component (not native dispatch)',()=>{
  it('pays actual mana and a specifically selected food without consuming meat by default',()=>{
    expect(PRINTED_ASCENSION).toEqual({attributes:['力量'],cost:3,basePower:8,foodCost:1});
    const {state,actor,ledger}=fixture();const before=JSON.stringify(state);
    const result=payFood(state,ledger,actor,'a1','ascension',['f1']);
    expect(balance(result.state,actor).mana).toBe(5);
    expect(availableFood(result.ledger).map(t=>t.id)).toEqual(['m1','m2','m3','v1']);
    expect(JSON.stringify(state)).toBe(before);expect(ledger.payments).toEqual([]);
    expect(()=>payFood(result.state,result.ledger,actor,'a1','ascension',['m1'])).toThrow('STALE_OPERATION');
  });
  it('rejects invalid entity, repeated entity and possession gate ahead of payment',()=>{
    const {state,actor,ledger}=fixture();const before=JSON.stringify(state);
    expect(()=>payFood(state,ledger,actor,'bad','same',['m1','m1','m2'])).toThrow('INVALID_FOOD_LEDGER');
    expect(()=>payFood(state,ledger,actor,'bad','ascension',['foreign'])).toThrow('INVALID_FOOD_LEDGER');
    expect(()=>payFood(state,ledger,'different-player','bad','ascension',['m1'])).toThrow('INVALID_OWNER');
    expect(JSON.stringify(state)).toBe(before);
    balance(state,actor).mana=7;expect(()=>payFood(state,ledger,actor,'bad','ascension',['m1'])).toThrow('SKILL_ZONE_MANA_GATE');
    expect(balance(state,actor).mana).toBe(7);expect(ledger.payments).toEqual([]);
  });
  it('three alike +6 and three different use actual +4 mana without duplicate consumption',()=>{
    const {state,actor,ledger}=fixture();
    const same=payFood(state,ledger,actor,'s1','same',['m1','m2','m3']);
    expect(same.power).toBe(6);expect(balance(same.state,actor).mana).toBe(8);expect(availableFood(same.ledger).map(t=>t.id)).toEqual(['v1','f1']);
    const different=payFood(state,ledger,actor,'d1','different',['m1','v1','f1']);
    expect(different.power).toBe(0);expect(balance(different.state,actor).mana).toBe(12);expect(availableFood(different.ledger).map(t=>t.id)).toEqual(['m2','m3']);
  });
  it('one paid protection survives JSON shape roundtrip, ignores nonqualifying and covers one real-recycle fact',()=>{
    const {state,actor,ledger}=fixture();const paid=payFood(state,ledger,actor,'s1','same',['m1','m2','m3']);
    const restored=validateFoodLedger(JSON.parse(JSON.stringify(paid.ledger)));
    const excluded=settleRecycle(paid.state,restored,actor,'effect',{kind:'effect',moved:3});
    expect(excluded.ledger.recycles).toEqual([]);
    expect(settleRecycle(excluded.state,excluded.ledger,actor,'empty',{kind:'ordinary',moved:0}).ledger.recycles).toEqual([]);
    const protectedResult=settleRecycle(excluded.state,excluded.ledger,actor,'r1',{kind:'ordinary',moved:3});
    expect(balance(protectedResult.state,actor).vp).toBe(5);expect(protectedResult.ledger.recycles[0]!.protectedBy).toBe('s1');
    expect(()=>settleRecycle(protectedResult.state,protectedResult.ledger,actor,'r1',{kind:'ordinary',moved:3})).toThrow('STALE_OPERATION');
    const loss=settleRecycle(protectedResult.state,protectedResult.ledger,actor,'r2',{kind:'ordinary',moved:4});
    expect(balance(loss.state,actor).vp).toBe(2);
    const floor=settleRecycle(loss.state,loss.ledger,actor,'r3',{kind:'ordinary',moved:4});
    expect(balance(floor.state,actor).vp).toBe(0);
    expect(floor.state.abilityRuntime!.events).toContainEqual(expect.objectContaining({playerId:actor,resource:'victory_points',delta:-2,after:0}));
  });
  it('rejects tampered shape, spent IDs and protection reuse (shape check, not cryptographic restore)',()=>{
    const {state,actor,ledger}=fixture();const paid=payFood(state,ledger,actor,'s1','same',['m1','m2','m3']);
    expect(()=>validateFoodLedger({...paid.ledger,forged:true})).toThrow('INVALID_FOOD_LEDGER');
    expect(()=>validateFoodLedger({...paid.ledger,payments:[...paid.ledger.payments,{id:'dup',type:'ascension',tokenIds:['m1'],round:state.round.roundNumber,sequence:2}]})).toThrow('INVALID_FOOD_LEDGER');
    const r={id:'a',round:state.round.roundNumber,protectedBy:'s1',sequence:2};
    expect(()=>validateFoodLedger({...paid.ledger,recycles:[r,{...r,id:'b',sequence:3}]})).toThrow('INVALID_FOOD_LEDGER');
    expect(()=>validateFoodLedger({...paid.ledger,recycles:[{...r,protectedBy:null}]})).toThrow('INVALID_FOOD_LEDGER');
    expect(()=>validateFoodLedger({...paid.ledger,recycles:[{...r,sequence:1}]})).toThrow('INVALID_FOOD_LEDGER');
  });
});
