import {effectiveCardDefinition} from './temporary-attacks';
import type { GameState } from '../schema/game';
import { getEffectiveCardAttributes } from "./card-instance-state";
import { cardMatchesSourceAttribute } from './color-token';
import type { EffectContext, RuleNode } from './types';
const obj=(v:unknown):RuleNode=>v && typeof v==='object'&&!Array.isArray(v)?v as RuleNode:{};
const exact=(v:unknown,keys:string[])=>Object.keys(obj(v)).sort().join(',')===keys.slice().sort().join(',');
const empty=(v:unknown)=>Array.isArray(v)&&v.length===0;
const isText=(v:unknown)=>typeof v==='string'&&v.length>0;
// Lower only the original phase/cost/effect envelopes. Host and malformed input stay unmodified.
export function lowerWorkshopBattery(a:RuleNode):void {
 const e=obj(Array.isArray(a.effects)&&a.effects.length===1?a.effects[0]:null), activation=obj(a.activation);
 if(obj(a.execution).mode!=='automatic' || !empty(a.conditions)||!empty(a.ruleModifiers)||!empty(a.creates)||
    !exact(a.limit,[])||!exact(a.lifecycle,[])||!exact(a.visibility,[])||
    !exact(a.responseWindow,['order','passBehavior'])||obj(a.responseWindow).order!=='turn_order'||obj(a.responseWindow).passBehavior!=='decline_this_window'||
    !isText(e.sharedUsageKey)||e.workshopLocationId!=='magic_workshop')return;
 if(e.type==='definition_variant_battery_access_rule'&&exact(e,['type','batteryDefinitionId','sharedUsageKey','workshopLocationId'])&&isText(e.batteryDefinitionId)&&a.kind==='passive'&&exact(activation,['trigger'])&&activation.trigger==='while_active'&&empty(a.targets)&&empty(a.cost)){
  a.effects=[{type:'battery_access_marker',target:e.batteryDefinitionId,key:e.sharedUsageKey}];return;
 }
 if(a.kind!=='phase_action'||!exact(activation,['phase','opens'])||activation.phase!=='advance'||activation.opens!=='controller_action_window'||
    !isText(e.accessProviderDefinitionId)||!isText(e.enhancedProviderDefinitionId)||e.enhancedPowerBonus!==2||e.enhancedAttribute!=='魔术')return;
 const common=['type','sharedUsageKey','workshopLocationId','accessProviderDefinitionId','enhancedProviderDefinitionId','enhancedAttribute','enhancedPowerBonus'];
 const gate={type:'battery_workshop_available',source:e.accessProviderDefinitionId,key:e.sharedUsageKey};
 const success={type:'battery_commit_use',key:e.sharedUsageKey,source:e.enhancedProviderDefinitionId};
 if(e.type==='definition_variant_battery_recharge'&&exact(e,[...common,'vpTargetId','manaBase','manaPerVp'])&&e.manaBase===1&&e.manaPerVp===2&&e.vpTargetId==='vp_spend'&&empty(a.cost)){
  const t=obj(Array.isArray(a.targets)&&a.targets.length===1?a.targets[0]:null),o=obj(Array.isArray(t.options)&&t.options.length===1?t.options[0]:null);
  if(!exact(t,['type','id','count','options'])||t.type!=='choice'||t.id!==e.vpTargetId||!exact(t.count,['min','max'])||obj(t.count).min!==1||obj(t.count).max!==1||!exact(o,['id','label'])||o.id!=='dynamic'||o.label!=='X')return;
  a.targets=[];a.conditions=[gate];a.cost=[{type:'pay_victory_points',amount:{var:'X'}}];
  a.effects=[{type:'adjust_mana',player:'controller',amount:{op:'add',args:[{op:'multiply',args:[2,{var:'X'}]},1]}},success];
 }else if(e.type==='definition_variant_battery_ignore_defeat_round'&&exact(e,common)&&empty(a.targets)&&Array.isArray(a.cost)&&a.cost.length===1&&exact(a.cost[0],['type','amount'])&&obj(a.cost[0]).type==='pay_mana'&&obj(a.cost[0]).amount===2){
  a.conditions=[gate];a.effects=[{...success,value:'ignore_defeat'}];
 }
}
export function workshopBatteryAvailable(s:GameState,sourceId:string,pid:string,gate:RuleNode):boolean{
 const r=s.abilityRuntime,src=s.cards.find(c=>c.instanceId===sourceId),p=s.players.find(p=>p.id===pid);
 return !!r&&!!src&&src.ownerPlayerId===pid&&src.controllerPlayerId===pid&&src.zone==='skill'&&!r.cardState[sourceId]?.faceDown&&p?.status==='active'&&p.locationId==='magic_workshop'&&
 !r.abilityUsage[`definition-variant-battery:${sourceId}:${gate.key}:round:${s.round.roundNumber}`]&&s.cards.some(c=>c.ownerPlayerId===pid&&c.controllerPlayerId===pid&&c.definitionId===gate.source&&
 ['skill','field','attack_area'].includes(c.zone)&&!r.cardState[c.instanceId]?.faceDown&&r.pack.cards[c.definitionId]?.abilities.some(ab=>ab.execution.mode==='automatic'&&ab.effects.some(e=>e.type==='battery_access_marker'&&e.target===src.definitionId&&e.key===gate.key)));
}

const thunderEffects=['definition_variant_battery_overload','definition_variant_activation_lock','definition_variant_ascension_stock'];
const specs=[['strength','力量'],['agility','迅捷'],['magic','魔术'],['special','特殊'],['typeless','无属性']] as const;
export const isThunderNode=(n:RuleNode)=>thunderEffects.includes(String(n.type));
export function exactThunder(a:RuleNode):boolean {
 const e=obj(Array.isArray(a.effects)&&a.effects.length===1?a.effects[0]:null), act=obj(a.activation);
 if(!isThunderNode(e)||obj(a.execution).mode!=='automatic'||!empty(a.conditions)||!empty(a.cost)||!empty(a.creates)||!empty(a.ruleModifiers)||!exact(a.lifecycle,[])||!exact(a.limit,[])||!exact(a.visibility,[]))return false;
 if(!Array.isArray(e.variants)||e.variants.length!==5||!e.variants.every((v,i)=>{
  const n=obj(v);return exact(n,['id','attribute','excludeDefinitionIds','excludeCardTypes'])&&n.id===specs[i]![0]&&n.attribute===specs[i]![1]&&JSON.stringify(n.excludeDefinitionIds)===JSON.stringify(i===3?['basic.luck']:[])&&JSON.stringify(n.excludeCardTypes)===JSON.stringify(i===4?['command_spell']:[]);
 }))return false;
 if(e.type===thunderEffects[1])return exact(e,['type','variants'])&&a.kind==='passive'&&exact(act,['trigger'])&&act.trigger==='while_active'&&empty(a.targets);
 if(!isText(e.variantDefinitionId))return false;
 if(e.type===thunderEffects[2])return exact(e,['type','variantDefinitionId','variants'])&&a.kind==='forced_trigger'&&exact(act,['trigger'])&&act.trigger==='after_master_ascension_unlocked'&&empty(a.targets);
 const t=obj(Array.isArray(a.targets)&&a.targets.length===1?a.targets[0]:null);
 return exact(e,['type','workshopLocationId','sharedUsageKey','accessProviderDefinitionId','enhancedProviderDefinitionId','enhancedAttribute','enhancedPowerBonus','variantDefinitionId','variantTargetId','variants'])&&e.workshopLocationId==='magic_workshop'&&isText(e.sharedUsageKey)&&isText(e.accessProviderDefinitionId)&&isText(e.enhancedProviderDefinitionId)&&e.enhancedAttribute==='魔术'&&e.enhancedPowerBonus===2&&e.variantTargetId==='definition_variant'&&a.kind==='phase_action'&&exact(act,['phase','opens'])&&act.phase==='combat'&&act.opens==='controller_combat_action_window'&&exact(t,['id','type','count','options'])&&t.id===e.variantTargetId&&t.type==='choice'&&exact(t.count,['min','max'])&&obj(t.count).min===1&&obj(t.count).max===1&&Array.isArray(t.options)&&t.options.length===5&&t.options.every((o,i)=>exact(o,['id','label'])&&obj(o).id===specs[i]![0]&&isText(obj(o).label));
}
const owned=(s:GameState,pid:string,id:unknown)=>s.cards.some(c=>c.definitionId===id&&c.ownerPlayerId===pid&&c.controllerPlayerId===pid&&['skill','field','attack_area'].includes(c.zone)&&!s.abilityRuntime?.cardState[c.instanceId]?.faceDown);
export function availableThunder(s:GameState,ctx:EffectContext,e:RuleNode):string[]{
 const r=s.abilityRuntime;
 if(!r||s.round.activePhase!=='battle'||owned(s,ctx.controllerId,e.enhancedProviderDefinitionId)||!workshopBatteryAvailable(s,ctx.sourceCardId,ctx.controllerId,{key:e.sharedUsageKey,source:e.accessProviderDefinitionId})||
 !r.pack.cards[String(e.variantDefinitionId)]?.abilities.some(a=>exactThunder(a as unknown as RuleNode)&&a.effects[0]?.type===thunderEffects[1]))return [];
 return specs.map(([id])=>id).filter(id=>!Object.values(r.definitionSkillVariants??{}).some(v=>v.controllerId===ctx.controllerId&&v.definitionId===e.variantDefinitionId&&v.variantId===id));
}
export function grantThunder(s:GameState,ctx:EffectContext,e:RuleNode,id:string,hidden:boolean):void{
 const r=s.abilityRuntime!,def=String(e.variantDefinitionId),spec=specs.find(x=>x[0]===id);
 if(!spec||!r.pack.cards[def])throw Error('Unknown thunder variant');
 const records=r.definitionSkillVariants??={}, old=Object.entries(records).find(([,v])=>v.controllerId===ctx.controllerId&&v.definitionId===def&&v.variantId===id);
 if(old){const p=s.cards.find(c=>c.instanceId===old[0]);if(!p||hidden)throw Error('Duplicate or missing thunder');
 if(p.zone==='skill'){r.cardState[p.instanceId]!.faceDown=false;p.visibility={scope:'owner_only',ownerPlayerId:ctx.controllerId};}return;}
 const physical='definition-variant:'+ctx.controllerId+':'+def+':'+id;
 if(s.cards.some(c=>c.instanceId===physical))throw Error('Thunder instance collision');
 s.cards.push({instanceId:physical,definitionId:def,ownerPlayerId:ctx.controllerId,controllerPlayerId:ctx.controllerId,zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:ctx.controllerId},generatedBy:ctx.sourceCardId});
 r.cardState[physical]={active:false,faceDown:hidden,playedRound:s.round.roundNumber};
 records[physical]={controllerId:ctx.controllerId,definitionId:def,variantId:id,attribute:spec[1],sourceCardId:ctx.sourceCardId,sourceAbilityId:ctx.abilityId,createdRound:s.round.roundNumber};
}
export function validThunder(s:GameState):boolean{
 const r=s.abilityRuntime;if(!r)return true;
 const seen=new Set<string>();
 for(const [id,v] of Object.entries(r.definitionSkillVariants??{})){
  const c=s.cards.find(c=>c.instanceId===id),src=s.cards.find(c=>c.instanceId===v.sourceCardId),ab=src&&r.pack.cards[src.definitionId]?.abilities.find(a=>a.id===v.sourceAbilityId);
  const canonical='definition-variant:'+v.controllerId+':'+v.definitionId+':'+v.variantId;
  if(id!==canonical||seen.has(canonical)||!c||!src||!ab||!exactThunder(ab as unknown as RuleNode)||ab.effects[0]?.variantDefinitionId!==v.definitionId||!specs.some(([i,attr])=>i===v.variantId&&attr===v.attribute)||c.definitionId!==v.definitionId||c.generatedBy!==src.instanceId||c.ownerPlayerId!==v.controllerId||src.ownerPlayerId!==v.controllerId||!r.cardState[id]||!Number.isSafeInteger(v.createdRound)||v.createdRound<1||v.createdRound>s.round.roundNumber)return false;
  seen.add(canonical);
 }
 return !s.cards.some(c=>c.instanceId.startsWith('definition-variant:')&&!seen.has(c.instanceId));
}
export function thunderBlocks(s:GameState,srcId:string):boolean{
 const r=s.abilityRuntime,src=s.cards.find(c=>c.instanceId===srcId);if(!r||!src)return false;
 const target=s.players.find(p=>p.id===src.controllerPlayerId&&p.status==='active');if(!target?.locationId)return false;
 const attrs=getEffectiveCardAttributes(s,srcId),def=r.cardState[srcId]?.basicAttackConversion?effectiveCardDefinition(s,srcId):r.pack.cards[src.definitionId];
 return Object.entries(r.definitionSkillVariants??{}).some(([id,v])=>{
 const c=s.cards.find(c=>c.instanceId===id);return c?.zone==='attack_area'&&r.cardState[id]?.active&&!r.cardState[id]?.faceDown&&
 s.players.some(p=>p.id===c.controllerPlayerId&&p.status==='active'&&p.locationId===target.locationId)&&
 (v.variantId==='typeless'?attrs.length===0&&def?.cardType!=='command_spell':cardMatchesSourceAttribute(s,id,attrs,v.attribute)&&(v.variantId!=='special'||def?.id!=='basic.luck'));
 });
}
