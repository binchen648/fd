import { hostOperations, type AuthoringAbility, type RuleNode } from './types';

export const EVENT_POOL_LOSS_EFFECT = 'defer_battle_event_pool_loss';
const object = (v:unknown): v is RuleNode => !!v && typeof v === 'object' && !Array.isArray(v);
const onlyKeys = (v:unknown, keys:string[]) => object(v) && Object.keys(v).every(k=>keys.includes(k));
const exact = (v:unknown, keys:string[]) => onlyKeys(v,keys) && Object.keys(v as object).length === keys.length;
const emptyArray = (v:unknown) => v===undefined || Array.isArray(v) && v.length===0;
const emptyObject = (v:unknown) => v===undefined || object(v) && Object.keys(v).length===0;

/** Exact play-trigger envelope; this is not a new generic settlement window. */
export function containsEventPoolLossNode(value:unknown):boolean {
  if(!value||typeof value!=='object')return false;
  if(Array.isArray(value))return value.some(containsEventPoolLossNode);
  const node=value as RuleNode;
  return node.type===EVENT_POOL_LOSS_EFFECT||Object.values(node).some(containsEventPoolLossNode);
}
export function isEventPoolLossAbility(a:AuthoringAbility|RuleNode,form:'authoring'|'compiled'='compiled'):boolean {
  const raw=a as RuleNode, activation=raw.activation as RuleNode|undefined, effects=raw.effects as RuleNode[]|undefined;
  const execution=raw.execution as RuleNode|undefined;
  if(!onlyKeys(raw,['id','kind','printedClause','markers','activation','conditions','targets','effects','cost','creates',
    'ruleModifiers','lifecycle','responseWindow','limit','visibility','execution']) ||
    typeof raw.id!=='string'||!raw.id||typeof raw.printedClause!=='string'||raw.kind!=='forced_trigger'||
    !exact(activation,['trigger','requiresSourceState']) || activation?.trigger!=='on_card_played'||activation.requiresSourceState!=='active'||
    !Array.isArray(effects)||effects.length!==1||!exact(effects[0],['type'])||effects[0]?.type!==EVENT_POOL_LOSS_EFFECT||
    !['markers','conditions','targets','cost','creates','ruleModifiers'].every(k=>emptyArray(raw[k]))||
    !['lifecycle','limit','visibility'].every(k=>emptyObject(raw[k])))return false;
  if(form==='authoring'?!emptyObject(raw.responseWindow):
    !exact(raw.responseWindow,['order','passBehavior'])||(raw.responseWindow as RuleNode).order!=='turn_order'||
    (raw.responseWindow as RuleNode).passBehavior!=='decline_this_window')return false;
  if(!onlyKeys(execution,['mode','hostOps','allowedOperations'])||execution?.mode!=='automatic')return false;
  for(const k of ['hostOps','allowedOperations']){
    if(!Object.prototype.hasOwnProperty.call(execution,k))continue;
    const v=execution[k];
    if(!Array.isArray(v)||v.length!==0&&(form==='authoring'||v.length!==hostOperations.length||!hostOperations.every((op,i)=>v[i]===op)))return false;
  }
  return true;
}

