import type { GameState } from '../schema/game';
import { actualSealUsedThisRound } from './actual-seal-use';
import type { AuthoringAbility } from './types';

export const RIN = 'master.rin';
export const RIN_GEM_RULE = RIN + '.skill.s1';
export const RIN_SEAL_RULE = RIN + '.skill.s1a';
export const RIN_GEM = RIN + '.skill.gem';
export const RIN_GANDR = RIN + '.skill.gandr';
export const RIN_ASCENSION = RIN + '.skill.ascension';
export const RIN_SETUP = 'rin.gems.opening-stock';
export const RIN_PENALTY = 'rin.seal.first-round-missed';
export const RIN_MANA_PENALTY = 'rin.seal.mana-loss-after-combat';
export const RIN_SETUP_DIRECTIVE = 'rin_native_opening_gem_stock';
export const RIN_PENALTY_DIRECTIVE = 'rin_native_first_round_seal_missed';
export const RIN_MANA_PENALTY_DIRECTIVE = 'rin_native_seal_mana_loss_after_combat';
export const RIN_ASCENSION_AURA = 'rin.ascension.power-aura';
export const RIN_ASCENSION_GAIN_SPENT = 'rin.ascension.gain-spent-mana';
export const RIN_ASCENSION_REMOVE = 'rin.ascension.remove-after-battle';
export const RIN_ASCENSION_AURA_EFFECT = 'rin_ascension_magic_and_gandr_power';
export const RIN_ASCENSION_GAIN_SPENT_EFFECT = 'rin_ascension_gain_all_spent_mana';
export const RIN_ASCENSION_REMOVE_EFFECT = 'rin_ascension_remove_after_battle';

export function rinOpeningDirective(x: unknown): boolean {
  return x===RIN_SETUP_DIRECTIVE || x===RIN_PENALTY_DIRECTIVE || x===RIN_MANA_PENALTY_DIRECTIVE;
}

export function isRinOpeningAbility(rootId: string, cardId: string, a: AuthoringAbility): boolean {
  const setup=a.id===RIN_SETUP;
  const manaPenalty=a.id===RIN_MANA_PENALTY;
  if (rootId!==RIN || (setup ? cardId!==RIN_GEM_RULE : cardId!==RIN_SEAL_RULE || (!manaPenalty && a.id!==RIN_PENALTY))) return false;
  const [effect]=a.effects;
  const expectedTrigger = setup ? 'game_start' : manaPenalty ? 'after_battle_ended' : 'round_end';
  const expectedDirective = setup ? RIN_SETUP_DIRECTIVE : manaPenalty ? RIN_MANA_PENALTY_DIRECTIVE : RIN_PENALTY_DIRECTIVE;
  return a.kind==='forced_trigger' && Object.keys(a.activation).length===1 &&
    a.activation.trigger===expectedTrigger && a.conditions.length===0 && a.effects.length===1 &&
    effect?.type==='record_master_directive' && effect.directive===expectedDirective &&
    Object.keys(effect).length===2 && !a.targets.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length &&
    !a.bindings?.length && !Object.keys(a.lifecycle).length && !Object.keys(a.limit).length && !Object.keys(a.visibility).length &&
    a.execution.mode==='automatic' && !a.execution.allowedOperations.length &&
    Object.entries(a.responseWindow).every(([k,v])=>(k==='order'&&v==='turn_order')||(k==='passBehavior'&&v==='decline_this_window'));
}

function emptyAscensionMeta(a: AuthoringAbility, sourcePhase?: string): boolean {
  const [condition] = a.conditions;
  const conditionsMatch = sourcePhase === undefined ? !a.conditions.length :
    a.conditions.length === 1 && condition?.type === 'source_phase_ability_used_this_round' &&
    condition.abilityId === sourcePhase && Object.keys(condition).length === 2;
  return conditionsMatch && !a.targets.length && !a.cost.length && !a.creates.length &&
    !a.ruleModifiers.length && !a.bindings?.length &&
    [a.lifecycle, a.visibility].every(value => Object.keys(value).length === 0) &&
    Object.entries(a.responseWindow).every(([key, value]) =>
      (key === 'order' && value === 'turn_order') || (key === 'passBehavior' && value === 'decline_this_window')) &&
    a.execution.mode === 'automatic' && !a.execution.allowedOperations.length;
}

export function isRinAscensionAura(a: AuthoringAbility): boolean {
  const [effect] = a.effects;
  return a.id === RIN_ASCENSION_AURA && a.kind === 'passive' &&
    a.activation.trigger === 'while_active' && Object.keys(a.activation).length === 1 &&
    a.effects.length === 1 && effect?.type === RIN_ASCENSION_AURA_EFFECT && Object.keys(effect).length === 1 &&
    Object.keys(a.limit).length === 0 && emptyAscensionMeta(a);
}

export function isRinAscensionGainSpent(a: AuthoringAbility): boolean {
  const [effect] = a.effects;
  return a.id === RIN_ASCENSION_GAIN_SPENT && a.kind === 'phase_action' &&
    a.activation.phase === 'action' && a.activation.opens === 'controller_action_window' &&
    a.activation.requiresSourceState === 'active' &&
    Object.keys(a.activation).length === 3 &&
    a.effects.length === 1 && effect?.type === RIN_ASCENSION_GAIN_SPENT_EFFECT && Object.keys(effect).length === 1 &&
    a.limit.type === 'per_round' && a.limit.scope === 'this_card' && a.limit.uses === 1 && Object.keys(a.limit).length === 3 &&
    emptyAscensionMeta(a);
}

export function isRinAscensionRemove(a: AuthoringAbility): boolean {
  const [effect] = a.effects;
  return a.id === RIN_ASCENSION_REMOVE && a.kind === 'forced_trigger' &&
    a.activation.trigger === 'after_battle_ended' && Object.keys(a.activation).length === 1 &&
    a.effects.length === 1 && effect?.type === RIN_ASCENSION_REMOVE_EFFECT && Object.keys(effect).length === 1 &&
    Object.keys(a.limit).length === 0 && emptyAscensionMeta(a, RIN_ASCENSION_GAIN_SPENT);
}

export function rinOpeningSource(s:GameState, playerId:string, sourceId:string, a:AuthoringAbility) {
  const r=s.abilityRuntime;
  const source=s.cards.find(c=>c.instanceId===sourceId);
  const player=s.players.find(p=>p.id===playerId && p.masterCardId===RIN && p.status==='active');
  if (!r || r.preventEffects || !source || !player || source.zone!=='skill' ||
      source.ownerPlayerId!==playerId || source.controllerPlayerId!==playerId || source.generatedBy ||
      sourceId!==playerId+'-'+source.definitionId) return;
  const definition=r.pack.cards[source.definitionId];
  if (!definition || !('ownerId' in definition) || definition.ownerId!==RIN ||
      !isRinOpeningAbility(RIN,source.definitionId,a)) return;
  return player;
}

/** A seal loss, even when the counter decreases, isn't a spell use. */
export function rinSealPenaltyDue(s:GameState, playerId:string) {
  return s.round.roundNumber===1 && !actualSealUsedThisRound(s,playerId) &&
    ((s.players.find(p=>p.id===playerId) as {commandSpells?:number} | undefined)?.commandSpells ?? 0)>0;
}

