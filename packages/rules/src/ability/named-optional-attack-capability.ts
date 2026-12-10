import type { AuthoringAbility } from './types';

export const NAMED_OPTIONAL_ATTACK='allow_named_optional_attack';
export const UNSEALED_ENGAGED_OPPONENTS='engaged_opponents_without_actual_seal_use_this_round';
export function grantedAttackDefinition(a:AuthoringAbility):string|undefined {
  const effect=a.effects[0];
  if(a.kind!=='passive'||a.activation.trigger!=='while_active'||Object.keys(a.activation).length!==1 ||
     a.effects.length!==1||effect?.type!==NAMED_OPTIONAL_ATTACK||Object.keys(effect).length!==2||
     typeof effect.definitionId!=='string'||!effect.definitionId.startsWith('servant.')||
     a.execution.mode!=='automatic'||a.execution.allowedOperations.length!==0||
     a.targets.length||a.conditions.length||a.cost.length||a.creates.length||a.ruleModifiers.length||
     Object.keys(a.limit).length||Object.keys(a.lifecycle).length||Object.keys(a.visibility).length) return;
  return effect.definitionId;
}
