import { ALIEN_CLIMAX_IDS } from '../core/alien-climax-ids';
import { civilizationRuin } from './altera-tear';
import { borrowedInTransit, setBorrowedInTransit, splicePhysicalEventDeck } from './borrowed-event-identity';
import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import type { AbilityEvent } from './types';
import { modeState } from './round-ledgers';

const fixedClimax = new Set(['situation.fate_night', 'situation.gate_of_hell', 'situation.heavens_cup', ...ALIEN_CLIMAX_IDS]);
export const CHALDEAS_REVEAL = 'before_situation_or_event_resolves';
export const CHALDEAS_SWAP = 'chaldeas.swap-before-resolve';

export function isChaldeasClimaxRound(state: GameState): boolean {
  return state.round.roundNumber >= 9 ||
    (state.currentSituationCardId !== undefined && fixedClimax.has(state.currentSituationCardId));
}

export type MatchReveal = {
  eventId: string;
  round: number;
  originalId: string;
  bottomId: string;
  controllerId: string;
  sourceId: string;
  chosenId: string;
} & (
  | { kind: 'situation' }
  | { kind: 'event'; locationId: LocationId; placementIndex?: number }
);

export function ordinarySituationDeck(state: GameState): string[] {
  // Older snapshots append the fixed climax schedule to the ordinary deck.
  return (state.situationDeck ?? []).filter(id => !fixedClimax.has(id));
}

/** Fixed climax tail entries remain schedule references after their actual round.
 * No ordinary deck occurrence, future slot, or malformed schedule qualifies. */
export function isPastClimaxScheduleReference(deck:readonly string[]|undefined,id:string,round:number):boolean {
  if(!deck||deck.length<3||!Number.isSafeInteger(round))return false;
  const tail=deck.slice(-3),normal=['situation.fate_night','situation.gate_of_hell','situation.heavens_cup'];
  if(!tail.every((entry,index)=>entry===normal[index]||entry===ALIEN_CLIMAX_IDS[index]))return false;
  const slot=tail.indexOf(id);
  return slot>=0&&round>9+slot&&!deck.slice(0,-3).includes(id);
}
function bottomIndex(state: GameState, kind: MatchReveal['kind']): number {
  const deck = kind === 'event' ? state.eventDeck : state.situationDeck;
  if (!deck) return -1;
  for (let i = deck.length - 1; i >= 0; i--) {
    if (kind === 'event' || !fixedClimax.has(deck[i]!)) return i;
  }
  return -1;
}

export function currentMatchDeckBottom(state: GameState, kind: MatchReveal['kind']): string | undefined {
  return (kind === 'event' ? state.eventDeck : state.situationDeck)?.[bottomIndex(state, kind)];
}

export function chaldeasSource(state: GameState, playerId: string, abilityId: string) {
  if (!state.players.some(p => p.id === playerId && p.status === 'active' && p.masterCardId === 'master.olga-marie')) return undefined;
  return state.cards.find(card => {
    if (card.definitionId !== 'master.olga-marie.skill.chaldeas' ||
        card.ownerPlayerId !== playerId || card.controllerPlayerId !== playerId) return false;
    const source = state.abilityRuntime?.cardState[card.instanceId];
    const available = card.zone === 'skill' ||
      ((card.zone === 'field' || card.zone === 'attack_area') && source?.active === true);
    if (!available || source?.faceDown) return false;
    const effect = abilityId === CHALDEAS_SWAP ? 'swap_revealed_with_deck_bottom' : 'look_at_match_deck_bottoms';
    return state.abilityRuntime?.pack.cards[card.definitionId]?.abilities.some(ability =>
      ability.id === abilityId && ability.execution.mode === 'automatic' && ability.effects.some(node => node.type === effect));
  });
}

export function matchReveal(state: GameState): MatchReveal | undefined {
  return (state as GameState & { modeState?: { matchReveal?: MatchReveal } }).modeState?.matchReveal;
}

type RevealTarget = { kind: 'situation' } | { kind: 'event'; locationId: LocationId; placementIndex?: number };
export function hasRevealInteraction(state: GameState): boolean {
  const runtime = state.abilityRuntime;
  return !!(runtime?.pendingDecision || runtime?.responseWindows.length || runtime?.hostRequests.length);
}

/** Both Session and offline phase entry use the same native before-reveal window. */
export function openChaldeasReveal(state: GameState, originalId: string, target: RevealTarget,
  borrowedId: string | undefined, canRespond: (playerId: string) => boolean,
  processRevealEvent: (state: GameState, event: AbilityEvent) => void): boolean {
  if (target.kind === 'event' && civilizationRuin(originalId)) return false;
  const controller = state.players.find(player => player.masterCardId === 'master.olga-marie' && canRespond(player.id));
  if (!controller) return false;
  const source = chaldeasSource(state, controller.id, CHALDEAS_SWAP);
  const bottomId = currentMatchDeckBottom(state, target.kind);
  const round = state.round.roundNumber;
  if (!source || !bottomId ||
      (state.abilityRuntime?.abilityUsage[`${source.instanceId}:${CHALDEAS_SWAP}:round:${round}`] ?? 0) > 0) return false;
  const eventId = `chaldeas-reveal:${round}:${state.abilityRuntime!.sequence + 1}:${state.abilityRuntime!.revision}`;
  modeState(state).matchReveal = { ...target, eventId, round, originalId, bottomId, controllerId: controller.id,
    sourceId: source.instanceId, chosenId: originalId } satisfies MatchReveal;
  if(target.kind==='event')setBorrowedInTransit(state,eventId,borrowedId);
  processRevealEvent(state, { id: eventId, type: CHALDEAS_REVEAL, playerId: controller.id,
    revealedKind: target.kind, revealedId: originalId, ...(target.kind === 'event' ? { locationId: target.locationId } : {}) });
  if (hasRevealInteraction(state)) return true;
  setBorrowedInTransit(state,eventId);
  delete modeState(state).matchReveal;
  return false;
}

/** Finish the exact already-opened reveal, or reveal one physical Shinto occurrence at a time. */
export function continueActionReveals(state: GameState, callbacks: {
  open: (originalId:string,target:RevealTarget,borrowedId?:string)=>boolean;
  reveal: (eventCardId:string,locationId:LocationId,placementIndex:number,borrowedId?:string)=>void;
}): 'complete'|'before_reveal'|'after_reveal' {
  const pending = matchReveal(state);
  if (pending?.kind === 'event' && pending.placementIndex !== undefined) {
    if (hasRevealInteraction(state)) return 'before_reveal';
    const previous = state.eventPlacements[pending.placementIndex];
    if (previous?.eventCardId === pending.originalId && previous.locationId === pending.locationId && previous.visibility.scope === 'hidden_until_trigger') {
      callbacks.reveal(pending.chosenId,pending.locationId,pending.placementIndex,borrowedInTransit(state,pending.eventId));
    }
    setBorrowedInTransit(state,pending.eventId);
    delete modeState(state).matchReveal;
  }
  if (hasRevealInteraction(state)) return 'after_reveal';
  for (const [index,placement] of state.eventPlacements.entries()) {
    if (placement.locationId !== 'shinto' || placement.visibility.scope !== 'hidden_until_trigger') continue;
    if (callbacks.open(placement.eventCardId,{kind:'event',locationId:placement.locationId,placementIndex:index},placement.ruleInstanceId))
      return 'before_reveal';
    callbacks.reveal(placement.eventCardId,placement.locationId,index,placement.ruleInstanceId);
    if (hasRevealInteraction(state)) return 'after_reveal';
  }
  return 'complete';
}
export function maySwapMatchReveal(state: GameState, sourceId: string, event?: AbilityEvent): boolean {
  const reveal = matchReveal(state);
  if (!reveal || !event || event.type !== CHALDEAS_REVEAL || event.id !== reveal.eventId ||
      reveal.round !== state.round.roundNumber || reveal.sourceId !== sourceId ||
      reveal.originalId !== reveal.chosenId || event.revealedId !== reveal.originalId || event.revealedKind !== reveal.kind ||
      event.playerId !== reveal.controllerId || chaldeasSource(state, reveal.controllerId, CHALDEAS_SWAP)?.instanceId !== sourceId ||
      currentMatchDeckBottom(state, reveal.kind) !== reveal.bottomId) return false;
  if (reveal.kind === 'situation') return state.round.activePhase === 'round_start' && !fixedClimax.has(reveal.originalId);
  if (civilizationRuin(reveal.originalId) || event.locationId !== reveal.locationId) return false;
  if (reveal.placementIndex === undefined) return state.round.activePhase === 'round_start';
  const original = state.eventPlacements[reveal.placementIndex];
  return state.round.activePhase === 'action' && original?.eventCardId === reveal.originalId &&
    original.locationId === reveal.locationId && original.visibility.scope === 'hidden_until_trigger';
}

export function swapMatchReveal(state: GameState, sourceId: string, event?: AbilityEvent): void {
  if (!maySwapMatchReveal(state, sourceId, event)) throw new Error('The revealed card or its deck bottom is no longer available');
  const reveal = matchReveal(state)!;
  if (reveal.kind === 'event') {
    const original = borrowedInTransit(state,reveal.eventId);
    const [bottom] = splicePhysicalEventDeck(state,bottomIndex(state,'event'),1,
      {eventCardId:reveal.originalId,...(original?{ruleInstanceId:original}:{})});
    setBorrowedInTransit(state,reveal.eventId,bottom?.ruleInstanceId);
  } else state.situationDeck![bottomIndex(state,'situation')] = reveal.originalId;
  reveal.chosenId = reveal.bottomId;
}
