import { blocksBaseVpGain } from '../ability/andersen-story';
import type { GameState, PlayerScoringBreakdown } from "../schema/game";
import type { ResolverResult } from "./resolver-contracts";


// Retain authenticated historical input verbatim. Retired accounting is excluded only from output.
export function projectHistoricalScoringPayload(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.filter(entry => entry?.source !== 'military_result' && entry?.label !== 'military_threshold')
      .map(projectHistoricalScoringPayload);
  }
  if (!value || typeof value !== 'object') return value;
  const { militaryAdjustments: _adjustments, militaryDelta: _delta, militaryResult: _result, ...current } =
    value as Record<string, unknown>;
  return Object.fromEntries(Object.entries(current).map(([key, entry]) => [key, projectHistoricalScoringPayload(entry)]));
}

export type ThresholdBucket = "default" | "four_or_less" | "three_or_less" | "two_or_less";

export function countActivePlayers(state: GameState): number {
  return state.players.filter((player) => player.status === "active").length;
}

export function getThresholdBucket(activePlayers: number): ThresholdBucket {
  return activePlayers <= 2
    ? "two_or_less"
    : activePlayers <= 3
      ? "three_or_less"
      : activePlayers <= 4
        ? "four_or_less"
        : "default";
}

export function applyEliminationAndThresholdLog(state: GameState): ResolverResult {
  const activePlayers = countActivePlayers(state);
  const thresholdBucket = getThresholdBucket(activePlayers);

  return {
    nextState: {
      ...state,
      scoringBreakdown: state.scoringBreakdown ?? [],
      log: state.log.concat({
        type: "scoring_checkpoint",
        message: `active_players:${activePlayers}`,
        payload: {
          thresholdBucket,
        },
      }),
    },
    appliedLogEntries: [`active_players:${activePlayers}`, `threshold:${thresholdBucket}`],
  };
}

export function applyOccupiedLocationRewards(state: GameState): ResolverResult {
  const scoringBreakdown: PlayerScoringBreakdown[] = [];

  const nextPlayers = state.players.map((player) => {
    if (player.status !== "active" || !player.locationId) {
      return player;
    }

    const location = state.map.locations.find((entry) => entry.id === player.locationId);
    if (!location) {
      return player;
    }

    let vpDelta = 0;
    const reasons: PlayerScoringBreakdown["reasons"] = [];

    if (!blocksBaseVpGain(state,player.id) && location.rewardHooks.includes("location_rewards") && location.vpRewardRules?.location) {
      vpDelta += location.vpRewardRules.location;
      reasons.push({
        source: "location_vp",
        value: location.vpRewardRules.location,
        label: `${location.id}.location`,
      });
    }

    if (!blocksBaseVpGain(state,player.id) && location.rewardHooks.includes("recon_rewards") && location.vpRewardRules?.recon) {
      vpDelta += location.vpRewardRules.recon;
      reasons.push({
        source: "recon_vp",
        value: location.vpRewardRules.recon,
        label: `${location.id}.scout`,
      });
    }

    if (vpDelta === 0) {
      return player;
    }

    const nextPlayer = {
      ...player,
      vp: player.vp + vpDelta,
    };

    scoringBreakdown.push({
      playerId: player.id,
      vpDelta,
      eliminated: false,
      reasons,
    });

    return nextPlayer;
  });

  if (scoringBreakdown.length === 0) {
    return {
      nextState: state,
      appliedLogEntries: [],
    };
  }

  return {
    nextState: {
      ...state,
      players: nextPlayers,
      scoringBreakdown,
      log: state.log.concat(
        scoringBreakdown.map((entry) => ({
          type: "location_reward_scored",
          message: `location_reward:${entry.playerId}`,
          payload: {
            playerId: entry.playerId,
            vpDelta: entry.vpDelta,
            eliminated: entry.eliminated,
            reasons: entry.reasons,
          },
        })),
      ),
    },
    appliedLogEntries: scoringBreakdown.map((entry) => `location_reward:${entry.playerId}`),
  };
}

function battleWinVpMultiplier(state: GameState, playerId: string): number {
  const runtime = state.abilityRuntime;
  if (!runtime) return 1;
  const round = state.round.roundNumber;
  let multiplier = 1;
  for (const ongoing of runtime.ongoingEffects) {
    const effectiveStart = ongoing.starts === 'next_round' ? ongoing.startRound + 1 : ongoing.startRound;
    if (round < effectiveStart) continue;
    if (ongoing.expiresAtRound !== undefined && round >= ongoing.expiresAtRound) continue;
    for (const mod of ongoing.ruleModifiers) {
      const def = mod.definition as Record<string, unknown>;
      if (def.rule !== 'battle.win_vp_multiplier' || def.operation !== 'set') continue;
      const scope = (def.scope && typeof def.scope === 'object' && !Array.isArray(def.scope)) ? def.scope as Record<string, unknown> : {};
      const subject = typeof scope.subject === 'string' ? scope.subject : 'controller';
      const applies = subject === 'all_players' || ((subject === 'controller' || subject === 'self') && mod.controllerId === playerId);
      if (applies && Number.isSafeInteger(def.value) && Number(def.value) >= 1) {
        multiplier = Math.max(multiplier, Number(def.value));
      }
    }
  }
  return multiplier;
}

/** Battle rewards change VP only. Elimination is resolved by the formal round-end VP rule. */
export function applyBattleScoring(state: GameState): ResolverResult {
  const scoringBreakdown: PlayerScoringBreakdown[] = [];

  const nextPlayers = state.players.map((player) => {
    let nextPlayer = player;
    let vpDelta = 0;
    const reasons: PlayerScoringBreakdown["reasons"] = [];

    const blockBaseVp = blocksBaseVpGain(state,player.id);
    for (const result of state.battleResults) {
      const winnerPlayerIds = result.winnerPlayerIds ?? (result.winnerPlayerId ? [result.winnerPlayerId] : []);
      if (!blockBaseVp && winnerPlayerIds.includes(player.id)) {
        const reward = result.vpReward * battleWinVpMultiplier(state, player.id);
        vpDelta += reward;
        reasons.push({
          source: "battle_vp",
          value: reward,
          label: `${result.battlefieldId}.vp`,
        });
        nextPlayer = {
          ...nextPlayer,
          vp: nextPlayer.vp + reward,
        };
      }

      for (const vpAdjustment of result.vpAdjustments ?? []) {
        if (vpAdjustment.playerId !== player.id || (blockBaseVp && vpAdjustment.delta > 0 &&
          ((vpAdjustment.source === 'competition_vp' && vpAdjustment.label === result.battlefieldId + '.competition') ||
           (vpAdjustment.source === 'location_vp' && vpAdjustment.label === result.battlefieldId + '.location')))) {
          continue;
        }

        vpDelta += vpAdjustment.delta;
        reasons.push({
          source: vpAdjustment.source,
          value: vpAdjustment.delta,
          label: vpAdjustment.label,
        });
        nextPlayer = {
          ...nextPlayer,
          vp: nextPlayer.vp + vpAdjustment.delta,
        };
      }

    }

    if (vpDelta !== 0 || reasons.length > 0) {
      scoringBreakdown.push({
        playerId: player.id,
        vpDelta,
        eliminated: nextPlayer.status === "eliminated" && player.status !== "eliminated",
        ...(nextPlayer.eliminationOrder !== undefined
          ? { eliminationOrder: nextPlayer.eliminationOrder }
          : {}),
        reasons,
      });
    }

    return nextPlayer;
  });

  const scoredBattleLogs = state.battleResults.map((result) => ({
    type: "battle_scored",
    message: `scored:${result.battlefieldId}`,
    payload: {
      battlefieldId: result.battlefieldId,
      winnerPlayerIds: result.winnerPlayerIds ?? (result.winnerPlayerId ? [result.winnerPlayerId] : []),
      tied: result.tied ?? ((result.winnerPlayerIds?.length ?? (result.winnerPlayerId ? 1 : 0)) > 1),
      winnerPlayerId: result.winnerPlayerId,
      vpReward: result.vpReward,
      margin: result.margin,
      scoringBreakdown: scoringBreakdown.filter((entry) =>
        result.vpAdjustments?.some((adjustment) => adjustment.playerId === entry.playerId) ||
        (result.winnerPlayerIds ?? (result.winnerPlayerId ? [result.winnerPlayerId] : [])).includes(entry.playerId),
      ),
    },
  }));

  const scoredState: GameState = {
    ...state,
    players: nextPlayers,
    battleResults: [],
    scoringBreakdown: scoringBreakdown,
    log: state.log.concat(scoredBattleLogs),
  };

  const thresholdResult = applyEliminationAndThresholdLog(scoredState);

  return {
    nextState: thresholdResult.nextState,
    appliedLogEntries: state.battleResults
      .map((result) => `scored:${result.battlefieldId}`)
      .concat(thresholdResult.appliedLogEntries),
  };
}
