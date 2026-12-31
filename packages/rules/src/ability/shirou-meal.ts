import type { GameState } from '../schema/game';
import {isAcceptedMasterAscensionUnlockAbility} from './master-ascension-unlock-capability';
import type { AuthoringAbility, ExecutableCardDefinition } from './types';
import { isActiveAbilitySource } from '../core/card-source-state';
import { commitVictoryPoints } from '../core/victory-point-transaction';
import { terrainIndexes } from './terrain-state';
import { eventRevealAttributes } from './event-challenge';
import { mapReplaceableAttributes, sameColorTokenAttribute } from './color-token';
import { situationById } from '../core/match-situations';
import { doEventsOfType } from '../do-incremental-capture';

import {MEAL_MASTER,MEAL_PROCUREMENT,MEAL_MENU,MEAL_GLUTTONY,MEAL_ASCENSION,MEAL_DISCARD,MEAL_FOODS,MEAL_EFFECTS,isMealAbility,mealDefinitionForAbility,FOOD_LABELS,mealCombinations,type MealFood} from './shirou-meal-contract';
export * from './shirou-meal-contract';
const ATTR=['\u529b\u91cf','\u8fc5\u6377','\u9b54\u672f'] as const;
const key=(f:MealFood)=>'shirou-meal.food.'+f;
const roundKey=(f:MealFood)=>'shirou-meal.procured.'+f;
const protectedKey='shirou-meal.protected';
function flags(s:GameState,actor:string){return s.abilityRuntime?.structuredPlayerFlagsByPlayer?.[actor]??{};}
function write(s:GameState,actor:string,k:string,n:number){
  if(!Number.isSafeInteger(n)||n<0||!s.abilityRuntime)throw Error('INVALID_MEAL_RESOURCE');
  ((s.abilityRuntime.structuredPlayerFlagsByPlayer??={})[actor]??={})[k]=n;
}
export function foodCount(s:GameState,actor:string,f:MealFood):number{return flags(s,actor)[key(f)]??0;}
export function isMealFood(v:unknown):v is MealFood {return MEAL_FOODS.includes(v as MealFood);}
export function mealSource(s:GameState,actor:string,abilityId:string,requireActive=true){
 const x=mealDefinitionForAbility(abilityId);if(!x||!s.players.some(p=>p.id===actor&&p.status==='active'&&p.masterCardId===MEAL_MASTER))return;
 const def=s.abilityRuntime?.pack.cards[x] as ExecutableCardDefinition|undefined;
 if(def?.ownerId!==MEAL_MASTER||!def.abilities.some(a=>a.id===abilityId&&isMealAbility(a,x)))return;
 return s.cards.find(c=>c.definitionId===x&&c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&(x.endsWith('.ascension')?mealFoodPlay(s,c.instanceId):c.instanceId===actor+'-'+x&&!c.generatedBy)&&(!requireActive||isActiveAbilitySource(s,c.instanceId)));
}
export function isMealAttack(s:GameState,id:string):boolean{return s.cards.some(c=>c.instanceId===id&&c.definitionId===MEAL_MASTER+".skill.ascension");}
export function mealFoodPlay(s:GameState,id:string):boolean{
 const c=s.cards.find(c=>c.instanceId===id),d=c&&s.abilityRuntime?.pack.cards[c.definitionId] as ExecutableCardDefinition|undefined;
 if(c?.definitionId!==MEAL_MASTER+'.skill.ascension'||c.instanceId!=='master-ascension:'+c.ownerPlayerId+':'+c.definitionId||!c.generatedBy||!s.players.some(p=>p.id===c.ownerPlayerId&&p.masterCardId===MEAL_MASTER)||d?.ownerId!==MEAL_MASTER||!d.abilities.some(a=>a.id===MEAL_ASCENSION&&isMealAbility(a,d.id)))return false;
 const r=s.abilityRuntime!,provider=s.cards.find(x=>x.instanceId===c.generatedBy&&x.ownerPlayerId===c.ownerPlayerId);
 const receipts=doEventsOfType(r.events,'card_created').filter(e=>e.type==='card_created'&&e.cardInstanceId===id);
 return receipts.length===1&&receipts[0]!.sourceCardId===provider?.instanceId&&receipts[0]!.playerId===c.ownerPlayerId&&receipts[0]!.toZone==='skill'&&receipts[0]!.movedCount===1&&!!provider&&r.pack.cards[provider.definitionId]?.abilities.some(a=>a.id===receipts[0]!.abilityId&&isAcceptedMasterAscensionUnlockAbility(a))===true;
}
export function mealProcurementOptions(s:GameState,actor:string):MealFood[]{
 const loc=s.players.find(p=>p.id===actor)?.locationId;if(!loc||!terrainIndexes(s,actor,loc).length)return [];
 const attrs:string[]=[];
 for(const p of s.eventPlacements){if(p.locationId!==loc)continue;
 const vis=p.visibility;if(vis.scope!=='public'&&vis.ownerPlayerId!==actor&&!vis.revealedToPlayerIds?.includes(actor))continue;
 attrs.push(...mapReplaceableAttributes(s.abilityRuntime?.pack.eventCatalog?.[p.eventCardId]?.mentionedAttackAttributes??[],p.colorTokenAttribute));}
 for(const id of [s.currentSituationCardId,...(s.extraActiveSituationCardIds??[])]){
 if(!id)continue;attrs.push(...mapReplaceableAttributes(eventRevealAttributes(situationById.get(id)?.desc),id===s.currentSituationCardId?s.currentSituationColorToken:s.extraSituationColorTokens?.[id]));}
 const previous=flags(s,actor);return MEAL_FOODS.filter((f,i)=>previous[roundKey(f)]!==s.round.roundNumber&&attrs.some(a=>sameColorTokenAttribute(a,ATTR[i]!)));
}
export function collectMealFood(s:GameState,actor:string,source:string){
 const fs=mealProcurementOptions(s,actor);if(!fs.length)throw Error('NO_MEAL_PROCUREMENT');
 for(const f of fs){write(s,actor,key(f),foodCount(s,actor,f)+1);write(s,actor,roundKey(f),s.round.roundNumber);
 s.abilityRuntime!.events.push({type:'shirou_meal_food_gained',playerId:actor,sourceCardId:source,abilityId:MEAL_PROCUREMENT,movedCount:1,attribute:FOOD_LABELS[f],visibility:actor,roundNumber:s.round.roundNumber});}
}
export function canSpendFood(s:GameState,actor:string,fs:readonly MealFood[]):boolean{
 return MEAL_FOODS.every(f=>fs.filter(x=>x===f).length<=foodCount(s,actor,f));
}
export function mealMenuChoices(s:GameState,actor:string):string[]{
 return mealCombinations().filter(fs=>canSpendFood(s,actor,fs)).map(fs=>fs.join(','));
}
export function spendMealFood(s:GameState,actor:string,fs:readonly MealFood[],source:string,abilityId:string){
 if(!fs.length||fs.some(f=>!isMealFood(f))||!canSpendFood(s,actor,fs))throw Error('INSUFFICIENT_MEAL_FOOD');
 for(const f of MEAL_FOODS)write(s,actor,key(f),foodCount(s,actor,f)-fs.filter(x=>x===f).length);
 s.abilityRuntime!.events.push({type:'shirou_meal_food_spent',playerId:actor,sourceCardId:source,abilityId,movedCount:fs.length,attribute:fs.map(f=>FOOD_LABELS[f]).join(','),visibility:actor,roundNumber:s.round.roundNumber});
}
export function protectMealRecycle(s:GameState,actor:string){write(s,actor,protectedKey,1);}
export function settleOrdinaryMealRecycle(s:GameState,actor:string,moved:number){
 if(moved<=0)return;const source=mealSource(s,actor,MEAL_GLUTTONY,false);if(!source)return;
 const r=s.abilityRuntime!;
 if(flags(s,actor)[protectedKey]){write(s,actor,protectedKey,0);r.events.push({type:'shirou_meal_protected_shuffle',playerId:actor,sourceCardId:source.instanceId,abilityId:MEAL_GLUTTONY,movedCount:moved,roundNumber:s.round.roundNumber});return;}
 if(!isActiveAbilitySource(s,source.instanceId))return;
 const p=s.players.find(p=>p.id===actor)!;
 commitVictoryPoints(s,{playerId:actor,after:p.vp-3,semantic:'ability',requestedDelta:-3,eventType:'victory_points_adjusted',sourceCardId:source.instanceId,abilityId:MEAL_GLUTTONY,roundNumber:s.round.roundNumber});
}
export function mealProtection(s:GameState,actor:string):boolean{return flags(s,actor)[protectedKey]===1;}

/** Recompute food, per-round claims and next-recycle protection from committed source receipts. */
export function validMealHistory(s:GameState):boolean{
 const runtime=s.abilityRuntime;if(!runtime)return true;
 if(s.cards.some(c=>c.definitionId===MEAL_MASTER+".skill.ascension"&&!mealFoodPlay(s,c.instanceId)))return false;
 const counts:Record<string,Partial<Record<MealFood,number>>>={},rounds:Record<string,Partial<Record<MealFood,number>>>={},protectedBy:Record<string,boolean>={};
 const labelToFood=(label:unknown)=>MEAL_FOODS.find(f=>FOOD_LABELS[f]===label);
 for(const e of runtime.events){
   if(!['shirou_meal_food_gained','shirou_meal_food_spent','shirou_meal_protected_shuffle'].includes(e.type))continue;
   const id=e.playerId;if(!id||!s.players.some(p=>p.id===id&&p.masterCardId===MEAL_MASTER)||!Number.isSafeInteger(e.roundNumber)||e.roundNumber!<1||e.roundNumber!>s.round.roundNumber)return false;
   const source=s.cards.find(c=>c.instanceId===e.sourceCardId&&c.ownerPlayerId===id);
   const def=e.abilityId==='play'?MEAL_MASTER+'.skill.ascension':mealDefinitionForAbility(e.abilityId??'');
   if(!source||source.definitionId!==def)return false;
   const balance=(counts[id]??={}),seen=(rounds[id]??={});
   if(e.type==='shirou_meal_food_gained'){
     const f=labelToFood(e.attribute);if(!f||e.abilityId!==MEAL_PROCUREMENT||e.visibility!==id||e.movedCount!==1||seen[f]!==undefined&&seen[f]!>=e.roundNumber!)return false;
     seen[f]=e.roundNumber!;balance[f]=(balance[f]??0)+1;
   } else if(e.type==='shirou_meal_food_spent'){
     const n=e.abilityId===MEAL_MENU?3:e.abilityId==='play'?1:0,fs=e.attribute?.split(',').map(labelToFood);
     if(!n||!fs||fs.length!==n||e.movedCount!==n||e.visibility!==id||fs.some(f=>!f))return false;
     for(const f of fs as MealFood[]){if(!(balance[f]??0))return false;balance[f]=balance[f]!-1;}
     if(n===3)protectedBy[id]=true;
   } else{
     if(e.abilityId!==MEAL_GLUTTONY||!Number.isSafeInteger(e.movedCount)||Number(e.movedCount)<1||!protectedBy[id])return false;
     protectedBy[id]=false;
   }
 }
 for(const p of s.players){
   const bag=flags(s,p.id),keys=Object.keys(bag).filter(k=>k.startsWith('shirou-meal.'));
   if(keys.some(k=>![protectedKey,...MEAL_FOODS.flatMap(f=>[key(f),roundKey(f)])].includes(k))||
      keys.length&&p.masterCardId!==MEAL_MASTER)return false;
   for(const f of MEAL_FOODS)if((bag[key(f)]??0)!==(counts[p.id]?.[f]??0)||bag[roundKey(f)]!==rounds[p.id]?.[f])return false;
   if((bag[protectedKey]??0)!==(protectedBy[p.id]?1:0))return false;
 }
 return true;
}
