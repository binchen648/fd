import type { AuthoringCard, RuleNode } from './types';
const n = (v: unknown): RuleNode => v && typeof v === 'object' && !Array.isArray(v) ? v as RuleNode : {};
const list = (v: unknown): RuleNode[] => Array.isArray(v) ? v.map(n) : [];
function exact(a: unknown, b: unknown): boolean {
  if (Array.isArray(b)) return Array.isArray(a) && a.length === b.length && a.every((v,i) => exact(v,b[i]));
  if (b && typeof b === 'object') return Object.keys(n(a)).length === Object.keys(n(b)).length && Object.keys(n(b)).every(k => exact(n(a)[k],n(b)[k]));
  return a === b;
}
export function isAcceptedBattlefieldPlacement(effect: RuleNode): boolean {
  return exact(Object.keys(effect).sort(), ['placement','target','to','type']) && effect.type === 'move_card' &&
    typeof effect.target === 'string' && exact(effect.to,{zone:'field',owner:'controller'}) &&
    exact(effect.placement,{kind:'battlefield_effect',location:'controller.location',effectsFrom:'card_definition',emitPlayEvents:false});
}
const NETHERWORLD_CARD = 'servant.ereshkigal.skill.sc-ereshkigal-2';
const NETHERWORLD_DECLARATION = 'sc-ereshkigal-2.self-exempt';
export const NETHERWORLD_RETURN = 'sc-ereshkigal-2.return-to-skill-zone';
const netherworldDeclarationCondition = (abilityId: unknown) => ({type:'source_phase_ability_used_this_round',abilityId});

// The published legacy definition had a split printed clause, not a separate
// unconditional return. Admit only that exact native executable shape; do not
// alter its serialized definition or identity, or revive the older passive shape.
function legacyNetherworldIdentity(card: AuthoringCard | RuleNode, abilities: RuleNode[]): boolean {
  const d = n(card);
  return d.id===NETHERWORLD_CARD && d.ownerId==='servant.ereshkigal' && d.initialZone==='skill' &&
    d.destinationZone==='field' && exact(d.playTiming,{mode:'ability_only'}) &&
    exact(d.playRequirements,[]) && exact(d.cardFace,{typeLabel:'特殊',attributes:['特殊'],cost:0,basePower:0}) &&
    exact(abilities.map(a=>a.id),['sc-ereshkigal-2.netherworld-protection','sc-ereshkigal-2.gain-mana-on-deploy',NETHERWORLD_DECLARATION,NETHERWORLD_RETURN]) &&
    abilities.every(a=>exact(a.execution,{mode:'automatic',allowedOperations:['adjust-mana','adjust-victory-points','move-card','create-status','skip-ability']}) &&
      exact(a.responseWindow,{order:'turn_order',passBehavior:'decline_this_window'}) &&
      ['conditions','targets','cost','creates'].every(k=>exact(a[k],[])) && ['visibility','limit'].every(k=>exact(a[k],{}))) &&
    // The old declaration object is the historical content witness. Its split
    // clause is bytes of that witness, not a label-based source eligibility rule.
    // The current declaration with the condition deleted must remain rejected.
    exact(abilities[2],{
      id:NETHERWORLD_DECLARATION,kind:'phase_action',printedClause:'被动/行动阶段：埃列什基伽勒不受【冥界佑护】的影响。',
      activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},
      conditions:[],targets:[],effects:[],cost:[],creates:[],
      ruleModifiers:[{id:'self_exempt_from_netherworld',printedClause:'埃列什基伽勒不受【冥界佑护】的影响。',
        operation:'ignore',rule:'netherworld_protection',scope:{subject:'controller'}}],
      lifecycle:{duration:'this_round'},responseWindow:{order:'turn_order',passBehavior:'decline_this_window'},
      limit:{},visibility:{},execution:{mode:'automatic',allowedOperations:['adjust-mana','adjust-victory-points','move-card','create-status','skip-ability']},
    }) && abilities[3]?.printedClause==='战斗阶段结束后将此牌放还于技能区。';
}
/** Closed set of supported field consumers, never replay arbitrary card abilities. */
export function supportsNetherworldPlacement(card: AuthoringCard | RuleNode | undefined): boolean {
  if (!card || card.cardType !== 'servant_skill') return false;
  const abilities = list(card.abilities);
  if (abilities.length !== 4 || abilities.some(a => n(a.execution).mode !== 'automatic' ||
      ['targets','cost','creates'].some(k => list(a[k]).length) ||
      ['visibility','limit'].some(k => Object.keys(n(a[k])).length) ||
      (Object.keys(n(a.responseWindow)).length !== 0 && !exact(a.responseWindow,{order:'turn_order',passBehavior:'decline_this_window'})))) return false;
  const reversal = abilities.find(a => a.kind === 'residual');
  const deploy = abilities.find(a => n(a.activation).trigger === 'after_player_deployed_to_battlefield');
  const exemption = abilities.find(a => list(a.ruleModifiers).some(m=>m.rule==='netherworld_protection'));
  const cleanup = abilities.find(a => n(a.activation).trigger === 'after_battle_ended');
  return !!reversal && !!deploy && !!exemption && !!cleanup &&
    [reversal, deploy, exemption].every(a => !list(a.conditions).length) &&
    (exact(list(cleanup.conditions), [netherworldDeclarationCondition(exemption.id)]) || legacyNetherworldIdentity(card, abilities)) &&
    exact(reversal.activation,{trigger:'on_card_played',opens:'immediate'}) &&
    exact(reversal.lifecycle,{starts:'immediate',duration:'while_card_active',cleanup:'remain_active'}) && !list(reversal.ruleModifiers).length &&
    exact(reversal.effects,[{type:'reverse_situation_and_event_power_modifiers',scope:'players_at_this_battlefield'}]) &&
    deploy.kind === 'forced_trigger' && exact(deploy.activation,{trigger:'after_player_deployed_to_battlefield'}) &&
    !Object.keys(n(deploy.lifecycle)).length && !list(deploy.ruleModifiers).length &&
    exact(deploy.effects,[{type:'adjust_mana',player:'controller',amount:1}]) &&
    !list(exemption.effects).length &&
    exemption.kind==='phase_action' && exact(exemption.activation,{phase:'action',opens:'controller_action_window',requiresSourceState:'active'}) &&
    exact(exemption.lifecycle,{duration:'this_round'}) &&
    list(exemption.ruleModifiers).length === 1 && (() => {
      const m = list(exemption.ruleModifiers)[0]!;
      return m.operation === 'ignore' && m.rule === 'netherworld_protection' && exact(m.scope,{subject:'controller'}) &&
        Object.keys(m).every(k => ['id','printedClause','operation','rule','scope'].includes(k));
    })() && cleanup.kind === 'forced_trigger' && exact(cleanup.activation,{phase:'combat',trigger:'after_battle_ended'}) &&
    !Object.keys(n(cleanup.lifecycle)).length && !list(cleanup.ruleModifiers).length &&
    exact(cleanup.effects,[{type:'move_card',target:'this_card',to:{zone:'skill',owner:'controller'}}]);
}

/** Effective return condition for the exact old signed definition only. */
export function legacyNetherworldReturnCondition(card: AuthoringCard | RuleNode | undefined): RuleNode | undefined {
  if (!card || !legacyNetherworldIdentity(card,list(card.abilities)) || !supportsNetherworldPlacement(card)) return;
  return netherworldDeclarationCondition(NETHERWORLD_DECLARATION);
}
/** Location-anchored passive aura / movement-lock placement (e.g., Ozymandias S1). */
export function supportsAnchoredLocationPlacement(card: AuthoringCard | RuleNode | undefined): boolean {
  if (!card || card.cardType !== 'servant_skill') return false;
  const abilities = list(card.abilities);
  if (!abilities.length || abilities.some(a => n(a.execution).mode !== 'automatic')) return false;
  const placeActions = abilities.filter(a => a.kind === 'phase_action' && list(a.effects).length === 1 && isAcceptedBattlefieldPlacement(list(a.effects)[0]!));
  if (placeActions.length !== 1) return false;
  const others = abilities.filter(a => a !== placeActions[0]);
  return others.length > 0 && others.every(a => {
    if (a.kind === 'declaration_reveal') return true;
    if (a.kind !== 'passive' || n(a.activation).trigger !== 'while_active' || list(a.effects).length || list(a.creates).length) return false;
    const mods = list(a.ruleModifiers);
    return mods.length > 0 && mods.every(m =>
      (m.rule === 'card.manaCost' && m.operation === 'add') ||
      (m.rule === 'enter_or_leave_current_battlefield' && m.operation === 'forbid' && exact(m.scope, { subject: 'opponents_at_placed_location' })));
  });
}

export function supportsBattlefieldPlacement(card: AuthoringCard | RuleNode | undefined): boolean {
  return supportsNetherworldPlacement(card) || supportsAnchoredLocationPlacement(card);
}
