import type { AuthoringAbility, AuthoringCard, RuleNode } from './types';
import { hasRequiredAdditionalPlayMarker } from './required-additional-play';

export const CUTTING = 'master.shiki-ryougi.skill.s2';
export const GRASP = 'master.shiki-ryougi.skill.s3';
export const CUTTING_COST = 'joint_play_self_cost_with_named_attack';
export const CUTTING_DISCARD = 'discard_attack_if_matching_owner_deck_bottom_printed_power';
export const CUTTING_ABILITY = 'cutting-printed-power-pair-discard';

function exact(node: RuleNode, fields: readonly string[]): boolean {
  return Object.keys(node).length === fields.length && fields.every(k => Object.prototype.hasOwnProperty.call(node,k));
}
function empty(node: RuleNode): boolean { return exact(node,[]); }
function shell(a: AuthoringAbility): boolean {
  return !a.conditions.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length &&
    empty(a.lifecycle) && empty(a.visibility) &&
    exact(a.responseWindow,['order','passBehavior']) && a.responseWindow.order==='turn_order' &&
    a.responseWindow.passBehavior==='decline_this_window' && a.execution.mode==='automatic' &&
    Array.isArray(a.execution.allowedOperations) && !a.execution.allowedOperations.length;
}
export function isAcceptedCuttingCost(a: AuthoringAbility): boolean {
  const e=a.effects[0];
  return a.id==='cutting-joint-grasp-cost' && a.kind==='passive' &&
    exact(a.activation,['trigger']) && a.activation.trigger==='while_active' &&
    !a.targets.length && empty(a.limit) && shell(a) && a.effects.length===1 && !!e &&
    exact(e,['type','targetDefinitionId','amount']) && e.type===CUTTING_COST && e.targetDefinitionId===GRASP && e.amount===2;
}
export function isAcceptedCuttingDiscard(a: AuthoringAbility): boolean {
  const e=a.effects[0], t=a.targets[0];
  return a.id===CUTTING_ABILITY && a.kind==='phase_action' &&
    exact(a.activation,['phase','opens','requiresSourceState']) && a.activation.phase==='combat' &&
    a.activation.opens==='controller_combat_action_window' && a.activation.requiresSourceState==='active' &&
    shell(a) && exact(a.limit,['type','uses','scope']) && a.limit.type==='per_round' &&
    a.limit.uses===1 && a.limit.scope==='this_card' && a.targets.length===1 && !!t &&
    exact(t,['id','type','scope','count']) && t.id==='selected_attack' && t.type==='card_instance' &&
    !!t.scope && typeof t.scope==='object' && exact(t.scope as RuleNode,['zone']) && (t.scope as RuleNode).zone==='attack_area' &&
    !!t.count && typeof t.count==='object' && exact(t.count as RuleNode,['min','max']) &&
    (t.count as RuleNode).min===1 && (t.count as RuleNode).max===1 &&
    a.effects.length===1 && !!e && exact(e,['type','target']) && e.type===CUTTING_DISCARD && e.target==='selected_attack';
}
export function isAcceptedCuttingAbility(cardId: string | undefined,a: AuthoringAbility): boolean {
  return cardId===CUTTING && (isAcceptedCuttingCost(a) || isAcceptedCuttingDiscard(a));
}
export function containsCuttingNode(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsCuttingNode);
  if (!value || typeof value!=='object') return false;
  const row=value as RuleNode;
  return row.type===CUTTING_COST || row.type===CUTTING_DISCARD || Object.values(row).some(containsCuttingNode);
}
export function cuttingJointCost(def: AuthoringCard | undefined): 2 | undefined {
  return def?.id===CUTTING && hasRequiredAdditionalPlayMarker(def) &&
    def.abilities.filter(isAcceptedCuttingCost).length===1 ? 2 : undefined;
}
// Never evaluate current power, a formula, or missing print as zero.
export function literalPrintedPower(def: AuthoringCard | undefined): number | undefined {
  const power=def?.cardFace.basePower;
  return typeof power==='number' && Number.isSafeInteger(power) && power>=0 ? power : undefined;
}
