import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { EffectContext, ExecutableCardDefinition } from './types';
import { isActiveAbilitySource } from '../core/card-source-state';
import { doHasProcessedEvent,processedKeysWithPrefix } from '../do-incremental-capture';
import { nativeRoundAttempt } from './round-attempt-event';
import { hasHistoricalSakuraOwnershipTransfer } from './sakura-master';
import {isShikiAbility} from './shiki-nanaya-contract';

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
  return true;
}

export function shikiAnemiaSource(s:GameState,actor:string):CardInstance|undefined {
  const r=s.abilityRuntime;if(!r||r.preventEffects||!s.players.some(p=>p.id===actor&&p.masterCardId===SHIKI_MASTER&&p.status==='active')||!shikiFoughtPreviousRound(s,actor))return;
  const sourceId=SHIKI_MASTER+'.skill.s1a',c=s.cards.find(c=>c.instanceId===actor+'-'+sourceId&&c.definitionId===sourceId&&c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&c.zone==='skill'&&c.generatedBy===undefined);
  return c&&isActiveAbilitySource(s,c.instanceId)&&r.pack.cards[sourceId]?.abilities.some(a=>a.id==='shiki.anemia.previous-battle'&&isShikiAbility(a,sourceId))?c:undefined;
}
