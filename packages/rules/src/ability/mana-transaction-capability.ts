import { alicePhantom, presentInExactField } from './alice-play-and-loss';
import { groupedAt, groupLocation } from './moon-merge';
import type { LocationId } from '../schema/location';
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
export interface ManaSpendRewardInstruction { controllerId: string; sourceCardId: string; abilityId: string; amount: 2; locationId: LocationId }
export function collectSameLocationManaSpendRewards(state: GameState, spenderId: string, amount: number, paymentLocationId?: string): ManaSpendRewardInstruction[] {
  if (state.abilityRuntime?.preventEffects || !Number.isSafeInteger(amount) || amount < 2) return [];
  const spender = state.players.find((candidate) => candidate.id === spenderId && candidate.status === 'active');
  if (!spender) return [];
  return sourceAbilities(state, isAcceptedSameLocationManaSpendRewardAbility).flatMap(({controllerId,sourceCardId,ability})=>{
    const controller=state.players.find(p=>p.id===controllerId && p.id!==spenderId && p.status==='active');
    const field=controller?.locationId;
    if (!field || (paymentLocationId!==undefined ? paymentLocationId!==field : !presentInExactField(state,spenderId,spender.locationId,field))) return [];
    return [{controllerId,sourceCardId,abilityId:ability.id,amount:2 as const,locationId:field}];
  });
}

export function addManaTransactionRoundPower(state: GameState, playerId: string, amount: number) {
  const runtime = state.abilityRuntime;
  if (!runtime) return;
  if (runtime.roundTotalPowerAdjustments.round !== state.round.roundNumber) {
    runtime.roundTotalPowerAdjustments = {round:state.round.roundNumber,byPlayer:{}};
  }
  const power = runtime.roundTotalPowerAdjustments.byPlayer;
  const before=power[playerId]??0;
  const next = before + amount;
  if (!Number.isSafeInteger(next)) throw new Error('Invalid mana transaction power.');
  power[playerId] = next;
  return {before,after:next};
}

function overflowDefeatSources(state: GameState, recipient: GameState['players'][number]) {
  const closed=(state as GameState & {modeState?:{closedLocations?:LocationId[]}}).modeState?.closedLocations??[];
  return sourceAbilities(state,isAcceptedOpponentManaOverflowDefeatAbility).flatMap(source=>{
    const location=state.players.find(p=>p.id===source.controllerId && p.id!==recipient.id && p.status==='active')?.locationId;
    if (!location || closed.includes(location)) return [];
    const field=groupLocation(state,location);
    if (closed.includes(field) || !battlefield(state,field) ||
        ![recipient.locationId,alicePhantom(state,recipient.id)?.location].some(l=>l && !closed.includes(l) && groupedAt(state,l,field)) ||
        isProtectedFromOpponentEffects(state,recipient.id,source.controllerId,location) || immuneToEffectDefeat(state,recipient.id,field)) return [];
    return [{...source,field}];
  });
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
    const roundPower=addManaTransactionRoundPower(state, controllerId, 5);
    runtime.cardState[sourceCardId]!.manaOverflowCloseAfterBattle = { round: state.round.roundNumber, sourceAbilityId: ability.id };
    runtime.events.push({ type: 'mana_storage_overflow_power_added', playerId: controllerId, sourceCardId, abilityId: ability.id,
      requestedDelta: storageOverflowAmount, ...(roundPower?{roundPower}:{}) });
  }

  for (const { sourceCardId, controllerId, ability, field } of overflowDefeatSources(state,recipient)) {
    const source = state.cards.find(card => card.instanceId === sourceCardId)!;
    const facts = (runtime.effectDefeats ??= []);
    if (!facts.some(fact => fact.round === state.round.roundNumber && fact.sourceCardId === sourceCardId &&
        fact.controllerId === controllerId && fact.targetPlayerIds.includes(recipientId))) {
      facts.push({round:state.round.roundNumber, battlefieldId:field, controllerId,
        sourceCardId, sourceDefinitionId:source.definitionId, abilityId:ability.id, targetPlayerIds:[recipientId]});
      runtime.events.push({ type:'player_defeated_by_mana_overflow', playerId:recipientId, controllerId,
        sourceCardId, abilityId:ability.id, battlefieldId:field, requestedDelta:storageOverflowAmount });
    }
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
