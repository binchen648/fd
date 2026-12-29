import { type AuthoringAbility, type RuleNode } from './types';

export const ROMULUS_S1 = 'servant.romulus.skill.sc-romulus-1';
export const ROMULUS_S2 = 'servant.romulus.skill.sc-romulus-2';
export const ROMULUS_DISARM = 'romulus_disarmed';
export const ROMULUS_ROME = 'romulus_rome';
export const ROMULUS_DISARM_ABILITY = 'sc-romulus-1.disarm';
export const ROMULUS_BOOST_ABILITY = 'sc-romulus-1.rome-skill-power';
export const ROMULUS_GRANT_ABILITY = 'sc-romulus-2.grant-rome';
export const ROMULUS_VICTORY_ABILITY = 'sc-romulus-2.rome-victory';

const definitions = {
  [ROMULUS_DISARM_ABILITY]: {card: ROMULUS_S1, kind:'forced_trigger', trigger:'after_controller_enters_location',
    effect:'romulus_disarm_entering_opponent', conditions:['event_player_is_opponent','event_location_equals_controller','controller_at_battlefield']},
  [ROMULUS_BOOST_ABILITY]: {card: ROMULUS_S1, kind:'phase_action', trigger:'', effect:'romulus_boost_skills', conditions:['romulus_all_battle_opponents_are_rome']},
  [ROMULUS_GRANT_ABILITY]: {card: ROMULUS_S2, kind:'forced_trigger', trigger:'after_controller_wins_battle', effect:'romulus_grant_rome', conditions:[]},
  [ROMULUS_VICTORY_ABILITY]: {card: ROMULUS_S2, kind:'forced_trigger', trigger:'after_controller_wins_battle', effect:'romulus_rome_victory', conditions:[]},
} as const;
const effects = new Set(Object.values(definitions).map(d=>d.effect as string));
function record(value:unknown):value is RuleNode {return !!value&&typeof value==='object'&&!Array.isArray(value);}
function keys(value:unknown,allowed:readonly string[]):value is RuleNode {return record(value)&&Object.keys(value).every(k=>allowed.includes(k));}
function emptyArray(value:unknown):boolean {return value===undefined||Array.isArray(value)&&value.length===0;}
function emptyObject(value:unknown):boolean {return value===undefined||record(value)&&Object.keys(value).length===0;}
export function isRomulusCapabilityCandidate(a: unknown): boolean {
  const visit=(value:unknown):boolean=>Array.isArray(value)?value.some(visit):record(value)&&(
    (typeof value.id==='string'&&Object.prototype.hasOwnProperty.call(definitions,value.id))||effects.has(String(value.type))||
    value.type==='romulus_all_battle_opponents_are_rome'||Object.values(value).some(visit));
  return visit(a);
}
export function isRomulusCapability(cardId:string,ability:AuthoringAbility|RuleNode,form:'authoring'|'compiled'='compiled'):boolean {
  const a=ability as RuleNode;
  if(!keys(a,['id','kind','printedClause','activation','conditions','targets','effects','cost','ruleModifiers','creates','lifecycle','responseWindow','limit','visibility','execution'])||typeof a.id!=='string'||!Object.prototype.hasOwnProperty.call(definitions,a.id))return false;
  const d=definitions[a.id as keyof typeof definitions];
  if(d.card!==cardId||d.kind!==a.kind||typeof a.printedClause!=='string'||!a.printedClause||
      !['targets','cost','ruleModifiers','creates'].every(k=>emptyArray(a[k]))||
      !['lifecycle','limit','visibility'].every(k=>emptyObject(a[k])))return false;
  const activation=a.activation,e=a.execution,response=a.responseWindow;
  if(!record(activation)||activation.requiresSourceState!=='active'||!record(e)||e.mode!=='automatic'||
      !keys(e,['mode','allowedOperations'])||!Array.isArray(e.allowedOperations)||e.allowedOperations.length!==0)return false;
  if(form==='authoring'? !emptyObject(response): !keys(response,['order','passBehavior'])||response.order!=='turn_order'||response.passBehavior!=='decline_this_window')return false;
  if(d.kind==='phase_action'? !keys(activation,['requiresSourceState','phase','opens'])||activation.phase!=='combat'||activation.opens!=='controller_combat_action_window':
      !keys(activation,['requiresSourceState','trigger'])||activation.trigger!==d.trigger)return false;
  if(!Array.isArray(a.effects)||a.effects.length!==1||!record(a.effects[0]))return false;
  const effect=a.effects[0];
  if(effect.type!==d.effect||(a.id===ROMULUS_BOOST_ABILITY?!keys(effect,['type','amount'])||effect.amount!==4:!keys(effect,['type'])))return false;
  const conditions=a.conditions;
  return Array.isArray(conditions)&&conditions.length===d.conditions.length&&d.conditions.every(type=>conditions.filter(c=>keys(c,['type'])&&c.type===type).length===1);
}
