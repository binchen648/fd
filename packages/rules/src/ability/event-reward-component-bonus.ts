import type { EventPlacementState, GameState } from '../schema/game';
import type { ExecutableCardDefinition, RuleNode } from './types';
import { isActiveAbilitySource } from '../core/card-source-state';
import { getEnabledLocations } from '../core/map-engine';
import { activeExactEvents, VAST_OCEAN, isOceanRankRewardValue } from './event-reward-routing';
import { groupLocation, groupedAt } from './moon-merge';
import { workshopActive } from './taiga-stamps';
import { BORN_KING_CARD } from './current-round-combat-win-condition';

import { effectiveEventPlacementVp } from './event-challenge';
import { blankEarthIsCurrent } from './alien-blank-earth';
import { isClimaxRound } from '../core/rule-overrides';
import { LAST_LAUGH, isActiveExactEvent } from './event-reward-routing';
import type { ResponseWindow } from './types';

export const IMPERIAL_BEARING = 'leonardo.imperial-bearing';
export const EVENT_REWARD_COMPONENT_RULE = 'event.rewardComponent';

const record=(v:unknown):RuleNode|undefined=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as RuleNode:undefined;
const exact=(v:unknown,keys:readonly string[])=>!!record(v)&&Object.keys(v as RuleNode).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const empty=(v:unknown)=>v===undefined||Array.isArray(v)&&v.length===0;
const emptyObject=(v:unknown)=>v===undefined||!!record(v)&&Object.keys(v as RuleNode).length===0;

/** Neither an arbitrary modifier nor a generic resource-write hook. */
export function isImperialBearingAbility(value:unknown,cardId:string):boolean {
  const a=record(value),activation=record(a?.activation),execution=record(a?.execution);
  const modifiers=Array.isArray(a?.ruleModifiers)?a.ruleModifiers:[],m=record(modifiers[0]),scope=record(m?.scope);
  const response=record(a?.responseWindow);
  return cardId===BORN_KING_CARD&&!!a&&a.id===IMPERIAL_BEARING&&a.kind==='passive'&&
    exact(activation,['trigger'])&&activation?.trigger==='while_active'&&execution?.mode==='automatic'&&
    empty(execution.allowedOperations)&&empty(execution.hostOps)&&
    ['conditions','targets','cost','effects','creates','markers','bindings'].every(k=>empty(a[k]))&&
    ['limit','visibility'].every(k=>emptyObject(a[k]))&&
    exact(a.lifecycle,['duration'])&&record(a.lifecycle)?.duration==='while_card_active'&&
    (emptyObject(response)||exact(response,['order','passBehavior'])&&response?.order==='turn_order'&&response.passBehavior==='decline_this_window')&&
    a.sourceEligibility===undefined&&a.copies===undefined&&a.transforms===undefined&&
    modifiers.length===1&&exact(m,['rule','operation','scope','value'])&&m?.rule===EVENT_REWARD_COMPONENT_RULE&&
    m.operation==='add'&&m.value===1&&exact(scope,['subject','rewardKinds'])&&scope?.subject==='controller'&&
    Array.isArray(scope.rewardKinds)&&scope.rewardKinds.length===3&&
    scope.rewardKinds[0]==='positive_text_mana'&&scope.rewardKinds[1]==='positive_text_vp'&&scope.rewardKinds[2]==='effective_event_pool_vp';
}

const componentEvents={
  winter_action:'event.witch_on_the_holy_night.winter_morning',
  kuonji_entry:'event.witch_on_the_holy_night.kuonji_mansion',
  witch_rank:'event.witch_on_the_holy_night.witch_on_the_holy_night',
  idle_rest:'event.midsummer.idle_rest',
  blue_magic:'event.witch_on_the_holy_night.blue_magic',
  fairy_round_table:'event.alien_god.fairy_round_table',
  divine_ocean:'event.alien_god.divine_ocean',
} as const;
export type EventManaRewardComponent=keyof typeof componentEvents;

/** Pure current native source + exact active physical event locality. */
function imperialBearingApplies(s:GameState,placement:EventPlacementState|undefined,eventId:string,pool=false):boolean {
  const r=s.abilityRuntime;
  if(!r||r.preventEffects||!placement||placement.eventCardId!==eventId)return false;
  const def=r.pack.cards[BORN_KING_CARD] as ExecutableCardDefinition|undefined;
  const character=r.pack.characters?.['master.leonardo'];
  if(!def||def.id!==BORN_KING_CARD||def.ownerId!=='master.leonardo'||
    character?.id!=='master.leonardo'||character.kind!=='master'||character.cardIds.filter(id=>id===BORN_KING_CARD).length!==1||
    def.abilities.filter(a=>isImperialBearingAbility(a,def.id)).length!==1)return false;
  const owners=s.players.filter(p=>p.status==='active'&&p.masterCardId==='master.leonardo');
  if(owners.length!==1)return false;
  const owner=owners[0]!,location=owner.locationId;
  const sources=s.cards.filter(c=>c.definitionId===BORN_KING_CARD&&c.ownerPlayerId===owner.id&&
    c.controllerPlayerId===owner.id&&c.zone==='skill'&&!c.generatedBy);
  if(!location||sources.length!==1||sources[0]!.instanceId!==owner.id+'-'+BORN_KING_CARD||
    !isActiveAbilitySource(s,sources[0]!.instanceId))return false;
  const battlefield=groupLocation(s,location);
  if(!getEnabledLocations(s.map,s.locationConfig).some(l=>l.id===battlefield&&(l.tags.includes('battlefield')||workshopActive(s,l.id))))return false;
  if(pool){
    const closed=(s as GameState&{modeState?:{closedLocations?:string[]}}).modeState?.closedLocations??[];
    return !closed.includes(location)&&!closed.includes(battlefield)&&!closed.includes(placement.locationId)&&
      s.eventPlacements.includes(placement)&&groupedAt(s,placement.locationId,battlefield);
  }
  if(!activeExactEvents(s,location,eventId,owner.id).includes(placement))return false;
  return true;
}

/**
 * Adjust an already-authorized, positive printed mana reward component once.
 * Original event recipient/trigger/deduplication and resource writer remain
 * authoritative. This reader never changes printed definitions, costs or power.
 */
export function eventManaRewardComponentAmount(
  s:GameState,placement:EventPlacementState|undefined,component:EventManaRewardComponent,amount:number,
):number {
  if(!Number.isSafeInteger(amount)||amount<=0||amount===Number.MAX_SAFE_INTEGER||
    component==='winter_action'&&amount!==2||component==='kuonji_entry'&&amount!==1||
    component==='witch_rank'&&amount>3||component==='blue_magic'&&amount!==4||component==='fairy_round_table'&&amount!==3)return amount;
  return imperialBearingApplies(s,placement,componentEvents[component])?amount+1:amount;
}

/** The explicit positive sole-winner VP component, not the power row or card pool. */
export function oceanSoleWinnerVpComponentAmount(s:GameState,placement:EventPlacementState,amount:number):number {
  return isOceanRankRewardValue(amount)&&imperialBearingApplies(s,placement,VAST_OCEAN)?amount+1:amount;
}

/** Effective physical pool, separate from the immutable printed definition. */
export function eventPoolComponentAmount(s:GameState,p:EventPlacementState):number {
  const amount=effectiveEventPlacementVp(p);
  return Number.isSafeInteger(p.victoryPoints)&&Number.isSafeInteger(amount)&&amount>=0&&amount<Number.MAX_SAFE_INTEGER&&
    imperialBearingApplies(s,p,p.eventCardId,true)?amount+1:amount;
}

export function lastLaughTextVpComponentAmount(s:GameState,p:EventPlacementState):number {
  return imperialBearingApplies(s,p,LAST_LAUGH)?3:2;
}

export function effectiveBattleEventPoolVp(s:GameState,p:EventPlacementState):number {
  return eventPoolComponentAmount(s,p)+
    (!blankEarthIsCurrent(s)&&isClimaxRound(s)&&isActiveExactEvent(s,p,LAST_LAUGH)?lastLaughTextVpComponentAmount(s,p):0);
}

export function fairyRoundTableVpComponentAmount(s:GameState,p:EventPlacementState|undefined):number {
  return imperialBearingApplies(s,p,'event.alien_god.fairy_round_table')?4:3;
}

export function guerrillaStealComponentAmount(s:GameState,p:EventPlacementState):number {
  return imperialBearingApplies(s,p,'event.moon_holy_grail.guerrilla_tactics')?2:1;
}

export const blueMagicAmountKey=(source:string,eventId:string)=>'neutral-blue-magic-amount:'+JSON.stringify([source,eventId]);
export function blueMagicWindowAmount(s:GameState,w:ResponseWindow):number|undefined {
  const source=w.choices[0]?.cardInstanceId;
  if(!source)return;
  const amount=s.abilityRuntime?.abilityUsage[blueMagicAmountKey(source,w.event.id)];
  if(amount===undefined) return s.abilityRuntime?.pack.cards[BORN_KING_CARD]?undefined:4;
  if(amount===4)return 4;
  // This is an already established quote, not a new activation. Require the
  // exact native declaration and physical original provenance, not current activity.
  const def=s.abilityRuntime?.pack.cards[BORN_KING_CARD] as ExecutableCardDefinition|undefined;
  const owners=s.players.filter(p=>p.masterCardId==='master.leonardo');
  if(amount!==5||!def||def.ownerId!=='master.leonardo'||
    def.abilities.filter(a=>isImperialBearingAbility(a,def.id)).length!==1||owners.length!==1)return;
  return s.cards.some(c=>c.instanceId===owners[0]!.id+'-'+BORN_KING_CARD&&c.definitionId===BORN_KING_CARD&&
    c.ownerPlayerId===owners[0]!.id&&!c.generatedBy)?5:undefined;
}
