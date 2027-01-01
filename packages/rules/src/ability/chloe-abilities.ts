import { currentMoriartyNativeDeclaration,liveMoriartyNativeCopy } from './moriarty-abilities';
import { isActiveCardSource, physicalCardFaceStateMatches } from '../core/card-source-state';
import { getEnabledLocations } from '../core/map-engine';
import type { CardInstance } from '../schema/card';
import type { GameState } from '../schema/game';
import { committedFaceUpAttackPlayIndex, hasFaceUpAttackPlayEventFact } from './attack-entry-facts';
import { appendProcessedKey, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import { sameColorTokenAttribute } from './color-token';
import { isHistoricalServantSource } from './servant-source-provenance';
import { hasNativeRoundAttemptMarker, nativeRoundAttempt, setNativeRoundAttemptMarker, validNativeRoleAttemptMarkersForRestore } from './round-attempt-event';
import { groupLocation } from './moon-merge';
import { workshopActive, workshopSource } from './taiga-stamps';
import type { AbilityEvent, EffectContext, PendingDecision, RuleNode } from './types';

export type ChloePrintedPowerReader = (state: GameState, card: CardInstance) => number | undefined;

export const CHLOE = 'servant.chloe';
export const CHLOE_S1 = `${CHLOE}.skill.sc-chloe-1`;
export const CHLOE_S2 = `${CHLOE}.skill.sc-chloe-2`;
export const CHLOE_S3 = `${CHLOE}.skill.sc-chloe-3`;

export const CHLOE_UBW_ABILITY = 'sc-chloe-1.ubw-exchange';
export const CHLOE_UBW_EFFECT = 'chloe_ubw_exchange';
export const CHLOE_UBW_CLOSE_TARGET = 'chloe_ubw_close_target';
export const CHLOE_UBW_PLAY_TARGET = 'chloe-ubw-play';
export const CHLOE_UBW_PLAY_SPEC = { sourceZones: ['hand', 'deck'], max: 2 } as const;

export const CHLOE_PROJECTION_ABILITY = 'sc-chloe-2.projection-magic';
export const CHLOE_PROJECTION_EFFECT = 'chloe_projection_magic';

export const CHLOE_PASSIVE_PLAY_ABILITY = 'sc-chloe-3.passive-play';
export const CHLOE_PASSIVE_PLAY_EFFECT = 'chloe_passive_play';
export const CHLOE_PASSIVE_PLAY_TARGET = 'chloe_passive_play_card';

export const CHLOE_CRANE_WING_ABILITY = 'sc-chloe-3.crane-wing';
export const CHLOE_CRANE_WING_EFFECT = 'chloe_crane_wing';
export const CHLOE_CRANE_WING_SCHEDULED_EVENT = 'chloe_crane_wing_scheduled';
export const CHLOE_CRANE_WING_JOINED_EVENT = 'chloe_crane_wing_joined';

export function chloeProjectionMagicKey(playerId: string): string {
  return `chloe-projection-magic:${playerId}`;
}

export function hasChloeProjectionMagicActive(state: GameState, playerId: string): boolean {
  return state.abilityRuntime?.abilityUsage[chloeProjectionMagicKey(playerId)] === state.round.roundNumber||
    !!currentMoriartyNativeDeclaration(state,undefined,playerId,CHLOE_PROJECTION_ABILITY);
}

export function chloeCraneWingDueKey(sourceCardId: string, playerId: string): string {
  return `chloe-crane-wing-due:${sourceCardId}:${playerId}`;
}

export function chloeCraneWingPlayedAtBattlefieldKey(sourceCardId: string, playerId: string): string {
  return `chloe-crane-wing-battlefield-play:${sourceCardId}:${playerId}`;
}

// A bare old marker never identifies the post-Nursery play location. Store
// the exact event/site witness only from the actual accepted face-up callback.
const CRANE_PLAY_PROOF='chloe-crane-wing-attempt-play:';
type CranePlayProof=[number,number,string,string,string,number,string,string,string|null,number];
function craneProofKey(row:CranePlayProof):string{return CRANE_PLAY_PROOF+JSON.stringify(row);}
function validCraneBattlefield(s:GameState,row:CranePlayProof):boolean {
  const [, , , , , ,location,field,taiga]=row;
  const enabled=getEnabledLocations(s.map,s.locationConfig);
  const actual=enabled.find(l=>l.id===location),destination=enabled.find(l=>l.id===field);
  if(!actual||!destination)return false;
  // Match the historical canonical direction of groupLocation, independent
  // of whether Moon Merge is still active now.
  if(location!==field&&!(location==='moon_holy_grail'&&destination.tags.includes('battlefield')||
    field==='moon_holy_grail'&&!actual.tags.includes('battlefield')))return false;
  if(destination.tags.includes('battlefield'))return taiga===null;
  if(field!=='magic_workshop'||typeof taiga!=='string')return false;
  const c=s.cards.find(c=>c.instanceId===taiga);
  return !!c&&c.definitionId==='master.taiga.skill.ascension'&&
    s.abilityRuntime?.pack.cards[c.definitionId]?.abilities.some(a=>workshopSource(c.definitionId,a))===true;
}
export function recordChloeCraneWingBattlefieldPlay(s:GameState,event:AbilityEvent):void {
  const r=s.abilityRuntime,src=s.cards.find(c=>c.instanceId===event.sourceCardId),actor=event.playerId;
  if(!r||!src||!actor||src.definitionId!==CHLOE_S3||!hasChloeSourceIdentity(s,src,actor))return;
  const base=chloeCraneWingPlayedAtBattlefieldKey(src.instanceId,actor),attempt=nativeRoundAttempt(s);
  if(!attempt){setNativeRoundAttemptMarker(s,base);return;}
  if(!/^play-[1-9][0-9]*$/.test(event.id)||!hasFaceUpAttackPlayEventFact(event,src.instanceId,actor,'servant_skill'))return;
  const index=committedFaceUpAttackPlayIndex(s,src,actor),location=s.players.find(p=>p.id===actor)?.locationId;
  if(index===undefined||!location||hasNativeRoundAttemptMarker(s,base))return;
  const field=groupLocation(s,location);
  const taiga=s.map.locations.find(l=>l.id===field)?.tags.includes('battlefield')?null:
    workshopActive(s,field)?s.cards.find(c=>c.definitionId==='master.taiga.skill.ascension'&&
      c.ownerPlayerId===c.controllerPlayerId&&(c.zone==='attack_area'||c.zone==='field')&&
      s.players.some(p=>p.status==='active'&&p.id===c.controllerPlayerId&&p.masterCardId==='master.taiga')&&
      isActiveCardSource(s,c.instanceId)&&physicalCardFaceStateMatches(s,c.instanceId,false)&&
      r.pack.cards[c.definitionId]?.abilities.some(a=>workshopSource(c.definitionId,a)))?.instanceId:undefined;
  if(taiga===undefined)return;
  const row:CranePlayProof=[s.round.roundNumber,attempt,src.instanceId,actor,event.id,index,location,field,taiga,r.events.length];
  if(!validCraneBattlefield(s,row))return;
  appendProcessedKey(r.processedEvents,craneProofKey(row));
  setNativeRoundAttemptMarker(s,base);
}

function craneCurrentProofs(s:GameState):Map<string,CranePlayProof>|undefined {
  const r=s.abilityRuntime,found=new Map<string,CranePlayProof>();if(!r)return found;
  const all=new Set<string>(),playIds=new Set<string>();
  for(const key of processedKeysWithPrefix(r.processedEvents,CRANE_PLAY_PROOF)){
    try{
      const row:unknown=JSON.parse(key.slice(CRANE_PLAY_PROOF.length));
      if(!Array.isArray(row)||row.length!==10)return;
      const [round,attempt,source,actor,eventId,index,location,field,taiga,historyIndex]=row;
      if(!Number.isSafeInteger(round)||round<1||round>s.round.roundNumber||
        !Number.isSafeInteger(attempt)||attempt<1||attempt>nativeRoundAttempt(s,round)||
        typeof source!=='string'||typeof actor!=='string'||typeof eventId!=='string'||!/^play-[1-9][0-9]*$/.test(eventId)||
        !Number.isSafeInteger(index)||index<0||!Number.isSafeInteger(historyIndex)||historyIndex<0||historyIndex>r.events.length||nativeRoundAttempt(s,round,historyIndex)!==attempt||typeof location!=='string'||typeof field!=='string'||
        taiga!==null&&typeof taiga!=='string'||key!==craneProofKey(row as CranePlayProof)||
        !doHasProcessedEvent(r.processedEvents,eventId)||!validCraneBattlefield(s,row as CranePlayProof))return;
      const c=s.cards.find(c=>c.instanceId===source&&c.definitionId===CHLOE_S3);
      if(!c||!isHistoricalServantSource(s,source,CHLOE_S3,actor,round,historyIndex,CHLOE,[CHLOE_S1,CHLOE_S2,CHLOE_S3]))return;
      const full=JSON.stringify([round,attempt,source,actor]);
      if(all.has(full)||playIds.has(eventId))return;all.add(full);playIds.add(eventId);
      const base=chloeCraneWingPlayedAtBattlefieldKey(source,actor);
      if(round===s.round.roundNumber&&attempt===nativeRoundAttempt(s)){
        if(committedFaceUpAttackPlayIndex(s,c,actor,index)===undefined||
          !hasNativeRoundAttemptMarker(s,base))return;
        found.set(base,row as CranePlayProof);
      }
    }catch{return;}
  }
  return found;
}
export function validChloeAttemptMarkersForRestore(s:GameState):boolean {
  const proofs=craneCurrentProofs(s);if(!proofs)return false;
  return validNativeRoleAttemptMarkersForRestore(s,'chloe-crane-wing-battlefield-play:',CHLOE_S3,chloeCraneWingPlayedAtBattlefieldKey,
    (source,actor)=>proofs.has(chloeCraneWingPlayedAtBattlefieldKey(source,actor)));
}

export function chloeUbwUsedRoundKey(sourceCardId: string, playerId: string): string {
  return `chloe-ubw-used:${sourceCardId}:${playerId}`;
}

export function chloeUbwClosedPowerKey(sourceCardId: string, closedCardId: string, round: number): string {
  return `chloe-ubw-closed-power:${sourceCardId}:${closedCardId}:r${round}`;
}

export function isNativeChloeS1Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
): boolean {
  if (abilityId !== CHLOE_UBW_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    src.definitionId === CHLOE_S1 &&
    src.ownerPlayerId === controllerId &&
    src.controllerPlayerId === controllerId &&
    hasChloeSourceIdentity(state, src, controllerId) &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId),
  );
}

/** Validate the real source identity independently of the live activity gate. */
export function hasChloeSourceIdentity(state: GameState, src: CardInstance, actor: string): boolean {
  const r = state.abilityRuntime;
  return !!r && isHistoricalServantSource(state, src.instanceId, src.definitionId, actor,
    state.round.roundNumber, r.events.length, CHLOE, [CHLOE_S1, CHLOE_S2, CHLOE_S3]);
}
export function isNativeChloeS2Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
): boolean {
  if (abilityId !== CHLOE_PROJECTION_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    src.definitionId === CHLOE_S2 &&
    src.ownerPlayerId === controllerId &&
    src.controllerPlayerId === controllerId &&
    hasChloeSourceIdentity(state, src, controllerId) &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId),
  );
}

export function isChloeS2AbilitySource(s:GameState,sourceId:string,actor:string,abilityId:string,suppressed?:(s:GameState,id:string)=>boolean):boolean {
  return isNativeChloeS2Source(s,sourceId,actor,abilityId)||
    !!liveMoriartyNativeCopy(s,sourceId,actor,CHLOE_S2,abilityId,suppressed);
}

export function isNativeChloeS3PassiveSource(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
): boolean {
  if (abilityId !== CHLOE_PASSIVE_PLAY_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    src.definitionId === CHLOE_S3 &&
    src.ownerPlayerId === controllerId &&
    src.controllerPlayerId === controllerId &&
    hasChloeSourceIdentity(state, src, controllerId) &&
    (src.zone === 'skill' || (['attack_area', 'field'].includes(src.zone) && isActiveCardSource(state, sourceCardId))),
  );
}

export function isNativeChloeS3CraneWingSource(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
): boolean {
  if (abilityId !== CHLOE_CRANE_WING_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  const r = state.abilityRuntime;
  return Boolean(
    r &&
    src &&
    src.definitionId === CHLOE_S3 &&
    src.ownerPlayerId === controllerId &&
    src.controllerPlayerId === controllerId &&
    hasChloeSourceIdentity(state, src, controllerId) &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId) &&
    committedFaceUpAttackPlayIndex(state, src, controllerId) !== undefined &&
    hasNativeRoundAttemptMarker(state,chloeCraneWingPlayedAtBattlefieldKey(sourceCardId,controllerId))&&
    (!nativeRoundAttempt(state)||craneCurrentProofs(state)?.has(chloeCraneWingPlayedAtBattlefieldKey(sourceCardId,controllerId))),
  );
}

/** Active attacks controlled by controllerId eligible to be closed by Chloe S1 UBW (unified printed-power reader). */
export function chloeUbwCloseCandidates(
  state: GameState,
  controllerId: string,
  sourceCardId: string,
  canClose: (instanceId: string) => boolean,
  printedPower?: ChloePrintedPowerReader,
  isAttackCard?: (cardInstanceId: string) => boolean,
): string[] {
  const pack = state.abilityRuntime?.pack;
  if (!pack) return [];
  return state.cards
    .filter(c => {
      if (c.instanceId === sourceCardId) return false;
      if (c.controllerPlayerId !== controllerId) return false;
      if (c.zone !== 'attack_area' && !(c.zone === 'field' && (isAttackCard ? isAttackCard(c.instanceId) : true))) return false;
      if (!isActiveCardSource(state, c.instanceId)) return false;
      if (!canClose(c.instanceId)) return false;
      const bp = printedPower
        ? printedPower(state, c)
        : (() => {
            const raw = pack.cards[c.definitionId]?.cardFace?.basePower;
            return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
          })();
      return typeof bp === 'number' && Number.isFinite(bp);
    })
    .map(c => c.instanceId)
    .sort();
}

/** Cards in controller's hand or deck whose printed basePower equals targetBasePower (unified printed-power reader). */
export function chloeUbwMatchingPlayCandidates(
  state: GameState,
  controllerId: string,
  targetBasePower: number,
  printedPower?: ChloePrintedPowerReader,
  canPlayCard?: (state: GameState, controllerId: string, cardInstanceId: string) => boolean,
): string[] {
  const pack = state.abilityRuntime?.pack;
  if (!pack) return [];
  return state.cards
    .filter(c => {
      if (c.ownerPlayerId !== controllerId) return false;
      if (!CHLOE_UBW_PLAY_SPEC.sourceZones.some(zone => zone === c.zone)) return false;
      const bp = printedPower
        ? printedPower(state, c)
        : (() => {
            const raw = pack.cards[c.definitionId]?.cardFace?.basePower;
            return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
          })();
      return typeof bp === 'number' && Number.isFinite(bp) && bp === targetBasePower &&
        (!canPlayCard || canPlayCard(state, controllerId, c.instanceId));
    })
    .map(c => c.instanceId)
    .sort();
}

export function buildChloeUbwPlayDecision(
  state: GameState,
  ctx: EffectContext,
  id: string,
  targetBasePower: number,
  closedCardId: string,
  printedPower?: ChloePrintedPowerReader,
  canPlayCard?: (state: GameState, controllerId: string, cardInstanceId: string) => boolean,
): PendingDecision {
  const candidates = chloeUbwMatchingPlayCandidates(state, ctx.controllerId, targetBasePower, printedPower, canPlayCard);
  const max = Math.min(CHLOE_UBW_PLAY_SPEC.max, candidates.length);
  const target: RuleNode = {
    id: CHLOE_UBW_PLAY_TARGET,
    type: 'card_instance',
    selection: 'choose',
    count: { min: 0, max },
    targetBasePower,
    closedCardId,
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates,
    min: 0,
    max,
    context: {
      ...ctx,
      selections: { ...ctx.selections, chloeUbwClosedCard: [closedCardId] },
    },
    remainingEffects: [],
  };
}

export function validChloeUbwPlayDecision(
  state: GameState,
  decision: PendingDecision,
  printedPower?: ChloePrintedPowerReader,
  canPlayCard?: (state: GameState, controllerId: string, cardInstanceId: string) => boolean,
): boolean {
  if (state.round.activePhase !== 'action') return false;
  if (decision.controllerId !== decision.context.controllerId) return false;
  if (decision.remainingEffects.length !== 0) return false;
  const targetBasePower = typeof decision.target.targetBasePower === 'number'
    ? decision.target.targetBasePower
    : undefined;
  const closedCardId = typeof decision.target.closedCardId === 'string'
    ? decision.target.closedCardId
    : decision.context.selections.chloeUbwClosedCard?.[0];
  if (targetBasePower === undefined || !Number.isFinite(targetBasePower) || !closedCardId) return false;
  if (!isNativeChloeS1Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId)) {
    return false;
  }
  const r = state.abilityRuntime;
  if (!r || r.abilityUsage[chloeUbwUsedRoundKey(decision.context.sourceCardId, decision.controllerId)] !== state.round.roundNumber) {
    return false;
  }
  const closedCard = state.cards.find(c => c.instanceId === closedCardId);
  if (!closedCard || closedCard.controllerPlayerId !== decision.controllerId || isActiveCardSource(state, closedCard.instanceId)) {
    return false;
  }
  // Authoritative pre-close printed-power witness recorded by CHLOE_UBW_EFFECT before closing.
  const witnessedPower = r.abilityUsage[chloeUbwClosedPowerKey(decision.context.sourceCardId, closedCardId, state.round.roundNumber)];
  if (typeof witnessedPower !== 'number' || !Number.isFinite(witnessedPower) || witnessedPower !== targetBasePower) {
    return false;
  }
  // Defense-in-depth: if closed card has a fixed numeric basePower, it must also match targetBasePower.
  const rawClosedPower = r.pack.cards[closedCard.definitionId]?.cardFace?.basePower;
  if (typeof rawClosedPower === 'number' && Number.isFinite(rawClosedPower) && rawClosedPower !== targetBasePower) {
    return false;
  }
  const expected = chloeUbwMatchingPlayCandidates(state, decision.controllerId, targetBasePower, printedPower, canPlayCard);
  const matches = (list: readonly string[]) =>
    decision.max === Math.min(CHLOE_UBW_PLAY_SPEC.max, list.length) &&
    decision.candidates.length === list.length &&
    decision.candidates.every((id, idx) => id === list[idx]);
  if (decision.min !== 0) return false;
  if (matches(expected)) return true;
  if (!canPlayCard) return false;
  const legacyExpected = chloeUbwMatchingPlayCandidates(state, decision.controllerId, targetBasePower, printedPower);
  return matches(legacyExpected);
}

/**
 * Counts active attacks controlled by controllerId that share NO effective attribute
 * with any other active attack controlled by controllerId (Hokusai color-token aware).
 */
export function chloeUniqueAttributeAttackCount(
  state: GameState,
  controllerId: string,
  effectiveAttributes: (cardInstanceId: string) => readonly string[],
  isAttackCard?: (cardInstanceId: string) => boolean,
): number {
  const attacks = state.cards.filter(
    c =>
      c.controllerPlayerId === controllerId &&
      (c.zone === 'attack_area' || (c.zone === 'field' && (isAttackCard ? isAttackCard(c.instanceId) : true))) &&
      isActiveCardSource(state, c.instanceId),
  );
  if (attacks.length === 0) return 0;
  const attrSets = attacks.map(c => effectiveAttributes(c.instanceId));
  let uniqueCount = 0;
  for (let i = 0; i < attacks.length; i += 1) {
    const attrsA = attrSets[i]!;
    let sharesAny = false;
    for (let j = 0; j < attacks.length; j += 1) {
      if (i === j) continue;
      const attrsB = attrSets[j]!;
      if (attrsA.some(a => attrsB.some(b => sameColorTokenAttribute(a, b)))) {
        sharesAny = true;
        break;
      }
    }
    if (!sharesAny) uniqueCount += 1;
  }
  return uniqueCount;
}

/** Sum of printed basePower of all active attacks controlled by controllerId (unified printed-power reader). */
export function chloeActiveAttackPrintedPowerSum(
  state: GameState,
  controllerId: string,
  isAttackCard?: (cardInstanceId: string) => boolean,
  printedPower?: ChloePrintedPowerReader,
): number {
  const pack = state.abilityRuntime?.pack;
  if (!pack) return 0;
  let sum = 0;
  for (const c of state.cards) {
    if (c.controllerPlayerId !== controllerId) continue;
    if (c.zone !== 'attack_area' && !(c.zone === 'field' && (isAttackCard ? isAttackCard(c.instanceId) : true))) continue;
    if (!isActiveCardSource(state, c.instanceId)) continue;
    const bp = printedPower
      ? printedPower(state, c)
      : (() => {
          const raw = pack.cards[c.definitionId]?.cardFace?.basePower;
          return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
        })();
    if (typeof bp === 'number' && Number.isFinite(bp)) {
      sum += bp;
    }
  }
  return sum;
}
