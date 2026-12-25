import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import type { AbilityRuntime, AuthoringCard, BoundCardInfo } from './types';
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
    if ((runtime(s).cardExposureLedger ?? []).some(e => e.instanceId === c.instanceId && e.definitionId === c.definitionId && e.ownerPlayerId === c.ownerPlayerId && e.scope === 'public')) return true;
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

/** Snapshot only an already-authorized current face. The instance id remains an
 * internal result reference; it is not a grant to render a private identity. */
export function snapshotBoundCardInfo(s: GameState, instanceId: string, faceVisible: boolean): BoundCardInfo {
  if (!faceVisible) return { cardId: instanceId, redacted: true };
  const card = s.cards.find(entry => entry.instanceId === instanceId);
  const definition = card && s.abilityRuntime?.pack.cards[card.definitionId];
  if (!definition) return { cardId: instanceId, redacted: true };
  return { cardId: instanceId, attributes: Array.isArray(definition.cardFace.attributes) ? definition.cardFace.attributes.map(String) : [], cardType: String(definition.cardType) };
}

/** Extended random-discard resolution first moves the actual card into a public,
 * face-up discard. This rule fact needs no private pending-menu authority, but
 * still uses the common physical face-up predicate before taking its snapshot. */
export function boundPublicDiscardInfo(s: GameState, _controllerId: string, id: string): BoundCardInfo {
  const c = s.cards.find(entry => entry.instanceId === id);
  const reads: VisibilityReads = {
    runtime: state => state.abilityRuntime!,
    definition: (state, instanceId) => {
      const card = state.cards.find(entry => entry.instanceId === instanceId);
      return card && state.abilityRuntime?.pack.cards[card.definitionId];
    },
    player: (state, playerId) => state.players.find(entry => entry.id === playerId)!,
  };
  return snapshotBoundCardInfo(s, id, !!c && c.zone === 'discard' && !!s.abilityRuntime && skillCurrentlyFaceUp(s, c, reads));
}
