import { ECHO_HUNT, ECHO_HUNT_SETTLED, isPowerEchoAbility } from './power-echoes';
import { isAcceptedOpponentManaOverflowDefeatAbility } from './mana-transaction-capability';
import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import { groupedAt } from './moon-merge';
import { hasActiveRuleModifier } from './interpreter';
import { dissolvedTemporarySource } from './temporary-attacks';
import { isAcceptedDefeatAllEngagedOpponentsAbility } from './joint-battlefield-attack-capability';

export interface EffectDefeat {
  round: number;
  battlefieldId: string;
  controllerId: string;
  sourceCardId: string;
  sourceDefinitionId: string;
  abilityId: string;
  targetPlayerIds: string[];
}

export function immuneToEffectDefeat(state: GameState, playerId: string, battlefieldId: string): boolean {
  return !!state.abilityRuntime && state.players.some(player => player.id === playerId && groupedAt(state, player.locationId, battlefieldId as LocationId)) &&
    (state.abilityRuntime.effectDefeatImmunityRoundByPlayer?.[playerId] === state.round.roundNumber ||
      hasActiveRuleModifier(state, playerId, 'immune_to_defeat', 'add', { requireActivation: true }));
}

export function hasEffectDefeat(state: GameState, playerId: string): boolean {
  return (state.abilityRuntime?.effectDefeats ?? []).some(fact =>
    fact.round === state.round.roundNumber && fact.targetPlayerIds.includes(playerId) &&
    !immuneToEffectDefeat(state, playerId, state.players.find(player => player.id === playerId)?.locationId ?? fact.battlefieldId));
}

export function effectDefeatedPlayerIds(state: GameState, battlefieldId: string): string[] {
  return state.players
    .filter(player => groupedAt(state, player.locationId, battlefieldId as LocationId) && hasEffectDefeat(state, player.id))
    .map(player => player.id);
}

function containsDefeatEffect(input: unknown): boolean {
  if (Array.isArray(input)) return input.some(containsDefeatEffect);
  if (!input || typeof input !== 'object') return false;
  const record = input as Record<string, unknown>;
  return record.type === 'apply_defeat_status' || record.type === 'arm_ceil_half_power_defeat' || record.type === 'departure_attack_or_defeat' ||
    record.type === 'drain_engaged_opponents_mana_or_defeat' ||
    record.type === 'defeat_and_close_attribute_controllers_at_battlefield' ||
    Object.values(record).some(containsDefeatEffect);
}

export function validEffectDefeatState(state: GameState): boolean {
  const runtime = state.abilityRuntime;
  const facts = runtime?.effectDefeats;
  if (facts === undefined) return true;
  if (!Array.isArray(facts)) return false;
  const players = new Set(state.players.map(player => player.id));
  return facts.every(fact => {
    if (!fact || typeof fact !== 'object' || Object.keys(fact).some(key => ![
      'round', 'battlefieldId', 'controllerId', 'sourceCardId', 'sourceDefinitionId', 'abilityId', 'targetPlayerIds',
    ].includes(key))) return false;
    if (fact.round !== state.round.roundNumber || !players.has(fact.controllerId) ||
        !state.map.locations.some(location => location.id === fact.battlefieldId && location.tags.includes('battlefield')) ||
        !Array.isArray(fact.targetPlayerIds) || new Set(fact.targetPlayerIds).size !== fact.targetPlayerIds.length ||
        !fact.targetPlayerIds.every((id: string) => players.has(id))) return false;
    const source = state.cards.find(card => card.instanceId === fact.sourceCardId);
    const producer = runtime?.pack.cards[fact.sourceDefinitionId]?.abilities.find(ability => ability.id === fact.abilityId);
    const dissolved = source ? undefined : dissolvedTemporarySource(state, fact.sourceCardId);
    const validDissolvedSource = dissolved?.details?.definitionId === fact.sourceDefinitionId &&
      dissolved?.controllerId === fact.controllerId;
    return (!!source || validDissolvedSource) && !!producer && (containsDefeatEffect([...producer.effects, ...producer.creates]) ||
      isAcceptedOpponentManaOverflowDefeatAbility(producer) || isAcceptedDefeatAllEngagedOpponentsAbility(producer) ||
      (fact.abilityId===ECHO_HUNT && !!producer.effects[0] && isPowerEchoAbility(fact.sourceDefinitionId,producer,producer.effects[0]!) &&
        fact.targetPlayerIds.length===1 && runtime?.events.some(ev=>ev.type===ECHO_HUNT_SETTLED &&
          ev.sourceCardId===fact.sourceCardId && ev.playerId===fact.controllerId && ev.battlefieldId===fact.battlefieldId &&
          ev.details?.round===String(fact.round) && ev.details.targetId===fact.targetPlayerIds[0])));
  });
}
