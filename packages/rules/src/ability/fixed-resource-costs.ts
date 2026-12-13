import type { RuleNode, SafeEvent } from './types';

export type FixedResourceCost = { resource: 'victory_points' | 'command_seals' | 'mana'; amount: number; nominalSeals?:number };
export const fixedResourceCostTypes = ['pay_victory_points', 'pay_command_seals'] as const;

export function hasFixedResourceCosts(costs: readonly RuleNode[]): boolean {
  return costs.some(cost => (fixedResourceCostTypes as readonly unknown[]).includes(cost.type));
}

/** Fixed, controller-paid costs only. Mixed legacy and variable contracts stay unsupported. */
export function fixedResourceCosts(costs: readonly RuleNode[], variables?: Readonly<Record<string, unknown>>): FixedResourceCost[] | undefined {
  if (!costs.length) return undefined;
  const totals = new Map<FixedResourceCost['resource'], number>();
  for (const cost of costs) {
    const resource = cost.type === 'pay_victory_points' ? 'victory_points'
      : cost.type === 'pay_command_seals' ? 'command_seals' : undefined;
    const v = cost.amount;
    const ref = resource === 'victory_points' && v && typeof v === 'object' && !Array.isArray(v)
      && Object.keys(v).length === 1 && 'var' in v && typeof v.var === 'string' && /^[A-Za-z][A-Za-z0-9_]*$/.test(v.var)
      ? v.var : undefined;
    // Unbound inspection is a lower-bound preview only. Payment always supplies its exact context.
    const selected = ref ? (variables === undefined ? 0 : Object.prototype.hasOwnProperty.call(variables, ref) ? variables[ref] : undefined) : v;
    if (!resource || Object.keys(cost).some(key => key !== 'type' && key !== 'amount') ||
        typeof selected !== 'number' || !Number.isSafeInteger(selected) || selected < 0) return undefined;
    const amount = (totals.get(resource) ?? 0) + selected;
    if (!Number.isSafeInteger(amount)) return undefined;
    totals.set(resource, amount);
  }
  return [...totals].map(([resource, amount]) => ({ resource, amount }));
}

/** Receipts are classified costs, never ordinary command-spell uses or generic losses. */
export function resourceCostReceipt(
  events: readonly SafeEvent[], key: string, playerId: string, sourceCardId: string,
  abilityId: string, costs: readonly FixedResourceCost[],
): 'unpaid' | 'paid' | 'invalid' {
  const receipts = events.filter(event => event.type === 'ability_cost_paid' && event.details?.paymentKey === key);
  if (!receipts.length) return 'unpaid';
  if (receipts.length !== costs.length) return 'invalid';
  return costs.every(cost => receipts.filter(event => event.playerId === playerId && event.sourceCardId === sourceCardId &&
    event.abilityId === abilityId && event.resource === cost.resource && event.delta === -cost.amount &&
    (cost.nominalSeals === undefined ? event.details?.nominalSeals === undefined : event.details?.nominalSeals===String(cost.nominalSeals)) &&
    Number.isSafeInteger(event.before) && Number.isSafeInteger(event.after) && event.before! - event.after! === cost.amount).length === 1)
    ? 'paid' : 'invalid';
}
