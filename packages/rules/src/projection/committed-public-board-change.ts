import type { SafeEvent } from '../ability/types';
import type { EventPlacementState, GameState } from '../schema/game';
import { getEnabledLocations } from '../core/map-engine';
import { civilizationRuin } from '../ability/altera-tear';
import { indiaEventDefinition } from '../ability/peperoncino-era-cycle';

type EventChange = {
  change: 'event_removed' | 'event_placed' | 'event_challenged';
  locationId: string;
  eventName?: string;
};
export type PublicBoardChange = EventChange;
export type CommittedPublicBoardChange = PublicBoardChange & { kind: 'public_board_change'; actor: string };
export const PUBLIC_BOARD_CHANGE = 'public_board_change_committed';

function validLocation(state: GameState, id: string) {
  return getEnabledLocations(state.map,state.locationConfig).some(location=>location.id===id);
}

/** Called at the successful authoritative write, never from a target preview. */
type PlacementProvenance = { sourceCardId:string; abilityId:string; resultId:string };
type CommittedPlacementWitness = PlacementProvenance & { cardInstanceId:string; roundNumber:number };
function appendPublicBoardChange(state: GameState, actor: string, change: PublicBoardChange, witness?:CommittedPlacementWitness): void {
  if (!state.abilityRuntime || !state.players.some(player=>player.id===actor) || !validLocation(state,change.locationId)) return;
  state.abilityRuntime.events.push({type:PUBLIC_BOARD_CHANGE,playerId:actor,visibility:'public',details:{...change},...(witness??{})});
}

/** Original public-only API; a physical witness can only be derived by the validated placement writer below. */
export function recordPublicBoardChange(state:GameState,actor:string,change:PublicBoardChange):void {
  appendPublicBoardChange(state,actor,change);
}

/** A hidden physical placement is only a public anonymous back, even if it is later revealed. */
export function recordPublicEventPlacementChange(state: GameState, actor: string, change: EventChange['change'],
  placement: EventPlacementState, provenance?:PlacementProvenance): void {
  if(provenance&&(change!=='event_placed'||!state.eventPlacements.includes(placement)||placement.visibility.scope!=='public'||!placement.ruleInstanceId))
    throw Error('A placement witness requires the real committed public event');
  const id=placement.eventCardId;
  const pack=state.abilityRuntime?.pack;
  const name=placement.visibility.scope==='public' ?
    pack?.eventRules?.[id]?.name ?? pack?.eventCatalog?.[id]?.name ?? civilizationRuin(id)?.name ?? indiaEventDefinition(id)?.name : undefined;
  appendPublicBoardChange(state,actor,{change,locationId:placement.locationId,
    ...(name && name!==id?{eventName:name}:{})},provenance?{...provenance,cardInstanceId:placement.ruleInstanceId!,roundNumber:state.round.roundNumber}:undefined);
}

/** Read the frozen public receipt only; don't infer visibility from current placements. */
export function committedPublicBoardChange(state: GameState, event: SafeEvent): CommittedPublicBoardChange | undefined {
  if (event.type!==PUBLIC_BOARD_CHANGE || event.visibility!=='public' || !event.playerId ||
      !state.players.some(player=>player.id===event.playerId)) return;
  const d=event.details;
  if (!d || d.locationId===undefined || !validLocation(state,d.locationId) ||
      Object.keys(d).some(key=>!['change','locationId','eventName'].includes(key)) ||
      (d.eventName!==undefined && !d.eventName)) return;
  if (d.change!=='event_removed' && d.change!=='event_placed' && d.change!=='event_challenged') return;
  return {kind:'public_board_change',actor:event.playerId,change:d.change,locationId:d.locationId,
    ...(d.eventName?{eventName:d.eventName}:{})};
}
