import type { AuthoringAbility } from './types';

export const NITOCRIS_SKY_CARD='servant.nitocris.skill.sc-nitocris-3';
export const NITOCRIS_SKY_ABILITY='sc-nitocris-3.combat-ignore-defeat';
function normalize(value:unknown):unknown {
  if(Array.isArray(value))return value.map(normalize);
  if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value)
    .filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,normalize(v)]));
  return value;
}
export function isExactNitocrisSkyAbility(a:AuthoringAbility):boolean {
  const expected={
    id:NITOCRIS_SKY_ABILITY, kind:'phase_action',
    printedClause:'\u6218\u6597\u9636\u6bb5\uff1a\u4f60\u65e0\u89c6\u3010\u8d25\u5317\u3011\u6548\u679c\u3002',
    activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},
    conditions:[],targets:[],cost:[],creates:[],effects:[],
    ruleModifiers:[{rule:'immune_to_defeat',operation:'add',scope:{subject:'controller'}}],
    lifecycle:{duration:'this_round'},limit:{},visibility:{},
    responseWindow:{order:'turn_order',passBehavior:'decline_this_window'},
    execution:{mode:'automatic',allowedOperations:[]},
  };
  return JSON.stringify(normalize(a))===JSON.stringify(normalize(expected));
}
