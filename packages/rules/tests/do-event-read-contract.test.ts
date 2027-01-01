import { describe, expect, it } from 'vitest';
import * as query from '../src/do-incremental-capture';
import type { GameState } from '../src/schema/game';
import type { SafeEvent } from '../src/ability/types';

const A = 'test-receipt-a', B = 'test-receipt-b';
const row = (type: string, marker: string): SafeEvent => ({type,sourceCardId:'source',abilityId:'ability',
  playerId:'p1',controllerId:'p2',triggerEventId:'trigger',details:{marker}});
const marker = (e: SafeEvent) => e.details!.marker;
const plain = (): SafeEvent[] => [row(A,'one'),row(B,'one'),row(A,'one'),row(A,'two')];
const state = (events: SafeEvent[]): GameState => ({log:[],abilityRuntime:{pack:{},events,processedEvents:[]}} as unknown as GameState);
function assertQuery(events: SafeEvent[], expected: string[]) {
  expect(query.doEventsOfType(events,A).map(marker)).toEqual(expected);
  expect(query.doEventsOfType(events,'unknown')).toEqual([]);
  expect(query.doFindEventOfType(events,A,e=>marker(e)==='one')?.type).toBe(A);
  expect(query.doSomeEventOfType(events,A,e=>marker(e)==='one')).toBe(expected.includes('one'));
  expect(query.doSomeEventOfType(events,'unknown',()=>true)).toBe(false);
  expect(query.doFindEventOfType(events,'unknown',()=>true)).toBeUndefined();
}

describe('exact single-type history reads in ordinary and native indexed execution',()=>{
  it('collects only matching rows in order, preserving duplicate facts and ignoring same payload of another type',()=>{
    const events=plain(),before=structuredClone(events);
    expect(query.doEventsOfType(events,A)).toEqual([events[0],events[2],events[3]]);
    const result=query.doEventsOfType(events,A);expect(result).not.toBe(events);
    result.pop();expect(events).toEqual(before);
    assertQuery(events,['one','one','two']);
    events.push(row(A,'later'));
    events[0]!.type=B;
    assertQuery(events,['one','two','later']);
    assertQuery(JSON.parse(JSON.stringify(events)) as SafeEvent[],['one','two','later']);
  });
  it('short circuits ordinary find/some without reading unrelated suffix or invoking the predicate on other types',()=>{
    const events=[row(B,'same'),row(A,'same'),row(A,'later')];
    let suffixReads=0;Object.defineProperty(events[2]!,'type',{get(){suffixReads++;return A;}});
    const tested:string[]=[];
    expect(query.doFindEventOfType(events,A,e=>{tested.push(e.type);return true;})).toBe(events[1]);
    expect(query.doSomeEventOfType(events,A,e=>{tested.push(e.type);return true;})).toBe(true);
    expect(tested).toEqual([A,A]);expect(suffixReads).toBe(0);
    expect(query.doFindEventOfType(events,A,e=>marker(e)==='later')).toBe(events[2]);
    expect(suffixReads).toBe(1);
  });
  it('preserves exact prefix/suffix append order, sibling isolation, duplicates and native physical positions',()=>{
    const source=plain();const original=state(source);const indexed=query.cloneDoExecutionState(original,true)!;
    query.commitDoExecutionLedger(indexed);const before=indexed.abilityRuntime!.events;
    const a=query.cloneDoExecutionState(indexed)!;const b=query.cloneDoExecutionState(indexed)!;
    const ea=a.abilityRuntime!.events,eb=b.abilityRuntime!.events;
    ea.push(row(B,'tail'),row(A,'three'));eb.push(row(A,'sibling'));
    assertQuery(before,['one','one','two']);assertQuery(ea,['one','one','two','three']);assertQuery(eb,['one','one','two','sibling']);
    expect(query.doFindEventOfType(ea,A,e=>marker(e)==='three')).toMatchObject({type:A,details:{marker:'three'}});
    expect(query.doFindEventOfType(ea,A,e=>marker(e)==='sibling')).toBeUndefined();
    expect(query.doEventsOfTypesInOrder(ea,[B,A,A]).map(marker)).toEqual(['one','one','one','two','tail','three']);
    expect(query.doEventPositionsOfTypesInOrder(ea,[A,A]).map(r=>r.position)).toEqual([0,2,3,5]);
    const called:string[]=[];expect(query.doSomeEventOfType(ea,A,e=>{called.push(marker(e));return true;})).toBe(true);
    expect(called).toEqual(['one']);
    query.commitDoExecutionLedger(a);assertQuery(a.abilityRuntime!.events,['one','one','two','three']);
    assertQuery(before,['one','one','two']);assertQuery(eb,['one','one','two','sibling']);
    assertQuery(original.abilityRuntime!.events,['one','one','two']);
  });

  it('matches the long-history reference with exact predicate visits for head, middle, tail and miss',()=>{
    const events=Array.from({length:12000},(_,i)=>row(i%60===0?A:B,String(i)));
    const native=query.cloneDoExecutionState(state(events),true)!;query.commitDoExecutionLedger(native);
    const history=native.abilityRuntime!.events;
    events.push(row(B,'other-tail'),row(A,'live-tail'));
    history.push(row(B,'other-tail'),row(A,'live-tail'));
    const targets=['0','6000','11940','live-tail','missing'];
    const expectedVisits=[1,101,200,201,201];
    for(const [name,rows] of [['ordinary',events],['DO',history]] as const){
      const samples=[];
      for(const [i,target] of targets.entries()){
        let visits=0;
        const found=query.doFindEventOfType(rows,A,e=>{visits++;expect(e.type).toBe(A);return marker(e)===target;});
        expect(found).toEqual(events.find(e=>e.type===A&&marker(e)===target));
        expect(visits).toBe(expectedVisits[i]);
        visits=0;
        expect(query.doSomeEventOfType(rows,A,e=>{visits++;return marker(e)===target;})).toBe(found!==undefined);
        expect(visits).toBe(expectedVisits[i]);
        const timing=(fn:()=>unknown)=>{const t=performance.now();for(let n=0;n<100;n++)fn();return +(performance.now()-t).toFixed(3);};
        const predicate=(e:SafeEvent)=>marker(e)===target;
        const referenceMs=timing(()=>events.find(e=>e.type===A&&predicate(e)));
        const exactMs=timing(()=>query.doFindEventOfType(rows,A,predicate));
        samples.push({target,referenceMs,exactMs,predicateVisits:visits});
      }
      console.info('exact history query benchmark (100 reads per target; informational only)',name,JSON.stringify(samples));
    }
  });
});
