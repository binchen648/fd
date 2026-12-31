import { isActiveCardSource } from '../core/card-source-state';
import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import { alicePhantom } from './alice-play-and-loss';
import { isFaceUpActualAttackPlayFact } from './attack-entry-facts';
import { groupedAt } from './moon-merge';
import { isHistoricalServantSource } from './servant-source-provenance';
import type { EffectContext, PendingDecision, RuleNode } from './types';

export const SEI = 'servant.sei-shonagon';
export const SEI_S1 = `${SEI}.skill.sc-sei-shonagon-1`;
export const SEI_S2 = `${SEI}.skill.sc-sei-shonagon-2`;
export const SEI_S3 = `${SEI}.skill.sc-sei-shonagon-3`;
export const SEI_SLOTS: readonly string[] = [SEI_S1, SEI_S2, SEI_S3];

export const SEI_SPRING_WIN_ABILITY = 'sc-sei-shonagon-1.spring-win-vp';
export const SEI_SPRING_WIN_EFFECT = 'sei_spring_win_vp';
export const SEI_SPRING_PLAY_ABILITY = 'sc-sei-shonagon-1.spring-inherit';
export const SEI_SPRING_PLAY_EFFECT = 'sei_spring_inherit';
export const SEI_INHERIT_ABILITY_TARGET = 'sei-inherit-phase-ability';

export const SEI_FULL_MOON_ABILITY = 'sc-sei-shonagon-2.full-moon';
export const SEI_FULL_MOON_EFFECT = 'sei_full_moon';
export const SEI_FULL_MOON_TARGET = 'sei-full-moon-cards';

export const SEI_PILLOW_BOOK_ABILITY = 'sc-sei-shonagon-3.pillow-book';
export const SEI_PILLOW_BOOK_EFFECT = 'sei_pillow_book';

export const SEI_SPRING_POWER_KEY = 'sei-spring-power';

export function isHistoricalSeiSource(
  state: GameState,
  sourceId: string,
  definitionId: string,
  actor: string,
  round: number,
  beforeIndex: number,
): boolean {
  return isHistoricalServantSource(state, sourceId, definitionId, actor, round, beforeIndex, SEI, SEI_SLOTS);
}

export function seiSpringVpCapKey(seiPlayerId: string, roundNumber: number): string {
  return `sei-spring-vp:${seiPlayerId}:${roundNumber}`;
}

export function seiFullMoonSourceMap(state: GameState): Record<string, string> {
  const mode = (state as unknown as { modeState?: Record<string, unknown> }).modeState;
  const map = mode?.seiFullMoonSources;
  return map && typeof map === 'object' ? (map as Record<string, string>) : {};
}

export function seiInheritedAbilityMap(state: GameState): Record<string, string> {
  const mode = (state as unknown as { modeState?: Record<string, unknown> }).modeState;
  const map = mode?.seiInheritedAbilities;
  return map && typeof map === 'object' ? (map as Record<string, string>) : {};
}

export function seiFullMoonSourceKey(cardInstanceId: string, roundNumber: number): string {
  return `${cardInstanceId}:${roundNumber}`;
}

export function seiInheritedAbilityKey(cardInstanceId: string, roundNumber: number): string {
  return `${cardInstanceId}:${roundNumber}`;
}

export function seiCopyPerGameKey(cardInstanceId: string): string {
  return `sei-copy-per-game:${cardInstanceId}`;
}

function isAuthenticPillowBookCopy(state: GameState, sourceCardId: string): boolean {
  const r = state.abilityRuntime;
  if (!r || r.abilityUsage[seiCopyPerGameKey(sourceCardId)] !== 1) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  if (!src || src.definitionId !== SEI_S1 || !src.generatedBy) return false;
  const creator = state.cards.find(c => c.instanceId === src.generatedBy && c.definitionId === SEI_S3);
  if (!creator) return false;
  return isHistoricalSeiSource(state, creator.instanceId, SEI_S3, creator.ownerPlayerId, state.round.roundNumber, r.events.length);
}

/** Exact authenticated S1 source gate: native/Book/copy Sei S1 or genuine Pillow Book per-game copy. */
export function isNativeSeiS1Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  if (abilityId !== SEI_SPRING_WIN_ABILITY && abilityId !== SEI_SPRING_PLAY_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  if (
    !src ||
    src.definitionId !== SEI_S1 ||
    src.controllerPlayerId !== controllerId ||
    !['attack_area', 'field'].includes(src.zone) ||
    !isActiveCardSource(state, sourceCardId) ||
    isTextSuppressed?.(state, sourceCardId)
  ) {
    return false;
  }
  return (
    isAuthenticPillowBookCopy(state, sourceCardId) ||
    isHistoricalSeiSource(state, sourceCardId, SEI_S1, src.ownerPlayerId, state.round.roundNumber, r.events.length) ||
    isHistoricalSeiSource(state, sourceCardId, SEI_S1, controllerId, state.round.roundNumber, r.events.length)
  );
}

/** Exact authenticated S2 source gate (native, genuine Book replacement, Melt/Amakusa copy, or Sakura transfer). */
export function isNativeSeiS2Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  if (abilityId !== SEI_FULL_MOON_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    src.definitionId === SEI_S2 &&
    src.ownerPlayerId === controllerId &&
    src.controllerPlayerId === controllerId &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId) &&
    !isTextSuppressed?.(state, sourceCardId) &&
    isHistoricalSeiSource(state, sourceCardId, SEI_S2, controllerId, state.round.roundNumber, r.events.length),
  );
}

/** Exact authenticated S3 source gate (native, genuine Book replacement, Melt/Amakusa copy, or Sakura transfer). */
export function isNativeSeiS3Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  if (abilityId !== SEI_PILLOW_BOOK_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    src.definitionId === SEI_S3 &&
    src.ownerPlayerId === controllerId &&
    src.controllerPlayerId === controllerId &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId) &&
    !isTextSuppressed?.(state, sourceCardId) &&
    isHistoricalSeiSource(state, sourceCardId, SEI_S3, controllerId, state.round.roundNumber, r.events.length),
  );
}

/** Returns basic_attack definitionIds played face-up by targetPlayerId in the previous round. */
export function seiPreviousRoundBasicDefinitions(state: GameState, targetPlayerId: string): string[] {
  const r = state.abilityRuntime;
  if (!r || state.round.roundNumber <= 1) return [];
  const prevRound = state.round.roundNumber - 1;
  const facts = r.attackPlayFacts ?? [];
  const defs: string[] = [];
  const seenInstances = new Set<string>();
  for (const f of facts) {
    if (f.round !== prevRound || f.playerId !== targetPlayerId || !isFaceUpActualAttackPlayFact(f)) continue;
    if (seenInstances.has(f.instanceId)) continue;
    seenInstances.add(f.instanceId);
    const inst = state.cards.find(c => c.instanceId === f.instanceId);
    if (!inst) continue;
    const def = r.pack.cards[inst.definitionId];
    if (def?.cardType === 'basic_attack') {
      defs.push(def.id);
    }
  }
  return defs;
}

/** Computes inherited power (capped at 10), attributes, and distinct phase ability options from prev-round basics. */
export function seiComputeSpringInheritance(state: GameState, targetPlayerId: string): {
  power: number;
  attributes: string[];
  phaseAbilityOptions: string[];
} {
  const r = state.abilityRuntime;
  if (!r) return { power: 0, attributes: [], phaseAbilityOptions: [] };
  const defIds = seiPreviousRoundBasicDefinitions(state, targetPlayerId);
  let totalPower = 0;
  const attrSet = new Set<string>();
  const abilitySet = new Set<string>();
  for (const defId of defIds) {
    const def = r.pack.cards[defId];
    if (!def) continue;
    const bp = def.cardFace.basePower;
    if (typeof bp === 'number' && Number.isFinite(bp)) {
      totalPower += bp;
    }
    for (const attr of Array.isArray(def.cardFace.attributes) ? def.cardFace.attributes : []) {
      if (typeof attr === 'string') attrSet.add(attr);
    }
    for (const ab of def.abilities) {
      if (ab.kind === 'phase_action') {
        abilitySet.add(`${defId}::${ab.id}`);
      }
    }
  }
  return {
    power: Math.min(10, totalPower),
    attributes: [...attrSet],
    phaseAbilityOptions: [...abilitySet].sort(),
  };
}

export function buildSeiInheritAbilityDecision(
  ctx: EffectContext,
  id: string,
  options: string[],
): PendingDecision {
  const target: RuleNode = {
    id: SEI_INHERIT_ABILITY_TARGET,
    type: 'choice',
    selection: 'choose',
    count: { min: 0, max: 1 },
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates: [...options],
    min: 0,
    max: 1,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function validSeiInheritAbilityDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (decision.context.abilityId !== SEI_SPRING_PLAY_ABILITY) return false;
  if (!isNativeSeiS1Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId, isTextSuppressed)) {
    return false;
  }
  const overrideOwner = seiFullMoonSourceMap(state)[seiFullMoonSourceKey(decision.context.sourceCardId, state.round.roundNumber)];
  const inheritFromPlayerId = typeof overrideOwner === 'string' ? overrideOwner : decision.controllerId;
  const expected = seiComputeSpringInheritance(state, inheritFromPlayerId).phaseAbilityOptions;
  return (
    decision.min === 0 &&
    decision.max === 1 &&
    expected.length > 0 &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}

/** Opponent skill-zone 【暮云春树】 cards eligible for S2 月是满月. */
export function seiFullMoonCandidates(
  state: GameState,
  controllerId: string,
  isCardProtected?: (ownerPlayerId: string, cardInstanceId: string) => boolean,
  canPlayCandidate?: (state: GameState, playerId: string, cardInstanceId: string) => boolean,
): string[] {
  const activePlayers = new Set(state.players.filter(p => p.status === 'active').map(p => p.id));
  return state.cards
    .filter(c =>
      c.definitionId === SEI_S1 &&
      c.ownerPlayerId !== controllerId &&
      activePlayers.has(c.ownerPlayerId) &&
      c.zone === 'skill' &&
      !isCardProtected?.(c.ownerPlayerId, c.instanceId) &&
      (!canPlayCandidate || canPlayCandidate(state, controllerId, c.instanceId)),
    )
    .map(c => c.instanceId)
    .sort();
}

export function buildSeiFullMoonDecision(
  state: GameState,
  ctx: EffectContext,
  id: string,
  isCardProtected?: (ownerPlayerId: string, cardInstanceId: string) => boolean,
  canPlayCandidate?: (state: GameState, playerId: string, cardInstanceId: string) => boolean,
): PendingDecision {
  const candidates = seiFullMoonCandidates(state, ctx.controllerId, isCardProtected, canPlayCandidate);
  const target: RuleNode = {
    id: SEI_FULL_MOON_TARGET,
    type: 'card_instance',
    selection: 'choose',
    count: { min: 0, max: candidates.length },
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates,
    min: 0,
    max: candidates.length,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function validSeiFullMoonDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
  isCardProtected?: (ownerPlayerId: string, cardInstanceId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (state.round.activePhase !== 'action') return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (!isNativeSeiS2Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId, isTextSuppressed)) {
    return false;
  }
  const eligible = new Set(seiFullMoonCandidates(state, decision.controllerId, isCardProtected));
  return (
    decision.min === 0 &&
    decision.max === decision.candidates.length &&
    decision.candidates.length > 0 &&
    new Set(decision.candidates).size === decision.candidates.length &&
    decision.candidates.every(id => eligible.has(id))
  );
}

/** Whether any active non-suppressed S2 星是昴星 grants +3 power to <=1-attribute active 【暮云春树】. */
export function hasActiveSeiFullMoonAura(
  state: GameState,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  return state.cards.some(c =>
    c.definitionId === SEI_S2 &&
    ['attack_area', 'field'].includes(c.zone) &&
    isActiveCardSource(state, c.instanceId) &&
    !isTextSuppressed?.(state, c.instanceId),
  );
}

/** Whether controllerId has an active non-suppressed S3 枕草子·春曙抄 capping their 【暮云春树】 power at 0. */
export function hasActiveSeiPillowBookCap(
  state: GameState,
  controllerId: string,
  isTextSuppressed?: (state: GameState, cardId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  return state.cards.some(c =>
    c.definitionId === SEI_S3 &&
    c.controllerPlayerId === controllerId &&
    ['attack_area', 'field'].includes(c.zone) &&
    isActiveCardSource(state, c.instanceId) &&
    !isTextSuppressed?.(state, c.instanceId),
  );
}

/** Engaged opponents at battlefieldId (including alicePhantom) who do not own any 【暮云春树】. */
export function seiPillowBookEligibleOpponents(
  state: GameState,
  controllerId: string,
  battlefieldId: LocationId,
  isProtected: (targetId: string) => boolean,
): string[] {
  const result: string[] = [];
  for (const opp of state.players) {
    if (opp.id === controllerId || opp.status !== 'active') continue;
    if (!groupedAt(state, opp.locationId, battlefieldId) && !groupedAt(state, alicePhantom(state, opp.id)?.location, battlefieldId)) continue;
    if (isProtected(opp.id)) continue;
    const ownsSpring = state.cards.some(c =>
      c.ownerPlayerId === opp.id &&
      c.definitionId === SEI_S1 &&
      c.zone !== 'removed_from_game',
    );
    if (!ownsSpring) result.push(opp.id);
  }
  return result;
}
