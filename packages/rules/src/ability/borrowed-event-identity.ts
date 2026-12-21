import type { GameState } from '../schema/game';

const borrowed = 'lostbelt.proper-human-history.borrowed:';
const slot = 'lostbelt.proper-human-history.deck-slot:';
const pending = 'lostbelt.proper-human-history.pending:';

export interface PhysicalDeckEvent { eventCardId: string; ruleInstanceId?: string }

export function markBorrowedEvent(state: GameState,id:string):void {
  state.abilityRuntime!.abilityUsage[borrowed+id]=state.round.roundNumber;
}

export function isBorrowedEvent(state:GameState,id:string|undefined):id is string {
  return id!==undefined && state.abilityRuntime?.abilityUsage[borrowed+id]===state.round.roundNumber;
}

export function readPhysicalEventDeck(state:GameState):PhysicalDeckEvent[] {
  const bySlot=new Map<number,string>();
  for(const [key,index] of Object.entries(state.abilityRuntime?.abilityUsage??{})) {
    if(!key.startsWith(slot))continue;
    const id=key.slice(slot.length);
    if(isBorrowedEvent(state,id))bySlot.set(index,id);
  }
  return (state.eventDeck??[]).map((eventCardId,index)=>{
    const ruleInstanceId=bySlot.get(index);
    return {eventCardId,...(ruleInstanceId?{ruleInstanceId}:{})};
  });
}

export function writePhysicalEventDeck(state:GameState,entries:readonly PhysicalDeckEvent[]):void {
  const usage=state.abilityRuntime?.abilityUsage;
  if(usage){
    for(const key of Object.keys(usage))if(key.startsWith(slot))delete usage[key];
    entries.forEach(({ruleInstanceId},index)=>{
      if(isBorrowedEvent(state,ruleInstanceId))usage[slot+ruleInstanceId]=index;
    });
  }
  state.eventDeck=entries.map(entry=>entry.eventCardId);
}

export function splicePhysicalEventDeck(state:GameState,index:number,count:number,...items:PhysicalDeckEvent[]):PhysicalDeckEvent[] {
  const cards=readPhysicalEventDeck(state);
  const removed=cards.splice(index,count,...items);
  writePhysicalEventDeck(state,cards);
  return removed;
}

export function borrowedInTransit(state:GameState,lane:string):string|undefined {
  const prefix=pending+lane+':';
  const key=Object.keys(state.abilityRuntime?.abilityUsage??{}).find(key=>
    key.startsWith(prefix)&&isBorrowedEvent(state,key.slice(prefix.length)));
  return key?.slice(prefix.length);
}

export function setBorrowedInTransit(state:GameState,lane:string,id?:string):void {
  const usage=state.abilityRuntime?.abilityUsage;
  if(!usage)return;
  const prefix=pending+lane+':';
  for(const key of Object.keys(usage))if(key.startsWith(prefix))delete usage[key];
  if(isBorrowedEvent(state,id))usage[prefix+id]=state.round.roundNumber;
}