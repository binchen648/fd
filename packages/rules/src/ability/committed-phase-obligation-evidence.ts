import type { CardInstance } from '../schema/card';
import type { AbilityRuntime, AuthoringAbility, ExecutableCardDefinition } from './types';
import { isRedSkillCard } from './skill-copy-stance';

// Exact phase declarations with a committed settlement contract.
// Other phase activations and delayed effects must supply their own semantics.
export type CommittedPhaseDeclarationId =
  | 'sc-jaguarman-3.pull'
  | 'rin.ascension.gain-spent-mana'
  | 'goddess-smile-win-reward'
  | 'sc-emiya-2.caladbolg-win-vp';

const terminalByDeclaration = {
  'sc-jaguarman-3.pull': 'sc-jaguarman-3.battle-end-vp',
  'rin.ascension.gain-spent-mana': 'rin.ascension.remove-after-battle',
  'goddess-smile-win-reward': 'goddess-smile-win-reward.settle',
  'sc-emiya-2.caladbolg-win-vp': 'sc-emiya-2.caladbolg-win-vp.settle',
} as const satisfies Record<CommittedPhaseDeclarationId, string>;

export function hasCommittedPhaseDeclarationMarker(
  r: AbilityRuntime, round: number, sourceId: string, declarationId: CommittedPhaseDeclarationId,
): boolean {
  return r.usedAbilities[`${sourceId}:${declarationId}`] === round;
}

/** Raw current-round declaration evidence, not permission to start an ability.
 * These declarations have the ordinary physical-instance usage key. The Sword's
 * native declaration uses the marker alone; the other declarations also require a count. */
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

/** Ephemeral lazy evidence view for the exact phase clauses.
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

// A per-player win/loss result is not the global battle-ended boundary. Only
// a separately verified declaration and its exact authored settlement enter
// this contract. In particular the continuous distribution passive is excluded.
export const STHENO_WIN_DECLARATION = 'goddess-smile-win-reward';
export const STHENO_WIN_SETTLEMENT = 'goddess-smile-win-reward.settle';
export const STHENO_WIN_CARD = 'servant.stheno.skill.sc-stheno-2';
export const EMIYA_CALADBOLG_DECLARATION = 'sc-emiya-2.caladbolg-win-vp';
export const EMIYA_CALADBOLG_SETTLEMENT = 'sc-emiya-2.caladbolg-win-vp.settle';
export const EMIYA_CALADBOLG_CARD = 'servant.emiya.skill.sc-emiya-2';

export function personalResultPhaseContract(
  authored: ExecutableCardDefinition | undefined, settlement: AuthoringAbility,
  exact: (left: unknown, right: unknown) => boolean,
): { declarationId: CommittedPhaseDeclarationId; outcome: 'win' | 'lose' } | undefined {
  if (!authored || !isRedSkillCard(authored) ||
      authored.playKind !== 'attack' || authored.destinationZone !== 'attack_area' ||
      authored.initialZone !== 'skill') return undefined;
  const spec = settlement.id === STHENO_WIN_SETTLEMENT
    ? {
        cardId: STHENO_WIN_CARD,
        ownerId: 'servant.stheno',
        declarationId: STHENO_WIN_DECLARATION as CommittedPhaseDeclarationId,
        settlementId: STHENO_WIN_SETTLEMENT,
        clause: '\u6218\u6597\u9636\u6bb5\uff1a\u82e5\u4f60\u8d62\u5f97\u4e00\u573a\u6218\u6597\uff0c\u83b7\u5f974\u70b9\u6218\u679c',
      }
    : settlement.id === EMIYA_CALADBOLG_SETTLEMENT
      ? {
          cardId: EMIYA_CALADBOLG_CARD,
          ownerId: 'servant.emiya',
          declarationId: EMIYA_CALADBOLG_DECLARATION as CommittedPhaseDeclarationId,
          settlementId: EMIYA_CALADBOLG_SETTLEMENT,
          clause: '\u6218\u6597\u9636\u6bb5\uff1a\u82e5\u8d62\u5f97\u672c\u573a\u6218\u6597\uff0c\u83b7\u5f974\u6218\u679c\u3002',
        }
      : undefined;
  if (!spec) return undefined;
  // Exact archived native identity after the shared red-skill qualification;
  // the owner and card type cannot be replaced by a lookalike definition.
  const identity = { id: authored.id, ownerId: authored.ownerId, cardType: authored.cardType };
  if (!exact(identity, { id: spec.cardId, ownerId: spec.ownerId, cardType: 'servant_skill' })) return undefined;
  const common = {
    printedClause: spec.clause, targets: [], cost: [], ruleModifiers: [], creates: [],
    lifecycle: {}, responseWindow: { order: 'turn_order', passBehavior: 'decline_this_window' },
    limit: {}, visibility: {}, execution: { mode: 'automatic', allowedOperations: [] },
  };
  const declaration = authored.abilities.find(a => a.id === spec.declarationId);
  if (!authored.abilities.some(a => exact(a, settlement)) ||
      !exact(declaration, { ...common, id: spec.declarationId, kind: 'phase_action',
        activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
        conditions: [], effects: [] }) ||
      !exact(settlement, { ...common, id: spec.settlementId, kind: 'forced_trigger',
        activation: { trigger: 'after_controller_wins_battle', requiresSourceState: 'active' },
        conditions: [
          { type: 'source_phase_ability_used_this_round', abilityId: spec.declarationId },
          { type: 'controller_won_battle' },
        ], effects: [{ type: 'adjust_victory_points', player: 'controller', amount: 4 }] })) return undefined;
  return { declarationId: spec.declarationId, outcome: 'win' };
}
