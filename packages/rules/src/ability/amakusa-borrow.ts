import type { RuleNode } from './types';

export const AMAKUSA_BORROW_CARD = 'servant.amakusa.skill.sc-amakusa-1';
export const AMAKUSA_BORROW_ABILITY = 'sc-amakusa-1.borrow-deck-top';
export const AMAKUSA_BORROW_EFFECT = 'borrow_deck_top_to_attack';
export const AMAKUSA_BORROW_TARGET = 'deck_owner';

function node(value: unknown): RuleNode {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RuleNode : {};
}
function exact(value: unknown, expected: RuleNode): boolean {
  const actual = node(value);
  return Object.keys(actual).length === Object.keys(expected).length &&
    Object.entries(expected).every(([key, entry]) => actual[key] === entry);
}

export function isAmakusaBorrowAbility(cardId: string, value: unknown): boolean {
  const a = node(value);
  if (cardId !== AMAKUSA_BORROW_CARD || a.id !== AMAKUSA_BORROW_ABILITY || a.kind !== 'phase_action' ||
      node(a.execution).mode !== 'automatic' ||
      !exact(a.activation, { phase:'combat', opens:'controller_combat_action_window', requiresSourceState:'active' }) ||
      !exact(a.limit,{type:'per_round',uses:2,scope:'this_card'}) ||
      !Array.isArray(a.cost) || a.cost.length !== 1 || !exact(a.cost[0],{type:'pay_mana',amount:3}) ||
      !Array.isArray(a.targets) || a.targets.length !== 1 ||
      !Array.isArray(a.effects) || a.effects.length !== 1 ||
      !exact(a.effects[0],{type:AMAKUSA_BORROW_EFFECT,target:AMAKUSA_BORROW_TARGET}) ||
      ['conditions','creates','ruleModifiers'].some(key =>
        a[key] !== undefined && (!Array.isArray(a[key]) || (a[key] as unknown[]).length !== 0))) return false;
  const target = node(a.targets[0]);
  return exact(target,{id:AMAKUSA_BORROW_TARGET,type:'player',selector:'all_opponents',count:target.count}) &&
    exact(target.count,{min:1,max:1});
}
