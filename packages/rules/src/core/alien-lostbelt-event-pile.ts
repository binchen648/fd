import type { GameState } from '../schema/game';
import type { EraCycleState } from '../ability/peperoncino-era-cycle';
import type { NitocrisBuriedEvent } from '../ability/nitocris-egyptian-magic';
import { ALIEN_CLIMAX_IDS } from '../ability/olga-olive-branch';

export const LOSTBELT_EVENT_IDS = [
  'event.alien_god.interstellar_mountain_range',
  'event.alien_god.unified_human_wisdom',
  'event.alien_god.creation_destruction_cycle',
  'event.alien_god.eternal_ice_flame',
  'event.alien_god.divine_ocean',
  'event.alien_god.permafrost_empire',
  'event.alien_god.fairy_round_table',
  'event.alien_god.proper_human_history',
] as const;
const knownIds = new Set<string>(LOSTBELT_EVENT_IDS);

interface PhysicalLostbeltEvent { eventCardId: string; ruleInstanceId: string }

export interface LostbeltEventPile {
  version: 1;
  remaining: string[];
  drawn: string[];
  /** Publicly removed from a battlefield, never placed into an ordinary event pool. */
  removed?: PhysicalLostbeltEvent[];
  discarded?: PhysicalLostbeltEvent[];
}

export function createLostbeltEventPile(): LostbeltEventPile {
  const remaining: string[] = [...LOSTBELT_EVENT_IDS];
  for (let index = remaining.length - 1; index > 0; index--) {
    const target = globalThis.crypto.getRandomValues(new Uint32Array(1))[0]! % (index + 1);
    [remaining[index], remaining[target]] = [remaining[target]!, remaining[index]!];
  }
  return { version: 1, remaining, drawn: [] };
}

export function validLostbeltEventPile(value: unknown): value is LostbeltEventPile {
  if (!value || typeof value !== 'object') return false;
  const pile = value as Record<string, unknown>;
  if (Object.keys(pile).some(key=>!['version','remaining','drawn','removed','discarded'].includes(key)) || pile.version !== 1 ||
      !Array.isArray(pile.remaining) || !Array.isArray(pile.drawn) ||
      pile.remaining.length + pile.drawn.length !== knownIds.size) return false;
  const partition = [...pile.remaining, ...pile.drawn];
  const ids = new Set<string>(), instances = new Set<string>();
  for (const zone of [pile.removed, pile.discarded]) {
    if (zone === undefined) continue;
    if (!Array.isArray(zone) || zone.length > pile.drawn.length) return false;
    for (const entry of zone) {
      if (!entry || typeof entry !== 'object' || Object.keys(entry).length !== 2 ||
          typeof entry.eventCardId !== 'string' || !pile.drawn.includes(entry.eventCardId) ||
          typeof entry.ruleInstanceId !== 'string' || !entry.ruleInstanceId ||
          ids.has(entry.eventCardId) || instances.has(entry.ruleInstanceId)) return false;
      ids.add(entry.eventCardId);
      instances.add(entry.ruleInstanceId);
    }
  }
  return partition.every(id => typeof id === 'string' && knownIds.has(id)) &&
    new Set(partition).size === knownIds.size;
}

export function drawLostbeltEvent(state: Pick<GameState, 'lostbeltEventPile'>): string | undefined {
  const pile = state.lostbeltEventPile;
  const id = pile?.remaining.shift();
  if (id) pile?.drawn.push(id);
  return id;
}

export function isLostbeltEventId(id: string): boolean {
  return knownIds.has(id);
}

/** An Indian Rock reserve/slot is the transient holder, not a second terminal pile. */
function indiaCycle(state:GameState): EraCycleState|undefined {
  return (state as GameState & {modeState?:{indiaEraCycle?:EraCycleState}}).modeState?.indiaEraCycle;
}
export function indiaDedicatedRockSlot(state:GameState, source:{eventCardId:string;ruleInstanceId?:string}) {
  if(!isLostbeltEventId(source.eventCardId)||!source.ruleInstanceId)return;
  return indiaCycle(state)?.cards.find(c=>c.replacement?.eventCardId===source.eventCardId&&c.replacement?.ruleInstanceId===source.ruleInstanceId);
}
export function canHoldIndiaRockLostbelt(state:GameState,source:{eventCardId:string;ruleInstanceId?:string}):boolean {
  const pile=state.lostbeltEventPile,cycle=indiaCycle(state);
  return isLostbeltEventId(source.eventCardId)&&!!source.ruleInstanceId&&validLostbeltEventPile(pile)&&
    pile.drawn.includes(source.eventCardId)&&
    ![...(pile.removed??[]),...(pile.discarded??[])].some(c=>c.eventCardId===source.eventCardId||c.ruleInstanceId===source.ruleInstanceId)&&
    state.eventPlacements.filter(c=>c.eventCardId===source.eventCardId||c.ruleInstanceId===source.ruleInstanceId).length===1&&
    state.eventPlacements.some(c=>c.eventCardId===source.eventCardId&&c.ruleInstanceId===source.ruleInstanceId)&&
    !(state.eventDiscardPile??[]).some(c=>c.eventCardId===source.eventCardId||c.ruleInstanceId===source.ruleInstanceId)&&
    !(state.eventDeck??[]).includes(source.eventCardId)&&!(state.eventOutsideGame??[]).includes(source.eventCardId)&&
    !!cycle&&!cycle.rockReserve&&!cycle.cards.some(c=>c.replacement?.eventCardId===source.eventCardId||c.replacement?.ruleInstanceId===source.ruleInstanceId);
}
/** The selected dedicated physical card enters the sole existing India holder. */
export function holdIndiaRockLostbelt(state:GameState,source:GameState['eventPlacements'][number],points:number):void {
  if(!state.eventPlacements.includes(source)||!canHoldIndiaRockLostbelt(state,source)||
    !Number.isSafeInteger(points)||points<0||!Number.isSafeInteger(2*points))throw new Error('Invalid dedicated Rock event source');
  indiaCycle(state)!.rockReserve={eventCardId:source.eventCardId,ruleInstanceId:source.ruleInstanceId!,printedVp:points,round:state.round.roundNumber};
  state.eventPlacements.splice(state.eventPlacements.indexOf(source),1);
}
export function canPlaceIndiaRockLostbelt(state:GameState,source:{eventCardId:string;ruleInstanceId?:string}):boolean {
  const pile=state.lostbeltEventPile,slot=indiaDedicatedRockSlot(state,source);
  return !!source.ruleInstanceId&&!!slot&&slot.zone==='field'&&slot.round===state.round.roundNumber&&
    validLostbeltEventPile(pile)&&pile.drawn.includes(source.eventCardId)&&
    ![...(pile.removed??[]),...(pile.discarded??[]),...state.eventPlacements,...(state.eventDiscardPile??[])]
      .some(c=>c.eventCardId===source.eventCardId||c.ruleInstanceId===source.ruleInstanceId)&&
    !(state.eventDeck??[]).includes(source.eventCardId)&&!(state.eventOutsideGame??[]).includes(source.eventCardId);
}

/** A committed Egyptian burial takes the physical card away from this
 * expansion; it is neither a dedicated discard/exile nor an Indian Size gain. */
export function releaseIndiaRockForNitocrisBurial(state:GameState,row:NitocrisBuriedEvent):boolean{
  const slot=indiaDedicatedRockSlot(state,row.placement);
  if(!slot)return false;
  const held=(state as GameState & {modeState?:{nitocrisBuriedEvents?:NitocrisBuriedEvent[]}}).modeState?.nitocrisBuriedEvents;
  if(!held?.includes(row)||row.round!==state.round.roundNumber||row.printedVp!==0||row.placement.victoryPoints!==0||
     (slot.releasedByNitocrisBurial ? slot.zone!=='removed' : slot.zone!=='field'||slot.round!==row.round))
    throw new Error('Invalid committed Rock burial transfer');
  if(!slot.releasedByNitocrisBurial){
    slot.releasedByNitocrisBurial={physicalId:row.physicalId,round:row.round};
    slot.zone='removed';
    delete slot.locationId;
  }
  state.abilityRuntime!.eventRuleZoneRevision++;
  return true;
}

/** Validate the whole batch before transferring physical cards to their dedicated terminal zone. */
export function recordLostbeltDeparture(
  state: GameState, sources: readonly {eventCardId: string; ruleInstanceId?: string}[], zone: 'removed' | 'discarded',
): void {
  const cards = sources.filter(card => isLostbeltEventId(card.eventCardId));
  if (!cards.length) return;
  const pile = state.lostbeltEventPile;
  const records = [...(pile?.removed ?? []), ...(pile?.discarded ?? [])];
  const ids = new Set(records.map(c => c.eventCardId)), entities = new Set(records.map(c => c.ruleInstanceId));
  const entries: PhysicalLostbeltEvent[] = [];
  for (const card of cards) {
    if (!pile?.drawn.includes(card.eventCardId) || !card.ruleInstanceId ||
        ids.has(card.eventCardId) || entities.has(card.ruleInstanceId)) throw new Error('Absent or previously retired Lostbelt event');
    const cycle=indiaCycle(state),reserved=cycle?.rockReserve;
    const slot=cycle?.cards.find(c=>c.replacement?.eventCardId===card.eventCardId||c.replacement?.ruleInstanceId===card.ruleInstanceId);
    if((reserved?.eventCardId===card.eventCardId||reserved?.ruleInstanceId===card.ruleInstanceId)||
      (slot&&(slot.replacement?.eventCardId!==card.eventCardId||slot.replacement?.ruleInstanceId!==card.ruleInstanceId||
        (slot.zone==='cycle' ? zone!=='removed' : (!slot.releasedByNitocrisBurial&&slot.zone!=='field')||!state.eventPlacements.some(
          p=>p.eventCardId===card.eventCardId&&p.ruleInstanceId===card.ruleInstanceId)))))
      throw new Error('Invalid Rock Lostbelt terminal source');
    ids.add(card.eventCardId);
    entities.add(card.ruleInstanceId);
    entries.push({eventCardId: card.eventCardId, ruleInstanceId: card.ruleInstanceId});
  }
  (pile![zone] ??= []).push(...entries);
  // Only a physical Rock replacement leaves its Indian slot with the dedicated
  // card. Size is earned exactly once if this round's expansion enters discard.
  for(const entry of entries){
    const slot=indiaDedicatedRockSlot(state,entry),cycle=indiaCycle(state);
    if(!cycle||!slot||!['cycle','field'].includes(slot.zone))continue;
    if(zone==='discarded'&&slot.zone==='field'&&slot.round===state.round.roundNumber)cycle.size++;
    slot.zone=zone==='discarded'?'discard':'removed';
    delete slot.locationId;
  }
}

export function discardBattlefieldEvents(state: GameState, cards: GameState['eventPlacements']): void {
  recordLostbeltDeparture(state, cards, 'discarded');
  state.eventDiscardPile = [...(state.eventDiscardPile ?? []), ...cards.filter(c => !isLostbeltEventId(c.eventCardId))];
}

export function lostbeltOpeningEventSlots(situationId: string) {
  if (situationId !== ALIEN_CLIMAX_IDS[1] && situationId !== ALIEN_CLIMAX_IDS[2]) return;
  const base = { locationId: 'miyama_town', visibility: 'public', dedicatedLostbelt: true } as const;
  const extra = { ...base, extraSituationId: situationId };
  return situationId === ALIEN_CLIMAX_IDS[1] ? [base, extra] : [base, extra, extra];
}
