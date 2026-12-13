import type { GameState } from '../schema/game';
import type { AuthoringAbility } from './types';

export const FUJINO_INJURY_DRAW = 'injury_warp_draw_choice';
export const FUJINO_INJURY_SOURCE = 'master.fujino.skill.s1a';
export const FUJINO_INJURY_ABILITY = 'fujino.s1a.injury-choice';
export const FUJINO_INJURY_TARGET = 'fujino-injury-private-choice';
export const FUJINO_INJURIES = [
  { id: 'head', label: '\u5934\u90e8' },
  { id: 'shoulder', label: '\u80a9\u90e8' },
  { id: 'stomach', label: '\u80c3\u90e8' },
  { id: 'wrist', label: '\u8155\u90e8' },
  { id: 'leg', label: '\u817f\u90e8' },
  { id: 'spinal', label: '\u810a\u690e' },
] as const;

type InjuryId = (typeof FUJINO_INJURIES)[number]['id'];

export const fujinoInjuryKey = (playerId: string, field: 'acquired' | 'round' | 'offer' | 'pain' | 'pain-discard-round') =>
  'fujino.injury-pool:' + JSON.stringify([playerId, field]);

export function fujinoInjurySource(s: GameState, playerId: string) {
  if (!s.players.some(p => p.id === playerId && p.masterCardId === 'master.fujino' && p.status === 'active')) return;
  if (!isFujinoInjuryDraw(s.abilityRuntime?.pack.cards[FUJINO_INJURY_SOURCE]?.abilities.find(a => a.id === FUJINO_INJURY_ABILITY), FUJINO_INJURY_SOURCE)) return;
  return s.cards.find(c => c.ownerPlayerId === playerId && c.definitionId === FUJINO_INJURY_SOURCE);
}

// Undefined means that the spinal conversion has not occurred; zero is a finished conversion.
export function fujinoPainCount(s: GameState, playerId: string): number | undefined {
  const count = s.abilityRuntime?.abilityUsage[fujinoInjuryKey(playerId, 'pain')];
  return Number.isSafeInteger(count) && count! >= 0 && count! <= FUJINO_INJURIES.length &&
    fujinoInjurySource(s, playerId) ? count : undefined;
}

export function fujinoPhysicalInjury(s: GameState, playerId: string, injury: InjuryId) {
  const held = s.abilityRuntime?.abilityUsage[fujinoInjuryKey(playerId,'acquired')];
  if (!Number.isSafeInteger(held) || held! < 1 || held! >= 1 << FUJINO_INJURIES.length) return;
  const bit = 1 << FUJINO_INJURIES.findIndex(row => row.id === injury);
  return (held! & bit) !== 0 ? fujinoInjurySource(s,playerId) : undefined;
}

export function isFujinoInjuryDraw(a: AuthoringAbility | undefined, cardId: string): boolean {
  const effect = a?.effects[0], condition = a?.conditions[0];
  return cardId === FUJINO_INJURY_SOURCE && a?.id === FUJINO_INJURY_ABILITY &&
    (a.kind === 'forced_trigger' || a.kind === 'optional_trigger') && a.execution.mode === 'automatic' && !a.execution.allowedOperations.length &&
    a.activation.trigger === 'controller_combat_action_window' && Object.keys(a.activation).length === 1 &&
    a.conditions.length === 1 && condition?.type === 'controller_at_location_kind' && condition.locationKind === 'battlefield' &&
    Object.keys(condition).length === 2 && a.effects.length === 1 && effect?.type === FUJINO_INJURY_DRAW &&
    effect.stateKey === 'fujino.injury-warp' && effect.drawCount === 2 && effect.chooseCount === 1 && Object.keys(effect).length === 4 &&
    [a.cost, a.targets, a.creates, a.ruleModifiers, a.bindings ?? []].every(rows => !rows.length) &&
    [a.lifecycle, a.limit, a.visibility].every(row => !Object.keys(row).length) &&
    (a.kind === 'forced_trigger'
      ? !a.responseWindow.opens && Object.keys(a.responseWindow).every(k=>['order','passBehavior'].includes(k))
      : a.responseWindow.opens === 'controller_combat_action_window' &&
        Object.keys(a.responseWindow).every(k=>['opens','order','passBehavior'].includes(k))) &&
    (a.responseWindow.order === undefined || a.responseWindow.order === 'turn_order') &&
    (a.responseWindow.passBehavior === undefined || a.responseWindow.passBehavior === 'decline_this_window');
}
