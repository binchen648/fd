import { unclaimedBattlefieldTerrainBonus } from '../ability/unclaimed-terrain-upkeep-capability';
import { witchRankTerrain } from '../ability/event-witch-rank';
import { neutralEventBoardManaTerrain } from '../ability/event-rule';
import {indiaTownTerrain} from '../ability/peperoncino-era-cycle';
import { persistentLocationTerrainAdvantage } from '../ability/persistent-location-terrain-capability';
import { roundCurrentLocationTerrainBonus } from '../ability/round-skill-profile-capability';
import { ALICE_TERRAIN, aliceAscensionSource, alicePhantom } from '../ability/alice-play-and-loss';
import { retainedTerrainValue, ownedTerrainBase, phantomTerrainIndex, terrainSlotValues } from '../ability/terrain-state';
import { cardTextSuppressionSource, musashiEarthTerrain } from '../ability/interpreter';
import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import { getLocationById } from './map-engine';
import { groupLocation, groupedAt } from '../ability/moon-merge';

function modeState(state: GameState): Record<string, unknown> {
  return (state as unknown as { modeState?: Record<string, unknown> }).modeState ?? {};
}
function liveTerrainEntry(state: GameState, entry: Record<string, unknown>): boolean {
  if (typeof entry.expiresAtRound === 'number' && state.round.roundNumber >= entry.expiresAtRound) return false;
  if (entry.sourceMustRemainActive !== true) return true;
  const source = state.cards.find(c => c.instanceId === entry.sourceCardId);
  return !!source && (['field','attack_area'].includes(source.zone) || source.zone==='skill' && state.abilityRuntime?.pack.cards[source.definitionId]?.cardType==='master_skill') && source.controllerPlayerId === entry.playerId &&
    state.abilityRuntime?.cardState[source.instanceId]?.active === true && state.abilityRuntime.cardState[source.instanceId]?.faceDown !== true;
}

function hasActiveBasicCardAtBattlefield(
  state: GameState,
  playerId: string,
  battlefieldId: LocationId,
  rule: string,
): boolean {
  return state.cards.some((card) =>
    card.controllerPlayerId === playerId &&
    state.abilityRuntime?.pack.cards[card.definitionId]?.abilities.some((ability) =>
      ability.ruleModifiers.some((modifier) => modifier.rule === rule)) &&
    card.zone === 'attack_area' && !cardTextSuppressionSource(state,card.instanceId,battlefieldId) &&
    state.players.some((player) => player.id === playerId && player.locationId === battlefieldId) &&
    state.abilityRuntime?.cardState[card.instanceId]?.active === true &&
    state.abilityRuntime.cardState[card.instanceId]?.faceDown !== true);
}

export function hasRemoteOperationBonus(state: GameState, playerId: string, battlefieldId: LocationId): boolean {
  return hasActiveBasicCardAtBattlefield(state, playerId, battlefieldId, 'terrain.multiplier');
}

function terrainMultiplierForPlayer(state: GameState, playerId: string): number {
  const entries = modeState(state).terrainMultipliers;
  const authoredMultiplier = !Array.isArray(entries) ? 1 : entries.reduce((multiplier, entry) => {
    if (!entry || typeof entry !== 'object') return multiplier;
    if (!liveTerrainEntry(state, entry)) return multiplier;
    const candidate = entry as { playerId?: string; multiplier?: number; expiresAtRound?: number };
    if (candidate.expiresAtRound !== undefined && state.round.roundNumber >= candidate.expiresAtRound) return multiplier;
    return candidate.playerId === playerId && typeof candidate.multiplier === 'number'
      ? multiplier * candidate.multiplier
      : multiplier;
  }, 1);
  const currentBattlefieldId = state.players.find((player) => player.id === playerId)?.locationId;
  return currentBattlefieldId && hasRemoteOperationBonus(state, playerId, currentBattlefieldId)
    ? authoredMultiplier * 2
    : authoredMultiplier;
}

function isTerrainSuppressedByAuthoredDuel(state: GameState, battlefieldId: LocationId, playerId: string): boolean {
  const runtime = state.abilityRuntime;
  if (!runtime) return false;
  for (const ongoing of runtime.ongoingEffects) {
    const sourceCard = state.cards.find((card) => card.instanceId === ongoing.sourceCardId);
    const controller = state.players.find((player) => player.id === ongoing.controllerId);
    if (!sourceCard || !['field', 'attack_area'].includes(sourceCard.zone) || !runtime.cardState[sourceCard.instanceId]?.active) continue;
    if (!groupedAt(state, controller?.locationId, battlefieldId)) continue;
    const blocksTerrain = ongoing.ruleModifiers.some((modifier) =>
      modifier.definition.operation === 'ignore' &&
      modifier.definition.rule === 'terrain_and_external_servant_or_npc_effects');
    if (!blocksTerrain) continue;
    if (playerId === ongoing.controllerId) return true;
    const player = state.players.find((candidate) => candidate.id === playerId);
    if (groupedAt(state, player?.locationId, battlefieldId) || groupedAt(state, alicePhantom(state, playerId)?.location, battlefieldId)) return true;
  }
  return false;
}

export function assignedTerrainSlotIndex(state: GameState, battlefieldId: LocationId, playerId: string): number | undefined {
  // This metric is a defensive pure read, not snapshot admission. Invalid other
  // slots do not change the identity/value of this player's printed slot.
  const assignments=modeState(state).terrainAssignments;
  if (!assignments || typeof assignments!=='object') return undefined;
  const slots=(assignments as Record<string,unknown>)[battlefieldId];
  if (!Array.isArray(slots)) return undefined;
  const actor=state.players.find(p=>p.id===playerId && p.status==='active' && p.locationId===battlefieldId);
  if (!actor) return undefined;
  const index=slots.indexOf(playerId),count=getLocationById(state.map,state.locationConfig,battlefieldId)?.terrainBonuses?.length??0;
  return index>=0 && index<count ? index : undefined;
}

function terrainContributionForOwnedSlots(
  state: GameState,
  battlefieldId: LocationId,
  playerId: string,
  terrainSlotIndex: number,
  singleAliceToken: boolean,
  countedSharedRows?: Set<unknown>,
  includeAliceSharedTerrain = !singleAliceToken,
): { value: number; slotIndex: number } | undefined {
  const location = getLocationById(state.map, state.locationConfig, battlefieldId);
  if (!location?.terrainBonuses?.length || isTerrainSuppressedByAuthoredDuel(state, battlefieldId, playerId)) return undefined;
  if (state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[playerId]?.caenis_no_terrain_round === state.round.roundNumber) return undefined;
  const retained=retainedTerrainValue(state,playerId,battlefieldId);
  const slotValues=terrainSlotValues(state,battlefieldId,location.terrainBonuses,playerId);
  let baseValue = terrainSlotIndex === -1 ? 0 : slotValues[terrainSlotIndex];
  let contributingSlotIndex = terrainSlotIndex;
  // Live terrain consumers pass the first owned slot. Use it as the anchor
  // for a confirmed two-slot occupation, preserving explicit single-slot reads.
  const assigned = assignedTerrainSlotIndex(state, battlefieldId, playerId);
  if (terrainSlotIndex >= 0 && assigned === terrainSlotIndex) {
    const assignments = modeState(state).terrainAssignments as Record<string, unknown> | undefined;
    const occupied = assignments?.[battlefieldId];
    if (Array.isArray(occupied)) {
      const printed = slotValues.filter((_, index) => occupied[index] === playerId);
      if (printed.length === 2) baseValue = printed[0]! + printed[1]!;
    }
  }
  const entries = modeState(state).terrainBonuses;
  const sharedRows = countedSharedRows ? new Set<unknown>() : undefined;
  const sumBonuses = (layer: 'base' | 'final'): number => !Array.isArray(entries) ? 0 : entries.reduce((sum, entry) => {
    if (!entry || typeof entry !== 'object') return sum;
    if (!liveTerrainEntry(state, entry) || (entry.layer === 'base' ? 'base' : 'final') !== layer) return sum;
    const candidate = entry as { playerId?: string; bonus?: number; locationId?: string; expiresAtRound?: number };
    if (candidate.playerId !== playerId || typeof candidate.bonus !== 'number') return sum;
    if (candidate.locationId !== undefined && candidate.locationId !== battlefieldId) return sum;
    if (candidate.expiresAtRound !== undefined && state.round.roundNumber >= candidate.expiresAtRound) return sum;
    // A single unscoped modifier row describes one player-level terrain gain.
    // Its contribution is global, even if two physical Alice tokens occupy separate fields.
    // Keep distinct rows (including equal-valued rows from independent sources).
    if (candidate.locationId === undefined && countedSharedRows) {
      if (countedSharedRows.has(entry)) return sum;
      sharedRows?.add(entry);
    }
    return sum + candidate.bonus;
  }, 0);
  const phantom = alicePhantom(state, playerId);
  const phantomIndexHere = phantom?.location === battlefieldId ? phantomTerrainIndex(state, playerId, battlefieldId) : undefined;
  const sharesLocalSlots = !singleAliceToken && terrainSlotIndex >= 0 && assigned === terrainSlotIndex && phantomIndexHere !== undefined;
  // Alice is one player, even with two occupied tokens in this field. Apply
  // the stronger effective occupied base once (body wins ties). Body-only
  // multi-slot mechanics are unchanged, as are all higher-priority base overrides.
  if (sharesLocalSlots && (slotValues[phantomIndexHere] ?? 0) > (baseValue ?? 0)) {
    baseValue = slotValues[phantomIndexHere];
    contributingSlotIndex = phantomIndexHere;
  }
  const boardTerrain=neutralEventBoardManaTerrain(state,battlefieldId,playerId);
  const eventBase=boardTerrain && (assigned!==undefined || phantomIndexHere!==undefined) ? boardTerrain : 0;
  const baseBonuses=witchRankTerrain(state,battlefieldId,playerId)+eventBase+indiaTownTerrain(state,playerId,battlefieldId)+roundCurrentLocationTerrainBonus(state,playerId,battlefieldId)+sumBonuses('base')+musashiEarthTerrain(state,playerId,battlefieldId)+unclaimedBattlefieldTerrainBonus(state,playerId,battlefieldId);
  const permanent=persistentLocationTerrainAdvantage(state,playerId,battlefieldId);
  const overridingBase = retained ?? permanent;
  if (overridingBase !== undefined) {
    baseValue = overridingBase;
    contributingSlotIndex = terrainSlotIndex;
  }
  const body=state.players.find(p=>p.id===playerId)?.locationId;
  const phantomBase=(loc:LocationId)=>{
    const index=phantomTerrainIndex(state,playerId,loc);
    if(index===undefined)return 0;
    const values=getLocationById(state.map,state.locationConfig,loc)?.terrainBonuses??[];
    return terrainSlotValues(state,loc,values,playerId)[index]??0;
  };
  const share=includeAliceSharedTerrain&&!!body&&!!phantom&&body!==phantom.location&&!!aliceAscensionSource(state,playerId,ALICE_TERRAIN);
  const sharedBase=!share ? 0 : phantom.location===battlefieldId ? ownedTerrainBase(state,playerId,body) :
    body===battlefieldId ? phantomBase(phantom.location) : 0;
  const presenceBase = !singleAliceToken && !sharesLocalSlots && phantomIndexHere !== undefined ? slotValues[phantomIndexHere] ?? 0 : 0;
  if (terrainSlotIndex === -1 && baseBonuses === 0 && sharedBase===0 && presenceBase===0 && retained===undefined && permanent===undefined) return undefined;
  if(typeof baseValue==='number')baseValue+=sharedBase+presenceBase;
  if (typeof baseValue !== 'number') return undefined;
  const value = (baseValue + baseBonuses) * terrainMultiplierForPlayer(state, playerId) + sumBonuses('final');
  if (sharedRows) for (const row of sharedRows) countedSharedRows?.add(row);
  return { value, slotIndex: contributingSlotIndex };
}

export function terrainContributionAt(
  state: GameState, battlefieldId: LocationId, playerId: string,
  terrainSlotIndex: number, singleAliceToken = false,
  includeAliceSharedTerrain = !singleAliceToken,
): { value: number; slotIndex: number } | undefined {
  return terrainContributionForOwnedSlots(state, battlefieldId, playerId, terrainSlotIndex, singleAliceToken, undefined, includeAliceSharedTerrain);
}

export function terrainBonusAt(
  state: GameState, battlefieldId: LocationId, playerId: string, terrainSlotIndex: number,
): number | undefined {
  return terrainContributionAt(state, battlefieldId, playerId, terrainSlotIndex)?.value;
}

export function currentDeploymentBonus(state: GameState, playerId: string, battlefieldIdOverride?: LocationId): number {
  const battlefieldId = battlefieldIdOverride ?? state.players.find((player) => player.id === playerId)?.locationId;
  if (!battlefieldId) return 0;
  const location = getLocationById(state.map, state.locationConfig, battlefieldId);
  if (!location?.tags.includes('battlefield')) return 0;
  const terrainSlotIndex = assignedTerrainSlotIndex(state, battlefieldId, playerId);
  return terrainBonusAt(state, battlefieldId, playerId, terrainSlotIndex ?? -1) ?? 0;
}

/** Total terrain advantage owned by playerId across body and Alice phantom without double-counting shared Alice terrain. */
export function totalControlledTerrainBonus(state: GameState, playerId: string): number {
  const bodyLoc = state.players.find((player) => player.id === playerId)?.locationId;
  const bodyIsBattlefield = Boolean(bodyLoc && getLocationById(state.map, state.locationConfig, bodyLoc)?.tags.includes('battlefield'));
  const bodyBonus = () => Math.max(0, currentDeploymentBonus(state, playerId));
  const phLoc = alicePhantom(state, playerId)?.location;
  if (!phLoc || phLoc === bodyLoc) return bodyBonus();
  const phLocation = getLocationById(state.map, state.locationConfig, phLoc);
  if (!phLocation?.tags.includes('battlefield')) return bodyBonus();
  // Two physical locations joined as one battle group contribute the higher
  // effective terrain once. Do not inspect final power (which can itself depend
  // on the cost quoted by this function), or omit terrain merely because the
  // battle-total projection omits it.
  if (bodyLoc && bodyIsBattlefield && groupLocation(state, bodyLoc) === groupLocation(state, phLoc)) {
    return Math.max(bodyBonus(), terrainBonusAt(state, phLoc, playerId, -1) ?? 0);
  }
  // Read each occupied physical token once. Alice's ascension shares printed slots
  // into each *battle* projection but cannot add the same owned slots twice.
  // Independent per-field modifiers still belong to their actual field.
  const countedSharedRows = new Set<unknown>();
  const body = bodyLoc && bodyIsBattlefield ? terrainContributionForOwnedSlots(state, bodyLoc, playerId,
    assignedTerrainSlotIndex(state, bodyLoc, playerId) ?? -1, true, countedSharedRows) : undefined;
  const phantom = terrainContributionForOwnedSlots(state, phLoc, playerId,
    phantomTerrainIndex(state, playerId, phLoc) ?? -1, true, countedSharedRows);
  return Math.max(0, body?.value ?? 0) + Math.max(0, phantom?.value ?? 0);
}
