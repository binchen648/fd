import type { GameState } from '../schema/game';
import type { AuthoringAbility } from './types';

export const SHIROU_MASTER = 'master.shirou-emiya';
export const SHIROU_AVALON_CARD = 'master.shirou-emiya.skill.s3';
export const SHIROU_AVALON_ABILITY = 'shirou.avalon.first-elimination';
export const SHIROU_AVALON_EFFECT = 'shirou_first_elimination_rescue';
export const SHIROU_AVALON_RECEIPT = 'shirou_avalon_elimination_prevented';

const empty = (value: object) => Object.keys(value).length === 0;
const usageKey = (id: string) => SHIROU_AVALON_ABILITY + ':' + id;

export function isExactShirouAvalonAbility(ability: AuthoringAbility): boolean {
  const [effect] = ability.effects;
  return ability.id === SHIROU_AVALON_ABILITY && ability.kind === 'passive' &&
    ability.activation.trigger === 'while_active' && Object.keys(ability.activation).length === 1 &&
    ability.effects.length === 1 && effect?.type === SHIROU_AVALON_EFFECT && Object.keys(effect).length === 1 &&
    !ability.conditions.length && !ability.targets.length && !ability.cost.length &&
    !ability.creates.length && !ability.ruleModifiers.length && !ability.bindings?.length &&
    empty(ability.lifecycle) && empty(ability.visibility) &&
    Object.entries(ability.responseWindow).every(([key, value]) =>
      (key === 'order' && value === 'turn_order') || (key === 'passBehavior' && value === 'decline_this_window')) &&
    ability.limit.type === 'per_game' && ability.limit.uses === 1 &&
    ability.limit.scope === 'this_card' && Object.keys(ability.limit).length === 3 &&
    ability.execution.mode === 'automatic' && !ability.execution.allowedOperations.length;
}

/** A prediction used only with actual round-end elimination candidates.
 * Do not consume the passive while another player's response window is pending.
 */
export function shirouAvalonCanPrevent(state: GameState, id: string): boolean {
  const runtime = state.abilityRuntime;
  if (!runtime || runtime.preventEffects || state.round.activePhase !== 'round_end' ||
      ![8, 9, 10].includes(state.round.roundNumber) || runtime.usedAbilities[usageKey(id)] !== undefined) return false;
  const player = state.players.find(candidate => candidate.id === id);
  if (player?.status !== 'active' || player.masterCardId !== SHIROU_MASTER) return false;
  const card = state.cards.find(candidate => candidate.instanceId === id + '-' + SHIROU_AVALON_CARD &&
    candidate.definitionId === SHIROU_AVALON_CARD && candidate.ownerPlayerId === id &&
    candidate.controllerPlayerId === id && candidate.zone === 'skill' && !candidate.generatedBy);
  const definition = runtime.pack.cards[SHIROU_AVALON_CARD];
  return !!card && runtime.cardState[card.instanceId]?.faceDown !== true &&
    definition?.cardType === 'master_skill' && 'ownerId' in definition && definition.ownerId === SHIROU_MASTER &&
    definition.abilities.some(isExactShirouAvalonAbility);
}

export function settleShirouAvalon(state: GameState, eliminatedIds: readonly string[]): string[] {
  return eliminatedIds.filter(id => {
    if (!shirouAvalonCanPrevent(state, id)) return true;
    const runtime = state.abilityRuntime!;
    const player = state.players.find(candidate => candidate.id === id)!;
    const before = player.mana;
    player.mana = 0;
    runtime.usedAbilities[usageKey(id)] = state.round.roundNumber;
    runtime.events.push({
      type: SHIROU_AVALON_RECEIPT, roundNumber: state.round.roundNumber,
      playerId: id, sourceCardId: id + '-' + SHIROU_AVALON_CARD, abilityId: SHIROU_AVALON_ABILITY,
      resource: 'mana', before, after: 0, delta: -before || 0,
    });
    return false;
  });
}
