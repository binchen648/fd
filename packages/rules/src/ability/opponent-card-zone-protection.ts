import type { GameState } from '../schema/game';
import type { RuleNode } from './types';

export const OPPONENT_CARD_ZONE_PROTECTION = 'opponent_card_zone_protection';
const zones = ['attack_area', 'skill', 'hand', 'deck', 'event_battlefield'];
const node = (x: unknown): RuleNode => x && typeof x === 'object' && !Array.isArray(x) ? x as RuleNode : {};

export function isOpponentCardZoneProtectionScope(value: unknown): boolean {
  const scope = node(value);
  return scope.subject === 'controller' && Object.keys(scope).length === 2 &&
    Array.isArray(scope.zones) && scope.zones.length > 0 &&
    scope.zones.every(zone => zones.includes(String(zone))) &&
    new Set(scope.zones).size === scope.zones.length;
}

export function protectedOpponentCardZone(state: GameState, holderId: string, actorId: string | undefined, zone: string): boolean {
  if (!actorId || actorId === holderId || !state.players.some(p=>p.id===actorId)) return false;
  const round = state.round.roundNumber;
  return state.abilityRuntime?.ongoingEffects.some(o=>o.controllerId===holderId && o.startRound===round &&
    o.duration==='this_round' && o.expiresAtRound===round+1 && o.sourceMustRemainActive===false &&
    o.ruleModifiers.some(m=>m.controllerId===holderId && m.definition.rule===OPPONENT_CARD_ZONE_PROTECTION &&
      m.definition.operation==='forbid' && isOpponentCardZoneProtectionScope(m.definition.scope) &&
      (node(m.definition.scope).zones as string[]).includes(zone))) ?? false;
}

export function protectedOpponentCard(state: GameState, card: GameState['cards'][number], actorId?: string): boolean {
  return protectedOpponentCardZone(state,card.zone==='attack_area' ? card.controllerPlayerId : card.ownerPlayerId,actorId,card.zone);
}

export function protectedOpposingBattlefieldEvent(state: GameState, locationId: string | undefined, actorId?: string): boolean {
  return !!locationId && state.players.some(p=>p.status==='active' && p.locationId===locationId &&
    protectedOpponentCardZone(state,p.id,actorId,'event_battlefield'));
}
