import {isHistoricalAmakusaCopiedSource} from './amakusa-linked-copy';
import {exactBookReplacementEvents} from './attack-entry-facts';
import {isRedSkillCard} from './skill-copy-stance';
import {physicalCardFaceStateMatches} from '../core/card-source-state';
import type {GameState} from '../schema/game';
import type {SafeEvent} from './types';
import type {ExecutableCardPack} from './executable-card-pack';
const NURSERY='servant.nursery';
const NURSERY_S1=NURSERY+'.skill.sc-nursery-1';
const NURSERY_RESTART=NURSERY_S1+'.restart-round-on-defeat';

function nativeDefinition(s:GameState):boolean {
  const d=s.abilityRuntime?.pack.cards[NURSERY_S1];
  const a=d?.abilities.find(entry=>entry.id===NURSERY_RESTART);
  return !!d && d.cardFace.cost===8 && d.cardFace.basePower===2 &&
    a?.kind==='forced_trigger' && a.execution.mode==='automatic' && a.activation.trigger==='before_controller_loses_battle' &&
    a.activation.requiresSourceState==='active' && a.effects.length===1 && a.effects[0]?.type==='restart_round_from_preparation' &&
    a.limit.type==='per_game' && a.limit.uses===1 && a.limit.scope==='this_card';
}
export function exactNurseryRestartSource(s:GameState, actor:string, sourceId:string) {
  const r=s.abilityRuntime, source=s.cards.find(c=>c.instanceId===sourceId);
  const d=r?.pack.cards[NURSERY_S1];
  return source?.definitionId===NURSERY_S1 && source.ownerPlayerId===actor && source.controllerPlayerId===actor &&
    source.generatedBy===undefined && r?.cardState[sourceId]?.temporaryAttack===undefined &&
    s.players.some(p=>p.id===actor && p.servantCardId===NURSERY) &&
    d?.cardType==='servant_skill' && nativeDefinition(s);
}

/** Physical original-role slots only; never copies, or a generated Book birth. */
export function originalNurseryBookSlots(s:GameState,actor:string):string[][] {
  const r=s.abilityRuntime;
  if(!r)return [];
  const pack=r.pack as ExecutableCardPack;
  if(pack.schemaVersion!=='fd-executable-card-pack-v1')return [];
  const role=pack.characters?.[NURSERY];
  if(role?.kind!=='servant')return [];
  const ids=role.cardIds.filter(id=>isRedSkillCard(pack.cards[id])&&pack.cards[id]!.ownerId===NURSERY&&pack.cards[id]!.initialZone==='skill');
  if(ids.length!==3||new Set(ids).size!==3)return [];
  const slots=ids.map(def=>s.cards.filter(c=>c.ownerPlayerId===actor&&c.generatedBy===undefined&&
    c.instanceId===actor+'-'+def&&c.definitionId===def));
  if(slots.some(group=>group.length!==1))return [];
  return slots.map(([c])=>[c!.instanceId,c!.definitionId]).sort((a,b)=>a[1]!.localeCompare(b[1]!));
}

function retiredOriginalNurseryBookSource(s:GameState,actor:string,sourceId:string,round:number,restartIndex:number):boolean {
  const r=s.abilityRuntime,source=s.cards.find(c=>c.instanceId===sourceId);
  if(!r||!source||source.instanceId!==actor+'-'+NURSERY_S1||source.definitionId!==NURSERY_S1||
    source.ownerPlayerId!==actor||source.controllerPlayerId!==actor||source.generatedBy!==undefined||
    source.zone!=='removed_from_game'||r.cardState[sourceId]?.active!==false||
    !physicalCardFaceStateMatches(s,sourceId,false)||r.cardState[sourceId]?.temporaryAttack!==undefined||
    s.servantOwnership?.[NURSERY]!==null||!s.players.some(p=>p.id===actor)||!nativeDefinition(s))return false;
  const originals=originalNurseryBookSlots(s,actor);
  if(new Set(originals.map(([id])=>id)).size!==originals.length||!originals.some(([id,def])=>id===sourceId&&def===NURSERY_S1)||
    !originals.every(([id])=>{
      const physical=s.cards.find(c=>c.instanceId===id);
      const state=r.cardState[id!];
      // Unplayed native slots never have a temporary cardState to close.
      return physical?.zone==='removed_from_game'&&physical.controllerPlayerId===actor&&
        (!state||(state.active===false&&physicalCardFaceStateMatches(s,id!,false)));
    }))return false;
  const matches=exactBookReplacementEvents(s,actor).filter(e=>{
    if(r.events.indexOf(e)<=restartIndex||e.roundNumber!<round||e.details?.previousServantDefinitionId!==NURSERY||
      Object.keys(e).length!==8||!Number.isSafeInteger(e.movedCount)||e.movedCount!<0||
      Object.keys(e.details).length!==4||e.details.retiredNurserySkillInstances!==JSON.stringify(originals))return false;
    const next=e.details.servantDefinitionId,character=next&&r.pack.characters?.[next];
    if(!character||character.kind!=='servant'||next===NURSERY)return false;
    const expected=character.cardIds.filter(id=>(r.pack as ExecutableCardPack).cards[id]?.initialZone==='skill');
    try{
      const slots:unknown=JSON.parse(e.details.skillInstances??'null');
      return expected.length>0&&Array.isArray(slots)&&slots.length===expected.length&&new Set(slots.map(pair=>Array.isArray(pair)&&pair[0])).size===slots.length&&
        slots.every((pair,i)=>Array.isArray(pair)&&pair.length===2&&typeof pair[0]==='string'&&pair[1]===expected[i]&&
          /^servant-replace-skill-[1-9][0-9]*$/.test(pair[0])&&s.cards.some(c=>c.instanceId===pair[0]&&
            c.definitionId===pair[1]&&c.generatedBy===e.sourceCardId&&c.ownerPlayerId===actor));
    }catch{return false;}
  });
  return matches.length===1;
}

function exactRestartReceiptIndex(s:GameState,e:SafeEvent):number {
  const r=s.abilityRuntime,index=r?.events.indexOf(e)??-1;
  return r&&index>=0&&e.type==='round_restarted_from_preparation'&&Number.isSafeInteger(e.roundNumber)&&e.roundNumber!>0&&
    e.roundNumber!<=s.round.roundNumber&&!!e.playerId&&!!e.sourceCardId&&e.abilityId===NURSERY_RESTART&&
    Object.keys(e).length===5&&r.abilityUsage[e.sourceCardId+':'+e.abilityId]===1?index:-1;
}
/** Exact native same-numbered restart receipt, including a proven later original-slot retirement.
 * This reader is historical only: a retired source does not gain current activation authority. */
function nativeReceiptSource(s:GameState,e:SafeEvent,index:number):boolean {
  return exactNurseryRestartSource(s,e.playerId!,e.sourceCardId!)||
    retiredOriginalNurseryBookSource(s,e.playerId!,e.sourceCardId!,e.roundNumber!,index);
}
export function exactNativeNurseryRestartReceipt(s:GameState,e:SafeEvent):boolean {
  const index=exactRestartReceiptIndex(s,e);
  return index>=0&&nativeReceiptSource(s,e,index);
}
/** Current original Nursery or the already-committed, exact linked copy accepted by existing activation provenance. */
export function exactVerifiedNurseryRestartSource(s:GameState,actor:string,sourceId:string,round:number,beforeIndex:number):boolean {
  return exactNurseryRestartSource(s,actor,sourceId)||isHistoricalAmakusaCopiedSource(s,actor,sourceId,NURSERY_S1,round,beforeIndex);
}
/** A restart receipt is an epoch boundary only for an independently proven legal source. */
export function exactVerifiedNurseryRestartReceipt(s:GameState,e:SafeEvent):boolean {
  const index=exactRestartReceiptIndex(s,e);
  return index>=0&&(nativeReceiptSource(s,e,index)||
    isHistoricalAmakusaCopiedSource(s,e.playerId!,e.sourceCardId!,NURSERY_S1,e.roundNumber!,index));
}
