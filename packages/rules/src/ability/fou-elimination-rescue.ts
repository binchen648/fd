import { withStartingAlienElimination } from './starting-alien-god';
import { oliveEliminationSubstitution } from './olga-olive-branch';
import {commitVictoryPoints} from '../core/victory-point-transaction';
import type { GameState } from '../schema/game';
import { resolveStandardRoundEnd } from '../core/elimination-resolver';
import { shirouAvalonCanPrevent } from './shirou-elimination-rescue';
import { isAcceptedMasterAscensionUnlockAbility } from './master-ascension-unlock-capability';
import type { AuthoringAbility, PendingDecision, RuleNode, SafeEvent } from './types';

export const FOU_RESCUE_CARD = 'master.fou.skill.ascension';
export const FOU_RESCUE_ABILITY = 'fou.force-of-providence';
export const FOU_RESCUE_EFFECT = 'once_per_game_elimination_rescue_shared_victory';
const FOU_RESCUE_TARGET = 'fou-elimination-rescue-target';
const ACCEPTED = 'fou_elimination_rescue_accepted';
const DECLINED = 'fou_elimination_rescue_declined';
const SETTLED = 'fou_elimination_rescue_settled';
const receiptTypes = new Set([ACCEPTED,DECLINED,SETTLED]);
const empty = (record: object) => Object.keys(record).length === 0;
function keysOnly(value: object, keys: string[]): boolean {
  const present = Object.keys(value);
  return present.length === keys.length && present.every(key => keys.includes(key));
}

export function isExactFouRescueAbility(a: AuthoringAbility): boolean {
  const effect = a.effects[0];
  return a.id === FOU_RESCUE_ABILITY && a.kind === 'passive' && a.activation.trigger === 'while_active' &&
    keysOnly(a.activation,['trigger']) && a.effects.length === 1 && !!effect &&
    effect.type === FOU_RESCUE_EFFECT && effect.preventElimination === true &&
    effect.swapVictoryPointsWithOpponent === true && effect.shareVictory === true &&
    keysOnly(effect,['type','preventElimination','swapVictoryPointsWithOpponent','shareVictory']) &&
    a.conditions.length === 0 && a.targets.length === 0 && a.cost.length === 0 &&
    a.creates.length === 0 && a.ruleModifiers.length === 0 && !a.bindings?.length &&
    empty(a.lifecycle) && empty(a.visibility) &&
    Object.entries(a.responseWindow).every(([k,v]) =>
      (k === 'order' && v === 'turn_order') || (k === 'passBehavior' && v === 'decline_this_window')) &&
    a.limit.type === 'per_game' && a.limit.uses === 1 && a.limit.scope === 'this_card' &&
    keysOnly(a.limit,['type','uses','scope']) && a.execution.mode === 'automatic' &&
    a.execution.allowedOperations.length === 0;
}

function authenticSource(state: GameState, id: string) {
  const r = state.abilityRuntime;
  const owner = state.players.find(p => p.id === id && p.masterCardId === 'master.fou');
  const def = r?.pack.cards[FOU_RESCUE_CARD];
  if (!r || !owner || !def || def.cardType !== 'master_skill' || !('ownerId' in def) ||
      def.ownerId !== 'master.fou' || def.initialPlacement !== 'outside_game' ||
      !def.abilities.some(isExactFouRescueAbility)) return;
  const src = state.cards.find(c => c.instanceId === 'master-ascension:'+id+':'+FOU_RESCUE_CARD &&
    c.definitionId === FOU_RESCUE_CARD && c.ownerPlayerId === id && c.controllerPlayerId === id);
  if (!src || !src.generatedBy) return;
  const grantor = state.cards.find(c => c.instanceId === src.generatedBy && c.ownerPlayerId === id);
  const abilities = grantor && r.pack.cards[grantor.definitionId]?.abilities;
  if (!r.events.some(e => e.type === 'card_created' && e.cardInstanceId === src.instanceId && e.toZone === 'skill' &&
      e.movedCount === 1 && e.playerId === id && e.sourceCardId === src.generatedBy &&
      abilities?.some(a => a.id === e.abilityId && isAcceptedMasterAscensionUnlockAbility(a)))) return;
  return src;
}

function currentOffer(state: GameState, ownerId?: string): PendingDecision | undefined {
  const r = state.abilityRuntime;
  const round = state.round.roundNumber;
  if (!r?.pack.cards[FOU_RESCUE_CARD] || r.preventEffects || state.round.activePhase !== 'round_end' ||
      ![8,9,10].includes(round)) return;
  const owner = state.players.find(p => p.masterCardId === 'master.fou' && p.status === 'active' && (!ownerId || p.id === ownerId));
  if (!owner) return;
  const source = authenticSource(state,owner.id);
  if (!source || source.zone !== 'skill' || r.cardState[source.instanceId]?.faceDown === true ||
      r.events.some(e => e.sourceCardId === source.instanceId && (e.type === ACCEPTED ||
        e.type === DECLINED && e.details?.round === String(round)))) return;
  const candidates = withStartingAlienElimination(state,resolveStandardRoundEnd(state.players,round)).eliminatedPlayerIds.filter(id => !shirouAvalonCanPrevent(state, id) && !oliveEliminationSubstitution(state, id));
  if (candidates.length === 0) return;
  return {
    id: 'fou-elimination-rescue:'+round+':'+owner.id,
    controllerId: owner.id, target: {id:FOU_RESCUE_TARGET,type:'player',count:{min:0,max:1}},
    candidates, min:0, max:1,
    context:{controllerId:owner.id,sourceCardId:source.instanceId,abilityId:FOU_RESCUE_ABILITY,variables:{},selections:{}},
    remainingEffects:[],
  };
}

function same(left: unknown, right: unknown): boolean {
  if (Array.isArray(left) || Array.isArray(right)) return Array.isArray(left) && Array.isArray(right) &&
    left.length === right.length && left.every((v,i) => same(v,right[i]));
  if (left && right && typeof left === 'object' && typeof right === 'object') {
    const a = left as RuleNode, b = right as RuleNode;
    return keysOnly(a,Object.keys(b)) && Object.keys(a).every(k => same(a[k],b[k]));
  }
  return Object.is(left,right);
}
export function isFouRescueDecision(d: PendingDecision | undefined): boolean {
  return !!d && (d.target?.id === FOU_RESCUE_TARGET || d.context?.abilityId === FOU_RESCUE_ABILITY);
}
export function validateFouRescueDecision(state: GameState, decision: PendingDecision): boolean {
  const canonical = currentOffer(state,decision.controllerId);
  return !!canonical && same(canonical,decision);
}
export function stageFouRescue(state: GameState): boolean {
  const r = state.abilityRuntime;
  if (!r || r.pendingDecision) return false;
  const plan = currentOffer(state);
  if (!plan) return false;
  r.pendingDecision = plan;
  r.revision++;
  return true;
}

export function commitFouRescueChoice(state: GameState, actor: string, id: string, selectedIds: readonly string[]): boolean {
  const r = state.abilityRuntime, pending = r?.pendingDecision;
  if (!r || !pending || !isFouRescueDecision(pending) || pending.controllerId !== actor || pending.id !== id ||
      !Array.isArray(selectedIds) || selectedIds.length > 1 || selectedIds.some(p => !pending.candidates.includes(p)) ||
      !validateFouRescueDecision(state,pending)) return false;
  const target = selectedIds[0], source = authenticSource(state,actor)!;
  if (target && source.visibility.scope !== 'public') {
    source.visibility = {scope:'public'};
    r.events.push({type:'source_card_revealed',playerId:actor,sourceCardId:source.instanceId,abilityId:FOU_RESCUE_ABILITY});
  }
  r.events.push({
    type:target ? ACCEPTED : DECLINED,playerId:actor,sourceCardId:source.instanceId,abilityId:FOU_RESCUE_ABILITY,
    details:{round:String(state.round.roundNumber),...(target ? {targetPlayerId:target} : {})},
  });
  if (target) {
    r.events.push({
      type: 'master_ascension_used',
      playerId: actor,
      visibility: actor,
      sourceCardId: source.instanceId,
      abilityId: FOU_RESCUE_ABILITY,
    });
  }
  delete r.pendingDecision;
  r.revision++;
  return true;
}

function rescuedRow(state: GameState, eliminatedIds: readonly string[]): SafeEvent | undefined {
  const events = state.abilityRuntime?.events ?? [];
  return events.find(e => e.type === ACCEPTED && e.details?.round === String(state.round.roundNumber) &&
    typeof e.details.targetPlayerId === 'string' && eliminatedIds.includes(e.details.targetPlayerId) &&
    !events.some(other => other.type === SETTLED && other.sourceCardId === e.sourceCardId));
}
export function fouRescuedPlayerId(state: GameState, eliminatedIds: readonly string[]): string | undefined {
  return rescuedRow(state,eliminatedIds)?.details?.targetPlayerId;
}
export function settleFouRescue(state: GameState, eliminatedIds: readonly string[]): void {
  const accepted = rescuedRow(state,eliminatedIds);
  if (!accepted) return;
  const owner = state.players.find(p=>p.id===accepted.playerId), target = state.players.find(p=>p.id===accepted.details?.targetPlayerId);
  if (!owner || !target || target.status !== 'active') throw new Error('Invalid Fou rescue settlement target');
  const beforeOwner = owner.vp, beforeTarget = target.vp;
  // Preserve the joint-win receipt below. The two actual writes are a transfer,
  // never ability gains (including when one player receives a positive delta).
  if (owner.id!==target.id && beforeOwner!==beforeTarget) {
    const origin={semantic:'transfer' as const,gainPolicy:'bypass' as const,controllerId:owner.id,
      sourceCardId:accepted.sourceCardId!,abilityId:FOU_RESCUE_ABILITY,visibility:'public'};
    commitVictoryPoints(state,{...origin,playerId:owner.id,after:beforeTarget});
    commitVictoryPoints(state,{...origin,playerId:target.id,after:beforeOwner});
  }
  state.abilityRuntime!.events.push({
    type:SETTLED,playerId:owner.id,sourceCardId:accepted.sourceCardId!,abilityId:FOU_RESCUE_ABILITY,
    details:{round:String(state.round.roundNumber),targetPlayerId:target.id,
      beforeOwnerVp:String(beforeOwner),beforeTargetVp:String(beforeTarget)},
  });
}
export function fouSharedWinners(state: GameState, realWinners: readonly string[]): string[] {
  const winners = new Set(realWinners);
  for (const e of state.abilityRuntime?.events ?? []) {
    if (e.type !== SETTLED || !e.playerId || !e.details?.targetPlayerId || e.playerId === e.details.targetPlayerId) continue;
    if (winners.has(e.playerId) || winners.has(e.details.targetPlayerId)) {
      winners.add(e.playerId);
      winners.add(e.details.targetPlayerId);
    }
  }
  return [...winners];
}

export function validFouRescueHistory(state: GameState): boolean {
  const rows = (state.abilityRuntime?.events ?? []).filter(e => receiptTypes.has(e.type));
  if (rows.length === 0) return true;
  const declines = new Set<string>();
  let accepted: SafeEvent | undefined, settled = false;
  for (const e of rows) {
    const round = Number(e.details?.round), target = e.details?.targetPlayerId,
      source = e.playerId && authenticSource(state,e.playerId);
    if (!source || source.instanceId !== e.sourceCardId || e.abilityId !== FOU_RESCUE_ABILITY ||
        ![8,9,10].includes(round) || round > state.round.roundNumber ||
        (e.type !== DECLINED && !state.players.some(p=>p.id===target))) return false;
    if (e.type === DECLINED) {
      if (target !== undefined || accepted || declines.has(String(round))) return false;
      declines.add(String(round));
    } else if (e.type === ACCEPTED) {
      if (accepted || declines.has(String(round))) return false;
      accepted = e;
    } else {
      if (settled || accepted?.sourceCardId !== e.sourceCardId || accepted?.playerId !== e.playerId ||
          accepted?.details?.round !== String(round) || accepted?.details?.targetPlayerId !== target ||
          ![e.details?.beforeOwnerVp,e.details?.beforeTargetVp].every(v => typeof v === 'string' && /^(0|[1-9][0-9]*)$/.test(v) && Number.isSafeInteger(Number(v)))) return false;
      settled = true;
    }
  }
  return !accepted || settled;
}
