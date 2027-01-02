import type {AuthoringAbility} from './types';

/** Static printed-marker contract: deliberately no runtime value imports. */
export const RANI='master.rani';
export const RANI_ASTROLOGY=RANI+'.skill.s1';
export const RANI_SURVIVAL=RANI+'.skill.s2';
export const RANI_FIRST=RANI+'.skill.s3';
export const RANI_RESEARCH=RANI+'.skill.ascension';
export const RANI_MARKER='rani_native';
const operations:Record<string,string>={[RANI_ASTROLOGY]:'astrology',[RANI_SURVIVAL]:'survival',[RANI_FIRST]:'first-elimination',[RANI_RESEARCH]:'research'};
export function isRaniNativeMarker(a:AuthoringAbility|undefined,definitionId:string):boolean {
 const operation=operations[definitionId],trigger=operation==='research'?'after_master_ascension_unlocked':'while_active';
 if(!a||!operation||a.id!=='rani.'+operation||a.kind!==(operation==='research'?'forced_trigger':'passive')||
   Object.keys(a.activation).length!==1||a.activation.trigger!==trigger||a.execution.mode!=='automatic'||a.execution.allowedOperations.length!==0||
   a.conditions.length||a.targets.length||a.cost.length||a.creates.length||a.ruleModifiers.length||a.bindings?.length||
   Object.keys(a.lifecycle).length||Object.keys(a.limit).length||Object.keys(a.visibility).length||
   !Object.keys(a.responseWindow).every(k=>k==='order'&&a.responseWindow.order==='turn_order'||k==='passBehavior'&&a.responseWindow.passBehavior==='decline_this_window'))return false;
 const effect=a.effects[0];return a.effects.length===1&&!!effect&&Object.keys(effect).length===2&&effect.type===RANI_MARKER&&effect.operation===operation;
}
