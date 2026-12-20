import type { CardInstance } from '../schema/card';
import type { BattleModifierBreakdown, GameState } from '../schema/game';
import type { LocationId } from '../schema/location';
import { commitVictoryPoints, type VictoryPointCommit } from '../core/victory-point-transaction';
import { groupedAt } from './moon-merge';
import type { AbilityEvent, AuthoringAbility, RuleNode, SafeEvent } from './types';

export const SHINJI_GRAIL_CORE = 'master.shinji.skill.ascension';
export const SHINJI_GRAIL_ABILITY = 'shinji.ascension.grail-core';
export const SHINJI_GRAIL_MARKER = 'shinji_grail_core';
export const SHINJI_GRAIL_LOSS = 'shinji_grail_core_victory_points_lost';
const BOOK = 'master.shinji.skill.false-attendant-book';
const SHAKESPEARE = 'servant.shakespeare';
const SOURCE = SHAKESPEARE + '.skill.sc-shakespeare-2';
const MIYAMA = 'miyama_town';

export function isShinjiGrailMarker(effect: RuleNode): boolean {
  return effect.type === SHINJI_GRAIL_MARKER;
}

export function isShinjiGrailAbility(a: AuthoringAbility, definitionId: string): boolean {
  return definitionId === SHINJI_GRAIL_CORE && a.id === SHINJI_GRAIL_ABILITY && a.kind === 'passive' &&
    a.activation.trigger === 'while_active' && Object.keys(a.activation).length === 1 &&
    a.effects.length === 1 && isShinjiGrailMarker(a.effects[0]!) && Object.keys(a.effects[0]!).length === 1 &&
    [a.conditions,a.targets,a.cost,a.ruleModifiers,a.creates,a.execution.allowedOperations].every(items => items.length === 0) &&
    !a.bindings?.length && [a.lifecycle,a.limit,a.visibility].every(record => Object.keys(record).length === 0) &&
    a.responseWindow.order === 'turn_order' && a.responseWindow.passBehavior === 'decline_this_window' &&
    Object.keys(a.responseWindow).length === 2 &&
    a.execution.mode === 'automatic';
}

function ownedCore(state: GameState, playerId: string) {
  const runtime = state.abilityRuntime;
  const controller = state.players.find(p => p.id === playerId && p.status === 'active' &&
    p.masterCardId === 'master.shinji' && p.servantCardId === SHAKESPEARE);
  if (!runtime || !controller) return;
  const instanceId = 'master-ascension:' + playerId + ':' + SHINJI_GRAIL_CORE;
  const core = state.cards.find(c => c.instanceId === instanceId && c.definitionId === SHINJI_GRAIL_CORE &&
    c.ownerPlayerId === playerId && c.controllerPlayerId === playerId && c.zone === 'skill');
  if (!core?.generatedBy || runtime.cardState[core.instanceId]?.faceDown) return;
  const grant = state.cards.find(c => c.instanceId === core.generatedBy && c.definitionId === SOURCE &&
    c.ownerPlayerId === playerId && c.controllerPlayerId === playerId);
  const def = runtime.pack.cards[SHINJI_GRAIL_CORE];
  if (!grant || !def || def.cardType !== 'master_skill' || def.initialPlacement !== 'outside_game' ||
    !def.abilities.some(a => isShinjiGrailAbility(a, def.id))) return;
  // The official opening uses pN-definition; replacements use distinct generated instance IDs.
  return { core, controller, runtime, first: grant.instanceId === playerId + '-' + SOURCE && !grant.generatedBy };
}

function activationKey(core: CardInstance): string { return core.instanceId + ':grail-core-activated'; }

export function settleShinjiGrailActivation(state: GameState, event: AbilityEvent, actions: {
  reveal: (source: CardInstance) => void;
  removeBook: (source: CardInstance, book: CardInstance) => void;
  creditVp: (input: Omit<VictoryPointCommit, 'semantic'>) => void;
}): void {
  if ((event.type !== 'round_end' || state.round.activePhase !== 'round_end' || state.round.roundNumber < 8) &&
    (event.type !== 'after_master_ascension_unlocked' || state.round.roundNumber <= 8 || !event.playerId)) return;
  const playerId = state.players.find(p => p.masterCardId === 'master.shinji')?.id;
  if (!playerId) return;
  const row = ownedCore(state, playerId);
  if (!row || row.runtime.abilityUsage[activationKey(row.core)] ||
    (event.type === 'after_master_ascension_unlocked' && (event.playerId !== playerId || event.sourceCardId !== row.core.instanceId))) return;
  row.runtime.abilityUsage[activationKey(row.core)] = state.round.roundNumber;
  actions.reveal(row.core);
  for (const book of state.cards.filter(c => c.definitionId === BOOK && c.ownerPlayerId === playerId && c.zone !== 'removed_from_game')) {
    actions.removeBook(row.core, book);
  }
  if (!row.first) actions.creditVp({ playerId, after: row.controller.vp + 8, controllerId: playerId,
    sourceCardId: row.core.instanceId, abilityId: SHINJI_GRAIL_ABILITY, requestedDelta: 8 });
}

function liveFirstGrail(state: GameState, playerId: string) {
  if (state.round.roundNumber <= 8) return;
  const row = ownedCore(state, playerId);
  return row?.first && row.core.visibility.scope === 'public' && row.runtime.abilityUsage[activationKey(row.core)] ? row : undefined;
}

export function shinjiGrailPower(state: GameState, playerId: string, battlefield: LocationId): BattleModifierBreakdown | undefined {
  const row = liveFirstGrail(state, playerId);
  if (row?.controller.locationId !== MIYAMA || !groupedAt(state, MIYAMA, battlefield)) return;
  return { source:'skill', label:'圣杯核心', value:12,
    payload:{kind:'modifier',sourceType:'skill',sourceId:row.core.instanceId,targetTag:'total_power'} };
}

export function observeShinjiGrailVpReceipt(state: GameState, event: SafeEvent): void {
  const {playerId, resource, before, after, delta} = event;
  const semantic = event.details?.vpSemantic;
  if (state.round.roundNumber <= 8 || !playerId || resource !== 'victory_points' ||
      (semantic !== 'ability' && semantic !== 'score' && semantic !== 'transfer' && semantic !== 'rule') ||
      typeof before !== 'number' || typeof after !== 'number' || typeof delta !== 'number' || delta !== after - before || delta <= 0) return;
  const gain = event.details?.vpVisibleDelta === undefined ? delta : Number(event.details.vpVisibleDelta);
  if (gain <= delta) applyShinjiGrailVpGain(state, playerId, gain);
}

/** Call at the authoritative commit, after all rules which reduce the original gain. */
export function applyShinjiGrailVpGain(state: GameState, playerId: string, gain: number): void {
  if (!Number.isSafeInteger(gain) || gain <= 0) return;
  const row = liveFirstGrail(state, playerId);
  if (!row) return;
  for (const target of state.players) {
    if (target.id === playerId || target.status !== 'active' || target.locationId !== MIYAMA) continue;
    commitVictoryPoints(state, { eventType: SHINJI_GRAIL_LOSS, playerId: target.id, controllerId: playerId,
      after: Math.max(0, target.vp - gain), semantic: 'ability', requestedDelta: -gain,
      sourceCardId: row.core.instanceId, abilityId: SHINJI_GRAIL_ABILITY, battlefieldId: MIYAMA,
    });
  }
}
