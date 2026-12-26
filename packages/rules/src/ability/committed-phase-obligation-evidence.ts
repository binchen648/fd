import type { CardInstance } from '../schema/card';
import type { AbilityRuntime } from './types';

// These are the two phase clauses sharing the committed battle-terminal contract.
// Other phase activations and delayed effects must supply their own semantics.
export type CommittedPhaseDeclarationId =
  | 'sc-jaguarman-3.pull'
  | 'rin.ascension.gain-spent-mana';

const terminalByDeclaration = {
  'sc-jaguarman-3.pull': 'sc-jaguarman-3.battle-end-vp',
  'rin.ascension.gain-spent-mana': 'rin.ascension.remove-after-battle',
} as const satisfies Record<CommittedPhaseDeclarationId, string>;

export function hasCommittedPhaseDeclarationMarker(
  r: AbilityRuntime, round: number, sourceId: string, declarationId: CommittedPhaseDeclarationId,
): boolean {
  return r.usedAbilities[`${sourceId}:${declarationId}`] === round;
}

/** Raw current-round declaration evidence, not permission to start an ability.
 * Both declarations have the ordinary physical-instance usage key. The Sword's
 * native declaration uses the marker alone; the Claw also consumes the count. */
export function readCommittedPhaseDeclaration(
  r: AbilityRuntime, round: number, sourceId: string, declarationId: CommittedPhaseDeclarationId,
) {
  return {
    get usedThisRound() { return hasCommittedPhaseDeclarationMarker(r,round,sourceId,declarationId); },
    get phaseActionCount() { return r.abilityUsage[`phase_action:${round}:${sourceId}:${declarationId}`] ?? 0; },
    get selectionPending() {
      return r.pendingDecision?.context.sourceCardId === sourceId &&
        r.pendingDecision.context.abilityId === declarationId;
    },
  };
}

/** Ephemeral lazy evidence view for the exact two phase clauses.
 * Read properties at the existing policy barriers, do not retain or persist
 * the view. In particular do not scan plays before the declaration checks.
 * Callers still verify the authored definition, current/retired source policy,
 * canonical battle terminal and controller eligibility. No authority is created. */
export function readCommittedPhaseObligationEvidence(
  r: AbilityRuntime, round: number, source: CardInstance, declarationId: CommittedPhaseDeclarationId,
) {
  return {
    declaration: readCommittedPhaseDeclaration(r, round, source.instanceId, declarationId),
    get settledThisRound() {
      return r.usedAbilities[`${source.instanceId}:${terminalByDeclaration[declarationId]}`] === round;
    },
    get controllerIsOwner() { return source.ownerPlayerId === source.controllerPlayerId; },
    get playIdentityConsistent() {
      const played = (r.attackPlayFacts ?? []).filter(f => f.instanceId === source.instanceId && f.round === round);
      return !played.length ||
        played.some(f => f.playerId === source.controllerPlayerId && f.definitionId === source.definitionId);
    },
  };
}

/** Retired/historical sources require both native ownership and the existing
 * complete face-up-play predicate, rather than merely a current visible face.
 * The resolver is lazy so the existing owner short circuit stays intact. */
export function hasOwnedFormalPhaseObligationPlay(
  source: CardInstance, exactFaceUpPlay: () => boolean,
): boolean {
  return source.ownerPlayerId === source.controllerPlayerId && exactFaceUpPlay();
}
