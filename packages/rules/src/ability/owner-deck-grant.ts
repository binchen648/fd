import type { AuthoringAbility, ExecutableCardDefinition, ExecutableCharacterDefinition, RuleNode } from './types';
import { isRedSkillCard } from './skill-copy-stance';

/** A direct owner phase action with exactly these ordinary rewards and one
 * registered, non-initial master deck entity. It does not change the setup
 * creation route or authorize arbitrary effects on the target. */
export function sameOwnerDeckGrantValue(a:unknown,b:unknown):boolean {
  if (a===b) return true;
  if (!a || !b || typeof a!=='object' || typeof b!=='object' || Array.isArray(a)!==Array.isArray(b)) return false;
  const l=a as Record<string,unknown>, r=b as Record<string,unknown>;
  return Object.keys(l).length===Object.keys(r).length &&
    Object.keys(l).every(k=>Object.prototype.hasOwnProperty.call(r,k)&&sameOwnerDeckGrantValue(l[k],r[k]));
}
const prefix:RuleNode[]=[
  {type:'adjust_victory_points',amount:1},
  {type:'adjust_mana',amount:1},
  {type:'create_modifier',modifier:{type:'power_bonus',operation:'add',aggregate:'total',amount:2,duration:'this_round',scope:{subject:'controller'}}},
  {type:'draw_cards',count:1},
];
export function acceptedOwnerDeckGrant(a:AuthoringAbility,source:ExecutableCardDefinition|undefined,cards:Record<string,ExecutableCardDefinition>):boolean {
  if (a.effects.length!==5 || a.effects[4]?.type!=='create_card') return false;
  const id=a.effects[4]?.cardId;
  const target=typeof id==='string'?cards[id]:undefined;
  if (!source || !source.ownerId?.startsWith('master.') || source.cardType==='command_spell' ||
      source.mode!=='automatic' || source.playKind==='attack' || source.playKind==='support' || source.destinationZone!=='field' || source.initialZone!=='skill' ||
      !target || target.ownerId!==source.ownerId || target.cardType!=='master_deck_card' ||
      target.initialZone!==undefined || target.mode!=='automatic' || target.playKind!=='attack' ||
      target.destinationZone!=='attack_area' || target.id===source.id) return false;
  // Check the complete compiled/printed structural envelope, not a runtime eligibility guess.
  if (!sameOwnerDeckGrantValue({cardType:source.cardType,playKind:source.playKind,mode:source.playTiming.mode},
      {cardType:'master_skill',playKind:'ability_only',mode:'ability_only'}) || isRedSkillCard(source)) return false;
  return a.kind==='phase_action' && a.execution.mode==='automatic' && a.execution.allowedOperations.length===0 && a.sourceEligibility===undefined &&
    sameOwnerDeckGrantValue(a.responseWindow,{order:'turn_order',passBehavior:'decline_this_window'}) &&
    sameOwnerDeckGrantValue(a.activation,{phase:'action',opens:'controller_action_window'}) &&
    !a.conditions.length && !a.targets.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length &&
    !a.bindings?.length && !Object.keys(a.limit).length && !Object.keys(a.lifecycle).length &&
    !Object.keys(a.visibility).length &&
    sameOwnerDeckGrantValue(a.effects,[...prefix,{type:'create_card',cardId:id,count:1,to:{zone:'deck'},then:[{type:'shuffle_deck',owner:'controller'}]}]);
}
/** Match the compiled owner archive's declared target of this specific grant.
 * Other master deck creation (for example a game-start stock) is not claimed. */
export function registeredOwnerDeckGrantTarget(
  id:string,cards:Record<string,ExecutableCardDefinition>,
  characters:Record<string,ExecutableCharacterDefinition>|undefined,
):boolean {
  const target=cards[id],owner=target?.ownerId;
  if (!owner || target.cardType!=='master_deck_card') return false;
  const master=characters?.[owner];
  return master?.kind==='master' && master.cardIds.includes(id) &&
    master.cardIds.some(sourceId=>cards[sourceId]?.abilities.some(a=>
      a.effects[4]?.cardId===id && acceptedOwnerDeckGrant(a,cards[sourceId],cards)));
}
