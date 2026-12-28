import type { GameState } from '../schema/game';
import { doHasProcessedEvent } from '../do-incremental-capture';
import { isAcceptedLoseAllManaRoundPowerAbility } from './mana-transaction-semantics';
import { sha256Hex } from './portable-sha256';
import { committedFaceUpAttackPlayIndex } from './attack-entry-facts';

/** A signed round-local obligation, linked to a particular formal face-up play,
 * not a display/journal receipt or the continued presence of the source. */
export type ManaLossPowerObligation = {
  round: number;
  playOrdinal: number;
  playerId: string;
  sourceCardId: string;
  definitionId: string;
  abilityId: string;
  status: 'pending' | 'established';
  pendingActualLoss: number;
  triggerEventId?: string;
};

const WITNESS_PREFIX='mana-loss-power-witness:';
function marker(row:ManaLossPowerObligation):string {
  const digest=sha256Hex(JSON.stringify([row.round,row.playOrdinal,row.playerId,row.sourceCardId,row.definitionId,row.abilityId,
    row.status,row.triggerEventId??null]));
  return `${WITNESS_PREFIX}${row.status}:${row.round}:${digest}`;
}
function syncPendingMarker(state:GameState,row:ManaLossPowerObligation) {
  state.abilityRuntime!.usedAbilities[marker(row)]=row.pendingActualLoss;
}
export function clearManaLossPowerObligations(state:GameState):void {
  const r=state.abilityRuntime;
  if(!r)return;
  delete r.manaLossPowerObligations;
  for(const key of Object.keys(r.usedAbilities))if(key.startsWith(WITNESS_PREFIX))delete r.usedAbilities[key];
}

export function addManaTransactionRoundPower(state: GameState, playerId: string, amount: number) {
  const runtime = state.abilityRuntime;
  if (!runtime) return;
  if (runtime.roundTotalPowerAdjustments.round !== state.round.roundNumber) {
    runtime.roundTotalPowerAdjustments = { round: state.round.roundNumber, byPlayer: {} };
  }
  const power = runtime.roundTotalPowerAdjustments.byPlayer;
  const before = power[playerId] ?? 0, after = before + amount;
  if (!Number.isSafeInteger(after)) throw new Error('Invalid mana transaction power.');
  power[playerId] = after;
  return { before, after };
}

function sameOccurrence(row: ManaLossPowerObligation, ordinal: number, abilityId: string) {
  return row.playOrdinal === ordinal && row.abilityId === abilityId;
}

function eligiblePlay(state: GameState, ordinal: number) {
  const r=state.abilityRuntime;
  const fact=r?.attackPlayFacts?.[ordinal];
  if (!r || !fact || fact.round!==state.round.roundNumber) return;
  const definition=r.pack.cards[fact.definitionId];
  const abilities=definition?.abilities.filter(isAcceptedLoseAllManaRoundPowerAbility)??[];
  if(!abilities.length||committedFaceUpAttackPlayIndex(state,fact,fact.playerId,ordinal)!==ordinal)return;
  const source=state.cards.find(c=>c.instanceId===fact.instanceId && c.definitionId===fact.definitionId && c.ownerPlayerId===fact.playerId);
  if(!source||!state.players.some(p=>p.id===fact.playerId))return;
  return {fact,abilities};
}

function ensureRow(state:GameState, ordinal:number, abilityId:string):ManaLossPowerObligation|undefined {
  const eligible=eligiblePlay(state,ordinal);
  if(!eligible?.abilities.some(a=>a.id===abilityId)) return;
  const r=state.abilityRuntime!, round=state.round.roundNumber;
  const rows=r.manaLossPowerObligations ??= [];
  const existing=rows.find(row=>row.round===round&&sameOccurrence(row,ordinal,abilityId));
  if(existing) return existing;
  const f=eligible.fact;
  const row:ManaLossPowerObligation={round,playOrdinal:ordinal,playerId:f.playerId,sourceCardId:f.instanceId,
    definitionId:f.definitionId,abilityId,status:'pending',pendingActualLoss:0};
  rows.push(row);
  syncPendingMarker(state,row);
  return row;
}

/** Observe only committed actual debits (payment or non-payment loss). The formal play is recorded
 * before post-batch deductions (e.g. Alice's tax); defer their credit until the
 * corresponding on-play clause actually resolves. */
export function observeActualManaDecrease(state:GameState,playerId:string,lost:number):void {
  const r=state.abilityRuntime;
  if(!r || !Number.isSafeInteger(lost) || lost<=0) return;
  for(const [ordinal,fact] of (r.attackPlayFacts??[]).entries()) {
    if(fact.playerId!==playerId || fact.round!==state.round.roundNumber) continue;
    const eligible=eligiblePlay(state,ordinal);
    for(const ability of eligible?.abilities??[]) ensureRow(state,ordinal,ability.id);
  }
  for(const row of r.manaLossPowerObligations??[]) {
    if(row.round!==state.round.roundNumber || row.playerId!==playerId) continue;
    if(row.status==='pending') {
      const next=row.pendingActualLoss+lost;
      if(!Number.isSafeInteger(next)) throw new Error('Invalid deferred mana loss.');
      row.pendingActualLoss=next;
      syncPendingMarker(state,row);
    } else {
      const roundPower=addManaTransactionRoundPower(state,playerId,lost);
      r.events.push({type:'round_power_from_subsequent_mana_decrease',playerId,sourceCardId:row.sourceCardId,abilityId:row.abilityId,
        roundNumber:row.round,...(roundPower?{roundPower}:{})});
    }
  }
}

/** Same accepted batch pays before its formal play rows are recorded. Seed the
 * exact new rows with this player's actual paid share, not other payers or a
 * printed quote; no old occurrence is seeded again. */
export function seedManaLossPowerBatch(state:GameState,playerId:string,firstOrdinal:number,actualOwnPaid:number):void {
  if(!Number.isSafeInteger(actualOwnPaid)||actualOwnPaid<0) throw new Error('Invalid paid batch witness.');
  if(!actualOwnPaid)return;
  const facts=state.abilityRuntime?.attackPlayFacts??[];
  for(let i=firstOrdinal;i<facts.length;i++) {
    const f=facts[i]!;
    if(f.playerId!==playerId||f.round!==state.round.roundNumber)continue;
    for(const ability of eligiblePlay(state,i)?.abilities??[]) {
      const row=ensureRow(state,i,ability.id);
      if(!row||row.status!=='pending')throw new Error('Invalid same-batch mana-loss power obligation.');
      const next=row.pendingActualLoss+actualOwnPaid;
      if(!Number.isSafeInteger(next))throw new Error('Invalid paid batch power.');
      row.pendingActualLoss=next;
      syncPendingMarker(state,row);
    }
  }
}

/** Actual on-card-played gateway makes a pending row authoritative. Duplicate
 * delivery of the same formal occurrence never drains or credits again. */
export function prepareManaLossPowerObligation(state:GameState,playerId:string,sourceCardId:string,abilityId:string) {
  const facts=state.abilityRuntime?.attackPlayFacts??[];
  for(let i=facts.length-1;i>=0;i--) {
    const f=facts[i]!;
    if(f.instanceId===sourceCardId && f.playerId===playerId && f.round===state.round.roundNumber && committedFaceUpAttackPlayIndex(state,f,playerId,i)===i)
      return ensureRow(state,i,abilityId);
  }
  return undefined;
}

export function establishManaLossPowerObligation(state:GameState,row:ManaLossPowerObligation,eventId:string) {
  if(row.status!=='pending' || !state.abilityRuntime?.manaLossPowerObligations?.includes(row)) return;
  if(!eventId || !doHasProcessedEvent(state.abilityRuntime.processedEvents,eventId)) throw new Error('Unprocessed mana loss power activation.');
  const amount=row.pendingActualLoss;
  delete state.abilityRuntime.usedAbilities[marker(row)];
  row.pendingActualLoss=0; row.status='established'; row.triggerEventId=eventId;
  state.abilityRuntime.usedAbilities[marker(row)]=row.round;
  return amount>0 ? addManaTransactionRoundPower(state,row.playerId,amount) : undefined;
}

/** Rows are part of the authenticated execution state, even in a thin DO
 * checkpoint. The cold loader reconstructs the processed-event ledger before
 * validating; never depend on journal payloads to authorize a future award. */
export function validateManaLossPowerObligationsForRestore(state:GameState):boolean {
  const r=state.abilityRuntime, raw:unknown=r?.manaLossPowerObligations;
  const stored=Object.keys(r?.usedAbilities??{}).filter(k=>k.startsWith(WITNESS_PREFIX));
  if(raw===undefined) return stored.length===0;
  if(!r || !Array.isArray(raw)) return false;
  const seen=new Set<string>(), eventIds=new Set<string>(), expected=new Set<string>();
  for(const value of raw) {
    if(!value || typeof value!=='object' || Array.isArray(value)) return false;
    const row=value as ManaLossPowerObligation;
    const keys=['round','playOrdinal','playerId','sourceCardId','definitionId','abilityId','status','pendingActualLoss',
      ...(row.status==='established'?['triggerEventId']:[])];
    if(Object.keys(row).length!==keys.length || !keys.every(k=>Object.prototype.hasOwnProperty.call(row,k)) ||
        row.round!==state.round.roundNumber || !Number.isSafeInteger(row.playOrdinal) || row.playOrdinal<0 ||
        !Number.isSafeInteger(row.pendingActualLoss) || row.pendingActualLoss<0 ||
        !['pending','established'].includes(row.status) ||
        ![row.playerId,row.sourceCardId,row.definitionId,row.abilityId].every(x=>typeof x==='string'&&x.length>0)) return false;
    const eligible=eligiblePlay(state,row.playOrdinal);
    if(!eligible || eligible.fact.playerId!==row.playerId || eligible.fact.instanceId!==row.sourceCardId ||
        eligible.fact.definitionId!==row.definitionId || !eligible.abilities.some(a=>a.id===row.abilityId)) return false;
    const key=JSON.stringify([row.playOrdinal,row.abilityId]);
    if(seen.has(key)) return false;
    seen.add(key);
    if(row.status==='established') {
      if(row.pendingActualLoss!==0 || typeof row.triggerEventId!=='string' || !row.triggerEventId ||
          eventIds.has(JSON.stringify([row.triggerEventId,row.abilityId])) || !doHasProcessedEvent(r.processedEvents,row.triggerEventId)) return false;
      eventIds.add(JSON.stringify([row.triggerEventId,row.abilityId]));
    }
    const witness=marker(row), expectedValue=row.status==='pending'?row.pendingActualLoss:row.round;
    if(expected.has(witness)||r.usedAbilities[witness]!==expectedValue)return false;
    expected.add(witness);
  }
  return stored.length===expected.size&&stored.every(key=>expected.has(key));
}