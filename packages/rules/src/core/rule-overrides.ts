import { situationBenefitsSuppressed } from '../ability/situation-benefit-suppression';
import { commitExactManaBalance, commitQuotedManaDebit, commitResolvedManaLoss } from './mana-balance-writes';
export { commitExactManaBalance, commitQuotedManaDebit, commitResolvedManaLoss } from './mana-balance-writes';
import { hasSakuraCorruptedChalice } from '../ability/sakura-master';
import { ivanBeastFormMovementLocked } from '../ability/ivan-mandricardo';
import { observeActualManaDecrease } from '../ability/mana-loss-round-power';
import { akihaManaGainAmount } from '../ability/akiha-red-vermilion';
import {observeBeastManaGain} from '../ability/chaos-beast-deck';
import { settleDefinitionResourceAuditEvents } from '../ability/definition-resource-binding-capability';
import { roundSkillProfileSuppressed } from '../ability/round-skill-profile-capability';
import { hasKuzukiOutsiderWorkshopSource, isProtectedFromOpponentEffects, isRyuunosukeWorkshopDeploymentManaForbidden, observeSiegAscensionManaPayment, notifyAkihaBloodlustManaPaid } from '../ability/interpreter';
import { protectsFromSkillUse, type SkillUseProtection } from '../ability/skill-use-protection';
import { isManaGainForbiddenByActiveSourceLocationAura } from '../ability/source-location-castle';
import { applyStorageManaOverflowReactions, collectSameLocationManaSpendRewards, hasStorageManaOverflowReaction } from '../ability/mana-transaction-capability';
import type { GameState, PhaseName } from '../schema/game';
import { cloneDoExecutionRuntime } from '../do-incremental-capture';
import type { AuthoringAbility, RuleNode } from '../ability/types';

export type GameStartRuleOverrideName =
  | 'first_logical_day_total_power_adjustment'
  | 'non_climax_situation_mana_gain_cap'
  | 'lock_controller_movement_in_own_action_and_combat'
  | 'round_total_mana_gain_cap'
  | 'total_power_adjustment_if_other_battle_participant_lower_vp'
  | 'controller_master_skill_power_lock_if_situation_forbids'
  | 'command_spell_phase_override'
  | 'view_opponent_discard'
  | 'extra_attack_play_allowance_if_mana_at_least'
  | 'view_face_down_events'
  | 'ignore_situation_play_forbid_attribute';

function keysAre(node: RuleNode, keys: string[]): boolean {
  const actual = Object.keys(node).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

import { TIMED_GLOBAL_RESOURCE_SUPPRESSION } from './resource-suppression-id';
export { TIMED_GLOBAL_RESOURCE_SUPPRESSION } from './resource-suppression-id';
type FrozenResource = 'normal_card_draw' | 'mana_gain';
type ResourceFreeze = { round: number; sourceCardId: string; abilityId: string; controllerId: string; skillUseProtection?: SkillUseProtection };
// Keep accepting the original single-entry form in signed snapshots.
type ResourceFreezeMap = Partial<Record<FrozenResource,ResourceFreeze | ResourceFreeze[]>>;
function resourceFreezes(value: ResourceFreeze | ResourceFreeze[] | undefined): readonly ResourceFreeze[] {
  return Array.isArray(value) ? value : value ? [value] : [];
}
function resourceMode(state: GameState): {timedGlobalResourceSuppression?: ResourceFreezeMap} | undefined {
  return (state as GameState & {modeState?: {timedGlobalResourceSuppression?: ResourceFreezeMap}}).modeState;
}
export function containsTimedGlobalResourceSuppression(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(containsTimedGlobalResourceSuppression);
  const record = value as RuleNode;
  return record.type === TIMED_GLOBAL_RESOURCE_SUPPRESSION || Object.values(record).some(containsTimedGlobalResourceSuppression);
}
export function isAcceptedTimedGlobalResourceSuppression(a: AuthoringAbility): boolean {
  const condition=a.conditions[0];
  const resources=a.effects.map(effect=>effect.resource);
  const reversed=condition?.negated!==true;
  return a.kind === 'phase_action' && a.execution.mode === 'automatic' && a.execution.allowedOperations.length === 0 &&
    a.activation.phase === 'action' && a.activation.opens === 'controller_action_window' &&
    a.activation.requiresSourceState === 'active' && keysAre(a.activation,['phase','opens','requiresSourceState']) &&
    a.conditions.length === 1 && condition?.type === 'source_reversed' &&
    a.effects.every(effect=>effect.type === TIMED_GLOBAL_RESOURCE_SUPPRESSION && effect.roundsAfterCurrent === 1 &&
      keysAre(effect,['type','resource','roundsAfterCurrent'])) &&
    (!reversed ? resources.length===1 && resources[0]==='normal_card_draw' && keysAre(condition,['type','negated']) :
      keysAre(condition,['type']) && (resources.length===1 && resources[0]==='mana_gain' ||
        resources.length===2 && resources[0]==='normal_card_draw' && resources[1]==='mana_gain')) &&
    [a.targets,a.cost,a.creates,a.ruleModifiers,a.bindings??[]].every(list=>list.length===0) &&
    [a.lifecycle,a.limit,a.visibility].every(record=>Object.keys(record).length===0) &&
    (Object.keys(a.responseWindow).length===0 || keysAre(a.responseWindow,['order','passBehavior']) &&
      a.responseWindow.order==='turn_order' && a.responseWindow.passBehavior==='decline_this_window');
}
export function applyTimedGlobalResourceSuppression(
  state: GameState, resource: FrozenResource, sourceCardId: string, abilityId: string, controllerId: string,
  skillUseProtection?: SkillUseProtection
): void {
  const carrier = state as GameState & {modeState?: {timedGlobalResourceSuppression?: ResourceFreezeMap}};
  const mode=carrier.modeState??={};
  const entries=mode.timedGlobalResourceSuppression??={};
  const round=state.round.roundNumber;
  const protection=skillUseProtection?.recipientIds.length ? skillUseProtection : undefined;
  const current=resourceFreezes(entries[resource]).filter(entry=>entry.round+1>=round &&
    (entry.round!==round || entry.sourceCardId!==sourceCardId || entry.abilityId!==abilityId || entry.controllerId!==controllerId ||
      entry.skillUseProtection?.use.id!==protection?.use.id));
  const entry={round,sourceCardId,abilityId,controllerId,...(protection ? {skillUseProtection:protection} : {})};
  entries[resource]=current.length ? [...current,entry] : entry;
}
export function timedResourceSuppressed(state:GameState, resource:FrozenResource, playerId:string): boolean {
  if (!state.players.some(player=>player.id===playerId && player.status==='active')) return false;
  const round=state.round.roundNumber;
  return resourceFreezes(resourceMode(state)?.timedGlobalResourceSuppression?.[resource]).some(entry=>
    Number.isSafeInteger(entry.round) && entry.round<=round && round<=entry.round+1 &&
    (!entry.skillUseProtection || !protectsFromSkillUse(entry.skillUseProtection,{
      id:entry.skillUseProtection.use.id,round:entry.round,sourceCardId:entry.sourceCardId,abilityId:entry.abilityId,
      controllerId:entry.controllerId,
    },playerId)) &&
    !isProtectedFromOpponentEffects(state,playerId,entry.controllerId));
}
export function expireTimedGlobalResourceSuppression(state: GameState, nextRound: number): void {
  const mode = resourceMode(state), entries=mode?.timedGlobalResourceSuppression;
  if (!mode || !entries) return;
  for (const resource of ['normal_card_draw','mana_gain'] as const) {
    const live=resourceFreezes(entries[resource]).filter(entry=>entry.round+1>=nextRound);
    if (live.length) entries[resource]=live.length===1 ? live[0]! : [...live];
    else delete entries[resource];
  }
  if (!Object.keys(entries).length) delete mode.timedGlobalResourceSuppression;
}
export function isTimedGlobalResourceSuppressionValidForRestore(state: GameState): boolean {
  const entries=resourceMode(state)?.timedGlobalResourceSuppression;
  if (entries===undefined) return true;
  if (!entries || typeof entries!=='object' || Array.isArray(entries)) return false;
  return Object.entries(entries).every(([resource,value])=>{
    if (!['normal_card_draw','mana_gain'].includes(resource) || !value) return false;
    const entriesForResource=resourceFreezes(value);
    if (!entriesForResource.length) return false;
    const seen=new Set<string>();
    return entriesForResource.every(entry=>{
      if (!entry || typeof entry!=='object' || Array.isArray(entry) ||
        !keysAre(entry,['round','sourceCardId','abilityId','controllerId',...(entry.skillUseProtection===undefined ? [] : ['skillUseProtection'])]) || !Number.isSafeInteger(entry.round) ||
        entry.round<1 || entry.round>state.round.roundNumber || state.round.roundNumber>entry.round+1 ||
        !state.players.some(p=>p.id===entry.controllerId)) return false;
      const protection=entry.skillUseProtection;
      if (protection!==undefined) {
        if (!protection || !keysAre(protection as unknown as RuleNode,['use','recipientIds']) ||
            !protection.use || !keysAre(protection.use as unknown as RuleNode,['id','round','controllerId','sourceCardId','abilityId']) ||
            typeof protection.use.id!=='string' || !/^skill-use-\d+$/.test(protection.use.id) ||
            !Array.isArray(protection.recipientIds) || !protection.recipientIds.length ||
            new Set(protection.recipientIds).size!==protection.recipientIds.length ||
            !protection.recipientIds.every(id=>state.players.some(p=>p.id===id) && protectsFromSkillUse(protection,{
              id:protection.use.id,round:entry.round,sourceCardId:entry.sourceCardId,abilityId:entry.abilityId,
              controllerId:entry.controllerId,
            },id))) return false;
      }
      const key=JSON.stringify([entry.round,entry.sourceCardId,entry.abilityId,entry.controllerId,protection?.use.id]);
      if (seen.has(key)) return false;
      seen.add(key);
      const source=state.cards.find(c=>c.instanceId===entry.sourceCardId);
      const ability=source && state.abilityRuntime?.pack.cards[source.definitionId]?.abilities.find(a=>a.id===entry.abilityId);
      return !!ability && isAcceptedTimedGlobalResourceSuppression(ability) && ability.effects.some(effect=>effect.resource===resource) &&
        !!state.abilityRuntime?.events.some(event=>event.type==='timed_global_resource_suppression' &&
          event.sourceCardId===entry.sourceCardId && event.abilityId===entry.abilityId && event.playerId===entry.controllerId &&
          event.details?.round===String(entry.round) && event.details?.resource===resource);
    });
  });
}

export function isExactGameStartRuleOverrideEffect(effect: RuleNode | undefined): boolean {
  if (!effect || effect.type !== 'install_rule_override' || effect.player !== 'controller' || typeof effect.rule !== 'string') return false;
  switch (effect.rule as GameStartRuleOverrideName) {
    case 'first_logical_day_total_power_adjustment':
    case 'total_power_adjustment_if_other_battle_participant_lower_vp':
      return effect.value === -2 && keysAre(effect, ['type', 'player', 'rule', 'value']);
    case 'non_climax_situation_mana_gain_cap':
      return effect.value === 1 && keysAre(effect, ['type', 'player', 'rule', 'value']);
    case 'lock_controller_movement_in_own_action_and_combat':
    case 'view_opponent_discard':
    case 'view_face_down_events':
      return effect.enabled === true && keysAre(effect, ['type', 'player', 'rule', 'enabled']);
    case 'round_total_mana_gain_cap':
      return effect.regular === 2 && effect.climax === 4 && keysAre(effect, ['type', 'player', 'rule', 'regular', 'climax']);
    case 'controller_master_skill_power_lock_if_situation_forbids':
      return effect.attribute === '宝具' && effect.value === 0 && keysAre(effect, ['type', 'player', 'rule', 'attribute', 'value']);
    case 'command_spell_phase_override':
      return effect.phase === 'advance' && keysAre(effect, ['type', 'player', 'rule', 'phase']);
    case 'extra_attack_play_allowance_if_mana_at_least':
      return effect.threshold === 11 && effect.amount === 1 && keysAre(effect, ['type', 'player', 'rule', 'threshold', 'amount']);
    case 'ignore_situation_play_forbid_attribute':
      return effect.attribute === '宝具' && keysAre(effect, ['type', 'player', 'rule', 'attribute']);
    default:
      return false;
  }
}

function addUnique(list: string[] | undefined, playerId: string): string[] {
  return [...new Set([...(list ?? []), playerId])];
}
function mapSet<T>(map: Record<string, T> | undefined, playerId: string, value: T): Record<string, T> {
  return { ...(map ?? {}), [playerId]: value };
}

export function installGameStartRuleOverride(state: GameState, controllerId: string, effect: RuleNode): void {
  if (!isExactGameStartRuleOverrideEffect(effect)) throw new Error('Unsupported game-start rule override shape.');
  const overrides = state.ruleOverrides ??= {};
  switch (effect.rule as GameStartRuleOverrideName) {
    case 'first_logical_day_total_power_adjustment':
      overrides.firstLogicalDayTotalPowerAdjustmentByPlayer = mapSet(overrides.firstLogicalDayTotalPowerAdjustmentByPlayer, controllerId, -2); break;
    case 'non_climax_situation_mana_gain_cap':
      overrides.nonClimaxSituationManaGainCapByPlayer = mapSet(overrides.nonClimaxSituationManaGainCapByPlayer, controllerId, 1); break;
    case 'lock_controller_movement_in_own_action_and_combat':
      overrides.movementLockedOwnActionCombatPlayerIds = addUnique(overrides.movementLockedOwnActionCombatPlayerIds, controllerId); break;
    case 'round_total_mana_gain_cap':
      overrides.roundTotalManaGainCapByPlayer = mapSet(overrides.roundTotalManaGainCapByPlayer, controllerId, { regular: 2, climax: 4 }); break;
    case 'total_power_adjustment_if_other_battle_participant_lower_vp':
      overrides.lowerVpBattleTotalPowerAdjustmentByPlayer = mapSet(overrides.lowerVpBattleTotalPowerAdjustmentByPlayer, controllerId, -2); break;
    case 'controller_master_skill_power_lock_if_situation_forbids':
      overrides.masterSkillPowerLockIfSituationForbidsByPlayer = mapSet(overrides.masterSkillPowerLockIfSituationForbidsByPlayer, controllerId, { attribute: '宝具', value: 0 }); break;
    case 'command_spell_phase_override':
      overrides.commandSpellPhaseOverrideByPlayer = mapSet(overrides.commandSpellPhaseOverrideByPlayer, controllerId, 'advance'); break;
    case 'view_opponent_discard':
      overrides.viewOpponentDiscardPlayerIds = addUnique(overrides.viewOpponentDiscardPlayerIds, controllerId); break;
    case 'extra_attack_play_allowance_if_mana_at_least':
      overrides.extraAttackPlayAllowanceByManaByPlayer = mapSet(overrides.extraAttackPlayAllowanceByManaByPlayer, controllerId, { threshold: 11, amount: 1 }); break;
    case 'view_face_down_events':
      overrides.viewFaceDownEventsPlayerIds = addUnique(overrides.viewFaceDownEventsPlayerIds, controllerId); break;
    case 'ignore_situation_play_forbid_attribute': {
      const prior = overrides.ignoreSituationPlayForbidAttributesByPlayer?.[controllerId] ?? [];
      overrides.ignoreSituationPlayForbidAttributesByPlayer = mapSet(overrides.ignoreSituationPlayForbidAttributesByPlayer, controllerId, [...new Set([...prior, '宝具'])]);
      break;
    }
  }
}

export function logicalDayForPlayer(state: GameState, playerId: string): number {
  const value = state.ruleOverrides?.logicalDayByPlayer?.[playerId];
  return Number.isSafeInteger(value) && Number(value) > 0 ? Number(value) : state.round.roundNumber;
}

export function movementLockedByPersistentRule(state: GameState, playerId: string): boolean {
  return ivanBeastFormMovementLocked(state, playerId) || (
    !roundSkillProfileSuppressed(state, playerId, 'movement_lock') &&
    state.ruleOverrides?.movementLockedOwnActionCombatPlayerIds?.includes(playerId) === true &&
    ['action', 'battle'].includes(state.round.activePhase));
}

export function rulerSealMovementLocked(state: GameState, playerId: string): boolean {
  return state.ruleOverrides?.rulerSealMovementLockRoundByPlayer?.[playerId] === state.round.roundNumber;
}

export function installRulerSealMovementLock(state: GameState, playerId: string): void {
  const overrides = state.ruleOverrides ??= {};
  overrides.rulerSealMovementLockRoundByPlayer = {
    ...(overrides.rulerSealMovementLockRoundByPlayer ?? {}),
    [playerId]: state.round.roundNumber,
  };
}

export function commandSpellPhaseOverride(state: GameState, playerId: string): PhaseName | undefined {
  return state.ruleOverrides?.commandSpellPhaseOverrideByPlayer?.[playerId];
}

/** Positive possession only: not a payment quote, transfer balance, or numeric mana read. */
export function holdsAtLeastMana(state: GameState, playerId: string, minimum: number): boolean {
  const player = state.players.find(candidate => candidate.id === playerId);
  return !!player && Number.isFinite(minimum) && minimum >= 0 &&
    (player.mana >= minimum || hasSakuraCorruptedChalice(state, playerId));
}

export function persistentExtraAttackAllowance(state: GameState, playerId: string): number {
  const rule = state.ruleOverrides?.extraAttackPlayAllowanceByManaByPlayer?.[playerId];
  return rule && holdsAtLeastMana(state, playerId, rule.threshold) ? rule.amount : 0;
}

export function ignoresSituationPlayForbid(state: GameState, playerId: string, attribute: string): boolean {
  return state.ruleOverrides?.ignoreSituationPlayForbidAttributesByPlayer?.[playerId]?.includes(attribute) === true;
}

export function canViewFaceDownEvents(state: GameState, viewerId: string): boolean {
  return state.ruleOverrides?.viewFaceDownEventsPlayerIds?.includes(viewerId) === true;
}
export function canViewOpponentDiscard(state: GameState, viewerId: string): boolean {
  return state.ruleOverrides?.viewOpponentDiscardPlayerIds?.includes(viewerId) === true;
}

export interface ManaGrantOptions {
  source?: 'generic' | 'situation' | 'deployment' | 'event';
  isClimaxSituation?: boolean;
  sourceCardId?: string;
  bypassRoundGainCap?: boolean;
}
export interface ManaGrantResult {
  requestedAmount: number;
  cappedRequestAmount: number;
  actualAmount: number;
  overflowAmount: number;
  before: number;
  after: number;
}

export function isClimaxRound(state: GameState, explicit?: boolean): boolean {
  if (explicit !== undefined) return explicit;
  const mode = state as unknown as { modeState?: { currentSituationIsClimax?: unknown } };
  if (typeof mode.modeState?.currentSituationIsClimax === 'boolean') return mode.modeState.currentSituationIsClimax;
  return state.round.roundNumber >= 9;
}

export function isLocationResourceGainForbidden(state: GameState, playerId: string, resource: 'mana' | 'vp'): boolean {
  const runtime = state.abilityRuntime;
  const target = state.players.find((candidate) => candidate.id === playerId);
  if (!runtime || !target?.locationId) return false;
  const round = state.round.roundNumber;
  const matches = (controllerId: string, def: Record<string, unknown>): boolean => {
    if (def.rule !== 'location.resource_gain' || def.operation !== 'forbid') return false;
    const resources = def.resources;
    if (!Array.isArray(resources) || !resources.includes(resource)) return false;
    const scope = (def.scope && typeof def.scope === 'object' && !Array.isArray(def.scope)) ? def.scope as Record<string, unknown> : {};
    if (scope.locationId !== target.locationId) return false;
    const subject = typeof scope.subject === 'string' ? scope.subject : 'all_players';
    if (subject === 'all_players') return true;
    if (subject === 'controller' || subject === 'self') return controllerId === playerId;
    if (subject === 'opponents' || subject === 'other_players') return controllerId !== playerId;
    return false;
  };
  for (const ongoing of runtime.ongoingEffects) {
    const effectiveStart = ongoing.starts === 'next_round' ? ongoing.startRound + 1 : ongoing.startRound;
    if (round < effectiveStart) continue;
    if (ongoing.expiresAtRound !== undefined && round >= ongoing.expiresAtRound) continue;
    for (const mod of ongoing.ruleModifiers) {
      if (matches(mod.controllerId, mod.definition as Record<string, unknown>)) return true;
    }
  }
  for (const card of state.cards) {
    if (!['skill', 'field', 'attack_area'].includes(card.zone)) continue;
    if (runtime.cardState[card.instanceId]?.active !== true || runtime.cardState[card.instanceId]?.faceDown === true) continue;
    const cardDef = runtime.pack.cards[card.definitionId];
    for (const ability of cardDef?.abilities ?? []) {
      if (!['passive', 'residual'].includes(ability.kind) || ability.activation.trigger !== 'while_active') continue;
      for (const mod of ability.ruleModifiers) {
        if (matches(card.controllerPlayerId, mod as unknown as Record<string, unknown>)) return true;
      }
    }
  }
  return false;
}

export { hasKuzukiOutsiderWorkshopSource };

function planManaGrant(state: GameState, playerId: string, requestedAmount: number, options: ManaGrantOptions, mordredRefund = false) {
  if (!Number.isSafeInteger(requestedAmount) || requestedAmount < 0) throw new Error('Mana grant must be a nonnegative safe integer.');
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) throw new Error(`Unknown mana recipient: ${playerId}`);
  const before = player.mana;
  if((options.source==='situation'&&situationBenefitsSuppressed(state,playerId)) || (options.source==='deployment' && (isRyuunosukeWorkshopDeploymentManaForbidden(state,playerId)||
      (player.locationId==='magic_workshop'&&hasKuzukiOutsiderWorkshopSource(state,playerId)))) ||
      hasSakuraCorruptedChalice(state,playerId))return {player,before,after:before,
    effectiveRequest:0,cappedRequestAmount:0,storageOverflow:0,sourceCardId:options.sourceCardId,source:options.source};
  const effectiveRequest = akihaManaGainAmount(state,playerId,requestedAmount);
  if (!Number.isSafeInteger(effectiveRequest)) throw new Error('Effective mana grant overflows safe integer.');
  let cappedRequestAmount = effectiveRequest;
  const overrides = state.ruleOverrides;
  const climax = isClimaxRound(state, options.isClimaxSituation);
  if (options.source === 'situation' && !climax) {
    const cap = overrides?.nonClimaxSituationManaGainCapByPlayer?.[playerId];
    if (Number.isSafeInteger(cap) && Number(cap) >= 0) cappedRequestAmount = Math.min(cappedRequestAmount, Number(cap));
  }
  const runtime = state.abilityRuntime;
  if (runtime && !options.bypassRoundGainCap) {
    const ledger = runtime.manaGainedThisRound;
    const rule = roundSkillProfileSuppressed(state, playerId, 'round_mana_cap') ? undefined : overrides?.roundTotalManaGainCapByPlayer?.[playerId];

    if (rule) {
      const limit = climax ? rule.climax : rule.regular;
      const remaining = Math.max(0, limit - (ledger.round === state.round.roundNumber ? ledger.byPlayer[playerId] ?? 0 : 0));
      cappedRequestAmount = Math.min(cappedRequestAmount, remaining);
    }
  }
  const storageCap = runtime?.manaCaps[playerId] ?? 12;
  const blocked = !mordredRefund && (timedResourceSuppressed(state,'mana_gain',playerId) || runtime?.manaGainBlocked.includes(playerId) === true || isManaGainForbiddenByActiveSourceLocationAura(state, playerId) || isLocationResourceGainForbidden(state, playerId, 'mana'));
  const actual = blocked ? 0 : Math.min(cappedRequestAmount, Math.max(0, storageCap - before));
  return { player, before, after:before + actual, effectiveRequest, cappedRequestAmount, storageOverflow:blocked ? 0 : cappedRequestAmount - actual, sourceCardId:options.sourceCardId, source:options.source };
}

/** Pure preview: do not grant resources, generate receipts, or fire reactions. */
export function previewDeploymentMana(state: GameState, playerId: string, amount: number): number {
  const plan = planManaGrant(state, playerId, amount, { source: 'deployment' });
  return plan.after - plan.before;
}

export function manaGrantHasEffect(state: GameState, playerId: string, amount: number): boolean {
  const plan=planManaGrant(state, playerId, amount, {source:'generic'});
  return plan.after !== plan.before || plan.storageOverflow > 0 && hasStorageManaOverflowReaction(state,playerId);
}

export function grantMana(state: GameState, playerId: string, requestedAmount: number, options: ManaGrantOptions = {}): ManaGrantResult {
  return applyManaGrantPlan(state, playerId, requestedAmount, planManaGrant(state, playerId, requestedAmount, options));
}

// The exception is specific to the physical Mordred NP that actually paid for its burst.
export function grantMordredBurstLossRefund(state: GameState, playerId: string, sourceId: string, resultId: string): ManaGrantResult | undefined {
  const runtime = state.abilityRuntime;
  const round = state.round.roundNumber;
  const np = 'servant.mordred.skill.sc-mordred-2';
  const receipt = sourceId + ':' + np + '.unpreventable-loss-refund';
  const player = state.players.find(candidate => candidate.id === playerId);
  const source = state.cards.find(card => card.instanceId === sourceId);
  const physical = runtime?.cardState[sourceId];
  const result = runtime?.trustedBattleResultSnapshots?.[resultId];
  const paid = physical?.values?.['burst-paid'];
  if (!runtime || player?.servantCardId !== 'servant.mordred' || !source || source.definitionId !== np ||
      source.ownerPlayerId !== playerId || source.controllerPlayerId !== playerId || source.zone !== 'attack_area' ||
      physical?.active !== true || physical.faceDown || physical.playedRound !== round ||
      result?.battlePhaseResolutionId !== 'battle-phase:' + round || result.battlefieldId !== player.locationId ||
      !result.battleParticipantIds.includes(playerId) || !result.loserIds.includes(playerId) || result.winners.includes(playerId) ||
      runtime.usedAbilities[sourceId + ':' + np + '.mana-burst'] !== round ||
      runtime.usedAbilities[receipt] === round || typeof paid !== 'number' || !Number.isInteger(paid) || paid < 0 || paid > 10)
    return undefined;
  runtime.usedAbilities[receipt] = round;
  const amount = Math.ceil(paid / 2);
  // Gain prevention does not apply; the ordinary capacity/overflow rules still do.
  return applyManaGrantPlan(state, playerId, amount,
    planManaGrant(state, playerId, amount, { source:'generic', bypassRoundGainCap:true }, true));
}

function applyManaGrantPlan(state: GameState, playerId: string, requestedAmount: number, plan: ReturnType<typeof planManaGrant>): ManaGrantResult {
  const runtime = state.abilityRuntime;
  const {player,before,after,cappedRequestAmount,storageOverflow}=plan;
  player.mana = after;
  const actualAmount = after - before;
  if (runtime && actualAmount > 0) {
    const ledger = runtime.manaGainedThisRound;
    if (ledger.round !== state.round.roundNumber) { ledger.round = state.round.roundNumber; ledger.byPlayer = {}; }
    ledger.byPlayer[playerId] = (ledger.byPlayer[playerId] ?? 0) + actualAmount;
    const boardMana = plan.source === 'situation' || plan.source === 'event';
    const packTracksBoardMana = boardMana && Object.values(runtime.pack.eventRules ?? {}).some(event=>
      event.abilities.some(ability=>ability.ruleModifiers.some(modifier=>
        (modifier.scope as {powerRule?:string}|undefined)?.powerRule==='board_mana_terrain_bonus')));
    if (boardMana && packTracksBoardMana) runtime.events.push({
      type:'board_mana_granted',roundNumber:state.round.roundNumber,playerId,visibility:playerId,resource:'mana',
      delta:actualAmount,before,after,details:{source:plan.source},
    });
    observeBeastManaGain(state,playerId,actualAmount,plan.sourceCardId);
  }
  if (runtime) applyStorageManaOverflowReactions(state,playerId,storageOverflow);
  return { requestedAmount, cappedRequestAmount, actualAmount, overflowAmount: plan.effectiveRequest - actualAmount, before, after };
}

export function notifyManaSpent(state: GameState, playerId: string, amount: number, paymentLocationId?: string): void {
  if (!Number.isSafeInteger(amount) || amount < 0) throw new Error('Invalid mana spend amount.');
  const runtime = state.abilityRuntime;
  if (!runtime || amount === 0) return;
  const payer=state.players.find(entry=>entry.id===playerId);
  if(payer) notifyManaAdjusted(state,playerId,payer.mana+amount,payer.mana,{requestedDelta:-amount});
  const ledger = (runtime.manaSpentThisRound ??= {});
  ledger[playerId] = (ledger[playerId] ?? 0) + amount;
  observeSiegAscensionManaPayment(state,playerId,amount,paymentLocationId);
  notifyAkihaBloodlustManaPaid(state, playerId, amount);
  for (const reward of collectSameLocationManaSpendRewards(state, playerId, amount, paymentLocationId)) {
    const result = grantMana(state, reward.controllerId, reward.amount, {source:'generic'});
    runtime.events.push({
      type:'same_location_mana_spend_reward', playerId:reward.controllerId, sourceCardId:reward.sourceCardId,
      abilityId:reward.abilityId, resource:'mana', requestedDelta:reward.amount,
      delta:result.actualAmount, before:result.before, after:result.after, details:{locationId:reward.locationId},
    });
  }
}

// Reducers have already paid the base cost. Keep reactions off the incoming state.
export function observeReducedManaSpend(state: GameState, playerId: string, amount: number, paymentLocationId?: string, debitSource: 'reducer'|'canonical-already-observed' = 'reducer'): GameState {
  if (amount === 0 || !state.abilityRuntime) return state;
  const { pack, ...runtime } = state.abilityRuntime;
  const result = {...state, players:state.players.map(player => ({...player})),
    abilityRuntime:cloneDoExecutionRuntime(state.abilityRuntime) ?? {...structuredClone(runtime),pack}};
  if(debitSource==='reducer')observeActualManaDecrease(result,playerId,amount);
  notifyManaSpent(result,playerId,amount,paymentLocationId);
  return result;
}

/** A pure transfer must not change either side if either real participant cannot gain/lose. */
export function canTransferManaUnderBalancePolicy(state:GameState,fromId:string,toId:string):boolean {
  return !hasSakuraCorruptedChalice(state,fromId)&&!hasSakuraCorruptedChalice(state,toId);
}

/** Exact balance-setting preserves existing card semantics rather than acting as a grant. */
export function setManaBalance(state:GameState,playerId:string,targetAmount:number):{before:number;after:number} {
  const player=state.players.find(candidate=>candidate.id===playerId);
  if(!player||!Number.isSafeInteger(targetAmount)||targetAmount<0)throw new Error('Invalid mana balance.');
  const before=player.mana;
  const after=hasSakuraCorruptedChalice(state,playerId)?before:targetAmount;
  if(after!==before)commitExactManaBalance(player,after);
  return {before,after};
}

/** Non-payment loss never produces payment effects. Callers own source-specific facts. */
export function loseMana(state: GameState, playerId: string, requestedAmount: number): {before:number;after:number;actualAmount:number} {
  const player=state.players.find(candidate=>candidate.id===playerId);
  if (!player || !Number.isSafeInteger(requestedAmount) || requestedAmount<0) throw new Error('Invalid mana loss.');
  const before=player.mana;
  const actualAmount=hasSakuraCorruptedChalice(state,playerId) ? 0 : commitResolvedManaLoss(state,player,requestedAmount);
  return {before,after:player.mana,actualAmount};
}

/** Affordability for a fixed own cost. Undefined is illegal; zero can be a successful quote. */
export function quoteOwnManaPayment(state:GameState,playerId:string,amount:number):number|undefined {
  const player=state.players.find(candidate=>candidate.id===playerId);
  if(!player||!Number.isSafeInteger(amount)||amount<0)return undefined;
  if(hasSakuraCorruptedChalice(state,playerId))return 0;
  return player.mana>=amount ? amount : undefined;
}

/** Exact debit only. Split-payment callers validate all parties before this and notify after every debit. */
export function debitManaPayment(state:GameState,playerId:string,amount:number):number {
  const actual=quoteOwnManaPayment(state,playerId,amount);
  if(actual===undefined)throw new Error('Invalid mana payment.');
  if(actual>0){
    const player=state.players.find(candidate=>candidate.id===playerId)!;
    commitQuotedManaDebit(state,player,actual);
  }
  return actual;
}

export function spendMana(state: GameState, playerId: string, amount: number): void {
  notifyManaSpent(state,playerId,debitManaPayment(state,playerId,amount));
}

export function resetManaGainLedgerForRound(state: GameState, round: number): void {
  if (state.abilityRuntime) state.abilityRuntime.manaGainedThisRound = { round, byPlayer: {} };
}

export function situationForbidsAttribute(state: GameState, attribute: string): boolean {
  const store = state as unknown as { modeState?: { cardPlayForbids?: Array<{ sourceType?: string; attribute?: string }> } };
  return Array.isArray(store.modeState?.cardPlayForbids) && store.modeState!.cardPlayForbids!.some((entry) => entry.sourceType === 'situation' && entry.attribute === attribute);
}

/** Records an authoritative non-payment mana mutation for resource observers. */
export function notifyManaAdjusted(
  state: GameState,
  playerId: string,
  before: number,
  after: number,
  provenance: { controllerId?: string; sourceCardId?: string; abilityId?: string; requestedDelta?: number;
    eventType?: 'albion_starfall_mana_lost_after_battle_phase' } = {},
): void {
  if (!Number.isSafeInteger(before) || before < 0 || !Number.isSafeInteger(after) || after < 0) {
    throw new Error('Mana adjustment bounds must be nonnegative safe integers.');
  }
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player || player.mana !== after) throw new Error(`Mana adjustment state mismatch: ${playerId}`);
  const delta = after - before;
  if (delta === 0 || !state.abilityRuntime) return;
  const eventStart = state.abilityRuntime.events.length;
  state.abilityRuntime.events.push({
    type: provenance.eventType ?? 'mana_adjusted', playerId, resource: 'mana',
    requestedDelta: provenance.requestedDelta ?? delta, delta, before, after,
    ...(provenance.controllerId ? { controllerId: provenance.controllerId } : {}),
    ...(provenance.sourceCardId ? { sourceCardId: provenance.sourceCardId } : {}),
    ...(provenance.abilityId ? { abilityId: provenance.abilityId } : {}),
  });
  settleDefinitionResourceAuditEvents(state, eventStart);
}
