import { doEventsOfType, doHasProcessedEvent } from '../do-incremental-capture';
import { actualSealUsedThisRound } from './actual-seal-use';
import type { GameState } from '../schema/game';
import type { KnownEffectResult } from './resolution-dataflow';
import type { AbilityEvent, AuthoringAbility, EffectContext, RuleNode } from './types';

export const PERMANENT_RETURNED_SKILL_TUNING_EFFECT = 'permanent_returned_skill_tuning' as const;
export const COMMAND_SEAL_SPENT_THIS_ROUND_CONDITION = 'controller_spent_command_seal_this_round' as const;
export const RETURNED_SKILL_THIS_ROUND_CONSTRAINT = 'returned_to_skill_this_round' as const;

function exactKeys(value: Record<string, unknown>, allowed: readonly string[]): boolean {
  const keys = Object.keys(value);
  return keys.length === allowed.length && keys.every((key) => allowed.includes(key));
}
function runtime(state: GameState) {
  if (!state.abilityRuntime) throw new Error('PERMANENT_SKILL_TUNING_RUNTIME_MISSING');
  return state.abilityRuntime;
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
export function isControllerSpentCommandSealThisRoundCondition(value: RuleNode): boolean {
  return value.type === COMMAND_SEAL_SPENT_THIS_ROUND_CONDITION && exactKeys(value, ['type']);
}
export function isReturnedSkillThisRoundConstraint(value: RuleNode): boolean {
  return value.type === RETURNED_SKILL_THIS_ROUND_CONSTRAINT && exactKeys(value, ['type']);
}
export function isPermanentReturnedSkillTuningEffect(value: RuleNode): boolean {
  return value.type === PERMANENT_RETURNED_SKILL_TUNING_EFFECT &&
    value.target === 'returned_skill' && value.powerDelta === 1 && value.costDelta === -1 &&
    value.minPrintedFraction === 0.5 &&
    exactKeys(value, ['type', 'target', 'powerDelta', 'costDelta', 'minPrintedFraction']);
}
function emptyObject(value: unknown): boolean {
  return record(value) && Object.keys(value).length === 0;
}
function standardResponse(value: unknown): boolean {
  if (!record(value)) return false;
  const keys = Object.keys(value);
  return keys.every((key) => ['order', 'passBehavior'].includes(key)) &&
    (value.order === undefined || value.order === 'turn_order') &&
    (value.passBehavior === undefined || value.passBehavior === 'decline_this_window');
}
function automaticNoOps(ability: AuthoringAbility): boolean {
  return ability.execution.mode === 'automatic' && ability.execution.allowedOperations.length === 0;
}
export function isAcceptedPermanentReturnedSkillTuningAbility(ability: AuthoringAbility): boolean {
  if (ability.kind !== 'forced_trigger' ||
      ability.activation.trigger !== 'round_end' ||
      !exactKeys(ability.activation as unknown as Record<string, unknown>, ['trigger'])) return false;
  if (ability.conditions.length !== 1 || !isControllerSpentCommandSealThisRoundCondition(ability.conditions[0]!)) return false;
  if (ability.targets.length !== 1) return false;
  const target = ability.targets[0]!;
  const scope = target.scope as Record<string, unknown> | undefined;
  const count = target.count as Record<string, unknown> | undefined;
  if (target.id !== 'returned_skill' || target.type !== 'card_instance' ||
      !record(scope) || scope.zone !== 'skill' || scope.owner !== 'controller' || scope.controller !== 'self' ||
      !exactKeys(scope, ['zone', 'owner', 'controller']) ||
      !record(count) || count.min !== 1 || count.max !== 1 || !exactKeys(count, ['min', 'max']) ||
      !Array.isArray(target.constraints) || target.constraints.length !== 1 ||
      !isReturnedSkillThisRoundConstraint(target.constraints[0]!)) return false;
  if (ability.effects.length !== 1 || !isPermanentReturnedSkillTuningEffect(ability.effects[0]!)) return false;
  if (ability.cost.length || ability.ruleModifiers.length || ability.creates.length) return false;
  if (!emptyObject(ability.lifecycle) || !standardResponse(ability.responseWindow) || !emptyObject(ability.visibility)) return false;
  if (!record(ability.limit) || ability.limit.type !== 'per_round' || ability.limit.uses !== 1 || ability.limit.scope !== 'this_card' ||
      !exactKeys(ability.limit as Record<string, unknown>, ['type', 'uses', 'scope'])) return false;
  return automaticNoOps(ability);
}
const PROVIDER = 'master.fou.skill.s1';
const ABILITY = 'fou.mark-of-beast';
const RETURN = 'fou_skill_returned';
const SPEND = 'fou_seal_payment';
const TUNE = 'fou_skill_tuned';
function provider(state: GameState, playerId: string) {
  const r = state.abilityRuntime;
  if (!r?.pack.cards[PROVIDER] || !state.players.some(p => p.id === playerId && p.masterCardId === 'master.fou')) return;
  const card = state.cards.find(c => c.definitionId === PROVIDER && c.ownerPlayerId === playerId &&
    c.controllerPlayerId === playerId && c.zone === 'skill');
  return card && r.pack.cards[PROVIDER]?.abilities.some(a => a.id === ABILITY && isAcceptedPermanentReturnedSkillTuningAbility(a)) ? card : undefined;
}
export function recordFouSealPayment(state: GameState, playerId: string, amount: number, sourceCardId: string): void {
  if (!Number.isSafeInteger(amount) || amount < 1 || !provider(state, playerId)) return;
  const r = runtime(state);
  if (r.events.some(e => e.type === SPEND && e.playerId === playerId && e.details?.round === String(state.round.roundNumber))) return;
  r.events.push({ type: SPEND, playerId, sourceCardId, resource: 'command_seals', delta: -amount,
    details: { round: String(state.round.roundNumber) } });
}
export function controllerSpentCommandSealThisRound(state: GameState, playerId: string): boolean {
  const r = state.abilityRuntime;
  const round = String(state.round.roundNumber);
  return actualSealUsedThisRound(state,playerId) || !!r?.events.some(e => e.playerId === playerId &&
    e.details?.round === round && (
      (e.type === SPEND && e.resource === 'command_seals' && Number(e.delta) <= -1) ||
      (e.type === 'amakusa_voluntary_entry_seal_paid' && e.abilityId === 'amakusa.s3.voluntary-entry' &&
        e.resource === 'command_seals' && e.delta === -1 && typeof e.before === 'number' &&
        Number.isSafeInteger(e.before) && e.before > 0 && e.after === e.before - 1 &&
        typeof e.controllerId === 'string' && e.controllerId !== playerId &&
        state.cards.some(c => c.instanceId === e.sourceCardId && c.definitionId === 'master.amakusa.skill.s3' &&
          c.ownerPlayerId === e.controllerId)) ||
      (e.type === 'morgan_avalon_seal_paid' && e.abilityId === 'servant.morgan.skill.sc-morgan-2.advance-veil' &&
        e.delta === -1 && (e.resource === 'command_seals' || typeof e.details?.rulerSealId === 'string'))
    ));
}
function isSkill(state: GameState, definitionId: string): boolean {
  const type = state.abilityRuntime?.pack.cards[definitionId]?.cardType;
  return type === 'servant_skill' || type === 'master_skill';
}
export function recordFouSkillReturn(state: GameState, instanceId: string, fromZone: string, knownReturn = false): void {
  const r = state.abilityRuntime;
  if (!r?.pack.cards[PROVIDER] || !['attack_area', 'field', 'discard', 'hand', 'removed_from_game'].includes(fromZone)) return;
  const card = state.cards.find(c => c.instanceId === instanceId);
  if (!card || !provider(state, card.ownerPlayerId) || !isSkill(state,card.definitionId) ||
      card.zone !== 'skill' || card.ownerPlayerId !== card.controllerPlayerId ||
      (fromZone === 'removed_from_game' && !knownReturn && !r.cardState[instanceId]?.playedRound)) return;
  if (!r.events.some(e => e.type === RETURN && e.playerId === card.ownerPlayerId &&
      e.cardInstanceId === instanceId && e.details?.round === String(state.round.roundNumber))) {
    r.events.push({ type: RETURN, playerId: card.ownerPlayerId, cardInstanceId: instanceId, fromZone,
      toZone: 'skill', movedCount: 1, details: { round: String(state.round.roundNumber) } });
  }
}
/** Only server-validated, successfully committed moves of extant physical cards qualify. */
export function observeFouTypedSkillReturns(before: GameState, after: GameState, results: readonly KnownEffectResult[]): void {
  if (!after.abilityRuntime?.pack.cards[PROVIDER]) return;
  const appliedMoves = results.filter(e => e.status === 'applied' &&
    ['close_source_card','move_source_card','move_card'].includes(e.effectType));
  if (appliedMoves.length === 0) return;
  const priorById = new Map(before.cards.map(c => [c.instanceId,c] as const));
  const afterById = new Map(after.cards.map(c => [c.instanceId,c] as const));
  function completedReturn(id: string, reportedFrom?: string): void {
    const prior = priorById.get(id), next = afterById.get(id);
    if (!prior || !next || next.ownerPlayerId !== prior.ownerPlayerId || next.zone !== 'skill') return;
    recordFouSkillReturn(after,id,reportedFrom ?? prior.zone);
  }
  for (const e of appliedMoves) {
    if (e.effectType === 'close_source_card' && e.payload.toZone === 'skill' && e.payload.closedCount === 1) {
      completedReturn(e.payload.cardInstanceId,e.payload.fromZone);
    } else if (e.effectType === 'move_source_card' && e.payload.toZone === 'skill' && e.payload.movedCount === 1) {
      completedReturn(e.payload.cardInstanceId,e.payload.fromZone);
    } else if (e.effectType === 'move_card') {
      for (const id of e.payload.movedCardIds) completedReturn(id);
    }
  }
}
function wasReturned(state: GameState, instanceId: string, playerId: string, round: number): boolean {
  return !!state.abilityRuntime?.events.some(e => (e.type === RETURN || e.type === 'card_returned_by_definition') &&
    e.playerId === playerId && e.cardInstanceId === instanceId && e.fromZone !== 'skill' &&
    e.toZone === 'skill' && e.movedCount === 1 && e.details?.round === String(round));
}
export function fouReturnedSkill(state: GameState, instanceId: string, playerId: string): boolean {
  const card = state.cards.find(c => c.instanceId === instanceId);
  return !!card && card.zone === 'skill' && card.ownerPlayerId === playerId && card.controllerPlayerId === playerId &&
    isSkill(state, card.definitionId) && wasReturned(state, instanceId, playerId, state.round.roundNumber);
}
export function canRunFouTuning(state: GameState, sourceId: string, playerId: string, event?: AbilityEvent): boolean {
  return state.round.activePhase === 'round_end' && event?.type === 'round_end' &&
    !!doHasProcessedEvent(state.abilityRuntime?.processedEvents, event.id) && provider(state, playerId)?.instanceId === sourceId &&
    controllerSpentCommandSealThisRound(state, playerId) &&
    !state.abilityRuntime!.events.some(e => e.type === TUNE && e.sourceCardId === sourceId &&
      e.details?.round === String(state.round.roundNumber)) &&
    state.cards.some(c => fouReturnedSkill(state, c.instanceId, playerId));
}
export function applyFouTuning(state: GameState, ctx: EffectContext, ability: AuthoringAbility): boolean {
  const selection = ctx.selections.returned_skill;
  if (!isAcceptedPermanentReturnedSkillTuningAbility(ability) || !canRunFouTuning(state,ctx.sourceCardId,ctx.controllerId,ctx.event) ||
      selection?.length !== 1 || !fouReturnedSkill(state,selection[0]!,ctx.controllerId)) return false;
  runtime(state).events.push({ type: TUNE, playerId: ctx.controllerId, sourceCardId: ctx.sourceCardId,
    abilityId: ctx.abilityId, cardInstanceId: selection[0]!, details: { round: String(state.round.roundNumber) } });
  return true;
}
export function fouTuningCount(state: GameState, instanceId: string): number {
  const r = state.abilityRuntime;
  if (!r?.pack.cards[PROVIDER]) return 0;
  return doEventsOfType(r.events, TUNE).filter(e => e.type === TUNE && e.cardInstanceId === instanceId).length;
}
export function fouTuningCost(state: GameState, id: string, cost: number, printed: number): number {
  const marks = fouTuningCount(state,id);
  return marks ? Math.min(cost, Math.max(Math.ceil(printed / 2), cost - marks)) : cost;
}
export function validFouTuningForRestore(state: GameState): boolean {
  const r = state.abilityRuntime;
  if (!r) return true;
  const seen = new Set<string>();
  for (const e of r.events) {
    if (e.type !== TUNE) continue;
    const from = state.cards.find(c => c.instanceId === e.sourceCardId);
    const card = state.cards.find(c => c.instanceId === e.cardInstanceId);
    const round = Number(e.details?.round);
    const key = JSON.stringify([e.sourceCardId,round]);
    if (!from || from.definitionId !== PROVIDER || from.ownerPlayerId !== e.playerId || e.abilityId !== ABILITY ||
        !card || !isSkill(state,card.definitionId) || !e.playerId || !Number.isSafeInteger(round) ||
        round < 1 || round > state.round.roundNumber || seen.has(key) ||
        !wasReturned(state,card.instanceId,e.playerId,round)) return false;
    seen.add(key);
  }
  return true;
}
