import type { EventPlacementState, GameState } from '../schema/game';
import type { AuthoringCard } from './types';

const attributes: Readonly<Record<string,string>> = {
  'event.witch_on_the_holy_night.magic_bullet':'魔术',
  'event.witch_on_the_holy_night.seam_rip':'力量',
  'event.witch_on_the_holy_night.side_kick':'敏捷',
};
export const WITCH_EVENT_UPGRADE='neutral-event.pay-one-to-triple-own-attack-addend';
const canonical=(s:string)=>s==='迅捷'?'敏捷':s;

export function witchPaidPowerSpec(definition:AuthoringCard|undefined) {
  if (!definition || !Object.prototype.hasOwnProperty.call(attributes,definition.id) ||
      definition.cardType!=='event'||definition.mode!=='automatic') return;
  const attribute=attributes[definition.id]!;
  const modifierId=definition.id+'.matching-attack-power-plus-one.modifier';
  const a=definition.abilities.find(a=>a.id===definition.id+'.matching-attack-power-plus-one');
  const m=a?.ruleModifiers[0], scope=m?.scope as {subject?:unknown;object?:unknown;constraints?:{type?:unknown;attribute?:unknown}[]}|undefined;
  const constraint=scope?.constraints?.[0] as {type?:unknown;attribute?:unknown;conditions?:{type?:unknown;attribute?:unknown}[]}|undefined;
  const matchesAtom=(x:{type?:unknown;attribute?:unknown})=>x.type==='has_attribute'&&
    typeof x.attribute==='string'&&canonical(x.attribute)===attribute&&Object.keys(x).length===2;
  const acceptedConstraint=!!constraint && (matchesAtom(constraint) ||
    (attribute==='敏捷'&&constraint.type==='or'&&Object.keys(constraint).length===2&&
      constraint.conditions?.length===2&&constraint.conditions.every(matchesAtom)&&
      new Set(constraint.conditions.map(x=>x.attribute)).size===2));
  if (!a || a.kind!=='passive'||a.execution.mode!=='automatic'||a.activation.trigger!=='while_active'||
      a.activation.eventController!=='event_player'||Object.keys(a.activation).length!==2||
      a.conditions.length||a.targets.length||a.cost.length||a.effects.length||a.creates.length||a.bindings?.length||Object.keys(a.limit).length||
      a.lifecycle.duration!=='while_card_active'||a.lifecycle.cleanup!=='when_card_leaves_active_area'||
      Object.keys(a.lifecycle).length!==2||a.ruleModifiers.length!==1||
      m?.id!==modifierId||m.rule!=='attack.currentPower'||m.operation!=='add'||m.value!==1||Object.keys(m).length!==5||
      scope?.subject!=='controller'||scope.object!=='attack_card'||Object.keys(scope).length!==3||
      scope.constraints?.length!==1||!acceptedConstraint) return;
  return {attribute,modifierId,matches:(tags:readonly string[])=>tags.some(tag=>canonical(tag)===attribute)};
}

/** A native placement can carry the old catalogue mirror of this exact compiled modifier.
 * Keep that persisted row intact and choose one authority only at the live readers.
 */
export function isWitchLegacyPowerMirror(state: GameState, placement: EventPlacementState): boolean {
  if (placement.visibility.scope !== 'public' || !placement.ruleInstanceId ||
      placement.battleModifiers?.length !== 1) return false;
  const spec = witchPaidPowerSpec(state.abilityRuntime?.pack.eventRules?.[placement.eventCardId]);
  const row = placement.battleModifiers[0];
  if (!spec || !row) return false;
  const keys = ['sourceId', 'targetTag', 'value', 'condition'];
  return Object.keys(row).length === keys.length && keys.every(key => Object.prototype.hasOwnProperty.call(row,key)) &&
    row.sourceId === placement.eventCardId && row.targetTag === spec.attribute &&
    row.value === 1 && row.condition === 'has_attribute';
}
export const witchEventUseKey=(source:string,attack:string)=>'neutral-witch-use:'+JSON.stringify([source,attack]);
const boostPrefix='neutral-witch-boost:';
const boostKey=(s:GameState,source:string,controller:string,attack:string)=>
  boostPrefix+JSON.stringify([source,controller,attack,s.abilityRuntime?.cardState[attack]?.playedAtSequence??null]);

export function hasWitchEventBoost(s:GameState,source:string,controller:string,attack:string):boolean {
  return s.abilityRuntime?.abilityUsage[boostKey(s,source,controller,attack)]===s.round.roundNumber;
}
export function commitWitchEventBoost(s:GameState,source:string,controller:string,attack:string):void {
  const usage=s.abilityRuntime!.abilityUsage;
  usage[witchEventUseKey(source,attack)]=s.round.roundNumber;
  usage[boostKey(s,source,controller,attack)]=s.round.roundNumber;
}

/** Losing the effect removes only the boost, never restores the same-round action. */
export function pruneWitchEventBoosts(
  s:GameState, keep:(placement:string,controller:string,attack:string)=>boolean,
):void {
  const rt=s.abilityRuntime;
  if (!rt || !Object.keys(attributes).some(id=>rt.pack.eventRules?.[id])) return;
  for(const key of Object.keys(rt.abilityUsage)){
    if(!key.startsWith(boostPrefix))continue;
    const [placement,controller,attack]=JSON.parse(key.slice(boostPrefix.length)) as [string,string,string];
    if(rt.abilityUsage[key]!==s.round.roundNumber ||
       key!==boostKey(s,placement,controller,attack) || !keep(placement,controller,attack)) delete rt.abilityUsage[key];
  }
}
export function dropWitchEventBoost(s:GameState,match:{placement?:string;controller?:string;attack?:string}):void {
  pruneWitchEventBoosts(s,(placement,controller,attack)=>!(
    (match.placement===undefined||match.placement===placement)&&
    (match.controller===undefined||match.controller===controller)&&
    (match.attack===undefined||match.attack===attack)));
}
