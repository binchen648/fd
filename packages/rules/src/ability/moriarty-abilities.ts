import { isActiveCardSource } from '../core/card-source-state';
import type { GameState } from '../schema/game';
import { appendProcessedKey, doEventsOfType, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import { nativeRoundAttempt } from './round-attempt-event';
import { alicePhantom } from './alice-play-and-loss';
import { groupedAt } from './moon-merge';
import { isHistoricalServantSource } from './servant-source-provenance';
import { isRedSkillCard, isWholeCardCopyDefinition } from './skill-copy-stance';
import { isRulerSealBindingSemantic } from './ruler-seal';
import type { AuthoringCard, EffectContext, PendingDecision, RuleNode, SafeEvent } from './types';

export const MORIARTY = 'servant.moriarty';
export const MORIARTY_S1 = `${MORIARTY}.skill.sc-moriarty-1`;
export const MORIARTY_S2 = `${MORIARTY}.skill.sc-moriarty-2`;
export const MORIARTY_S3 = `${MORIARTY}.skill.sc-moriarty-3`;
export const MORIARTY_SLOTS = [MORIARTY_S1, MORIARTY_S2, MORIARTY_S3] as const;

export const MORIARTY_AMPLIFY_ABILITY = 'sc-moriarty-1.amplify';
export const MORIARTY_AMPLIFY_CARD_TARGET = 'moriarty-amplify-card';
export const MORIARTY_AMPLIFY_SKILL_TARGET = 'moriarty-amplify-skill';

export const MORIARTY_RESIDUAL_ABILITY = 'sc-moriarty-2.web-residual';
export const MORIARTY_RESIDUAL_EFFECT = 'moriarty_web_residual';
export const MORIARTY_SETTLE_ABILITY = 'sc-moriarty-2.reckoning';
export const MORIARTY_SETTLE_EFFECT = 'moriarty_reckoning';
export const MORIARTY_DETACH_ABILITY = 'sc-moriarty-2.deception';
export const MORIARTY_DETACH_EFFECT = 'moriarty_deception';
export const MORIARTY_DETACH_TARGET = 'moriarty-detach-amplify';

export const MORIARTY_PEN_ABILITY = 'sc-moriarty-3.evil-pen';
export const MORIARTY_PEN_EFFECT = 'moriarty_evil_pen';
export const MORIARTY_PEN_TARGET = 'moriarty-pen-skill';

export interface MoriartyAmplifyAttachment {
  amplifyCardId: string;
  moriartyPlayerId: string;
  targetSkillId: string;
  targetOwnerId: string;
}

export interface MoriartyPenCopy {
  round: number;
  attempt:number;
  receiptId:string;
  controllerId:string;
  originalSkillId: string;
  originalDefinitionId: string;
  amplifyCardId: string;
}

export interface MoriartyDeferredAmplify {
  moriartyId: string;
  s1Id: string;
  revealedPlayerId: string;
}

function modeBag(state: GameState): Record<string, unknown> {
  return (state as unknown as { modeState?: Record<string, unknown> }).modeState ?? {};
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function hasExactKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(record);
  return actual.length === keys.length && keys.every(k => Object.prototype.hasOwnProperty.call(record, k));
}

export function isHistoricalMoriartySource(
  state: GameState,
  sourceId: string,
  definitionId: string,
  actorId: string,
  round=state.round.roundNumber,
  beforeIndex=state.abilityRuntime?.events.length??0,
): boolean {
  const r = state.abilityRuntime;
  if (!r) return false;
  return isHistoricalServantSource(
    state,
    sourceId,
    definitionId,
    actorId,
    round,
    beforeIndex,
    MORIARTY,
    MORIARTY_SLOTS,
  );
}

export function moriartyRevealedServantKey(playerId: string, servantCardId: string | undefined): string {
  return servantCardId ? `${playerId}:${servantCardId}` : playerId;
}

export function moriartyAmplifies(state: GameState): Record<string, MoriartyAmplifyAttachment> {
  const bag = modeBag(state).moriartyAmplifies;
  return isPlainRecord(bag) ? (bag as Record<string, MoriartyAmplifyAttachment>) : {};
}

export function moriartyPenCopies(state: GameState): Record<string, MoriartyPenCopy> {
  const bag = modeBag(state).moriartyPenCopies;
  return isPlainRecord(bag) ? (bag as Record<string, MoriartyPenCopy>) : {};
}

export function moriartyPenLockedSkills(state: GameState): Record<string, number> {
  const bag = modeBag(state).moriartyPenLockedSkills;
  return isPlainRecord(bag) ? (bag as Record<string, number>) : {};
}

export function getMoriartyAmplifyForSkill(state: GameState, skillInstanceId: string): MoriartyAmplifyAttachment | undefined {
  return moriartyAmplifies(state)[skillInstanceId];
}

/** True only when effects are not prevented and the skill currently has a live attached Amplify card. */
export function isEffectiveMoriartyAmplifiedSkill(state: GameState, skillInstanceId: string): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  const att = getMoriartyAmplifyForSkill(state, skillInstanceId);
  if (!att) return false;
  return state.cards.some(c => c.instanceId === att.amplifyCardId && c.zone === 'attached');
}

export function getActiveMoriartyPenCopy(state: GameState, cardInstanceId: string): MoriartyPenCopy | undefined {
  const entry = moriartyPenCopies(state)[cardInstanceId];
  return entry && entry.round === state.round.roundNumber&&entry.attempt===nativeRoundAttempt(state) ? entry : undefined;
}

/** Returns the active S3 Pen Copy only when effects are not prevented and the card is active & unsuppressed. */
export function isEffectiveMoriartyPenCopy(
  state: GameState,
  cardInstanceId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): MoriartyPenCopy | undefined {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return undefined;
  const pen = getActiveMoriartyPenCopy(state, cardInstanceId);
  if (!pen) return undefined;
  if (!isActiveCardSource(state, cardInstanceId)) return undefined;
  if (isTextSuppressed?.(state, cardInstanceId)) return undefined;
  return pen;
}

export function isSkillLockedByMoriartyPen(state: GameState, skillInstanceId: string): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  return moriartyPenLockedSkills(state)[skillInstanceId] === state.round.roundNumber;
}

/** Additive attributes granted by an Amplify attachment (or active S3 Pen Copy) per Owner Ruling A4. */
export function moriartyAmplifyGrantedAttributes(
  state: GameState,
  cardInstanceId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): string[] {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return [];
  const attrs: string[] = [];
  const pen = isEffectiveMoriartyPenCopy(state, cardInstanceId, isTextSuppressed);
  if (pen) {
    const origAttrs = r.pack.cards[pen.originalDefinitionId]?.cardFace.attributes;
    if (Array.isArray(origAttrs)) {
      for (const a of origAttrs) if (typeof a === 'string') attrs.push(a);
    }
    const ampCard = state.cards.find(c => c.instanceId === pen.amplifyCardId);
    const ampAttrs = ampCard ? r.pack.cards[ampCard.definitionId]?.cardFace.attributes : undefined;
    if (Array.isArray(ampAttrs)) {
      for (const a of ampAttrs) if (typeof a === 'string') attrs.push(a);
    }
    return attrs;
  }
  if (isEffectiveMoriartyAmplifiedSkill(state, cardInstanceId)) {
    const att = getMoriartyAmplifyForSkill(state, cardInstanceId)!;
    const ampCard = state.cards.find(c => c.instanceId === att.amplifyCardId && c.zone === 'attached');
    const ampAttrs = ampCard ? r.pack.cards[ampCard.definitionId]?.cardFace.attributes : undefined;
    if (Array.isArray(ampAttrs)) {
      for (const a of ampAttrs) if (typeof a === 'string') attrs.push(a);
    }
  }
  return attrs;
}

/** Additive printed power granted by an Amplify attachment (Owner Ruling A4: add, not replace). */
export function moriartyAmplifyBonusPower(state: GameState, cardInstanceId: string): number {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return 0;
  if (!isEffectiveMoriartyAmplifiedSkill(state, cardInstanceId)) return 0;
  const att = getMoriartyAmplifyForSkill(state, cardInstanceId)!;
  const ampCard = state.cards.find(c => c.instanceId === att.amplifyCardId && c.zone === 'attached');
  const bp = ampCard ? r.pack.cards[ampCard.definitionId]?.cardFace.basePower : undefined;
  return typeof bp === 'number' && Number.isFinite(bp) ? bp : 0;
}

/** Additive printed mana cost granted by an Amplify attachment (Owner Ruling A4: add, capped at 12 total). */
export function moriartyAmplifyBonusCost(state: GameState, cardInstanceId: string): number {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return 0;
  if (!isEffectiveMoriartyAmplifiedSkill(state, cardInstanceId)) return 0;
  const att = getMoriartyAmplifyForSkill(state, cardInstanceId)!;
  const ampCard = state.cards.find(c => c.instanceId === att.amplifyCardId && c.zone === 'attached');
  const cost = ampCard ? r.pack.cards[ampCard.definitionId]?.cardFace.cost : undefined;
  return typeof cost === 'number' && Number.isFinite(cost) ? cost : 0;
}

export function isNativeMoriartyS1Source(
  state: GameState,
  controllerId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): string | undefined {
  if (state.abilityRuntime?.preventEffects) return undefined;
  const src = state.cards.find(c =>
    c.definitionId === MORIARTY_S1 &&
    c.controllerPlayerId === controllerId &&
    (c.zone === 'skill' || (['attack_area', 'field'].includes(c.zone) && isActiveCardSource(state, c.instanceId))) &&
    isHistoricalMoriartySource(state, c.instanceId, MORIARTY_S1, controllerId) &&
    !isTextSuppressed?.(state, c.instanceId),
  );
  return src?.instanceId;
}

export function isNativeMoriartyS2Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (![MORIARTY_RESIDUAL_ABILITY, MORIARTY_SETTLE_ABILITY, MORIARTY_DETACH_ABILITY].includes(abilityId)) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    src.definitionId === MORIARTY_S2 &&
    src.controllerPlayerId === controllerId &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId) &&
    isHistoricalMoriartySource(state, sourceCardId, MORIARTY_S2, controllerId) &&
    !isTextSuppressed?.(state, sourceCardId),
  );
}

export function isNativeMoriartyS3Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (abilityId !== MORIARTY_PEN_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    src.definitionId === MORIARTY_S3 &&
    src.controllerPlayerId === controllerId &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId) &&
    isHistoricalMoriartySource(state, sourceCardId, MORIARTY_S3, controllerId) &&
    !isTextSuppressed?.(state, sourceCardId),
  );
}

export function moriartyAmplifyHandBasics(state: GameState, moriartyId: string): string[] {
  const pack = state.abilityRuntime?.pack;
  if (!pack) return [];
  return state.cards
    .filter(c =>
      c.ownerPlayerId === moriartyId &&
      c.zone === 'hand' &&
      pack.cards[c.definitionId]?.cardType === 'basic_attack',
    )
    .map(c => c.instanceId)
    .sort();
}

export function moriartyAmplifyTargetSkills(state: GameState, revealedPlayerId: string): string[] {
  const pack = state.abilityRuntime?.pack;
  if (!pack) return [];
  const revealedServantId = state.players.find(pl => pl.id === revealedPlayerId)?.servantCardId;
  const existingAmps = moriartyAmplifies(state);
  return state.cards
    .filter(c =>
      c.ownerPlayerId === revealedPlayerId &&
      c.zone !== 'removed_from_game' &&
      !existingAmps[c.instanceId] &&
      isRedSkillCard(pack.cards[c.definitionId]) &&
      (!revealedServantId || c.definitionId.startsWith(`${revealedServantId}.skill.`)),
    )
    .map(c => c.instanceId)
    .sort();
}

export function buildMoriartyAmplifyCardDecision(
  state: GameState,
  moriartyId: string,
  sourceCardId: string,
  revealedPlayerId: string,
  id: string,
): PendingDecision | undefined {
  const basics = moriartyAmplifyHandBasics(state, moriartyId);
  const skills = moriartyAmplifyTargetSkills(state, revealedPlayerId);
  if (basics.length === 0 || skills.length === 0) return undefined;
  const target: RuleNode = {
    id: MORIARTY_AMPLIFY_CARD_TARGET,
    type: 'card_instance',
    selection: 'choose',
    count: { min: 1, max: 1 },
    revealedPlayerId,
  };
  return {
    id,
    controllerId: moriartyId,
    target,
    candidates: basics,
    min: 1,
    max: 1,
    context: {
      sourceCardId,
      abilityId: MORIARTY_AMPLIFY_ABILITY,
      controllerId: moriartyId,
      variables: {},
      selections: { revealedPlayerId: [revealedPlayerId] },
    },
    remainingEffects: [],
  };
}

export function validMoriartyAmplifyCardDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  const revealedPlayerId = typeof decision.target.revealedPlayerId === 'string'
    ? decision.target.revealedPlayerId
    : decision.context.selections.revealedPlayerId?.[0];
  if (!revealedPlayerId || !state.abilityRuntime?.revealedServants.includes(revealedPlayerId)) return false;
  if (isNativeMoriartyS1Source(state, decision.controllerId, isTextSuppressed) !== decision.context.sourceCardId) return false;
  const expected = moriartyAmplifyHandBasics(state, decision.controllerId);
  return (
    expected.length > 0 &&
    decision.min === 1 &&
    decision.max === 1 &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}

export function buildMoriartyAmplifySkillDecision(
  state: GameState,
  ctx: EffectContext,
  revealedPlayerId: string,
  chosenBasicId: string,
  id: string,
): PendingDecision | undefined {
  const skills = moriartyAmplifyTargetSkills(state, revealedPlayerId);
  if (skills.length === 0) return undefined;
  const target: RuleNode = {
    id: MORIARTY_AMPLIFY_SKILL_TARGET,
    type: 'card_instance',
    selection: 'choose',
    count: { min: 1, max: 1 },
    revealedPlayerId,
    chosenBasicId,
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates: skills,
    min: 1,
    max: 1,
    context: {
      ...ctx,
      selections: { ...ctx.selections, revealedPlayerId: [revealedPlayerId], chosenBasicId: [chosenBasicId] },
    },
    remainingEffects: [],
  };
}

export function validMoriartyAmplifySkillDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  const revealedPlayerId = typeof decision.target.revealedPlayerId === 'string'
    ? decision.target.revealedPlayerId
    : decision.context.selections.revealedPlayerId?.[0];
  const chosenBasicId = typeof decision.target.chosenBasicId === 'string'
    ? decision.target.chosenBasicId
    : decision.context.selections.chosenBasicId?.[0];
  if (!revealedPlayerId || !chosenBasicId || !state.abilityRuntime?.revealedServants.includes(revealedPlayerId)) return false;
  if (isNativeMoriartyS1Source(state, decision.controllerId, isTextSuppressed) !== decision.context.sourceCardId) return false;
  const basicCard = state.cards.find(c => c.instanceId === chosenBasicId);
  const basicDef = basicCard ? state.abilityRuntime?.pack.cards[basicCard.definitionId] : undefined;
  if (!basicCard || basicCard.ownerPlayerId !== decision.controllerId || basicCard.zone !== 'hand' || basicDef?.cardType !== 'basic_attack') return false;
  const expected = moriartyAmplifyTargetSkills(state, revealedPlayerId);
  return (
    expected.length > 0 &&
    decision.min === 1 &&
    decision.max === 1 &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}

/** Opponents at same location (including alicePhantom) controlling an active amplified skill. */
export function moriartyReckoningTargets(
  state: GameState,
  controllerId: string,
  isProtected: (targetId: string) => boolean,
): string[] {
  const me = state.players.find(pl => pl.id === controllerId && pl.status === 'active');
  if (!me?.locationId) return [];
  const amps = moriartyAmplifies(state);
  const targets: string[] = [];
  for (const opp of state.players) {
    if (opp.id === controllerId || opp.status !== 'active' || opp.vp < 1) continue;
    if (!groupedAt(state, opp.locationId, me.locationId) && !groupedAt(state, alicePhantom(state, opp.id)?.location, me.locationId)) continue;
    if (isProtected(opp.id)) continue;
    const controlsActiveAmplified = Object.keys(amps).some(skillId => {
      if (!isEffectiveMoriartyAmplifiedSkill(state, skillId)) return false;
      const sk = state.cards.find(c => c.instanceId === skillId);
      return sk && sk.controllerPlayerId === opp.id && ['attack_area', 'field'].includes(sk.zone) && isActiveCardSource(state, skillId);
    });
    if (controlsActiveAmplified) targets.push(opp.id);
  }
  return targets;
}

export function moriartyDetachCandidates(state: GameState): string[] {
  return Object.values(moriartyAmplifies(state))
    .filter(att => state.cards.some(c => c.instanceId === att.amplifyCardId && c.zone === 'attached'))
    .map(att => att.amplifyCardId)
    .sort();
}

export function buildMoriartyDetachDecision(state: GameState, ctx: EffectContext, id: string): PendingDecision {
  const candidates = moriartyDetachCandidates(state);
  return {
    id,
    controllerId: ctx.controllerId,
    target: { id: MORIARTY_DETACH_TARGET, type: 'card_instance', selection: 'choose', count: { min: 1, max: 1 } },
    candidates,
    min: 1,
    max: 1,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function validMoriartyDetachDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (state.round.activePhase !== 'battle') return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (!isNativeMoriartyS2Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId, isTextSuppressed)) return false;
  const expected = moriartyDetachCandidates(state);
  return (
    expected.length > 0 &&
    decision.min === 1 &&
    decision.max === 1 &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}

/** The Evil Pen clones the entire executable card, not Benkei's +3
 * substitution. Explicit original whole-card no-copy provisions still apply.
 * The Ruler prohibition is the exact Oberon printed binding, not a class ban. */
export function isMoriartyPenCopyableDefinition(def:AuthoringCard|undefined):def is AuthoringCard {
  return isWholeCardCopyDefinition(def)&&def.abilities.every(a=>a.execution.mode==='automatic'&&!isRulerSealBindingSemantic(a));
}
export type MoriartyPenPrintedPowerGate=(state:GameState,copySourceId:string,originalDefinitionId:string,amplifyCardId:string)=>boolean;
/** Inactive amplified skills eligible for S3 Evil Pen copy. */
export function moriartyPenCandidates(state: GameState,copySourceId:string,canQuote:MoriartyPenPrintedPowerGate): string[] {
  const activePlayers = new Set(state.players.filter(p => p.status === 'active').map(p => p.id));
  const amps = moriartyAmplifies(state);
  return Object.entries(amps)
    .filter(([skillId, att]) => {
      const sk = state.cards.find(c => c.instanceId === skillId);
      const ampCard = state.cards.find(c => c.instanceId === att.amplifyCardId);
      return Boolean(
        sk &&
        activePlayers.has(sk.ownerPlayerId) &&
        sk.zone !== 'removed_from_game' &&
        !isActiveCardSource(state, skillId) &&
        isMoriartyPenCopyableDefinition(state.abilityRuntime?.pack.cards[sk.definitionId]) &&
        ampCard &&
        ampCard.zone === 'attached' &&
        canQuote(state,copySourceId,sk.definitionId,ampCard.instanceId),
      );
    })
    .map(([skillId]) => skillId)
    .sort();
}

export function buildMoriartyPenDecision(state: GameState, ctx: EffectContext, id: string,canQuote:MoriartyPenPrintedPowerGate): PendingDecision {
  const candidates = moriartyPenCandidates(state,ctx.sourceCardId,canQuote);
  return {
    id,
    controllerId: ctx.controllerId,
    target: { id: MORIARTY_PEN_TARGET, type: 'card_instance', selection: 'choose', count: { min: 1, max: 1 } },
    candidates,
    min: 1,
    max: 1,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function validMoriartyPenDecision(
  state: GameState,
  decision: PendingDecision,
  canQuote:MoriartyPenPrintedPowerGate,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (state.round.activePhase !== 'action') return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (!isNativeMoriartyS3Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId, isTextSuppressed)) return false;
  const expected = moriartyPenCandidates(state,decision.context.sourceCardId,canQuote);
  return (
    expected.length > 0 &&
    decision.min === 1 &&
    decision.max === 1 &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}

export const MORIARTY_PEN_COMMITTED='moriarty_pen_committed';
export const MORIARTY_PEN_ROUND_CLEANUP='moriarty_pen_round_cleanup';
const PEN_PROOF_PREFIX='moriarty-pen-proof:';
type PenCommitment={sourceCardId:string;copy:MoriartyPenCopy};
function penProofKey(e:SafeEvent):string{
  const d=e.details??{};
  return PEN_PROOF_PREFIX+JSON.stringify([e.type,e.roundNumber??null,e.playerId??null,e.sourceCardId??null,
    e.abilityId??null,e.triggerEventId??null,e.cardInstanceId??null,d.originalDefinitionId??null,
    d.amplifyCardId??null,d.amplifyOwnerId??null,d.targetOwnerId??null,d.attempt??null,d.commitIds??null]);
}
function appendPenProof(s:GameState,e:SafeEvent):void{
  const r=s.abilityRuntime!;
  r.events.push(e);appendProcessedKey(r.processedEvents,penProofKey(e));
}
function penCopyFromEvent(e:SafeEvent):MoriartyPenCopy {
  return {round:e.roundNumber!,attempt:Number(e.details!.attempt),receiptId:e.triggerEventId!,controllerId:e.playerId!,
    originalSkillId:e.cardInstanceId!,originalDefinitionId:e.details!.originalDefinitionId!,amplifyCardId:e.details!.amplifyCardId!};
}
/** Only a just-accepted original S3 decision may call this producer. */
export function recordMoriartyPenCommit(s:GameState,d:PendingDecision,targetId:string,attachment:MoriartyAmplifyAttachment):MoriartyPenCopy|undefined {
  const r=s.abilityRuntime,src=s.cards.find(c=>c.instanceId===d.context.sourceCardId),target=s.cards.find(c=>c.instanceId===targetId);
  const round=s.round.roundNumber,attempt=nativeRoundAttempt(s),actor=d.controllerId;
  if(!r||!src||!target||d.context.controllerId!==actor||d.context.abilityId!==MORIARTY_PEN_ABILITY||
    !/^moriarty-pen-[1-9][0-9]*$/.test(d.id)||r.usedAbilities[src.instanceId+':'+MORIARTY_PEN_ABILITY]!==round||
    (r.abilityUsage[`phase_action:${round}:${src.instanceId}:${MORIARTY_PEN_ABILITY}`]??0)<1||
    attachment.targetSkillId!==targetId||moriartyAmplifies(s)[targetId]!==attachment||
    doEventsOfType(r.events,MORIARTY_PEN_COMMITTED).some(e=>e.type===MORIARTY_PEN_COMMITTED&&e.triggerEventId===d.id))return;
  const event:SafeEvent={type:MORIARTY_PEN_COMMITTED,roundNumber:round,playerId:actor,sourceCardId:src.instanceId,
    abilityId:MORIARTY_PEN_ABILITY,triggerEventId:d.id,cardInstanceId:targetId,details:{
      originalDefinitionId:target.definitionId,amplifyCardId:attachment.amplifyCardId,amplifyOwnerId:attachment.moriartyPlayerId,
      targetOwnerId:attachment.targetOwnerId,attempt:String(attempt)}};
  appendPenProof(s,event);
  return penCopyFromEvent(event);
}
export function moriartyPenCommitmentsThisRound(s:GameState):PenCommitment[]{
  return doEventsOfType(s.abilityRuntime?.events??[],MORIARTY_PEN_COMMITTED)
    .filter(e=>e.type===MORIARTY_PEN_COMMITTED&&e.roundNumber===s.round.roundNumber)
    .map(e=>({sourceCardId:e.sourceCardId!,copy:penCopyFromEvent(e)}));
}
export function moriartyPenRoundCleaned(s:GameState):boolean {
  return doEventsOfType(s.abilityRuntime?.events??[],MORIARTY_PEN_ROUND_CLEANUP)
    .some(e=>e.type===MORIARTY_PEN_ROUND_CLEANUP&&e.roundNumber===s.round.roundNumber);
}
export function recordMoriartyPenRoundCleanup(s:GameState,eventId:string,entries:readonly PenCommitment[]):void {
  if(!entries.length||moriartyPenRoundCleaned(s))return;
  appendPenProof(s,{type:MORIARTY_PEN_ROUND_CLEANUP,roundNumber:s.round.roundNumber,triggerEventId:eventId,
    details:{commitIds:JSON.stringify(entries.map(x=>x.copy.receiptId))}});
}
/** Independent signed history, not a mutually supporting lock/copy pair. */
function validMoriartyPenHistory(s:GameState):{copies:Record<string,MoriartyPenCopy>;locks:Record<string,number>}|undefined {
  const r=s.abilityRuntime;if(!r)return {copies:{},locks:{}};
  const rows=doEventsOfType(r.events,MORIARTY_PEN_COMMITTED).filter(e=>e.type===MORIARTY_PEN_COMMITTED);
  const cleans=doEventsOfType(r.events,MORIARTY_PEN_ROUND_CLEANUP).filter(e=>e.type===MORIARTY_PEN_ROUND_CLEANUP);
  const keys=[...rows,...cleans].map(penProofKey),registered=processedKeysWithPrefix(r.processedEvents,PEN_PROOF_PREFIX);
  if(keys.length!==registered.length||new Set(keys).size!==keys.length||new Set(registered).size!==keys.length||
    keys.some(k=>!doHasProcessedEvent(r.processedEvents,k)))return;
  const seen=new Set<string>(),rounds=new Map<number,SafeEvent[]>();
  for(const e of rows){
    if(!hasExactKeys(e as unknown as Record<string,unknown>,['type','roundNumber','playerId','sourceCardId','abilityId','triggerEventId','cardInstanceId','details'])||
      !e.details||!hasExactKeys(e.details,['originalDefinitionId','amplifyCardId','amplifyOwnerId','targetOwnerId','attempt'])||
      !Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>s.round.roundNumber||
      !e.playerId||!e.sourceCardId||e.abilityId!==MORIARTY_PEN_ABILITY||!e.triggerEventId||!/^moriarty-pen-[1-9][0-9]*$/.test(e.triggerEventId)||seen.has(e.triggerEventId)||
      !e.cardInstanceId||!e.details.originalDefinitionId||!e.details.amplifyCardId||!e.details.amplifyOwnerId||!e.details.targetOwnerId||
      !/^(0|[1-9][0-9]*)$/.test(e.details.attempt??''))return;
    const at=r.events.indexOf(e),attempt=Number(e.details.attempt),target=s.cards.find(c=>c.instanceId===e.cardInstanceId),
      amp=s.cards.find(c=>c.instanceId===e.details!.amplifyCardId);
    if(!Number.isSafeInteger(attempt)||at<0||attempt!==nativeRoundAttempt(s,e.roundNumber!,at)||
      !isHistoricalMoriartySource(s,e.sourceCardId,MORIARTY_S3,e.playerId,e.roundNumber!,at)||
      !target||target.definitionId!==e.details.originalDefinitionId||!isMoriartyPenCopyableDefinition(r.pack.cards[target.definitionId])||
      !amp||amp.ownerPlayerId!==e.details.amplifyOwnerId||r.pack.cards[amp.definitionId]?.cardType!=='basic_attack'||
      !s.players.some(p=>p.id===e.details!.targetOwnerId))return;
    seen.add(e.triggerEventId);
    const prior=rounds.get(e.roundNumber!)??[];prior.push(e);rounds.set(e.roundNumber!,prior);
  }
  const ended=new Set<number>();
  for(const e of cleans){
    if(!hasExactKeys(e as unknown as Record<string,unknown>,['type','roundNumber','triggerEventId','details'])||
      !Number.isSafeInteger(e.roundNumber)||!rounds.has(e.roundNumber!)||ended.has(e.roundNumber!)||
      !e.triggerEventId||!doHasProcessedEvent(r.processedEvents,e.triggerEventId)||!e.details||!hasExactKeys(e.details,['commitIds']))return;
    const entries=rounds.get(e.roundNumber!)!;
    if(entries.some(row=>r.events.indexOf(row)>=r.events.indexOf(e))||e.details.commitIds!==JSON.stringify(entries.map(row=>row.triggerEventId)))return;
    ended.add(e.roundNumber!);
  }
  const copies:Record<string,MoriartyPenCopy>={},locks:Record<string,number>={};
  for(const [round,entries] of rounds){
    if(ended.has(round))continue;
    if(round!==s.round.roundNumber)return;
    for(const e of entries){const copy=penCopyFromEvent(e);copies[e.sourceCardId!]=copy;locks[copy.originalSkillId]=round;}
  }
  return {copies,locks};
}

/**
 * Authoritative restore verification for all 5 Moriarty modeState ledgers:
 * 1. moriartyRevealedServants
 * 2. moriartyDeferredAmplifies
 * 3. moriartyAmplifies
 * 4. moriartyPenCopies
 * 5. moriartyPenLockedSkills
 */
export function validMoriartyModeStateForRestore(state: GameState,canQuote:MoriartyPenPrintedPowerGate): boolean {
  const r = state.abilityRuntime;
  if (!r) return true;
  const mode = modeBag(state);
  const playerIds = new Set(state.players.map(p => p.id));
  const cardsById = new Map(state.cards.map(c => [c.instanceId, c]));
  const roundNumber = state.round.roundNumber;

  // 1. moriartyRevealedServants
  if (mode.moriartyRevealedServants !== undefined) {
    if (!Array.isArray(mode.moriartyRevealedServants)) return false;
    const seen = new Set<string>();
    for (const entry of mode.moriartyRevealedServants) {
      if (typeof entry !== 'string' || entry.length === 0 || seen.has(entry)) return false;
      seen.add(entry);
      const colonIdx = entry.indexOf(':');
      if (colonIdx === -1) {
        if (!playerIds.has(entry)) return false;
      } else {
        const pid = entry.slice(0, colonIdx);
        const sid = entry.slice(colonIdx + 1);
        if (!playerIds.has(pid) || !sid || (!r.pack.characters?.[sid] && !state.players.some(p => p.id === pid && p.servantCardId === sid))) return false;
      }
    }
  }

  // 2. moriartyDeferredAmplifies
  if (mode.moriartyDeferredAmplifies !== undefined) {
    if (!Array.isArray(mode.moriartyDeferredAmplifies)) return false;
    for (const item of mode.moriartyDeferredAmplifies) {
      if (!isPlainRecord(item) || !hasExactKeys(item, ['moriartyId', 's1Id', 'revealedPlayerId'])) return false;
      const { moriartyId, s1Id, revealedPlayerId } = item;
      if (typeof moriartyId !== 'string' || typeof s1Id !== 'string' || typeof revealedPlayerId !== 'string') return false;
      if (!playerIds.has(moriartyId) || !playerIds.has(revealedPlayerId)) return false;
      const s1Card = cardsById.get(s1Id);
      if (!s1Card || s1Card.definitionId !== MORIARTY_S1) return false;
      if (!isHistoricalMoriartySource(state, s1Id, MORIARTY_S1, moriartyId)) return false;
    }
  }

  // 3. moriartyAmplifies
  if (mode.moriartyAmplifies !== undefined) {
    if (!isPlainRecord(mode.moriartyAmplifies)) return false;
    const usedAmpCards = new Set<string>();
    for (const [skillId, att] of Object.entries(mode.moriartyAmplifies)) {
      if (!isPlainRecord(att) || !hasExactKeys(att, ['amplifyCardId', 'moriartyPlayerId', 'targetSkillId', 'targetOwnerId'])) return false;
      const { amplifyCardId, moriartyPlayerId, targetSkillId, targetOwnerId } = att;
      if (
        typeof amplifyCardId !== 'string' ||
        typeof moriartyPlayerId !== 'string' ||
        typeof targetSkillId !== 'string' ||
        typeof targetOwnerId !== 'string'
      ) return false;
      if (targetSkillId !== skillId) return false;
      if (!playerIds.has(moriartyPlayerId) || !playerIds.has(targetOwnerId)) return false;
      if (usedAmpCards.has(amplifyCardId)) return false;
      usedAmpCards.add(amplifyCardId);
      const targetSkill = cardsById.get(skillId);
      if (!targetSkill || targetSkill.ownerPlayerId !== targetOwnerId || targetSkill.zone === 'removed_from_game') return false;
      if (!isRedSkillCard(r.pack.cards[targetSkill.definitionId])) return false;
      const ampCard = cardsById.get(amplifyCardId);
      if (!ampCard || ampCard.zone !== 'attached' || ampCard.ownerPlayerId !== moriartyPlayerId) return false;
      if (r.pack.cards[ampCard.definitionId]?.cardType !== 'basic_attack') return false;
      const hasHistoricalS1 = state.cards.some(c =>
        c.definitionId === MORIARTY_S1 && isHistoricalMoriartySource(state, c.instanceId, MORIARTY_S1, moriartyPlayerId),
      );
      if (!hasHistoricalS1) return false;
    }
  }

  // 4 & 5. Both must agree with independently committed Pen history,
  // including historical attempts whose attachment/lock obligations remain.
  const history=validMoriartyPenHistory(state);if(!history)return false;
  const rawCopies=mode.moriartyPenCopies??{},rawLocks=mode.moriartyPenLockedSkills??{};
  if(!isPlainRecord(rawCopies)||!isPlainRecord(rawLocks)||
    Object.keys(rawCopies).length!==Object.keys(history.copies).length||
    Object.keys(rawLocks).length!==Object.keys(history.locks).length)return false;
  for(const [id,copy] of Object.entries(history.copies)){
    const raw=rawCopies[id];
    if(!isPlainRecord(raw)||!hasExactKeys(raw,Object.keys(copy))||
      Object.entries(copy).some(([k,v])=>raw[k]!==v))return false;
    if(copy.attempt===nativeRoundAttempt(state)&&isActiveCardSource(state,id)&&!canQuote(state,id,copy.originalDefinitionId,copy.amplifyCardId))return false;
  }
  if(Object.entries(history.locks).some(([id,round])=>rawLocks[id]!==round))return false;

  return true;
}
