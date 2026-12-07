import type { GameState } from '../schema/game';
import { isActiveCardSource } from '../core/card-source-state';
import { getEnabledLocations } from '../core/map-engine';
import { immuneToEffectDefeat } from './effect-defeat';
import { isProtectedFromOpponentEffects } from './interpreter';
import { effectiveCardDefinition } from './temporary-attacks';
import type { AuthoringAbility } from './types';
import { isAcceptedSameLocationManaSpendRewardAbility, isAcceptedSelfManaOverflowPowerCloseAbility, isAcceptedOpponentManaOverflowDefeatAbility } from './mana-transaction-semantics';

export * from './mana-transaction-semantics';

function sourceAbilities(state: GameState, predicate: (ability: AuthoringAbility) => boolean) {
  const runtime = state.abilityRuntime;
  if (!runtime) return [] as Array<{ sourceCardId: string; controllerId: string; ability: AuthoringAbility }>;
  const out: Array<{ sourceCardId: string; controllerId: string; ability: AuthoringAbility }> = [];
  for (const source of state.cards) {
    if (source.ownerPlayerId !== source.controllerPlayerId) continue;
    const definition = effectiveCardDefinition(state,source.instanceId);
    if (!definition) continue;
    for (const ability of definition.abilities) {
      if (!predicate(ability)) continue;
      if (ability.activation.requiresSourceState === 'active') {
        if (!isActiveCardSource(state, source.instanceId)) continue;
      } else if (!['skill', 'hand', 'field', 'attack_area'].includes(source.zone) ||
          (['field', 'attack_area'].includes(source.zone) && !isActiveCardSource(state, source.instanceId)) ||
          runtime.cardState[source.instanceId]?.faceDown) {
        continue;
      }
      out.push({ sourceCardId: source.instanceId, controllerId: source.controllerPlayerId, ability });
    }
  }
  return out;
}
function battlefield(state: GameState, locationId: string | undefined): boolean {
  return !!locationId && getEnabledLocations(state.map, state.locationConfig).some((entry) => entry.id === locationId && entry.tags.includes('battlefield'));
}
export interface ManaSpendRewardInstruction { controllerId: string; sourceCardId: string; abilityId: string; amount: 2 }
export function collectSameLocationManaSpendRewards(state: GameState, spenderId: string, amount: number, paymentLocationId?: string): ManaSpendRewardInstruction[] {
  if (state.abilityRuntime?.preventEffects || !Number.isSafeInteger(amount) || amount < 2) return [];
  const spender = state.players.find((candidate) => candidate.id === spenderId && candidate.status === 'active');
  const location = paymentLocationId ?? spender?.locationId;
  if (!spender || !location) return [];
  return sourceAbilities(state, isAcceptedSameLocationManaSpendRewardAbility)
    .filter(({ controllerId }) => controllerId !== spenderId && state.players.some((candidate) =>
      candidate.id === controllerId && candidate.status === 'active' && candidate.locationId === location))
    .map(({ controllerId, sourceCardId, ability }) => ({ controllerId, sourceCardId, abilityId: ability.id, amount: 2 as const }));
}

export function addManaTransactionRoundPower(state: GameState, playerId: string, amount: number): void {
  const runtime = state.abilityRuntime;
  if (!runtime) return;
  if (runtime.roundTotalPowerAdjustments.round !== state.round.roundNumber) {
    runtime.roundTotalPowerAdjustments = {round:state.round.roundNumber,byPlayer:{}};
  }
  const power = runtime.roundTotalPowerAdjustments.byPlayer;
  const next = (power[playerId] ?? 0) + amount;
  if (!Number.isSafeInteger(next)) throw new Error('Invalid mana transaction power.');
  power[playerId] = next;
}

function overflowDefeatSources(state: GameState, recipient: GameState['players'][number]) {
  if (!recipient.locationId || !battlefield(state,recipient.locationId)) return [];
  return sourceAbilities(state,isAcceptedOpponentManaOverflowDefeatAbility).filter(({controllerId}) =>
    controllerId !== recipient.id && state.players.some(controller => controller.id === controllerId &&
      controller.status === 'active' && controller.locationId === recipient.locationId) &&
    !isProtectedFromOpponentEffects(state,recipient.id,controllerId) &&
    !immuneToEffectDefeat(state,recipient.id,recipient.locationId!));
}
export function hasStorageManaOverflowReaction(state: GameState, playerId: string): boolean {
  if (state.abilityRuntime?.preventEffects) return false;
  const recipient = state.players.find(player => player.id === playerId && player.status === 'active');
  return !!recipient && (sourceAbilities(state,isAcceptedSelfManaOverflowPowerCloseAbility).some(source => source.controllerId === playerId) ||
    overflowDefeatSources(state,recipient).length > 0);
}

export function applyStorageManaOverflowReactions(state: GameState, recipientId: string, storageOverflowAmount: number): void {
  const runtime = state.abilityRuntime;
  if (!runtime || runtime.preventEffects || !Number.isSafeInteger(storageOverflowAmount) || storageOverflowAmount <= 0) return;
  const recipient = state.players.find((candidate) => candidate.id === recipientId && candidate.status === 'active');
  if (!recipient) return;

  for (const { sourceCardId, controllerId, ability } of sourceAbilities(state, isAcceptedSelfManaOverflowPowerCloseAbility)) {
    if (controllerId !== recipientId) continue;
    addManaTransactionRoundPower(state, controllerId, 5);
    runtime.cardState[sourceCardId]!.manaOverflowCloseAfterBattle = { round: state.round.roundNumber, sourceAbilityId: ability.id };
    runtime.events.push({ type: 'mana_storage_overflow_power_added', playerId: controllerId, sourceCardId, abilityId: ability.id,
      resource: 'mana', requestedDelta: storageOverflowAmount, delta: 5 });
  }

  for (const { sourceCardId, controllerId, ability } of overflowDefeatSources(state,recipient)) {
    const source = state.cards.find(card => card.instanceId === sourceCardId)!;
    const facts = (runtime.effectDefeats ??= []);
    if (!facts.some(fact => fact.round === state.round.roundNumber && fact.sourceCardId === sourceCardId &&
        fact.controllerId === controllerId && fact.targetPlayerIds.includes(recipientId))) {
      facts.push({round:state.round.roundNumber, battlefieldId:recipient.locationId!, controllerId,
        sourceCardId, sourceDefinitionId:source.definitionId, abilityId:ability.id, targetPlayerIds:[recipientId]});
    }
    runtime.events.push({ type: 'player_defeated_by_mana_overflow', playerId: recipientId, controllerId,
      sourceCardId, abilityId: ability.id, resource: 'mana', requestedDelta: storageOverflowAmount });
  }
}

export function acceptedManaTransactionAbilityAtSource(
  state: GameState,
  sourceCardId: string,
  abilityId: string,
  predicate: (ability: AuthoringAbility) => boolean,
): AuthoringAbility | undefined {
  const source = state.cards.find((candidate) => candidate.instanceId === sourceCardId);
  const definition = source ? effectiveCardDefinition(state,source.instanceId) : undefined;
  const ability = definition?.abilities.find((candidate) => candidate.id === abilityId);
  return ability && predicate(ability) ? ability : undefined;
}
