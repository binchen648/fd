import type { GameState } from '../schema/game';
import type { ExecutableCardDefinition } from './types';
import { isActiveAbilitySource } from '../core/card-source-state';
import { doEventsOfType, doEventsOfTypesInOrder, doHasProcessedEvent, appendProcessedKey, processedKeysWithPrefix } from '../do-incremental-capture';

const MASTER='master.julius_harwey';
const SOURCE=MASTER+'.skill.s1';
const ABILITY='julius.stealth';
const SKIPPED='julius_advance_deferred';
const DEPLOYED='julius_deferred_deployed';
const PREFIX='julius-stealth:';
const key=(actor:string,round:number,type:string)=>PREFIX+round+':'+actor+':'+type;

// This candidate is deliberately unregistered in the production content pack.
// Require the unique native master skill, not a transferred or copied card.
function source(s:GameState,actor:string) {
  const r=s.abilityRuntime;
  const p=s.players.find(x=>x.id===actor&&x.status==='active'&&x.masterCardId===MASTER);
  const d=r?.pack.cards[SOURCE] as ExecutableCardDefinition|undefined;
  if (!p||!d||d.ownerId!==MASTER||d.cardType!=='master_skill'||d.initialZone!=='skill'||
    d.mode!=='automatic'||!d.abilities.some(a=>a.id===ABILITY&&a.kind==='passive'&&a.activation.trigger==='while_active')) return;
  const c=s.cards.filter(x=>x.instanceId===actor+'-'+SOURCE&&x.definitionId===SOURCE&&x.ownerPlayerId===actor);
  return c.length===1&&!c[0]!.generatedBy?c[0]:undefined;
}
function evidence(s:GameState,actor:string,type:string) {
  return doEventsOfType(s.abilityRuntime?.events??[],type).filter(e=>e.type===type&&e.playerId===actor&&e.roundNumber===s.round.roundNumber&&
    e.sourceCardId===actor+'-'+SOURCE&&e.abilityId===ABILITY&&doHasProcessedEvent(s.abilityRuntime!.processedEvents,key(actor,s.round.roundNumber,type)));
}
export function juliusSkipsAdvance(s:GameState,actor:string):boolean {
  const c=source(s,actor);
  return s.round.activePhase==='advance'&&!!c&&c.controllerPlayerId===actor&&c.zone==='skill'&&isActiveAbilitySource(s,c.instanceId)&&
    s.players.some(p=>p.id===actor&&p.seat===s.round.prioritySeat&&!p.locationId);
}
export function establishJuliusStealth(s:GameState,actor:string):void {
  if(!juliusSkipsAdvance(s,actor)||evidence(s,actor,SKIPPED).length) return;
  appendProcessedKey(s.abilityRuntime!.processedEvents,key(actor,s.round.roundNumber,SKIPPED));
  s.abilityRuntime!.events.push({type:SKIPPED,roundNumber:s.round.roundNumber,playerId:actor,sourceCardId:actor+'-'+SOURCE,abilityId:ABILITY});
}
export function juliusPendingActionDeployment(s:GameState,actor:string):boolean {
  // Read only the established obligation; later source suppression cannot erase it.
  return s.round.activePhase==='action'&&!!source(s,actor)&&s.players.some(p=>p.id===actor&&p.seat===s.round.prioritySeat&&!p.locationId)&&
    evidence(s,actor,SKIPPED).length===1&&evidence(s,actor,DEPLOYED).length===0;
}
export function completeJuliusDeployment(s:GameState,actor:string):void {
  if(evidence(s,actor,SKIPPED).length!==1||evidence(s,actor,DEPLOYED).length)throw Error('Invalid Julius deployment completion');
  appendProcessedKey(s.abilityRuntime!.processedEvents,key(actor,s.round.roundNumber,DEPLOYED));
  s.abilityRuntime!.events.push({type:DEPLOYED,roundNumber:s.round.roundNumber,playerId:actor,sourceCardId:actor+'-'+SOURCE,abilityId:ABILITY});
}

export function juliusActionStartOwed(s:GameState,actor:string):boolean {
  return s.round.activePhase==='action'&&!!source(s,actor)&&s.players.some(p=>p.id===actor&&p.seat===s.round.prioritySeat&&!!p.locationId)&&
    evidence(s,actor,SKIPPED).length===1&&evidence(s,actor,DEPLOYED).length===1&&
    !doHasProcessedEvent(s.abilityRuntime!.processedEvents,'action-turn-start:'+s.round.roundNumber+':'+actor);
}
export function validJuliusStealthForRestore(s:GameState):boolean {
  const r=s.abilityRuntime;
  const keys=processedKeysWithPrefix(r?.processedEvents,PREFIX);
  const receipts=doEventsOfTypesInOrder(r?.events??[],[SKIPPED,DEPLOYED]);
  if(!keys.length&&!receipts.length)return true;
  if(!r||new Set(keys).size!==keys.length||keys.length!==receipts.length)return false;
  const seen=new Set<string>();
  for(const row of receipts){
    const actor=row.playerId,round=row.roundNumber;
    if(!actor||round===undefined||!Number.isSafeInteger(round)||round<1||round>s.round.roundNumber||
      row.abilityId!==ABILITY||row.sourceCardId!==actor+'-'+SOURCE||!s.players.some(p=>p.id===actor&&p.masterCardId===MASTER)||
      !s.cards.some(c=>c.instanceId===row.sourceCardId&&c.definitionId===SOURCE&&c.ownerPlayerId===actor&&!c.generatedBy))return false;
    const id=key(actor,round,row.type);
    if(seen.has(id)||!keys.includes(id))return false;
    seen.add(id);
    if(row.type===DEPLOYED&&!seen.has(key(actor,round,SKIPPED)))return false;
    if(round===s.round.roundNumber&&row.type===SKIPPED&&
       !keys.includes(key(actor,round,DEPLOYED))&&doHasProcessedEvent(r.processedEvents,'action-turn-start:'+round+':'+actor))return false;
  }
  return seen.size===keys.length;
}