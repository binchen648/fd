import type { AuthoringAbility, ExecutableCardDefinition } from './types';
import { exactKeys, hasDefaultResponse, isInnateMasterAbilityDefinition } from './native-master-contracts';

export const TOKIOMI_MASTER='master.tokiomi';
export const TOKIOMI_TEACHER=TOKIOMI_MASTER+'.skill.teacher';
export const TOKIOMI_TEACHER_ABILITY='tokiomi.teacher.tools';
export const PUBLIC_TOOL='public_tool_v1';
export const TOKIOMI_TOOLS=['silver-sword','grimoire','gem','mana-meter'] as const;
export type TokiomiTool=typeof TOKIOMI_TOOLS[number];
export type TokiomiOperation=TokiomiTool|'provision';
export const toolDefinitionId=(tool:TokiomiTool)=>TOKIOMI_MASTER+'.tool.'+tool;
export const toolAbilityId=(tool:TokiomiTool)=>'tokiomi.tool.'+tool+'.use';
export const toolInstanceId=(owner:string,tool:TokiomiTool)=>'public-tokiomi:'+owner+':'+toolDefinitionId(tool);
export function publicToolKind(value:unknown):TokiomiTool|undefined {
  return TOKIOMI_TOOLS.find(tool=>value===tool);
}
export function publicToolAbilityKind(id:string):TokiomiTool|undefined {
  return TOKIOMI_TOOLS.find(tool=>id===toolAbilityId(tool));
}
export function isPublicToolCandidate(a:AuthoringAbility):boolean {
  return a.id===TOKIOMI_TEACHER_ABILITY || !!publicToolAbilityKind(a.id) || [...a.effects,...a.creates].some(e=>e.type===PUBLIC_TOOL);
}
export function publicToolOperation(a:AuthoringAbility,sourceDefinitionId:string):TokiomiOperation|undefined {
  const operation=a.effects[0]?.operation;
  if(a.effects.length!==1 || a.effects[0]?.type!==PUBLIC_TOOL || !exactKeys(a.effects[0],['type','operation']) ||
      a.sourceEligibility!==undefined || a.execution.mode!=='automatic' || a.execution.allowedOperations.length ||
      a.cost.length || a.targets.length || a.conditions.length || a.creates.length || a.ruleModifiers.length || a.bindings?.length ||
      ![a.limit,a.lifecycle,a.visibility].every(meta=>exactKeys(meta,[])) || !hasDefaultResponse(a)) return;
  if(operation==='provision') return a.id===TOKIOMI_TEACHER_ABILITY && sourceDefinitionId===TOKIOMI_TEACHER &&
      a.kind==='forced_trigger' && a.activation.trigger==='game_start' && exactKeys(a.activation,['trigger']) ? 'provision':undefined;
  const tool=publicToolKind(operation);
  return tool && a.id===toolAbilityId(tool) && sourceDefinitionId===toolDefinitionId(tool) && a.kind==='phase_action' &&
      a.activation.phase==='action' && a.activation.opens==='controller_action_window' && exactKeys(a.activation,['phase','opens']) ? tool:undefined;
}
/** Static authoring shape only; actual runtime eligibility is checked using the active source policy. */
export function publicToolDefinition(def:ExecutableCardDefinition|undefined,operation:TokiomiOperation):boolean {
  return !!def && isInnateMasterAbilityDefinition(def) && def.ownerId===TOKIOMI_MASTER && def.abilities.length===1 &&
      publicToolOperation(def.abilities[0]!,def.id)===operation &&
      (operation==='provision' ? def.initialZone==='skill' : def.initialPlacement==='outside_game' && def.initialZone===undefined);
}
export function completePublicToolDefinitions(cards:Record<string,ExecutableCardDefinition>):boolean {
  return publicToolDefinition(cards[TOKIOMI_TEACHER],'provision') && TOKIOMI_TOOLS.every(tool=>publicToolDefinition(cards[toolDefinitionId(tool)],tool));
}
