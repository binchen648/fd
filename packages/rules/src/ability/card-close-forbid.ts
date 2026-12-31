import { alteraProtectsAttack } from './altera-tear';
import { isArashStellaCloseProtected } from './arash-stella';
import { protectedOpponentCard } from './opponent-card-zone-protection';
import type { GameState } from '../schema/game';
import { isActiveCardSource } from '../core/card-source-state';
import type { RuleNode } from './types';

function node(value: unknown): RuleNode {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as RuleNode : {};
}
function nodes(value: unknown): RuleNode[] { return Array.isArray(value) ? value.map(node) : []; }
function str(value: unknown): string { return typeof value === 'string' ? value : ''; }

/**
 * FB2-42: one exact, identity-free close-forbid selector.
 *
 * Definition sets are normalized as multiple modifiers, each with one structural
 * has_card_id constraint. This deliberately does not admit wildcard, list,
 * attribute, relationship, or non-round close immunity.
 */
export function isAcceptedControlledCardCloseForbidModifier(modifier: RuleNode): boolean {
  if (modifier.operation !== 'forbid' || modifier.rule !== 'card_close') return false;
  const scope = node(modifier.scope);
  const constraints = nodes(scope.constraints);
  const lifecycle = node(modifier.lifecycle);
  if (str(scope.controller) !== 'self' ||
    !Object.keys(scope).every((key) => ['controller', 'constraints'].includes(key))) return false;
  if (constraints.length !== 1) return false;
  const constraint = constraints[0]!;
  if (constraint.type !== 'has_card_id' || !str(constraint.cardId) ||
    !Object.keys(constraint).every((key) => ['type', 'cardId'].includes(key))) return false;
  if (lifecycle.duration !== 'this_round' ||
    !Object.keys(lifecycle).every((key) => key === 'duration')) return false;
  return Object.keys(modifier).every((key) =>
    ['id', 'printedClause', 'operation', 'rule', 'scope', 'lifecycle'].includes(key));
}

export const BOUDICA_CLOSE_PROTECTION = 'servant.boudica.skill.sc-boudica-1.opponent-close-protection';
const BOUDICA_WHEEL = 'servant.boudica.skill.sc-boudica-1';

export function isBoudicaOpponentCloseProtection(value: unknown, definitionId: string): boolean {
  const a = node(value), activation = node(a.activation), execution = node(a.execution);
  const m = nodes(a.ruleModifiers)[0], scope = node(m?.scope);
  return definitionId === BOUDICA_WHEEL && a.id === BOUDICA_CLOSE_PROTECTION && a.kind === 'passive' &&
    execution.mode === 'automatic' && nodes(execution.allowedOperations).length === 0 &&
    (!Array.isArray(execution.allowedOperations) || execution.allowedOperations.length === 0) &&
    activation.trigger === 'while_active' && activation.requiresSourceState === 'active' && Object.keys(activation).length === 2 &&
    ['conditions','targets','effects','creates','cost','bindings'].every(key => nodes(a[key]).length === 0) &&
    ['lifecycle','limit','visibility'].every(key => Object.keys(node(a[key])).length === 0) &&
    Object.entries(node(a.responseWindow)).every(([key, value]) =>
      (key === 'order' && value === 'turn_order') || (key === 'passBehavior' && value === 'decline_this_window')) &&
    nodes(a.ruleModifiers).length === 1 && m?.rule === 'card_close' && m.operation === 'forbid' &&
    Object.keys(m).length === 3 && scope.controller === 'self' && scope.initiator === 'opponent' && Object.keys(scope).length === 2;
}

/** Actor, when supplied, is the server-derived effect initiator, not the decision submitter. */
export function isBoudicaOpponentCloseForbidden(state: GameState, cardInstanceId: string, initiatorId?: string): boolean {
  if (!initiatorId || !state.players.some(p => p.id === initiatorId)) return false;
  const r = state.abilityRuntime, target = state.cards.find(c => c.instanceId === cardInstanceId);
  if (!r || !target || initiatorId === target.controllerPlayerId || !isActiveCardSource(state, cardInstanceId)) return false;
  const definition = r.pack.cards[BOUDICA_WHEEL];
  return !!definition?.abilities.some(a => isBoudicaOpponentCloseProtection(a, definition.id)) &&
    state.cards.some(c => c.definitionId === BOUDICA_WHEEL && c.controllerPlayerId === target.controllerPlayerId &&
      !r.cardState[c.instanceId]?.temporaryAttack && isActiveCardSource(state, c.instanceId));
}

/** Server-owned runtime query used immediately before a close-source mutation. */
export function isCardCloseForbidden(state: GameState, cardInstanceId: string, initiatorId?: string): boolean {
  const runtime = state.abilityRuntime;
  if (!runtime) return false;
  const target = state.cards.find((candidate) => candidate.instanceId === cardInstanceId);
  if (!target) return false;
  const currentRound = state.round.roundNumber;
  if (!Number.isSafeInteger(currentRound) || currentRound < 1) return false;

  if (alteraProtectsAttack(state,cardInstanceId) || isArashStellaCloseProtected(state, cardInstanceId) || protectedOpponentCard(state,target,initiatorId) || isBoudicaOpponentCloseForbidden(state, cardInstanceId, initiatorId)) return true;

  for (const ongoing of runtime.ongoingEffects) {
    if (ongoing.duration !== 'this_round' || ongoing.startRound !== currentRound ||
      ongoing.expiresAtRound !== currentRound + 1) continue;
    if (ongoing.sourceMustRemainActive !== false && !isActiveCardSource(state, ongoing.sourceCardId)) continue;
    if (ongoing.sourceValidityPolicyId) continue;
    if (ongoing.controllerId !== target.controllerPlayerId) continue;
    for (const installed of ongoing.ruleModifiers) {
      const modifier = installed.definition;
      if (!isAcceptedControlledCardCloseForbidModifier(modifier)) continue;
      const constraint = nodes(node(modifier.scope).constraints)[0]!;
      if (str(constraint.cardId) === target.definitionId) return true;
    }
  }
  return false;
}