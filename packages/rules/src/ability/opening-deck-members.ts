import type { GameState } from '../schema/game';
import type { OpeningDeckMembership, OpeningDeckMembershipWitness } from './types';
import { doHasProcessedEvent } from '../do-incremental-capture';
import { sha256Hex } from './portable-sha256';

const ROOT = 'match-session-game-start' as const;
const DOMAIN = 'fd.opening-deck-membership.v1';
type Members = Record<string, string[]>;

function record(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
function keys(value: Record<string, unknown>, expected: readonly string[]): boolean {
  return Object.keys(value).length === expected.length &&
    expected.every(key => Object.prototype.hasOwnProperty.call(value, key));
}
function contentIdentity(value: unknown): value is OpeningDeckMembershipWitness['packIdentity'] {
  return record(value) && keys(value, ['packId','version','definitionHash']) &&
    typeof value.packId === 'string' && value.packId.length > 0 &&
    Number.isSafeInteger(value.version) && Number(value.version) > 0 &&
    typeof value.definitionHash === 'string' && /^[0-9a-f]{64}$/.test(value.definitionHash);
}
function memberRows(value: unknown): value is Members {
  if (!record(value)) return false;
  const seen = new Set<string>();
  for (const row of Object.values(value)) {
    if (!Array.isArray(row)) return false;
    let previous = '';
    // Reject sparse arrays, duplicates (also across seats) and noncanonical ordering.
    for (const id of row) {
      if (typeof id !== 'string' || id <= previous || seen.has(id)) return false;
      seen.add(id);
      previous = id;
    }
  }
  return true;
}

function identityRows(identity: OpeningDeckMembershipWitness['packIdentity']) {
  return [identity.packId, identity.version, identity.definitionHash];
}
function digest(members: Members, witness: Omit<OpeningDeckMembershipWitness,'digest'>): string {
  return sha256Hex(JSON.stringify([DOMAIN, witness.version, witness.roundNumber,
    witness.openingEventId, witness.gameId, identityRows(witness.packIdentity),
    Object.keys(members).sort().map(id => [id,members[id]])]));
}

/** Structure only: the existing state/replay HMAC or DO boundary owns authentication.
 * A digest is a consistency witness, never authority to import a client claim. */
export function isOpeningDeckMembershipShape(value: unknown): value is OpeningDeckMembership | undefined {
  if (value === undefined) return true;
  if (!record(value)) return false;
  if (value.status === 'pending') return keys(value,['status','version']) && value.version === 1;
  if (value.status !== 'finalized' || !keys(value,['status','membersByPlayer','witness']) ||
      !memberRows(value.membersByPlayer) || !record(value.witness)) return false;
  const w = value.witness;
  return keys(w,['version','roundNumber','openingEventId','gameId','packIdentity','digest']) &&
    w.version === 1 && w.roundNumber === 1 && w.openingEventId === ROOT &&
    typeof w.gameId === 'string' && w.gameId.length > 0 && contentIdentity(w.packIdentity) &&
    typeof w.digest === 'string' && /^[0-9a-f]{64}$/.test(w.digest);
}

/** Only the newly constructed canonical Session arms this state. A legacy missing
 * field is not an unfinished capture and must never be inferred from a midgame deck. */
export function armOpeningDeckMembership(state: GameState): void {
  const r = state.abilityRuntime;
  if (!r || r.openingDeckMembership !== undefined || state.round.roundNumber !== 1 ||
      !contentIdentity(r.pack.contentIdentity) || doHasProcessedEvent(r.processedEvents,ROOT))
    throw Error('Cannot arm opening deck membership outside native new-game setup');
  r.openingDeckMembership = {status:'pending',version:1};
}

/** MatchSession calls once at its real first draw cursor after mandatory choices.
 * The source is the actual physical ordinary deck + dealt hand, not a count,
 * template, deck order or projected card face. */
export function finalizeOpeningDeckMembership(state: GameState): void {
  const r = state.abilityRuntime;
  const ledger = r?.openingDeckMembership;
  if (!r || ledger === undefined || ledger.status === 'finalized') return; // legacy or already finalized
  const identity = r.pack.contentIdentity;
  const cursor = (state as GameState & {modeState?:Record<string,unknown>}).modeState?.roundOpening;
  if (!isOpeningDeckMembershipShape(ledger) || !contentIdentity(identity) ||
      state.round.roundNumber !== 1 || state.round.activePhase !== 'round_start' ||
      !record(cursor) || cursor.nextEvent !== 0 || cursor.drawCursor !== 0 ||
      !doHasProcessedEvent(r.processedEvents,ROOT) || r.pendingDecision || r.responseWindows.length || r.hostRequests.length)
    throw Error('Opening deck membership must finalize at the completed native opening');
  const membersByPlayer = Object.fromEntries(state.players.map(p => p.id).sort().map(id => [id,
    state.cards.filter(c => c.ownerPlayerId === id && c.controllerPlayerId === id &&
      (c.zone === 'deck' || c.zone === 'hand')).map(c => c.instanceId).sort()]));
  if (!memberRows(membersByPlayer) || Object.values(membersByPlayer).every(ids => ids.length === 0))
    throw Error('Invalid opening physical deck membership');
  const root = {version:1,roundNumber:1,openingEventId:ROOT,gameId:state.id,
    packIdentity:{...identity}} as const;
  r.openingDeckMembership = {status:'finalized',membersByPlayer,
    witness:{...root,digest:digest(membersByPlayer,root)}};
}

/** A read-only reference/integrity check, in addition to signed state authentication.
 * Current ownership/zone/definition may legitimately change after the opening;
 * the witness records original physical membership, not a live card-face claim. */
export function validateOpeningDeckMembership(state: GameState, unfinishedOpening = false): boolean {
  const r = state.abilityRuntime;
  const ledger = r?.openingDeckMembership;
  if (ledger === undefined) return true; // legacy: still no membership read authority
  if (!r || !isOpeningDeckMembershipShape(ledger) || !contentIdentity(r.pack.contentIdentity) ||
      !doHasProcessedEvent(r.processedEvents,ROOT)) return false;
  if (ledger.status === 'pending') return unfinishedOpening && state.round.roundNumber === 1 &&
    state.round.activePhase === 'round_start';
  if (unfinishedOpening) return false;
  const {membersByPlayer,witness} = ledger;
  const ownerIds = state.players.map(p => p.id).sort();
  const memberOwnerIds = Object.keys(membersByPlayer).sort();
  if (ownerIds.length !== memberOwnerIds.length || ownerIds.some((id,i) => id !== memberOwnerIds[i]) ||
      Object.values(membersByPlayer).every(ids => ids.length === 0) ||
      witness.gameId !== state.id ||
      identityRows(witness.packIdentity).some((part,i) => part !== identityRows(r.pack.contentIdentity!)[i])) return false;
  const physical = new Set(state.cards.map(c => c.instanceId));
  if (!Object.values(membersByPlayer).every(row => row.every(id => physical.has(id)))) return false;
  return digest(membersByPlayer,witness) === witness.digest;
}

/** The internal deck-search query intersects the original membership with the
 * actor's current, controlled physical deck/discard. No draw order or foreign
 * candidate is exposed; missing/unfinished legacy evidence returns no candidates. */
export function selectableOpeningDeckMembers(state: GameState, actorId: string): string[] {
  const ledger = state.abilityRuntime?.openingDeckMembership;
  if (ledger?.status !== 'finalized' || !validateOpeningDeckMembership(state) ||
      !Object.prototype.hasOwnProperty.call(ledger.membersByPlayer,actorId)) return [];
  const selectable = new Set(state.cards.filter(c => c.ownerPlayerId === actorId && c.controllerPlayerId === actorId &&
    (c.zone === 'deck' || c.zone === 'discard')).map(c => c.instanceId));
  return ledger.membersByPlayer[actorId]!.filter(id => selectable.has(id));
}

/** Canonical native starter member identity. Shared by construction, restore
 * and the historical read; do not infer definition from a mutable instance. */
export function nativeStarterDeckMemberId(playerId:string,definitionId:string,copy:number):string {
  return `${playerId}-${definitionId}-${copy}`;
}
export function nativeStarterDeckMembers(state:GameState,playerId:string,servantId:string):Record<string,string>|undefined {
  const pack=state.abilityRuntime?.pack as import('./executable-card-pack').ExecutableCardPack|undefined;
  const deck=pack?.decks?.[servantId];
  if(!pack?.contentIdentity||pack.schemaVersion!=='fd-executable-card-pack-v1'||pack.characters?.[servantId]?.kind!=='servant'||
      !Array.isArray(deck)||!deck.length||deck.some(id=>typeof id!=='string'||!pack.cards[id])) return;
  const copies=new Map<string,number>(), members:Record<string,string>=Object.create(null);
  for(const def of deck) {
    const copy=(copies.get(def)??0)+1; copies.set(def,copy);
    members[nativeStarterDeckMemberId(playerId,def,copy)]=def;
  }
  return members;
}
 /** Match one exact canonical starter ID template against the signed historical
 * member row. This proves the ID pattern only, not original printed identity
 * when a different role rewrites a member at opening. Consumers that count
 * printed definitions must separately validate the actual opening composition. */
export function matchOpeningNativeStarterTemplate(state:GameState,playerId:string):readonly string[]|undefined {
  const r=state.abilityRuntime, ledger=r?.openingDeckMembership;
  if(ledger?.status!=='finalized'||!validateOpeningDeckMembership(state)) return;
  const rows=ledger.membersByPlayer[playerId];
  const pack=r!.pack as import('./executable-card-pack').ExecutableCardPack;
  if(!rows?.length||!pack.decks) return;
  let result:string[]|undefined;
  for(const servantId of Object.keys(pack.decks)) {
    const native=nativeStarterDeckMembers(state,playerId,servantId);
    if(!native) continue;
    const ids=Object.keys(native).sort();
    if(ids.length!==rows.length||ids.some((id,index)=>id!==rows[index])) continue;
    const defs=ids.map(id=>native[id]!);
    // Different servants can share precisely the same native composition.
    if(result!==undefined&&defs.some((def,index)=>def!==result![index])) return;
    result=defs;
  }
  return result;
}
