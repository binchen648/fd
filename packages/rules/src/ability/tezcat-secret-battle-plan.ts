// Owner-private Tezcat S2 collection, consumed only by MatchSession's narrow approved marker.
// The server supplies the already-authoritative participant set; this module does not define
// combat participation, move cards, spend VP, or settle/refund a battle.
import type { AuthoringCard } from './types';
import type { GameState } from '../schema/game';
import { getEnabledLocations } from '../core/map-engine';
import { hmacSha256Hex } from './portable-sha256';

export const TEZCAT_S2_SOURCE_ID = 'servant.tezcat.skill.sc-tezcat-2';
export const TEZCAT_S2_ABILITY_ID = 'sc-tezcat-2.charm-of-conflict';
export const TEZCAT_S2_APPROVED_PRINT = '斗争的魅力-战斗阶段：令你战斗中的所有玩家秘密选择花费X点战果（X至多为当前回合数），战力结算时，按回合顺位将其牌堆顶的X张牌加入攻击。该战斗的唯一胜者获胜时，获得其花费的战果后移除因斗争的魅力加入攻击的牌。其余玩家将加入的牌洗回牌库，此效果具有强制性。';
/** Temporary narrow Session-bound marker, not a new generic effect or card-pack admission. */
export function isTezcatS2SessionSource(card: AuthoringCard | undefined): boolean {
  if (card?.id !== TEZCAT_S2_SOURCE_ID || card.cardType !== 'servant_skill' ||
      card.cardFace.cost !== 2 ||
      card.cardFace.basePower !== 5 || !Array.isArray(card.cardFace.attributes) ||
      card.cardFace.attributes.length !== 1 || card.cardFace.attributes[0] !== '力量' ||
      card.abilities.length !== 1) return false;
  const ability = card.abilities[0]!;
  return ability.id === TEZCAT_S2_ABILITY_ID && ability.kind === 'phase_action' &&
    ability.printedClause === TEZCAT_S2_APPROVED_PRINT && ability.execution.mode === 'automatic' &&
    ability.activation.phase === 'combat' && ability.activation.opens === 'controller_combat_action_window' &&
    ability.activation.requiresSourceState === 'active' && Object.keys(ability.activation).length === 3 &&
    [ability.conditions, ability.effects, ability.targets, ability.cost, ability.creates, ability.ruleModifiers]
      .every(value => !value?.length) &&
    [ability.lifecycle, ability.limit, ability.visibility].every(value => !Object.keys(value ?? {}).length) &&
    Object.keys(ability.responseWindow ?? {}).every(key =>
      (key === 'order' && ability.responseWindow.order === 'turn_order') ||
      (key === 'passBehavior' && ability.responseWindow.passBehavior === 'decline_this_window'));
}
export function hasTezcatS2OptIn(state: GameState, instanceId: string): boolean {
  return state.abilityRuntime?.abilityUsage[
    `phase_action:${state.round.roundNumber}:${instanceId}:${TEZCAT_S2_ABILITY_ID}`
  ] === 1;
}

declare const privatePlanBrand: unique symbol;
export type TezcatS2PrivatePlan = { readonly [privatePlanBrand]: true };

export interface TezcatS2TrustedBattle {
  readonly resolutionId: string;
  /** Verified by the future narrow typed consumer; never author the historical route as this ID. */
  readonly abilityId: string;
  readonly battlefieldId: string;
  readonly sourceCardInstanceId: string;
  readonly participantIds: readonly string[];
}
interface SeatBasis {
  readonly availableVp: number;
  readonly playerId: string;
  readonly seat: number;
    readonly maxX: number;
  readonly deckInstanceIds: readonly string[];
}
interface Basis {
  readonly resolutionId: string;
  readonly battlefieldId: string;
  readonly sourceCardInstanceId: string;
  readonly sourceControllerId: string;
  readonly round: number;
  readonly startingSeat: number;
  readonly stateRevision: number;
  readonly seats: readonly SeatBasis[];
}
interface LockedChoice { readonly x: number; readonly maxAtSelection: number }
interface PrivateState {
  basis: Basis;
  readonly planId: string;
  readonly choices: Map<string, LockedChoice>;
}
export interface TezcatS2OwnerChoiceView {
  readonly planId: string;
  readonly maxX: number;
  readonly chosenX: number | null;
}
export interface TezcatS2PrivateCheckpoint {
  /** Read/write via a protected backend store only; HMAC is integrity, not encryption. */
  readonly payload: string;
  readonly mac: string;
  readonly version: number;
}
export interface TezcatS2ResolutionPlanRow {
  readonly playerId: string;
  /** Proposed debit only. Future battle settlement must record the actual debit itself. */
  readonly requestedVpDebit: number;
  readonly deckTopInstanceIds: readonly string[];
}
export type TezcatS2ChoiceResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly reason: 'unavailable' | 'stale' | 'already_chosen' | 'invalid_x' };

const validString = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 256;
const int = (v: unknown): v is number => Number.isSafeInteger(v);
function sameMac(a: string, b: string): boolean {
  if (!/^[a-f0-9]{64}$/.test(a) || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function capture(state: GameState, trusted: TezcatS2TrustedBattle): Basis | undefined {
  const { resolutionId, abilityId, battlefieldId, sourceCardInstanceId, participantIds } = trusted;
  const runtime = state.abilityRuntime;
  const round = state.round.roundNumber;
  const startingSeat = state.round.startingSeat ?? 1;
  if (state.round.activePhase !== 'battle' || !runtime || !int(runtime.revision) || runtime.revision < 0 ||
      !int(round) || round < 1 || !int(startingSeat) || startingSeat < 1 ||
      abilityId !== TEZCAT_S2_ABILITY_ID || !validString(resolutionId) || !validString(battlefieldId) || !validString(sourceCardInstanceId) ||
      !Array.isArray(participantIds) || participantIds.length < 1 || participantIds.length > state.players.length ||
      !participantIds.every(validString) || new Set(participantIds).size !== participantIds.length ||
      !state.players.some((p) => p.seat === startingSeat)) return;
  const mode = (state as GameState & { modeState?: { closedLocations?: string[] } }).modeState;
  const location = getEnabledLocations(state.map, state.locationConfig).find((l) => l.id === battlefieldId);
  if (!location || !(location.tags.includes('battlefield') || location.rewardHooks.includes('battle_rewards')) ||
      mode?.closedLocations?.includes(battlefieldId) ||
      state.battleResults.some((b) => b.battlefieldId === battlefieldId)) return;
  const source = state.cards.find((card) => card.instanceId === sourceCardInstanceId);
  const sourceState = runtime.cardState[sourceCardInstanceId];
  if (!source || source.definitionId !== TEZCAT_S2_SOURCE_ID || source.zone !== 'attack_area' ||
      source.visibility.scope !== 'public' || sourceState?.active !== true || sourceState.faceDown !== false ||
      !participantIds.includes(source.controllerPlayerId)) return;
  const seats: SeatBasis[] = [];
  const deckIds = new Set<string>();
  for (const id of participantIds) {
    const p = state.players.find((entry) => entry.id === id);
    if (!p || p.status !== 'active' || p.locationId !== battlefieldId || !int(p.seat) || p.seat < 1 ||
        !int(p.vp) || p.vp < 0) return;
    const deck = state.cards.filter((c) => c.ownerPlayerId === id && c.zone === 'deck').map((c) => c.instanceId);
    for (const cardId of deck) {
      if (!validString(cardId) || deckIds.has(cardId)) return;
      deckIds.add(cardId);
    }
    seats.push({ playerId: p.id, seat: p.seat, availableVp: p.vp, maxX: Math.min(round, p.vp, deck.length), deckInstanceIds: deck });
  }
  if (new Set(seats.map((s) => s.seat)).size !== seats.length) return;
  seats.sort((a, b) => Number(a.seat < startingSeat) - Number(b.seat < startingSeat) || a.seat - b.seat);
  return { resolutionId, battlefieldId, sourceCardInstanceId, sourceControllerId: source.controllerPlayerId,
    round, startingSeat, stateRevision: runtime.revision, seats };
}

// Live draw-pile state is not part of battle identity. The signed choices carry the
// exact cap validated when confirmed, and resolution later reads the current draw pile.
function stableBattleKey(basis: Basis): string {
  return JSON.stringify({ ...basis, seats: basis.seats.map(({playerId, seat}) => ({playerId, seat})) });
}

/** Candidate private authority. Unconnected to startup, live rooms, and public projection. */
export function createTezcatS2BattlePlanner(matchScope: string, serverSecret: string) {
  if (!validString(matchScope) || typeof serverSecret !== 'string' || serverSecret.length < 32)
    throw new TypeError('Tezcat S2 private authority requires a match scope and a server key');
  const plans = new WeakMap<TezcatS2PrivatePlan, PrivateState>();
  const opened = new Map<string, TezcatS2PrivatePlan>();
  const sign = (purpose: 'window' | 'checkpoint', value: string) =>
    hmacSha256Hex(serverSecret, JSON.stringify(['tezcat-s2-private-v2', matchScope, purpose, value]));
  const trust = (basis: Basis, choices = new Map<string, LockedChoice>()): TezcatS2PrivatePlan => {
    const handle = Object.freeze(Object.create(null)) as TezcatS2PrivatePlan;
    const planId = sign('window', stableBattleKey(basis));
    plans.set(handle, { basis, planId, choices });
    opened.set(planId, handle);
    return handle;
  };
  const currentBasis = (state: GameState, battle: TezcatS2TrustedBattle, basis: Basis): Basis | undefined => {
    const current = capture(state, battle);
    return current && stableBattleKey(current) === stableBattleKey(basis) ? current : undefined;
  };
  const readCheckpoint = (basis:Basis,checkpoint:TezcatS2PrivateCheckpoint,latestVersionFromTrustedStore:number) => {
    if (!int(latestVersionFromTrustedStore) || latestVersionFromTrustedStore < 0 ||
        checkpoint?.version !== latestVersionFromTrustedStore ||
        typeof checkpoint.payload !== 'string' || checkpoint.payload.length > 8192 ||
        typeof checkpoint.mac !== 'string' || !sameMac(checkpoint.mac, sign('checkpoint', checkpoint.payload))) return;
    let blob: { format: number; version: number; planId: string; choices: unknown[] };
    try { blob = JSON.parse(checkpoint.payload); } catch { return; }
    if (!blob || blob.format !== 2 || blob.version !== latestVersionFromTrustedStore ||
        blob.planId !== sign('window', stableBattleKey(basis)) ||
        !Array.isArray(blob.choices) || blob.choices.length !== blob.version) return;
    const choices = new Map<string, LockedChoice>();
    for (const row of blob.choices) {
      if (!Array.isArray(row) || row.length !== 3 || !int(row[1]) || !int(row[2])) return;
      const seat = basis.seats.find((p) => p.playerId === row[0]);
      if (!seat || choices.has(seat.playerId) || row[1] < 0 || row[1] > row[2] ||
        row[2] > basis.round) return;
      choices.set(seat.playerId, {x: row[1], maxAtSelection: row[2]});
    }
    return {planId:blob.planId,choices};
  };
  return {
    // Only the server can migrate choices: authenticate the old complete seat set,
    // retain the intersection, and bind a fresh ticket to the live participants.
    reconcile(state:GameState,previous:TezcatS2TrustedBattle,live:TezcatS2TrustedBattle,
              oldRevision:number,checkpoint:TezcatS2PrivateCheckpoint):TezcatS2PrivatePlan|undefined {
      const basis=capture(state,live);
      if(!basis||!int(oldRevision)||oldRevision<0||oldRevision>=basis.stateRevision||
        previous.abilityId!==live.abilityId||previous.resolutionId!==live.resolutionId||
        previous.battlefieldId!==live.battlefieldId||previous.sourceCardInstanceId!==live.sourceCardInstanceId||
        !previous.participantIds.length||new Set(previous.participantIds).size!==previous.participantIds.length)return;
      const oldSeats:SeatBasis[]=[];
      for(const id of previous.participantIds){
        const player=state.players.find(p=>p.id===id);
        if(!player||!int(player.seat))return;
        oldSeats.push({playerId:id,seat:player.seat,availableVp:0,maxX:0,deckInstanceIds:[]});
      }
      const start=basis.startingSeat;
      oldSeats.sort((x,y)=>Number(x.seat<start)-Number(y.seat<start)||x.seat-y.seat);
      const verified=readCheckpoint({...basis,seats:oldSeats,stateRevision:oldRevision},checkpoint,oldSeats.length);
      if(!verified)return;
      const carried=new Map([...verified.choices].filter(([id])=>live.participantIds.includes(id)));
      return trust(basis,carried);
    },
    open(state: GameState, trustedBattle: TezcatS2TrustedBattle): TezcatS2PrivatePlan | undefined {
      const basis = capture(state, trustedBattle);
      if (!basis) return;
      const existing = opened.get(sign('window', stableBattleKey(basis)));
      if (!existing) return trust(basis);
      plans.get(existing)!.basis = basis;
      return existing;
    },
    projectOwner(handle: TezcatS2PrivatePlan, authenticatedPlayerId: string): TezcatS2OwnerChoiceView | undefined {
      const secret = plans.get(handle);
      const seat = secret?.basis.seats.find((p) => p.playerId === authenticatedPlayerId);
      if (!secret || !seat) return;
      const choice = secret.choices.get(authenticatedPlayerId);
      return { planId: secret.planId, maxX: choice?.maxAtSelection ?? seat.maxX, chosenX: choice?.x ?? null };
    },
    submit(handle: TezcatS2PrivatePlan, state: GameState, trustedBattle: TezcatS2TrustedBattle,
           authenticatedPlayerId: string, expectedPlanId: string, x: number): TezcatS2ChoiceResult {
      const secret = plans.get(handle);
      if (!secret || !secret.basis.seats.some(p => p.playerId === authenticatedPlayerId))
        return { ok: false, reason: 'unavailable' };
      const live = currentBasis(state, trustedBattle, secret.basis);
      if (expectedPlanId !== secret.planId || !live) return { ok: false, reason: 'stale' };
      const seat = live.seats.find(p => p.playerId === authenticatedPlayerId)!;
      if (secret.choices.has(authenticatedPlayerId)) return { ok: false, reason: 'already_chosen' };
      if (!int(x) || x < 0 || x > seat.maxX) return { ok: false, reason: 'invalid_x' };
      secret.basis = live;
      secret.choices.set(authenticatedPlayerId, {x, maxAtSelection: seat.maxX});
      return { ok: true };
    },
    prepareSettlement(handle: TezcatS2PrivatePlan, state: GameState, trustedBattle: TezcatS2TrustedBattle):
      readonly TezcatS2ResolutionPlanRow[] | undefined {
      const secret = plans.get(handle);
      if (!secret || secret.choices.size !== secret.basis.seats.length) return;
      const live = currentBasis(state, trustedBattle, secret.basis);
      if (!live) return;
      return live.seats.map((p) => {
        const {x} = secret.choices.get(p.playerId)!;
        // Keep signed X unchanged; the authoritative live balance limits the payable amount.
        const debit = Math.min(x, p.availableVp);
        return { playerId: p.playerId, requestedVpDebit: x,
          deckTopInstanceIds: p.deckInstanceIds.slice(0, debit) };
      });
    },
    checkpointPrivate(handle: TezcatS2PrivatePlan): TezcatS2PrivateCheckpoint | undefined {
      const secret = plans.get(handle);
      if (!secret) return;
      const version = secret.choices.size;
      const payload = JSON.stringify({ format: 2, version, planId: secret.planId,
        choices: [...secret.choices].map(([id, choice]) => [id, choice.x, choice.maxAtSelection]) });
      return { payload, version, mac: sign('checkpoint', payload) };
    },
    restorePrivate(state: GameState, trustedBattle: TezcatS2TrustedBattle, checkpoint: TezcatS2PrivateCheckpoint,
                   latestVersionFromTrustedStore: number): TezcatS2PrivatePlan | undefined {
      const basis=capture(state,trustedBattle);
      const verified=basis&&readCheckpoint(basis,checkpoint,latestVersionFromTrustedStore);
      if(!basis||!verified)return;
      const {planId,choices}=verified;
      const active = opened.get(planId);
      if (active) {
        const secret = plans.get(active)!;
        if (secret.choices.size !== choices.size || ![...choices].every(([id, c]) => {
          const existing = secret.choices.get(id);
          return existing?.x === c.x && existing.maxAtSelection === c.maxAtSelection;
        })) return;
        secret.basis = basis;
        return active;
      }
      return trust(basis, choices);
    },
  };
}
