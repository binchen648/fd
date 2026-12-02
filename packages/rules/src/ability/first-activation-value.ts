import type { GameState } from '../schema/game';
import { isActiveCardSource } from '../core/card-source-state';

const EFFECT = 'activate_source_skill_and_gain_first_activation_round_vp';
const object = (value: unknown): Record<string, unknown> => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};

export function hasFirstActivationRoundInitializer(card: unknown): boolean {
  const containsEffect = (input: unknown): boolean => {
    if (Array.isArray(input)) return input.some(containsEffect);
    const effect = object(input);
    if (effect.type === EFFECT) return true;
    if (effect.type === 'branch' && Array.isArray(effect.branches)) {
      return effect.branches.some(branch => containsEffect(object(branch).then) || containsEffect(object(branch).else));
    }
    return (effect.type === 'create_card' || effect.type === 'increase_this_card_mana_cost') && containsEffect(effect.then);
  };
  const abilities = object(card).abilities;
  return Array.isArray(abilities) && abilities.some(ability => containsEffect(object(ability).effects) || containsEffect(object(ability).creates));
}

/** Existing stored-value syntax, initialized natively rather than by on-play effects. */
export function firstActivationStoredValueId(card: unknown): string | undefined {
  if (!hasFirstActivationRoundInitializer(card)) return undefined;
  const power = object(object(card).cardFace).basePower;
  const wrapper = object(power), ref = object(wrapper.formula);
  return Object.keys(wrapper).every(key => key === 'formula' || key === 'printedExpression') &&
    Object.keys(ref).length === 2 && ref.formulaRef === 'card.storedValue' && typeof ref.id === 'string'
    ? ref.id : undefined;
}

/** Write only at activation boundaries; a query must never initialize this ledger. */
export function recordFirstActivationRound(state: GameState, instanceId: string): number | undefined {
  const runtime = state.abilityRuntime;
  const source = state.cards.find(card => card.instanceId === instanceId);
  if (!runtime || !source || !hasFirstActivationRoundInitializer(runtime.pack.cards[source.definitionId])) return undefined;
  const saved = runtime.firstActivationRoundByCard?.[instanceId];
  if (saved !== undefined) {
    if (!Number.isSafeInteger(saved) || saved < 1 || saved > state.round.roundNumber) throw new Error('Invalid captured first activation round');
    return saved;
  }
  if (!isActiveCardSource(state, instanceId)) return undefined;
  const round = state.round.roundNumber;
  if (!Number.isSafeInteger(round) || round < 1) throw new Error('Invalid first activation round');
  (runtime.firstActivationRoundByCard ??= {})[instanceId] = round;
  return round;
}
