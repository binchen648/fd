import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { AbilityRuntime, AuthoringCard } from './types';
import { isOwnedNativeSkillSlot, isPublishedTrueNameSkillSlot } from './owner-self-mechanics';

// Read the authoritative runtime, effective definition and players through the
// same interpreter queries, including their existing rejection semantics.
export interface VisibilityReads {
  runtime: (s: GameState) => AbilityRuntime;
  definition: (s: GameState, id: string) => AuthoringCard | undefined;
  player: (s: GameState, id: string) => GameState['players'][number];
}

export function skillCurrentlyFaceUp(s: GameState, c: CardInstance, reads: VisibilityReads): boolean {
  const { runtime, definition } = reads;
  const face = runtime(s).cardState[c.instanceId];
  if (['removed_from_game','deck','looked_cards'].includes(c.zone)) return false;
  if (['hand','discard'].includes(c.zone)) return c.visibility.scope === 'public' && face?.faceDown !== true;
  if (face?.faceDown === true) return false;
  if (face?.revealedByFaceUpPlay === true || c.visibility.scope === 'public') return true;
  if (c.zone === 'skill') {
    const d = definition(s, c.instanceId);
    if (d?.cardType === 'master_skill' && d.initialPlacement !== 'outside_game') return true;
    if (isPublishedTrueNameSkillSlot(s, c) ||
        (isOwnedNativeSkillSlot(s, c) && runtime(s).revealedServants.includes(c.ownerPlayerId))) return true;
    if ((runtime(s).cardExposureLedger ?? []).some(e => e.instanceId === c.instanceId && e.scope === 'public')) return true;
  }
  return false;
}

export function isSkillZoneFaceDown(s: GameState, target: CardInstance, reads: VisibilityReads): boolean {
  const { definition } = reads;
  if (target.zone !== 'skill') return false;
  const d = definition(s, target.instanceId);
  if (!d || !['master_skill', 'servant_skill'].includes(d.cardType)) return false;
  return !skillCurrentlyFaceUp(s, target, reads);
}

export function isFaceUpOpponentSkillAtControllerLocation(s: GameState, controllerId: string, candidate: CardInstance, reads: VisibilityReads): boolean {
  const { player } = reads;
  const origin = player(s, controllerId).locationId;
  const opponent = s.players.find(p => p.id === candidate.controllerPlayerId);
  return candidate.zone === 'skill' &&
    skillCurrentlyFaceUp(s, candidate, reads) &&
    !!origin && !!opponent && opponent.status === 'active' && opponent.id !== controllerId && opponent.locationId === origin;
}
