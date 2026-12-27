import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import type { AbilityDefinitionPack } from './types';
import { civilizationRuin } from './altera-tear';
import { cycleDefinitions, indiaEventDefinition } from './peperoncino-era-cycle';
import { eventPoolComponentAmount } from './event-reward-component-bonus';
import { groupedAt } from './moon-merge';

export type EventPrintedReward =
  | { kind: 'fixed'; value: number }
  | { kind: 'variable' }
  | { kind: 'unknown' };

function fixedPrintedReward(value: unknown): EventPrintedReward {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
    ? { kind: 'fixed', value } : { kind: 'unknown' };
}

/** Definition identity only: never a placement's current VP, an era's X,
 * a modifier or an actual award. Register additional non-catalog families here. */
export function getEventPrintedReward(
  pack: Pick<AbilityDefinitionPack, 'eventCatalog'>, eventCardId: string,
): EventPrintedReward {
  // Civilization Ruins all have printed 4; their definition registry is separate
  // from the ordinary event catalog.
  if (civilizationRuin(eventCardId)) return fixedPrintedReward(4);
  if (eventCardId.startsWith('event.india.')) {
    const definition = indiaEventDefinition(eventCardId);
    if (!definition) return { kind: 'unknown' };
    const value = cycleDefinitions[definition.kind].vp;
    return value === 'X' ? { kind: 'variable' } : fixedPrintedReward(value);
  }
  const catalog = pack.eventCatalog;
  if (!catalog || !Object.prototype.hasOwnProperty.call(catalog, eventCardId)) return { kind: 'unknown' };
  return fixedPrintedReward(catalog[eventCardId]?.printedReward);
}

export interface BattleEventRewardFact {
  /** Internal index in this invocation's physical placement list, not a
   * definition ID or an identifier for any public projection. */
  placementIndex: number;
  printed: EventPrintedReward;
  /** Effective placement pool including current physical-pool modifiers (not climax, fallback, allocation or actual award). */
  placementEffectiveVp: number;
}

/** Retains the scoring producer's existing grouped-field and eligible
 * placement-value boundary. Walk physical placements, not distinct definitions.
 * This is an internal query, not a visibility/zone-operation gate. */
export function collectBattleEventRewardFacts(
  state: GameState, battlefieldId: LocationId,
): BattleEventRewardFact[] {
  const pack = state.abilityRuntime?.pack;
  if (!pack) return [];
  return state.eventPlacements.flatMap((placement, placementIndex) =>
    groupedAt(state, placement.locationId, battlefieldId) && Number.isSafeInteger(placement.victoryPoints)
      ? [{
          placementIndex,
          printed: getEventPrintedReward(pack, placement.eventCardId),
          placementEffectiveVp: eventPoolComponentAmount(state,placement),
        }]
      : []);
}
