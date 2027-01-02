import {forkTohnoScoringState} from '../ability/shiki-tohno-native';
import { appendDoNativeLog, pushDoNativeLog } from '../do-incremental-capture';
import { doHasProcessedEvent, appendProcessedKey } from '../do-incremental-capture';
import {commitVictoryPoints,HASSAN_ROUND_VP} from './victory-point-transaction';
import { akashaReconBonus, akashaReconRewardEffect, registerAkashaScoredVp } from '../ability/akasha-vessel-base';
import { akihaVictoryPointGain, isAkihaRedVermilion } from '../ability/akiha-red-vermilion';
import { isAffectedByIvanBeastFormVpHalving, ivanBeastFormVictoryPointGain } from '../ability/ivan-mandricardo';
import { blocksPredictedRecon } from './waver-scoring-state';
import { SLEEP_EVENT_AWARD } from '../ability/event-reward-routing';
import { blocksBaseVpGain } from '../ability/andersen-story';
import type { GameState, PlayerScoringBreakdown, ScoringReasonBreakdown } from "../schema/game";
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
      log: appendDoNativeLog(state.log, {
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
  const workingPlayers = state.players.map((player) => ({ ...player }));
  const workingState: GameState = {
    ...state,
    players: workingPlayers,
    ...(state.roundVpCredits ? { roundVpCredits: state.roundVpCredits.map((row) => ({ ...row })) } : {}),
  };

  forkTohnoScoringState(workingState);
  for (const player of workingPlayers) {
    if (player.status !== "active" || !player.locationId) {
      continue;
    }

    const location = state.map.locations.find((entry) => entry.id === player.locationId);
    if (!location) {
      continue;
    }

    let vpDelta = 0;
    const reasons: PlayerScoringBreakdown["reasons"] = [];

    if (!blocksBaseVpGain(state,player.id) && location.rewardHooks.includes("location_rewards") && location.vpRewardRules?.location) {
      const amount = ivanBeastFormVictoryPointGain(workingState, player.id, akihaVictoryPointGain(state,player.id,location.vpRewardRules.location), { battlefieldId: location.id, autoRevealOnBattleWin: false });
      const fact = commitVictoryPoints(workingState, {
        playerId: player.id,
        after: player.vp + amount,
        semantic: 'score', deferCielRoundReceipt:true,details:{tohnoScoringLabel:'location.reward'},
        gainPolicy: 'battle_adjusted',
      }, undefined);
      if (fact.delta !== 0) {
        vpDelta += fact.delta;
        reasons.push({
          source: "location_vp",
          value: fact.delta,
          label: `${location.id}.location`,
        });
      }
    }

    if (!blocksBaseVpGain(state,player.id) && !blocksPredictedRecon(state,player.id) && location.rewardHooks.includes("recon_rewards") && location.vpRewardRules?.recon) {
      const recon = location.vpRewardRules.recon;
      const base = ivanBeastFormVictoryPointGain(workingState, player.id, akihaVictoryPointGain(state,player.id,recon), { battlefieldId: location.id, autoRevealOnBattleWin: false }),extra=recon > 0 ? akashaReconBonus(state,player.id) : 0;
      const awarded=base+extra;
      const fact = commitVictoryPoints(workingState, {
        playerId: player.id,
        after: player.vp + awarded,
        semantic: 'score', deferCielRoundReceipt:true,
        gainPolicy: 'battle_adjusted',details:{tohnoScoringLabel:'recon.scout',tohnoExcludedBonus:String(extra)},
      }, undefined);
      if (fact.delta !== 0) {
        vpDelta += fact.delta;
        reasons.push({
          source: "recon_vp",
          value: fact.delta,
          label: `${location.id}.scout`,
        });
      }
    }

    if (vpDelta === 0) {
      continue;
    }

    scoringBreakdown.push({
      playerId: player.id,
      vpDelta,
      eliminated: false,
      reasons,
    });
  }

  if (scoringBreakdown.length === 0) {
    return {
      nextState: state,
      appliedLogEntries: [],
    };
  }

  const scoredState: GameState = {
      ...state,
      players: workingPlayers,cards:workingState.cards,...(workingState.abilityRuntime?{abilityRuntime:workingState.abilityRuntime}:{}),
      ...(workingState.roundVpCredits ? { roundVpCredits: workingState.roundVpCredits } : {}),
      scoringBreakdown,
      log: appendDoNativeLog(state.log,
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
  };
  registerAkashaScoredVp(scoredState,scoringBreakdown);
  return {
    nextState: scoredState,
    appliedLogEntries: scoringBreakdown.map((entry) => `location_reward:${entry.playerId}`),
  };
}

/**
 * The MatchSession's power-settlement entry, separate from legacy round-loop location rewards.
 * Use the existing round receipt so a resumed battle does not grant the same reward again.
 */
export function settleReconRewardsAtPowerSettlement(state: GameState): void {
  const r=state.abilityRuntime, round=state.round.roundNumber;
  if(!r || state.round.activePhase!=='battle')return;
  const receipt='recon-settlement:'+round;
  if(doHasProcessedEvent(r.processedEvents, receipt))return;
  appendProcessedKey(r.processedEvents, receipt);
  const rows:PlayerScoringBreakdown[]=[];
  for(const p of state.players) {
    if(p.status!=='active' || p.locationId!=='recon' || blocksBaseVpGain(state,p.id) || blocksPredictedRecon(state,p.id))continue;
    const base=ivanBeastFormVictoryPointGain(state,p.id,akihaVictoryPointGain(state,p.id,2),{battlefieldId:'recon',autoRevealOnBattleWin:false});
    const {before, delta: baseDelta}=commitVictoryPoints(state,{eventType:'recon_reward_scored',playerId:p.id,after:p.vp+base,
      semantic:'score',gainPolicy:'battle_adjusted',triggerEventId:receipt,emitZero:true});
    const reasons:PlayerScoringBreakdown['reasons']=[{source:'recon_vp',label:'recon.scout',value:baseDelta}];
    const effect=akashaReconRewardEffect(state,p.id);
    if(effect) {
      const bonusFact = commitVictoryPoints(state,{eventType:'recon_reward_bonus_scored',playerId:p.id,after:p.vp+effect.amount,semantic:'score',
        gainPolicy:'battle_adjusted',sourceCardId:effect.sourceCardId,abilityId:effect.abilityId,controllerId:p.id,triggerEventId:receipt,emitZero:true});
      reasons.push({source:'recon_vp',label:effect.abilityId,value:bonusFact.delta});
    }
    const row={playerId:p.id,vpDelta:p.vp-before,eliminated:false,reasons};
    rows.push(row);
    pushDoNativeLog(state.log, {type:'recon_reward_scored',message:'recon_reward:'+p.id,payload:row});
  }
  registerAkashaScoredVp(state,rows);
}

function battleWinVpMultiplier(state: GameState, playerId: string, deferRoundAward:boolean): number {
  const runtime = state.abilityRuntime;
  if (!runtime) return 1;
  const round = state.round.roundNumber;
  let multiplier = 1;
  for (const ongoing of runtime.ongoingEffects) {
    if (deferRoundAward && ongoing.abilityId===HASSAN_ROUND_VP) continue;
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
export function applyBattleScoring(
  state: GameState,
  captureAkihaRemainder?: (battleIndex: number, playerId: string, remainder: 0 | 1) => void,
  captureBattleReason?: (battleIndex:number, playerId:string, reason:ScoringReasonBreakdown) => void,
  captureCommittedVp?: (battleIndex:number, playerId:string, reason:ScoringReasonBreakdown, before:number, after:number) => void,
): ResolverResult {
  const deferRoundAward=!!captureCommittedVp && !!state.roundVpCredits;
  const scoringBreakdown: PlayerScoringBreakdown[] = [];
  const nextPlayers = state.players.map((player) => ({ ...player }));
  const workingState: GameState = {
    ...state,
    players: nextPlayers,
    ...(state.roundVpCredits ? { roundVpCredits: state.roundVpCredits.map((row) => ({ ...row })) } : {}),
  };

  forkTohnoScoringState(workingState);
  for (let i = 0; i < state.players.length; i++) {
    const player = state.players[i]!;
    const nextPlayer = nextPlayers[i]!;
    let vpDelta = 0;
    const reasons: PlayerScoringBreakdown["reasons"] = [];

    const blockBaseVp = blocksBaseVpGain(state,player.id);
    for (const [battleIndex, result] of state.battleResults.entries()) {
      // Existing reason order apportions the single rounded total between display lines.
      let positiveGain = 0;
      let ivanPositiveGain = 0;
      const inThisBattle = (delta: number): number => {
        if (delta <= 0) return delta;
        let afterAkiha = delta;
        if (isAkihaRedVermilion(state,player.id)) {
          const alreadyAwarded = Math.floor(positiveGain / 2);
          positiveGain += delta;
          afterAkiha = Math.floor(positiveGain / 2) - alreadyAwarded;
        }
        if (afterAkiha <= 0) return 0;
        if (isAffectedByIvanBeastFormVpHalving(workingState, player.id, { battlefieldId: result.battlefieldId, autoRevealOnBattleWin: true })) {
          const alreadyIvan = Math.ceil(ivanPositiveGain / 2);
          ivanPositiveGain += afterAkiha;
          return Math.ceil(ivanPositiveGain / 2) - alreadyIvan;
        }
        return afterAkiha;
      };
      const winnerPlayerIds = result.winnerPlayerIds ?? (result.winnerPlayerId ? [result.winnerPlayerId] : []);
      if (!blockBaseVp && winnerPlayerIds.includes(player.id)) {
        const reward = inThisBattle(result.vpReward * battleWinVpMultiplier(state, player.id,deferRoundAward));
        const {delta:paid,before,after}=commitVictoryPoints(workingState,{
          playerId:player.id,after:nextPlayer.vp+reward,semantic:'score',gainPolicy:'battle_adjusted',battlefieldId:result.battlefieldId,deferCielRoundReceipt:true,details:{tohnoScoringLabel:result.battlefieldId+'.vp'},
        },undefined);
        vpDelta+=paid;
        const reason={source:'battle_vp' as const,value:paid,label:`${result.battlefieldId}.vp`};
        reasons.push(reason);
        captureCommittedVp?.(battleIndex,player.id,reason,before,after);
      }

      for (const vpAdjustment of result.vpAdjustments ?? []) {
        if (vpAdjustment.playerId !== player.id || (blockBaseVp && vpAdjustment.delta > 0 &&
          (vpAdjustment.source==='battle_vp' && vpAdjustment.label === result.battlefieldId+'.vp' || vpAdjustment.label === SLEEP_EVENT_AWARD || (vpAdjustment.source === 'competition_vp' && vpAdjustment.label === result.battlefieldId + '.competition') ||
           (vpAdjustment.source === 'location_vp' && vpAdjustment.label === result.battlefieldId + '.location')))) {
          continue;
        }

        const delta = inThisBattle(vpAdjustment.delta * ((vpAdjustment.label===SLEEP_EVENT_AWARD||(vpAdjustment.source==='battle_vp' && vpAdjustment.label===result.battlefieldId+'.vp'))?battleWinVpMultiplier(state,player.id,deferRoundAward):1));
        const {delta:paid,before,after}=commitVictoryPoints(workingState,{
          playerId:player.id,after:nextPlayer.vp+delta,semantic:'score',gainPolicy:'battle_adjusted',battlefieldId:result.battlefieldId,deferCielRoundReceipt:true,details:{tohnoScoringLabel:vpAdjustment.label},
        },undefined);
        vpDelta+=paid;
        const reason={source:vpAdjustment.source,value:paid,label:vpAdjustment.label};
        reasons.push(reason);
        captureBattleReason?.(battleIndex,player.id,reason);
        captureCommittedVp?.(battleIndex,player.id,reason,before,after);
      }
      if (captureAkihaRemainder && isAkihaRedVermilion(state,player.id)) {
        captureAkihaRemainder(battleIndex, player.id, positiveGain % 2 === 0 ? 0 : 1);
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
  }

  const scoredBattleLogs = state.battleResults.map((result) => ({
    type: "battle_scored",
    message: `scored:${result.battlefieldId}`,
    payload: {
      battlefieldId: result.battlefieldId,
      winnerPlayerIds: result.winnerPlayerIds ?? (result.winnerPlayerId ? [result.winnerPlayerId] : []),
      tied: result.tied ?? ((result.winnerPlayerIds?.length ?? (result.winnerPlayerId ? 1 : 0)) > 1),
      winnerPlayerId: result.winnerPlayerId,
      vpReward: result.vpReward,
      ...(result.battleEventEffectiveVp!==undefined?{battleEventEffectiveVp:result.battleEventEffectiveVp,eventPoolRound:state.round.roundNumber}:{}),
      margin: result.margin,
      scoringBreakdown: scoringBreakdown.filter((entry) =>
        result.vpAdjustments?.some((adjustment) => adjustment.playerId === entry.playerId) ||
        (result.winnerPlayerIds ?? (result.winnerPlayerId ? [result.winnerPlayerId] : [])).includes(entry.playerId),
      ),
    },
  }));

  const scoredState: GameState = {
    ...state,
    players: nextPlayers,cards:workingState.cards,...(workingState.abilityRuntime?{abilityRuntime:workingState.abilityRuntime}:{}),
    ...(workingState.roundVpCredits ? { roundVpCredits: workingState.roundVpCredits } : {}),
    battleResults: [],
    scoringBreakdown: scoringBreakdown,
    log: appendDoNativeLog(state.log, scoredBattleLogs),
  };

  registerAkashaScoredVp(scoredState,scoringBreakdown);
  const thresholdResult = applyEliminationAndThresholdLog(scoredState);

  return {
    nextState: thresholdResult.nextState,
    appliedLogEntries: state.battleResults
      .map((result) => `scored:${result.battlefieldId}`)
      .concat(thresholdResult.appliedLogEntries),
  };
}
