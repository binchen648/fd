import { processedKeysWithPrefix, appendProcessedKey, doHasProcessedEvent } from '../do-incremental-capture';
import { hasMorganAvalonCardQualification, morganAvalonQualifyingAttack, morganAvalonWasPaid } from './morgan-avalon-advance';
import { getEffectiveCardAttributes } from './card-instance-state';
import { sameColorTokenAttribute } from './color-token';
import { isTezcatS2SessionSource, TEZCAT_S2_SOURCE_ID } from './tezcat-secret-battle-plan';
import type { GameState } from '../schema/game';
import { hostOperations, type AuthoringAbility, type SafeEvent } from './types';

export const MORGAN_IDEAL = 'servant.morgan.skill.sc-morgan-1';
export const MORGAN_IDEAL_MARKER = MORGAN_IDEAL + '.roadless-ideal';
export const MORGAN_IDEAL_PRINT = '止境-被动：当你赢得一场战斗，移除所有摩根已激活的宝具牌。当你以此法移除第七张牌后，获得游戏胜利。此效果于摩根不会因任何方式失效（包括但不限于此牌失去卡牌文字效果、被移除）。';
export const MORGAN_IDEAL_RECEIPT = 'morgan_ideal_np_removed';

function exactMarker(a: AuthoringAbility): boolean {
  return a.id === MORGAN_IDEAL_MARKER && a.kind === 'passive' && a.printedClause === MORGAN_IDEAL_PRINT &&
    a.execution.mode === 'automatic' && Object.keys(a.execution).length === 2 &&
    (a.execution.allowedOperations.length === 0 ||
      (a.execution.allowedOperations.length === hostOperations.length && hostOperations.every((op, i) => a.execution.allowedOperations[i] === op))) &&
    Object.keys(a.activation).length === 0 && !a.conditions.length && !a.cost.length && !a.targets.length &&
    !a.effects.length && !a.creates.length && !a.ruleModifiers.length && !a.bindings?.length &&
    Object.keys(a.lifecycle).length === 0 && Object.keys(a.limit).length === 0 && Object.keys(a.visibility).length === 0 &&
    Object.keys(a.responseWindow).length === 2 && a.responseWindow.order === 'turn_order' && a.responseWindow.passBehavior === 'decline_this_window';
}

export function morganIdealNativeSource(s: GameState, playerId: string) {
  const r = s.abilityRuntime;
  const d = r?.pack.cards[MORGAN_IDEAL];
  if (!r || d?.cardType !== 'servant_skill' || d.cardFace.cost !== 5 || d.cardFace.basePower !== 10 ||
    !Array.isArray(d.cardFace.attributes) || d.cardFace.attributes.length !== 1 || d.cardFace.attributes[0] !== '魔术' ||
    d.abilities.filter(a => a.id === MORGAN_IDEAL_MARKER).length !== 1 || !d.abilities.some(exactMarker) ||
    !s.players.some(p => p.id === playerId && p.servantCardId === 'servant.morgan')) return;
  const native = s.cards.filter(c => c.ownerPlayerId === playerId && c.definitionId === MORGAN_IDEAL &&
    c.generatedBy === undefined && r.cardState[c.instanceId]?.temporaryAttack === undefined);
  if (native.length === 1) return native[0];
}

function isPrintedNP(s: GameState, id: string): boolean {
  const attributes = s.abilityRuntime?.pack.cards[id]?.cardFace.attributes;
  return Array.isArray(attributes) && attributes.includes('宝具');
}

function isAvalonNPDefinition(s: GameState, id: string): boolean {
  const attributes = s.abilityRuntime?.pack.cards[id]?.cardFace.attributes;
  return id === 'basic.preparation' || (Array.isArray(attributes) && attributes.includes('魔术'));
}

const residualPlayPrefix = 'morgan-ideal-residual-physical-play:';
type ResidualPlay = [id: string, definitionId: string, actorId: string, round: number, serial: number, faceDown: boolean];

function readResidualPlay(key: string): ResidualPlay | undefined {
  try {
    const data: unknown = JSON.parse(key.slice(residualPlayPrefix.length));
    if (Array.isArray(data) && data.length === 6 &&
        typeof data[0] === 'string' && typeof data[1] === 'string' && typeof data[2] === 'string' &&
        Number.isSafeInteger(data[3]) && data[3] >= 1 && Number.isSafeInteger(data[4]) && data[4] >= 1 &&
        typeof data[5] === 'boolean' && JSON.stringify(data) === key.slice(residualPlayPrefix.length)) return data as ResidualPlay;
  } catch { /* fail closed during restore */ }
}

function residualPlayKeys(s: GameState) {
  return processedKeysWithPrefix(s.abilityRuntime?.processedEvents,residualPlayPrefix);
}

/** Server-owned, emitted only after the engine commits an actual physical attack play. */
export function recordMorganResidualPhysicalPlay(s: GameState, actorId: string, id: string, residual: boolean): void {
  const r = s.abilityRuntime;
  if (!r?.pack.cards[MORGAN_IDEAL] || !s.players.some(p => p.servantCardId === 'servant.morgan')) return;
  const c = s.cards.find(c => c.instanceId === id);
  const state = r.cardState[id];
  if (!c || c.zone !== 'attack_area' || c.generatedBy !== undefined || state?.temporaryAttack ||
      state?.playedRound !== s.round.roundNumber || !isPrintedNP(s, c.definitionId)) return;
  const prior = residualPlayKeys(s).map(readResidualPlay).filter(row => row?.[0] === id);
  // A later foreign/dark play must supersede any older Morgan activity for this physical copy.
  if (!prior.length && (!residual || !state.active || state.faceDown || !morganIdealNativeSource(s, actorId))) return;
  const fact = (r.attackPlayFacts ?? []).slice().reverse().find(x => x.instanceId === id);
  if (!fact || fact.definitionId !== c.definitionId || fact.round !== s.round.roundNumber || fact.playerId !== actorId ||
      fact.faceDown !== Boolean(state.faceDown)) return;
  const row: ResidualPlay = [id, c.definitionId, actorId, s.round.roundNumber, prior.length + 1, fact.faceDown];
  // Processed-event keys are private; never duplicate a dark foreign play into outward-facing SafeEvents.
  appendProcessedKey(r.processedEvents, residualPlayPrefix + JSON.stringify(row));
}

// Private witness from Tezcat's committed deck ledger, not an attack-play fact.
const joinedPrefix = 'morgan-ideal-tezcat-win-join:';
type JoinedAttack = [round: number, battlefield: string, playerId: string, cardId: string,
  definitionId: string, tezcatSourceId: string];
function readJoinedAttack(key: string): JoinedAttack | undefined {
  if (!key.startsWith(joinedPrefix)) return;
  try {
    const row: unknown = JSON.parse(key.slice(joinedPrefix.length));
    if (Array.isArray(row) && row.length === 6 && Number.isSafeInteger(row[0]) && row[0] >= 1 &&
        row.slice(1).every(value => typeof value === 'string' && value.length > 0) &&
        JSON.stringify(row) === key.slice(joinedPrefix.length)) return row as JoinedAttack;
  } catch { /* invalid saved witness */ }
}
function joinedAttackKeys(s: GameState) {
  return processedKeysWithPrefix(s.abilityRuntime?.processedEvents,joinedPrefix);
}
function validJoinedAttack(s: GameState, row: JoinedAttack): boolean {
  const [round, battlefield, owner, id, definitionId, sourceId] = row;
  const c = s.cards.find(card => card.instanceId === id);
  const source = s.cards.find(card => card.instanceId === sourceId);
  const morgan = s.players.find(p => p.id === owner);
  // The order was checked when the current battle settled. Historical rounds
  // may rotate the starter and must not be reinterpreted using the new order.
  return !!c && c.ownerPlayerId === owner && c.definitionId === definitionId && !c.generatedBy &&
    !!source && source.definitionId === TEZCAT_S2_SOURCE_ID && morgan?.servantCardId === 'servant.morgan' &&
    round <= s.round.roundNumber && !!battlefield &&
    (isPrintedNP(s, definitionId) ||
      ((isAvalonNPDefinition(s, definitionId) || hasMorganAvalonCardQualification(s, round, owner, id, definitionId)) &&
        morganAvalonWasPaid(s, owner, round)));
}
export function deferMorganJoinedNoblePhantasm(
  s: GameState, battlefield: string, playerId: string, cardId: string, tezcatSourceId: string,
): boolean {
  const source = s.cards.find(c => c.instanceId === tezcatSourceId);
  const instance = s.cards.find(c => c.instanceId === cardId);
  const r = s.abilityRuntime;
  const physical = r?.cardState[cardId];
  const morgan = s.players.find(p => p.id === playerId);
  const tezcat = s.players.find(p => p.id === source?.controllerPlayerId);
  const starter = s.round.startingSeat ?? 1;
  const rank = (seat: number) => seat < starter ? seat + s.players.length : seat;
  if (!r || !instance || !tezcat || !morgan || rank(morgan.seat) >= rank(tezcat.seat) ||
      !morganIdealNativeSource(s, playerId) || !isTezcatS2SessionSource(r.pack.cards[source!.definitionId]) ||
      instance.zone !== 'attack_area' || instance.controllerPlayerId !== playerId ||
      !physical?.active || physical.faceDown || physical.temporaryAttack || physical.playedRound !== 0 ||
      !getEffectiveCardAttributes(s, cardId).some(a => sameColorTokenAttribute(a, '宝具')) ||
      (!isPrintedNP(s, instance.definitionId) && !morganAvalonQualifyingAttack(s, cardId))) return false;
  const row: JoinedAttack = [s.round.roundNumber, battlefield, playerId, cardId, instance.definitionId, tezcatSourceId];
  if (!validJoinedAttack(s, row)) return false;
  const key = joinedPrefix + JSON.stringify(row);
  if (!doHasProcessedEvent(r.processedEvents, key)) appendProcessedKey(r.processedEvents, key);
  return true;
}
export function morganJoinedTezcatAttackIds(s: GameState, battlefield: string): JoinedAttack[] {
  return joinedAttackKeys(s).flatMap(key => {
    const row = readJoinedAttack(key);
    return row?.[0] === s.round.roundNumber && row[1] === battlefield && validJoinedAttack(s, row) ? [row] : [];
  });
}

type MorganRemoval = { id: string; basis: 'printed' | 'avalon' | 'residual' | 'tezcat_join'; origin?: string };

export function morganCurrentActivatedNoblePhantasms(s: GameState, playerId: string,
                                                    isLiveResidual: (id: string) => boolean, battlefield?: string): MorganRemoval[] {
  const r = s.abilityRuntime;
  if (!r) return [];
  const origins = new Map<string, { play: ResidualPlay; key: string }>();
  for (const key of residualPlayKeys(s)) {
    const play = readResidualPlay(key);
    if (play) origins.set(play[0], { play, key });
  }
  return s.cards.flatMap((c): MorganRemoval[] => {
    const state = r.cardState[c.instanceId];
    if (c.zone !== 'attack_area' || c.controllerPlayerId !== playerId || c.generatedBy !== undefined ||
       !state?.active || state.temporaryAttack || state.faceDown ||
       !getEffectiveCardAttributes(s, c.instanceId).some(a => sameColorTokenAttribute(a, '宝具'))) return [];
    const current = (r.attackPlayFacts ?? []).slice().reverse().find(play => play.instanceId === c.instanceId);
    if (current?.round === s.round.roundNumber) {
      if (current.playerId !== playerId || current.definitionId !== c.definitionId || current.faceDown) return [];
      if (isPrintedNP(s, c.definitionId)) return [{ id: c.instanceId, basis: 'printed' }];
      if (morganAvalonQualifyingAttack(s, c.instanceId)) return [{ id: c.instanceId, basis: 'avalon' }];
      return [];
    }
    if (battlefield && c.ownerPlayerId === playerId && state.playedRound === 0 &&
        (isPrintedNP(s, c.definitionId) || morganAvalonQualifyingAttack(s, c.instanceId))) {
      const key = joinedAttackKeys(s).find(candidate => {
        const row = readJoinedAttack(candidate);
        return row?.[0] === s.round.roundNumber && row[1] === battlefield && row[2] === playerId &&
          row[3] === c.instanceId && row[4] === c.definitionId && validJoinedAttack(s, row);
      });
      if (key) return [{ id: c.instanceId, basis: 'tezcat_join', origin: key }];
    }
    const old = origins.get(c.instanceId);
    if (!old || old.play[2] !== playerId || old.play[3] !== state.playedRound || old.play[3] >= s.round.roundNumber ||
        old.play[5] || !isPrintedNP(s, c.definitionId) || !isLiveResidual(c.instanceId)) return [];
    return [{ id: c.instanceId, basis: 'residual', origin: old.key }];
  });
}

function witness(event: SafeEvent): string {
  return 'morgan-ideal-removed:' + JSON.stringify([
    event.playerId, event.sourceCardId, event.abilityId, event.cardInstanceId, event.resultId, event.triggerEventId,
    event.battleId, event.battlefieldId, event.battlePhaseResolutionId, event.details?.round, event.details?.definitionId, event.details?.basis, event.details?.origin,
  ]);
}

export function writeMorganIdealRemoval(s: GameState, event: SafeEvent): void {
  const r = s.abilityRuntime!;
  const key = witness(event);
  if (doHasProcessedEvent(r.processedEvents, key)) return;
  appendProcessedKey(r.processedEvents, key);
  r.events.push(event);
}

function validReceipt(s: GameState, event: SafeEvent): boolean {
  const source = event.playerId && morganIdealNativeSource(s, event.playerId);
  const round = Number(event.details?.round);
  const card = s.cards.find(c => c.instanceId === event.cardInstanceId);
  const originKey = event.details?.origin;
  const origin = originKey?.startsWith(residualPlayPrefix) ? readResidualPlay(originKey) : undefined;
  const joined = originKey ? readJoinedAttack(originKey) : undefined;
  const trustedJoin = event.details?.basis === 'tezcat_join' && joined && card &&
    joined[0] === round && joined[1] === event.battlefieldId && joined[2] === event.playerId &&
    joined[3] === card.instanceId && validJoinedAttack(s, joined) &&
    doHasProcessedEvent(s.abilityRuntime?.processedEvents, originKey!);
  const residual = event.details?.basis === 'residual' && origin && card &&
    origin[0] === card.instanceId && origin[1] === card.definitionId && origin[2] === event.playerId &&
    origin[3] < round && !origin[5] && doHasProcessedEvent(s.abilityRuntime?.processedEvents, originKey!);
  return Boolean(source && event.sourceCardId === source.instanceId && event.abilityId === MORGAN_IDEAL_MARKER &&
    card && card.definitionId === event.details?.definitionId &&
    (trustedJoin || residual && isPrintedNP(s, card.definitionId) ||
      originKey === undefined && (event.details?.basis === 'printed' ? isPrintedNP(s, card.definitionId) :
        event.details?.basis === 'avalon' &&
        (isAvalonNPDefinition(s, card.definitionId) ||
          hasMorganAvalonCardQualification(s, round, event.playerId!, card.instanceId, card.definitionId)) &&
        morganAvalonWasPaid(s, event.playerId!, round))) &&
    Number.isSafeInteger(round) && round >= 1 && round <= s.round.roundNumber && String(round) === event.details?.round &&
    event.battlefieldId && event.battleId && event.battlePhaseResolutionId === 'battle-phase:' + round &&
    event.resultId === event.battleId + ':result' && event.triggerEventId === event.resultId + ':win:' + event.playerId);
}

const winObligationPrefix = 'morgan-ideal-win-obligation:';
type MorganWinKey = [resultId: string, playerId: string, sourceId: string];
type MorganWinEvent = import('./types').AbilityEvent & Required<Pick<import('./types').AbilityEvent,'battleId'|'battlefieldId'|'battlePhaseResolutionId'>>;
export type MorganWinObligation = { key: MorganWinKey; event: MorganWinEvent };
function winKey(key: MorganWinKey, stage: 'declared'|'done'): string {
  return winObligationPrefix + stage + ':' + JSON.stringify(key);
}
function readWinKey(value: string, stage: 'declared'|'done'): MorganWinKey|undefined {
  const prefix=winObligationPrefix+stage+':';
  if(!value.startsWith(prefix))return;
  try {
    const row:unknown=JSON.parse(value.slice(prefix.length));
    if(Array.isArray(row)&&row.length===3&&row.every(x=>typeof x==='string'&&x.length>0)&&JSON.stringify(row)===value.slice(prefix.length))
      return row as MorganWinKey;
  }catch { /* invalid saved witness */ }
}
function winObligation(s:GameState,key:MorganWinKey):MorganWinObligation|undefined {
  const r=s.abilityRuntime,[resultId,playerId,sourceId]=key,proof=r?.trustedBattleResultSnapshots?.[resultId];
  const source=morganIdealNativeSource(s,playerId);
  if(!r||!proof||!source||source.instanceId!==sourceId||proof.resultId!==resultId||
      !proof.battleParticipantIds.includes(playerId)||!proof.winners.includes(playerId)||proof.loserIds.includes(playerId))return;
  const id=resultId+':win:'+playerId;
  if(!doHasProcessedEvent(r.processedEvents,id))return;
  return {key,event:{id,type:'after_controller_wins_battle',playerId,resultId,battleId:proof.battleId,
    battlefieldId:proof.battlefieldId,battlePhaseResolutionId:proof.battlePhaseResolutionId,
    battleParticipantIds:[...proof.battleParticipantIds],battleResult:{winners:[...proof.winners],loserIds:[...proof.loserIds]}}};
}
/** Register only on the existing trusted win event, never from replay projection or a client command. */
export function declareMorganWinObligation(s:GameState,event:import('./types').AbilityEvent):void {
  const r=s.abilityRuntime,source=event.playerId&&morganIdealNativeSource(s,event.playerId);
  if(!r||!source||!event.resultId||!event.playerId)return;
  const key:MorganWinKey=[event.resultId,event.playerId,source.instanceId];
  const obligation=winObligation(s,key);
  if(!obligation||event.type!=='after_controller_wins_battle'||event.id!==obligation.event.id||
      event.battleId!==obligation.event.battleId||event.battlefieldId!==obligation.event.battlefieldId||
      event.battlePhaseResolutionId!==obligation.event.battlePhaseResolutionId||
      event.battlePhaseResolutionId!=='battle-phase:'+s.round.roundNumber)return;
  const declaration=winKey(key,'declared');
  if(!doHasProcessedEvent(r.processedEvents,declaration)){
    appendProcessedKey(r.processedEvents,declaration);
    r.events.push({type:'morgan_ideal_win_obligation_declared',playerId:key[1],controllerId:key[1],sourceCardId:key[2],
      abilityId:MORGAN_IDEAL_MARKER,roundNumber:s.round.roundNumber,visibility:key[1],resultId:key[0],triggerEventId:event.id,
      battleId:obligation.event.battleId,battlePhaseResolutionId:obligation.event.battlePhaseResolutionId,battlefieldId:obligation.event.battlefieldId});
  }
}
export function pendingMorganWinObligations(s:GameState):MorganWinObligation[] {
  const r=s.abilityRuntime;
  if(!r||s.round.activePhase!=='battle')return [];
  return processedKeysWithPrefix(r.processedEvents,winObligationPrefix+'declared:').flatMap(value=>{
    const key=readWinKey(value,'declared'),row=key&&winObligation(s,key);
    return key&&row&&row.event.battlePhaseResolutionId==='battle-phase:'+s.round.roundNumber&&
      !doHasProcessedEvent(r.processedEvents,winKey(key,'done'))?[row]:[];
  });
}
/** Only current, actually dispatched and consumed wins are candidates for the existing joined-attack fallback. */
export function settledMorganWinBattlefields(s:GameState):string[] {
  const r=s.abilityRuntime;
  if(!r||s.round.activePhase!=='battle')return [];
  const ids=new Set<string>();
  for(const value of processedKeysWithPrefix(r.processedEvents,winObligationPrefix+'done:')){
    const key=readWinKey(value,'done'),row=key&&winObligation(s,key);
    if(row&&row.event.battlePhaseResolutionId==='battle-phase:'+s.round.roundNumber&&row.event.battlefieldId&&
       r.pendingBattleTerminalEvent?.resultIds?.includes(row.key[0]))ids.add(row.event.battlefieldId);
  }
  return [...ids];
}
export function completeMorganWinObligation(s:GameState,row:MorganWinObligation):void {
  const r=s.abilityRuntime!;
  const key=winKey(row.key,'done');
  if(!doHasProcessedEvent(r.processedEvents,key)){
    appendProcessedKey(r.processedEvents,key);
    const [resultId,playerId,sourceId]=row.key;
    const ids=r.events.filter(e=>e.type===MORGAN_IDEAL_RECEIPT&&e.resultId===resultId&&e.playerId===playerId).map(e=>e.cardInstanceId!).sort();
    r.events.push({type:'morgan_ideal_win_obligation_consumed',playerId,controllerId:playerId,sourceCardId:sourceId,
      abilityId:MORGAN_IDEAL_MARKER,roundNumber:s.round.roundNumber,visibility:playerId,resultId,triggerEventId:row.event.id,
      battleId:row.event.battleId,battlePhaseResolutionId:row.event.battlePhaseResolutionId,battlefieldId:row.event.battlefieldId,
      movedCount:ids.length,details:{receiptCardIds:JSON.stringify(ids)}});
  }
}
/** New contracts are validated in both directions. Old saves without declarations cannot replay historical wins. */
function validMorganWinObligationHistory(s:GameState):boolean {
  const r=s.abilityRuntime;
  if(!r)return true;
  const declared=processedKeysWithPrefix(r.processedEvents,winObligationPrefix+'declared:');
  const done=processedKeysWithPrefix(r.processedEvents,winObligationPrefix+'done:');
  const all=processedKeysWithPrefix(r.processedEvents,winObligationPrefix);
  if(new Set(all).size!==all.length||all.length!==declared.length+done.length)return false;
  const receipts=r.events.filter(e=>e.type==='morgan_ideal_win_obligation_declared'||e.type==='morgan_ideal_win_obligation_consumed');
  const seenReceiptKeys=new Set<string>();
  for(const receipt of receipts){
    if(!receipt.resultId||!receipt.playerId||!receipt.sourceCardId)return false;
    const key:MorganWinKey=[receipt.resultId,receipt.playerId,receipt.sourceCardId];
    const row=winObligation(s,key),stage=receipt.type==='morgan_ideal_win_obligation_declared'?'declared':'done',witness=winKey(key,stage);
    if(!row||seenReceiptKeys.has(witness)||!doHasProcessedEvent(r.processedEvents,witness)||
      receipt.controllerId!==key[1]||receipt.visibility!==key[1]||receipt.abilityId!==MORGAN_IDEAL_MARKER||
      receipt.triggerEventId!==row.event.id||receipt.battleId!==row.event.battleId||receipt.battlefieldId!==row.event.battlefieldId||
      receipt.battlePhaseResolutionId!==row.event.battlePhaseResolutionId||'battle-phase:'+receipt.roundNumber!==row.event.battlePhaseResolutionId)return false;
    seenReceiptKeys.add(witness);
    if(stage==='done'){
      const declaration=r.events.find(e=>e.type==='morgan_ideal_win_obligation_declared'&&e.resultId===key[0]&&e.playerId===key[1]&&e.sourceCardId===key[2]);
      const previous=r.events.indexOf(receipt);
      if(!declaration||r.events.indexOf(declaration)>=previous)return false;
      const actual=r.events.filter(e=>e.type===MORGAN_IDEAL_RECEIPT&&e.resultId===key[0]&&e.playerId===key[1]);
      if(actual.some(e=>r.events.indexOf(e)<=r.events.indexOf(declaration)||r.events.indexOf(e)>=previous))return false;
      const ids=actual.map(e=>e.cardInstanceId!).sort();
      if(receipt.movedCount!==ids.length||new Set(ids).size!==ids.length||receipt.details?.receiptCardIds!==JSON.stringify(ids))return false;
    }else if(receipt.movedCount!==undefined||receipt.details!==undefined)return false;
  }
  if(seenReceiptKeys.size!==all.length||!all.every(key=>seenReceiptKeys.has(key)))return false;
  const declaredRows=new Set(declared);
  if(done.some(v=>{const key=readWinKey(v,'done');return !key||!declaredRows.has(winKey(key,'declared'));}))return false;
  for(const v of declared){
    const key=readWinKey(v,'declared'),obligation=key&&winObligation(s,key);
    if(!key||!obligation)return false;
    const consumed=doHasProcessedEvent(r.processedEvents,winKey(key,'done'));
    if(!consumed){
      if(s.round.activePhase!=='battle'||obligation.event.battlePhaseResolutionId!=='battle-phase:'+s.round.roundNumber||
          (r.pendingBattleTerminalEvent&&!r.pendingBattleTerminalEvent.resultIds?.includes(key[0]))||
          r.events.some(e=>e.type===MORGAN_IDEAL_RECEIPT&&e.resultId===key[0]&&e.playerId===key[1]))return false;
    }
  }
  return true;
}

export function validateMorganIdealRemovalHistory(s: GameState): boolean {
  if(!validMorganWinObligationHistory(s))return false;
  const r = s.abilityRuntime;
  const events = (r?.events ?? []).filter(e => e.type === MORGAN_IDEAL_RECEIPT);
  const receipts = processedKeysWithPrefix(r?.processedEvents,'morgan-ideal-removed:');
  const joins = joinedAttackKeys(s);
  if (new Set(joins).size !== joins.length || joins.some(key => {
    const row = readJoinedAttack(key);
    return !row || !validJoinedAttack(s, row);
  })) return false;
  const latest = new Map<string, ResidualPlay>();
  for (const key of residualPlayKeys(s)) {
    const row = readResidualPlay(key);
    if (!row) return false;
    const [id, definitionId, actorId, round, serial, faceDown] = row;
    const previous = latest.get(id);
    const physical = s.cards.find(c => c.instanceId === id);
    if (!physical || physical.definitionId !== definitionId || physical.generatedBy !== undefined || !isPrintedNP(s, definitionId) ||
        !s.players.some(p => p.id === actorId) || round > s.round.roundNumber || serial !== (previous?.[4] ?? 0) + 1 ||
        (previous ? round < previous[3] : faceDown || !morganIdealNativeSource(s, actorId))) return false;
    latest.set(id, row);
  }
  const keys = new Set(events.map(witness));
  return receipts.length === keys.size && receipts.length === events.length &&
    new Set(receipts).size === receipts.length && receipts.every(key => keys.has(key)) && events.every(e => validReceipt(s, e));
}

type MorganIdealOutcome = {
  kind: 'winner'; round: number; winnerPlayerId: string; tiedTopPlayerIds: []; reason: 'morgan_ideal';
};

export function readMorganIdealOutcome(s: GameState): MorganIdealOutcome | undefined {
  if (!s.abilityRuntime?.pack.cards[MORGAN_IDEAL] || !s.players.some(p => p.servantCardId === 'servant.morgan')) return;
  const events = s.abilityRuntime.events.filter(e => e.type === MORGAN_IDEAL_RECEIPT);
  if (events.length < 7 || !validateMorganIdealRemovalHistory(s)) return;
  const removed = new Map<string, Set<string>>();
  const winning = new Map<string, number>();
  for (const e of events) {
    const playerId = e.playerId!;
    const ids = removed.get(playerId) ?? new Set<string>();
    removed.set(playerId, ids);
    ids.add(e.cardInstanceId!);
    if (ids.size >= 7 && !winning.has(playerId)) winning.set(playerId, Number(e.details!.round));
  }
  if (winning.size !== 1) return;
  const [playerId, round] = winning.entries().next().value!;
  if (round > s.round.roundNumber) return;
  return { kind: 'winner', round, winnerPlayerId: playerId, tiedTopPlayerIds: [], reason: 'morgan_ideal' };
}
