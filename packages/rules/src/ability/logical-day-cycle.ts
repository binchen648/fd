import { doHasProcessedEvent } from '../do-incremental-capture';
import type { GameState } from '../schema/game';
import { isActiveAbilitySource } from '../core/card-source-state';
import type { AuthoringAbility, EffectContext, RuleNode, ExecutableCardDefinition } from './types';

export interface LogicalDayCycleState {
  controllerId: string;
  cycleKey: string;
  sourceCardId: string;
  sourceDefinitionId: string;
  sourceAbilityId: string;
  initializedRound: number;
  awake: boolean;
  advanceRequestedRound?: number;
  lastAdvancedRound?: number;
  pendingResetDueRound?: number;
  roundEndSnapshot?: { round: number; day: number };
  climaxPenaltyRound?: number;
  awakeningEventId?: string;
  awakeningRound?: number;
  awakeSettlementEventId?: string;
}

export function isLogicalDayInitializer(effect: RuleNode): boolean {
  return effect.type === 'logical_day_cycle_initialize' &&
    typeof effect.cycleKey === 'string' && effect.cycleKey.length > 0 &&
    Number.isSafeInteger(effect.initialDay) && Number.isSafeInteger(effect.maxDay) &&
    Number.isSafeInteger(effect.stageDay) && Number(effect.initialDay) >= 1 &&
    Number(effect.stageDay) > Number(effect.initialDay) && Number(effect.stageDay) <= Number(effect.maxDay) &&
    typeof effect.stageDefinitionId === 'string' && effect.stageDefinitionId.length > 0 &&
    typeof effect.awakenDefinitionId === 'string' && effect.awakenDefinitionId.length > 0 &&
    effect.stageDefinitionId !== effect.awakenDefinitionId &&
    Object.keys(effect).every(key => ['type', 'cycleKey', 'initialDay', 'maxDay', 'stageDay', 'stageDefinitionId', 'awakenDefinitionId'].includes(key));
}

export function containsLogicalDayInitializer(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if ((value as RuleNode).type === 'logical_day_cycle_initialize') return true;
  return Object.values(value).some(containsLogicalDayInitializer);
}

export function isLogicalDayInitializationAbility(a: AuthoringAbility): boolean {
  return a.kind === 'forced_trigger' && a.execution.mode === 'automatic' && a.execution.allowedOperations.length === 0 &&
    a.activation.trigger === 'game_start' && Object.keys(a.activation).length === 1 &&
    a.effects.length === 1 && isLogicalDayInitializer(a.effects[0]!) &&
    !a.conditions.length && !a.targets.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length &&
    !Object.keys(a.limit).length && !Object.keys(a.lifecycle).length && !Object.keys(a.visibility).length &&
    Object.keys(a.responseWindow).every(key => ['order', 'passBehavior'].includes(key)) &&
    a.responseWindow.order === 'turn_order' && a.responseWindow.passBehavior === 'decline_this_window';
}

/** All checks precede the first write, including calls through executeAbility. Queries never initialize clocks. */
export function initializeLogicalDayCycle(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  const rt = s.abilityRuntime;
  const source = s.cards.find(c => c.instanceId === ctx.sourceCardId);
  const def = (source && rt?.pack.cards[source.definitionId]) as ExecutableCardDefinition | undefined;
  const controller = s.players.find(p => p.id === ctx.controllerId);
  if (!rt || !source || !def || !controller || !isLogicalDayInitializationAbility(a) ||
      ctx.event?.type !== 'game_start' || !ctx.event.id || s.round.roundNumber !== 1 ||
      source.ownerPlayerId !== controller.id || source.controllerPlayerId !== controller.id ||
      def.ownerId !== controller.masterCardId || def.cardType !== 'master_skill' ||
      controller.masterCardId !== 'master.bazett' || source.definitionId !== 'master.bazett.skill.s1a' || a.id !== 'bazett.s1a.initialize' ||
      !isActiveAbilitySource(s, source.instanceId) || !def.abilities.some(candidate => candidate.id === a.id && isLogicalDayInitializationAbility(candidate))) {
    throw new Error('Invalid logical-day initialization source or event');
  }
  const effect = a.effects[0]!;
  if (effect.cycleKey !== 'bazett.lost-in-time' || effect.initialDay !== 1 || effect.stageDay !== 3 || effect.maxDay !== 4 ||
      effect.stageDefinitionId !== 'master.bazett.skill.s5' || effect.awakenDefinitionId !== 'master.bazett.skill.s4') {
    throw new Error('Unsupported logical-day clock profile');
  }
  for (const definitionId of [effect.stageDefinitionId, effect.awakenDefinitionId]) {
    const target = rt.pack.cards[String(definitionId)] as ExecutableCardDefinition | undefined;
    if (!target || target.ownerId !== controller.masterCardId || target.cardType !== 'master_skill' || target.initialZone !== undefined) {
      throw new Error('Logical-day stage definitions must be deferred skills owned by the current master');
    }
  }
  const key = `${controller.id}:${effect.cycleKey}`;
  const prior = rt.logicalDayCycles?.[key];
  if (prior) {
    if (prior.sourceCardId !== source.instanceId || prior.sourceDefinitionId !== source.definitionId || prior.sourceAbilityId !== a.id) {
      throw new Error('Conflicting logical-day cycle provider');
    }
    return;
  }
  if (Object.values(rt.logicalDayCycles ?? {}).some(cycle => cycle.controllerId === controller.id)) {
    throw new Error('A player cannot have competing logical-day clocks');
  }
  rt.logicalDayCycles ??= {};
  rt.logicalDayCycles[key] = { controllerId: controller.id, cycleKey: String(effect.cycleKey),
    sourceCardId: source.instanceId, sourceDefinitionId: source.definitionId, sourceAbilityId: a.id,
    initializedRound: s.round.roundNumber, awake: false };
  s.ruleOverrides ??= {};
  s.ruleOverrides.logicalDayByPlayer ??= {};
  s.ruleOverrides.logicalDayByPlayer[controller.id] = Number(effect.initialDay);
}

export function isLogicalDayCondition(n: RuleNode): boolean {
  return typeof n.cycleKey === 'string' && n.cycleKey.length > 0 &&
    ((n.type === 'logical_day_is' && Number.isSafeInteger(n.day) && Number(n.day) >= 1 && Object.keys(n).every(k => ['type', 'cycleKey', 'day'].includes(k))) ||
    (n.type === 'logical_cycle_awake_is' && typeof n.expected === 'boolean' && Object.keys(n).every(k => ['type', 'cycleKey', 'expected'].includes(k))));
}

export function isLogicalDayBoundaryEffect(n: RuleNode): boolean {
  return ['logical_day_cycle_advance', 'logical_day_cycle_schedule_reset'].includes(String(n.type)) &&
    typeof n.cycleKey === 'string' && n.cycleKey.length > 0 && Object.keys(n).every(k => ['type', 'cycleKey'].includes(k));
}

export function containsLogicalDayCapability(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const type = (value as RuleNode).type;
  return typeof type === 'string' && (type.startsWith('logical_day_cycle_') || type === 'logical_day_is' || type === 'logical_cycle_awake_is' || type === 'join_source_skill_card_to_attack_zero_cost' || type === 'logical_day_definition_play_override' || type === 'arm_next_opponent_attribute_use_defeat' || type === 'source_bound_definition_persistence_override' || type === 'restore_command_seals_return_definition_to_skill') ||
    Object.values(value).some(containsLogicalDayCapability);
}

export function isLogicalDayBoundaryAbility(a: AuthoringAbility): boolean {
  if (a.kind !== 'forced_trigger' || a.execution.mode !== 'automatic' || a.execution.allowedOperations.length ||
      a.effects.length !== 1 || !isLogicalDayBoundaryEffect(a.effects[0]!) || Object.keys(a.activation).length !== 1 ||
      a.cost.length || a.targets.length || a.creates.length || a.ruleModifiers.length ||
      Object.keys(a.limit).length || Object.keys(a.lifecycle).length || Object.keys(a.visibility).length ||
      Object.keys(a.responseWindow).some(k => !['order', 'passBehavior'].includes(k)) ||
      a.responseWindow.order !== 'turn_order' || a.responseWindow.passBehavior !== 'decline_this_window') return false;
  if (a.effects[0]!.type === 'logical_day_cycle_advance') return a.activation.trigger === 'round_end' && !a.conditions.length;
  if (a.activation.trigger === 'after_controller_loses_battle') return !a.conditions.length;
  return a.activation.trigger === 'round_end' && a.conditions.length === 2 &&
    a.conditions.every(isLogicalDayCondition) && a.conditions.every(c => c.cycleKey === a.effects[0]!.cycleKey) &&
    a.conditions.some(c => c.type === 'logical_day_is') && a.conditions.some(c => c.type === 'logical_cycle_awake_is' && c.expected === false);
}

export function liveLogicalDayCycle(s: GameState, controllerId: string, cycleKey: string): LogicalDayCycleState | undefined {
  const record = s.abilityRuntime?.logicalDayCycles?.[`${controllerId}:${cycleKey}`];
  if (!record) return undefined;
  const source = s.cards.find(c => c.instanceId === record.sourceCardId);
  const def = source && s.abilityRuntime?.pack.cards[source.definitionId] as ExecutableCardDefinition | undefined;
  const owner = s.players.find(p => p.id === controllerId);
  return source && def && owner && source.definitionId === record.sourceDefinitionId &&
    source.ownerPlayerId === controllerId && source.controllerPlayerId === controllerId && def.ownerId === owner.masterCardId &&
    def.abilities.some(a => a.id === record.sourceAbilityId && isLogicalDayInitializationAbility(a)) &&
    isActiveAbilitySource(s, source.instanceId) ? record : undefined;
}

/** Capture once at the real round-end writer, before any trigger can advance the clock. */
export function beginLogicalDayBoundary(s: GameState): void {
  if (s.round.activePhase !== 'round_end') throw new Error('Logical-day boundary requires the round-end phase');
  for (const cycle of Object.values(s.abilityRuntime?.logicalDayCycles ?? {})) {
    if (cycle.roundEndSnapshot?.round === s.round.roundNumber || cycle.awake || !liveLogicalDayCycle(s, cycle.controllerId, cycle.cycleKey)) continue;
    const day = s.ruleOverrides?.logicalDayByPlayer?.[cycle.controllerId];
    if (!Number.isSafeInteger(day) || Number(day) < 1) throw new Error('Invalid logical-day boundary day');
    cycle.roundEndSnapshot = { round: s.round.roundNumber, day: Number(day) };
  }
}

export function logicalDayConditionMatches(s: GameState, controllerId: string, n: RuleNode): boolean {
  const cycle = isLogicalDayCondition(n) && liveLogicalDayCycle(s, controllerId, String(n.cycleKey));
  const boundary = cycle && s.round.activePhase === 'round_end' && cycle.roundEndSnapshot?.round === s.round.roundNumber
    ? cycle.roundEndSnapshot.day : undefined;
  return !!cycle && (n.type === 'logical_cycle_awake_is' ? cycle.awake === n.expected :
    !cycle.awake && (boundary ?? s.ruleOverrides?.logicalDayByPlayer?.[controllerId]) === n.day);
}

export function requestLogicalDayBoundary(s: GameState, ctx: EffectContext, a: AuthoringAbility): void {
  const source = s.cards.find(c => c.instanceId === ctx.sourceCardId);
  const def = source && s.abilityRuntime?.pack.cards[source.definitionId] as ExecutableCardDefinition | undefined;
  const owner = s.players.find(p => p.id === ctx.controllerId);
  if (!source || !def || !owner || !isLogicalDayBoundaryAbility(a) || !ctx.event?.id || ctx.event.type !== a.activation.trigger ||
      source.ownerPlayerId !== owner.id || source.controllerPlayerId !== owner.id || def.ownerId !== owner.masterCardId ||
      !isActiveAbilitySource(s, source.instanceId) ||
      (ctx.event.type === 'round_end' && s.round.activePhase !== 'round_end') ||
      (ctx.event.type === 'after_controller_loses_battle' && ctx.event.playerId !== owner.id)) throw new Error('Invalid logical-day boundary source or event');
  const cycle = liveLogicalDayCycle(s, owner.id, String(a.effects[0]!.cycleKey));
  if (!cycle || cycle.awake) return;
  if (!a.conditions.every(c => logicalDayConditionMatches(s, owner.id, c))) return;
  if (a.effects[0]!.type === 'logical_day_cycle_advance') {
    if (cycle.lastAdvancedRound !== s.round.roundNumber) cycle.advanceRequestedRound = s.round.roundNumber;
  } else cycle.pendingResetDueRound ??= s.round.roundNumber + 1;
}

/** Runs only after the whole boundary and every suspended response have settled. */
export function settleLogicalDayAdvances(s: GameState): void {
  const rt = s.abilityRuntime;
  if (!rt || s.round.activePhase !== 'round_end' || rt.pendingDecision || rt.responseWindows.length || rt.hostRequests.length) return;
  for (const record of Object.values(rt.logicalDayCycles ?? {})) {
    if (record.advanceRequestedRound !== s.round.roundNumber) continue;
    delete record.advanceRequestedRound;
    const cycle = liveLogicalDayCycle(s, record.controllerId, record.cycleKey);
    if (!cycle || cycle.awake || cycle.lastAdvancedRound === s.round.roundNumber) continue;
    const source = s.cards.find(c => c.instanceId === cycle.sourceCardId)!;
    const init = rt.pack.cards[source.definitionId]!.abilities.find(a => a.id === cycle.sourceAbilityId)!.effects[0]!;
    const day = s.ruleOverrides?.logicalDayByPlayer?.[cycle.controllerId];
    if (!Number.isSafeInteger(day) || Number(day) < Number(init.initialDay) || Number(day) > Number(init.maxDay)) throw new Error('Invalid authoritative logical day');
    s.ruleOverrides!.logicalDayByPlayer![cycle.controllerId] = Math.min(Number(day) + 1, Number(init.maxDay));
    cycle.lastAdvancedRound = s.round.roundNumber;
  }
}


/** Structural validity is independent of current liveness: a retired source can remain historical evidence. */
export function validLogicalDayCycleState(s: GameState): boolean {
  if (!validLogicalDayCounterArms(s)) return false;
  const cycles = s.abilityRuntime?.logicalDayCycles;
  if (cycles === undefined) return true;
  if (!cycles || typeof cycles !== 'object' || Array.isArray(cycles)) return false;
  const owners = new Set<string>();
  for (const [key, entry] of Object.entries(cycles)) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) ||
        Object.keys(entry).some(k => !['controllerId', 'cycleKey', 'sourceCardId', 'sourceDefinitionId', 'sourceAbilityId',
          'initializedRound', 'awake', 'advanceRequestedRound', 'lastAdvancedRound', 'pendingResetDueRound', 'roundEndSnapshot', 'climaxPenaltyRound', 'awakeningEventId', 'awakeningRound', 'awakeSettlementEventId'].includes(k)) ||
        typeof entry.controllerId !== 'string' || typeof entry.cycleKey !== 'string' || !entry.cycleKey ||
        key !== `${entry.controllerId}:${entry.cycleKey}` || owners.has(entry.controllerId) || typeof entry.awake !== 'boolean' ||
        !Number.isSafeInteger(entry.initializedRound) || entry.initializedRound !== 1 ||
        !s.players.some(p => p.id === entry.controllerId)) return false;
    owners.add(entry.controllerId);
    const source = s.cards.find(c => c.instanceId === entry.sourceCardId);
    const def = s.abilityRuntime!.pack.cards[entry.sourceDefinitionId] as ExecutableCardDefinition | undefined;
    const ability = def?.abilities.find(a => a.id === entry.sourceAbilityId);
    if (!source || source.ownerPlayerId !== entry.controllerId || source.definitionId !== entry.sourceDefinitionId || !def || def.cardType !== 'master_skill' ||
        !ability || !isLogicalDayInitializationAbility(ability) || ability.effects[0]!.cycleKey !== entry.cycleKey) return false;
    const day = s.ruleOverrides?.logicalDayByPlayer?.[entry.controllerId];
    if (entry.awake) {
      const rt = s.abilityRuntime!;
      if (day !== undefined || typeof entry.awakeningEventId !== 'string' ||
          !Number.isSafeInteger(entry.awakeningRound) || Number(entry.awakeningRound) < entry.initializedRound ||
          Number(entry.awakeningRound) > s.round.roundNumber || entry.awakeSettlementEventId !== entry.awakeningEventId ||
          !doHasProcessedEvent(rt.processedEvents, entry.awakeningEventId)) return false;
      const proof = rt.events.find(e => e.type === 'logical_day_cycle_awakened' &&
        e.details?.eventId === entry.awakeningEventId && e.details?.round === String(entry.awakeningRound) &&
        e.playerId === entry.controllerId && e.abilityId === 'bazett.s1d.awaken' && e.details.cycleKey === entry.cycleKey);
      const fourthDay = s.cards.find(c => c.instanceId === proof?.sourceCardId);
      const awakening = s.cards.find(c => c.instanceId === proof?.cardInstanceId);
      if (!fourthDay || fourthDay.definitionId !== 'master.bazett.skill.s1d' || fourthDay.ownerPlayerId !== entry.controllerId ||
          !awakening || awakening.definitionId !== 'master.bazett.skill.s4' || awakening.generatedBy !== entry.sourceCardId ||
          awakening.ownerPlayerId !== entry.controllerId) return false;
    } else if (entry.awakeningEventId !== undefined || entry.awakeningRound !== undefined || entry.awakeSettlementEventId !== undefined) return false;
    const init = ability.effects[0]!;
    if (!entry.awake && (!Number.isSafeInteger(day) || Number(day) < Number(init.initialDay) || Number(day) > Number(init.maxDay))) return false;
    const boundary = entry.roundEndSnapshot;
    if (boundary !== undefined && (!boundary || typeof boundary !== 'object' || Array.isArray(boundary) ||
        Object.keys(boundary).some(k => !['round', 'day'].includes(k)) || !Number.isSafeInteger(boundary.round) ||
        boundary.round < entry.initializedRound || boundary.round > s.round.roundNumber || !Number.isSafeInteger(boundary.day) ||
        boundary.day < Number(init.initialDay) || boundary.day > Number(init.maxDay))) return false;
    if (entry.lastAdvancedRound !== undefined && (!boundary || entry.lastAdvancedRound > boundary.round)) return false;
    for (const field of ['advanceRequestedRound', 'lastAdvancedRound', 'climaxPenaltyRound'] as const) {
      const value = entry[field];
      if (value !== undefined && (!Number.isSafeInteger(value) || value < entry.initializedRound || value > s.round.roundNumber)) return false;
    }
    if (entry.pendingResetDueRound !== undefined && (!Number.isSafeInteger(entry.pendingResetDueRound) ||
        entry.pendingResetDueRound <= entry.initializedRound || entry.pendingResetDueRound > s.round.roundNumber + 1 || entry.awake)) return false;
  }
  return true;
}


export function isLogicalDayJoinEffect(n: RuleNode): boolean {
  return n.type === 'join_source_skill_card_to_attack_zero_cost' && typeof n.cycleKey === 'string' && !!n.cycleKey &&
    Number.isSafeInteger(n.day) && Number(n.day) >= 1 && Object.keys(n).every(k => ['type', 'cycleKey', 'day'].includes(k));
}

export function isLogicalDayJoinAbility(a: AuthoringAbility): boolean {
  return a.kind === 'phase_action' && a.execution.mode === 'automatic' && !a.execution.allowedOperations.length &&
    a.activation.phase === 'action' && a.activation.opens === 'controller_action_window' &&
    Object.keys(a.activation).every(k => ['phase', 'opens'].includes(k)) && a.effects.length === 1 && isLogicalDayJoinEffect(a.effects[0]!) &&
    a.conditions.length === 1 && isLogicalDayCondition(a.conditions[0]!) && a.conditions[0]!.type === 'logical_day_is' &&
    a.conditions[0]!.cycleKey === a.effects[0]!.cycleKey && a.conditions[0]!.day === a.effects[0]!.day &&
    !a.targets.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length && !Object.keys(a.lifecycle).length &&
    !Object.keys(a.limit).length && !Object.keys(a.visibility).length &&
    Object.keys(a.responseWindow).every(k => ['order', 'passBehavior'].includes(k)) &&
    a.responseWindow.order === 'turn_order' && a.responseWindow.passBehavior === 'decline_this_window';
}

export function logicalDayJoinAvailable(s: GameState, sourceId: string, a: AuthoringAbility, controllerId: string): boolean {
  if (!isLogicalDayJoinAbility(a) || s.round.activePhase !== 'action') return false;
  const source = s.cards.find(c => c.instanceId === sourceId);
  const def = source && s.abilityRuntime?.pack.cards[source.definitionId] as ExecutableCardDefinition | undefined;
  const owner = s.players.find(p => p.id === controllerId);
  const cycle = liveLogicalDayCycle(s, controllerId, String(a.effects[0]!.cycleKey));
  if (!source || !def || !owner || !cycle || cycle.awake || source.zone !== 'skill' || source.ownerPlayerId !== owner.id ||
      source.controllerPlayerId !== owner.id || def.ownerId !== owner.masterCardId ||
      !isActiveAbilitySource(s, sourceId, { allowPlayableSkillZonePassive: true }) ||
      !logicalDayConditionMatches(s, controllerId, a.conditions[0]!)) return false;
  const init = s.abilityRuntime!.pack.cards[cycle.sourceDefinitionId]!.abilities.find(a => a.id === cycle.sourceAbilityId)!.effects[0]!;
  return init.stageDefinitionId === source.definitionId && init.stageDay === a.effects[0]!.day && source.generatedBy === cycle.sourceCardId;
}

export function logicalDayStageCardPlayForbidden(s: GameState, playerId: string, sourceId: string): boolean {
  const source = s.cards.find(c => c.instanceId === sourceId);
  const def = source && s.abilityRuntime?.pack.cards[source.definitionId] as ExecutableCardDefinition | undefined;
  const joinAbility = def?.abilities.find(isLogicalDayJoinAbility);
  if (!source || !def || !joinAbility) return false;
  return !logicalDayConditionMatches(s, playerId, joinAbility.conditions[0]!);
}


export interface LogicalDayCounterArm {
  controllerId: string;
  sourceCardId: string;
  sourceDefinitionId: string;
  sourceAbilityId: string;
  armedRound: number;
}

export function isLogicalDayCounterEffect(n: RuleNode): boolean {
  return n.type === 'arm_next_opponent_attribute_use_defeat' && n.attribute === '\u5b9d\u5177' &&
    n.requireSameLocation === true && Object.keys(n).every(k => ['type', 'attribute', 'requireSameLocation'].includes(k));
}

export function isLogicalDayCounterAbility(a: AuthoringAbility): boolean {
  return a.id === 'bazett.s2.ultimate-counter' && a.kind === 'forced_trigger' && a.execution.mode === 'automatic' && !a.execution.allowedOperations.length &&
    a.activation.trigger === 'on_card_played' && Object.keys(a.activation).length === 1 && a.effects.length === 1 && isLogicalDayCounterEffect(a.effects[0]!) &&
    a.conditions.length === 2 && a.conditions.every(c => Object.keys(c).length === 1) &&
    a.conditions.some(c => c.type === 'source_active') && a.conditions.some(c => c.type === 'event_source_card_is_source') &&
    !a.targets.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length && !Object.keys(a.lifecycle).length &&
    a.limit.type === 'per_game' && a.limit.scope === 'this_card' && a.limit.uses === 1 &&
    Object.keys(a.limit).every(k => ['type', 'scope', 'uses'].includes(k)) && !Object.keys(a.visibility).length &&
    Object.keys(a.responseWindow).every(k => ['order', 'passBehavior'].includes(k)) &&
    a.responseWindow.order === 'turn_order' && a.responseWindow.passBehavior === 'decline_this_window';
}

export function logicalDayCounterSourceLive(s: GameState, arm: LogicalDayCounterArm): boolean {
  const source = s.cards.find(c => c.instanceId === arm.sourceCardId);
  const def = source && s.abilityRuntime?.pack.cards[source.definitionId] as ExecutableCardDefinition | undefined;
  const owner = s.players.find(p => p.id === arm.controllerId && p.status === 'active');
  return !!source && !!def && !!owner && owner.masterCardId === 'master.bazett' &&
    source.definitionId === 'master.bazett.skill.s2' && source.definitionId === arm.sourceDefinitionId &&
    source.ownerPlayerId === owner.id && source.controllerPlayerId === owner.id && def.ownerId === owner.masterCardId &&
    def.cardType === 'master_skill' && ['field', 'attack_area'].includes(source.zone) &&
    s.abilityRuntime?.cardState[source.instanceId]?.active === true && s.abilityRuntime.cardState[source.instanceId]?.faceDown !== true &&
    def.abilities.some(a => a.id === arm.sourceAbilityId && isLogicalDayCounterAbility(a));
}

export function validLogicalDayCounterArms(s: GameState): boolean {
  const arms = s.abilityRuntime?.logicalDayCounterArms;
  if (arms === undefined) return true;
  if (!arms || typeof arms !== 'object' || Array.isArray(arms)) return false;
  return Object.entries(arms).every(([key, arm]) => {
    if (!arm || typeof arm !== 'object' || Array.isArray(arm) || key !== arm.sourceCardId ||
        Object.keys(arm).some(k => !['controllerId', 'sourceCardId', 'sourceDefinitionId', 'sourceAbilityId', 'armedRound'].includes(k)) ||
        !Number.isSafeInteger(arm.armedRound) || arm.armedRound < 1 || arm.armedRound > s.round.roundNumber ||
        !logicalDayCounterSourceLive(s, arm)) return false;
    const rt = s.abilityRuntime!;
    const sameRoundFact = arm.armedRound === s.round.roundNumber && rt.attackPlayFacts?.some(f =>
      f.round === arm.armedRound && f.instanceId === arm.sourceCardId && f.definitionId === arm.sourceDefinitionId &&
      f.playerId === arm.controllerId && !f.faceDown);
    const residualProof = arm.armedRound < s.round.roundNumber && bazettSwordPrivileges(s,arm.sourceCardId).residual &&
      rt.cardState[arm.sourceCardId]?.playedRound === arm.armedRound &&
      rt.events.some(e=>e.type==='bazett_counter_armed' && e.sourceCardId===arm.sourceCardId && e.playerId===arm.controllerId &&
        e.abilityId===arm.sourceAbilityId && e.details?.round===String(arm.armedRound) &&
        !!e.details.playEventId && doHasProcessedEvent(rt.processedEvents, e.details.playEventId));
    if (!sameRoundFact && !residualProof) return false;
    const source = s.cards.find(c => c.instanceId === arm.sourceCardId);
    const def = source && s.abilityRuntime!.pack.cards[source.definitionId];
    return !!source && !!def && source.ownerPlayerId === arm.controllerId && source.definitionId === arm.sourceDefinitionId &&
      def.abilities.some(a => a.id === arm.sourceAbilityId && isLogicalDayCounterAbility(a));
  });
}



export function isBazettDayVictoryReward(definitionId: string, a: AuthoringAbility): boolean {
  const day = definitionId === 'master.bazett.skill.s1c' && (a.id === 'bazett.s1c.win-vp' || a.id === 'bazett.s1c.win-vp.settle') ? 2 :
    definitionId === 'master.bazett.skill.s5' && (a.id === 'bazett.s5.win-vp' || a.id === 'bazett.s5.win-vp.settle') ? 3 : undefined;
  if (day === undefined || a.execution.mode !== 'automatic' || a.execution.allowedOperations.length || a.bindings?.length ||
      a.targets.length || a.cost.length || a.creates.length || a.ruleModifiers.length ||
      Object.keys(a.lifecycle).length || Object.keys(a.limit).length || Object.keys(a.visibility).length ||
      !Object.keys(a.responseWindow).every(key => ['order', 'passBehavior'].includes(key)) ||
      (a.responseWindow.order !== undefined && a.responseWindow.order !== 'turn_order') ||
      (a.responseWindow.passBehavior !== undefined && a.responseWindow.passBehavior !== 'decline_this_window')) return false;
  const dayGate = (c: RuleNode | undefined) => !!c && isLogicalDayCondition(c) &&
    c.type === 'logical_day_is' && c.cycleKey === 'bazett.lost-in-time' && c.day === day;
  const phaseGate = (c: RuleNode | undefined) => dayGate(c);
  if (a.kind === 'phase_action') {
    const activation = a.activation;
    return activation.phase === 'combat' && activation.opens === 'controller_combat_action_window' &&
      Object.keys(activation).every(key => ['phase', 'opens', 'requiresSourceState'].includes(key)) &&
      (activation.requiresSourceState === undefined || activation.requiresSourceState === 'active') &&
      a.conditions.length === 1 && phaseGate(a.conditions[0]) && a.effects.length === 0;
  }
  if (a.kind === 'forced_trigger') {
    const baseId = a.id.slice(0, -'.settle'.length);
    const conditions = [...a.conditions];
    const sourceIndex = conditions.findIndex(c => c.type === 'source_phase_ability_used_this_round' && c.abilityId === baseId &&
      Object.keys(c).every(key => ['type', 'abilityId'].includes(key)));
    if (sourceIndex < 0) return false;
    conditions.splice(sourceIndex, 1);
    const reward = a.effects[0];
    return a.activation.trigger === 'after_controller_wins_battle' &&
      Object.keys(a.activation).every(key => ['trigger', 'requiresSourceState'].includes(key)) &&
      (a.activation.requiresSourceState === undefined || a.activation.requiresSourceState === 'active') &&
      conditions.length === 1 && phaseGate(conditions[0]) && a.effects.length === 1 && !!reward &&
      reward.type === 'adjust_victory_points' && reward.amount === day && Object.keys(reward).length === 2;
  }
  return false;
}
export function isLogicalDayResetEffect(n: RuleNode): boolean {
  return n.type === 'logical_day_cycle_resolve_reset' && typeof n.cycleKey === 'string' && !!n.cycleKey &&
    Number.isSafeInteger(n.rewardVp) && Number(n.rewardVp) >= 0 &&
    Object.keys(n).every(k => ['type', 'cycleKey', 'rewardVp'].includes(k));
}

export function isLogicalDayResetAbility(a: AuthoringAbility): boolean {
  return a.effects.length === 1 && isLogicalDayResetEffect(a.effects[0]!) && a.activation.trigger === 'round_start' &&
    Object.keys(a.activation).length === 1 && a.kind === 'forced_trigger' && a.execution.mode === 'automatic' &&
    a.execution.allowedOperations.length === 0 && !a.conditions.length && !a.targets.length && !a.cost.length &&
    !a.creates.length && !a.ruleModifiers.length && !Object.keys(a.lifecycle).length && !Object.keys(a.limit).length &&
    !Object.keys(a.visibility).length && Object.keys(a.responseWindow).every(k => ['order', 'passBehavior'].includes(k)) &&
    a.responseWindow.order === 'turn_order' && a.responseWindow.passBehavior === 'decline_this_window';
}

export function logicalDayResetPlan(s: GameState, ctx: EffectContext, a: AuthoringAbility): { key: string; rewardVp: number } | undefined {
  const source = s.cards.find(c => c.instanceId === ctx.sourceCardId);
  const def = source && s.abilityRuntime?.pack.cards[source.definitionId] as ExecutableCardDefinition | undefined;
  const owner = s.players.find(p => p.id === ctx.controllerId);
  if (!source || !def || !owner || !isLogicalDayResetAbility(a) || ctx.event?.type !== 'round_start' || !ctx.event.id ||
      (s.round.activePhase !== 'round_start' && (ctx.event.id !== `round-start:${s.round.roundNumber}` || !doHasProcessedEvent(s.abilityRuntime!.processedEvents, ctx.event.id))) ||
      source.ownerPlayerId !== owner.id || source.controllerPlayerId !== owner.id ||
      def.ownerId !== owner.masterCardId || !isActiveAbilitySource(s, source.instanceId)) throw new Error('Invalid logical-day reset source or event');
  const effect = a.effects[0]!;
  const cycle = liveLogicalDayCycle(s, owner.id, String(effect.cycleKey));
  if (!cycle || cycle.awake || cycle.pendingResetDueRound === undefined || cycle.pendingResetDueRound > s.round.roundNumber) return undefined;
  return { key: `${owner.id}:${effect.cycleKey}`, rewardVp: Number(effect.rewardVp) };
}



/** Print-locked restart paths; do not grant extra work by using the clock nodes on another card. */
export function isBazettRestartAbility(definitionId: string, a: AuthoringAbility): boolean {
  const effect = a.effects[0];
  if (effect?.cycleKey !== 'bazett.lost-in-time' || a.bindings?.length) return false;
  if (definitionId === 'master.bazett.skill.s3' && a.id === 'bazett.s3.reset')
    return effect.rewardVp === 1 && isLogicalDayResetAbility(a);
  if (effect.type !== 'logical_day_cycle_schedule_reset' || !isLogicalDayBoundaryAbility(a)) return false;
  if (definitionId === 'master.bazett.skill.s1a' && a.id === 'bazett.s1a.loss-reset')
    return a.activation.trigger === 'after_controller_loses_battle';
  return definitionId === 'master.bazett.skill.s1d' && a.id === 'bazett.s1d.round-end-reset' &&
    a.activation.trigger === 'round_end' && a.conditions.some(c => c.type === 'logical_day_is' && c.day === 4);
}function isEmptyForcedClockEnvelope(a: AuthoringAbility, trigger: string): boolean {
  return a.kind === 'forced_trigger' && a.execution.mode === 'automatic' && !a.execution.allowedOperations.length &&
    a.activation.trigger === trigger && Object.keys(a.activation).length === 1 && a.effects.length === 1 &&
    !a.conditions.length && !a.targets.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length &&
    !Object.keys(a.lifecycle).length && !Object.keys(a.limit).length && !Object.keys(a.visibility).length &&
    Object.keys(a.responseWindow).every(k => ['order', 'passBehavior'].includes(k)) &&
    a.responseWindow.order === 'turn_order' && a.responseWindow.passBehavior === 'decline_this_window';
}

export function isLogicalDayAwakenEffect(n: RuleNode): boolean {
  return n.type === 'logical_day_cycle_awaken' && typeof n.cycleKey === 'string' && !!n.cycleKey &&
    Number.isSafeInteger(n.day) && Number(n.day) >= 1 && Object.keys(n).every(k => ['type', 'cycleKey', 'day'].includes(k));
}
export function isLogicalDayAwakenAbility(a: AuthoringAbility): boolean {
  return isEmptyForcedClockEnvelope(a, 'after_controller_wins_battle') && isLogicalDayAwakenEffect(a.effects[0]!);
}
export function isLogicalDayAwakeSettlementEffect(n: RuleNode): boolean {
  return n.type === 'restore_command_seals_return_definition_to_skill' && typeof n.cycleKey === 'string' && !!n.cycleKey &&
    typeof n.definitionId === 'string' && !!n.definitionId && n.commandSeals === 'initial_capacity' &&
    Object.keys(n).every(k => ['type', 'cycleKey', 'definitionId', 'commandSeals'].includes(k));
}
export function isLogicalDayAwakeSettlementAbility(a: AuthoringAbility): boolean {
  return isEmptyForcedClockEnvelope(a, 'after_logical_day_cycle_awakened') && isLogicalDayAwakeSettlementEffect(a.effects[0]!);
}

export function logicalDayAwakenCycle(s: GameState, sourceId: string, a: AuthoringAbility, controllerId: string): LogicalDayCycleState | undefined {
  if (a.id !== 'bazett.s1d.awaken' || !isLogicalDayAwakenAbility(a) || a.effects[0]?.cycleKey !== 'bazett.lost-in-time' ||
      a.effects[0]?.day !== 4 || a.bindings?.length) return undefined;
  const source = s.cards.find(c => c.instanceId === sourceId);
  const def = source && s.abilityRuntime?.pack.cards[source.definitionId] as ExecutableCardDefinition | undefined;
  const owner = s.players.find(p => p.id === controllerId);
  if (!source || source.definitionId !== 'master.bazett.skill.s1d' || !def || !owner || owner.masterCardId !== 'master.bazett' ||
      def.cardType !== 'master_skill' || def.ownerId !== owner.masterCardId ||
      source.ownerPlayerId !== owner.id || source.controllerPlayerId !== owner.id || !isActiveAbilitySource(s, sourceId)) return undefined;
  const cycle = liveLogicalDayCycle(s, owner.id, String(a.effects[0]!.cycleKey));
  return cycle && !cycle.awake && s.ruleOverrides?.logicalDayByPlayer?.[owner.id] === a.effects[0]!.day ? cycle : undefined;
}


/** Closed set of printed source profiles. The shared prerequisite and limit readers retain authority. */
export function isBazettSwordProfile(definitionId: string, a: AuthoringAbility): boolean {
  const e = a.effects[0];
  if (!e || e.targetDefinitionId !== 'master.bazett.skill.s2' || e.ignorePerGamePlayLimit !== true ||
      a.kind !== 'passive' || a.execution.mode !== 'automatic' || a.execution.allowedOperations.length ||
      Object.keys(a.activation).length || a.effects.length !== 1 || a.bindings?.length ||
      a.conditions.length || a.targets.length || a.cost.length || a.creates.length || a.ruleModifiers.length ||
      Object.keys(a.lifecycle).length || Object.keys(a.limit).length || Object.keys(a.visibility).length ||
      Object.keys(a.responseWindow).length !== 2 || a.responseWindow.order !== 'turn_order' ||
      a.responseWindow.passBehavior !== 'decline_this_window') return false;
  if (definitionId === 'master.bazett.skill.s1c' && a.id === 'bazett.s1c.fragarach-window')
    return e.type === 'logical_day_definition_play_override' && e.cycleKey === 'bazett.lost-in-time' && e.day === 2 &&
      e.requirementType === 'skill_zone_mana_at_least' && e.requirementValue === 8 && Object.keys(e).length === 7;
  return definitionId === 'master.bazett.skill.ascension' && a.id === 'bazett.ascension.fragarach-persistence' &&
    e.type === 'source_bound_definition_persistence_override' && e.grantResidual === true && Object.keys(e).length === 4;
}

export function bazettSwordPrivileges(s: GameState, sourceId: string): { dayTwo: boolean; residual: boolean } {
  const rt = s.abilityRuntime;
  const sword = s.cards.find(c => c.instanceId === sourceId);
  if (!rt || sword?.definitionId !== 'master.bazett.skill.s2') return { dayTwo:false, residual:false };
  const owner = s.players.find(p => p.id === sword.ownerPlayerId && p.id === sword.controllerPlayerId &&
    p.status === 'active' && p.masterCardId === 'master.bazett');
  const supplier = s.cards.find(c => c.instanceId === sword.generatedBy && c.definitionId === 'master.bazett.skill.s1' &&
    c.ownerPlayerId === owner?.id);
  if (!owner || !supplier) return { dayTwo:false, residual:false };
  const ownsProfile = (definitionId: string, strictGrant: boolean) => s.cards.some(c => {
    if (c.definitionId !== definitionId || c.ownerPlayerId !== owner.id || c.controllerPlayerId !== owner.id ||
        !isActiveAbilitySource(s,c.instanceId) ||
        (strictGrant && (c.instanceId !== 'master-ascension:'+owner.id+':'+definitionId || !c.generatedBy))) return false;
    return rt.pack.cards[definitionId]?.abilities.some(a=>isBazettSwordProfile(definitionId,a)) === true;
  });
  const dayTwo = logicalDayConditionMatches(s,owner.id,{type:'logical_day_is',cycleKey:'bazett.lost-in-time',day:2}) &&
    ownsProfile('master.bazett.skill.s1c',false);
  return { dayTwo, residual: ownsProfile('master.bazett.skill.ascension',true) };
}

export function isBazettClimaxPenalty(definitionId: string, a: AuthoringAbility): boolean {
  const e = a.effects[0];
  return definitionId === 'master.bazett.skill.s1a' && a.id === 'bazett.s1a.climax-penalty' &&
    a.kind === 'forced_trigger' && a.execution.mode === 'automatic' && !a.execution.allowedOperations.length &&
    !a.bindings?.length && a.activation.trigger === 'round_end' && Object.keys(a.activation).length === 1 &&
    a.conditions.length === 2 && a.conditions.some(c=>c.type==='round_is_climax' && Object.keys(c).length===1) &&
    a.conditions.some(c=>isLogicalDayCondition(c) && c.type==='logical_cycle_awake_is' && c.expected===false && c.cycleKey==='bazett.lost-in-time') &&
    a.effects.length === 1 && e?.type === 'adjust_victory_points' && e.amount === -5 && Object.keys(e).length === 2 &&
    !a.targets.length && !a.cost.length && !a.creates.length && !a.ruleModifiers.length &&
    !Object.keys(a.lifecycle).length && !Object.keys(a.limit).length && !Object.keys(a.visibility).length &&
    Object.keys(a.responseWindow).length===2 && a.responseWindow.order==='turn_order' && a.responseWindow.passBehavior==='decline_this_window';
}