import {appendProcessedKey,doHasProcessedEvent} from '../do-incremental-capture';
import {TURNING_FORTUNE_EVENT,TURNING_FORTUNE_ACTION,fortuneUseKey} from './turning-fortune-contract';
import { holdIndiaRockLostbelt, indiaDedicatedRockSlot, isLostbeltEventId, recordLostbeltDeparture } from '../core/alien-lostbelt-event-pile';
import {eventAffectsPlayer} from './alien-blank-earth';
import { readPhysicalEventDeck, splicePhysicalEventDeck } from './borrowed-event-identity';
import { effectiveCardDefinition } from './temporary-attacks';
import { BLUE_MAGIC, BLUE_MAGIC_POWER, CORE_INTRUSION, CORE_POWER, isActiveExactEvent } from './event-reward-routing';
import {getEventPrintedReward} from './event-printed-reward';
import { currentIndiaCycle,liveIndiaPlacement,commitIndiaRoundCleanup,cycleDefinitions } from './peperoncino-era-cycle';
import { civilizationRuin } from './altera-tear';
import { groupedAt } from './moon-merge';
import { dropWitchEventBoost, hasWitchEventBoost, isNativeEventPowerMirror, witchPaidPowerSpec } from './witch-paid-event-power';
import { hasCurrentRoundAttackEntry } from './attack-entry-facts';
import { moonEventEffectLocation } from './moon-event-locality';
import { mapReplaceableAttribute, refreshDerivedCardPlayForbids, sameColorTokenAttribute } from './color-token';
import { situationById } from '../core/match-situations';
import type { GameState, EventDiscardState, EventPlacementState } from '../schema/game';
import type { LocationId } from '../schema/location';
import { getEnabledLocations } from '../core/map-engine';
import type { VisibilityState } from '../schema/visibility';
import type { AbilityDefinitionPack, AuthoringCard } from './types';

export type EventRuleZone = 'event_deck' | 'event_discard' | 'event_outside_game' | 'event_battlefield';

export interface EventRuleCandidate {
  token: string;
  zone: EventRuleZone;
  eventCardId: string;
  tags: string[];
  eventSetIds: string[];
  locationId?: string;
  ruleInstanceId?: string;
  ruleControllerPlayerId?: string;
}

export interface MoveEventRuleOptions {
  locationId?: string;
  ruleControllerPlayerId?: string;
  visibility?: 'public' | 'hidden_until_trigger';
  lionKingRetirement?:{actor:string;source:string;result:string;round:number};
}
export const LIONKING_EVENT_WRITER='lionking-event-writer:';
export function lionKingWriterKey(origin:{actor:string;source:string;result:string;round:number},revision:number,rows:ReadonlyArray<readonly [string,number,string,string|null,string,number]>):string {
  return LIONKING_EVENT_WRITER+JSON.stringify([origin.round,origin.actor,origin.source,origin.result,revision,rows]);
}

interface ResolvedEventCandidate {
  candidate: EventRuleCandidate;
  placement?: EventPlacementState | EventDiscardState;
  index: number;
}

function runtime(state: GameState) {
  if (!state.abilityRuntime) throw new Error('Event-rule lifecycle requires initialized ability runtime');
  return state.abilityRuntime;
}

function eventRule(pack: AbilityDefinitionPack, eventCardId: string): AuthoringCard {
  const definition = pack.eventRules?.[eventCardId];
  if (!definition || definition.cardType !== 'event') throw new Error(`Unknown executable event rule definition: ${eventCardId}`);
  return definition;
}

function eventMetadata(pack: AbilityDefinitionPack, eventCardId: string) {
  const metadata = pack.eventCatalog?.[eventCardId];
  if (!metadata) throw new Error(`Unknown event definition metadata: ${eventCardId}`);
  return metadata;
}

function candidateBase(pack: AbilityDefinitionPack, eventCardId: string) {
  const metadata = eventMetadata(pack, eventCardId);
  return { eventCardId, tags: [...metadata.tags], eventSetIds: [...metadata.eventSetIds] };
}

function allocateRuleInstanceId(state: GameState): string {
  return `event-rule-${++runtime(state).sequence}`;
}

export function initializeEventRulePlacements(state: GameState, pack: AbilityDefinitionPack): void {
  const seen = new Set<string>();
  for (const placement of state.eventPlacements) {
    if (!pack.eventRules?.[placement.eventCardId]) continue;
    eventRule(pack, placement.eventCardId);
    placement.ruleInstanceId ??= allocateRuleInstanceId(state);
    if (seen.has(placement.ruleInstanceId)) throw new Error(`Duplicate event rule instance id: ${placement.ruleInstanceId}`);
    seen.add(placement.ruleInstanceId);
    if (placement.ruleControllerPlayerId && !state.players.some((player) => player.id === placement.ruleControllerPlayerId)) {
      throw new Error(`Unknown event rule placement controller: ${placement.ruleControllerPlayerId}`);
    }
  }
}

/** Register an executable event's physical placement before publishing its reveal or action offers. */
export function registerEventRulePlacement(state: GameState, pack: AbilityDefinitionPack, placement: EventPlacementState): void {
  state.eventPlacements.push(placement);
  if (pack.eventRules?.[placement.eventCardId]) initializeEventRulePlacements(state,pack);
}
function indexedToken(revision: number, zone: Exclude<EventRuleZone, 'event_battlefield'>, index: number, eventCardId: string, ruleInstanceId?: string): string {
  return `${zone}:${revision}:${index}:${eventCardId}:${ruleInstanceId ?? ''}`;
}
function battlefieldToken(revision: number, index: number, eventCardId: string, ruleInstanceId?: string): string {
  return `event_battlefield:${revision}:${index}:${eventCardId}:${ruleInstanceId ?? ''}`;
}

export function listEventRuleCandidates(
  state: GameState,
  pack: AbilityDefinitionPack,
  zones: readonly EventRuleZone[],
  options: { faceUpBattlefieldOnly?: boolean } = {},
): EventRuleCandidate[] {
  const allowed = new Set(zones);
  const result: EventRuleCandidate[] = [];
  const revision = runtime(state).eventRuleZoneRevision;
  if (allowed.has('event_deck')) {
    readPhysicalEventDeck(state).forEach(({eventCardId,ruleInstanceId}, index) => {
      if (!pack.eventCatalog?.[eventCardId]) return;
      result.push({ token: indexedToken(revision, 'event_deck', index, eventCardId), zone: 'event_deck', ...candidateBase(pack, eventCardId), ...(ruleInstanceId ? {ruleInstanceId} : {}) });
    });
  }
  if (allowed.has('event_outside_game')) {
    (state.eventOutsideGame ?? []).forEach((eventCardId, index) => {
      if (!pack.eventCatalog?.[eventCardId]) return;
      result.push({ token: indexedToken(revision, 'event_outside_game', index, eventCardId), zone: 'event_outside_game', ...candidateBase(pack, eventCardId) });
    });
  }
  if (allowed.has('event_discard')) {
    (state.eventDiscardPile ?? []).forEach((entry, index) => {
      if (!pack.eventCatalog?.[entry.eventCardId]) return;
      result.push({ token: indexedToken(revision, 'event_discard', index, entry.eventCardId, entry.ruleInstanceId), zone: 'event_discard',
        ...candidateBase(pack, entry.eventCardId), ...(entry.locationId ? { locationId: entry.locationId } : {}),
        ...(entry.ruleInstanceId ? { ruleInstanceId: entry.ruleInstanceId } : {}),
        ...(entry.ruleControllerPlayerId ? { ruleControllerPlayerId: entry.ruleControllerPlayerId } : {}) });
    });
  }
  if (allowed.has('event_battlefield')) {
    state.eventPlacements.forEach((placement, index) => {
      if (civilizationRuin(placement.eventCardId) || (options.faceUpBattlefieldOnly && placement.visibility.scope !== 'public') || !pack.eventCatalog?.[placement.eventCardId]) return;
      result.push({ token: battlefieldToken(revision, index, placement.eventCardId, placement.ruleInstanceId), zone: 'event_battlefield',
        ...candidateBase(pack, placement.eventCardId), locationId: placement.locationId,
        ...(placement.ruleInstanceId ? { ruleInstanceId: placement.ruleInstanceId } : {}),
        ...(placement.ruleControllerPlayerId ? { ruleControllerPlayerId: placement.ruleControllerPlayerId } : {}) });
    });
  }
  return result;
}

/** Only Rhongomyniad may retire a genuine native Indian field through this
 * dedicated cycle adapter. It is never exposed to ordinary event selection. */
export function listLionKingIndiaRetirementCandidates(state:GameState):EventRuleCandidate[] {
  return state.eventPlacements.flatMap((placement,index)=>{
    const native=liveIndiaPlacement(state,placement.eventCardId,placement.locationId);
    if(!native||native.card.zone!=='field'||native.card.replacement||placement.visibility.scope!=='public')return [];
    const printed=cycleDefinitions[native.kind].vp;
    const value=printed==='X'?placement.victoryPoints:printed;
    const receipt=runtime(state).events.filter(e=>e.type==='india_expansion_placed'&&e.playerId===native.cycle.controllerId&&
      e.details?.eventCardId===placement.eventCardId&&e.details?.locationId===placement.locationId&&e.details?.round===String(state.round.roundNumber));
    if(!Number.isSafeInteger(value)||Number(value)<0||receipt.length!==1||(printed==='X'&&receipt[0]?.details?.determinedPrintedVp!==String(value))||state.eventPlacements.filter(e=>e.eventCardId===placement.eventCardId).length!==1)return [];
    return [{token:battlefieldToken(runtime(state).eventRuleZoneRevision,index,placement.eventCardId,native.card.instanceId),
      zone:'event_battlefield' as const,eventCardId:placement.eventCardId,tags:[],eventSetIds:[],locationId:placement.locationId,ruleInstanceId:native.card.instanceId}];
  });
}
function resolveLionKingIndiaCandidate(state:GameState,token:string):ResolvedEventCandidate|undefined {
  const candidate=listLionKingIndiaRetirementCandidates(state).find(c=>c.token===token);if(!candidate)return;
  const index=state.eventPlacements.findIndex((e,i)=>battlefieldToken(runtime(state).eventRuleZoneRevision,i,e.eventCardId,candidate.ruleInstanceId)===token);
  const placement=state.eventPlacements[index];return placement?{candidate,index,placement}:undefined;
}
function resolveCandidate(state: GameState, pack: AbilityDefinitionPack, token: string): ResolvedEventCandidate {
  const listed = listEventRuleCandidates(state, pack, ['event_deck', 'event_discard', 'event_outside_game', 'event_battlefield']);
  const candidate = listed.find((entry) => entry.token === token);
  if (!candidate) throw new Error(`Stale or illegal event-rule selection: ${token}`);
  if (candidate.zone === 'event_battlefield') {
    const index = state.eventPlacements.findIndex((entry, i) => battlefieldToken(runtime(state).eventRuleZoneRevision, i, entry.eventCardId, entry.ruleInstanceId) === token);
    const placement = state.eventPlacements[index];
    if (index < 0 || !placement) throw new Error(`Stale event-rule battlefield selection: ${token}`);
    return { candidate, placement, index };
  }
  if (candidate.zone === 'event_discard') {
    const index = (state.eventDiscardPile ?? []).findIndex((entry, i) => indexedToken(runtime(state).eventRuleZoneRevision, 'event_discard', i, entry.eventCardId, entry.ruleInstanceId) === token);
    const placement = state.eventDiscardPile?.[index];
    if (index < 0 || !placement) throw new Error(`Stale event-rule discard selection: ${token}`);
    return { candidate, placement, index };
  }
  const parts = token.split(':');
  const index = Number(parts[2]);
  if (!Number.isInteger(index) || index < 0) throw new Error(`Invalid event-rule selection: ${token}`);
  return { candidate, index };
}

/** Resolve a live battlefield token through the same authoritative read used by movement. */
export function readEventRuleBattlefieldPlacement(state:GameState,pack:AbilityDefinitionPack,token:string,allowLionKingIndia=false){
  const entry=(allowLionKingIndia?resolveLionKingIndiaCandidate(state,token):undefined)??resolveCandidate(state,pack,token);
  if(entry.candidate.zone!=='event_battlefield'||!entry.placement)return undefined;
  return {candidate:entry.candidate,index:entry.index,revision:runtime(state).eventRuleZoneRevision,placement:structuredClone(state.eventPlacements[entry.index]!)};
}
/** Historical callers validate the frozen identity through the canonical token encoder. */
export function matchesEventRuleBattlefieldIdentity(token:string,revision:number,index:number,definitionId:string,instanceId?:string):boolean {
  return Number.isSafeInteger(revision)&&revision>=0&&Number.isSafeInteger(index)&&index>=0&&token===battlefieldToken(revision,index,definitionId,instanceId);
}

function validateDestination(state: GameState, destination: EventRuleZone, options: MoveEventRuleOptions): void {
  if (!['event_deck', 'event_discard', 'event_outside_game', 'event_battlefield'].includes(destination)) {
    throw new Error(`Unsupported event-rule destination: ${destination}`);
  }
  if (destination === 'event_battlefield') {
    if (options.ruleControllerPlayerId && !state.players.some((player) => player.id === options.ruleControllerPlayerId)) {
      throw new Error(`Unknown event rule controller: ${options.ruleControllerPlayerId}`);
    }
    if (options.visibility && !['public', 'hidden_until_trigger'].includes(options.visibility)) {
      throw new Error(`Unsupported event visibility: ${options.visibility}`);
    }
  }
}

function battlefieldDestinationLocation(
  state: GameState,
  source: ResolvedEventCandidate,
  options: MoveEventRuleOptions,
): LocationId {
  const locationId = options.locationId ?? source.candidate.locationId ?? source.placement?.locationId;
  const location = locationId
    ? getEnabledLocations(state.map, state.locationConfig).find((candidate) => candidate.id === locationId)
    : undefined;
  if (!location || location.eventPolicy === 'none' || !location.tags.includes('battlefield')) {
    throw new Error('Event battlefield destination requires an enabled event battlefield locationId');
  }
  return locationId as LocationId;
}

function placementVisibility(options: MoveEventRuleOptions, prior: EventPlacementState | EventDiscardState | undefined): VisibilityState {
  if (options.visibility === 'hidden_until_trigger') return { scope: 'hidden_until_trigger' };
  if (options.visibility === 'public') return { scope: 'public' };
  return prior?.visibility ? structuredClone(prior.visibility) : { scope: 'public' };
}

function refreshEventForbids(state: GameState, _pack: AbilityDefinitionPack): void {
  refreshDerivedCardPlayForbids(state);
}

function removeResolvedSources(state: GameState, resolved: ResolvedEventCandidate[]): void {
  const descending = (zone: EventRuleZone) => resolved.filter((entry) => entry.candidate.zone === zone).sort((a, b) => b.index - a.index);
  for (const entry of descending('event_deck')) splicePhysicalEventDeck(state, entry.index, 1);
  for (const entry of descending('event_outside_game')) state.eventOutsideGame!.splice(entry.index, 1);
  for (const entry of descending('event_discard')) state.eventDiscardPile!.splice(entry.index, 1);
  for (const entry of descending('event_battlefield')) state.eventPlacements.splice(entry.index, 1);
}

export {TURNING_FORTUNE_EVENT,TURNING_FORTUNE_ACTION,fortuneUseKey} from './turning-fortune-contract';
export const fortunePowerKey = (id: string, playerId: string) => 'neutral-fortune-power:' + id + ':' + playerId;
const fortuneAttributes = [['力量'], ['敏捷','迅捷'], ['魔术'], ['宝具']] as const;
export function fortuneAttributeMask(tags: readonly string[]): number {
  return fortuneAttributes.reduce((mask, aliases, index) =>
    aliases.some(tag => tags.includes(tag)) ? mask | (1 << index) : mask, 0);
}

export const neutralEntryReceiptPrefix = (instanceId: string) => 'neutral-first-entry:' + instanceId + ':';

/** Rock's temporary hold is not a terminal dedication nor a generic new destination. */
export function holdIndiaRockLostbeltPlacement(state:GameState,pack:AbilityDefinitionPack,source:EventPlacementState,points:number):void {
  eventMetadata(pack,source.eventCardId);
  holdIndiaRockLostbelt(state,source,points);
  dropWitchEventBoost(state,{placement:source.ruleInstanceId!});
  runtime(state).eventRuleZoneRevision++;
  refreshEventForbids(state,pack);
}

export function moveEventRuleCandidates(
  state: GameState,
  pack: AbilityDefinitionPack,
  tokens: readonly string[],
  destination: EventRuleZone,
  options: MoveEventRuleOptions = {},
): EventRuleCandidate[] {
  if (!tokens.length || new Set(tokens).size !== tokens.length) throw new Error('Event-rule move requires one or more distinct selections');
  const resolved = tokens.map((token) => (options.lionKingRetirement?resolveLionKingIndiaCandidate(state,token):undefined)??resolveCandidate(state, pack, token));
  validateDestination(state, destination, options);
  const origin=options.lionKingRetirement,revision=runtime(state).eventRuleZoneRevision;
  if(origin){
    const source=state.cards.find(c=>c.instanceId===origin.source&&c.controllerPlayerId===origin.actor&&c.definitionId==='servant.lionking.skill.sc-lionking-3');
    const result=runtime(state).trustedBattleResultSnapshots?.[origin.result];
    if(destination!=='event_outside_game'||origin.round!==state.round.roundNumber||!source||!result||!result.winners.includes(origin.actor)||!doHasProcessedEvent(runtime(state).processedEvents,`${origin.result}:win:${origin.actor}`)||resolved.some(e=>e.candidate.zone!=='event_battlefield'||e.candidate.locationId!==result.battlefieldId))throw new Error('Invalid Lion King retirement origin');
  }
  // A dedicated Rock replacement may move on the board or enter its terminal
  // Lostbelt zones, never the ordinary draw/discard inventory.
  if(destination==='event_deck'&&resolved.some(({candidate})=>indiaDedicatedRockSlot(state,candidate)))
    throw new Error('Dedicated Rock replacement cannot enter the ordinary event deck');
  const battlefieldLocations = destination === 'event_battlefield'
    ? resolved.map((entry) => battlefieldDestinationLocation(state, entry, options))
    : [];
  const nativeIndia=new Set(resolved.filter(e=>origin&&resolveLionKingIndiaCandidate(state,e.candidate.token)).map(e=>e.candidate.token));
  const writerRows=origin?resolved.map(({candidate,index,placement})=>{
    const native=nativeIndia.has(candidate.token)?liveIndiaPlacement(state,candidate.eventCardId,candidate.locationId as LocationId):undefined;
    const printed=getEventPrintedReward(pack,candidate.eventCardId);
    const value=printed.kind==='variable'&&native?placement?.victoryPoints:printed.kind==='fixed'?printed.value:undefined;
    if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)throw new Error('Invalid frozen Lion King reward');
    return [candidate.token,index,candidate.eventCardId,candidate.ruleInstanceId??null,candidate.locationId!,value] as const;
  }):undefined;
  for (const {candidate} of resolved) if(!nativeIndia.has(candidate.token))eventMetadata(pack, candidate.eventCardId);
  const retired = new Map<string, EventRuleCandidate>();
  if (destination === 'event_discard' || destination === 'event_outside_game') {
    const dedicated = resolved.map(e => e.candidate).filter(c => isLostbeltEventId(c.eventCardId));
    if (dedicated.some(c => c.zone !== 'event_battlefield')) throw new Error('Lostbelt event must leave a battlefield');
    recordLostbeltDeparture(state, dedicated, destination === 'event_discard' ? 'discarded' : 'removed');
    for (const source of dedicated) retired.set(source.eventCardId, {...source, zone: destination,
      token: 'lostbelt:' + destination + ':' + source.ruleInstanceId});
  }
  // Every source and destination is validated before any mutation. The batch then commits once.
  removeResolvedSources(state, resolved);
  for (const [resolvedIndex, entry] of resolved.entries()) {
    const source = entry.candidate;
    const prior = entry.placement;
    if (source.zone==='event_battlefield' && source.ruleInstanceId &&
        (destination!=='event_battlefield'||source.locationId!==battlefieldLocations[resolvedIndex]||options.visibility==='hidden_until_trigger'))
      dropWitchEventBoost(state,{placement:source.ruleInstanceId});
    if(nativeIndia.has(source.token)){
      const cycle=currentIndiaCycle(state);const card=cycle?.cards.find(c=>c.instanceId===source.ruleInstanceId);
      if(!origin||!cycle||!card||card.zone!=='field'||card.round!==origin.round)throw new Error('Invalid native Indian retirement');
      commitIndiaRoundCleanup(cycle,origin.round,new Set([card.instanceId]),new Set());
      retired.set(source.eventCardId,{...source,zone:'event_outside_game',token:'india:removed:'+card.instanceId});
      continue;
    }
    const metadata = eventMetadata(pack, source.eventCardId);
    if (retired.has(source.eventCardId)) continue;
    if (destination === 'event_deck') {
      splicePhysicalEventDeck(state,state.eventDeck?.length??0,0,source);
      continue;
    }
    if (destination === 'event_outside_game') {
      state.eventOutsideGame ??= [];
      state.eventOutsideGame.push(source.eventCardId);
      continue;
    }
    if (destination === 'event_discard') {
      state.eventDiscardPile ??= [];
      state.eventDiscardPile.push({
        eventCardId: source.eventCardId,
        ...(source.locationId ? { locationId: source.locationId as LocationId } : {}),
        ...(source.ruleInstanceId ? { ruleInstanceId: source.ruleInstanceId } : {}),
        ...(source.ruleControllerPlayerId ? { ruleControllerPlayerId: source.ruleControllerPlayerId } : {}),
        visibility: prior?.visibility ? structuredClone(prior.visibility) : { scope: 'public' },
        ...(prior?.victoryPoints !== undefined ? { victoryPoints: prior.victoryPoints } : metadata.printedReward !== undefined ? { victoryPoints: metadata.printedReward } : {}),
        ...(prior?.battleModifiers ? { battleModifiers: structuredClone(prior.battleModifiers) } : metadata.battleModifiers?.length ? { battleModifiers: structuredClone(metadata.battleModifiers) } : {}),
      });
      continue;
    }
    const ruleInstanceId = source.ruleInstanceId ?? (pack.eventRules?.[source.eventCardId] ? allocateRuleInstanceId(state) : undefined);
    if (source.zone !== 'event_battlefield' && source.ruleInstanceId) {
      const receipts = runtime(state).abilityUsage;
      const prefix = neutralEntryReceiptPrefix(source.ruleInstanceId);
      for (const key of Object.keys(receipts)) if (key.startsWith(prefix) || key.startsWith(fortuneUseKey(source.ruleInstanceId,'')) ||
        key.startsWith(fortunePowerKey(source.ruleInstanceId,''))) delete receipts[key];
    }
    if (source.eventCardId===TURNING_FORTUNE_EVENT && source.ruleInstanceId && source.zone==='event_battlefield' &&
        (source.locationId!==battlefieldLocations[resolvedIndex] || options.visibility==='hidden_until_trigger')) {
      const receipts=runtime(state).abilityUsage;
      const prefix=fortunePowerKey(source.ruleInstanceId,'');
      for(const key of Object.keys(receipts)) if(key.startsWith(prefix)) delete receipts[key];
    }
    const controllerId = options.ruleControllerPlayerId ?? source.ruleControllerPlayerId;
    registerEventRulePlacement(state,pack,{
      eventCardId: source.eventCardId,
      locationId: battlefieldLocations[resolvedIndex]!,
      ...(ruleInstanceId ? { ruleInstanceId } : {}),
      ...(controllerId ? { ruleControllerPlayerId: controllerId } : {}),
      visibility: placementVisibility(options, prior),
      ...(prior?.victoryPoints !== undefined ? { victoryPoints: prior.victoryPoints } : metadata.printedReward !== undefined ? { victoryPoints: metadata.printedReward } : {}),
      ...(prior?.battleModifiers ? { battleModifiers: structuredClone(prior.battleModifiers) } : metadata.battleModifiers?.length ? { battleModifiers: structuredClone(metadata.battleModifiers) } : {}),
    });
  }
  runtime(state).eventRuleZoneRevision++;
  refreshEventForbids(state, pack);

  const post = listEventRuleCandidates(state, pack, [destination]);
  const used = new Set<string>();
  const moved=resolved.map(({ candidate: source }) => {
    const dedicatedReceipt=retired.get(source.eventCardId);
    if(dedicatedReceipt) return dedicatedReceipt;
    for (let i = post.length - 1; i >= 0; i--) {
      const candidate = post[i]!;
      if (!used.has(candidate.token) && candidate.eventCardId === source.eventCardId) {
        used.add(candidate.token);
        return candidate;
      }
    }
    throw new Error(`Moved event is missing from destination: ${source.eventCardId}`);
  });
  if(origin&&writerRows)appendProcessedKey(runtime(state).processedEvents,lionKingWriterKey(origin,revision,writerRows));
  return moved;
}

export function moveEventRuleCandidate(
  state: GameState,
  pack: AbilityDefinitionPack,
  token: string,
  destination: EventRuleZone,
  options: MoveEventRuleOptions = {},
): EventRuleCandidate {
  return moveEventRuleCandidates(state, pack, [token], destination, options)[0]!;
}


/** Interpret only the supported continuous neutral power shapes on live physical attacks. */
export function neutralEventPowerAdds(state: GameState, placement: EventPlacementState, playerId: string,
  attacks: ReadonlyArray<{ instanceId: string; tags: readonly string[] }>, includeTotal: boolean, manaCost: (id:string)=>number,
): Array<{ modifierId: string; amount: number; instanceId?: string }> {
  const runtime = state.abilityRuntime;
  if (!runtime || placement.visibility.scope !== 'public' || !attacks.length ||
      (placement.battleModifiers?.length && !isNativeEventPowerMirror(state, placement))) return [];
  const definition = runtime.pack.eventRules?.[placement.eventCardId];
  if (definition?.cardType !== 'event' || definition.mode !== 'automatic') return [];

  const asNode = (value: unknown): Record<string, unknown> =>
    value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  const exact = (value: Record<string, unknown>, ...keys: string[]) =>
    Object.keys(value).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(value,key));
  const matchesAttribute = (tags: readonly string[], value: unknown): boolean => {
    const filter = asNode(value);
    if (filter.type === 'has_attribute' && exact(filter, 'type','attribute') &&
        typeof filter.attribute === 'string') {
      const targetAttr = mapReplaceableAttribute(filter.attribute as string, placement.colorTokenAttribute);
      return tags.some(tag => sameColorTokenAttribute(tag, targetAttr));
    }
    if (filter.type !== 'or' || !exact(filter,'type','conditions') ||
        !Array.isArray(filter.conditions) || !filter.conditions.length) return false;
    const attributes = filter.conditions.map(asNode);
    return attributes.every(node => node.type === 'has_attribute' && exact(node,'type','attribute') &&
      typeof node.attribute === 'string') && attributes.some(node => matchesAttribute(tags,node));
  };
  const passesAttackCount = (value: unknown): boolean => {
    const condition = asNode(value), count = asNode(condition.left);
    if (condition.type !== 'gt' || !exact(condition,'type','left','right') ||
        (condition.right !== 0 && condition.right !== 1) ||
        count.op !== 'count_cards' || count.scope !== 'public_board' || count.controller !== 'self' ||
        !exact(count,'op','scope','controller','constraints') ||
        !Array.isArray(count.constraints) || count.constraints.length !== 4) return false;
    const [attack, active, zone, filter] = count.constraints.map(asNode);
    return attack?.type === 'is_attack' && exact(attack,'type') &&
      active?.type === 'card_active' && exact(active,'type') &&
      zone?.type === 'in_zone' && zone.zone === 'attack_area' && exact(zone,'type','zone') &&
      attacks.filter(card => matchesAttribute(card.tags,filter)).length > condition.right;
  };

  const activeSituationIds = [
    ...(state.currentSituationCardId ? [state.currentSituationCardId] : []),
    ...(state.extraActiveSituationCardIds ?? []),
  ];
  const positiveSituation = activeSituationIds.length > 0 && activeSituationIds.every((id) => {
    const mana = situationById.get(id)?.mana;
    return typeof mana === 'number' && mana > 0;
  });
  const out = new Map<string,{ modifierId:string; amount:number; instanceId?:string }>();
  const witchPaid=witchPaidPowerSpec(definition);
  const core=definition.abilities.find(a=>a.id===CORE_INTRUSION+'.basic-attack-power-plus-two');
  if(isActiveExactEvent(state,placement,CORE_INTRUSION)&&core?.kind==='passive'&&core.ruleModifiers[0]?.id===CORE_POWER&&
      core.ruleModifiers[0]?.value===2) for(const attack of attacks){
    if(effectiveCardDefinition(state,attack.instanceId)?.cardType==='basic_attack')
      out.set(JSON.stringify([CORE_POWER,attack.instanceId]),{modifierId:CORE_POWER,amount:2,instanceId:attack.instanceId});
  }
  if(isActiveExactEvent(state,placement,BLUE_MAGIC)) for(const attack of attacks) {
    if(manaCost(attack.instanceId)>=4) out.set(JSON.stringify([BLUE_MAGIC_POWER,attack.instanceId]),
      {modifierId:BLUE_MAGIC_POWER,amount:2,instanceId:attack.instanceId});
  }
  if (placement.eventCardId === TURNING_FORTUNE_EVENT && placement.ruleInstanceId &&
      definition.abilities.some(ability => ability.id === TURNING_FORTUNE_ACTION)) {
    const id = placement.ruleInstanceId;
    const mask = runtime.abilityUsage[fortunePowerKey(id,playerId)] ?? 0;
    if (runtime.abilityUsage[fortuneUseKey(id,playerId)] === state.round.roundNumber && mask > 0 && mask <= 15) {
      for (const attack of attacks) if (mask & fortuneAttributeMask(attack.tags)) {
        const row = { modifierId:TURNING_FORTUNE_ACTION, amount:2, instanceId:attack.instanceId };
        out.set(JSON.stringify([row.modifierId,row.instanceId]),row);
      }
    }
  }
  for (const ability of definition.abilities) {
    if (ability.kind !== 'passive' || ability.execution.mode !== 'automatic' ||
        ability.activation.trigger !== 'while_active' ||
        ability.activation.eventController !== 'event_player' || Object.keys(ability.activation).length !== 2 ||
        ability.targets.length || ability.cost.length || ability.effects.length || ability.creates.length ||
        ability.bindings?.length || Object.keys(ability.limit).length ||
        ability.lifecycle.duration !== 'while_card_active' || ability.lifecycle.cleanup !== 'when_card_leaves_active_area' ||
        Object.keys(ability.lifecycle).length !== 2) continue;
    const condition = asNode(ability.conditions[0]);
    const revealedOnly = ability.conditions.length === 1 && condition.type === 'controller_servant_revealed' && exact(condition,'type');
    const readsSituation = ability.conditions.length === 1 && condition.type === 'active_situation_printed_mana_positive' &&
      (exact(condition,'type') || (exact(condition,'type','negated') && condition.negated === true));
    const allowsAttributeRule = !ability.conditions.length ||
      (readsSituation && (condition.negated === true ? !positiveSituation : positiveSituation));
    for (const modifier of ability.ruleModifiers) {
      const scope = asNode(modifier.scope);
      if (modifier.operation !== 'add' || typeof modifier.id !== 'string' || !modifier.id ||
          !Number.isSafeInteger(modifier.value) || scope.subject !== 'controller' ||
          !exact(asNode(modifier),'id','rule','operation','value','scope')) continue;
      const row = { modifierId:modifier.id,amount:Number(modifier.value) };
      if (modifier.rule === 'attack.currentPower' && scope.object === 'attack_card') {
        for (const attack of attacks) {
          if (!ability.conditions.length && Array.isArray(scope.constraints) && scope.constraints.length === 2) {
            const [attribute,entry]=scope.constraints.map(asNode);
            const actual=state.cards.find(card=>card.instanceId===attack.instanceId);
            if (!actual || actual.controllerPlayerId!==playerId || !attribute || !entry ||
                entry.type!=='current_round_attack_entry' || !exact(entry,'type','mode') ||
                !matchesAttribute(attack.tags,attribute)) continue;
            const activation=entry.mode==='play_join_or_activate';
            const supported = activation ? exact(scope,'subject','object','constraints','powerRule') &&
              scope.powerRule==='card.manaCost' && modifier.value===0 :
              entry.mode==='play_or_join' && exact(scope,'subject','object','constraints');
            if (!supported || !hasCurrentRoundAttackEntry(state,actual,activation)) continue;
            const amount=activation ? manaCost(attack.instanceId) : row.amount;
            if (Number.isSafeInteger(amount) && amount!==0) out.set(JSON.stringify([modifier.id,attack.instanceId]),{...row,amount,instanceId:attack.instanceId});
            continue;
          }
          if ((revealedOnly && exact(scope,'subject','object') && runtime.revealedServants.includes(playerId)) ||
              (allowsAttributeRule && exact(scope,'subject','object','constraints') &&
               Array.isArray(scope.constraints) && scope.constraints.length === 1 && matchesAttribute(attack.tags,scope.constraints[0]))) {
            const paid=placement.ruleInstanceId && modifier.id===witchPaid?.modifierId &&
              hasWitchEventBoost(state,placement.ruleInstanceId,playerId,attack.instanceId);
            out.set(JSON.stringify([modifier.id,attack.instanceId]),{...row,amount:paid?3:row.amount,instanceId:attack.instanceId});
          }
        }
      } else if (includeTotal && modifier.rule === 'battle.totalPower' && exact(scope,'subject') &&
                 ability.conditions.length === 3 && ability.conditions.every(passesAttackCount)) {
        out.set(modifier.id,row);
      }
    }
  }
  return [...out.values()];
}

/** Ignore the terrain contribution at this battle's final aggregation only. */
export function neutralEventOmitsTerrainPower(state: GameState, placement: EventPlacementState): boolean {
  if (placement.visibility.scope !== 'public') return false;
  const definition = state.abilityRuntime?.pack.eventRules?.[placement.eventCardId];
  return definition?.cardType === 'event' && definition.mode === 'automatic' && definition.abilities.some(ability => {
    const [modifier] = ability.ruleModifiers;
    const scope = modifier?.scope as Record<string,unknown> | undefined;
    return ability.kind === 'passive' && ability.execution.mode === 'automatic' &&
      ability.activation.trigger === 'while_active' && ability.activation.eventController === 'event_player' &&
      Object.keys(ability.activation).length === 2 && !ability.conditions.length && !ability.targets.length &&
      !ability.cost.length && !ability.effects.length && !ability.creates.length && !ability.bindings?.length &&
      !Object.keys(ability.limit).length && ability.lifecycle.duration === 'while_card_active' &&
      ability.lifecycle.cleanup === 'when_card_leaves_active_area' && Object.keys(ability.lifecycle).length === 2 &&
      ability.ruleModifiers.length === 1 && modifier?.rule === 'battle.totalPower' && modifier.operation === 'ignore' &&
      Object.keys(modifier).length === 4 && typeof modifier.id === 'string' &&
      scope?.subject === 'controller' && scope.powerRule === 'terrain_bonus' && Object.keys(scope).length === 2;
  });
}

function neutralStandaloneModifiers(state: GameState, placement: EventPlacementState) {
  if (placement.visibility.scope !== 'public') return [];
  const event = state.abilityRuntime?.pack.eventRules?.[placement.eventCardId];
  if (event?.cardType !== 'event' || event.mode !== 'automatic') return [];
  return event.abilities.flatMap(ability => {
    if (ability.kind !== 'passive' || ability.execution.mode !== 'automatic' ||
        ability.activation.trigger !== 'while_active' || ability.activation.eventController !== 'event_player' ||
        Object.keys(ability.activation).length !== 2 || ability.conditions.length || ability.targets.length ||
        ability.cost.length || ability.effects.length || ability.creates.length || ability.bindings?.length ||
        Object.keys(ability.limit).length || ability.lifecycle.duration !== 'while_card_active' ||
        ability.lifecycle.cleanup !== 'when_card_leaves_active_area' || Object.keys(ability.lifecycle).length !== 2 ||
        ability.ruleModifiers.length !== 1) return [];
    const modifier = ability.ruleModifiers[0]!;
    return typeof modifier.id === 'string' ? [modifier] : [];
  });
}

/** Live slot power only; this never changes printed data, assignment identity, or personal terrain. */
export function neutralEventTerrainSlotAdjustment(state: GameState, location: LocationId, playerId?: string): { addition: number; disabled: boolean } {
  const closed = (state as GameState & {modeState?:{closedLocations?:LocationId[]}}).modeState?.closedLocations ?? [];
  let addition = 0, disabled = false;
  if (!state.eventPlacements.length || closed.includes(location)) return {addition,disabled};
  for (const placement of state.eventPlacements) {
    const origin = moonEventEffectLocation(state,placement.locationId);
    if (closed.includes(origin) || !groupedAt(state,origin,location) || (playerId!==undefined&&!eventAffectsPlayer(state,placement,playerId))) continue;
    for (const modifier of neutralStandaloneModifiers(state,placement).filter(modifier=>modifier.rule==='battle.totalPower')) {
      const scope = modifier.scope as Record<string,unknown> | undefined;
      if (!scope || Object.keys(scope).length !== 3 || scope.subject !== 'controller' ||
          scope.powerRule !== 'terrain_bonus' || scope.layer !== 'base') continue;
      if (modifier.operation === 'ignore' && Object.keys(modifier).length === 4) disabled = true;
      if (modifier.operation === 'add' && Object.keys(modifier).length === 5 && Number.isSafeInteger(modifier.value)) {
        addition += Number(modifier.value);
      }
    }
  }
  return {addition,disabled};
}

export function neutralEventUnoccupiedTerrainTotalPower(state: GameState, placement: EventPlacementState):
  Array<{modifierId:string;amount:number}> {
  return neutralStandaloneModifiers(state,placement).filter(modifier=>modifier.rule==='battle.totalPower').flatMap(modifier=>{
    const scope = modifier.scope as Record<string,unknown> | undefined;
    const constraints = scope?.constraints;
    if (modifier.operation !== 'add' || Object.keys(modifier).length !== 5 || !Number.isSafeInteger(modifier.value) ||
        !scope || scope.subject !== 'controller' || Object.keys(scope).length !== 2 ||
        !Array.isArray(constraints) || constraints.length !== 1 || constraints[0]?.type !== 'has_terrain' ||
        constraints[0].value !== false || Object.keys(constraints[0]).length !== 2) return [];
    return typeof modifier.id === 'string' ? [{modifierId:modifier.id,amount:Number(modifier.value)}] : [];
  });
}

/** Base terrain from actual situation/event mana already received this round. */
export function neutralEventBoardManaTerrain(state:GameState,location:LocationId,playerId:string):number {
  const runtime=state.abilityRuntime;
  if (!runtime || !state.eventPlacements.length) return 0;
  const closed=(state as GameState & {modeState?:{closedLocations?:LocationId[]}}).modeState?.closedLocations ?? [];
  if (closed.includes(location)) return 0;
  let multiplier=0;
  for (const placement of state.eventPlacements) {
    const origin=moonEventEffectLocation(state,placement.locationId);
    if (closed.includes(origin) || !groupedAt(state,origin,location) || (playerId!==undefined&&!eventAffectsPlayer(state,placement,playerId))) continue;
    for (const modifier of neutralStandaloneModifiers(state,placement).filter(modifier=>modifier.rule==='battle.totalPower')) {
      const scope=modifier.scope as Record<string,unknown>|undefined;
      if (modifier.operation==='add' && modifier.value===1 && Object.keys(modifier).length===5 &&
          scope?.subject==='controller' && scope.powerRule==='board_mana_terrain_bonus' && Object.keys(scope).length===2) multiplier++;
    }
  }
  if (!multiplier) return 0;
  const mana=runtime.events.reduce((total,row)=>total+
    (row.type==='board_mana_granted' && row.roundNumber===state.round.roundNumber && row.playerId===playerId &&
     (row.details?.source==='situation' || row.details?.source==='event') &&
     Number.isSafeInteger(row.delta) && Number(row.delta)>0 ? Number(row.delta) : 0),0);
  return mana*multiplier;
}

/** Rules at the event base-power layer, independent of current-power additions. */
export function neutralEventAttackBaseRules(state:GameState, location:LocationId, playerId?:string):
  Array<{id:string;op:'highest_printed_double'|'base_four_or_five_to_one'}> {
  const closed=(state as GameState & {modeState?:{closedLocations?:LocationId[]}}).modeState?.closedLocations ?? [];
  if (closed.includes(location)) return [];
  return state.eventPlacements.flatMap(placement=>{
    const origin=moonEventEffectLocation(state,placement.locationId);
    if(closed.includes(origin)||!groupedAt(state,origin,location)||(playerId!==undefined&&!eventAffectsPlayer(state,placement,playerId)))return [];
    return neutralStandaloneModifiers(state,placement).flatMap<{id:string;op:'highest_printed_double'|'base_four_or_five_to_one'}>(modifier=>{
      const scope=modifier.scope as Record<string,unknown>|undefined;
      const conditions=scope?.constraints;
      if(modifier.rule!=='attack.basePower'||Object.keys(modifier).length!==5||typeof modifier.id!=='string'||
         !scope||scope.subject!=='controller'||scope.object!=='attack_card'||Object.keys(scope).length!==3||
         !Array.isArray(conditions)||conditions.length!==1||!conditions[0])return [];
      const condition=conditions[0];
      if(modifier.operation==='multiply'&&modifier.value===2&&condition.type==='highest_printed_attack_power_in_battlefield'&&
         Object.keys(condition).length===1)return [{id:modifier.id,op:'highest_printed_double' as const}];
      if(modifier.operation==='set'&&modifier.value===1&&condition.type==='base_attack_power_in'&&
         Object.keys(condition).length===2&&Array.isArray(condition.value)&&condition.value.length===2&&
         condition.value[0]===4&&condition.value[1]===5)return [{id:modifier.id,op:'base_four_or_five_to_one' as const}];
      return [];
    });
  });
}

/** Existing hand/skill cost modifier payload, resolved only for its current field. */
export function neutralEventManaCostAddition(state:GameState,loc:LocationId,zone:string,playerId:string):number {
  if (zone!=='hand' && zone!=='skill') return 0;
  const closed=(state as GameState & {modeState?:{closedLocations?:LocationId[]}}).modeState?.closedLocations ?? [];
  if(closed.includes(loc))return 0;
  let addition=0;
  for(const placement of state.eventPlacements) {
    const origin=moonEventEffectLocation(state,placement.locationId);
    if(closed.includes(origin)||!groupedAt(state,origin,loc)||!eventAffectsPlayer(state,placement,playerId))continue;
    for(const m of neutralStandaloneModifiers(state,placement)){
      const scope=m.scope as Record<string,unknown>|undefined;
      const zones=scope?.zone, filters=scope?.constraints;
      if(m.rule!=='card.manaCost'||m.operation!=='add'||!Number.isSafeInteger(m.value)||Object.keys(m).length!==5||
         !scope||scope.subject!=='controller'||scope.location!=='source_location'||Object.keys(scope).length!==4||
         !Array.isArray(zones)||zones.length!==2||!zones.includes('hand')||!zones.includes('skill')||
         !Array.isArray(filters)||filters.length!==1||filters[0]?.type!=='is_attack'||Object.keys(filters[0]).length!==1)continue;
      addition+=Number(m.value);
    }
  }
  return addition;
}

export function neutralEventNoActiveBasicPower(state:GameState,placement:EventPlacementState):
  Array<{modifierId:string;amount:number}> {
  if(placement.visibility.scope!=='public')return [];
  const event=state.abilityRuntime?.pack.eventRules?.[placement.eventCardId];
  if(event?.cardType!=='event'||event.mode!=='automatic')return [];
  const rec=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
  return event.abilities.flatMap(a=>{
    const [m]=a.ruleModifiers, scope=rec(m?.scope), comparison=rec(a.conditions[0]), count=rec(comparison.left);
    const filters=Array.isArray(count.constraints)?count.constraints.map(rec):[];
    const basic=rec(filters[0]?.condition);
    if(a.kind!=='passive'||a.execution.mode!=='automatic'||a.activation.trigger!=='while_active'||
       a.activation.eventController!=='event_player'||Object.keys(a.activation).length!==2||
       a.targets.length||a.cost.length||a.effects.length||a.creates.length||a.bindings?.length||Object.keys(a.limit).length||
       a.lifecycle.duration!=='while_card_active'||a.lifecycle.cleanup!=='when_card_leaves_active_area'||Object.keys(a.lifecycle).length!==2||
       a.conditions.length!==1||comparison.type!=='lte'||comparison.right!==0||Object.keys(comparison).length!==3||
       count.op!=='count_cards'||count.scope!=='public_board'||count.controller!=='self'||Object.keys(count).length!==4||
       filters.length!==3||filters[0]?.type!=='not'||Object.keys(filters[0]).length!==2||
       basic.type!=='not_card_type'||basic.cardType!=='basic_attack'||Object.keys(basic).length!==2||
       filters[1]?.type!=='card_active'||Object.keys(filters[1]).length!==1||
       filters[2]?.type!=='in_zone'||filters[2].zone!=='attack_area'||Object.keys(filters[2]).length!==2||
       a.ruleModifiers.length!==1||!m||m.rule!=='battle.totalPower'||m.operation!=='add'||
       !Number.isSafeInteger(m.value)||Object.keys(m).length!==5||typeof m.id!=='string'||
       scope.subject!=='controller'||Object.keys(scope).length!==1)return [];
    return [{modifierId:m.id,amount:Number(m.value)}];
  });
}

export function neutralEventLocksMovement(state:GameState,placement:EventPlacementState):boolean {
  return neutralStandaloneModifiers(state,placement).some(m=>{
    const scope=m.scope as Record<string,unknown>|undefined;
    return m.rule==='enter_or_leave_current_battlefield'&&m.operation==='forbid'&&Object.keys(m).length===4&&
      scope?.subject==='all_players'&&Object.keys(scope).length===1;
  });
}
export function neutralEventForbidsCostlessBasic(state:GameState,location:LocationId,playerId:string):boolean {
  const closed=(state as GameState & {modeState?:{closedLocations?:LocationId[]}}).modeState?.closedLocations ?? [];
  if(closed.includes(location))return false;
  type Node = Record<string,unknown>;
  const asNode=(v:unknown):Node=>v&&typeof v==='object'&&!Array.isArray(v)?v as Node:{};
  return state.eventPlacements.some(placement=>{
    const origin=moonEventEffectLocation(state,placement.locationId);
    if(closed.includes(origin)||!groupedAt(state,origin,location)||!eventAffectsPlayer(state,placement,playerId))return false;
    return neutralStandaloneModifiers(state,placement).some(m=>{
      const scope=asNode(m.scope), constraints=Array.isArray(scope.constraints)?scope.constraints.map(asNode):[];
      const basic=asNode(constraints[0]?.condition), paid=asNode(constraints[1]?.condition);
      return m.rule==='play_card_attribute'&&m.operation==='forbid'&&Object.keys(m).length===4&&
        scope.subject==='controller'&&scope.object==='attack_card'&&Object.keys(scope).length===3&&
        constraints.length===2&&constraints.every(n=>n.type==='not'&&Object.keys(n).length===2)&&
        basic.type==='not_card_type'&&basic.cardType==='basic_attack'&&Object.keys(basic).length===2&&
        paid.type==='current_mana_cost_at_least'&&paid.value===1&&Object.keys(paid).length===2;
    });
  });
}

export function neutralEventVpLeaderGapPower(state:GameState,placement:EventPlacementState,playerId:string):
  Array<{modifierId:string;amount:number}> {
  const supported=neutralStandaloneModifiers(state,placement).filter(m=>{
    const scope=m.scope as Record<string,unknown>|undefined;
    return m.rule==='battle.totalPower'&&m.operation==='add'&&m.value===1&&Object.keys(m).length===5&&
      scope?.subject==='controller'&&scope.powerRule==='leader_vp_gap'&&Object.keys(scope).length===2;
  });
  if(!supported.length)return [];
  const player=state.players.find(p=>p.id===playerId&&p.status==='active');
  if(!player)return [];
  // The ranking population matches the rules' active-player victory ranking.
  const amount=state.players.reduce((highest,p)=>p.status==='active'?Math.max(highest,p.vp):highest,player.vp)-player.vp;
  return amount>0?supported.flatMap(m=>typeof m.id==='string'?[{modifierId:m.id,amount}]:[]):[];
}

export function eventRulePlacementByInstance(state: GameState, ruleInstanceId: string): EventPlacementState | undefined {
  return state.eventPlacements.find((placement) => placement.ruleInstanceId === ruleInstanceId);
}