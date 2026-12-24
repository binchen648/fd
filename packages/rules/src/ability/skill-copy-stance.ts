import type { AuthoringAbility, AuthoringCard, RuleNode } from './types';

export const SKILL_COPY_CARD = 'servant.benkei.skill.sc-benkei-3';
export const SKILL_COPY = 'sc-benkei-3.copy-skill';
export const SKILL_COPY_EFFECT = 'copy_just_used_skill_with_replacement';
export const USE_STANCE_CARD = 'servant.benkei.skill.sc-benkei-2';
export const USE_STANCE = 'sc-benkei-2.use-category-stance';
export const USE_STANCE_EFFECT = 'forbid_chosen_opponent_use_category';
export const USE_CATEGORY_RULE = 'opponent_use_category';
export const STANCE_OPTIONS = [
  {id:'seal', label:'令咒'}, {id:'np', label:'宝具'}, {id:'copy', label:'由【颉颃胜负】复制的技能'},
] as const;
export type UseCategory = typeof STANCE_OPTIONS[number]['id'];
export const COPY_ACTIVATION_PREFIX = 'copied-skill.';
export const isSkillCopyId=(id:string)=>/^skill-copy-[1-9]\d*$/.test(id);
export function isUseCategory(value:unknown):value is UseCategory {
  return STANCE_OPTIONS.some(option=>option.id===value);
}
export function validSharedSkillNode(cardId:string,a:AuthoringAbility,e:RuleNode):boolean {
  const noOtherNodes=(value:unknown)=>value===undefined || Array.isArray(value)&&value.length===0;
  if (Object.keys(e).length!==1 || a.execution?.mode!=='automatic' || !a.activation ||
      a.effects?.length!==1 || ![a.targets,a.cost,a.ruleModifiers,a.creates,a.conditions].every(noOtherNodes)) return false;
  if (e.type===SKILL_COPY_EFFECT) return cardId===SKILL_COPY_CARD && a.id===SKILL_COPY && a.kind==='passive' &&
    a.activation.trigger==='while_active' && Object.keys(a.activation).length===1;
  return e.type===USE_STANCE_EFFECT && cardId===USE_STANCE_CARD && a.id===USE_STANCE && a.kind==='phase_action' &&
    a.activation.phase==='action' && a.activation.opens==='controller_action_window' &&
    a.activation.requiresSourceState==='active' && Object.keys(a.activation).length===3;
}

export const SKILL_COPY_CREATED = 'copied_phase_skill_created';
export const copyUsageKey=(id:string)=>'copied-skill-activation:'+id;
export const copyPlayKey=(id:string)=>'copied-skill-play:'+id;
/** Matches physical red-back SKILL cards (all servant skills and non-ability_only master skill cards), excluding master card innate ability_only skills. */
export function isRedSkillCard(card: AuthoringCard | undefined):card is AuthoringCard {
  return !!card && (card.cardType==='servant_skill' ||
    (card.cardType==='master_skill' && card.playTiming?.mode!=='ability_only'));
}
export function isCopyableSkill(card: AuthoringCard | undefined):card is AuthoringCard {
  return isRedSkillCard(card) && card.mode==='automatic' && card.id!==SKILL_COPY_CARD;
}
export function copiedSkillDefinition(original: AuthoringCard, instanceId:string):AuthoringCard {
  const phaseModes = new Map<string,boolean>();
  for (const printed of original.abilities) {
    if (printed.kind!=='phase_action' && printed.kind!=='passive') continue;
    const phase=String(printed.activation.phase??'');
    const opens=phase==='combat'?'controller_combat_action_window':'controller_action_window';
    if (!['preparation','advance','action','combat'].includes(phase) ||
        (printed.kind!=='passive'||printed.activation.opens) && printed.activation.opens!==opens) continue;
    const requiresActive=printed.activation.requiresSourceState==='active';
    phaseModes.set(phase, (phaseModes.get(phase)??true) && requiresActive);
  }
  const labels:Record<string,string>={preparation:'准备阶段',advance:'前哨阶段',action:'行动阶段',combat:'战斗阶段'};
  const abilities:AuthoringAbility[]=[...phaseModes].map(([phase,active])=>({
    id:COPY_ACTIVATION_PREFIX+phase,kind:'phase_action',printedClause:labels[phase]+'：+3合计威力',
    activation:{phase,opens:phase==='combat'?'controller_combat_action_window':'controller_action_window',
      ...(active?{requiresSourceState:'active'}:{})},
    conditions:[],targets:[],cost:[],effects:[],creates:[],responseWindow:{},visibility:{},limit:{type:'per_game',scope:'this_card',uses:1},
    ruleModifiers:[{rule:'battle.totalPower',operation:'add',scope:{subject:'controller'},value:3}],
    lifecycle:{duration:'this_round'},execution:{mode:'automatic',allowedOperations:[]},
  }));
  return {id:instanceId,name:'复制 · '+original.name,cardType:original.cardType,cardFace:original.cardFace,
    mode:'automatic',playTiming:original.playTiming,playRequirements:[],abilities};
}
