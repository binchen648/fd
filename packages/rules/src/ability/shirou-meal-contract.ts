import { SHIROU_MEAL_PAYMENT } from './pre-stage-payment-contract';
import type { AuthoringAbility } from './types';
export const MEAL_MASTER='master.shirou-meal';
export const MEAL_PROCUREMENT='shirou-meal.procurement';
export const MEAL_MENU='shirou-meal.menu';
export const MEAL_GLUTTONY='shirou-meal.gluttony';
export const MEAL_ASCENSION='shirou-meal.hungry-ghost';
export const MEAL_DISCARD='shirou-meal.hungry-ghost-round-end';
export const MEAL_PAYMENT=SHIROU_MEAL_PAYMENT.id;
export const MEAL_EFFECTS=['shirou_meal_procurement','shirou_meal_menu','shirou_meal_gluttony','shirou_meal_ascension','shirou_meal_ascension_round_end'] as const;
export const MEAL_FOODS=['meat','vegetable','fish'] as const;
export type MealFood=typeof MEAL_FOODS[number];
export const FOOD_LABELS={meat:'\u8089',vegetable:'\u852c\u83dc',fish:'\u9c7c'} as const;
export function mealCombinations():MealFood[][]{const all:MealFood[][]=[];for(let a=0;a<3;a++)for(let b=a;b<3;b++)for(let c=b;c<3;c++)all.push([MEAL_FOODS[a]!,MEAL_FOODS[b]!,MEAL_FOODS[c]!]);return all;}
export function isMealCandidate(a:AuthoringAbility):boolean{return a.id.startsWith('shirou-meal.')||a.effects.some(e=>MEAL_EFFECTS.includes(e.type as never));}
const rows:Record<string,{definition:string;effect:typeof MEAL_EFFECTS[number];kind:string;trigger?:string;phase?:string}>={
 [MEAL_PROCUREMENT]:{definition:MEAL_MASTER+'.skill.s1',effect:MEAL_EFFECTS[0],kind:'phase_action',phase:'action'},
 [MEAL_MENU]:{definition:MEAL_MASTER+'.skill.s2',effect:MEAL_EFFECTS[1],kind:'phase_action',phase:'action'},
 [MEAL_GLUTTONY]:{definition:MEAL_MASTER+'.skill.s2',effect:MEAL_EFFECTS[2],kind:'passive',trigger:'while_active'},
 [MEAL_ASCENSION]:{definition:MEAL_MASTER+'.skill.ascension',effect:MEAL_EFFECTS[3],kind:'passive',trigger:'while_active'},
 [MEAL_DISCARD]:{definition:MEAL_MASTER+'.skill.ascension',effect:MEAL_EFFECTS[4],kind:'forced_trigger',trigger:'round_end'}
};
export function isMealAbility(a:AuthoringAbility,def:string):boolean{
 const x=rows[a.id];if(!x||x.definition!==def||a.kind!==x.kind||a.effects.length!==1||a.effects[0]?.type!==x.effect||
 Object.keys(a.effects[0]).length!==1||a.cost.length||a.conditions.length||a.creates.length||a.ruleModifiers.length||
 a.execution.mode!=='automatic'||a.execution.allowedOperations.length||Object.keys(a.lifecycle).length||Object.keys(a.limit).length||Object.keys(a.visibility).length)return false;
 if(x.trigger? a.activation.trigger!==x.trigger||Object.keys(a.activation).length!==1:
   a.activation.phase!==x.phase||a.activation.opens!=='controller_action_window'||Object.keys(a.activation).length!==2)return false;
 if(a.id!==MEAL_MENU)return a.targets.length===0;
 const target=a.targets[0];if(a.targets.length!==1||!target||Object.keys(target).length!==4||target.id!=='food_selection'||target.type!=='choice'||JSON.stringify(target.count)!==JSON.stringify({min:1,max:1}))return false;
 const expected=mealCombinations().map(fs=>({id:fs.join(','),label:fs.map(f=>FOOD_LABELS[f]).join(' + ')}));
 return Array.isArray(target.options)&&JSON.stringify(target.options)===JSON.stringify(expected);
}

export function mealDefinitionForAbility(id:string){return rows[id]?.definition;}
