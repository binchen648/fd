import {indiaJudgmentPower} from './peperoncino-era-cycle';
import type { GameState } from '../schema/game';
import { ACTIVE_CARD_SOURCE_VALIDITY_POLICY_ID, evaluateCardSourceValidity, isActiveCardSource } from '../core/card-source-state';
import { doEventsOfType, doSomeEventOfType, doHasProcessedEvent } from '../do-incremental-capture';
import { committedFaceUpAttackPlayIndex } from './attack-entry-facts';
import { restartBoundaries } from './round-restart-provenance';
import { clearTransientCardTransformState } from './card-instance-state';
import type { AbilityEvent, AuthoringAbility, AuthoringCard, EffectContext, ExecutableCardDefinition, PlayerId, SafeEvent } from './types';

export const OUTER_GOD_LIFE_CATEGORY = 'outer_god_life' as const;

function keysAre(value: Record<string, unknown>, expected: string[]): boolean {
  const actual = Object.keys(value).sort(); const wanted = [...expected].sort();
  return actual.length === wanted.length && actual.every((key, index) => key === wanted[index]);
}
export function hasOuterGodLifeCategory(card: AuthoringCard | undefined): boolean {
  return card?.cardFace.semanticCategory === OUTER_GOD_LIFE_CATEGORY;
}
export function isOuterGodLifeAbilityCandidate(ability: AuthoringAbility): boolean {
  return ability.effects.some((effect) => effect.type === 'adjust_round_total_power' || effect.type === 'schedule_source_card_return');
}
export function isOuterGodLifeAbilitySemantic(ability: AuthoringAbility): boolean {
  if (!isOuterGodLifeAbilityCandidate(ability) || ability.execution.mode !== 'automatic' || ability.execution.allowedOperations.length) return false;
  const isCombatPhaseAction = ability.kind === 'phase_action' &&
    ability.activation.phase === 'combat' && ability.activation.opens === 'controller_combat_action_window' && ability.activation.requiresSourceState === 'active' &&
    keysAre(ability.activation, ['phase', 'opens', 'requiresSourceState']);
  const isImmediatePlayTrigger = ability.kind === 'forced_trigger' &&
    ability.activation.trigger === 'on_card_played' && ability.activation.requiresSourceState === 'active' &&
    keysAre(ability.activation, ['trigger', 'requiresSourceState']);
  if (!isCombatPhaseAction && !isImmediatePlayTrigger) return false;
  if (ability.conditions.length || ability.targets.length || ability.cost.length || ability.creates.length || ability.ruleModifiers.length ||
    Object.keys(ability.lifecycle).length || Object.keys(ability.limit).length) return false;
  const responseKeys = Object.keys(ability.responseWindow);
  if (responseKeys.some((key) => !['order', 'passBehavior'].includes(key)) ||
    (ability.responseWindow.order !== undefined && ability.responseWindow.order !== 'turn_order') ||
    (ability.responseWindow.passBehavior !== undefined && ability.responseWindow.passBehavior !== 'decline_this_window')) return false;
  if (ability.effects.length !== 2) return false;
  const power = ability.effects[0]!; const returned = ability.effects[1]!;
  return power.type === 'adjust_round_total_power' && power.amount === 6 && power.dedupe === true &&
    Array.isArray(power.recipients) && power.recipients.length === 2 && power.recipients[0] === 'controller' && power.recipients[1] === 'source_servant_owner' &&
    keysAre(power, ['type', 'recipients', 'amount', 'dedupe']) &&
    returned.type === 'schedule_source_card_return' && returned.recipient === 'source_servant_owner' &&
    keysAre(returned, ['type', 'recipient']);
}

function runtime(state: GameState) {
  if (!state.abilityRuntime) throw new Error('Outer-God-Life requires initialized ability runtime');
  return state.abilityRuntime;
}
function sourceAndRecipient(state: GameState, sourceCardId: string, requireLiveRecipient = false) {
  const source = state.cards.find((card) => card.instanceId === sourceCardId);
  if (!source) throw new Error('Outer-God-Life source card is missing');
  const definition = runtime(state).pack.cards[source.definitionId] as ExecutableCardDefinition | undefined;
  if (!definition || !['servant_skill', 'servant_deck_card'].includes(definition.cardType) || !hasOuterGodLifeCategory(definition) || !definition.ownerId) {
    throw new Error('Outer-God-Life source definition is not structurally eligible');
  }
  const recipients = state.players.filter((player) =>
    player.servantCardId === definition.ownerId && (!requireLiveRecipient || player.status === 'active'));
  if (recipients.length !== 1) throw new Error('Outer-God-Life source servant owner relationship is invalid');
  return { source, definition, recipient: recipients[0]! };
}

export function applyOuterGodLifeUse(state: GameState, ctx: EffectContext, ability: AuthoringAbility): void {
  if (!isOuterGodLifeAbilitySemantic(ability)) throw new Error('Unsupported Outer-God-Life semantic shape');
  const r = runtime(state); const { source, recipient } = sourceAndRecipient(state, ctx.sourceCardId, true);
  const sourceState = r.cardState[source.instanceId];
  if (!isActiveCardSource(state, source.instanceId)) {
    throw new Error('Outer-God-Life source must remain active');
  }
  if (source.controllerPlayerId !== ctx.controllerId) throw new Error('Outer-God-Life controller changed before resolution');
  const grant: SafeEvent = {
    type: OUTER_GOD_LIFE_POWER_GRANTED, roundNumber: state.round.roundNumber,
    sourceCardId: source.instanceId, abilityId: ability.id, controllerId: ctx.controllerId,
    playerId: recipient.id, delta: 6,
    details: {
      definitionId: source.definitionId, ownerAtInstall: source.ownerPlayerId,
      playSequence: String(sourceState?.playedAtSequence ?? 0),
      ...(source.generatedBy ? { generatedBy: source.generatedBy } : {}),
    },
    ...(ctx.event ? { triggerEventId: ctx.event.id } : {}),
  };
  // A replay of the same physical activation is not a second +6. A fresh
  // genuine play has its own sequence; independent physical sources stack.
  if (!outerGodLifeGrants(state).some(e =>
      grantIdentity(e) === grantIdentity(grant))) {
    r.abilityUsage[grantInvocationKey(grant)] = 1;
    r.events.push(grant);
  }
  if (!source.generatedBy && !r.pendingSourceCardReturns.some((entry) => entry.sourceCardId === source.instanceId && entry.round === state.round.roundNumber)) {
    r.pendingSourceCardReturns.push({ sourceCardId: source.instanceId, abilityId: ability.id, recipientPlayerId: recipient.id, round: state.round.roundNumber });
  }
}

const OUTER_GOD_LIFE_POWER_GRANTED = 'outer_god_life_power_granted';
const OUTER_GOD_LIFE_RETURN_SETTLED = 'outer_god_life_return_settled';
const INVOCATION_PREFIX = 'outer-life-invocation:';
function outerGodLifeGrants(state: GameState): SafeEvent[] {
  return doEventsOfType(runtime(state).events, OUTER_GOD_LIFE_POWER_GRANTED)
    .filter(e => e.type === OUTER_GOD_LIFE_POWER_GRANTED);
}
function currentOuterGodLifeGrants(state: GameState): SafeEvent[] {
  const r = runtime(state), round = state.round.roundNumber;
  const all = outerGodLifeGrants(state).filter(e => e.roundNumber === round);
  if (!all.length) return all;
  const boundaries = restartBoundaries(state)?.get(round) ?? [];
  const boundary = boundaries[boundaries.length - 1];
  return boundary === undefined ? all : all.filter(e => r.events.lastIndexOf(e) > boundary);
}
function grantInvocationKey(e: SafeEvent): string {
  return INVOCATION_PREFIX + JSON.stringify([e.roundNumber,e.sourceCardId,e.abilityId,e.controllerId,
    e.playerId,e.details?.definitionId,e.details?.ownerAtInstall,e.details?.playSequence,
    e.details?.generatedBy??null,e.triggerEventId??null]);
}
function returnRows(state: GameState): SafeEvent[] {
  return doEventsOfType(runtime(state).events, OUTER_GOD_LIFE_RETURN_SETTLED)
    .filter(e => e.type === OUTER_GOD_LIFE_RETURN_SETTLED);
}
function matchesReturn(e: SafeEvent, sourceCardId: string, abilityId: string, recipient: string, round: number): boolean {
  return e.sourceCardId === sourceCardId && e.abilityId === abilityId && e.playerId === recipient && e.roundNumber === round;
}
function grantIdentity(event: SafeEvent): string {
  return JSON.stringify([event.roundNumber, event.sourceCardId, event.abilityId,
    event.details?.playSequence]);
}

/** Committed round bonuses remain separate from live physical-source bonuses. */
export function liveRoundTotalPowerAdjustment(state: GameState, playerId: PlayerId): number {
  const r = state.abilityRuntime;
  if (!r) return 0;
  const round = state.round.roundNumber;
  let total = r.roundTotalPowerAdjustments.round === round ? r.roundTotalPowerAdjustments.byPlayer[playerId] ?? 0 : 0;
  // Games without any currently active matching physical source cannot gain a live grant.
  // Avoid scanning the append-only game history on ordinary combat/projection reads.
  if (!state.cards.some(c => hasOuterGodLifeCategory(r.pack.cards[c.definitionId]) && isActiveCardSource(state,c.instanceId))) return total;
  for (const e of currentOuterGodLifeGrants(state)) {
    if (e.roundNumber !== round || (e.controllerId !== playerId && e.playerId !== playerId) ||
        !e.sourceCardId || !e.abilityId || !e.controllerId || !e.details?.definitionId) continue;
    if (doSomeEventOfType(r.events, 'attack_closed',closed => closed.type === 'attack_closed' &&
      closed.sourceCardId === e.sourceCardId && r.events.lastIndexOf(closed) > r.events.lastIndexOf(e))) continue;
    if (String(r.cardState[e.sourceCardId]?.playedAtSequence ?? 0) !== e.details.playSequence ||
        state.cards.find(c=>c.instanceId===e.sourceCardId)?.ownerPlayerId!==e.details.ownerAtInstall ||
        !evaluateCardSourceValidity(state, {
          policyId: ACTIVE_CARD_SOURCE_VALIDITY_POLICY_ID,
          sourceCardInstanceId: e.sourceCardId,
          sourceAbilityId: e.abilityId,
          controllerPlayerId: e.controllerId,
          sourceDefinitionIdAtInstall: e.details.definitionId,
        }).valid) continue;
    total += 6;
  }
  return total;
}

export function roundTotalPowerAdjustment(state: GameState, playerId: PlayerId): number {
  return indiaJudgmentPower(state, playerId) + liveRoundTotalPowerAdjustment(state, playerId);
}

/** Signed source grants retain historical facts even after the source has closed. */
export function validOuterGodLifePowerGrantsForRestore(state: GameState): boolean {
  const r = runtime(state), seen = new Set<string>();
  const all = outerGodLifeGrants(state);
  if (all.length && !restartBoundaries(state)) return false;
  const current = new Set(currentOuterGodLifeGrants(state));
  const invocationKeys = new Set<string>();
  const terminalRows = returnRows(state);
  const phaseUseKeys = new Set<string>();
  for (const e of all) {
    const details = e.details;
    if (!e.sourceCardId || !e.controllerId || !e.playerId || !e.abilityId ||
        e.delta !== 6 || !Number.isSafeInteger(e.roundNumber) || e.roundNumber! < 1 ||
        e.roundNumber! > state.round.roundNumber || !details ||
        typeof details.definitionId !== 'string' || typeof details.ownerAtInstall !== 'string' ||
        typeof details.playSequence !== 'string' || !/^(0|[1-9]\d*)$/.test(details.playSequence) ||
        !Number.isSafeInteger(Number(details.playSequence)) || Number(details.playSequence) > r.sequence ||
        !keysAre(details, ['definitionId', 'ownerAtInstall', 'playSequence', ...(details.generatedBy ? ['generatedBy'] : [])]) ||
        seen.has(grantIdentity(e))) return false;
    seen.add(grantIdentity(e));
    const invocationKey = grantInvocationKey(e);
    if (r.abilityUsage[invocationKey] !== 1 || invocationKeys.has(invocationKey)) return false;
    invocationKeys.add(invocationKey);
    const def = r.pack.cards[details.definitionId] as ExecutableCardDefinition | undefined;
    const ability = def?.abilities.find(a => a.id === e.abilityId);
    if (!hasOuterGodLifeCategory(def) || !ability || !isOuterGodLifeAbilitySemantic(ability) ||
        !state.players.some(p => p.id === e.playerId && p.servantCardId === def?.ownerId) ||
        !state.players.some(p => p.id === e.controllerId) || !state.players.some(p => p.id === details.ownerAtInstall)) return false;
    const source = state.cards.find(c => c.instanceId === e.sourceCardId);
    if (current.has(e) && source && isActiveCardSource(state, source.instanceId) &&
        String(r.cardState[source.instanceId]?.playedAtSequence ?? 0) === details.playSequence &&
        source.controllerPlayerId === e.controllerId && source.ownerPlayerId !== details.ownerAtInstall) return false;
    if (details.generatedBy) {
      if (typeof details.generatedBy !== 'string' || e.controllerId!==details.ownerAtInstall) return false;
      const producer=state.cards.find(c=>c.instanceId===details.generatedBy);
      const producerDef=producer&&r.pack.cards[producer.definitionId] as ExecutableCardDefinition|undefined;
      if (!producerDef || producerDef.ownerId!==def?.ownerId ||
          !producerDef.abilities.some(a=>a.effects.some(effect=>effect.type==='molay_tempt_location'||effect.type==='molay_friday_preparation'))) return false;
      const activation = doEventsOfType(r.events, 'molay_temporary_outer_life_activated').filter(a =>
        a.type === 'molay_temporary_outer_life_activated' && a.cardInstanceId === e.sourceCardId && a.sourceCardId === details.generatedBy && a.playerId === e.controllerId);
      if (activation.length !== 1 || activation[0]!.roundNumber !== e.roundNumber ||
          r.events.indexOf(activation[0]!) !== r.events.indexOf(e)+1 || e.triggerEventId !== undefined ||
          (source && String(r.cardState[source.instanceId]?.playedAtSequence ?? 0) !== details.playSequence) ||
          (source
        ? source.generatedBy !== details.generatedBy || source.definitionId !== details.definitionId
        : !doSomeEventOfType(r.events, 'molay_temporary_outer_life_dissolved',a =>
          a.type === 'molay_temporary_outer_life_dissolved' && a.cardInstanceId === e.sourceCardId && a.sourceCardId === details.generatedBy && r.events.indexOf(a)>r.events.indexOf(activation[0]!)))) return false;
    } else {
      if (!source || source.generatedBy || source.definitionId !== details.definitionId) return false;
      // Historical phase-use and attack-play ledgers expire naturally; only
      // current-round grants must still agree with those witnesses.
      if (current.has(e)) {
        if (ability.kind === 'phase_action') {
          const phaseKey=e.sourceCardId+':'+e.abilityId;
          if (r.usedAbilities[phaseKey] !== e.roundNumber ||
              r.abilityUsage['phase_action:'+e.roundNumber+':'+phaseKey] !== 1 ||
              phaseUseKeys.has(phaseKey) ||
              String(r.cardState[e.sourceCardId]?.playedAtSequence ?? 0) !== details.playSequence) return false;
          phaseUseKeys.add(phaseKey);
        } else {
          if (!e.triggerEventId || !doHasProcessedEvent(r.processedEvents, e.triggerEventId)) return false;
          const physical={instanceId:e.sourceCardId,definitionId:details.definitionId};
          const matchedIndexes=(r.attackPlayFacts??[]).flatMap((_,index)=>
            committedFaceUpAttackPlayIndex(state,physical,e.controllerId!,index)!==undefined?[index]:[]);
          const related=[...current].filter(x=>x.sourceCardId===e.sourceCardId&&x.abilityId===e.abilityId&&x.controllerId===e.controllerId);
          if (!matchedIndexes.length || related.length>matchedIndexes.length) return false;
          const last=matchedIndexes[matchedIndexes.length-1]!;
          if (matchedIndexes.length===1 &&
              !(r.attackPlayFacts??[]).slice(last+1).some(f=>f.instanceId===e.sourceCardId) &&
              String(r.cardState[e.sourceCardId]?.playedAtSequence??0)!==details.playSequence) return false;
        }
      }
    }
  }
  for (const key of Object.keys(r.abilityUsage)) {
    if (key.startsWith(INVOCATION_PREFIX) && !invocationKeys.has(key)) return false;
  }
  for (const row of terminalRows) {
    if (!row.sourceCardId || !row.abilityId || !row.playerId || !row.roundNumber ||
        !row.triggerEventId || !row.battlePhaseResolutionId ||
        row.details?.disposition !== 'returned' && row.details?.disposition !== 'skipped' ||
        !keysAre(row.details!,['disposition','grantKeys']) ||
        !doHasProcessedEvent(r.processedEvents,row.triggerEventId) ||
        row.triggerEventId!==row.battlePhaseResolutionId+':after_battle_ended' ||
        row.battlePhaseResolutionId!=='battle-phase:'+row.roundNumber ||
        terminalRows.filter(x=>matchesReturn(x,row.sourceCardId!,row.abilityId!,row.playerId!,row.roundNumber!)).length!==1) return false;
    const sourceGrants = all.filter(e=>!e.details?.generatedBy &&
      matchesReturn(e,row.sourceCardId!,row.abilityId!,row.playerId!,row.roundNumber!) &&
      r.events.indexOf(e)<r.events.indexOf(row));
    if (!sourceGrants.length || row.details?.grantKeys!==JSON.stringify(sourceGrants.map(grantInvocationKey))) return false;
  }
  for (const e of all) {
    if (e.details?.generatedBy) continue;
    const pending = r.pendingSourceCardReturns.filter(row => row.round===e.roundNumber &&
      row.sourceCardId===e.sourceCardId && row.abilityId===e.abilityId && row.recipientPlayerId===e.playerId);
    const settled = terminalRows.filter(row => matchesReturn(row,e.sourceCardId!,e.abilityId!,e.playerId!,e.roundNumber!) &&
      r.events.indexOf(row)>r.events.indexOf(e));
    if (pending.length+settled.length!==1) return false;
  }
  const trackingStart = r.outerGodLifeTrackingStartRound;
  if (trackingStart !== undefined) {
    if (!Number.isSafeInteger(trackingStart) || trackingStart < 1 || trackingStart > state.round.roundNumber) return false;
    const grants = outerGodLifeGrants(state);
    for (const activation of doEventsOfType(r.events, 'molay_temporary_outer_life_activated')) {
      if (activation.type !== 'molay_temporary_outer_life_activated' || (activation.roundNumber ?? 0) < trackingStart) continue;
      if (!grants.some(e => e.roundNumber === activation.roundNumber && e.sourceCardId === activation.cardInstanceId &&
          e.controllerId === activation.playerId && e.details?.generatedBy === activation.sourceCardId)) return false;
    }
    for (const pending of r.pendingSourceCardReturns) {
      if (pending.round >= trackingStart && !grants.some(e => e.roundNumber === pending.round &&
          e.sourceCardId === pending.sourceCardId && e.abilityId === pending.abilityId && e.playerId === pending.recipientPlayerId)) return false;
    }
    for (const source of state.cards) {
      if (!source.generatedBy || !hasOuterGodLifeCategory(r.pack.cards[source.definitionId])) continue;
      if ((r.cardState[source.instanceId]?.playedRound ?? 0) >= trackingStart &&
          !grants.some(e => e.sourceCardId === source.instanceId && e.details?.generatedBy === source.generatedBy)) return false;
    }
  }
  return true;
}

export function settlePendingSourceCardReturns(state: GameState, event: AbilityEvent): void {
  if (event.type !== 'after_battle_ended') return;
  const r = runtime(state); const due = r.pendingSourceCardReturns.filter((entry) => entry.round === state.round.roundNumber);
  if (!due.length) return;
  if (!event.battlePhaseResolutionId) throw new Error('Outer-God-Life return requires authoritative battle-terminal provenance');
  for (const entry of due) {
    const { source, definition, recipient } = sourceAndRecipient(state, entry.sourceCardId);
    if (recipient.id !== entry.recipientPlayerId || definition.ownerId !== recipient.servantCardId) throw new Error('Outer-God-Life return recipient relationship changed');
    if (source.generatedBy) throw new Error('Derived Outer-God-Life sources do not use the ordinary return path');
    const sourceState = r.cardState[source.instanceId];
    const grants = outerGodLifeGrants(state).filter(e =>
      !e.details?.generatedBy && matchesReturn(e,source.instanceId,entry.abilityId,recipient.id,entry.round));
    const grant=grants[grants.length-1];
    const skipped=source.zone==='removed_from_game' ||
      !!grant && (source.ownerPlayerId !== grant.details?.ownerAtInstall ||
        (source.controllerPlayerId !== grant.controllerId && source.controllerPlayerId !== source.ownerPlayerId)) ||
      !sourceState || (!isActiveCardSource(state, source.instanceId) &&
        !['skill', 'attack_area', 'field', 'discard'].includes(source.zone));
    if (grant) r.events.push({type:OUTER_GOD_LIFE_RETURN_SETTLED,roundNumber:entry.round,
      sourceCardId:source.instanceId,abilityId:entry.abilityId,playerId:recipient.id,
      triggerEventId:event.id,battlePhaseResolutionId:event.battlePhaseResolutionId,
      details:{disposition:skipped?'skipped':'returned',grantKeys:JSON.stringify(grants.map(grantInvocationKey))}});
    if (skipped || !sourceState) continue;
    source.ownerPlayerId = recipient.id; source.controllerPlayerId = recipient.id; source.zone = 'discard';
    source.visibility = { scope: 'owner_only', ownerPlayerId: recipient.id };
    sourceState.active = false;
    sourceState.faceDown = false;
    clearTransientCardTransformState(state, source.instanceId);
  }
  r.pendingSourceCardReturns = r.pendingSourceCardReturns.filter((entry) => entry.round !== state.round.roundNumber);
}
