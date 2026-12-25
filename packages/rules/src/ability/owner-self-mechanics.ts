import { hasNativeSkillSourceEligibility } from './native-skill-source-policy';
import type { AuthoringAbility, ExecutableCardDefinition, RuleNode } from './types';
import type { CardInstance } from '../schema/card';
import type { GameState } from '../schema/game';

// This is public knowledge about a physical skill face in the skill zone. It
// does not activate/flip cards, grant authority, or identify dark attacks.
function trueNameSkillPublicationKey(card: CardInstance): string {
  return 'true-name-skill-public:' + JSON.stringify([card.instanceId,card.definitionId]);
}

export function isOwnedNativeSkillSlot(state: GameState, card: CardInstance, qualification: 'publication'|'identity' = 'publication'): boolean {
  const r=state.abilityRuntime;
  if (!r || card.zone!=='skill' || card.ownerPlayerId!==card.controllerPlayerId ||
      (r.cardState[card.instanceId]?.faceDown===true && qualification==='publication')) return false;
  const owner = state.players.find(p=>p.id===card.ownerPlayerId);
  const servant = owner && r.pack.characters?.[owner.servantCardId];
  const def = r.pack.cards[card.definitionId] as ExecutableCardDefinition | undefined;
  if (!servant || servant.kind!=='servant' || !servant.cardIds.includes(card.definitionId) ||
      def?.cardType!=='servant_skill' || def.ownerId!==servant.id || def.initialZone!=='skill') return false;
  if (card.instanceId===owner!.id+'-'+card.definitionId && !card.generatedBy) return true;
  return !!card.generatedBy && /^servant-replace-skill-[1-9][0-9]*$/.test(card.instanceId) &&
    r.events.some(e=>e.type==='servant_replaced' && e.playerId===owner!.id && e.sourceCardId===card.generatedBy);
}

/** Identity alone says nothing about public inspection, attack activation or
 * a stage prohibition. It remains true when Olcott flips the original slot. */
export function isOwnedNativeSkillIdentity(state: GameState, card: CardInstance): boolean {
  return isOwnedNativeSkillSlot(state,card,'identity');
}

/** The explicitly declared master policy may use its own original dealt skill
 * slot even when physically flipped. Created/trained/outside-game slots need
 * their separate producer evidence; neither borrowed cards nor command spells
 * inherit this qualification. */
export function isOwnedNativeMasterPolicySlot(state:GameState,card:CardInstance,ability:AuthoringAbility):boolean {
  const r=state.abilityRuntime;
  if (!r || card.zone!=='skill' || card.ownerPlayerId!==card.controllerPlayerId || card.generatedBy ||
      r.cardState[card.instanceId]?.temporaryAttack) return false;
  const owner=state.players.find(p=>p.id===card.ownerPlayerId && p.status==='active');
  const master=owner&&r.pack.characters?.[owner.masterCardId];
  const def=r.pack.cards[card.definitionId] as ExecutableCardDefinition|undefined;
  return !!owner && master?.kind==='master' && master.cardIds.includes(card.definitionId) &&
    def?.ownerId===master.id && def.cardType===`${master.kind}_skill` && def.initialZone==='skill' &&
    def.initialPlacement!=='outside_game' && card.instanceId===owner.id+'-'+def.id &&
    hasNativeSkillSourceEligibility(def,ability,r.pack.schemaVersion==='fd-executable-card-pack-v1');
}

/** Called only after a true-name gateway has actually published the servant. */
export function publishTrueNameSkillSlots(state: GameState, playerId: string): void {
  const r = state.abilityRuntime;
  if (!r?.revealedServants.includes(playerId)) return;
  for (const card of state.cards) {
    if (card.ownerPlayerId!==playerId || !isOwnedNativeSkillSlot(state,card)) continue;
    ((r.structuredPlayerFlagsByPlayer ??= {})[playerId] ??= {})[trueNameSkillPublicationKey(card)]=1;
  }
}

export function isPublishedTrueNameSkillSlot(state: GameState, card: CardInstance): boolean {
  return card.zone==='skill' &&
    state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[card.ownerPlayerId]?.[trueNameSkillPublicationKey(card)]===1 &&
    isOwnedNativeSkillSlot(state,card);
}

export const REVEAL_HAND_ROUND_POWER_EFFECT = 'reveal_hand_and_add_round_power_by_base_power';
export const SOURCE_PLAY_VP_LOSS = 'lose_victory_points_equal_source_play_count';
export const TEMPORARY_SERVANT_CONCEALMENT = 'hide_servant_true_name_until_round_end';
export const SAME_LOCATION_ABILITY_IMMUNITY = 'other_player_ability_effect';

const concealmentRound = '__fd_servant_concealment_round';
const previouslyRevealed = '__fd_servant_concealment_reveal_prior';
const concealmentAllowsReveal = '__fd_servant_concealment_allows_reveal';
type ConcealmentRevealPolicy = 'block' | 'allow';

/** A bare hide is permanent; the exact printed duration opts into temporary hiding. */
export function classifyServantTrueNameHide(effect: RuleNode): 'permanent' | 'until_round_end' | undefined {
  if (effect.type !== 'hide_servant_true_name') return undefined;
  if (Object.keys(effect).length === 1) return 'permanent';
  if (Object.keys(effect).length === 2 && effect.duration === 'until_round_end') return 'until_round_end';
  return undefined;
}
export function containsInvalidServantTrueNameHide(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsInvalidServantTrueNameHide);
  if (!value || typeof value !== 'object') return false;
  const node = value as RuleNode;
  if (node.type === 'hide_servant_true_name') return !classifyServantTrueNameHide(node);
  return Object.values(node).some(containsInvalidServantTrueNameHide);
}

function closedEnvelope(ability: AuthoringAbility): boolean {
  return ability.conditions.length === 0 && ability.targets.length === 0 && ability.cost.length === 0 &&
    ability.creates.length === 0 && !ability.bindings?.length && Object.keys(ability.visibility).length === 0 &&
    ability.execution.mode === 'automatic' && ability.execution.allowedOperations.length === 0 &&
    ability.responseWindow.order === 'turn_order' && ability.responseWindow.passBehavior === 'decline_this_window' &&
    Object.keys(ability.responseWindow).length === 2;
}

export function hasTemporaryServantConcealment(state: GameState, playerId: string): boolean {
  return state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[playerId]?.[concealmentRound] === state.round.roundNumber;
}

/** Special concealment that also forbids true-name release (including legacy saves). */
export function blocksServantRevealByConcealment(state: GameState, playerId: string): boolean {
  return hasTemporaryServantConcealment(state, playerId) &&
    state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[playerId]?.[concealmentAllowsReveal] !== 1;
}

export function concealServantForRound(state: GameState, playerId: string, revealPolicy: ConcealmentRevealPolicy = 'block'): void {
  const r = state.abilityRuntime!;
  const flags = ((r.structuredPlayerFlagsByPlayer ??= {})[playerId] ??= {});
  const alreadyConcealed = hasTemporaryServantConcealment(state, playerId);
  if (!alreadyConcealed) {
    flags[previouslyRevealed] = Number(r.revealedServants.includes(playerId));
    if (revealPolicy === 'allow') flags[concealmentAllowsReveal] = 1;
    else delete flags[concealmentAllowsReveal];
  } else if (revealPolicy === 'block') {
    // Preserve the original public state; never weaken an existing blocking concealment.
    delete flags[concealmentAllowsReveal];
  }
  flags[concealmentRound] = state.round.roundNumber;
  r.revealedServants = r.revealedServants.filter(id => id !== playerId);
}

/** A legal release ends ordinary temporary hiding; blocking concealment cannot reach this commit. */
export function completeServantRevealThroughConcealment(state: GameState, playerId: string): void {
  if (!hasTemporaryServantConcealment(state, playerId) || blocksServantRevealByConcealment(state, playerId)) return;
  const flags = state.abilityRuntime!.structuredPlayerFlagsByPlayer![playerId]!;
  delete flags[concealmentRound];
  delete flags[previouslyRevealed];
  delete flags[concealmentAllowsReveal];
}

export function clearTemporaryServantConcealmentPrior(state: GameState, playerId: string): void {
  const flags = state.abilityRuntime?.structuredPlayerFlagsByPlayer?.[playerId];
  if (!flags) return;
  delete flags[previouslyRevealed];
}

export function expireTemporaryServantConcealment(state: GameState): void {
  const r = state.abilityRuntime;
  if (!r) return;
  for (const [playerId, flags] of Object.entries(r.structuredPlayerFlagsByPlayer ?? {})) {
    if (flags[concealmentRound] === undefined) continue;
    if (flags[previouslyRevealed] === 1 && !r.revealedServants.includes(playerId)) r.revealedServants.push(playerId);
    delete flags[concealmentRound];
    delete flags[previouslyRevealed];
    delete flags[concealmentAllowsReveal];
  }
}

export function isSourcePlayVpLossAbility(ability: AuthoringAbility): boolean {
  return closedEnvelope(ability) && ability.ruleModifiers.length === 0 && Object.keys(ability.lifecycle).length === 0 &&
    Object.keys(ability.limit).length === 0 && Object.keys(ability.activation).length === 2 &&
    ability.kind === 'forced_trigger' && ability.activation.trigger === 'on_card_played' &&
    ability.activation.requiresSourceState === 'active' && ability.effects.length === 1 &&
    ability.effects[0]?.type === SOURCE_PLAY_VP_LOSS && Object.keys(ability.effects[0]).length === 1;
}

export function isSameLocationAbilityImmunity(modifier: RuleNode): boolean {
  const scope = modifier.scope as RuleNode | undefined;
  return modifier.operation === 'ignore' && modifier.rule === SAME_LOCATION_ABILITY_IMMUNITY &&
    Object.keys(modifier).length === 3 && !!scope && Object.keys(scope).length === 2 &&
    scope.subject === 'controller' && scope.sourcePlayers === 'same_location_opponents';
}

export function isTemporaryConcealmentAbility(ability: AuthoringAbility): boolean {
  return closedEnvelope(ability) && Object.keys(ability.activation).length === 3 &&
    Object.keys(ability.lifecycle).length === 1 && Object.keys(ability.limit).length === 3 &&
    ability.kind === 'phase_action' && ability.activation.phase === 'action' &&
    ability.activation.opens === 'controller_action_window' && ability.activation.requiresSourceState === 'active' &&
    ability.effects.length === 1 && ability.effects[0]?.type === TEMPORARY_SERVANT_CONCEALMENT &&
    Object.keys(ability.effects[0]).length === 1 && ability.ruleModifiers.length === 1 &&
    isSameLocationAbilityImmunity(ability.ruleModifiers[0]!) && ability.lifecycle.duration === 'this_round' &&
    ability.limit.type === 'per_round' && ability.limit.uses === 1 && ability.limit.scope === 'this_card';
}

export function isRevealHandRoundPowerEffect(effect: RuleNode): boolean {
  return effect.type === REVEAL_HAND_ROUND_POWER_EFFECT &&
    effect.minBasePower === 4 && effect.perCard === 2 && effect.max === 6 &&
    effect.duration === 'this_round' && Object.keys(effect).length === 5;
}

export function isAcceptedRevealHandRoundPowerAbility(ability: AuthoringAbility): boolean {
  return closedEnvelope(ability) && Object.keys(ability.activation).length === 3 &&
    Object.keys(ability.lifecycle).length === 0 && Object.keys(ability.limit).length === 3 &&
    ability.kind === 'phase_action' && ability.activation.phase === 'action' &&
    ability.activation.opens === 'controller_action_window' && ability.activation.requiresSourceState === 'active' &&
    ability.effects.length === 1 && isRevealHandRoundPowerEffect(ability.effects[0]!) &&
    ability.ruleModifiers.length === 0 &&
    ability.limit.type === 'per_round' && ability.limit.uses === 1 && ability.limit.scope === 'this_card';
}

export function containsRevealHandRoundPowerEffect(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsRevealHandRoundPowerEffect);
  if (!value || typeof value !== 'object') return false;
  const node = value as RuleNode;
  return node.type === REVEAL_HAND_ROUND_POWER_EFFECT || Object.values(node).some(containsRevealHandRoundPowerEffect);
}

export function containsOwnerSelfNode(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsOwnerSelfNode);
  if (!value || typeof value !== 'object') return false;
  const node = value as RuleNode;
  return [SOURCE_PLAY_VP_LOSS, TEMPORARY_SERVANT_CONCEALMENT].includes(String(node.type)) ||
    node.rule === SAME_LOCATION_ABILITY_IMMUNITY || Object.values(node).some(containsOwnerSelfNode);
}

export const REVEAL_SELECTED_HAND_FOR_PRINTED_POWER = 'reveal_selected_hand_for_printed_power';

export function isAcceptedSelectedHandPowerAbility(ability: AuthoringAbility): boolean {
  const target = ability.targets[0];
  const effect = ability.effects[0];
  const scope = target?.scope as RuleNode | undefined;
  const count = target?.count as RuleNode | undefined;
  return ability.kind === 'phase_action' && ability.activation.phase === 'action' &&
    ability.activation.opens === 'controller_action_window' && ability.activation.requiresSourceState === 'active' &&
    Object.keys(ability.activation).length === 3 &&
    ability.targets.length === 1 && target?.type === 'card_instance' && typeof target.id === 'string' && target.id.length > 0 &&
    Object.keys(target).length === 4 && scope?.zone === 'hand' && scope.owner === 'controller' && Object.keys(scope).length === 2 &&
    count?.min === 0 && count.max === 3 && Object.keys(count).length === 2 &&
    ability.effects.length === 1 && effect?.type === REVEAL_SELECTED_HAND_FOR_PRINTED_POWER &&
    effect.targetRef === target.id && Object.keys(effect).length === 2 && ability.conditions.length === 0 &&
    ability.creates.length === 0 && ability.cost.length === 0 && ability.ruleModifiers.length === 0 &&
    Object.keys(ability.limit).length === 0 && Object.keys(ability.lifecycle).length === 0 && !ability.responseWindow.opens;
}
