import { currentMoriartyProphecyOffer,currentMoriartyBlessedHeroPick,currentMoriartyNativeDeclaration,liveMoriartyNativeCopy,MORIARTY_S3 } from './moriarty-abilities';
import {isHistoricalServantSource} from './servant-source-provenance';
import { isActiveCardSource } from '../core/card-source-state';
import { doHasProcessedEvent } from '../do-incremental-capture';
import type { CardInstance } from '../schema/card';
import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import { alicePhantom } from './alice-play-and-loss';
import { committedFaceUpAttackPlayIndex } from './attack-entry-facts';
import { cardMatchesSourceAttribute } from './color-token';
import { groupedAt } from './moon-merge';
import { hasNativeRoundAttemptMarker, nativeRoundAttempt, validNativeRoleAttemptMarkersForRestore } from './round-attempt-event';
import type { EffectContext, PendingDecision, ResponseWindow, RuleNode } from './types';

export const ARJUNA = 'servant.arjuna';
export const ARJUNA_S1 = `${ARJUNA}.skill.sc-arjuna-1`;
export const ARJUNA_S2 = `${ARJUNA}.skill.sc-arjuna-2`;
export const ARJUNA_S3 = `${ARJUNA}.skill.sc-arjuna-3`;
const ARJUNA_SLOTS=[ARJUNA_S1,ARJUNA_S2,ARJUNA_S3];
export function isHistoricalArjunaSource(s:GameState,sourceId:string,definitionId:string,actor:string,round:number,beforeIndex:number):boolean {
  return isHistoricalServantSource(s,sourceId,definitionId,actor,round,beforeIndex,ARJUNA,ARJUNA_SLOTS);
}
function hasCurrentArjunaSource(s:GameState,src:CardInstance,controllerId:string,definitionId:string):boolean {
  const r=s.abilityRuntime;
  return !!r&&src.definitionId===definitionId&&src.ownerPlayerId===controllerId&&src.controllerPlayerId===controllerId&&
    isHistoricalArjunaSource(s,src.instanceId,definitionId,controllerId,s.round.roundNumber,r.events.length);
}

export const ARJUNA_BLESSED_HERO_ABILITY = 'sc-arjuna-1.blessed-hero';
export const ARJUNA_BLESSED_HERO_EFFECT = 'arjuna_blessed_hero';
export const ARJUNA_BLESSED_HERO_TARGET = 'arjuna_basic_card';
export const ARJUNA_BLESSED_HERO_PLAY_TARGET = 'arjuna-blessed-hero-play';

export const ARJUNA_PROPHECY_ABILITY = 'sc-arjuna-2.prophecy-shot';
export const ARJUNA_PROPHECY_EFFECT = 'arjuna_prophecy_shot';
export const ARJUNA_PROPHECY_DISCARD_TARGET = 'arjuna-prophecy-discard';
export const ARJUNA_PROPHECY_WINDOW = 'arjuna_prophecy_defeat';

export function arjunaProphecyWindowId(sourceCardId: string, eventId: string): string {
  return `arjuna-prophecy-window:${sourceCardId}:${eventId}`;
}

export const ARJUNA_JUDGMENT_ABILITY = 'sc-arjuna-3.judgment';
export const ARJUNA_JUDGMENT_EFFECT = 'arjuna_judgment';

export const ARJUNA_PROPHECY_DEFEAT_EVENT = 'arjuna_prophecy_defeat';
export const ARJUNA_JUDGMENT_DEFEAT_EVENT = 'arjuna_judgment_defeat';

/** Exact passive S1 identity, including a genuine replacement, while in skill zone. */
export function isNativeArjunaS1Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
): boolean {
  if (abilityId !== ARJUNA_BLESSED_HERO_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    hasCurrentArjunaSource(state, src, controllerId, ARJUNA_S1) &&
    src.zone === 'skill',
  );
}

/** Exact authenticated S2 source, active in attack_area/field. */
export function isNativeArjunaS2Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
): boolean {
  if (abilityId !== ARJUNA_PROPHECY_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    hasCurrentArjunaSource(state, src, controllerId, ARJUNA_S2) &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId),
  );
}

export function isArjunaS2AbilitySource(s:GameState,sourceId:string,actor:string,abilityId:string,suppressed?:(s:GameState,id:string)=>boolean):boolean {
  return isNativeArjunaS2Source(s,sourceId,actor,abilityId)||
    !!liveMoriartyNativeCopy(s,sourceId,actor,ARJUNA_S2,abilityId,suppressed);
}
/** Exact authenticated S3 source, active in attack_area/field. */
export function isNativeArjunaS3Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
): boolean {
  if (abilityId !== ARJUNA_JUDGMENT_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    hasCurrentArjunaSource(state, src, controllerId, ARJUNA_S3) &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId),
  );
}

export function isArjunaS1AbilitySource(s:GameState,sourceId:string,actor:string,abilityId:string,suppressed?:(s:GameState,id:string)=>boolean):boolean {
  return isNativeArjunaS1Source(s,sourceId,actor,abilityId) ||
    !!liveMoriartyNativeCopy(s,sourceId,actor,ARJUNA_S1,abilityId,suppressed);
}
export function isArjunaS3AbilitySource(s:GameState,sourceId:string,actor:string,abilityId:string,suppressed?:(s:GameState,id:string)=>boolean):boolean {
  return isNativeArjunaS3Source(s,sourceId,actor,abilityId) ||
    !!liveMoriartyNativeCopy(s,sourceId,actor,ARJUNA_S3,abilityId,suppressed);
}

/** Basic cards in controller's deck or discard eligible for S1 Blessed Hero. */
export function arjunaBasicCardCandidates(state: GameState, controllerId: string): string[] {
  const pack = state.abilityRuntime?.pack;
  if (!pack) return [];
  return state.cards
    .filter(c =>
      c.ownerPlayerId === controllerId &&
      (c.zone === 'deck' || c.zone === 'discard') &&
      pack.cards[c.definitionId]?.cardType === 'basic_attack',
    )
    .map(c => c.instanceId)
    .sort();
}

/** Sum of printed basePower of all cards currently in controller's hand (via unified printed-power reader; uninitialized X = 0). */
export function arjunaHandPrintedPowerSum(
  state: GameState,
  playerId: string,
  printedPower?: (state: GameState, card: CardInstance) => number | undefined,
): { count: number; sum: number } {
  const pack = state.abilityRuntime?.pack;
  if (!pack) return { count: 0, sum: 0 };
  let count = 0;
  let sum = 0;
  for (const c of state.cards) {
    if (c.ownerPlayerId !== playerId || c.zone !== 'hand') continue;
    count += 1;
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
  return { count, sum };
}

export function arjunaProphecyArmedKey(sourceCardId: string, controllerId: string): string {
  return `arjuna-prophecy:${sourceCardId}:${controllerId}`;
}

function hasCurrentProphecyDeclaration(state:GameState,sourceId:string,actor:string):boolean {
  const r=state.abilityRuntime,round=state.round.roundNumber;
  const d=r?.pendingDecision;
  const guard=r?.pendingCurseGuardResume?.context;
  return !!r&&isHistoricalArjunaSource(state,sourceId,ARJUNA_S2,actor,round,r.events.length)&&
    r.usedAbilities[sourceId+':'+ARJUNA_PROPHECY_ABILITY]===round&&
    r.abilityUsage[`phase_action:${round}:${sourceId}:${ARJUNA_PROPHECY_ABILITY}`]===1&&
    !(d?.target.id===ARJUNA_PROPHECY_DISCARD_TARGET&&d.context.sourceCardId===sourceId&&d.controllerId===actor)&&
    !(guard?.abilityId===ARJUNA_PROPHECY_ABILITY&&guard.sourceCardId===sourceId&&guard.controllerId===actor);
}
function legacyArjunaProphecyMarker(state:GameState,sourceId:string,actor:string):boolean {
  return state.abilityRuntime?.abilityUsage[arjunaProphecyArmedKey(sourceId,actor)]===state.round.roundNumber;
}
export function isArjunaProphecyArmed(state: GameState, sourceCardId: string, controllerId: string): boolean {
  const copy=liveMoriartyNativeCopy(state,sourceCardId,controllerId,ARJUNA_S2,ARJUNA_PROPHECY_ABILITY);
  if(copy)return !!currentMoriartyNativeDeclaration(state,sourceCardId,controllerId,ARJUNA_PROPHECY_ABILITY,copy.receiptId)&&
    !state.abilityRuntime!.events.some(e=>e.type===ARJUNA_PROPHECY_DEFEAT_EVENT&&e.sourceCardId===sourceCardId&&
      e.playerId===controllerId&&e.details?.copyReceiptId===copy.receiptId);
  if(state.cards.some(c=>c.instanceId===sourceCardId&&c.definitionId===MORIARTY_S3))return false;
  return hasNativeRoundAttemptMarker(state,arjunaProphecyArmedKey(sourceCardId,controllerId))||
    (nativeRoundAttempt(state)>0&&legacyArjunaProphecyMarker(state,sourceCardId,controllerId)&&
      hasCurrentProphecyDeclaration(state,sourceCardId,controllerId));
}
export function validArjunaAttemptMarkersForRestore(s:GameState):boolean {
  return validNativeRoleAttemptMarkersForRestore(s,'arjuna-prophecy:',ARJUNA_S2,arjunaProphecyArmedKey,
    (source,actor)=>hasCurrentProphecyDeclaration(s,source,actor));
}

/** Enumerate committed physical sources rather than deriving a native ID from the current owner. */
export function arjunaArmedSources(s:GameState,actor:string,legacyRestore=false,suppressed?:(s:GameState,id:string)=>boolean):CardInstance[] {
  return s.cards.filter(c=>c.definitionId===ARJUNA_S2&&(isArjunaProphecyArmed(s,c.instanceId,actor)||
    legacyRestore&&legacyArjunaProphecyMarker(s,c.instanceId,actor))&&hasCurrentArjunaSource(s,c,actor,ARJUNA_S2)||
    c.definitionId===MORIARTY_S3&&!!liveMoriartyNativeCopy(s,c.instanceId,actor,ARJUNA_S2,ARJUNA_PROPHECY_ABILITY,suppressed)&&isArjunaProphecyArmed(s,c.instanceId,actor));
}

/** Builds optional follow-up decision for S1 Blessed Hero: pay 2 extra mana + card cost to play picked card, or keep in hand. */
export function buildArjunaBlessedHeroPlayDecision(
  ctx: EffectContext,
  id: string,
  pickedCardId: string,
): PendingDecision {
  const target: RuleNode = {
    id: ARJUNA_BLESSED_HERO_PLAY_TARGET,
    type: 'choice',
    selection: 'choose',
    count: { min: 1, max: 1 },
    pickedCardId,
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates: [`play:${pickedCardId}`, 'keep'],
    min: 1,
    max: 1,
    context: {
      ...ctx,
      selections: { ...ctx.selections, arjunaPickedCard: [pickedCardId] },
    },
    remainingEffects: [],
  };
}

export function validArjunaBlessedHeroPlayDecision(state: GameState, decision: PendingDecision,suppressed?:(s:GameState,id:string)=>boolean): boolean {
  if (state.round.activePhase !== 'action' || decision.remainingEffects.length !== 0) return false;
  const pickedCardId = typeof decision.target.pickedCardId === 'string'
    ? decision.target.pickedCardId
    : decision.context.selections.arjunaPickedCard?.[0];
  if (!pickedCardId) return false;
  if (!isArjunaS1AbilitySource(state,decision.context.sourceCardId,decision.controllerId,decision.context.abilityId,suppressed))return false;
  if(state.cards.some(c=>c.instanceId===decision.context.sourceCardId&&c.definitionId===MORIARTY_S3)&&
    (decision.controllerId!==decision.context.controllerId||decision.target.pickedCardId!==pickedCardId||
     decision.context.selections.arjunaPickedCard?.length!==1||decision.context.selections.arjunaPickedCard[0]!==pickedCardId||
     !currentMoriartyBlessedHeroPick(state,decision.context.sourceCardId,decision.controllerId,pickedCardId,suppressed)))return false;
  const picked = state.cards.find(c => c.instanceId === pickedCardId);
  if (!picked || picked.ownerPlayerId !== decision.controllerId || picked.zone !== 'hand') return false;
  if (state.abilityRuntime?.pack.cards[picked.definitionId]?.cardType !== 'basic_attack') return false;
  const validCandidates =
    (decision.candidates.length === 2 &&
      decision.candidates[0] === `play:${pickedCardId}` &&
      decision.candidates[1] === 'keep') ||
    (decision.candidates.length === 1 && decision.candidates[0] === 'keep');
  return validCandidates && decision.min === 1 && decision.max === 1;
}

/** Builds 0..3 hand-discard decision for S2 Prophecy Shot. */
export function buildArjunaProphecyDiscardDecision(
  state: GameState,
  ctx: EffectContext,
  id: string,
): PendingDecision {
  const handIds = state.cards
    .filter(c => c.ownerPlayerId === ctx.controllerId && c.zone === 'hand')
    .map(c => c.instanceId)
    .sort();
  const max = Math.min(3, handIds.length);
  const target: RuleNode = {
    id: ARJUNA_PROPHECY_DISCARD_TARGET,
    type: 'card_instance',
    selection: 'choose',
    count: { min: 0, max },
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates: handIds,
    min: 0,
    max,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function validArjunaProphecyDiscardDecision(state: GameState, decision: PendingDecision,suppressed?:(s:GameState,id:string)=>boolean): boolean {
  if (state.round.activePhase !== 'action' || decision.remainingEffects.length !== 0) return false;
  if (!isArjunaS2AbilitySource(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId,suppressed)) {
    return false;
  }
  const handIds = state.cards
    .filter(c => c.ownerPlayerId === decision.controllerId && c.zone === 'hand')
    .map(c => c.instanceId)
    .sort();
  const expectedMax = Math.min(3, handIds.length);
  return (
    decision.min === 0 &&
    decision.max === expectedMax &&
    decision.candidates.length === handIds.length &&
    decision.candidates.every((id, idx) => id === handIds[idx])
  );
}

/**
 * Validates a queued Prophecy Shot response window both during live resolution (requireLiveMatch=true)
 * and during signed session restore (requireLiveMatch=false).
 */
export function validArjunaProphecyWindow(
  state: GameState,
  window: ResponseWindow,
  requireLiveMatch: boolean,
  isTargetDefeated?: (playerId: string) => boolean,
  printedPower?: (state: GameState, card: CardInstance) => number | undefined,
  suppressed?:(s:GameState,id:string)=>boolean,
): boolean {
  const r = state.abilityRuntime;
  const choice = window.choices[0];
  const ev = window.event;
  if (
    !r ||
    !choice ||
    window.opens !== ARJUNA_PROPHECY_WINDOW ||
    window.kind !== 'response' ||
    window.choices.length !== 1 ||
    choice.abilityId !== ARJUNA_PROPHECY_ABILITY ||
    choice.controllerId !== window.controllerId ||
    window.id !== arjunaProphecyWindowId(choice.cardInstanceId, ev.id) ||
    ev.type !== 'on_card_played' ||
    !ev.playerId ||
    !ev.sourceCardId ||
    ev.playerId === window.controllerId
  ) {
    return false;
  }
  const src = state.cards.find(c => c.instanceId === choice.cardInstanceId);
  if(!src)return false;
  const played=state.cards.find(c=>c.instanceId===ev.sourceCardId);
  if(!played)return false;
  if(src.definitionId===MORIARTY_S3){
    const offer=currentMoriartyProphecyOffer(state,src.instanceId,window.controllerId,ev);
    if(!offer)return false;
    // An actual old unresolved window may be declined after its source closes.
    // A restored history receipt never grants a new live activation.
    if(!requireLiveMatch)return true;
    const copy=liveMoriartyNativeCopy(state,src.instanceId,window.controllerId,ARJUNA_S2,ARJUNA_PROPHECY_ABILITY,suppressed);
    if(!copy||offer.details!.copyReceiptId!==copy.receiptId||!isArjunaProphecyArmed(state,src.instanceId,window.controllerId))return false;
  }else{
    if(!hasCurrentArjunaSource(state,src,window.controllerId,ARJUNA_S2)||
      !isArjunaProphecyArmed(state,src.instanceId,window.controllerId)&&(requireLiveMatch||!legacyArjunaProphecyMarker(state,src.instanceId,window.controllerId))||
      committedFaceUpAttackPlayIndex(state,played,ev.playerId)===undefined)return false;
  }
  if (!doHasProcessedEvent(r.processedEvents, ev.id)) return false;
  const resolvedPower = printedPower
    ? printedPower(state, played)
    : (() => {
        const raw = r.pack.cards[played.definitionId]?.cardFace?.basePower;
        return typeof raw === 'number' && Number.isFinite(raw) ? raw : undefined;
      })();
  if (typeof resolvedPower !== 'number' || !Number.isFinite(resolvedPower)) return false;
  if (!requireLiveMatch) return true;
  if (r.preventEffects) return false;
  const target = state.players.find(pl => pl.id === ev.playerId && pl.status === 'active');
  if (!target || isTargetDefeated?.(target.id)) return false;
  const hand = arjunaHandPrintedPowerSum(state, window.controllerId, printedPower);
  return hand.count >= 1 && hand.sum === resolvedPower;
}

/**
 * Returns engaged opponents at battlefieldId who do NOT have an active Noble Phantasm
 * (using Hokusai color-token-aware cardMatchesSourceAttribute).
 */
export function arjunaJudgmentEligibleTargets(
  state: GameState,
  controllerId: string,
  sourceCardId: string,
  battlefieldId: LocationId,
  isProtected: (targetId: string) => boolean,
  effectiveAttributes: (cardInstanceId: string) => readonly string[],
): string[] {
  const targets: string[] = [];
  for (const opp of state.players) {
    if (opp.id === controllerId || opp.status !== 'active') continue;
    if (!groupedAt(state, opp.locationId, battlefieldId) && !groupedAt(state, alicePhantom(state, opp.id)?.location, battlefieldId)) continue;
    if (isProtected(opp.id)) continue;
    const hasActiveNp = state.cards.some(
      (c: CardInstance) =>
        c.controllerPlayerId === opp.id &&
        (c.zone === 'attack_area' || c.zone === 'field') &&
        isActiveCardSource(state, c.instanceId) &&
        cardMatchesSourceAttribute(state, sourceCardId, effectiveAttributes(c.instanceId), '宝具'),
    );
    if (!hasActiveNp) {
      targets.push(opp.id);
    }
  }
  return targets;
}
