import {KARIYA_MASTER,isKariyaAbility} from '../ability/kariya-contract';
import {REINES_MASTER,isReinesAbility} from '../ability/reines-contract';
import {isShikiAbility} from '../ability/shiki-nanaya-contract';
import {MEAL_MASTER,MEAL_PROCUREMENT,MEAL_MENU,isMealAbility} from '../ability/shirou-meal-contract';
import {COLD_MASTER,COLD_SOURCE,COLD_REVEAL,COLD_STORE,isColdStorageAbility} from '../ability/shishigou-cold-storage';
import {ARJUNA,ARJUNA_S1,ARJUNA_S2,ARJUNA_S3,ARJUNA_BLESSED_HERO_ABILITY,ARJUNA_BLESSED_HERO_EFFECT,ARJUNA_BLESSED_HERO_TARGET,ARJUNA_PROPHECY_ABILITY,ARJUNA_PROPHECY_EFFECT,ARJUNA_JUDGMENT_ABILITY,ARJUNA_JUDGMENT_EFFECT} from '../ability/arjuna-abilities';
import {ARASH,ARASH_DEVOTION,ARASH_CLAIRVOYANCE,ARASH_DEVOTION_ABILITY,ARASH_DEVOTION_EFFECT,ARASH_CLAIRVOYANCE_COMBAT_ABILITY,ARASH_CLAIRVOYANCE_EFFECT} from '../ability/arash-stella';
import {SEI,SEI_S1,SEI_S2,SEI_S3,SEI_SPRING_WIN_ABILITY,SEI_SPRING_WIN_EFFECT,SEI_FULL_MOON_ABILITY,SEI_FULL_MOON_EFFECT,SEI_PILLOW_BOOK_ABILITY,SEI_PILLOW_BOOK_EFFECT} from '../ability/sei-shonagon-abilities';
import {isJuliusStealthDefinition,isJuliusStealthAbility} from '../ability/julius-stealth-contract';
import {isParvatiDrawAbility} from '../ability/parvati-draw';
import {isParvatiTrishulaPlay} from '../ability/parvati-trishula';
import { isEmiyaUbwBuildProfile, isEmiyaUbwResidualProfile } from '../ability/emiya-ubw';
import type { AuthoringCard, ExecutableCardDefinition, ExecutableCharacterDefinition, RuleNode } from '../ability/types';
import { KIREI_EXECUTOR, KIREI_SUPERVISOR, isKireiRoleAction } from '../ability/kirei-role';
import {ARTOIRA_REVISED_SOURCE,isArtoiraRevisedPassive} from '../ability/artoira-revised-contracts';
import { ASHWATTHAMA, ASHWATTHAMA_S1, ASHWATTHAMA_S2, ASHWATTHAMA_S3, ASHWATTHAMA_ANGER_ABILITY, ASHWATTHAMA_ANGER_EFFECT, ASHWATTHAMA_TIME_ABILITY, ASHWATTHAMA_TIME_EFFECT, ASHWATTHAMA_DUST_ABILITY, ASHWATTHAMA_DUST_EFFECT } from '../ability/ashwatthama-abilities';

export type Tactic = 'scoring'|'mana'|'draw'|'defeat'|'ambush'|'copy'|'mobility'|'growth'|'burst'|'extraAttack'
  |'waiver'|'forcedDeploy'|'attackDiscount'|'independentDraw'|'handConversion'|'protection'
  |'sealTiming'|'control'|'terrain'|'power'|'provision'|'sealRecovery'|'movementLock'
  |'training'|'deckSetup'|'attachment'|'manaSpend'|'battery'|'gemStock'|'linkedRole'|'tuning'|'startingMana'|'specialDeck'|'eightManaAttack';
export interface TacticalProfile {
  readonly id:string;
  readonly class:string;
  readonly tags:readonly Tactic[];
  readonly sources:Partial<Record<Tactic,readonly string[]>>;
}

const nodes=(value:unknown):RuleNode[]=>Array.isArray(value)
  ? value.filter((x):x is RuleNode=>!!x && typeof x==='object' && !Array.isArray(x)) : [];

const masterMechanics:ReadonlyMap<unknown,Tactic>=new Map<string,Tactic>([
  ['replace_card_in_deck','deckSetup'],['bloodlust_track_controller_mana_spend','manaSpend'],['linked_role_initialize','linkedRole'],
  ['battery_access_marker','battery'],['permanent_returned_skill_tuning','tuning'],
  ['bind_training_cover','training'],['attach_card_to_player_attack','attachment'],
  ['arm_movement_competition_suppression','control'],
]);

// Describe possible mechanics, never legal availability or guaranteed gains.
// Only follow effect lists, never costs, printed prose, or arbitrary object keys.
export function buildTacticalProfile(character:ExecutableCharacterDefinition,
  cards:Readonly<Record<string,AuthoringCard>>):TacticalProfile {
  const sources:Partial<Record<Tactic,string[]>>={};
  const mark=(tag:Tactic,id:string)=>{
    const entries=sources[tag]??=[];
    if (!entries.includes(id)) entries.push(id);
  };
  for (const key of character.cardIds) {
    const card=cards[key];
    if (!card || character.excludedCards?.some(x=>x.id===key) || card.ascensionSkill) continue;
    if (character.kind==='master' && (!('initialZone' in card) || card.initialZone!=='skill')) {
      // Off-board packages describe the starting configuration only.
      if (card.initialPlacement==='outside_game' && card.cardType==='master_skill') mark('specialDeck',key);
      continue;
    }
    if (character.kind==='servant' && card.playRequirements.some(r=>r.type==='skill_zone_mana_at_least' && r.value===8)
        && !card.abilities.some(a=>a.ruleModifiers.some(m=>m.rule==='skill_zone_mana_requirement' && m.operation==='ignore'))) {
      mark('eightManaAttack',key);
    }
    if (typeof card.cardFace.basePower==='number' && card.cardFace.basePower>=6) mark('burst',key);
    for (const ability of card.abilities) {
      const {id}=ability;
      if (character.kind==='servant') {
        if(isEmiyaUbwBuildProfile(card.id,ability))mark('handConversion',id);
        if(isEmiyaUbwResidualProfile(card.id,ability))mark('extraAttack',id);
        if(character.id===ASHWATTHAMA && card.cardType==='servant_skill' && (card as ExecutableCardDefinition).ownerId===ASHWATTHAMA &&
            ability.kind==='phase_action'&&ability.execution.mode==='automatic'&&ability.activation.phase==='action'&&
            ability.activation.requiresSourceState==='active'&&ability.effects.length===1&&Object.keys(ability.effects[0]!).length===1) {
          const effect=ability.effects[0]!.type;
          if(card.id===ASHWATTHAMA_S1&&id===ASHWATTHAMA_ANGER_ABILITY&&effect===ASHWATTHAMA_ANGER_EFFECT){mark('power',id);mark('control',id);}
          if(card.id===ASHWATTHAMA_S2&&id===ASHWATTHAMA_TIME_ABILITY&&effect===ASHWATTHAMA_TIME_EFFECT)mark('control',id);
          if(card.id===ASHWATTHAMA_S3&&id===ASHWATTHAMA_DUST_ABILITY&&effect===ASHWATTHAMA_DUST_EFFECT){
            mark('power',id);mark('control',id);
            if(card.cardFace.cost===7&&card.cardFace.basePower===10)mark('attackDiscount',card.id);
          }
        }
        if(character.id===SEI&&(card as ExecutableCardDefinition).ownerId===SEI&&ability.effects.length===1){
          const effect=ability.effects[0];
          if(card.id===SEI_S1&&id===SEI_SPRING_WIN_ABILITY&&ability.kind==='forced_trigger'&&ability.activation.trigger==='after_controller_wins_battle'&&
            effect?.type===SEI_SPRING_WIN_EFFECT&&Object.keys(effect).length===1&&!ability.cost.length&&!ability.targets.length) mark('scoring',id);
          if(card.id===SEI_S2&&id===SEI_FULL_MOON_ABILITY&&ability.kind==='phase_action'&&ability.activation.phase==='action'&&
            ability.activation.requiresSourceState==='active'&&effect?.type===SEI_FULL_MOON_EFFECT&&Object.keys(effect).length===1&&!ability.cost.length&&!ability.targets.length) mark('extraAttack',id);
          if(card.id===SEI_S3&&id===SEI_PILLOW_BOOK_ABILITY&&ability.kind==='phase_action'&&ability.activation.phase==='combat'&&
            ability.activation.requiresSourceState==='active'&&effect?.type===SEI_PILLOW_BOOK_EFFECT&&Object.keys(effect).length===1&&!ability.cost.length&&!ability.targets.length) mark('control',id);
        }
        if(character.id===ARASH&&(card as ExecutableCardDefinition).ownerId===ARASH&&ability.kind==='phase_action'&&ability.effects.length===1){
          const effect=ability.effects[0],target=ability.targets[0];
          if(card.id===ARASH_DEVOTION&&id===ARASH_DEVOTION_ABILITY&&ability.activation.phase==='preparation'&&
            effect?.type===ARASH_DEVOTION_EFFECT&&Object.keys(effect).length===1&&!ability.cost.length&&!ability.targets.length) mark('scoring',id);
          if(card.id===ARASH_CLAIRVOYANCE&&id===ARASH_CLAIRVOYANCE_COMBAT_ABILITY&&ability.activation.phase==='combat'&&
            ability.activation.requiresSourceState==='active'&&effect?.type===ARASH_CLAIRVOYANCE_EFFECT&&effect.target==='selected_basic'&&Object.keys(effect).length===2&&
            ability.targets.length===1&&target?.id==='selected_basic'&&target.type==='card_instance'&&!ability.cost.length) mark('power',id);
        }
        if(character.id===ARJUNA&&(card as ExecutableCardDefinition).ownerId===ARJUNA&&ability.kind==='phase_action'&&ability.effects.length===1){
          const effect=ability.effects[0],target=ability.targets[0];
          if(card.id===ARJUNA_S1&&id===ARJUNA_BLESSED_HERO_ABILITY&&ability.activation.phase==='action'&&
            effect?.type===ARJUNA_BLESSED_HERO_EFFECT&&effect.targetRef===ARJUNA_BLESSED_HERO_TARGET&&Object.keys(effect).length===2&&
            ability.targets.length===1&&target?.id===ARJUNA_BLESSED_HERO_TARGET&&target.type==='card_instance'&&ability.cost.length===1&&
            ability.cost[0]?.type==='pay_mana'&&ability.cost[0]?.amount===1) mark('extraAttack',id);
          if(card.id===ARJUNA_S2&&id===ARJUNA_PROPHECY_ABILITY&&ability.activation.phase==='action'&&
            ability.activation.requiresSourceState==='active'&&effect?.type===ARJUNA_PROPHECY_EFFECT&&Object.keys(effect).length===1&&
            !ability.cost.length&&!ability.targets.length) mark('defeat',id);
          if(card.id===ARJUNA_S3&&id===ARJUNA_JUDGMENT_ABILITY&&ability.activation.phase==='combat'&&
            ability.activation.requiresSourceState==='active'&&effect?.type===ARJUNA_JUDGMENT_EFFECT&&Object.keys(effect).length===1&&
            !ability.cost.length&&!ability.targets.length){mark('defeat',id);mark('control',id);}
        }
        if (character.id === 'servant.moriarty' && card.cardType === 'servant_skill' &&
            (card as ExecutableCardDefinition).ownerId === character.id && ability.execution.mode === 'automatic') {
          if (card.id === 'servant.moriarty.skill.sc-moriarty-1' && id === 'sc-moriarty-1.amplify' && ability.kind === 'passive') {
            mark('draw', id); mark('attachment', id); mark('control', id);
          }
          if (card.id === 'servant.moriarty.skill.sc-moriarty-2' && id === 'sc-moriarty-2.reckoning' &&
              ability.kind === 'phase_action' && ability.activation.phase === 'action' &&
              ability.effects.length === 1 && ability.effects[0]?.type === 'moriarty_reckoning') {
            mark('scoring', id); mark('control', id);
          }
          if (card.id === 'servant.moriarty.skill.sc-moriarty-2' && id === 'sc-moriarty-2.deception' &&
              ability.kind === 'phase_action' && ability.activation.phase === 'combat' &&
              ability.effects.length === 1 && ability.effects[0]?.type === 'moriarty_deception') {
            mark('extraAttack', id); mark('power', id);
          }
          if (card.id === 'servant.moriarty.skill.sc-moriarty-3' && id === 'sc-moriarty-3.evil-pen' &&
              ability.kind === 'phase_action' && ability.activation.phase === 'action' &&
              ability.effects.length === 1 && ability.effects[0]?.type === 'moriarty_evil_pen') {
            mark('copy', id); mark('control', id); mark('power', id);
          }
        }
        if (character.id==='servant.chloe' && card.cardType==='servant_skill' &&
            (card as ExecutableCardDefinition).ownerId===character.id && ability.kind==='phase_action' &&
            ability.execution.mode==='automatic' && ability.effects.length===1) {
          const effect=ability.effects[0]!;
          if(card.id==='servant.chloe.skill.sc-chloe-1'&&id==='sc-chloe-1.ubw-exchange'&&
             ability.activation.phase==='action'&&ability.activation.requiresSourceState==='active'&&
             effect.type==='chloe_ubw_exchange'&&effect.targetRef==='chloe_ubw_close_target'&&Object.keys(effect).length===2){
            mark('extraAttack',id);mark('handConversion',id);
          }
          if(card.id==='servant.chloe.skill.sc-chloe-2'&&id==='sc-chloe-2.projection-magic'&&
             ability.activation.phase==='action'&&ability.activation.requiresSourceState==='active'&&
             effect.type==='chloe_projection_magic'&&Object.keys(effect).length===1) mark('power',id);
          if(card.id==='servant.chloe.skill.sc-chloe-3'&&id==='sc-chloe-3.passive-play'&&
             ability.activation.phase==='action'&&
             effect.type==='chloe_passive_play'&&effect.targetRef==='chloe_passive_play_card'&&Object.keys(effect).length===2)mark('extraAttack',id);
          if(card.id==='servant.chloe.skill.sc-chloe-3'&&id==='sc-chloe-3.crane-wing'&&
             ability.activation.phase==='combat'&&ability.activation.requiresSourceState==='active'&&
             effect.type==='chloe_crane_wing'&&Object.keys(effect).length===1) mark('extraAttack',id);
        }
        if(character.id==='servant.parvati'){
          if(isParvatiDrawAbility(ability,card.id))mark('draw',id);
          if(isParvatiTrishulaPlay(ability,card.id))mark('extraAttack',id);
          const effect=ability.effects[0],target=ability.targets[0];
          if(card.id==='servant.parvati.skill.sc-parvati-2'&&id==='sc-parvati-2.imaginary-around'&&ability.kind==='phase_action'&&
            ability.activation.phase==='action'&&ability.activation.requiresSourceState==='active'&&ability.effects.length===1&&effect?.type==='parvati_imaginary_around'&&
            effect.target==='parvati-discard-basics'&&Object.keys(effect).length===2&&ability.targets.length===1&&target?.id==='parvati-discard-basics'&&target.type==='card_instance'&&
            (target.count as RuleNode)?.min===3&&(target.count as RuleNode)?.max===3&&!ability.cost.length){mark('power',id);mark('mobility',id);}
          if(card.id==='servant.parvati.skill.sc-parvati-1'&&id==='sc-parvati-1.elimination-boost'&&ability.kind==='phase_action'&&
            ability.activation.phase==='action'&&ability.effects.length===1&&effect?.type==='parvati_ashes_of_kama_boost'&&Object.keys(effect).length===1&&
            ability.conditions.length===1&&ability.conditions[0]?.type==='parvati_at_elimination_risk'&&!ability.targets.length&&!ability.cost.length)mark('power',id);
        }
        if(character.id==='servant.lionking'){
          if(key==='servant.lionking.skill.sc-lionking-1'&&id==='sc-lionking-1.blessing-of-world-end'&&
              ability.kind==='phase_action'&&ability.activation.phase==='advance'&&ability.effects.length===1&&ability.effects[0]?.type==='lionking_blessing_of_world_end'){
            mark('mana',id);mark('power',id);
          }
          if(key==='servant.lionking.skill.sc-lionking-2'&&id==='sc-lionking-2.riding'&&ability.kind==='phase_action'&&
              ability.activation.phase==='action'&&ability.effects.length===1&&ability.effects[0]?.type==='play_selected_cards'&&ability.targets.some(t=>t.id==='riding_cards'))
            mark('extraAttack',id);
          if(key==='servant.lionking.skill.sc-lionking-3'&&id==='sc-lionking-3.rhongomyniad-victory'&&ability.kind==='forced_trigger'&&
              ability.activation.trigger==='after_controller_wins_battle'&&ability.effects.length===1&&ability.effects[0]?.type==='lionking_remove_battlefield_events')
            mark('scoring',id);
        }
      }
      if (character.kind==='master') {
        if (id.startsWith('command-spell.')) continue;
        if(character.id===KARIYA_MASTER&&isKariyaAbility(ability,key)){
          if(id==='kariya.worm')mark('mana',id);
          if(id==='kariya.nemesis')mark('scoring',id);
          if(id==='kariya.collapse'||id==='kariya.reactor'||id==='kariya.reactor-join')mark('power',id);
          if(id==='kariya.reactor-move')mark('mobility',id);
        }
        if(character.id==='master.shiki-nanaya'&&isShikiAbility(ability,key)){
          if(id==='shiki.demon-hunter.opening')mark('deckSetup',id);
          if(id==='shiki.mystic-eyes.capture')mark('control',id);
          if(id==='shiki.flash-sheath.impulse'||id==='shiki.flash-step.spider')mark('extraAttack',id);
          if(id==='shiki.flash-sheath.division')mark('defeat',id);
          if(id==='shiki.flash-step.water'){mark('mobility',id);mark('power',id);}
          if(id==='shiki.kagetsu.stock')mark('provision',id);
          if(id==='shiki.kagetsu.draw-play'){mark('draw',id);mark('extraAttack',id);}
        }
        if(character.id===REINES_MASTER&&isReinesAbility(ability,key)){
          if(id==='reines.alchemist')mark('provision',id);
          if(id==='reines.slash')mark('extraAttack',id);
          if(id==='reines.hand-power'||id==='reines.confession'||id==='reines.boiling-blood')mark('power',id);
          if(id==='reines.hand-mana')mark('mana',id);
          if(id==='reines.reverse-step'||id==='reines.hand-step')mark('mobility',id);
          if(id==='reines.devil-steal')mark('scoring',id);
        }
        if(character.id===MEAL_MASTER&&(card as ExecutableCardDefinition).ownerId===MEAL_MASTER&&isMealAbility(ability,key)){
          if(id===MEAL_PROCUREMENT){mark('terrain',id);mark('provision',id);}
          if(id===MEAL_MENU){mark('mana',id);mark('power',id);mark('protection',id);}
        }
        if (character.id==='master.julius' && isJuliusStealthDefinition(card as ExecutableCardDefinition) && isJuliusStealthAbility(ability,key)) mark('forcedDeploy',id);
        // Native two-faces mechanics describe possible actions, not the live role,
        // current legality, or any private information granted to the player.
        if (key===KIREI_SUPERVISOR||key===KIREI_EXECUTOR) {
          const native=card as ExecutableCardDefinition;
          if(character.id==='master.kirei'&&native.ownerId===character.id&&native.id===key&&
              native.playTiming.mode==='ability_only'&&native.playKind==='ability_only'&&isKireiRoleAction(ability,key)) {
            if(key===KIREI_SUPERVISOR) mark('mobility',id);
            else {
              const effect=ability.effects[0]!, modifier=effect.modifier as RuleNode;
              if(modifier.operation==='add'&&Object.keys(effect).length===2&&Object.keys(modifier).length===6&&
                 Object.keys(modifier.scope as RuleNode).length===1)mark('power',id);
            }
          }
          continue;
        }

        if(character.id===COLD_MASTER&&key===COLD_SOURCE&&(card as ExecutableCardDefinition).ownerId===COLD_MASTER&&isColdStorageAbility(ability,key)){
          if(id===COLD_REVEAL){mark('mobility',id);mark('terrain',id);mark('extraAttack',id);mark('power',id);}
          else if(id===COLD_STORE)mark('control',id);
        }
        if (key===ARTOIRA_REVISED_SOURCE && isArtoiraRevisedPassive(ability)) mark('power',id);
        for (const m of ability.ruleModifiers) {
          const scope=m.scope as RuleNode|undefined;
          if (m.rule==='command_spell_phase') mark('sealTiming',id);
          if (m.rule==='deployment.requirement' && m.operation==='require') mark('forcedDeploy',id);
          // Descriptive tags for typed controller mechanics, never a guarantee of legal activation.
          if (scope?.subject==='controller' && scope.object==='attack_card' && scope.cardType==='basic_attack' &&
              m.rule==='attack.openingNativeBasicSpecialPower' && m.operation==='add' &&
              typeof m.value==='number' && m.value>0) mark('power',id);
          if (scope?.subject==='controller' && !scope.object && m.rule==='attack.basicConversion' &&
              m.operation==='set' && m.value===true) mark('handConversion',id);
          if (scope?.subject!=='controller' || scope.object) continue;
          if (m.rule==='skill_zone_mana_requirement' && m.operation==='ignore') mark('waiver',id);
          if (m.rule==='opponent_ability_effects' && m.operation==='ignore') mark('protection',id);
          if (m.rule==='card.manaCost' && m.operation==='add' && m.value===-1 &&
              nodes(scope.constraints).some(c=>c.type==='is_attack')) mark('attackDiscount',id);
        }
      }
      const visit=(effects:RuleNode[])=>{
        for (const e of effects) {
          const self=[e.player,e.owner,e.target,e.targetRef].every(x=>x===undefined||x==='controller'||x==='self');
          if (e.type==='branch') {
            for (const branch of nodes(e.branches)) visit(nodes(branch.then ?? branch.else));
          }
          if (character.kind==='master' && e.type) {
            const modifier=e.modifier as RuleNode|undefined;
            if (e.type==='create_modifier' && modifier?.type==='power_bonus' && modifier.operation==='add' &&
                modifier.aggregate==='total' && (modifier.scope as RuleNode)?.subject==='controller' &&
                typeof modifier.amount==='number' && modifier.amount>0) mark('power',id);
            const mechanic=masterMechanics.get(e.type);
            if (mechanic) mark(mechanic,id);
            if (e.type==='record_master_directive' && e.directive==='rin_native_opening_gem_stock') mark('gemStock',id);
            if (e.type==='create_modifier' && (e.modifier as RuleNode)?.type==='terrain_bonus') mark('terrain',id);
            if (e.type==='create_card' && (e.to as RuleNode)?.zone==='deck') mark('deckSetup',id);
            if (self && e.type==='set_mana' && ability.activation.trigger==='game_start') mark('startingMana',id);
            if (e.type==='install_rule_override') {
              if (self && e.rule==='extra_attack_play_allowance_if_mana_at_least') mark('extraAttack',id);
              if (self && e.rule==='lock_controller_movement_in_own_action_and_combat') mark('movementLock',id);
            }
            if (self && e.type==='adjust_mana' && (e.amount as RuleNode)?.var==='discarded_cards' &&
                effects.some(x=>x.type==='move_all_remaining' && x.from==='hand' && x.resultVar==='discarded_cards')) mark('handConversion',id);
            if (self && e.type==='adjust_command_seals' && typeof e.amount==='number' && e.amount>0) mark('sealRecovery',id);
            if (e.type==='draw_from_independent_deck'||e.type==='definition_side_deck_mana_draw_rule') mark('independentDraw',id);
            if (e.type==='provision_skill_cards'||e.type==='provision_definition_skill') mark('provision',id);
            if (e.type==='inspect_target_hand_optional_return_one_to_owner_deck'||e.type==='battle_wither_apply_to_winners') mark('control',id);
            if (e.type==='persistent_location_terrain_replace_increment'||e.type==='unclaimed_battlefield_terrain_bonus') mark('terrain',id);
            if (e.type==='soul_drag_power_bonus'||e.type==='vessel_cycle_double_paid_active_definition_power') mark('power',id);
            if (e.type==='multi_presence_mirror_move') mark('mobility',id);
          }
          if (self && typeof e.amount==='number' && e.amount>0) {
            if (e.type==='adjust_victory_points') mark('scoring',id);
            if (e.type==='adjust_mana') mark('mana',id);
          }
          if (self && e.type==='draw_cards' && typeof e.count==='number' && e.count>0) mark('draw',id);
          if (self && e.type==='move_player') mark('mobility',id);
          if (e.type==='apply_defeat_status' && ability.targets.some(t=>t.id===e.targetRef &&
              t.type==='player' && typeof t.selector==='string' && /opponent|players_at_same_battlefield/.test(t.selector))) mark('defeat',id);
          if (e.type==='defeat_highest_power_opponents') mark('ambush',id);
          if (e.type==='copy_temporary_attack') mark('copy',id);
          if (e.type==='claim_unowned_wheel') mark('growth',id);
          if (e.type==='create_temporary_attack' && self) mark('extraAttack',id);
        }
      };
      visit(ability.effects);
    }
  }
  return {id:character.id,class:character.class??(character.kind==='master'?'Master':'Servant'),tags:Object.keys(sources) as Tactic[],sources};
}
