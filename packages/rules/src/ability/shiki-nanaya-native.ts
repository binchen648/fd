import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { EffectContext, ExecutableCardDefinition, SafeEvent, RuleNode } from './types';
import { isActiveAbilitySource } from '../core/card-source-state';
import { doHasProcessedEvent,processedKeysWithPrefix } from '../do-incremental-capture';
import { nativeRoundAttempt } from './round-attempt-event';
import { hasHistoricalSakuraOwnershipTransfer } from './sakura-master';
import {isShikiAbility} from './shiki-nanaya-contract';
import {isAcceptedMasterAscensionUnlockAbility} from './master-ascension-unlock-capability';
import {DRAW_BONUS_FACT} from './master-deck-draw-bonus';

export const SHIKI_MASTER = 'master.shiki-nanaya';
export const SHIKI_OPENING_SOURCE = SHIKI_MASTER + '.skill.s1b';
export const SHIKI_EYE = SHIKI_MASTER + '.skill.s2';
export const SHIKI_OPENING = 'shiki.demon-hunter.opening';
export const SHIKI_CAPTURE = 'shiki.mystic-eyes.capture';
export const SHIKI_FLASH_STOCK = [SHIKI_MASTER + '.deck.flash-sheath', SHIKI_MASTER + '.deck.flash-step'] as const;
export const SHIKI_ASCENSION = SHIKI_MASTER + '.skill.ascension';

/** Physical copies, never a mutable printed profile or a generated copy. */
export function shikiStockInstanceId(actor: string, definitionId: string, copy: number): string {
  return `${actor}-${definitionId}-${copy}`;
}
export function isShikiStock(s: GameState, card: CardInstance | undefined, actor: string): boolean {
  if (!card || card.ownerPlayerId !== actor || card.controllerPlayerId !== actor || card.generatedBy !== undefined ||
      !s.players.some(p => p.id === actor && p.masterCardId === SHIKI_MASTER)) return false;
  const def = s.abilityRuntime?.pack.cards[card.definitionId] as ExecutableCardDefinition | undefined;
  return !!def && def.ownerId === SHIKI_MASTER && def.cardType === 'master_deck_card' &&
    SHIKI_FLASH_STOCK.some(id => id === def.id && [1,2,3].some(copy => card.instanceId === shikiStockInstanceId(actor,id,copy)));
}
export function shikiRemainingStock(s: GameState, actor: string): string[] {
  return s.cards.filter(c => c.zone === 'outside_game' && isShikiStock(s,c,actor)).map(c => c.instanceId).sort();
}

/** Candidate order is independent of hidden draw order. The transaction caller must
 * validate the matched, equally sized old/new selections before moving either side. */
export function shikiOpeningPlan(s: GameState, ctx: Pick<EffectContext,'controllerId'|'sourceCardId'|'abilityId'|'event'>) {
  const r=s.abilityRuntime, actor=ctx.controllerId;
  const src=s.cards.find(c=>c.instanceId===ctx.sourceCardId);
  if (!r?.pack.contentIdentity || r.preventEffects || ctx.abilityId!==SHIKI_OPENING ||
      ctx.event?.type!=='game_start' || ctx.event.id!=='match-session-game-start' ||
      !doHasProcessedEvent(r.processedEvents,ctx.event.id) || r.openingDeckMembership?.status!=='pending' ||
      s.round.roundNumber!==1 || !['preparation','round_start'].includes(s.round.activePhase) ||
      !src || src.definitionId!==SHIKI_OPENING_SOURCE || src.instanceId!==actor+'-'+src.definitionId ||
      src.ownerPlayerId!==actor || src.controllerPlayerId!==actor || src.zone!=='skill' ||
      !s.players.some(p=>p.id===actor&&p.masterCardId===SHIKI_MASTER&&p.status==='active') ||
      !r.pack.cards[src.definitionId]?.abilities.some(a=>a.id===SHIKI_OPENING) ||
      !isActiveAbilitySource(s,src.instanceId)) return;
  const stock=shikiRemainingStock(s,actor);
  if (stock.length!==6 || s.cards.some(c=>c.ownerPlayerId===actor&&c.zone==='hand') || r.events.some(e=>e.type==='shiki_opening_committed'&&e.playerId===actor)) return;
  const deck=s.cards.filter(c=>c.zone==='deck'&&c.ownerPlayerId===actor&&c.controllerPlayerId===actor).map(c=>c.instanceId).sort();
  return {stock, deck, maximum:Math.min(4,deck.length,stock.length)};
}
export function validShikiOpeningSelection(plan: NonNullable<ReturnType<typeof shikiOpeningPlan>>, stock: string[], oldCards: string[]): boolean {
  return stock.length===oldCards.length && stock.length<=plan.maximum &&
    new Set(stock).size===stock.length && new Set(oldCards).size===oldCards.length &&
    stock.every(id=>plan.stock.includes(id)) && oldCards.every(id=>plan.deck.includes(id));
}

/** The previous real multi-participant battle is the passive's trigger, not a
 * win/loss flag nor an empty battlefield. */
export function shikiFoughtPreviousRound(s: GameState,actor: string): boolean {
  const r=s.abilityRuntime, previous=s.round.roundNumber-1;
  if (!r || previous<1) return false;
  return Object.values(r.trustedBattleResultSnapshots??{}).some(b=>
    b.battlePhaseResolutionId === 'battle-phase:'+previous && b.battleParticipantIds.length>1 &&
    b.battleParticipantIds.includes(actor) && doHasProcessedEvent(r.processedEvents,b.resultId));
}

/** Only actual capture receipts identify a target. Current-round reads additionally
 * bind the accepted round attempt, while per-game uniqueness sees the lifetime record. */
export function shikiCapturedPlayers(s: GameState,actor: string,currentRound=false): string[] {
  const events=s.abilityRuntime?.events??[];
  const result=new Set<string>();
  for (const e of events) {
    if (e.type!=='shiki_capture_committed' || e.playerId!==actor || e.abilityId!==SHIKI_CAPTURE ||
        !e.details?.targetPlayerId || !s.players.some(p=>p.id===e.details?.targetPlayerId)) continue;
    if(currentRound&&(e.roundNumber!==s.round.roundNumber||e.details.attempt!==String(nativeRoundAttempt(s)))) continue;
    result.add(e.details.targetPlayerId);
  }
  return [...result];
}
export function shikiCaptureTargets(s: GameState,actor: string): string[] {
  const used=new Set(shikiCapturedPlayers(s,actor));
  return s.players.filter(p=>p.status==='active'&&!used.has(p.id)).map(p=>p.id);
}

function exactStringList(raw:unknown):string[]|undefined {
  if(typeof raw!=='string')return;
  try {
    const ids:unknown=JSON.parse(raw);
    if(Array.isArray(ids)&&ids.every(id=>typeof id==='string')&&new Set(ids).size===ids.length&&JSON.stringify(ids)===raw)return ids;
  }catch{return;}
  return;
}
/** Opening proof remains tied to the immutable physical membership boundary after
 * later ownership transfers. The pending root is permitted only before commit. */
export function validShikiOpeningHistory(s:GameState):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  const receipts=r.events.filter(e=>e.type==='shiki_opening_committed');
  const actors=s.players.filter(p=>p.masterCardId===SHIKI_MASTER||receipts.some(e=>e.playerId===p.id));
  if(receipts.some(e=>!actors.some(p=>p.id===e.playerId)))return false;
  for(const p of actors){
    const source=s.cards.find(c=>c.instanceId===p.id+'-'+SHIKI_OPENING_SOURCE);
    if(!source||source.definitionId!==SHIKI_OPENING_SOURCE||source.ownerPlayerId!==p.id||source.generatedBy!==undefined||
      !r.pack.cards[source.definitionId]?.abilities.some(a=>a.id===SHIKI_OPENING))return false;
    const rows=receipts.filter(e=>e.playerId===p.id);
    if(rows.length>1)return false;
    const stock=SHIKI_FLASH_STOCK.flatMap(def=>[1,2,3].map(copy=>shikiStockInstanceId(p.id,def,copy)));
    const receipt=rows[0],index=receipt?r.events.indexOf(receipt):-1;
    for(const id of stock){
      const c=s.cards.find(c=>c.instanceId===id);
      if(!c||c.generatedBy!==undefined||!SHIKI_FLASH_STOCK.some(def=>c.definitionId===def&&[1,2,3].some(n=>id===shikiStockInstanceId(p.id,def,n)))||
        (c.ownerPlayerId!==p.id&&!hasHistoricalSakuraOwnershipTransfer(s,c,p.id,index)))return false;
    }
    if(!receipt){
      if(r.openingDeckMembership?.status!=='pending'||s.round.roundNumber!==1||stock.some(id=>s.cards.find(c=>c.instanceId===id)?.zone!=='outside_game'))return false;
      continue;
    }
    const selected=exactStringList(receipt.details?.selected),old=exactStringList(receipt.details?.replaced);
    if(receipt.sourceCardId!==source.instanceId||receipt.abilityId!==SHIKI_OPENING||receipt.visibility!==p.id||
       receipt.triggerEventId!=='match-session-game-start'||receipt.roundNumber!==1||!selected||!old||selected.length>4||selected.length!==old.length||
       selected.some(id=>!stock.includes(id))||old.some(id=>stock.includes(id)||!s.cards.some(c=>c.instanceId===id&&c.zone==='removed_from_game'&&c.ownerPlayerId===p.id)))return false;
    const membership=r.openingDeckMembership;
    if(membership?.status==='finalized'){
      const members=membership.membersByPlayer[p.id];
      if(!members||selected.some(id=>!members.includes(id))||old.some(id=>members.includes(id))||stock.some(id=>!selected.includes(id)&&members.includes(id)))return false;
    }else if(membership?.status!=='pending')return false;
  }
  return true;
}

export function historicalShikiEye(s:GameState,actor:string,sourceId:string):boolean {
  const r=s.abilityRuntime,c=s.cards.find(c=>c.instanceId===sourceId);
  if(!r?.pack.contentIdentity||!c||c.definitionId!==SHIKI_EYE||c.ownerPlayerId!==actor||c.generatedBy!==actor+'-'+SHIKI_MASTER+'.skill.s1')return false;
  const rows=r.events.filter(e=>e.type==='card_created'&&e.cardInstanceId===sourceId);
  return rows.length===1&&rows[0]?.sourceCardId===c.generatedBy&&rows[0].playerId===actor&&rows[0].abilityId==='shiki.half-body.provision'&&
    rows[0].toZone==='skill'&&rows[0].movedCount===1;
}
export function liveShikiEye(s:GameState,actor:string,sourceId:string):boolean {
  const c=s.cards.find(c=>c.instanceId===sourceId);
  return !!c&&historicalShikiEye(s,actor,sourceId)&&!s.abilityRuntime?.preventEffects&&c.controllerPlayerId===actor&&c.zone==='skill'&&
    s.players.some(p=>p.id===actor&&p.masterCardId===SHIKI_MASTER&&p.status==='active')&&isActiveAbilitySource(s,sourceId);
}
export function shikiTopCards(s:GameState,owner:string):string[] {
  return s.cards.filter(c=>c.zone==='deck'&&c.ownerPlayerId===owner&&c.controllerPlayerId===owner).slice(0,3).map(c=>c.instanceId);
}
export function shikiDamage(s:GameState,actor:string):number {
  return (s.abilityRuntime?.events??[]).filter(e=>e.type==='shiki_damage_received'&&e.playerId===actor&&e.delta===1).length;
}

const CAPTURE_PREFIX='shiki-capture-proof:';
export function shikiCaptureProof(actor:string,source:string,target:string,round:number,attempt:number,id:string,top:string[],discard:string[],ordered:string[]):string {
  return CAPTURE_PREFIX+JSON.stringify([actor,source,target,round,attempt,id,top,discard,ordered]);
}
export function validShikiCaptureHistory(s:GameState):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  const captures=new Set<string>(),targets=new Set<string>(),witnesses=new Set<string>();
  const damageByResult=new Map<string,number>();
  for(const [i,e] of r.events.entries()){
    if(e.type==='shiki_damage_received'&&e.abilityId===SHIKI_CAPTURE){
      if(!e.resultId||damageByResult.has(e.resultId)||e.delta!==1||!e.playerId||!e.sourceCardId||!historicalShikiEye(s,e.playerId,e.sourceCardId)||
         !Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>s.round.roundNumber||e.details?.attempt!==String(nativeRoundAttempt(s,e.roundNumber,i)))return false;
      damageByResult.set(e.resultId,i);
    }
    if(e.type!=='shiki_capture_committed')continue;
    const actor=e.playerId,source=e.sourceCardId,target=e.details?.targetPlayerId,round=e.roundNumber,id=e.resultId;
    const top=exactStringList(e.details?.top),discard=exactStringList(e.details?.discard),ordered=exactStringList(e.details?.ordered);
    if(!actor||!source||!historicalShikiEye(s,actor,source)||!target||!s.players.some(p=>p.id===target)||!round||round<1||round>s.round.roundNumber||!id||captures.has(id)||targets.has(JSON.stringify([actor,target]))||
      e.abilityId!==SHIKI_CAPTURE||e.visibility!==actor||!top||top.length<1||top.length>3||!discard||!ordered||
      discard.some(id=>!top.includes(id))||ordered.some(id=>!top.includes(id)||discard.includes(id))||discard.length+ordered.length!==top.length||
      top.some(id=>!s.cards.some(c=>c.instanceId===id)))return false;
    const attempt=nativeRoundAttempt(s,round,i),damageIndex=damageByResult.get(id), damage=damageIndex===undefined?undefined:r.events[damageIndex];
    if(e.details?.attempt!==String(attempt)||!damage||damageIndex!==i-1||damage.sourceCardId!==source||damage.playerId!==actor||damage.roundNumber!==round)return false;
    const proof=shikiCaptureProof(actor,source,target,round,attempt,id,top,discard,ordered);
    if(!doHasProcessedEvent(r.processedEvents,proof))return false;
    witnesses.add(proof);captures.add(id);targets.add(JSON.stringify([actor,target]));
  }
  if(damageByResult.size!==captures.size||processedKeysWithPrefix(r.processedEvents,CAPTURE_PREFIX).some(key=>!witnesses.has(key)))return false;
  const deaths=new Set<string>();
  for(const [i,e] of r.events.entries())if(e.type==='shiki_death_settled'){
    const actor=e.playerId,source=e.sourceCardId,round=e.roundNumber,key=JSON.stringify([actor,round]);
    if(!actor||!source||!historicalShikiEye(s,actor,source)||!round||![9,11].includes(round)||round>s.round.roundNumber||deaths.has(key)||
      e.abilityId!=='shiki.mystic-eyes.death'||e.triggerEventId!=='round-start:'+round||!doHasProcessedEvent(r.processedEvents,e.triggerEventId))return false;
    const damage=r.events.slice(0,i).filter(row=>row.type==='shiki_damage_received'&&row.playerId===actor&&row.delta===1).length;
    const loss=r.events[i-1];
    if(e.details?.damage!==String(damage)||!loss||loss.type!=='shiki_death_vp_loss'||loss.playerId!==actor||loss.sourceCardId!==source||loss.abilityId!==e.abilityId||
       loss.triggerEventId!==e.triggerEventId||loss.roundNumber!==round||typeof loss.before!=='number'||loss.after!==Math.max(0,loss.before-damage)||loss.delta!==loss.after-loss.before)return false;
    deaths.add(key);
  }
  // A committed VP transaction also owns the reverse edge to its one settlement.
  for(const [i,loss] of r.events.entries())if(loss.type==='shiki_death_vp_loss'){
    const settled=r.events[i+1];
    if(settled?.type!=='shiki_death_settled'||settled.playerId!==loss.playerId||settled.sourceCardId!==loss.sourceCardId||
      settled.abilityId!==loss.abilityId||settled.roundNumber!==loss.roundNumber||settled.triggerEventId!==loss.triggerEventId)return false;
  }
  return true;
}

export function shikiAnemiaSource(s:GameState,actor:string):CardInstance|undefined {
  const r=s.abilityRuntime;if(!r||r.preventEffects||!s.players.some(p=>p.id===actor&&p.masterCardId===SHIKI_MASTER&&p.status==='active')||!shikiFoughtPreviousRound(s,actor))return;
  const sourceId=SHIKI_MASTER+'.skill.s1a',c=s.cards.find(c=>c.instanceId===actor+'-'+sourceId&&c.definitionId===sourceId&&c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&c.zone==='skill'&&c.generatedBy===undefined);
  return c&&isActiveAbilitySource(s,c.instanceId)&&r.pack.cards[sourceId]?.abilities.some(a=>a.id==='shiki.anemia.previous-battle'&&isShikiAbility(a,sourceId))?c:undefined;
}

export const SHIKI_IMPULSE='shiki.flash-sheath.impulse';
export const SHIKI_SPIDER='shiki.flash-step.spider';
export const SHIKI_OWN_MOVE_PREFIX='shiki-own-move:';
export function shikiOwnMoveProof(actor:string,eventId:string,round:number,attempt:number):string {
  return SHIKI_OWN_MOVE_PREFIX+JSON.stringify([actor,eventId,round,attempt]);
}
export function shikiImpulseUseProof(actor:string,eventId:string):string {
  return 'shiki-impulse-use:'+JSON.stringify([actor,eventId]);
}
const SHIKI_VISIT_PROOF='shiki-visit-proof:';
export function shikiVisitProof(e:SafeEvent):string{
  return SHIKI_VISIT_PROOF+JSON.stringify([e.playerId,e.roundNumber,e.details?.attempt,e.details?.fromLocationId,e.details?.locationId,e.details?.nativeLogIndex]);
}
export function shikiOwnMoveReceipt(s:GameState,actor:string,eventId:string):SafeEvent|undefined{
  const r=s.abilityRuntime,round=s.round.roundNumber,attempt=nativeRoundAttempt(s);
  let index=(r?.events.length??0)-1;
  for(;index>=0;index--){const e=r!.events[index]!;if(e.type==='shiki_location_visit'&&e.playerId===actor&&e.roundNumber===round&&e.details?.attempt===String(attempt))break;}
  const visit=r?.events[index];if(!visit)return;
  return {type:'shiki_own_move_committed',playerId:actor,roundNumber:round,triggerEventId:eventId,
    details:{attempt:String(attempt),visitIndex:String(index)}};
}
function validShikiMovementHistory(s:GameState):boolean{
  const r=s.abilityRuntime;if(!r)return true;
  const visits=new Set<number>(),proofs=new Set<string>(),moves=new Set<string>();
  const actors=new Set(s.players.filter(p=>p.masterCardId===SHIKI_MASTER).map(p=>p.id));
  for(const [i,e] of r.events.entries()){
    if(e.type==='shiki_location_visit'){
      const actor=e.playerId,round=e.roundNumber,from=e.details?.fromLocationId,to=e.details?.locationId,raw=e.details?.nativeLogIndex;
      if(!actor||!actors.has(actor)||!round||round<1||round>s.round.roundNumber||!from||!to||from===to||
        !s.map.locations.some(l=>l.id===from)||!s.map.locations.some(l=>l.id===to)||!raw||!/^(0|[1-9][0-9]*)$/.test(raw))return false;
      const index=Number(raw),log=s.log[index],p=log?.payload,key=shikiVisitProof(e);
      if(!Number.isSafeInteger(index)||visits.has(index)||!log||log.type!=='movement'||p?.playerId!==actor||p.from!==from||p.to!==to||p.roundNumber!==round||
        e.details?.attempt!==String(nativeRoundAttempt(s,round,i))||proofs.has(key)||!doHasProcessedEvent(r.processedEvents,key))return false;
      visits.add(index);proofs.add(key);
    }
    if(e.type==='shiki_own_move_committed'){
      const actor=e.playerId,round=e.roundNumber,event=e.triggerEventId,raw=e.details?.visitIndex;
      if(!actor||!actors.has(actor)||!round||!event||!raw||!/^(0|[1-9][0-9]*)$/.test(raw))return false;
      const at=Number(raw),visit=r.events[at],attempt=nativeRoundAttempt(s,round,i),key=shikiOwnMoveProof(actor,event,round,attempt);
      if(!Number.isSafeInteger(at)||at>=i||visit?.type!=='shiki_location_visit'||visit.playerId!==actor||visit.roundNumber!==round||visit.details?.attempt!==String(attempt)||
        e.details?.attempt!==String(attempt)||moves.has(key)||!doHasProcessedEvent(r.processedEvents,key)||!doHasProcessedEvent(r.processedEvents,event))return false;
      moves.add(key);
    }
  }
  return processedKeysWithPrefix(r.processedEvents,SHIKI_VISIT_PROOF).length===proofs.size&&
    processedKeysWithPrefix(r.processedEvents,SHIKI_OWN_MOVE_PREFIX).length===moves.size;
}

export function shikiVisitedLocations(s:GameState,actor:string):string[] {
  const attempt=String(nativeRoundAttempt(s)),round=s.round.roundNumber,out=new Set<string>();
  for(const e of s.abilityRuntime?.events??[])if(e.type==='shiki_location_visit'&&e.playerId===actor&&e.roundNumber===round&&e.details?.attempt===attempt){
    if(e.details.fromLocationId)out.add(e.details.fromLocationId);
    if(e.details.locationId)out.add(e.details.locationId);
  }
  return [...out];
}

export const SHIKI_DIVISION='shiki.flash-sheath.division';
export const SHIKI_WATER='shiki.flash-step.water';
export function shikiPrintedPower(print:unknown):string {
  if(typeof print==='number'&&Number.isFinite(print))return String(print);
  if(typeof print==='string'&&print.length)return print;
  if(print&&typeof print==='object'&&!Array.isArray(print)){
    const row=print as Record<string,unknown>;
    // An authored formula description is not the face's printed symbol. A
    // literal multi-value printed rank may be retained, never evaluated here.
    const label=row.printedExpression;
    return typeof label==='string'&&/^[0-9]+(?:\/[0-9]+)+$/.test(label)?label:'X';
  }
  return '无威力';
}
export function shikiGuessKey(definition:ExecutableCardDefinition):string {
  return encodeURIComponent(JSON.stringify([definition.name,shikiPrintedPower(definition.cardFace.basePower)]));
}
/** Catalogue contains public printed definitions only; no opponent inventory, deck
 * position, battle value, or actual top card is part of this option construction. */
export function shikiGuessOptions(s:GameState):{id:string;label:string}[] {
  const options=new Map<string,string>();
  for(const card of Object.values(s.abilityRuntime?.pack.cards??{})){
    const def=card as ExecutableCardDefinition,key=shikiGuessKey(def);
    options.set(key,def.name+' · '+shikiPrintedPower(def.cardFace.basePower));
  }
  return [...options].sort((a,b)=>a[0].localeCompare(b[0])).map(([id,label])=>({id,label}));
}
export function shikiDivisionProof(actor:string,source:string,round:number,attempt:number,target:string,field:string,top:string,definitionId:string,guess:string,shown:string,resultId:string):string{
  return 'shiki-division-proof:'+JSON.stringify([actor,source,round,attempt,target,field,top,definitionId,guess,shown,resultId]);
}

export function validShikiDivisionDefeat(s:GameState,fact:{round:number;controllerId:string;sourceCardId:string;sourceDefinitionId:string;abilityId:string;battlefieldId:string;targetPlayerIds:string[]}):boolean {
  if(fact.abilityId!==SHIKI_DIVISION||fact.sourceDefinitionId!==SHIKI_FLASH_STOCK[0]||fact.targetPlayerIds.length!==1||fact.targetPlayerIds[0]===fact.controllerId)return false;
  const r=s.abilityRuntime,source=s.cards.find(c=>c.instanceId===fact.sourceCardId);
  if(!r||!isShikiStock(s,source,fact.controllerId)||!r.pack.cards[fact.sourceDefinitionId]?.abilities.some(a=>a.id===SHIKI_DIVISION&&isShikiAbility(a,fact.sourceDefinitionId)))return false;
  return r.events.some((e,i)=>{
    if(e.type!=='shiki_division_committed'||e.playerId!==fact.controllerId||e.sourceCardId!==fact.sourceCardId||e.abilityId!==fact.abilityId||e.roundNumber!==fact.round||
      e.battlefieldId!==fact.battlefieldId||e.details?.targetId!==fact.targetPlayerIds[0]||!e.resultId||!e.cardInstanceId)return false;
    const defId=e.details?.definitionId,guess=e.details?.guess,shown=e.details?.shown,def=defId?r.pack.cards[defId] as ExecutableCardDefinition|undefined:undefined;
    if(!defId||!def||!guess||!shown||guess!==shown||shown!==shikiGuessKey(def)||!s.cards.some(c=>c.instanceId===e.cardInstanceId))return false;
    const attempt=nativeRoundAttempt(s,fact.round,i),damage=r.events[i-1];
    return e.details?.attempt===String(attempt)&&damage?.type==='shiki_damage_received'&&damage.delta===1&&damage.resultId===e.resultId&&damage.playerId===fact.controllerId&&
      damage.sourceCardId===fact.sourceCardId&&damage.abilityId===fact.abilityId&&doHasProcessedEvent(r.processedEvents,shikiDivisionProof(fact.controllerId,fact.sourceCardId,fact.round,attempt,fact.targetPlayerIds[0]!,fact.battlefieldId,e.cardInstanceId,defId,guess,shown,e.resultId));
  });
}

export const SHIKI_ASC_STOCK='shiki.kagetsu.stock';
export const SHIKI_DRAW='shiki.kagetsu.draw-play';
export const SHIKI_DRAW_FINISH='shiki_draw_play_finish';
export function historicalShikiAscension(s:GameState,actor:string,sourceId:string):boolean {
  const r=s.abilityRuntime,c=s.cards.find(c=>c.instanceId===sourceId);
  if(!r||!c||c.definitionId!==SHIKI_ASCENSION||c.instanceId!=='master-ascension:'+actor+':'+SHIKI_ASCENSION||c.ownerPlayerId!==actor||!c.generatedBy)return false;
  const provider=s.cards.find(p=>p.instanceId===c.generatedBy&&p.ownerPlayerId===actor),rows=r.events.filter(e=>e.type==='card_created'&&e.cardInstanceId===sourceId);
  return !!provider&&rows.length===1&&rows[0]?.playerId===actor&&rows[0].sourceCardId===provider.instanceId&&rows[0].toZone==='skill'&&rows[0].movedCount===1&&
    !!r.pack.cards[provider.definitionId]?.abilities.some(a=>a.id===rows[0]?.abilityId&&isAcceptedMasterAscensionUnlockAbility(a));
}
export function liveShikiAscension(s:GameState,actor:string,sourceId:string):boolean {
  const c=s.cards.find(c=>c.instanceId===sourceId);return !!c&&historicalShikiAscension(s,actor,sourceId)&&!s.abilityRuntime?.preventEffects&&
    c.controllerPlayerId===actor&&c.zone==='skill'&&s.players.some(p=>p.id===actor&&p.masterCardId===SHIKI_MASTER&&p.status==='active')&&isActiveAbilitySource(s,c.instanceId,{allowPlayableSkillZonePassive:true});
}
const DRAW_START='shiki_draw_started',DRAW_DONE='shiki_draw_finished',DRAW_PREFIX='shiki-draw-proof:';
export function shikiDrawMarker(e:SafeEvent):string {
  return DRAW_PREFIX+JSON.stringify([e.type,e.playerId,e.sourceCardId,e.abilityId,e.triggerEventId,e.roundNumber,e.details?.attempt,e.details?.targets,e.details?.field,e.details?.baseId,e.details?.definitionId,e.details?.outcome]);
}
export function shikiDrawStart(s:GameState,ctx:EffectContext,round=s.round.roundNumber):SafeEvent|undefined {
  const r=s.abilityRuntime,e=ctx.event;
  if(!r||ctx.abilityId!==SHIKI_DRAW||ctx.eventSource||!e||e.type!=='controller_combat_action_window'||!/^phase-[1-9][0-9]*$/.test(e.id)||!doHasProcessedEvent(r.processedEvents,e.id)||
     !historicalShikiAscension(s,ctx.controllerId,ctx.sourceCardId))return;
  const rows=r.events.filter(row=>row.type===DRAW_START&&row.playerId===ctx.controllerId&&row.sourceCardId===ctx.sourceCardId&&row.triggerEventId===e.id&&row.roundNumber===round);
  const start=rows[0];if(rows.length!==1||!start||start.abilityId!==SHIKI_DRAW||start.visibility!==ctx.controllerId||start.details?.attempt!==String(nativeRoundAttempt(s,round,r.events.indexOf(start)))||!doHasProcessedEvent(r.processedEvents,shikiDrawMarker(start)))return;
  return start;
}
function shikiDrawDone(s:GameState,start:SafeEvent):SafeEvent[]{return (s.abilityRuntime?.events??[]).filter(e=>e.type===DRAW_DONE&&e.playerId===start.playerId&&e.sourceCardId===start.sourceCardId&&e.triggerEventId===start.triggerEventId);}
export function validShikiDrawParent(s:GameState,ctx:EffectContext,suffix:RuleNode[],round:number,historical=false,phaseAtUse?:string):boolean {
  const start=shikiDrawStart(s,ctx,round);
  return !!start&&suffix.length===1&&suffix[0]?.type===SHIKI_DRAW_FINISH&&Object.keys(suffix[0]).length===1&&!ctx.branchTrace&&!ctx.eventSource&&!Object.keys(ctx.variables).length&&
    (!ctx.bindings||!Object.keys(ctx.bindings).length)&&!Object.keys(ctx.selections).length&&
    (historical?phaseAtUse==='battle':s.round.activePhase==='battle'&&start.details?.attempt===String(nativeRoundAttempt(s))&&!shikiDrawDone(s,start).length);
}
/** The first base draw, not a bonus card or arbitrary current hand inventory. */
export function shikiActualBaseDraw(s:GameState,start:SafeEvent):SafeEvent|undefined {
  const r=s.abilityRuntime!;const rows=r.events.slice(r.events.indexOf(start)+1),visual:SafeEvent[]=[],chain:SafeEvent[]=[];
  for(const e of rows){
    if((e.type===DRAW_START||e.type===DRAW_DONE)&&e.playerId===start.playerId&&e.sourceCardId===start.sourceCardId)break;
    if(e.playerId!==start.playerId||e.sourceCardId!==start.sourceCardId||e.abilityId!==SHIKI_DRAW||e.visibility!==start.playerId||!e.cardInstanceId)continue;
    if(e.type==='visual_deck_draw_committed')visual.push(e);if(e.type===DRAW_BONUS_FACT)chain.push(e);
  }
  if(!chain.length)return visual.length===1?visual[0]:undefined;
  const base=chain.filter(e=>e.details?.kind==='base'&&e.details.baseRequested==='1'&&e.roundNumber===start.roundNumber);
  if(base.length!==1||chain.some(e=>e.triggerEventId!==base[0]!.triggerEventId)||visual.length!==chain.length||!chain.every((e,i)=>e.cardInstanceId===visual[i]?.cardInstanceId))return;
  return visual.find(e=>e.cardInstanceId===base[0]!.cardInstanceId);
}

/** All role damage is counted from one accepted capture, division attempt, or
 * actual non-basic base draw. No standalone signed counter is an authority. */
export function validShikiAdditionalHistory(s:GameState):boolean {
  const r=s.abilityRuntime;if(!r)return true;
  if(!validShikiMovementHistory(s))return false;
  const divisionProofs=new Set<string>(),drawProofs=new Set<string>(),damageKeys=new Set<string>();
  const divisionIds=new Set<string>();
  for(const [i,e] of r.events.entries()){
    if(e.type!=='shiki_division_committed')continue;
    const actor=e.playerId,source=e.sourceCardId,round=e.roundNumber,target=e.details?.targetId,defId=e.details?.definitionId,guess=e.details?.guess,shown=e.details?.shown,top=e.cardInstanceId,field=e.battlefieldId,id=e.resultId;
    const physical=s.cards.find(c=>c.instanceId===source),def=defId?r.pack.cards[defId] as ExecutableCardDefinition|undefined:undefined;
    if(!actor||!source||!round||round<1||round>s.round.roundNumber||!target||target===actor||!s.players.some(p=>p.id===target)||!field||!s.map.locations.some(l=>l.id===field)||
       !id||divisionIds.has(id)||!defId||!def||!guess||!shown||shown!==shikiGuessKey(def)||!shikiGuessOptions(s).some(o=>o.id===guess)||!top||!s.cards.some(c=>c.instanceId===top)||
       e.abilityId!==SHIKI_DIVISION||!isShikiStock(s,physical,actor)||physical?.definitionId!==SHIKI_FLASH_STOCK[0])return false;
    const attempt=nativeRoundAttempt(s,round,i),damage=r.events[i-1],proof=shikiDivisionProof(actor,source,round,attempt,target,field,top,defId,guess,shown,id);
    if(e.details?.attempt!==String(attempt)||!damage||damage.type!=='shiki_damage_received'||damage.abilityId!==SHIKI_DIVISION||damage.playerId!==actor||damage.sourceCardId!==source||damage.resultId!==id||damage.roundNumber!==round||damage.delta!==1||damage.details?.attempt!==String(attempt)||!doHasProcessedEvent(r.processedEvents,proof))return false;
    divisionIds.add(id);divisionProofs.add(proof);damageKeys.add(JSON.stringify([actor,source,SHIKI_DIVISION,id]));
  }
  if(processedKeysWithPrefix(r.processedEvents,'shiki-division-proof:').some(k=>!divisionProofs.has(k)))return false;
  const starts=r.events.filter(e=>e.type===DRAW_START),doneRows=r.events.filter(e=>e.type===DRAW_DONE),drawIds=new Set<string>();
  for(const start of starts){
    const actor=start.playerId,source=start.sourceCardId,eventId=start.triggerEventId,round=start.roundNumber,field=start.details?.field,targets=exactStringList(start.details?.targets);
    if(!actor||!source||!eventId||!round||round<1||round>s.round.roundNumber||!field||!s.map.locations.some(l=>l.id===field)||!targets?.length||targets.some(id=>id===actor||!s.players.some(p=>p.id===id))||drawIds.has(JSON.stringify([actor,source,eventId])))return false;
    const ctx:EffectContext={sourceCardId:source,controllerId:actor,abilityId:SHIKI_DRAW,event:{id:eventId,type:'controller_combat_action_window'},selections:{},variables:{}};
    if(shikiDrawStart(s,ctx,round)!==start||!targets.every(id=>r.events.slice(0,r.events.indexOf(start)).some(e=>e.type==='shiki_capture_committed'&&e.playerId===actor&&e.details?.targetPlayerId===id)))return false;
    drawIds.add(JSON.stringify([actor,source,eventId]));drawProofs.add(shikiDrawMarker(start));
    const done=shikiDrawDone(s,start),draw=shikiActualBaseDraw(s,start);
    if(done.length>1)return false;
    if(!done.length){if(round!==s.round.roundNumber||r.pendingDecision?.context.abilityId!==SHIKI_DRAW||r.pendingDecision.context.sourceCardId!==source)return false;continue;}
    const end=done[0]!,id=end.details?.baseId,defId=end.details?.definitionId,outcome=end.details?.outcome;
    if(end.abilityId!==SHIKI_DRAW||end.roundNumber!==round||end.visibility!==actor||end.details?.attempt!==start.details?.attempt||end.details?.targets!==start.details?.targets||end.details?.field!==field||!doHasProcessedEvent(r.processedEvents,shikiDrawMarker(end))||
      r.events.indexOf(end)<=r.events.indexOf(start)||!['played','blocked','none'].includes(outcome??'')||id!==(draw?.cardInstanceId??''))return false;
    if(draw){
      if(!id||!defId||!s.cards.some(c=>c.instanceId===id)||!r.pack.cards[defId]||outcome==='none')return false;
      const needsDamage=r.pack.cards[defId]?.cardType!=='basic_attack',damage=r.events.filter(e=>e.type==='shiki_damage_received'&&e.abilityId===SHIKI_DRAW&&e.playerId===actor&&e.sourceCardId===source&&e.resultId===eventId);
      if(damage.length!==Number(needsDamage)||damage.some(e=>e.delta!==1||e.roundNumber!==round||e.details?.attempt!==start.details?.attempt||r.events.indexOf(e)<=r.events.indexOf(draw)||r.events.indexOf(e)>=r.events.indexOf(end)))return false;
      if(needsDamage)damageKeys.add(JSON.stringify([actor,source,SHIKI_DRAW,eventId]));
      if(outcome==='played'&&!r.events.slice(r.events.indexOf(draw)+1,r.events.indexOf(end)).some(e=>e.type==='visual_card_transition_committed'&&e.cardInstanceId===id&&e.playerId===actor&&e.fromZone==='hand'&&['attack_area','field'].includes(e.toZone??'')))return false;
    }else if(id!==''||defId!==''||outcome!=='none')return false;
    drawProofs.add(shikiDrawMarker(end));
  }
  if(doneRows.some(e=>!drawProofs.has(shikiDrawMarker(e)))||processedKeysWithPrefix(r.processedEvents,DRAW_PREFIX).some(k=>!drawProofs.has(k)))return false;
  const seenDamage=new Set<string>();
  for(const e of r.events.filter(e=>e.type==='shiki_damage_received'&&e.abilityId!==SHIKI_CAPTURE)){
    const key=JSON.stringify([e.playerId,e.sourceCardId,e.abilityId,e.resultId]);if(seenDamage.has(key)||!damageKeys.has(key))return false;seenDamage.add(key);
  }
  if(seenDamage.size!==damageKeys.size)return false;
  const stockActors=new Set<string>(),matchedStockMoves=new Set<SafeEvent>();
  const stockMoves=r.events.filter(e=>e.type==='visual_card_transition_committed'&&e.abilityId===SHIKI_ASC_STOCK&&e.fromZone==='outside_game'&&e.toZone==='deck');
  for(const e of r.events.filter(e=>e.type==='shiki_stock_committed')){
    const actor=e.playerId,source=e.sourceCardId,stock=exactStringList(e.details?.stock),open=r.events.find(row=>row.type==='shiki_opening_committed'&&row.playerId===actor),selected=exactStringList(open?.details?.selected);
    if(!actor||!source||stockActors.has(actor)||!stock||!selected||e.abilityId!==SHIKI_ASC_STOCK||e.visibility!==actor||!e.triggerEventId||!doHasProcessedEvent(r.processedEvents,e.triggerEventId)||!historicalShikiAscension(s,actor,source))return false;
    const remaining=SHIKI_FLASH_STOCK.flatMap(def=>[1,2,3].map(n=>shikiStockInstanceId(actor,def,n))).filter(id=>!selected.includes(id)).sort();
    const grant=r.events.find(row=>row.type==='card_created'&&row.cardInstanceId===source&&row.playerId===actor);
    const members=stockMoves.filter(row=>row.playerId===actor&&row.sourceCardId===source);
    if(JSON.stringify(stock)!==JSON.stringify(remaining)||stock.some(id=>s.cards.find(c=>c.instanceId===id)?.zone==='outside_game')||
      !grant||members.length!==stock.length||members.some(row=>!row.cardInstanceId||matchedStockMoves.has(row)||r.events.indexOf(row)<=r.events.indexOf(grant)||r.events.indexOf(row)>=r.events.indexOf(e))||
      JSON.stringify(members.map(row=>row.cardInstanceId).sort())!==JSON.stringify(stock))return false;
    members.forEach(row=>matchedStockMoves.add(row));stockActors.add(actor);
  }
  // Unused opening stock physically leaves reserve only through this grant.
  // A legitimate unavailable/unresolved stock is still in outside_game.
  if(matchedStockMoves.size!==stockMoves.length)return false;
  for(const open of r.events.filter(e=>e.type==='shiki_opening_committed')){
    const actor=open.playerId,selected=exactStringList(open.details?.selected);
    if(!actor||!selected)return false;
    const remaining=SHIKI_FLASH_STOCK.flatMap(def=>[1,2,3].map(n=>shikiStockInstanceId(actor,def,n))).filter(id=>!selected.includes(id));
    if(!stockActors.has(actor)&&remaining.some(id=>s.cards.find(c=>c.instanceId===id)?.zone!=='outside_game'))return false;
  }
  return true;
}
