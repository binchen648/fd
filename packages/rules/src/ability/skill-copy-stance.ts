import { isArashStellaDefinition } from './arash-stella';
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
/** A physical copy's first real use consumes its one admission, not its abilities. */
export const copyPhysicalUseRoundKey=(id:string)=>'copied-skill-physical-use-round:'+id;
export const copySettledPowerKey=(id:string,abilityId:string,actor:string,invocation:string)=>
  'copied-skill-settled-power:'+JSON.stringify([id,abilityId,actor,invocation]);
export const COPY_SETTLED_POWER_PREFIX='copied-skill-settled-power:';
export const COPY_PHYSICAL_USE_PREFIX='copied-skill-physical-use-round:';
export const COPY_PRINTED_PROFILE_ABILITY='benkei-copied-printed-profile';
export const COPY_PRINTED_PROFILE_TARGET='benkei-copied-printed-profile-choice';
export const COPY_PRINTED_PROFILE_OFFER='copied_skill_profile_offered';
export const COPY_PRINTED_PROFILE_COMMITTED='copied_skill_profile_committed';
export const copyPrintedProfileKey=(id:string)=>'copied-skill-profile:'+id;
export const copyPrintedProfileOfferKey=(id:string)=>'copied-skill-profile-offer:'+id;
type CopyPrintedOption={id:string;label:string;abilityIds:readonly string[]};
type CopyPrintedProfileSpec={originalId:string;options:readonly CopyPrintedOption[]};
const ROBIN_COPY_PROFILE:CopyPrintedProfileSpec={
  originalId:'servant.robin.skill.sc-robin-2',
  options:[
    {id:'action-only',label:'行动阶段：+3合计威力',abilityIds:['copied-skill.action']},
    {id:'action-and-combat',label:'行动阶段：+3合计威力；战斗阶段：+3合计威力',abilityIds:['copied-skill.action','copied-skill.combat']},
  ],
};
const SCATHACH_COPY_PROFILE:CopyPrintedProfileSpec={
  originalId:'servant.scathach.skill.sc-scathach-1',
  options:[
    {id:'combat-magic',label:'第一项·战斗阶段：+3合计威力',abilityIds:['copied-skill.combat']},
    {id:'action-movement',label:'第二项·行动阶段：+3合计威力',abilityIds:['copied-skill.action']},
    {id:'combat-higher-tied',label:'第三项·战斗阶段：+3合计威力',abilityIds:['copied-skill.combat.2']},
  ],
};
function matchesNativeChoice(original:AuthoringCard,abilityId:string,ids:readonly string[]):boolean {
  const choice=original.abilities.find(a=>a.id===abilityId);
  return !!choice&&choice.kind==='forced_trigger'&&choice.activation.trigger==='on_card_played'&&
    choice.targets.some(t=>{
      const options=t.options;
      return t.type==='choice'&&Array.isArray(options)&&
        options.length===ids.length&&ids.every((id,i)=>options[i]?.id===id);
    });
}
function nativeProfilePhase(original:AuthoringCard,id:string,phase:string):AuthoringAbility|undefined {
  return original.abilities.find(a=>a.id===id&&a.kind==='phase_action'&&a.activation.phase===phase);
}
/** Exact compiled printed alternatives. The nested terminal handlers are never copied. */
export function copiedPrintedProfileSpec(original:AuthoringCard):CopyPrintedProfileSpec|undefined {
  if(original.id===ROBIN_COPY_PROFILE.originalId){
    const action=nativeProfilePhase(original,'sc-robin-2.action','action');
    const combat=nativeProfilePhase(original,'sc-robin-2.declare','combat');
    const choice=original.abilities.find(a=>a.id==='sc-robin-2.choose-profile');
    if(action&&combat&&choice?.printedClause===action.printedClause&&action.printedClause===combat.printedClause&&
      matchesNativeChoice(original,'sc-robin-2.choose-profile',['move','terrain']))return ROBIN_COPY_PROFILE;
  }else if(original.id===SCATHACH_COPY_PROFILE.originalId){
    const magic=nativeProfilePhase(original,'sc-scathach-1.magic-mode','combat');
    const move=nativeProfilePhase(original,'sc-scathach-1.movement-mode','action');
    const defeat=nativeProfilePhase(original,'sc-scathach-1.defeat-higher-tied','combat');
    if(magic&&move&&defeat&&new Set([magic.printedClause,move.printedClause,defeat.printedClause]).size===3&&
       original.abilities.indexOf(magic)<original.abilities.indexOf(defeat)&&
       matchesNativeChoice(original,'sc-scathach-1.choose-mode',['mode_1','mode_2','mode_3']))return SCATHACH_COPY_PROFILE;
  }
  return undefined;
}
export function copiedPrintedProfileOption(original:AuthoringCard,value:unknown):CopyPrintedOption|undefined {
  return copiedPrintedProfileSpec(original)?.options.find(option=>option.id===value);
}
export function copiedPrintedProfileIndex(original:AuthoringCard,value:unknown):number {
  return (copiedPrintedProfileSpec(original)?.options.findIndex(option=>option.id===value)??-1)+1;
}
/** Matches physical red-back SKILL cards (all servant skills and non-ability_only master skill cards), excluding master card innate ability_only skills. */
export function isRedSkillCard(card: AuthoringCard | undefined):card is AuthoringCard {
  return !!card && (card.cardType==='servant_skill' ||
    (card.cardType==='master_skill' && card.playTiming?.mode!=='ability_only'));
}
/** Shared physical whole-card eligibility; individual copy effects retain their
 * own role-specific exclusions and execution contracts. */
export function isWholeCardCopyDefinition(card: AuthoringCard | undefined):card is AuthoringCard {
  return isRedSkillCard(card) && card.mode==='automatic' && !isArashStellaDefinition(card.id);
}
export function isCopyableSkill(card: AuthoringCard | undefined):card is AuthoringCard {
  return isWholeCardCopyDefinition(card) && card.id!==SKILL_COPY_CARD;
}
export function copiedSkillDefinition(original: AuthoringCard, instanceId:string):AuthoringCard {
  const phaseClauses = new Map<string,{phase:string;active:boolean}>();
  const liBaji=original.id==='servant.lishuwen.skill.sc-lishuwen-2'
    ? original.abilities.find(a=>a.id==='sc-lishuwen-2.baji'&&a.activation.phase==='action'):undefined;
  for (const printed of original.abilities) {
    if (printed.kind!=='phase_action' && printed.kind!=='passive') continue;
    const phase=String(printed.activation.phase??'');
    const opens=phase==='combat'?'controller_combat_action_window':'controller_action_window';
    if (!['preparation','advance','action','combat'].includes(phase) ||
        (printed.kind!=='passive'||printed.activation.opens) && printed.activation.opens!==opens) continue;
    // Li Shuwen's two Jin handlers implement subordinate effects of one
    // printed Ba Ji action clause, not separate printed phase activations.
    if(liBaji&&printed.printedClause===liBaji.printedClause&&
       ['sc-lishuwen-2.set-jin','sc-lishuwen-2.release-jin'].includes(printed.id))continue;
    // Sitonai's "reversal: and gain mana" is an alternate implementation of
    // the same printed action, not a second standalone activation. A physical
    // Benkei copy cannot acquire this donor's native reversal identity.
    if(original.id==='servant.sitonai.skill.sc-sitonai-2'&&printed.id==='sc-sitonai-2.freeze-mana-gain'&&
       printed.conditions.some(c=>c.type==='source_reversed'&&c.negated!==true))continue;
    const key=JSON.stringify([phase,printed.printedClause]);
    const requiresActive=printed.activation.requiresSourceState==='active';
    const existing=phaseClauses.get(key);
    phaseClauses.set(key,{phase,active:(existing?.active??true)&&requiresActive});
  }
  const labels:Record<string,string>={preparation:'准备阶段',advance:'前哨阶段',action:'行动阶段',combat:'战斗阶段'};
  const counts=new Map<string,number>();
  const profile=copiedPrintedProfileSpec(original);
  const abilities:AuthoringAbility[]=[...phaseClauses.values()].map(({phase,active})=>{
    const count=(counts.get(phase)??0)+1;counts.set(phase,count);
    const id=COPY_ACTIVATION_PREFIX+phase+(count===1?'':'.'+count);
    const choices=profile?.options.filter(option=>option.abilityIds.includes(id));
    const selectedLabel=choices&&choices.length<profile!.options.length
      ? '（仅选择第'+choices.map(option=>profile!.options.indexOf(option)+1).join('或')+'项时）':'';
    return {
      id,kind:'phase_action',
      printedClause:labels[phase]+'：+3合计威力'+selectedLabel,
      activation:{phase,opens:phase==='combat'?'controller_combat_action_window':'controller_action_window',
        ...(active?{requiresSourceState:'active'}:{})},
      conditions:[],targets:[],cost:[],effects:[],creates:[],responseWindow:{},visibility:{},limit:{},
      ruleModifiers:[{rule:'battle.totalPower',operation:'add',scope:{subject:'controller'},value:3}],
      lifecycle:{duration:'this_round'},execution:{mode:'automatic',allowedOperations:[]},
    };
  });
  if(profile)abilities.unshift({
    id:COPY_PRINTED_PROFILE_ABILITY,kind:'forced_trigger',
    printedClause:'打出时选择一项：'+profile.options.map(o=>o.label).join('；或')+'。',
    activation:{trigger:'on_card_played',requiresSourceState:'active'},
    conditions:[],targets:[{id:COPY_PRINTED_PROFILE_TARGET,type:'choice',count:{min:1,max:1},options:profile.options.map(({id,label})=>({id,label}))}],
    cost:[],effects:[],creates:[],responseWindow:{},visibility:{},limit:{},ruleModifiers:[],lifecycle:{},
    execution:{mode:'automatic',allowedOperations:[]},
  });
  // A new physical skill-zone attack has the ordinary possession requirement.
  // Copy only its printed face and replacement abilities, not the original
  // card's special play permission. The common gate handles other zones and
  // independent controller exceptions at play/confirmation time.
  // Compiled definitions expose the canonical play classification. Older
  // unclassified packs still fail closed for any actual red-skill play; the
  // requirement is consumed by the play gate, never by phase activation.
  const playRequirements: RuleNode[] = isRedSkillCard(original) &&
    (!('playKind' in original) || original.playKind === 'attack')
    ? [{type:'skill_zone_mana_at_least',value:8}] : [];
  return {id:instanceId,name:'复制 · '+original.name,cardType:original.cardType,cardFace:original.cardFace,
    mode:'automatic',playTiming:original.playTiming,playRequirements,abilities,
    ...('playKind' in original && original.playKind==='attack' && 'destinationZone' in original && original.destinationZone==='attack_area'
      ? {playKind:'attack' as const,destinationZone:'attack_area' as const}: {})};
}
