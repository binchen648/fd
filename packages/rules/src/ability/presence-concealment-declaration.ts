import type { AuthoringAbility } from './types';

const ids = new Set([
  'sc-hassan-1.presence-concealment', 'sc-hassanhf-3.presence-concealment',
  'sc-hassanser-1.presence-concealment', 'sc-stheno-1.presence-concealment',
  'sc-kotarou-1.presence-concealment', 'sc-corday-1.presence-concealment',
  'sc-kama-3.presence-concealment', 'sc-danzou-3.presence-concealment',
  'sc-izou-3.presence-concealment', 'sion.new-chaldea.concealment.1',
]);

export function isPresenceConcealmentDeclaration(a: AuthoringAbility): boolean {
  return ids.has(a.id) && a.kind === 'phase_action' &&
    a.activation.phase === 'combat' && a.activation.opens === 'controller_combat_action_window' &&
    a.activation.requiresSourceState === 'active' && Object.keys(a.activation).length === 3 &&
    !a.conditions.length && !a.targets.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length &&
        !Object.keys(a.lifecycle).length && !Object.keys(a.visibility).length &&
    Object.keys(a.responseWindow).every(k => k === 'order' || k === 'passBehavior') &&
    (a.responseWindow.order === undefined || a.responseWindow.order === 'turn_order') &&
    (a.responseWindow.passBehavior === undefined || a.responseWindow.passBehavior === 'decline_this_window') &&
    a.effects.length === 1 && a.effects[0]?.type === 'defeat_highest_power_opponents' &&
    Object.keys(a.effects[0]).length === 1 &&
    a.limit.type === 'per_round' && a.limit.uses === 1 && a.limit.scope === 'this_card' &&
    Object.keys(a.limit).length === 3 && a.execution.mode === 'automatic';
}
