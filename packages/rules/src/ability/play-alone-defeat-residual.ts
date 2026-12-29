import type { GameState } from '../schema/game';
import type { AbilityEvent, RuleNode } from './types';

const soloRule = 'card_play_with_others';
const terminalConditions = ['event_battlefield_equals_controller', 'event_battle_opponent_count_at_least'];
const activeLifecycle = { duration: 'while_active', starts: 'immediate', cleanup: 'remain_active' };

function record(value: unknown): RuleNode {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as RuleNode : {};
}
function list(value: unknown): RuleNode[] {
  return Array.isArray(value) ? value as RuleNode[] : [];
}
function matches(value: unknown, expected: RuleNode): boolean {
  const actual = record(value);
  return Object.keys(actual).length === Object.keys(expected).length &&
    Object.entries(expected).every(([key, wanted]) => actual[key] === wanted);
}
function automaticEnvelope(a: RuleNode, compiled = false): boolean {
  const execution = record(a.execution);
  return execution.mode === 'automatic' && Object.keys(execution).every(key => ['mode', 'allowedOperations'].includes(key)) &&
    (compiled || execution.allowedOperations === undefined || (Array.isArray(execution.allowedOperations) && !execution.allowedOperations.length)) &&
    ['targets', 'cost', 'creates'].every(key => Array.isArray(a[key]) && !list(a[key]).length) &&
    ['limit', 'visibility'].every(key => matches(a[key], {})) &&
    matches(a.responseWindow, compiled ? {order: 'turn_order', passBehavior: 'decline_this_window'} : {});
}

export function isSoloPlayRule(value: unknown): boolean {
  return record(value).rule === soloRule;
}
export function soloPlayDefinition(a: RuleNode, compiled = false): string | undefined {
  const modifiers = list(a.ruleModifiers);
  const m = modifiers[0];
  if (!m || !isSoloPlayRule(m) || a.kind !== 'passive' || !automaticEnvelope(a, compiled) ||
      !matches(a.activation, {}) || !matches(a.lifecycle, {}) ||
      list(a.conditions).length || list(a.effects).length || modifiers.length !== 1) return undefined;
  const scope = record(m.scope);
  const cards = record(scope.cards);
  const ids = cards.definitionIds;
  if (m.operation === 'forbid' && Object.keys(m).every(key => ['id', 'printedClause', 'operation', 'rule', 'scope'].includes(key)) &&
      Object.keys(scope).length === 2 && scope.subject === 'controller' && Object.keys(cards).length === 1 &&
      Array.isArray(ids) && ids.length === 1 && typeof ids[0] === 'string') return ids[0];
}

export function isDefeatIgnoreRule(value: unknown): boolean {
  return record(value).rule === 'defeat';
}
export function isActiveDefeatIgnoreAbility(a: RuleNode, compiled = false, sourceId?:string): boolean {
  const frank=sourceId==='servant.frank.skill.sc-frank-3';
  if(frank&&a.id!=='sc-frank-3.ignore-defeat')return false;
  const lifecycle=frank?{...activeLifecycle,cleanup:'close_at_round_end'}:activeLifecycle;
  const modifiers = list(a.ruleModifiers);
  const m = modifiers[0];
  const conditions = list(a.conditions);
  return !!m && isDefeatIgnoreRule(m) && m.operation === 'ignore' && a.kind === 'residual' &&
    automaticEnvelope(a, compiled) && matches(a.activation, {}) && matches(a.lifecycle, lifecycle) &&
    list(a.effects).length === 0 && conditions.length === 1 && matches(conditions[0], {type: 'source_active'}) &&
    modifiers.length === 1 && matches(m.scope, {subject: 'controller'}) && matches(m.lifecycle, lifecycle) &&
    Object.keys(m).every(key => ['id', 'printedClause', 'operation', 'rule', 'scope', 'lifecycle'].includes(key));
}

export function isCrowdedBattleCondition(value: unknown): boolean {
  return terminalConditions.includes(String(record(value).type));
}
export const JAGUAR_FOREST='servant.jaguarman.skill.sc-jaguarman-2';
export const JAGUAR_FOREST_CLOSE='sc-jaguarman-2.close-after-opposed-combat';
export const JAGUAR_FOREST_POWER='sc-jaguarman-2.moved-or-redeployed-power';
export function isJaguarmanTerminalCloseAbility(sourceId:string,a:RuleNode,compiled=false):boolean {
  return sourceId===JAGUAR_FOREST && a.id===JAGUAR_FOREST_CLOSE && terminalCloseEnvelope(a,compiled,1);
}
export function isCrowdedTerminalCloseAbility(a: RuleNode, compiled = false): boolean {
  return terminalCloseEnvelope(a,compiled,2);
}
function terminalCloseEnvelope(a:RuleNode,compiled:boolean,opponents:number):boolean {
  const effects = list(a.effects);
  const conditions = list(a.conditions);
  return a.kind === 'forced_trigger' && automaticEnvelope(a, compiled) &&
    matches(a.activation, {trigger: 'after_battle_result_determined'}) && matches(a.lifecycle, activeLifecycle) &&
    effects.length === 1 && matches(effects[0], {type: 'close_source_card'}) && list(a.ruleModifiers).length === 0 &&
    conditions.length === 3 && matches(conditions[0], {type: 'source_active'}) &&
    matches(conditions[1], {type: terminalConditions[0]}) && matches(conditions[2], {type: terminalConditions[1], count: opponents});
}

export function cardsCanPlayTogether(state: GameState, cardIds: readonly string[]): boolean {
  if (cardIds.length < 2) return true;
  const pack = state.abilityRuntime?.pack;
  return !cardIds.some(id => {
    const physical = state.cards.find(card => card.instanceId === id);
    const definition = physical && pack?.cards[physical.definitionId];
    return definition?.abilities.some(a => soloPlayDefinition({...a}, true) === definition.id) ||
      definition?.playRequirements?.some(req => req.type === 'sole_play_this_round');
  });
}

/** Trust the staged phase terminal produced by settlement, including its frozen participants. */
export function terminalBattleOpponentCount(state: GameState, controllerId: string, event?: AbilityEvent, byParticipant=false): number | undefined {
  const terminal = state.abilityRuntime?.pendingBattleTerminalEvent;
  if (event?.type !== 'after_battle_ended' || terminal?.id !== event.id ||
      !terminal.battlePhaseResolutionId || event.battlePhaseResolutionId !== terminal.battlePhaseResolutionId ||
      terminal.id !== `${terminal.battlePhaseResolutionId}:after_battle_ended`) return undefined;
  const locationId = state.players.find(player => player.id === controllerId)?.locationId;
  const outcome = terminal.battleOutcomes?.find(entry =>
    (byParticipant || entry.battlefieldId === locationId) && entry.participantPlayerIds?.includes(controllerId));
  return outcome?.participantPlayerIds ? new Set(outcome.participantPlayerIds.filter(id => id !== controllerId)).size : undefined;
}

/** The phase terminal records actual participants even after their locations change. */
export function frozenTerminalBattle(state: GameState, controllerId: string, event?: AbilityEvent) {
  const runtime = state.abilityRuntime;
  const response = runtime?.responseWindows.find(window => window.controllerId === controllerId &&
    window.event === event && window.choices.some(choice => {
      const source = state.cards.find(instance => instance.instanceId === choice.cardInstanceId);
      return source?.controllerPlayerId === controllerId && runtime.pack.cards[source.definitionId]?.abilities.some(ability =>
        ability.id === choice.abilityId && ability.kind === 'optional_trigger' &&
        ability.activation.trigger === 'after_battle_ended' && ability.targets.some(target =>
          target.type === 'player' && target.selection === 'all' && target.selector === 'frozen_battle_opponents'));
    }));
  // The session clears the pending terminal after dispatch. An extant owner response
  // retains that same immutable event until it is accepted or declined.
  const terminal = runtime?.pendingBattleTerminalEvent ?? response?.event;
  const phaseId = 'battle-phase:' + state.round.roundNumber;
  if (event?.type !== 'after_battle_ended' || terminal?.type !== event.type ||
      event.id !== terminal.id || event.battlePhaseResolutionId !== phaseId ||
      terminal.battlePhaseResolutionId !== phaseId ||
      terminal.id !== phaseId + ':after_battle_ended' ||
      runtime?.battleTerminalRefundEventId !== terminal.id) return undefined;
  const matches = (terminal.battleOutcomes ?? []).filter(row => row.participantPlayerIds?.includes(controllerId));
  const outcome = matches.length === 1 ? matches[0] : undefined;
  const participants = outcome?.participantPlayerIds;
  if (!outcome || !participants || new Set(participants).size !== participants.length ||
      participants.some(id => !state.players.some(p => p.id === id)) ||
      outcome.winnerPlayerIds.some(id => !participants.includes(id))) return undefined;
  return outcome;
}
