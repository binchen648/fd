import type { AuthoringAbility, RuleNode } from './types';

export const SHINJI_GRAIL_CORE = 'master.shinji.skill.ascension';
export const SHINJI_GRAIL_ABILITY = 'shinji.ascension.grail-core';
export const SHINJI_GRAIL_MARKER = 'shinji_grail_core';
export const SHINJI_GRAIL_LOSS = 'shinji_grail_core_victory_points_lost';

export function isShinjiGrailMarker(effect: RuleNode): boolean {
  return effect.type === SHINJI_GRAIL_MARKER;
}

export function isShinjiGrailAbility(a: AuthoringAbility, definitionId: string): boolean {
  return definitionId === SHINJI_GRAIL_CORE && a.id === SHINJI_GRAIL_ABILITY && a.kind === 'passive' &&
    a.activation.trigger === 'while_active' && Object.keys(a.activation).length === 1 &&
    a.effects.length === 1 && isShinjiGrailMarker(a.effects[0]!) && Object.keys(a.effects[0]!).length === 1 &&
    [a.conditions,a.targets,a.cost,a.ruleModifiers,a.creates,a.execution.allowedOperations].every(items => items.length === 0) &&
    !a.bindings?.length && [a.lifecycle,a.limit,a.visibility].every(record => Object.keys(record).length === 0) &&
    a.responseWindow.order === 'turn_order' && a.responseWindow.passBehavior === 'decline_this_window' &&
    Object.keys(a.responseWindow).length === 2 &&
    a.execution.mode === 'automatic';
}
