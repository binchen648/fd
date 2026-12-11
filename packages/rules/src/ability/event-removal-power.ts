import type { RuleNode } from './types';

export const AMAKUSA_EVENT_POWER_CARD = 'servant.amakusa.skill.sc-amakusa-2';
export const AMAKUSA_EVENT_POWER_ABILITY = 'sc-amakusa-2.zero-convergence';
export const EVENT_PRINTED_VP_SUM = 'printed_vp_sum';
const EVENT_RESULT = 'removedEventPrintedVp';
export const AMAKUSA_EVENT_POWER_VALUE = 'removed_event_power';

function node(value: unknown): RuleNode {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RuleNode : {};
}
function exact(value: unknown, expected: RuleNode): boolean {
  const actual = node(value);
  return Object.keys(actual).length === Object.keys(expected).length &&
    Object.entries(expected).every(([key, entry]) => actual[key] === entry);
}

/** Keep the new automatic move/result contract confined to its initial authoring consumer. */
export function isAmakusaEventPowerInitializer(cardId: string, candidate: unknown): boolean {
  const a = node(candidate);
  if (cardId !== AMAKUSA_EVENT_POWER_CARD || a.id !== AMAKUSA_EVENT_POWER_ABILITY ||
      a.kind !== 'residual' || node(a.execution).mode !== 'automatic' ||
      !exact(a.activation, { trigger: 'on_card_played', opens: 'immediate' }) ||
      !Array.isArray(a.effects) || a.effects.length !== 2 ||
      ['targets','conditions','cost','creates','ruleModifiers'].some(key =>
        a[key] !== undefined && (!Array.isArray(a[key]) || (a[key] as unknown[]).length !== 0))) return false;
  const [move, write] = a.effects.map(node);
  const value = node(write?.value);
  return !!move && !!write &&
    exact(move, { type: 'move_event_card', selection: 'all', face: 'face_up',
      to: move.to, resultMetric: EVENT_PRINTED_VP_SUM, resultVar: EVENT_RESULT }) &&
    exact(move.to, { zone: 'event_outside_game' }) &&
    exact(write, { type: 'store_card_value', id: AMAKUSA_EVENT_POWER_VALUE, value: write.value }) &&
    exact(value, { op: 'multiply', args: value.args }) && Array.isArray(value.args) &&
    value.args.length === 2 && exact(value.args[0], { var: EVENT_RESULT }) && value.args[1] === 2;
}

export function isAmakusaEventPrintedPower(value: unknown): boolean {
  const power = node(value);
  return exact(power, { formula: power.formula, printedExpression: 'X' }) &&
    exact(power.formula, { formulaRef: 'card.storedValue', id: AMAKUSA_EVENT_POWER_VALUE });
}
