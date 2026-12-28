import type { AuthoringCard, RuleNode } from './types';
import { isRedSkillCard } from './skill-copy-stance';

export const JUDGMENT_CARD='master.leonardo.skill.ascension';
export const JUDGMENT_DECLARE='leonardo.final-judgment.declare';
export const JUDGMENT_SETTLE='leonardo.final-judgment.settle';
export const JUDGMENT_EFFECT='leonardo_final_judgment';
const record=(v:unknown):RuleNode|undefined=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as RuleNode:undefined;
const exact=(v:unknown,keys:string[])=>!!record(v)&&Object.keys(v as RuleNode).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k));
const empty=(v:unknown)=>v===undefined||Array.isArray(v)&&v.length===0;
const emptyObject=(v:unknown)=>v===undefined||!!record(v)&&Object.keys(v as RuleNode).length===0;
export function isJudgmentAbility(value:unknown,cardId:string,role:'declare'|'settle'):boolean{
  const a=record(value),activation=record(a?.activation),execution=record(a?.execution);
  if(cardId!==JUDGMENT_CARD||!a||!activation||execution?.mode!=='automatic'||
      !['conditions','targets','cost','creates','ruleModifiers','markers'].every(k=>empty(a[k]))||
      !['limit','lifecycle','visibility'].every(k=>emptyObject(a[k])))return false;
  if(role==='declare')return a.id===JUDGMENT_DECLARE&&a.kind==='phase_action'&&
    exact(activation,['phase','opens','requiresSourceState'])&&activation.phase==='combat'&&
    activation.opens==='controller_combat_action_window'&&activation.requiresSourceState==='active'&&empty(a.effects);
  const effects=Array.isArray(a.effects)?a.effects:[],e=record(effects[0]);
  return a.id===JUDGMENT_SETTLE&&a.kind==='forced_trigger'&&exact(activation,['trigger'])&&
    activation.trigger==='after_battle_ended'&&effects.length===1&&exact(e,['type','threshold','amount'])&&
    e?.type===JUDGMENT_EFFECT&&e.threshold===20&&e.amount===3;
}
export function isJudgmentPair(abilities:unknown):boolean{
  return Array.isArray(abilities)&&abilities.length===2&&
    abilities.filter(a=>isJudgmentAbility(a,JUDGMENT_CARD,'declare')).length===1&&
    abilities.filter(a=>isJudgmentAbility(a,JUDGMENT_CARD,'settle')).length===1;
}

function exactPrintedSequence(value:unknown,expected:readonly string[]):boolean {
  return Array.isArray(value)&&value.length===expected.length&&expected.every((part,index)=>Object.is(value[index],part));
}
/** Printed native red attack envelope: holding eight is admission, not cost. */
export function isJudgmentCardContract(value:unknown):boolean{
  const d=record(value),face=record(d?.cardFace),timing=record(d?.playTiming),owner=record(d?.owner);
  const requirements=d?.playRequirements;
  return !!d&&d.id===JUDGMENT_CARD&&isRedSkillCard(d as unknown as AuthoringCard)&&
    (owner?.id==='master.leonardo'&&owner.type==='master'||owner===undefined&&d.ownerId==='master.leonardo')&&
    d.ascensionSkill===true&&d.initialPlacement==='outside_game'&&
    (d.playKind===undefined||d.playKind==='attack'&&d.destinationZone==='attack_area')&&
    !!face&&face.cost===6&&face.basePower===8&&exactPrintedSequence(face.attributes,['力量','宝具'])&&
    exact(timing,['phase','window','role'])&&timing?.phase==='action'&&timing.window==='controller_play_card_window'&&timing.role==='regular_attack'&&
    Array.isArray(requirements)&&requirements.length===1&&exact(requirements[0],['type','value'])&&
    record(requirements[0])?.type==='skill_zone_mana_at_least'&&record(requirements[0])?.value===8&&isJudgmentPair(d.abilities);
}
