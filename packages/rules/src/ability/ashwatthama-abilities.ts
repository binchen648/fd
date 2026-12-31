import { isActiveCardSource } from '../core/card-source-state';
import type { GameState } from '../schema/game';
import type { EffectContext, PendingDecision, RuleNode } from './types';

export const ASHWATTHAMA = 'servant.ashwatthama';
export const ASHWATTHAMA_S1 = `${ASHWATTHAMA}.skill.sc-ashwatthama-1`;
export const ASHWATTHAMA_S2 = `${ASHWATTHAMA}.skill.sc-ashwatthama-2`;
export const ASHWATTHAMA_S3 = `${ASHWATTHAMA}.skill.sc-ashwatthama-3`;

export const ASHWATTHAMA_CURSE_ABILITY = 'sc-ashwatthama-1.krishna-curse';
export const ASHWATTHAMA_CURSE_EFFECT = 'ashwatthama_krishna_curse';
export const ASHWATTHAMA_CURSE_TARGET = 'ashwatthama-krishna-curse';

export const ASHWATTHAMA_ANGER_ABILITY = 'sc-ashwatthama-1.anger-incarnate';
export const ASHWATTHAMA_ANGER_EFFECT = 'ashwatthama_anger_incarnate';

export const ASHWATTHAMA_TIME_ABILITY = 'sc-ashwatthama-2.time-turn';
export const ASHWATTHAMA_TIME_EFFECT = 'ashwatthama_time_turn';
export const ASHWATTHAMA_EXTRA_SITUATION_TARGET = 'ashwatthama-extra-situation';
export const ASHWATTHAMA_EXTRA_SITUATION_EVENT = 'ashwatthama_extra_situation_chosen';

export const ASHWATTHAMA_DUST_ABILITY = 'sc-ashwatthama-3.dust-to-dust';
export const ASHWATTHAMA_DUST_EFFECT = 'ashwatthama_dust_to_dust';
export const ASHWATTHAMA_DUST_TARGET = 'ashwatthama-dust-situations';

export function ashwatthamaAngerDoubleKey(playerId: string): string {
  return `ashwatthama-anger-double:${playerId}`;
}

export function ashwatthamaBurnSituationsKey(): string {
  return 'ashwatthama-burn-all-situations';
}

export function ashwatthamaExtraSituationDueKey(playerId: string): string {
  return `ashwatthama-extra-situation-due:${playerId}`;
}

export function ashwatthamaDustBonusKey(sourceCardId: string, roundNumber: number): string {
  return `ashwatthama-dust-bonus:${sourceCardId}:${roundNumber}`;
}

export function hasAshwatthamaAngerDouble(state: GameState, playerId: string): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  return r.abilityUsage[ashwatthamaAngerDoubleKey(playerId)] === state.round.roundNumber;
}

export function hasAshwatthamaBurnAllSituations(state: GameState): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  return r.abilityUsage[ashwatthamaBurnSituationsKey()] === state.round.roundNumber;
}

export function ashwatthamaDustBonus(state: GameState, sourceCardId: string): number {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return 0;
  const val = r.abilityUsage[ashwatthamaDustBonusKey(sourceCardId, state.round.roundNumber)];
  return typeof val === 'number' && Number.isFinite(val) && val > 0 ? val : 0;
}

export function isNativeAshwatthamaS1Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (abilityId !== ASHWATTHAMA_CURSE_ABILITY && abilityId !== ASHWATTHAMA_ANGER_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    src.definitionId === ASHWATTHAMA_S1 &&
    src.generatedBy === undefined &&
    src.ownerPlayerId === controllerId &&
    src.controllerPlayerId === controllerId &&
    src.instanceId === `${controllerId}-${ASHWATTHAMA_S1}` &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId) &&
    !isTextSuppressed?.(state, sourceCardId),
  );
}

export function isNativeAshwatthamaS2Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (abilityId !== ASHWATTHAMA_TIME_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    src.definitionId === ASHWATTHAMA_S2 &&
    src.generatedBy === undefined &&
    src.ownerPlayerId === controllerId &&
    src.controllerPlayerId === controllerId &&
    src.instanceId === `${controllerId}-${ASHWATTHAMA_S2}` &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId) &&
    !isTextSuppressed?.(state, sourceCardId),
  );
}

export function isNativeAshwatthamaS3Source(
  state: GameState,
  sourceCardId: string,
  controllerId: string,
  abilityId: string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean,
): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  if (abilityId !== ASHWATTHAMA_DUST_ABILITY) return false;
  const src = state.cards.find(c => c.instanceId === sourceCardId);
  return Boolean(
    src &&
    src.definitionId === ASHWATTHAMA_S3 &&
    src.generatedBy === undefined &&
    src.ownerPlayerId === controllerId &&
    src.controllerPlayerId === controllerId &&
    src.instanceId === `${controllerId}-${ASHWATTHAMA_S3}` &&
    ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId) &&
    !isTextSuppressed?.(state, sourceCardId),
  );
}

/** Non-active situation IDs currently in the situation discard pile. */
export function ashwatthamaDiscardSituationCandidates(state: GameState): string[] {
  const activeIds = new Set<string>();
  if (state.currentSituationCardId) activeIds.add(state.currentSituationCardId);
  for (const extraId of state.extraActiveSituationCardIds ?? []) activeIds.add(extraId);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of state.situationDiscardPile ?? []) {
    if (activeIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result.sort();
}

export function buildAshwatthamaCurseDecision(ctx: EffectContext, id: string): PendingDecision {
  const target: RuleNode = {
    id: ASHWATTHAMA_CURSE_TARGET,
    type: 'choice',
    selection: 'choose',
    count: { min: 1, max: 1 },
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates: ['pay_vp', 'close'],
    min: 1,
    max: 1,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function ashwatthamaCurseLiveCandidates(state: GameState, controllerId: string): string[] {
  const pl = state.players.find(p => p.id === controllerId && p.status === 'active');
  return pl && pl.vp >= 1 ? ['pay_vp', 'close'] : ['close'];
}

export function validAshwatthamaCurseDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean,
): boolean {
  if (state.round.activePhase !== 'battle' && state.round.activePhase !== 'round_end') return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (decision.context.abilityId !== ASHWATTHAMA_CURSE_ABILITY) return false;
  if (!isNativeAshwatthamaS1Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId, isTextSuppressed)) {
    return false;
  }
  return (
    decision.min === 1 &&
    decision.max === 1 &&
    decision.candidates.length >= 1 &&
    decision.candidates.every(id => id === 'pay_vp' || id === 'close')
  );
}

export function buildAshwatthamaExtraSituationDecision(
  state: GameState,
  controllerId: string,
  id: string,
): PendingDecision | undefined {
  const candidates = ashwatthamaDiscardSituationCandidates(state);
  if (candidates.length === 0) return undefined;
  const sourceCardId = `${controllerId}-${ASHWATTHAMA_S2}`;
  const target: RuleNode = {
    id: ASHWATTHAMA_EXTRA_SITUATION_TARGET,
    type: 'choice',
    selection: 'choose',
    count: { min: 1, max: 1 },
  };
  return {
    id,
    controllerId,
    target,
    candidates,
    min: 1,
    max: 1,
    context: {
      sourceCardId,
      abilityId: ASHWATTHAMA_TIME_ABILITY,
      controllerId,
      variables: {},
      selections: {},
    },
    remainingEffects: [],
  };
}

export function validAshwatthamaExtraSituationDecision(state: GameState, decision: PendingDecision): boolean {
  if (state.round.activePhase !== 'round_start') return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (decision.context.abilityId !== ASHWATTHAMA_TIME_ABILITY) return false;
  const expectedSourceId = `${decision.controllerId}-${ASHWATTHAMA_S2}`;
  if (decision.context.sourceCardId !== expectedSourceId) return false;
  const r = state.abilityRuntime;
  if (!r || r.preventEffects || r.abilityUsage[ashwatthamaExtraSituationDueKey(decision.controllerId)] !== state.round.roundNumber) {
    return false;
  }
  const ownsS2 = state.cards.some(c => c.instanceId === expectedSourceId && c.definitionId === ASHWATTHAMA_S2 && c.ownerPlayerId === decision.controllerId);
  if (!ownsS2) return false;
  const expected = ashwatthamaDiscardSituationCandidates(state);
  return (
    expected.length > 0 &&
    decision.min === 1 &&
    decision.max === 1 &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}

export function buildAshwatthamaDustDecision(
  state: GameState,
  ctx: EffectContext,
  id: string,
): PendingDecision {
  const candidates = ashwatthamaDiscardSituationCandidates(state);
  const max = Math.min(3, candidates.length);
  const target: RuleNode = {
    id: ASHWATTHAMA_DUST_TARGET,
    type: 'choice',
    selection: 'choose',
    count: { min: 0, max },
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates,
    min: 0,
    max,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function validAshwatthamaDustDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean,
): boolean {
  if (state.round.activePhase !== 'action') return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (!isNativeAshwatthamaS3Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId, isTextSuppressed)) {
    return false;
  }
  const expected = ashwatthamaDiscardSituationCandidates(state);
  const expectedMax = Math.min(3, expected.length);
  return (
    decision.min === 0 &&
    decision.max === expectedMax &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}
