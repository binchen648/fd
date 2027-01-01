import { isActiveCardSource } from '../core/card-source-state';
import { doEventsOfType, doSomeEventOfType, doHasProcessedEvent } from '../do-incremental-capture';
import type { SafeEvent } from './types';
import type { GameState } from '../schema/game';
import { exactBookReplacementEvents } from './attack-entry-facts';
import { isHistoricalServantSource } from './servant-source-provenance';
import { skillCurrentlyFaceUp } from './visibility';

export const ARASH = 'servant.arash';
export const ARASH_DEVOTION = `${ARASH}.skill.sc-arash-1`;
export const ARASH_CLAIRVOYANCE = `${ARASH}.skill.sc-arash-2`;
export const ARASH_STELLA = `${ARASH}.skill.sc-arash-3`;
export const ARASH_SLOTS: readonly string[] = [ARASH_DEVOTION, ARASH_CLAIRVOYANCE, ARASH_STELLA];

export const ARASH_DEVOTION_ABILITY = 'sc-arash-1.sacred-devotion';
export const ARASH_CLAIRVOYANCE_TERRAIN_ABILITY = 'sc-arash-2.double-terrain';
export const ARASH_CLAIRVOYANCE_COMBAT_ABILITY = 'sc-arash-2.clairvoyance-power';
export const ARASH_STELLA_WIN_ABILITY = 'sc-arash-3.stella-win-vp';
export const ARASH_STELLA_DEATH_ABILITY = 'sc-arash-3.stella-death';

export const ARASH_DEVOTION_EFFECT = 'arash_sacred_devotion_vp';
export const ARASH_CLAIRVOYANCE_EFFECT = 'arash_clairvoyance_discard_power';
export const ARASH_STELLA_DEATH_EFFECT = 'arash_stella_battle_end_death';
export const ARASH_DEATH_RECEIPT = 'arash_stella_servant_died';

export function isArashStellaDefinition(definitionId: string | undefined): boolean {
  return definitionId === ARASH_STELLA;
}

export function isHistoricalArashSource(
  state: GameState,
  sourceId: string,
  definitionId: string,
  actor: string,
  round: number,
  beforeIndex: number,
): boolean {
  return isHistoricalServantSource(state, sourceId, definitionId, actor, round, beforeIndex, ARASH, ARASH_SLOTS);
}

/** Exact authenticated source gate for S1 Sacred Devotion (remains usable after Arash dies via historical servantCardId, and supports genuine Book replacement). */
export function isNativeArashDevotionSource(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
): boolean {
  const r = state.abilityRuntime;
  if (!r || abilityId !== ARASH_DEVOTION_ABILITY) return false;
  const owner = state.players.find(p => p.id === controllerId && p.status === 'active');
  const source = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    owner && owner.servantCardId === ARASH &&
    source && source.definitionId === ARASH_DEVOTION &&
    source.ownerPlayerId === controllerId && source.controllerPlayerId === controllerId &&
    source.zone === 'skill' &&
    isHistoricalArashSource(state, sourceCardId, ARASH_DEVOTION, controllerId, state.round.roundNumber, r.events.length),
  );
}

/** Exact authenticated source gate for S2 Clairvoyance combat ability (supports native, genuine Book replacement, Melt/Amakusa copies, and Sakura transfer via isHistoricalServantSource). */
export function isNativeArashClairvoyanceSource(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
): boolean {
  const r = state.abilityRuntime;
  if (!r || abilityId !== ARASH_CLAIRVOYANCE_COMBAT_ABILITY) return false;
  const source = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    source && source.definitionId === ARASH_CLAIRVOYANCE &&
    source.controllerPlayerId === controllerId &&
    source.zone === 'attack_area' &&
    isActiveCardSource(state, sourceCardId) &&
    isHistoricalArashSource(state, sourceCardId, ARASH_CLAIRVOYANCE, controllerId, state.round.roundNumber, r.events.length),
  );
}

/** Exact authenticated source gate for S3 Stella death trigger (native or genuine Book replacement). */
export function isNativeArashStellaSource(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
): boolean {
  const r = state.abilityRuntime;
  if (!r || abilityId !== ARASH_STELLA_DEATH_ABILITY) return false;
  const owner = state.players.find(p => p.id === controllerId);
  const source = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    owner && owner.servantCardId === ARASH &&
    source && source.definitionId === ARASH_STELLA &&
    source.ownerPlayerId === controllerId && source.controllerPlayerId === controllerId &&
    isHistoricalArashSource(state, sourceCardId, ARASH_STELLA, controllerId, state.round.roundNumber, r.events.length),
  );
}

/** Stella ("此牌不能被复制、盗用或无效关闭") cannot be closed/invalidated while face-up. */
export function isArashStellaCloseProtected(state: GameState, cardInstanceId: string): boolean {
  const r = state.abilityRuntime;
  if (!r) return false;
  const target = state.cards.find(c => c.instanceId === cardInstanceId);
  if (!target || target.definitionId !== ARASH_STELLA) return false;
  if (target.zone === 'attack_area' || target.zone === 'field') return isActiveCardSource(state, cardInstanceId);
  if (target.zone === 'skill') {
    return skillCurrentlyFaceUp(state, target, {
      runtime: s => s.abilityRuntime!,
      definition: (s, id) => {
        const found = s.cards.find(c => c.instanceId === id);
        return found ? s.abilityRuntime?.pack.cards[found.definitionId] : undefined;
      },
      player: (s, id) => s.players.find(p => p.id === id)!,
    });
  }
  return false;
}

/** Returns true once Arash has died after Stella settled in battle; player remains active without a servant. */
export function isArashServantDead(state: GameState, playerId: string): boolean {
  const r = state.abilityRuntime;
  if (!r) return false;
  return doSomeEventOfType(r.events, ARASH_DEATH_RECEIPT,e => e.type === ARASH_DEATH_RECEIPT && e.playerId === playerId);
}

/** One live effective servant id read for rules and public projection; returns undefined once the servant dies (e.g. Arash after Stella). */
export function currentEffectiveServantId(state: GameState, playerId: string): string | undefined {
  const p = state.players.find(pl => pl.id === playerId);
  if (!p) return undefined;
  if (p.servantCardId === ARASH && isArashServantDead(state, playerId)) return undefined;
  return p.servantCardId;
}

export function hasHigherActiveVpPlayer(state: GameState, controllerId: string): boolean {
  const self = state.players.find(p => p.id === controllerId && p.status === 'active');
  if (!self) return true;
  return state.players.some(other => other.status === 'active' && other.id !== controllerId && other.vp > self.vp);
}

function parseSortedParticipants(raw: unknown): string[] | undefined {
  if (typeof raw !== 'string') return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length < 2) return undefined;
    if (!parsed.every((id): id is string => typeof id === 'string' && id.length > 0)) return undefined;
    const uniqueSorted = [...new Set(parsed)].sort();
    if (uniqueSorted.length !== parsed.length) return undefined;
    return uniqueSorted.every((id, idx) => id === parsed[idx]) ? uniqueSorted : undefined;
  } catch {
    return undefined;
  }
}

export function validArashDeathForRestore(state: GameState): boolean {
  const r = state.abilityRuntime;
  if (!r) return true;
  const receipts = doEventsOfType(r.events, ARASH_DEATH_RECEIPT).filter(e => e.type === ARASH_DEATH_RECEIPT);
  const seenPlayers = new Set<string>();
  const playerIds = new Set(state.players.map(p => p.id));
  for (const e of receipts) {
    if (e.type !== ARASH_DEATH_RECEIPT || !e.playerId || seenPlayers.has(e.playerId)) return false;
    seenPlayers.add(e.playerId);
    if (!validArashDeathReceipt(state,e,playerIds)) return false;
  }
  return true;
}

/** The same single death proof serves restore and public retirement observations. */
function validArashDeathReceipt(state:GameState,e:SafeEvent,playerIds:ReadonlySet<string>):boolean {
  const r=state.abilityRuntime;
  if(!r||e.type!==ARASH_DEATH_RECEIPT||!e.playerId)return false;
  const owner = state.players.find(p => p.id === e.playerId);
  const source = state.cards.find(c => c.instanceId === e.sourceCardId);
  const roundNum = Number(e.details?.round);
  const expectedTerminalId = `battle-phase:${roundNum}:after_battle_ended`;
  const playedSeq = Number(e.details?.playedAtSequence);
  const participants = parseSortedParticipants(e.details?.battleParticipants);
  const receiptIndex = r.events.indexOf(e);
  const replacedOutAfterDeath = exactBookReplacementEvents(state, e.playerId).some(rep =>
    rep.details?.previousServantDefinitionId === ARASH &&
    r.events.indexOf(rep) > receiptIndex &&
    (rep.roundNumber ?? 0) >= roundNum,
  );
  if (!owner || (owner.servantCardId !== ARASH && !replacedOutAfterDeath) || !source || source.definitionId !== ARASH_STELLA ||
      source.ownerPlayerId !== e.playerId ||
      source.zone !== 'removed_from_game' ||
      e.abilityId !== ARASH_STELLA_DEATH_ABILITY ||
      !Number.isSafeInteger(roundNum) || roundNum < 1 || roundNum > state.round.roundNumber ||
      !isHistoricalArashSource(state, source.instanceId, ARASH_STELLA, e.playerId, roundNum, receiptIndex) ||
      e.details?.battleTerminalEventId !== expectedTerminalId ||
      !participants || !participants.includes(e.playerId) ||
      !participants.some(id => id !== e.playerId) ||
      !participants.every(id => playerIds.has(id)) ||
      !Number.isSafeInteger(playedSeq) || playedSeq < 1 || playedSeq > r.sequence) {
    return false;
  }
  const stellaState = r.cardState[source.instanceId];
  const skillUseKey = `round-skill-use:${JSON.stringify(e.playerId)}:${JSON.stringify(source.instanceId)}`;
  if (!stellaState || stellaState.active !== false ||
      stellaState.playedRound !== roundNum || stellaState.playedAtSequence !== playedSeq ||
      r.abilityUsage[skillUseKey] !== roundNum) {
    return false;
  }
  if (roundNum === state.round.roundNumber) {
    if (!doHasProcessedEvent(r.processedEvents, expectedTerminalId)) return false;
    const hasPlayFact = (r.attackPlayFacts ?? []).some(f =>
      f.instanceId === source.instanceId && f.definitionId === ARASH_STELLA &&
      f.playerId === e.playerId && f.round === roundNum,
    );
    if (!hasPlayFact) return false;
  }
  const leakedNonDevotion = state.cards.some(c =>
    c.ownerPlayerId === e.playerId &&
    c.definitionId.startsWith(`${ARASH}.skill.`) &&
    c.definitionId !== ARASH_DEVOTION &&
    c.zone !== 'removed_from_game',
  );
  if (leakedNonDevotion) return false;
  return true;
}

// Observation payload must match the one authoritative native death receipt;
// do not promote any source or participant identity to the public row.
export function committedArashRetirement(state:GameState,event:SafeEvent):boolean {
  const r=state.abilityRuntime;
  const exact=(value:unknown,keys:readonly string[])=>!!value&&typeof value==='object'&&!Array.isArray(value)&&
    Object.keys(value).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(value,k));
  const shape=(e:SafeEvent)=>e.type===ARASH_DEATH_RECEIPT&&
    exact(e,['type','playerId','sourceCardId','abilityId','details'])&&
    exact(e.details,['round','battleTerminalEventId','battleParticipants','playedAtSequence']);
  if(!r||!event.playerId||!shape(event))return false;
  const actual=doEventsOfType(r.events,ARASH_DEATH_RECEIPT).filter(e=>e.type===ARASH_DEATH_RECEIPT&&e.playerId===event.playerId);
  if(actual.length!==1)return false;
  const e=actual[0]!;
  return shape(e)&&e.sourceCardId===event.sourceCardId&&e.abilityId===event.abilityId&&
    ['round','battleTerminalEventId','battleParticipants','playedAtSequence'].every(k=>e.details?.[k]===event.details?.[k])&&
    validArashDeathReceipt(state,e,new Set(state.players.map(p=>p.id)));
}
