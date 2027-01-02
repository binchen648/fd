import {kadocImmune} from './kadoc-native';
import { loseMana, notifyManaAdjusted } from '../core/rule-overrides';
import { ALIEN_GOD_MASTER, registeredAlienGod } from './olga-olive-branch';
import { alicePhantom } from './alice-play-and-loss';
import { groupedAt, groupLocation } from './moon-merge';
import { moonEventEffectLocation } from './moon-event-locality';
import type { EventPlacementState, GameState, PlayerState } from '../schema/game';

export const PERMAFROST_EMPIRE = {
  id:'event.alien_god.permafrost_empire',
  name:'永久冻土帝国',
  printedReward:3,
  manaLoss:2,
  battleResultLoss:2,
} as const;

function affected(state: GameState, player: PlayerState): boolean {
  return player.status==='active' && !kadocImmune(state,player.id) && !(player.masterCardId===ALIEN_GOD_MASTER && registeredAlienGod(state));
}

/** No absence is inferred from battle participation; some fields have no resolved battle. */
export function permafrostTargets(state: GameState, source: EventPlacementState,
  committedBattles: readonly GameState['battleResults'][number][]): string[] {
  if (!state.eventPlacements.includes(source) || source.eventCardId!==PERMAFROST_EMPIRE.id || source.visibility.scope!=='public') return [];
  const field=groupLocation(state,moonEventEffectLocation(state,source.locationId));
  const losers=new Set(committedBattles.filter(result=>result.battlefieldId===field).flatMap(result=>
    result.participantBreakdowns.map(row=>row.playerId).filter(id=>!result.winnerPlayerIds.includes(id))));
  return state.players.filter(player=>affected(state,player) && (losers.has(player.id) ||
    !(groupedAt(state,player.locationId,field) || groupedAt(state,alicePhantom(state,player.id)?.location,field)))).map(player=>player.id);
}

/** The public source was checked before the action that emitted the arrival. */
export function settlePermafrostEntryMana(state:GameState, source:EventPlacementState, playerId?:string):void {
  const runtime=state.abilityRuntime;
  if (!runtime || runtime.preventEffects || !source.ruleInstanceId || source.eventCardId!==PERMAFROST_EMPIRE.id ||
      source.visibility.scope!=='public') return;
  const field=groupLocation(state,moonEventEffectLocation(state,source.locationId));
  if (playerId===undefined) {
    const key='lostbelt.permafrost.revealed:'+source.ruleInstanceId;
    if (runtime.abilityUsage[key]===state.round.roundNumber) return;
    runtime.abilityUsage[key]=state.round.roundNumber;
  }
  const players=state.players.filter(player=>affected(state,player) && (playerId===undefined || playerId===player.id) &&
    (groupedAt(state,player.locationId,field) || groupedAt(state,alicePhantom(state,player.id)?.location,field)));
  for (const player of players) {
    const {before,after}=loseMana(state,player.id,PERMAFROST_EMPIRE.manaLoss);
    notifyManaAdjusted(state,player.id,before,after,{sourceCardId:source.ruleInstanceId,
      abilityId:'lostbelt.permafrost.entry-mana',requestedDelta:-PERMAFROST_EMPIRE.manaLoss});
  }
}
