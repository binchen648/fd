import {kariyaOwnTurnMovementLocked,kariyaStepTax} from '../ability/kariya-abilities';
import { goredolfOwnTurnMovementLocked } from '../ability/goredolf-round-commitment';
import { hasSakuraCorruptedChalice } from '../ability/sakura-master';
import { appendDoNativeLog } from '../do-incremental-capture';
import { alicePhantom, presentInExactField } from '../ability/alice-play-and-loss';
import { effectiveMovementMap, printedMovementArrow } from '../ability/fujino-movement-warp';
import { effectiveLocationRestrictionBlocksMovement } from '../ability/effective-location-restriction-capability';
import {boundOpponentRoundMovementLocked} from "../ability/definition-resource-binding-capability";
import { workshopActive } from '../ability/taiga-stamps';
import { cielNormalEngagementOwner } from '../ability/ciel-normal-movement';
import { commitAmakusaMana, quoteAmakusaMana, type AmakusaManaQuote } from '../ability/amakusa-mana-payment';
import { debitAmakusaVoluntaryEntry, quoteAmakusaVoluntaryEntry } from '../ability/amakusa-voluntary-entry';
import {groupLocation,groupedAt} from '../ability/moon-merge';
import { neutralIntimidationEntryFee, planNeutralEventMovement, settleNeutralEventMovement } from '../ability/event-movement-effects';
import { movementLockAt } from '../ability/movement-locks';
import {releaseTerrain} from '../ability/terrain-state';
import { cloneDoExecutionRuntime, cloneDoExecutionState } from '../do-incremental-capture';
import type { GameState } from "../schema/game";
import type { LocationId, MapDefinition, MatchLocationConfig } from "../schema/location";

import { canOccupyLocationInState, getLocationById } from "./map-engine";
import { hasKuzukiOutsiderWorkshopSource, movementLockedByPersistentRule, observeReducedManaSpend, rulerSealMovementLocked } from "./rule-overrides";

const STARTING_LOCATION_BY_SEAT: Record<number, LocationId> = {
  1: "miyama_town",
  2: "shinto",
  3: "magic_workshop",
  4: "recon",
  5: "miyama_town",
  6: "shinto",
  7: "moon_holy_grail",
};

export interface MovementResult {
  nextState: GameState;
  placedPlayerIds: string[];
}

export interface MovePlayerInput {
  playerId: string;
  to: LocationId;
  movementKind: "normal" | "effect";
  /** Explicit trusted exception for an already-authorized effect that ignores card movement restrictions. */
  ignoreCardMovementRestrictions?: boolean;
}

export interface MovePlayerResult extends MovementResult {
  moved: boolean;
  manaSpent: number;
  eventEntryManaSpent?: number;
  lastEntrySealSpent?: true;
  reason?:
    | "player_not_found"
    | "inactive"
    | "no_location"
    | "not_in_action_phase"
    | "engaged"
    | "movement_locked"
    | "invalid_path"
    | "insufficient_mana"
    | "insufficient_command_seals"
    | "destination_blocked";
}

export function assignInitialPlayerLocations(state: GameState): MovementResult {
  const placedPlayerIds: string[] = [];

  const nextState: GameState = {
    ...state,
    players: state.players.map((player) => {
      if (player.status !== "active") {
        return player;
      }

      const targetLocation = STARTING_LOCATION_BY_SEAT[player.seat];
      if (!targetLocation) {
        return player;
      }

      placedPlayerIds.push(player.id);

      return {
        ...player,
        locationId: targetLocation,
      };
    }),
    log: appendDoNativeLog(state.log,
      placedPlayerIds.map((playerId) => ({
        type: "movement",
        message: `player:${playerId}:initial_placement`,
      })),
    ),
  };

  return {
    nextState,
    placedPlayerIds,
  };
}

export function movePlayer(state: GameState, input: MovePlayerInput, funding?:AmakusaManaQuote): MovePlayerResult {
  const player = state.players.find((entry) => entry.id === input.playerId);
  if (!player) {
    return failure(state, "player_not_found");
  }

  if (player.status !== "active") {
    return failure(state, "inactive");
  }

  if (!player.locationId) {
    return failure(state, "no_location");
  }

  if (input.movementKind === "normal" && state.round.activePhase !== "action") {
    return failure(state, "not_in_action_phase");
  }

  if (input.movementKind === 'normal' && (goredolfOwnTurnMovementLocked(state,player.id)||kariyaOwnTurnMovementLocked(state,player.id,input.to))) return failure(state,'movement_locked');
  if (rulerSealMovementLocked(state, player.id)) return failure(state, "movement_locked");
  const closedLocations = (state as GameState & { modeState?: { closedLocations?: unknown } }).modeState?.closedLocations;
  if (Array.isArray(closedLocations) && closedLocations.includes(input.to)) return failure(state, "movement_locked");
  if ((movementLockedByPersistentRule(state, player.id) || (input.movementKind === "normal" && (boundOpponentRoundMovementLocked(state,player.id) || (input.to!==player.locationId && effectiveLocationRestrictionBlocksMovement(state,player.id))))) && input.ignoreCardMovementRestrictions !== true) {
    return failure(state, "movement_locked");
  }
  if (input.ignoreCardMovementRestrictions !== true &&
      (movementLockAt(state, player.locationId, player.id).blocksExit ||
       movementLockAt(state, input.to, player.id).blocksEntry)) {
    return failure(state, "movement_locked");
  }
  if (input.movementKind === "normal" && isPlayerEngaged(state, player.id)) {
    return failure(state, "engaged");
  }

  const path = findMovementPath(effectiveMovementMap(state), state.locationConfig, player.locationId, input.to);
  if (!path) {
    return failure(state, "invalid_path");
  }

  const entry=input.movementKind==='normal'?quoteAmakusaVoluntaryEntry(state,player.id,input.to,player.id):undefined;
  if(entry&&!entry.affordable)return failure(state,'insufficient_command_seals');
  const departureDiscount=input.movementKind==="normal"&&player.locationId==="magic_workshop"&&
    input.to!==player.locationId&&hasKuzukiOutsiderWorkshopSource(state,player.id)?1:0;
  const ordinaryManaSpent=input.movementKind==="normal"?Math.max(0,calculateMovementCost(state,path)-departureDiscount+kariyaStepTax(state,player.id)*Math.max(0,path.length-1)):0;
  const eventEntryManaSpent=neutralIntimidationEntryFee(state,player.id,player.locationId,input.to);
  const manaSpent=hasSakuraCorruptedChalice(state,player.id)?0:ordinaryManaSpent+eventEntryManaSpent;

  const liveFunding=funding&&manaSpent>0&&ordinaryManaSpent>0&&input.movementKind==='normal'?quoteAmakusaMana(state,player.id):undefined;
  const loan=liveFunding&&liveFunding.borrowerId===player.id&&liveFunding.leaderId===funding?.leaderId&&
    liveFunding.sourceId===funding.sourceId?liveFunding:undefined;
  const ownManaSpent=manaSpent-(loan?1:0);
  if (player.mana < ownManaSpent) {
    return failure(state, "insufficient_mana");
  }

  const occupyingPlayerIds = state.players
    .filter((entry) => entry.id !== player.id && entry.status === "active" && presentInExactField(state,entry.id,entry.locationId,input.to))
    .map((entry) => entry.id);

  // This is the same physical player; staying in place adds no resident.
  const occupancyAllowed = input.to === player.locationId || canOccupyLocationInState(state, {
    map: state.map,
    config: state.locationConfig,
    locationId: input.to,
    movingPlayerId: input.playerId,
    occupyingPlayerIds,
    ...(state.ruleOverrides ? { ruleOverrides: state.ruleOverrides } : {}),
  });

  if (!occupancyAllowed) {
    return failure(state, "destination_blocked");
  }

  const eventMovement=planNeutralEventMovement(state,[{playerId:player.id,from:player.locationId,to:input.to}]);
  // Quotes are pure. Any departure transfer or arrival snapshot is part of the returned movement transaction.
  if(eventMovement.length){
    const candidate=cloneDoExecutionState(state);
    if (candidate) state=candidate;
    else {
      const {abilityRuntime,...plain}=state;
      const {pack,...runtime}=abilityRuntime!;
      state={...structuredClone(plain),abilityRuntime:{...structuredClone(runtime),pack}};
    }
    settleNeutralEventMovement(state,eventMovement);
  }
  const nextState: GameState = {
    ...state,
    ...((state as GameState & {modeState?:Record<string,unknown>}).modeState ? {modeState:structuredClone((state as GameState & {modeState?:Record<string,unknown>}).modeState)} : {}),
    players: state.players.map((entry) =>
      entry.id === input.playerId
        ? {
            ...entry,
            locationId: input.to,
            mana: entry.mana - ownManaSpent,
          }
        : loan?.leaderId===entry.id ? {...entry} : entry,
    ),
    log: appendDoNativeLog(state.log, {
      type: "movement",
      message: `player:${input.playerId}:${input.movementKind}_move:${player.locationId}->${input.to}`,
      payload: {
        playerId: input.playerId,
        from: player.locationId,
        to: input.to,
        movementKind: input.movementKind,
        manaSpent,
        roundNumber: state.round.roundNumber,
      },
    }),
  };

  let lastEntrySealSpent = false;
  if((entry||loan)&&nextState.abilityRuntime){
    const {pack,...runtime}=nextState.abilityRuntime;
    nextState.abilityRuntime=cloneDoExecutionRuntime(nextState.abilityRuntime) ?? {...structuredClone(runtime),pack};
    nextState.cards=nextState.cards.map(c=>c.instanceId===entry?.sourceId||c.instanceId===loan?.sourceId?{...c}:c);
    if(entry)lastEntrySealSpent=debitAmakusaVoluntaryEntry(nextState,entry);
    if(loan)commitAmakusaMana(nextState,loan);
  }
  releaseTerrain(nextState,input.playerId);
  const ownPaid=observeReducedManaSpend(nextState,player.id,ownManaSpent,player.locationId);
  return {
    nextState: loan?observeReducedManaSpend(ownPaid,loan.leaderId,1,undefined,'canonical-already-observed'):ownPaid,
    ...(lastEntrySealSpent?{lastEntrySealSpent:true as const}:{}),
    placedPlayerIds: [input.playerId],
    moved: true,
    manaSpent,
    ...(eventEntryManaSpent?{eventEntryManaSpent}:{}),
  };
}

export function assignPlayerLocation(
  state: GameState,
  playerId: string,
  locationId: LocationId,
): MovementResult {
  const player = state.players.find((p) => p.id === playerId);

  if (!player) {
    return {
      nextState: state,
      placedPlayerIds: [],
    };
  }

  if (player.status !== "active") {
    return {
      nextState: state,
      placedPlayerIds: [],
    };
  }

  const nextState: GameState = {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId
        ? {
            ...p,
            locationId,
          }
        : p,
    ),
    log: appendDoNativeLog(state.log, {
      type: "movement",
      message: `player:${playerId}:moved_to:${locationId}`,
    }),
  };

  return {
    nextState,
    placedPlayerIds: [playerId],
  };
}

export function clearPlayerLocation(
  state: GameState,
  playerId: string,
): MovementResult {
  const player = state.players.find((p) => p.id === playerId);

  if (!player) {
    return {
      nextState: state,
      placedPlayerIds: [],
    };
  }

  const { locationId: _, ...playerWithoutLocation } = player;
  const nextState: GameState = {
    ...state,
    players: state.players.map((p) =>
      p.id === playerId ? playerWithoutLocation : p,
    ),
    log: appendDoNativeLog(state.log, {
      type: "movement",
      message: `player:${playerId}:left_location`,
    }),
  };

  return {
    nextState,
    placedPlayerIds: [playerId],
  };
}

function failure(state: GameState, reason: MovePlayerResult["reason"]): MovePlayerResult {
  return {
    nextState: state,
    placedPlayerIds: [],
    moved: false,
    manaSpent: 0,
    ...(reason ? { reason } : {}),
  };
}

function isPlayerEngaged(state: GameState, playerId: string): boolean {
  if (state.ruleOverrides?.ignoreEngagementForMovementPlayerIds?.includes(playerId)) {
    return false;
  }

  const cielOwner=cielNormalEngagementOwner(state);
  if(cielOwner===playerId)return false;

  if (state.ruleOverrides?.engagedPlayerIds?.includes(playerId)) {
    return true;
  }

  const player = state.players.find((entry) => entry.id === playerId);
  if (!player?.locationId) {
    return false;
  }

  const field = groupLocation(state, player.locationId);
  const location = getLocationById(state.map, state.locationConfig, field);
  if (!location || (!location.tags.includes("battlefield") && !workshopActive(state,location.id))) {
    return false;
  }

  return state.players.some(
    (entry) =>
      entry.id !== playerId && entry.id !== cielOwner &&
      entry.status === "active" &&
      (groupedAt(state, entry.locationId, field) || groupedAt(state, alicePhantom(state,entry.id)?.location, field)),
  );
}

function findMovementPath(
  map: MapDefinition,
  config: MatchLocationConfig,
  from: LocationId,
  to: LocationId,
): LocationId[] | null {
  if (from === to) {
    return [from];
  }

  const queue: LocationId[][] = [[from]];
  const visited = new Set<LocationId>([from]);

  while (queue.length > 0) {
    const path = queue.shift();
    if (!path) {
      continue;
    }

    const current = path[path.length - 1];
    if (!current) {
      continue;
    }

    const location = getLocationById(map, config, current);
    if (!location) {
      continue;
    }

    for (const next of location.movementLinks) {
      if (visited.has(next)) {
        continue;
      }

      const nextPath = path.concat(next);
      if (next === to) {
        return nextPath;
      }

      visited.add(next);
      queue.push(nextPath);
    }
  }

  return null;
}

function calculateMovementCost(state: GameState, path: LocationId[]): number {
  // Final rules 9.1 define costs on arrows, not the legacy map's destination labels.
  const baseArrowCosts: Record<string, number> = {
    'magic_workshop:miyama_town': 1,
    'miyama_town:shinto': 2,
    'shinto:recon': 2,
  };
  return path.slice(1).reduce((sum, locationId, index) => {
    const from=path[index]!;
    const printedTo=printedMovementArrow(state,from,locationId);
    const location = getLocationById(state.map, state.locationConfig, printedTo);
    return sum + (baseArrowCosts[`${from}:${printedTo}`] ?? location?.movementCost ?? 0);
  }, 0);
}
