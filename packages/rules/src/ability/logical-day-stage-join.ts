import type { GameState } from '../schema/game';
import { recordFirstActivationRound } from './first-activation-value';
import { recordAttackEntry } from './attack-entry-facts';

/**
 * Finalize an independently validated logical-day stage join; the caller owns the
 * logical day, physical grant, owner and full authoring-shape checks. This routine
 * can never play a card. The existing movement primitive owns all zone mutation.
 */
export function joinValidatedLogicalDayStage(
  state: GameState,
  sourceId: string,
  controllerId: string,
  moveFromSkillToAttack: (s: GameState, id: string, zone: 'attack_area') => number,
): boolean {
  const runtime = state.abilityRuntime;
  const card = state.cards.find(c => c.instanceId === sourceId);
  if (!runtime || !card || card.zone !== 'skill' || card.controllerPlayerId !== controllerId ||
      card.ownerPlayerId !== controllerId || !card.generatedBy || state.round.activePhase !== 'action') return false;
  const prev = runtime.cardState[sourceId];
  const round = state.round.roundNumber;
  // Provisioning/return may stamp a current round even without a play. A real
  // same-round attack is recorded by its physical instance (not by its name).
  const currentPlay = (runtime.attackPlayFacts ?? []).some(f =>
    f.round === round && f.instanceId === sourceId && f.definitionId === card.definitionId);
  const playedRound = currentPlay ? round : prev && prev.playedRound < round ? prev.playedRound : 0;
  if (moveFromSkillToAttack(state, sourceId, 'attack_area') !== 1) return false;
  const placed = state.cards.find(c => c.instanceId === sourceId);
  if (placed?.zone !== 'attack_area' || placed.visibility.scope !== 'public')
    throw new Error('Logical-day stage movement did not publish the joined card');
  state.abilityRuntime!.cardState[sourceId] = { ...prev, active: true, faceDown: false, playedRound, paidManaOnPlay: 0 };
  recordFirstActivationRound(state, sourceId);
  recordAttackEntry(state,placed,'join');
  return true;
}