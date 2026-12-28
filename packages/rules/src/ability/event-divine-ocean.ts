import { eventManaRewardComponentAmount } from './event-reward-component-bonus';
import type { EventPlacementState, GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import type { PendingDecision } from './types';
import { ALIEN_GOD_MASTER, registeredAlienGod } from './olga-olive-branch';
import { groupedAt } from './moon-merge';
import { moonEventEffectLocation } from './moon-event-locality';
import { grantMana } from '../core/rule-overrides';

export const DIVINE_OCEAN={id:'event.alien_god.divine_ocean',name:'神代巨神海洋',printedReward:3} as const;
export const DIVINE_OCEAN_ACTION=DIVINE_OCEAN.id+'.exchange-legacy';
const legacy='lostbelt.divine-ocean.legacy';
const committed='lostbelt.divine-ocean.committed:';
const used=(source:string,playerId:string)=>'lostbelt.divine-ocean.used:'+source+':'+playerId;
const power=(source:string,playerId:string)=>'lostbelt.divine-ocean.power:'+source+':'+playerId;
const staged=(source:string,playerId:string)=>'lostbelt.divine-ocean.staged-power:'+source+':'+playerId;

const balance=(state:GameState,playerId:string)=>state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[playerId]?.[legacy]??0;
function addLegacy(state:GameState,playerId:string,change:number):void {
  const runtime=state.abilityRuntime!;
  const bags=runtime.structuredPlayerFlagsByPlayer??={};
  (bags[playerId]??={})[legacy]=balance(state,playerId)+change;
}

export function oceanActionPlacement(state:GameState,sourceId:string,playerId:string):EventPlacementState|undefined {
  const runtime=state.abilityRuntime;
  if(!runtime||runtime.preventEffects||state.round.activePhase!=='action')return;
  const player=state.players.find(p=>p.id===playerId&&p.status==='active'&&p.seat===state.round.prioritySeat);
  if(!player?.locationId)return;
  const placement=state.eventPlacements.find(p=>p.ruleInstanceId===sourceId&&p.eventCardId===DIVINE_OCEAN.id&&p.visibility.scope==='public');
  const ability=runtime.pack.eventRules?.[DIVINE_OCEAN.id]?.abilities.find(a=>a.id===DIVINE_OCEAN_ACTION);
  if(!placement||ability?.kind!=='phase_action'||ability.activation.phase!=='action')return;
  const location=moonEventEffectLocation(state,placement.locationId);
  const closed=(state as GameState&{modeState?:{closedLocations?:LocationId[]}}).modeState?.closedLocations??[];
  if(!closed.includes(location)&&!closed.includes(player.locationId)&&groupedAt(state,player.locationId,location))return placement;
}

export function oceanCanActivate(state:GameState,sourceId:string,playerId:string):boolean {
  return !!oceanActionPlacement(state,sourceId,playerId) &&
    state.abilityRuntime?.abilityUsage[used(sourceId,playerId)]!==state.round.roundNumber;
}

export function settleOceanEntry(state:GameState,playerId:string):void {
  if(!state.abilityRuntime||state.abilityRuntime.preventEffects)return;
  const player=state.players.find(p=>p.id===playerId&&p.status==='active');
  const identity=player?.masterCardId?state.abilityRuntime.pack.characters?.[player.masterCardId]:undefined;
  if((player?.masterCardId===ALIEN_GOD_MASTER&&registeredAlienGod(state)) ||
      (identity?.kind==='master'&&identity.publicInformation.role==='lostbelt_crypter'&&
       identity.publicInformation.lostbeltRegion==='atlantis'))addLegacy(state,playerId,3);
}

export function openOceanAction(state:GameState,sourceId:string,playerId:string):void {
  addLegacy(state,playerId,9);
  // No selection yet is distinct from selecting zero; persisted usage counters cannot be negative.
  delete state.abilityRuntime!.abilityUsage[staged(sourceId,playerId)];
  delete state.abilityRuntime!.abilityUsage[power(sourceId,playerId)];
  state.abilityRuntime!.abilityUsage[used(sourceId,playerId)]=state.round.roundNumber;
}

export function stageOceanPower(state:GameState,sourceId:string,playerId:string,amount:number):void {
  state.abilityRuntime!.abilityUsage[staged(sourceId,playerId)]=amount;
}

export function oceanDecision(state:GameState,sourceId:string,playerId:string,id:string,powerX?:number):PendingDecision|undefined {
  const runtime=state.abilityRuntime;
  const placement=oceanActionPlacement(state,sourceId,playerId);
  if(!runtime||!placement||
    runtime.abilityUsage[used(sourceId,playerId)]!==state.round.roundNumber||
    runtime.abilityUsage[staged(sourceId,playerId)]!==powerX||
    Object.prototype.hasOwnProperty.call(runtime.abilityUsage,power(sourceId,playerId)))return;
  const current=balance(state,playerId);
  if(!Number.isSafeInteger(current)||current<0)return;
  const hasPower=powerX!==undefined;
  if(hasPower&&(!Number.isSafeInteger(powerX)||powerX<0||powerX>3||powerX*3>current))return;
  const cap=hasPower?Math.floor((current-powerX*3)/4):Math.min(3,Math.floor(current/3));
  const choice=hasPower?'mana':'power';
  const options=Array.from({length:cap+1},(_,amount)=>({id:choice+':'+amount,
    label:amount===0?'不兑换':hasPower?'消耗 '+amount*4+' 遗产，获得 '+eventManaRewardComponentAmount(state,placement,'divine_ocean',amount)+' 魔力':
      '消耗 '+amount*3+' 遗产，合计威力 +'+amount}));
  return {id,controllerId:playerId,target:{id:hasPower?'divine_ocean_mana_exchange':'divine_ocean_power_exchange',type:'option',options,count:{min:1,max:1}},
    min:1,max:1,candidates:options.map(option=>option.id),remainingEffects:[],
    context:{controllerId:playerId,sourceCardId:sourceId,abilityId:DIVINE_OCEAN_ACTION,
      variables:hasPower?{oceanPower:powerX}:{},selections:{},event:{id,type:'controller_action_window',playerId}}};
}

export function finishOceanAction(state:GameState,sourceId:string,playerId:string,powerX:number,manaY:number):void {
  const placement=oceanActionPlacement(state,sourceId,playerId);
  if(!placement)return;
  addLegacy(state,playerId,-(3*powerX+4*manaY));
  const flags=state.abilityRuntime!.structuredPlayerFlagsByPlayer![playerId]!;
  const roundPrefix=committed+state.round.roundNumber+':';
  for(const key of Object.keys(flags))if(key.startsWith(committed)&&!key.startsWith(roundPrefix))delete flags[key];
  if(powerX>0)flags[roundPrefix+placement.locationId+':'+sourceId]=powerX;
  delete state.abilityRuntime!.abilityUsage[staged(sourceId,playerId)];
  state.abilityRuntime!.abilityUsage[power(sourceId,playerId)]=powerX;
  if(manaY>0)grantMana(state,playerId,eventManaRewardComponentAmount(state,placement,'divine_ocean',manaY),{source:'event',sourceCardId:sourceId});
}

/** Only a confirmed, public source can commit a round power grant. */
export function oceanGrantedPower(state:GameState,playerId:string):Array<{locationId:LocationId;value:number}> {
  const prefix=committed+state.round.roundNumber+':';
  return Object.entries(state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[playerId]??{}).flatMap(([key,value])=>{
    if(!key.startsWith(prefix)||!Number.isSafeInteger(value)||value<1||value>3)return [];
    const locationId=state.map.locations.find(row=>row.id===key.slice(prefix.length).split(':')[0])?.id;
    return locationId?[{locationId,value}]:[];
  });
}