import { indiaEventDefinition } from '../ability/peperoncino-era-cycle';
import { HUMAN_WISDOM } from '../ability/event-unified-human-wisdom';
import { PROPER_HUMAN_HISTORY } from '../ability/event-proper-human-history';
import { FAIRY_ROUND_TABLE } from '../ability/event-fairy-round-table';
import { CREATION_DESTRUCTION } from '../ability/event-creation-destruction';
import { ETERNAL_ICE_FLAME } from '../ability/event-eternal-ice-flame';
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
  const developmentEvent = [ETERNAL_ICE_FLAME, CREATION_DESTRUCTION, FAIRY_ROUND_TABLE, PROPER_HUMAN_HISTORY, HUMAN_WISDOM].find(event => event.id === id);
  const name=pack?.eventRules?.[id]?.name??pack?.eventCatalog?.[id]?.name??developmentEvent?.name??indiaEventDefinition(id)?.name;
  return {definitionId:id,placementLocationId:placement.locationId,
    battlefieldId:groupLocation(state,moonEventEffectLocation(state,placement.locationId)),
    ...(name?{name}:{}),...(placement.publicRevealId?{publicRevealId:placement.publicRevealId}:{})};
}
