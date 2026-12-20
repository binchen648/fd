import { publicEventSource, type PublicEventSource } from './public-event-source';
import type { GameState } from '../schema/game';
import type { LocationId, LocationDefinition } from '../schema/location';
import type { AbilityPlayerView, DeployPlayerAction } from '../ability/types';
import type { MatchSessionLogEntry } from '../match-session';
import { canOccupyLocation, getEnabledLocations } from '../core/map-engine';
import { isClimaxRound, previewDeploymentMana } from '../core/rule-overrides';
import { deploymentSlots, stomachAllowsBattlefieldDeployment } from '../ability/deployment-hooks';
import { fujinoPhysicalInjury } from '../ability/fujino-injury-draw';
import { preferredDeploymentTerrainIndex, occupiedTerrainSlots } from '../ability/terrain-state';
import { neutralEventLocksMovement, neutralEventOmitsTerrainPower, neutralEventTerrainSlotAdjustment } from '../ability/event-rule';
import { movementLocks } from '../ability/movement-locks';
import { normalMovementDenial } from '../ability/interpreter';
import { groupedAt } from '../ability/moon-merge';
import { projectAbilityFieldPower } from '../core/combat-resolver';
import { moonEventEffectLocation } from '../ability/moon-event-locality';
import { blankEarthIsCurrent } from '../ability/alien-blank-earth';
import { effectiveEventPlacementVp } from '../ability/event-challenge';
import { activeExactEvents, LAST_LAUGH, isActiveExactEvent } from '../ability/event-reward-routing';
import { INTIMIDATION, MERGED_VORTEX, neutralIntimidationEntryFee } from '../ability/event-movement-effects';
import { quoteAmakusaVoluntaryEntry } from '../ability/amakusa-voluntary-entry';

type WorkshopResident =
  | { playerId: string; status: 'awarded'; slotIndex: number; appliedManaReward: number }
  | { playerId: string; status: 'moved_without_reward' | 'unconfirmed' };
type TerrainSlot = {
  slotIndex: number; printed: number; occupantId: string | null; phantom: boolean;
  baseDisabled: boolean; omitPower: boolean; adjustedBase: number;
  /** A multi-slot total is attributed once to its first slot, not split by guesswork. */
  contribution?: number; includedAtSlotIndex?: number; supersededBySlotIndex?: number;
};
type PublicEffect = {
  sourceId: string;
  kind: 'terrain_disabled' | 'terrain_omitted' | 'terrain_add' | 'blocks_entry' |
    'blocks_exit' | 'entry_fee' | 'event_vp' | 'closed' | 'deployment_limit';
  value?: number;
};
type DeploymentOption = {
  terrainBid?: number; entryManaCost: number; entrySealCost: number;
  slotIndex?: number | null; printedManaReward?: number; expectedManaReward?: number;
};
interface BoardLocation {
  closed: boolean;
  deploymentLimit?: number;
  workshop?: { printed: number[]; residents: WorkshopResident[] };
  terrain?: TerrainSlot[];
  /** Separate-field total only. A shared battlefield has a single total on the body. */
  phantomPowerByPlayerId?: Record<string, number>;
  printedVp?: NonNullable<LocationDefinition['vpRewardRules']>;
  /** Public contributions only, not an award or a promise of final VP. */
  effects: PublicEffect[];
  /** Public event sources for the field; link effects by sourceId, not by card name. */
  eventSources?: PublicEventSource[];
  eventVpIncomplete?: true;
  /** Only present in this viewer's own decision window. Never construct a command from these. */
  deploy?: { options: DeploymentOption[]; reason?: 'closed' | 'no_slot' | 'restricted' |
    'insufficient_command_seals' | 'insufficient_mana' | 'capacity' | 'not_deployable' };
  move?: { allowed: true; manaCost?: number } |
    { allowed: false; reason: ReturnType<typeof normalMovementDenial> | 'closed' | 'battle_resolved' };
}
export type ProjectedBoardLocations = Partial<Record<LocationId, BoardLocation>>;

function workshopResidents(s: GameState, logs: readonly MatchSessionLogEntry[], size: number) {
  const rows = s.players.filter(p => p.locationId === 'magic_workshop' && p.status === 'active')
    .map(({id: playerId}): WorkshopResident => {
      // Moving back does not resurrect the earlier award. Moving in creates no physical reward slot.
      if (s.abilityRuntime?.playersMovedThisRound?.some(m => m.playerId === playerId && m.locationId === 'magic_workshop'))
        return { playerId, status: 'moved_without_reward' };
      // Full signed session history, not the truncated client log. Stop at a newer deployment.
      for (let i = logs.length - 1; i >= 0; i--) {
        const row = logs[i]!;
        if (row.round !== s.round.roundNumber || row.payload?.playerId !== playerId) continue;
        if (row.type === 'player_deployed') break;
        if (row.type !== 'workshop_deployment_mana_awarded') continue;
        const { slotIndex, appliedManaReward, locationId } = row.payload;
        if (locationId === 'magic_workshop' && typeof slotIndex === 'number' && Number.isSafeInteger(slotIndex) &&
            slotIndex >= 0 && slotIndex < size && typeof appliedManaReward === 'number' &&
            Number.isSafeInteger(appliedManaReward) && appliedManaReward >= 0)
          return { playerId, status: 'awarded', slotIndex, appliedManaReward };
        break;
      }
      return { playerId, status: 'unconfirmed' };
    });
  // A conflicting historical assignment is not proof of either current slot.
  return rows.map((row): WorkshopResident => row.status === 'awarded' &&
    rows.some(other => other !== row && other.status === 'awarded' && row.slotIndex === other.slotIndex)
    ? { playerId: row.playerId, status: 'unconfirmed' } : row);
}

function projectTerrain(s: GameState, view: AbilityPlayerView, id: LocationId, effects: PublicEffect[]): TerrainSlot[] {
  const terrain = view.terrainSlots![id]!;
  const actual = occupiedTerrainSlots(s, id);
  const { addition, disabled } = blankEarthIsCurrent(s) ? { addition:0, disabled:false } : neutralEventTerrainSlotAdjustment(s, id);
  const omitPower = effects.some(e => e.kind === 'terrain_omitted');
  return terrain.bonuses.map((printed, slotIndex) => {
    const occupantId = terrain.occupants[slotIndex] ?? null;
    const phantom = !!occupantId && actual[slotIndex] === null;
    const row: TerrainSlot = { slotIndex, printed, occupantId, phantom, baseDisabled: disabled, omitPower,
      adjustedBase: disabled ? 0 : printed + addition };
    // Reuse exactly the already-published breakdown. No private power calculations in advance.
    if (!occupantId) return row;
    const power = view.battlePowerBreakdownsByPlayer?.[occupantId];
    if (!power) return row;
    const modifierForSlot = (index: number) => power.modifiers.find(m => m.source === 'location' &&
      m.label === id + '.terrain_' + (index + 1));
    const phantomIndex = terrain.occupants.findIndex((owner, index) => owner === occupantId && actual[index] === null);
    if (phantomIndex >= 0 && actual.includes(occupantId)) {
      const contributingIndex = terrain.occupants.findIndex((owner, index) => owner === occupantId && !!modifierForSlot(index));
      if (contributingIndex >= 0) {
        if (slotIndex === contributingIndex) row.contribution = modifierForSlot(slotIndex)!.value;
        else if (slotIndex === phantomIndex || contributingIndex === phantomIndex) row.supersededBySlotIndex = contributingIndex;
        else row.includedAtSlotIndex = contributingIndex;
        return row;
      }
    }
    if (phantom) {
      const published = modifierForSlot(slotIndex);
      if (published) row.contribution = published.value;
      return row;
    }
    const anchor = actual.indexOf(occupantId);
    if (anchor !== slotIndex) row.includedAtSlotIndex = anchor;
    else row.contribution = modifierForSlot(slotIndex)?.value ?? 0;
    return row;
  });
}

function publicEffects(s: GameState, id: LocationId, closed: readonly LocationId[]): PublicEffect[] {
  // These rows are the common field, not any one player's eligibility or private Whiteout decision.
  if (blankEarthIsCurrent(s)) return closed.includes(id) ? [] : s.eventPlacements
    .filter(p => p.visibility.scope === 'public' && groupedAt(s, p.locationId, id))
    .map(p => ({ sourceId:p.eventCardId, kind:'event_vp',
      ...(Number.isSafeInteger(p.victoryPoints) ? {value:effectiveEventPlacementVp(p)} : {}) }));
  const effects: PublicEffect[] = [];
  for (const lock of movementLocks(s).filter(l => l.locationId === id)) {
    if (lock.blocksEntry) effects.push({ sourceId: lock.sourceId, kind: 'blocks_entry' });
    if (lock.blocksExit) effects.push({ sourceId: lock.sourceId, kind: 'blocks_exit' });
  }
  for (const [sourceId, kind] of [[MERGED_VORTEX, 'blocks_exit'], [INTIMIDATION, 'entry_fee']] as const) {
    if (activeExactEvents(s, id, sourceId).length && !effects.some(e => e.kind === kind && e.sourceId === sourceId))
      effects.push({ sourceId, kind });
  }
  if (closed.includes(id)) return effects;
  for (const p of s.eventPlacements) {
    if (p.visibility.scope !== 'public') continue;
    const sourceId = p.eventCardId;
    if (groupedAt(s, p.locationId, id)) {
      const value = effectiveEventPlacementVp(p) + (isClimaxRound(s) && isActiveExactEvent(s, p, LAST_LAUGH) ? 2 : 0);
      effects.push({ sourceId, kind: 'event_vp', ...(Number.isSafeInteger(p.victoryPoints) ? { value } : {}) });
    }
    const origin = moonEventEffectLocation(s, p.locationId);
    if (origin === id && neutralEventLocksMovement(s, p)) {
      for (const kind of ['blocks_entry','blocks_exit'] as const)
        if (!effects.some(e => e.sourceId === sourceId && e.kind === kind)) effects.push({ sourceId, kind });
    }
    if (!groupedAt(s, origin, id)) continue;
    if (!closed.includes(p.locationId) && neutralEventOmitsTerrainPower(s, p))
      effects.push({ sourceId, kind: 'terrain_omitted' });
    const change = neutralEventTerrainSlotAdjustment({ ...s, eventPlacements: [p] }, id);
    if (change.disabled) effects.push({ sourceId, kind: 'terrain_disabled' });
    if (change.addition) effects.push({ sourceId, kind: 'terrain_add', value: change.addition });
  }
  return effects;
}

export function projectBoardLocations(s: GameState, view: AbilityPlayerView, viewerId: string,
  logs: readonly MatchSessionLogEntry[], workshop: readonly number[],
  workshopSlot: (state: GameState, playerId: string) => number, ownsDeployment: boolean): ProjectedBoardLocations {
  const result: ProjectedBoardLocations = {};
  const actor = s.players.find(p => p.id === viewerId && p.status === 'active');
  const deployments = view.legalActions.filter((a): a is DeployPlayerAction => a.type === 'deploy_player');
  const moving = view.legalActions.some(a => a.type === 'skip_normal_move');
  const mode = (s as GameState & { modeState?: { closedLocations?: LocationId[];
    deploymentLimitOnly?: Partial<Record<LocationId, number>> } }).modeState;
  const closed = mode?.closedLocations ?? [];
  const sources = s.eventPlacements.flatMap(placement=>publicEventSource(s,placement)??[]);
  const incomplete = s.eventPlacements.some(p => p.visibility.scope !== 'public');
  for (const location of getEnabledLocations(s.map, s.locationConfig)) {
    const id = location.id;
    const effects = publicEffects(s, id, closed);
    const row: BoardLocation = { closed: closed.includes(id), effects };
    if (!row.closed) {
      const applicable=sources.filter(source=>groupedAt(s,source.battlefieldId,id) && !closed.includes(source.battlefieldId));
      if (applicable.length) row.eventSources=applicable;
    }
    // Both the presence and its owner's live power must already be visible to this viewer.
    const presences = view.extraPlayerPresences?.filter(p => p.locationId === id &&
      view.battlePowerBreakdownsByPlayer?.[p.playerId] &&
      !!view.players.find(owner => owner.id === p.playerId)?.locationId &&
      !groupedAt(s, s.players.find(owner => owner.id === p.playerId)?.locationId, id));
    if (presences?.length) {
      const totals = projectAbilityFieldPower(s, id, presences.map(p => p.playerId));
      if (totals.size) row.phantomPowerByPlayerId = Object.fromEntries(totals);
    }
    result[id] = row;
    const limit = mode?.deploymentLimitOnly?.[id];
    if (limit !== undefined) row.deploymentLimit = limit;
    if (s.currentSituationCardId) {
      if (row.closed) effects.push({ kind: 'closed', sourceId: s.currentSituationCardId });
      if (limit !== undefined) effects.push({ kind: 'deployment_limit', sourceId: s.currentSituationCardId, value: limit });
    }
    if (location.vpRewardRules) row.printedVp = { ...location.vpRewardRules };
    if (location.tags.includes('battlefield') && (incomplete || effects.some(e => e.kind === 'event_vp' && e.value === undefined)))
      row.eventVpIncomplete = true;
    if (id === 'magic_workshop') row.workshop = { printed: [...workshop], residents: workshopResidents(s, logs, workshop.length) };
    if (view.terrainSlots?.[id]) row.terrain = projectTerrain(s, view, id, effects);
    if (!actor) continue;
    if (moving) {
      const action = view.legalActions.find(a => a.type === 'normal_move' && a.locationId === id);
      row.move = action?.type === 'normal_move'
        ? { allowed: true, ...(action.manaCost !== undefined ? { manaCost: action.manaCost } : {}) }
        : { allowed: false, reason: row.closed ? 'closed' : s.battleResults.some(r => r.battlefieldId === id)
          ? 'battle_resolved' : normalMovementDenial(s, viewerId, id) };
    }
    if (!ownsDeployment) continue;
    const entry = quoteAmakusaVoluntaryEntry(s, viewerId, id, viewerId);
    const index = id === 'magic_workshop' ? workshopSlot(s, viewerId) : -1;
    const options = deployments.filter(a => a.locationId === id).map(action => {
      const option: DeploymentOption = { entryManaCost: action.entryManaCost ?? 0, entrySealCost: entry ? 1 : 0 };
      if (action.terrainBid !== undefined) option.terrainBid = action.terrainBid;
      if (location.terrainBonuses?.length) {
        const slots = deploymentSlots(s, viewerId, id, location.terrainBonuses.length, action.terrainBid ?? 0);
        option.slotIndex = preferredDeploymentTerrainIndex(s, viewerId, id, slots.usableSlotIndexes) ?? null;
      }
      if (id === 'magic_workshop') {
        const printed = workshop[index];
        option.slotIndex = printed === undefined ? null : index;
        if (printed !== undefined) {
          option.printedManaReward = printed;
          const players = s.players.map(p => p.id === viewerId ? { ...p, locationId: id, mana: p.mana - option.entryManaCost } : p);
          option.expectedManaReward = previewDeploymentMana({ ...s, players }, viewerId, printed);
        }
      }
      return option;
    });
    row.deploy = { options };
    if (!options.length) {
      const residents = s.players.filter(p => p.id !== viewerId && p.status === 'active' && p.locationId === id);
      const noSlot = id === 'magic_workshop' ? !!fujinoPhysicalInjury(s, viewerId, 'stomach') && index < 0 :
        location.tags.includes('battlefield') && !stomachAllowsBattlefieldDeployment(s, viewerId, id);
      const full = (limit !== undefined && residents.length >= limit) || !canOccupyLocation({
        map: s.map, config: s.locationConfig, locationId: id, movingPlayerId: viewerId,
        occupyingPlayerIds: residents.map(p => p.id), ...(s.ruleOverrides ? {ruleOverrides:s.ruleOverrides} : {}),
      });
      row.deploy.reason = row.closed ? 'closed' : id === 'recon' ? 'not_deployable' :
        full ? 'capacity' : noSlot ? 'no_slot' :
        entry && !entry.affordable ? 'insufficient_command_seals' :
        actor.mana < neutralIntimidationEntryFee(s, viewerId, actor.locationId, id) ? 'insufficient_mana' : 'restricted';
    }
  }
  return result;
}
