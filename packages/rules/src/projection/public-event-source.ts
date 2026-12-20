import type { EventPlacementState, GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import { groupLocation } from '../ability/moon-merge';
import { moonEventEffectLocation } from '../ability/moon-event-locality';

export interface PublicEventSource {
  definitionId:string;
  battlefieldId:LocationId;
  placementLocationId:LocationId;
  name?:string;
  /** Safe public reveal key, when the placement has one. Never use the private selection token. */
  publicRevealId?:string;
}

/** Same source on the live table and frozen at settlement. Not proof the effect paid out. */
export function publicEventSource(state:GameState, placement:EventPlacementState):PublicEventSource|undefined {
  if (placement.visibility.scope!=='public') return;
  const id=placement.eventCardId, pack=state.abilityRuntime?.pack;
  const name=pack?.eventRules?.[id]?.name??pack?.eventCatalog?.[id]?.name;
  return {definitionId:id,placementLocationId:placement.locationId,
    battlefieldId:groupLocation(state,moonEventEffectLocation(state,placement.locationId)),
    ...(name?{name}:{}),...(placement.publicRevealId?{publicRevealId:placement.publicRevealId}:{})};
}
