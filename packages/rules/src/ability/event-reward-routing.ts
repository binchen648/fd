import { eventAffectsPlayer } from './alien-blank-earth';
import type { BattleParticipantBreakdown, EventPlacementState, GameState, VpAdjustment } from '../schema/game';
import type { LocationId } from '../schema/location';
import { groupedAt } from './moon-merge';
import { moonEventEffectLocation } from './moon-event-locality';
import { effectiveEventPlacementVp } from './event-challenge';

export const POOL_BAR='event.midsummer.pool_bar';
export const SUMMER_ENMATEI='event.midsummer.summer_enmatei';
export const ORIGINAL_SERVANT_FACE_POWER='original_servant_skill_face_power';
export const ANGEL_HEART='event.midsummer.angel_heart';
export const ANGEL_GRANT=ANGEL_HEART+'.bind_defeated_player';
export const IDLE_REST='event.midsummer.idle_rest';
export const IDLE_REST_MANA=IDLE_REST+'.still_dark_play_mana';
export const CORE_INTRUSION='event.moon_holy_grail.core_intrusion';
export const CORE_RETAIN=CORE_INTRUSION+'.retain_basic';
export const CORE_POWER=CORE_INTRUSION+'.basic-attack-power-plus-two.modifier';
export const LAST_LAUGH='event.moon_holy_grail.last_laugh';
export const LAST_REWARD=LAST_LAUGH+'.winner_disposition';
export const LAST_SHUFFLE=LAST_LAUGH+'.shuffle_back';
export const LAST_DISCARD=LAST_LAUGH+'.discard';
export const BLUE_MAGIC='event.witch_on_the_holy_night.blue_magic';
export const BLUE_MAGIC_REWARD=BLUE_MAGIC+'.accept_winner_mana';
export const BLUE_MAGIC_POWER=BLUE_MAGIC+'.current_cost_at_least_four';
export const SLEEP_NOT_LAUGH = 'event.witch_on_the_holy_night.sleep_not_laugh';
export const VAST_OCEAN = 'event.midsummer.vast_ocean';
export const SLEEP_EVENT_AWARD = SLEEP_NOT_LAUGH+'.individual_event_vp';
export const OCEAN_POWER_MARKER = VAST_OCEAN+'.bottom_rank_power';

export function isActiveExactEvent(s:GameState,p:EventPlacementState,id:string):boolean {
  const rule=s.abilityRuntime?.pack.eventRules?.[id];
  return p.eventCardId===id && !!p.ruleInstanceId && p.visibility.scope==='public' &&
    rule?.cardType==='event' && rule.mode==='automatic';
}
export function activeExactEvents(s:GameState,field:LocationId,id:string,affectedPlayerId?:string):EventPlacementState[]{
  const disabled=(s as GameState & {modeState?:{closedLocations?:LocationId[]}}).modeState?.closedLocations??[];
  if(disabled.includes(field))return [];
  return s.eventPlacements.filter(p=>{
    if(!isActiveExactEvent(s,p,id) || (affectedPlayerId!==undefined&&!eventAffectsPlayer(s,p,affectedPlayerId)))return false;
    const source=moonEventEffectLocation(s,p.locationId);
    return !disabled.includes(source)&&groupedAt(s,source,field);
  });
}

/** The ties occupy positions: e.g. 1, 1, 3 or 1, 2, 2, 4. */
export function activeBottomVpRank(s:GameState,playerId:string):number|undefined {
  const player=s.players.find(p=>p.id===playerId&&p.status==='active');
  if(!player)return;
  return 1+s.players.filter(p=>p.status==='active'&&p.vp<player.vp).length;
}

export function oceanRankPower(s:GameState,p:EventPlacementState,playerId:string):number {
  if(!isActiveExactEvent(s,p,VAST_OCEAN))return 0;
  const rank=activeBottomVpRank(s,playerId);
  return rank&&rank<=3?5-rank:0;
}

export type OceanRankRewardValue=2|3|4;
export function isOceanRankRewardValue(value:number):value is OceanRankRewardValue {
  return value===2||value===3||value===4;
}

/** Local evidence from the exact physical event row producer in this ranking invocation. */
export interface OceanRankRewardFact {
  playerId:string;
  placementRuleInstanceId:string;
  rankValue:OceanRankRewardValue;
  bonus:0|1;
}

export function oceanSoleWinnerAward(winners:readonly string[],breakdowns:readonly BattleParticipantBreakdown[],
  rankFacts:readonly OceanRankRewardFact[]=[]):VpAdjustment[] {
  if(winners.length!==1)return [];
  const playerId=winners[0]!;
  const winner=breakdowns.find(p=>p.playerId===playerId);
  // Reuse the positive rank contribution of the resolved battle, not current
  // standings. Preserve every pre-existing award even if new evidence is absent
  // or inconsistent (environmental row transforms use cloned objects).
  const rows=winner?.modifiers.filter(row=>row.source==='event'&&row.label===OCEAN_POWER_MARKER&&isOceanRankRewardValue(row.value))??[];
  const facts=rankFacts.filter(f=>f.playerId===playerId);
  const exact=rows.length>0&&rows.length===facts.length&&
    rows.every(row=>row.payload?.kind==='modifier'&&row.payload.sourceType==='event'&&row.payload.sourceId===VAST_OCEAN&&row.payload.targetTag==='total_power')&&
    facts.every(f=>typeof f.placementRuleInstanceId==='string'&&!!f.placementRuleInstanceId&&
      isOceanRankRewardValue(f.rankValue)&&(f.bonus===0||f.bonus===1))&&
    new Set(facts.map(f=>f.placementRuleInstanceId)).size===facts.length&&
    ([2,3,4] as const).every(value=>rows.filter(row=>row.value===value).length===facts.filter(f=>f.rankValue===value).length);
  const remaining=exact?[...facts]:[];
  return rows.map(row=>{
    const index=remaining.findIndex(f=>f.rankValue===row.value);
    const fact=index<0?undefined:remaining.splice(index,1)[0];
    return {playerId,delta:row.value+(fact?.bonus??0),source:'battle_vp' as const,label:VAST_OCEAN+'.sole_winner_bonus'};
  });
}

/** Replace only the applicable card pool; report its award separately from normal battle/competition VP. */
export function sleepEventAwards(s:GameState,field:LocationId,winners:readonly string[],affectedPlayerId?:string,poolValue:(p:EventPlacementState)=>number=effectiveEventPlacementVp):{
  removedFromPool:number; awards:VpAdjustment[];
} {
  const placements=activeExactEvents(s,field,SLEEP_NOT_LAUGH).filter(p=>groupedAt(s,p.locationId,field) && (affectedPlayerId===undefined || eventAffectsPlayer(s,p,affectedPlayerId)));
  if(!placements.length)return {removedFromPool:0,awards:[]};
  const starter=s.round.startingSeat??1;
  const recipients=s.players.filter(p=>winners.includes(p.id))
    .sort((a,b)=>Number(a.seat<starter)-Number(b.seat<starter)||a.seat-b.seat).slice(0,2);
  let removedFromPool=0;
  const awards:VpAdjustment[]=[];
  for(const p of placements){
    const delta=poolValue(p);
    if(delta<=0)continue;
    removedFromPool+=delta;
    for(const recipient of recipients) awards.push({playerId:recipient.id,delta,source:'battle_vp',label:SLEEP_EVENT_AWARD});
  }
  return {removedFromPool,awards};
}
