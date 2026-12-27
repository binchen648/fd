import { groupedAt } from './moon-merge';
import type { LocationId } from '../schema/location';
import { isPresenceConcealmentDeclaration } from './presence-concealment-declaration';
import { doHasProcessedEvent, appendProcessedKey } from '../do-incremental-capture';
import type { GameState } from '../schema/game';
import type { AuthoringAbility, EffectContext, PendingPresenceConcealmentDefeat, ResponseWindow, SafeEvent } from './types';
import { hasEffectDefeat, immuneToEffectDefeat } from './effect-defeat';
import { isActiveCardSource } from '../core/card-source-state';
import { hostOperations } from './types';

export const CARMILLA_BLOODBATH = 'servant.carmilla.skill.sc-carmilla-1.bloodbath-rebirth';
export const CARMILLA_BLOODBATH_WINDOW = 'native_carmilla_bloodbath';
export const CARMILLA_BLOODBATH_PRINT = '浴血重生-被动：当你【败北】时，你可以花费3点战果并将此牌移除游戏，若如此做，你无视【败北】至回合结束。';
export const CARMILLA_BLOODBATH_COST = 3;
const CARMILLA = 'servant.carmilla';
const BLOODSUCK = 'servant.carmilla.skill.sc-carmilla-1';

function exactMarker(a: AuthoringAbility): boolean {
  return a.id === CARMILLA_BLOODBATH && a.kind === 'passive' && a.execution.mode === 'automatic' &&
    a.printedClause === CARMILLA_BLOODBATH_PRINT &&
    Object.keys(a.execution).length === 2 &&
    (a.execution.allowedOperations.length === 0 || (a.execution.allowedOperations.length === hostOperations.length &&
      hostOperations.every((op,i)=>a.execution.allowedOperations[i] === op))) &&
    Object.keys(a.activation).length === 0 && a.effects.length === 0 && a.conditions.length === 0 &&
    a.targets.length === 0 && a.creates.length === 0 && a.ruleModifiers.length === 0 && a.cost.length === 0 &&
    !a.bindings?.length && Object.keys(a.lifecycle).length === 0 && Object.keys(a.limit).length === 0 &&
    Object.keys(a.visibility).length === 0 && Object.keys(a.responseWindow).length === 2 &&
    a.responseWindow.order === 'turn_order' && a.responseWindow.passBehavior === 'decline_this_window';
}

function isNativeBloodbath(s: GameState, actor: string, sourceId: string): boolean {
  const runtime=s.abilityRuntime;
  const source=s.cards.find(card=>card.instanceId===sourceId);
  const d=runtime?.pack.cards[BLOODSUCK];
  return s.players.some(player=>player.id===actor && player.servantCardId===CARMILLA) &&
    source?.definitionId===BLOODSUCK && source.ownerPlayerId===actor && source.controllerPlayerId===actor &&
    source.generatedBy===undefined && runtime?.cardState[sourceId]?.temporaryAttack===undefined &&
    d?.cardType==='servant_skill' && d.cardFace.cost===0 && d.cardFace.basePower===1 &&
    Array.isArray(d.cardFace.attributes) && d.cardFace.attributes.length===1 && d.cardFace.attributes[0]==='力量' &&
    d.abilities.filter(a=>a.id===CARMILLA_BLOODBATH).length===1 && d.abilities.some(exactMarker);
}

function sourceFor(s:GameState, actor:string) {
  const cards = s.cards.filter(c=>c.definitionId===BLOODSUCK && isNativeBloodbath(s,actor,c.instanceId) &&
    (c.zone==='skill' || c.zone==='hand' ||
      (c.zone==='attack_area' && isActiveCardSource(s,c.instanceId) && !s.abilityRuntime?.cardState[c.instanceId]?.faceDown)));
  return cards.length===1 ? cards[0] : undefined;
}

function factFor(s:GameState, actor:string, ordinal:number) {
  if (!Number.isSafeInteger(ordinal) || ordinal<1) return;
  const fact=s.abilityRuntime?.effectDefeats?.[ordinal-1];
  if (!fact || fact.round!==s.round.roundNumber || !fact.targetPlayerIds.includes(actor)) return;
  return fact;
}

const CORDAY_NATIVE_SOURCE = 'servant.corday.skill.sc-corday-1';
const PRESENCE_PRODUCERS = new Map([
  [CORDAY_NATIVE_SOURCE,'sc-corday-1.presence-concealment'],
  ['servant.hassan.skill.sc-hassan-1','sc-hassan-1.presence-concealment'],
  ['servant.stheno.skill.sc-stheno-1','sc-stheno-1.presence-concealment'],
]);

function nativePresenceProducer(s:GameState, producerId:string) {
  const source=s.cards.find(card=>card.instanceId===producerId);
  const r=s.abilityRuntime, formal=source && r?.pack.cards[source.definitionId]?.abilities.find(isPresenceConcealmentDeclaration);
  if (source && r && formal) {
    if (source.ownerPlayerId!==source.controllerPlayerId || r.cardState[producerId]?.temporaryAttack) return;
    const owner=source.ownerPlayerId;
    if (source.definitionId==='master.sion.skill.new-chaldea.concealment') {
      const parent=s.cards.find(c=>c.instanceId===source.generatedBy);
      if (formal.id!=='sion.new-chaldea.concealment.1' || parent?.definitionId!=='master.sion.skill.ascension' ||
          parent.ownerPlayerId!==owner || r.abilityUsage['display-provision:'+parent.instanceId]!==1 ||
          !r.events.some(e=>e.type==='card_created' && e.sourceCardId===parent.instanceId && e.playerId===owner &&
            e.abilityId==='sion.ascension.provision' && e.cardInstanceId===producerId && e.toZone==='skill')) return;
    } else {
      const suffix=formal.id.split('.')[0];
      if (source.generatedBy!==undefined || producerId!==owner+'-'+source.definitionId ||
          !source.definitionId.endsWith('.skill.'+suffix) || !source.definitionId.startsWith('servant.')) return;
    }
    return {abilityId:formal.id,source};
  }

  const abilityId=source && PRESENCE_PRODUCERS.get(source.definitionId);
  if (!source || !abilityId || source.generatedBy!==undefined || s.abilityRuntime?.cardState[producerId]?.temporaryAttack) return;
  // The new producer qualifies only as the controlled, originally dealt physical skill.
  if (source.definitionId===CORDAY_NATIVE_SOURCE && (source.controllerPlayerId!==source.ownerPlayerId ||
      source.instanceId!==source.ownerPlayerId+'-'+CORDAY_NATIVE_SOURCE)) return;
  return s.abilityRuntime?.pack.cards[source.definitionId]?.abilities.some(a=>a.id===abilityId &&
    (a.kind==='optional_trigger' && a.activation.trigger==='after_battle_power_calculated') &&
    a.effects.length===1 && a.effects[0]?.type==='defeat_highest_power_opponents') ? {abilityId,source} : undefined;
}

function presenceFactFor(s:GameState, actor:string, ordinal:number, resultId:string) {
  if (!Number.isSafeInteger(ordinal) || ordinal<1) return;
  const r=s.abilityRuntime, pending=r?.pendingPresenceConcealmentDefeats?.[ordinal-1];
  if (!pending || pending.resultId!==resultId || pending.resultId!=='battle-result:'+s.round.roundNumber+':'+pending.battlefieldId ||
      pending.triggerEventId!=='battle-power:'+s.round.roundNumber+':'+pending.battlefieldId ||
      !doHasProcessedEvent(r?.processedEvents, pending.triggerEventId) || !pending.participantIds.includes(actor) || !pending.targetPlayerIds.includes(actor)) return;
  const producer=nativePresenceProducer(s,pending.sourceCardId);
  return producer?.abilityId===pending.abilityId && producer.source.controllerPlayerId===pending.controllerId ? pending : undefined;
}

function responseId(round:number, ordinal:number, sourceId:string, presence=false) {
  return CARMILLA_BLOODBATH_WINDOW+(presence?':presence':'')+':'+round+':'+ordinal+':'+sourceId;
}

export function buildCarmillaBloodbathWindow(s:GameState, actor:string, ordinal:number, resultId?:string): ResponseWindow | undefined {
  const p=s.players.find(player=>player.id===actor);
  const fact=resultId ? presenceFactFor(s,actor,ordinal,resultId) : factFor(s,actor,ordinal);
  const source=sourceFor(s,actor);
  if (!fact || !source || p?.status!=='active' || !groupedAt(s,p.locationId,fact.battlefieldId as LocationId) ||
      (!resultId && s.battleResults.some(b=>groupedAt(s,b.battlefieldId,fact.battlefieldId as LocationId))) ||
      !Number.isSafeInteger(p.vp) || p.vp<CARMILLA_BLOODBATH_COST || s.abilityRuntime?.preventEffects ||
      (resultId ? immuneToEffectDefeat(s,actor,fact.battlefieldId) : !hasEffectDefeat(s,actor))) return;
  const id=responseId(s.round.roundNumber,ordinal,source.instanceId,resultId!==undefined);
  return {id,kind:'response',opens:CARMILLA_BLOODBATH_WINDOW,controllerId:actor,order:'turn_order',passBehavior:'decline_this_window',
    choices:[{cardInstanceId:source.instanceId,abilityId:CARMILLA_BLOODBATH,controllerId:actor}],
    event:{id,type:CARMILLA_BLOODBATH_WINDOW,playerId:actor,sourceCardId:fact.sourceCardId,battlefieldId:fact.battlefieldId,lossOrdinal:ordinal,...(resultId ? {resultId} : {})}};
}

function presenceWitnessKey(round:number, field:string, result:string, ordinal:number, actor:string,
  paymentSource:string, producer:string, producerAbility:string): string {
  // Server-only processed-event ledger, not a UI event. Its namespace also follows the existing battle-power cleanup.
  return 'battle-power:'+round+':carmilla-bloodbath-witness:' +
    JSON.stringify([field,result,ordinal,actor,paymentSource,producer,producerAbility]);
}

export function rememberCarmillaPresenceWitness(s:GameState,w:ResponseWindow): void {
  const resultId=w.event.resultId, sourceId=w.choices[0]?.cardInstanceId, ordinal=w.event.lossOrdinal;
  const fact=resultId && ordinal ? presenceFactFor(s,w.controllerId,ordinal,resultId) : undefined;
  const ledger=s.abilityRuntime?.processedEvents;
  if (!fact || !resultId || !ordinal || !sourceId || !ledger) return;
  const key=presenceWitnessKey(s.round.roundNumber,fact.battlefieldId,resultId,ordinal,w.controllerId,sourceId,fact.sourceCardId,fact.abilityId);
  if (!doHasProcessedEvent(ledger, key)) appendProcessedKey(ledger, key);
}

function hasPresenceWitness(s:GameState, field:string, result:string, ordinal:number, actor:string, sourceId:string, producerId:string): boolean {
  const producer=nativePresenceProducer(s,producerId);
  return !!producer && doHasProcessedEvent(s.abilityRuntime?.processedEvents,
    presenceWitnessKey(s.round.roundNumber,field,result,ordinal,actor,sourceId,producerId,producer.abilityId))===true;
}

export function isCarmillaBloodbathWindow(w:ResponseWindow): boolean {
  return w.opens===CARMILLA_BLOODBATH_WINDOW || w.event.type===CARMILLA_BLOODBATH_WINDOW ||
    w.choices.some(choice=>choice.abilityId===CARMILLA_BLOODBATH);
}

export function validCarmillaBloodbathWindow(s:GameState,w:ResponseWindow): boolean {
  const e=w.event, a=w.choices[0];
  const expected=buildCarmillaBloodbathWindow(s,w.controllerId,e.lossOrdinal??0,e.resultId);
  const x=expected?.event;
  return !!expected && !!x && w.id===expected.id && w.opens===expected.opens && w.kind==='response' && w.group===undefined &&
    w.order===expected.order && w.passBehavior===expected.passBehavior && w.choices.length===1 &&
    !!a && Object.keys(a).length===3 && a.abilityId===CARMILLA_BLOODBATH && a.controllerId===w.controllerId &&
    a.cardInstanceId===expected.choices[0]!.cardInstanceId && Object.keys(e).length===Object.keys(x).length &&
    e.id===x.id && e.type===x.type && e.playerId===x.playerId && e.sourceCardId===x.sourceCardId &&
    e.battlefieldId===x.battlefieldId && e.lossOrdinal===x.lossOrdinal && e.resultId===x.resultId &&
    (e.resultId===undefined || (!!e.battlefieldId && !!e.lossOrdinal && !!e.sourceCardId &&
      hasPresenceWitness(s,e.battlefieldId,e.resultId,e.lossOrdinal,w.controllerId,a.cardInstanceId,e.sourceCardId)));
}

function canonicalBloodbathPayment(s:GameState,event:SafeEvent,actor:string,round:number) {
  const details=event.details;
  if (round!==s.round.roundNumber || event.type!=='carmilla_bloodbath_paid' ||
      event.playerId!==actor || event.abilityId!==CARMILLA_BLOODBATH || !event.sourceCardId ||
      event.resource!=='victory_points' || event.delta!==-CARMILLA_BLOODBATH_COST || !Number.isSafeInteger(event.before) ||
      (event.before??-1)<CARMILLA_BLOODBATH_COST || event.after!==event.before!-CARMILLA_BLOODBATH_COST ||
      details?.round!==String(round) || !details.ordinal ||
      !isNativeBloodbath(s,actor,event.sourceCardId)) return;
  const ordinal=Number(details.ordinal);
  const source=s.cards.find(c=>c.instanceId===event.sourceCardId);
  if (!Number.isSafeInteger(ordinal) || ordinal<1 || details.ordinal!==String(ordinal) || source?.zone!=='removed_from_game' ||
      source.visibility.scope!=='public' || event.triggerEventId!==responseId(round,ordinal,source.instanceId,event.resultId!==undefined)) return;
  return {details,ordinal,source};
}

type PowerRows = ReadonlyArray<readonly [string,number]>;

export function matchesFrozenPresencePower(fact: PendingPresenceConcealmentDefeat, rows: PowerRows): boolean {
  return fact.participantIds.length === rows.length &&
    rows.every(([id,power],i)=>fact.participantIds[i]===id && fact.participantPowers[id]===power);
}

/** Capture the authorized source before removal, not a reconstructed public payment log. */
export function beginCarmillaPresenceAttackPayment(s:GameState,w:ResponseWindow) {
  const {resultId,lossOrdinal,battlefieldId}=w.event;
  const source=s.cards.find(c=>c.instanceId===w.choices[0]?.cardInstanceId);
  if (!resultId || !lossOrdinal || !battlefieldId || !source || source.zone!=='attack_area' ||
      source.instanceId!==w.controllerId+'-'+BLOODSUCK || source.visibility.scope!=='public' ||
      s.abilityRuntime?.cardState[source.instanceId]?.faceDown!==false ||
      !isActiveCardSource(s,source.instanceId)) return;
  const fact=presenceFactFor(s,w.controllerId,lossOrdinal,resultId);
  return fact?.battlefieldId===battlefieldId && !fact.bloodbathPowerChange ? fact : undefined;
}

function samePresenceMembers(fact:PendingPresenceConcealmentDefeat, rows:PowerRows): boolean {
  return rows.length===fact.participantIds.length &&
    new Set(rows.map(([id])=>id)).size===rows.length &&
    rows.every(([id,power])=>fact.participantIds.includes(id) && Number.isFinite(power));
}

export function rememberCarmillaPresenceAttackPayment(s:GameState,fact:PendingPresenceConcealmentDefeat,
  before:PowerRows,after:PowerRows,payment:SafeEvent): void {
  const payer=payment.playerId, sourceId=payment.sourceCardId, windowId=payment.triggerEventId;
  if (!payer || sourceId!==payer+'-'+BLOODSUCK || !windowId || fact.bloodbathPowerChange ||
      !matchesFrozenPresencePower(fact,before) || matchesFrozenPresencePower(fact,after) || !samePresenceMembers(fact,after) ||
      presenceFactFor(s,payer,Number(payment.details?.ordinal),fact.resultId)!==fact ||
      !validCarmillaBloodbathReceipt(s,payment,payer,s.round.roundNumber)) return;
  fact.bloodbathPowerChange={windowId,playerId:payer,cardInstanceId:sourceId,powers:after.map(([id,power])=>[id,power])};
}

/**
 * A payment can change settlement power, never the frozen eligibility or
 * targets. The pending fact is covered by the session/checkpoint signature.
 */
export function matchesCarmillaPresenceAttackPayment(s:GameState,facts:PendingPresenceConcealmentDefeat[],rows:PowerRows): boolean {
  const adjusted=facts.filter(f=>f.bloodbathPowerChange!==undefined);
  if (adjusted.length!==1) return false;
  const fact=adjusted[0]!, proof=fact.bloodbathPowerChange;
  if (!proof || Object.keys(proof).length!==4 || typeof proof.playerId!=='string' ||
      proof.cardInstanceId!==proof.playerId+'-'+BLOODSUCK || typeof proof.windowId!=='string' ||
      !Array.isArray(proof.powers) || !proof.powers.every(row=>Array.isArray(row)&&row.length===2) ||
      !samePresenceMembers(fact,proof.powers) || matchesFrozenPresencePower(fact,proof.powers) ||
      proof.powers.length!==rows.length || !proof.powers.every(([id,power],i)=>rows[i]?.[0]===id&&rows[i]?.[1]===power) ||
      !facts.every(base=>matchesFrozenPresencePower(base,fact.participantIds.map(id=>[id,fact.participantPowers[id]!])))) return false;
  const round=s.round.roundNumber;
  const record=s.abilityRuntime?.events.filter(e=>e.type==='carmilla_bloodbath_paid'&&e.triggerEventId===proof.windowId) ?? [];
  return record.length===1 && record[0]!.sourceCardId===proof.cardInstanceId &&
    presenceFactFor(s,proof.playerId,Number(record[0]!.details?.ordinal),fact.resultId)===fact &&
    s.abilityRuntime?.effectDefeatImmunityRoundByPlayer?.[proof.playerId]===round &&
    validCarmillaBloodbathReceipt(s,record[0]!,proof.playerId,round);
}

export function validCarmillaBloodbathReceipt(s:GameState,event:SafeEvent,actor:string,round:number): boolean {
  const payment=canonicalBloodbathPayment(s,event,actor,round);
  if (!payment) return false;
  const {details,ordinal,source}=payment;
  if (event.resultId===undefined) {
    const fact=factFor(s,actor,ordinal);
    return !!fact && Object.keys(details).length===2 && event.battlefieldId===fact.battlefieldId;
  }
  const producerId=details.producerId, battlefieldId=event.battlefieldId;
  if (!producerId || !battlefieldId || Object.keys(details).length!==3 ||
      event.resultId!=='battle-result:'+round+':'+battlefieldId ||
      !hasPresenceWitness(s,battlefieldId,event.resultId,ordinal,actor,source.instanceId,producerId)) return false;
  const pending=presenceFactFor(s,actor,ordinal,event.resultId);
  if (pending) return pending.sourceCardId===producerId && pending.battlefieldId===battlefieldId;
  // Scoring clears battleResults. Pair the stable sealed source witness with the resolver's chronological durable log.
  const runtime=s.abilityRuntime;
  if (!runtime || !doHasProcessedEvent(runtime.processedEvents, 'battle-power:'+round+':'+battlefieldId) ||
      !doHasProcessedEvent(runtime.processedEvents, 'battle:'+round+':'+battlefieldId)) return false;
  let foundIgnored=false;
  for (let index=s.log.length-1; index>=0; index--) {
    const log=s.log[index]!;
    if (!foundIgnored) {
      foundIgnored=log.type==='presence_concealment_defeat_ignored' && log.payload?.playerId===actor &&
        log.payload.battlefieldId===battlefieldId && log.payload.resultId===event.resultId;
      continue;
    }
    if (log.type!=='battle_resolved' || log.message!=='battlefield:'+battlefieldId) continue;
    const peers=log.payload?.participantBreakdowns, defeated=log.payload?.presenceConcealmentDefeatedPlayerIds;
    return Array.isArray(peers) && peers.some(peer=>peer && typeof peer==='object' && peer.playerId===actor) &&
      (defeated===undefined || (Array.isArray(defeated) && !defeated.includes(actor)));
  }
  return false;
}

const NURSERY_S1='servant.nursery.skill.sc-nursery-1';
const NURSERY_RESTART=NURSERY_S1+'.restart-round-on-defeat';

export function exactNurseryRestartSource(s:GameState, actor:string, sourceId:string) {
  const r=s.abilityRuntime, source=s.cards.find(c=>c.instanceId===sourceId);
  const d=r?.pack.cards[NURSERY_S1];
  const a=d?.abilities.find(entry=>entry.id===NURSERY_RESTART);
  return source?.definitionId===NURSERY_S1 && source.ownerPlayerId===actor && source.controllerPlayerId===actor &&
    source.generatedBy===undefined && r?.cardState[sourceId]?.temporaryAttack===undefined &&
    s.players.some(p=>p.id===actor && p.servantCardId==='servant.nursery') &&
    d?.cardType==='servant_skill' && d.cardFace.cost===8 && d.cardFace.basePower===2 &&
    a?.kind==='forced_trigger' && a.execution.mode==='automatic' && a.activation.trigger==='before_controller_loses_battle' &&
    a.activation.requiresSourceState==='active' && a.effects.length===1 && a.effects[0]?.type==='restart_round_from_preparation' &&
    a.limit.type==='per_game' && a.limit.uses===1 && a.limit.scope==='this_card';
}

function nurseryHistoryKey(round:number, nurseryActor:string, nurserySource:string, battlefield:string, restartIndex:number,
  payment:SafeEvent, paidIndex:number): string {
  // Server-only fact. Its independent namespace survives the native same-numbered Preparation reset.
  return 'carmilla-bloodbath-history:'+round+':'+JSON.stringify([nurseryActor,nurserySource,NURSERY_RESTART,battlefield,restartIndex,
    paidIndex,payment.playerId,payment.sourceCardId,payment.abilityId,payment.triggerEventId,payment.resultId,payment.battlefieldId,
    payment.resource,payment.delta,payment.before,payment.after,payment.details?.ordinal,payment.details?.producerId]);
}

export function captureCarmillaNurseryRestartHistory(s:GameState,ctx:EffectContext) {
  const r=s.abilityRuntime, e=ctx.event;
  const round=s.round.roundNumber, field=e?.battlefieldId;
  if (!r || !field || ctx.abilityId!==NURSERY_RESTART || !exactNurseryRestartSource(s,ctx.controllerId,ctx.sourceCardId) ||
      s.round.activePhase!=='battle' || !isActiveCardSource(s,ctx.sourceCardId) || e.type!=='before_controller_loses_battle' ||
      e.playerId!==ctx.controllerId || e.id!=='before-lose:'+round+':'+field+':'+ctx.controllerId ||
      !doHasProcessedEvent(r.processedEvents, e.id) || !doHasProcessedEvent(r.processedEvents, 'battle:'+round+':'+field) ||
      !s.battleResults.some(result=>result.battlefieldId===field && result.participantBreakdowns?.some(p=>p.playerId===ctx.controllerId) &&
        !(result.winnerPlayerIds??[result.winnerPlayerId]).includes(ctx.controllerId))) return;
  const receipts=r.events.flatMap((payment,paidIndex)=>payment.playerId &&
    r.effectDefeatImmunityRoundByPlayer?.[payment.playerId]===round &&
    validCarmillaBloodbathReceipt(s,payment,payment.playerId,round) ? [{payment:structuredClone(payment),paidIndex}] : []);
  return receipts.length ? { round, field, receipts } : undefined;
}

export function attachCarmillaNurseryRestartHistory(s:GameState,ctx:EffectContext,history:ReturnType<typeof captureCarmillaNurseryRestartHistory>): void {
  const r=s.abilityRuntime;
  if (!history || !r || s.round.roundNumber!==history.round || s.round.activePhase!=='preparation') return;
  const restartIndex=r.events.length-1, restart=r.events[restartIndex];
  if (restart?.type!=='round_restarted_from_preparation' || restart.playerId!==ctx.controllerId ||
      restart.abilityId!==NURSERY_RESTART || restart.sourceCardId!==ctx.sourceCardId) return;
  for (const {payment,paidIndex} of history.receipts) {
    if (paidIndex>=restartIndex || !payment.playerId || r.effectDefeatImmunityRoundByPlayer?.[payment.playerId]===history.round) continue;
    const key=nurseryHistoryKey(history.round,ctx.controllerId,ctx.sourceCardId,history.field,restartIndex,payment,paidIndex);
    if (!doHasProcessedEvent(r.processedEvents, key)) appendProcessedKey(r.processedEvents, key);
  }
}

export function isHistoricalCarmillaNurseryPayment(s:GameState,payment:SafeEvent): boolean {
  const r=s.abilityRuntime, round=s.round.roundNumber;
  if (!r || !payment.playerId || !canonicalBloodbathPayment(s,payment,payment.playerId,round)) return false;
  const paidIndex=r.events.indexOf(payment);
  if (paidIndex<0) return false;
  for (let i=paidIndex+1; i<r.events.length; i++) {
    const restart=r.events[i]!;
    if (restart.type!=='round_restarted_from_preparation' || restart.abilityId!==NURSERY_RESTART || !restart.playerId ||
        !restart.sourceCardId || !exactNurseryRestartSource(s,restart.playerId,restart.sourceCardId)) continue;
    for (const field of s.map.locations) {
      if (!field.tags.includes('battlefield')) continue;
      if (doHasProcessedEvent(r.processedEvents, nurseryHistoryKey(round,restart.playerId,restart.sourceCardId,field.id,i,payment,paidIndex))) return true;
    }
  }
  return false;
}
