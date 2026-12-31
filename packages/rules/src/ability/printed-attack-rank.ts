/** A printed-power rank may read only unmodified, nonrecursive formula inputs.
 * The general formula evaluator's count predicates can themselves read current
 * or base battle power. Such predicates must not enter the ranking of that
 * same battle. New production formula shapes are checked by the formal-pack gate.
 */
import {isMuramasaPrintedValue} from './artoira-revised-contracts';
const rankVariables = new Set([
  'controller.vp', 'controller.movement_distance_this_round',
]);
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function exactKeys(value: Record<string, unknown>, allowed: string[]): boolean {
  return Object.keys(value).every(key=>allowed.includes(key));
}
export function isNonRecursivePrintedAttackPower(value: unknown): boolean {
  // Only the exact top-level special face, never a nested formula reference.
  if(isMuramasaPrintedValue(value))return true;
  let budget=128;
  const cardIdentityConstraint=(value:unknown):boolean=>{
    if(--budget<0 || !record(value))return false;
    if(value.type==='has_card_id'||value.type==='not_card_id')return exactKeys(value,['type','cardId'])&&typeof value.cardId==='string'&&value.cardId.length>0;
    return (value.type==='or'||value.type==='and')&&exactKeys(value,['type','conditions'])&&Array.isArray(value.conditions)&&
      value.conditions.length>0&&value.conditions.every(cardIdentityConstraint);
  };
  const visit=(value:unknown):boolean=>{
    if(--budget<0)return false;
    if(typeof value==='number')return Number.isFinite(value);
    if(!record(value))return false;
    if(value.formula!==undefined)return exactKeys(value,['formula','printedExpression'])&&visit(value.formula);
    if(value.formulaRef!==undefined)return value.formulaRef==='card.storedValue'&&exactKeys(value,['formulaRef','id'])&&
      typeof value.id==='string'&&value.id.length>0;
    if(value.var!==undefined||value.op==='var'){
      const name=value.var??value.name;
      return (value.op===undefined||value.op==='var')&&exactKeys(value,['op','var','name'])&&typeof name==='string'&&
        (rankVariables.has(name)||/^controller\.counter\.[\w-]+$/.test(name));
    }
    if(value.op==='count_cards')return exactKeys(value,['op','zone','owner','constraints'])&&value.owner==='controller'&&
      value.zone==='discard'&&Array.isArray(value.constraints)&&value.constraints.every(cardIdentityConstraint);
    if(value.op==='const')return exactKeys(value,['op','value'])&&visit(value.value);
    if(!['add','multiply','min','ceil','floor','divide','gt','lte'].includes(String(value.op)))return false;
    if(!exactKeys(value,['op','args','left','right']))return false;
    const args=Array.isArray(value.args)&&value.left===undefined&&value.right===undefined?value.args:
      value.args===undefined&&value.left!==undefined&&value.right!==undefined?[value.left,value.right]:[];
    const arity=value.op==='ceil'||value.op==='floor'?args.length===1:
      ['divide','gt','lte'].includes(String(value.op))?args.length===2:args.length>0;
    return arity&&args.every(visit);
  };
  return visit(value);
}