import { guerrillaStealComponentAmount } from './event-reward-component-bonus';
import {eventAffectsPlayer} from './alien-blank-earth';
import { placementMatchesAttribute } from './color-token';
import {commitVictoryPoints} from '../core/victory-point-transaction';
import type { GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import { activeExactEvents, POOL_BAR, SUMMER_ENMATEI } from './event-reward-routing';
import { groupedAt } from './moon-merge';
import { presentInExactField } from './alice-play-and-loss';
import { isLocationResourceGainForbidden, spendMana } from '../core/rule-overrides';

const base='event.moon_holy_grail.';
export const GUERRILLA_TACTICS=base+'guerrilla_tactics';
export const MERGED_VORTEX=base+'merged_vortex';
export const INTIMIDATION=base+'intimidation';
export const GUERRILLA_STEAL=GUERRILLA_TACTICS+'.departure_steal';
export const VORTEX_ENTRY_POWER=MERGED_VORTEX+'.entry_power';

export function neutralEventVortexLocksExit(s:GameState,location:LocationId,playerId?:string):boolean {
  return activeExactEvents(s,location,MERGED_VORTEX,playerId).length>0;
}

export function neutralEventBansSpecialAttack(s:GameState,location:LocationId,playerId?:string):boolean {
  return [INTIMIDATION,POOL_BAR,SUMMER_ENMATEI].some(id=>activeExactEvents(s,location,id,playerId).length>0);
}

/** Dynamic check for whether any active public event at `location` forbids an attack carrying `attackAttributes` (respecting placement colorTokenAttribute). */
export function neutralEventBansAttackAttributes(
  s: GameState,
  location: LocationId,
  playerId: string | undefined,
  attackAttributes: readonly string[],
): boolean {
  for (const id of [INTIMIDATION, POOL_BAR, SUMMER_ENMATEI]) {
    for (const placement of activeExactEvents(s, location, id, playerId)) {
      if (placementMatchesAttribute(placement, attackAttributes, '特殊')) return true;
    }
  }
  return false;
}

export function neutralIntimidationEntryFee(s:GameState,playerId:string,from:string|undefined,to:string|undefined):number {
  if(!to||from===to||!s.abilityRuntime?.pack.eventRules?.[INTIMIDATION]||
    (from&&groupedAt(s,from as LocationId,to as LocationId)))return 0;
  const sources=activeExactEvents(s,to as LocationId,INTIMIDATION,playerId);
  return sources.length?2*sources.length*realOpponents(s,to as LocationId,playerId).length:0;
}

export interface MovementLeg { playerId:string; from:string|undefined; to:string|undefined }
type Transition =
  | {kind:'steal';playerId:string;sourceId:string;victimIds:string[];amount:number}
  | {kind:'power';playerId:string;sourceId:string;amount:number};

function realOpponents(s:GameState,field:LocationId,actor:string):string[] {
  const group=s.map.locations.filter(l=>groupedAt(s,l.id,field)).map(l=>l.id);
  return s.players.filter(p=>p.id!==actor&&p.status==='active'&&
    group.some(id=>presentInExactField(s,p.id,p.locationId,id))).map(p=>p.id);
}

/** Snapshot all legs against the same pre-movement positions, including simultaneous swaps. */
export function planNeutralEventMovement(s:GameState,legs:readonly MovementLeg[]):Transition[] {
  const r=s.abilityRuntime;
  if(!r||r.preventEffects||(!r.pack.eventRules?.[GUERRILLA_TACTICS]&&!r.pack.eventRules?.[MERGED_VORTEX]))return [];
  return legs.flatMap(({playerId,from,to}):Transition[]=>{
    if(!from||!to||from===to||groupedAt(s,from as LocationId,to as LocationId)||
      !s.players.some(p=>p.id===playerId&&p.status==='active'&&p.locationId===from))return [];
    const leaving=activeExactEvents(s,from as LocationId,GUERRILLA_TACTICS,playerId);
    const entering=activeExactEvents(s,to as LocationId,MERGED_VORTEX,playerId);
    const victims=leaving.length?realOpponents(s,from as LocationId,playerId):[];
    const amount=entering.length?realOpponents(s,to as LocationId,playerId).length:0;
    return [...(victims.length?leaving.map(p=>({kind:'steal' as const,playerId,sourceId:p.ruleInstanceId!,amount:guerrillaStealComponentAmount(s,p),victimIds:victims.filter(id=>eventAffectsPlayer(s,p,id))})):[]),
      ...(amount?entering.map(p=>({kind:'power' as const,playerId,sourceId:p.ruleInstanceId!,amount})):[])];
  });
}

/** Call only in a movement transaction after legality passes and before any location is changed. */
export function settleNeutralEventMovement(s:GameState,rows:readonly Transition[]):void {
  const r=s.abilityRuntime;
  if(!r||!rows.length)return;
  for(const row of rows){
    if(row.kind==='power'){
      if(r.roundTotalPowerAdjustments.round!==s.round.roundNumber)throw new Error('Neutral event movement power ledger is stale');
      const by=r.roundTotalPowerAdjustments.byPlayer;
      const before=by[row.playerId]??0, after=before+row.amount;
      by[row.playerId]=after;
      r.events.push({type:'neutral_event_move_power_added',playerId:row.playerId,sourceCardId:row.sourceId,abilityId:VORTEX_ENTRY_POWER,
        delta:after-before,roundPower:{before,after}});
      continue;
    }
    const actor=s.players.find(p=>p.id===row.playerId);
    if(!actor)continue;
    for(const id of row.victimIds){
      const victim=s.players.find(p=>p.id===id);
      if(!victim||victim.vp<=0)continue;
      const origin={eventType:'victory_points_adjusted',sourceCardId:row.sourceId,abilityId:GUERRILLA_STEAL,controllerId:actor.id};
      const debit=commitVictoryPoints(s,{...origin,playerId:id,after:victim.vp-row.amount,semantic:'rule'});
      const stolen=Math.max(0,debit.before-debit.after);
      if(!stolen)continue;
      if(isLocationResourceGainForbidden(s,actor.id,'vp'))continue;
      commitVictoryPoints(s,{...origin,playerId:actor.id,after:actor.vp+stolen,semantic:'rule',requestedDelta:stolen,emitZero:true});
    }
  }
}

export function applyNeutralEventLegs(s:GameState,legs:readonly MovementLeg[]):boolean {
  const fees=new Map<string,number>();
  for(const leg of legs){
    const fee=neutralIntimidationEntryFee(s,leg.playerId,leg.from,leg.to);
    if(fee)fees.set(leg.playerId,(fees.get(leg.playerId)??0)+fee);
  }
  if([...fees].some(([id,fee])=>(s.players.find(p=>p.id===id)?.mana??-1)<fee))return false;
  const rows=planNeutralEventMovement(s,legs);
  for(const [id,fee] of fees)spendMana(s,id,fee);
  settleNeutralEventMovement(s,rows);
  return true;
}
