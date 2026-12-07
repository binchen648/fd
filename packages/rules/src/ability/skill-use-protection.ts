/** Server-only building block for an optional once-per-round protection against one skill use.
 * This module does not discover uses or mutate player resources. Only an authoritative
 * resolution gateway can construct a use and commit the quoted payment with spendMana.
 */
export const SKILL_USE_PROTECTION_MANA = 2;

export interface SkillUseIdentity {
  id: string;
  round: number;
  controllerId: string;
  sourceCardId: string;
  abilityId: string;
}

export interface SkillUseProtectionOffer {
  protectorId: string;
  sourceCardId: string;
}

export interface SkillUseProtection {
  use: SkillUseIdentity;
  recipientIds: readonly string[];
}

export interface PendingSkillUseProtection {
  use: SkillUseIdentity;
  offers: readonly SkillUseProtectionOffer[];
  index: number;
  stage: 'offer' | 'payment' | 'settled';
  recipientIds: readonly string[];
}

export type SkillUseProtectionCommand =
  | { type: 'ask' | 'pass'; actorId: string; decisionId: string }
  | { type: 'pay' | 'refuse'; actorId: string; decisionId: string };

export type SkillUseProtectionDecision = {
  id: string;
  actorId: string;
  options: readonly SkillUseProtectionCommand['type'][];
};

export interface SkillUseProtectionStep {
  pending: PendingSkillUseProtection;
  consumeRoundUseFor?: string;
  manaPayment?: { playerId: string; amount: typeof SKILL_USE_PROTECTION_MANA };
}

export function createSkillUseProtection(
  use: SkillUseIdentity,
  offersInTurnOrder: readonly SkillUseProtectionOffer[],
  alreadyUsedThisRound: ReadonlySet<string>,
): PendingSkillUseProtection {
  if (!use.id || !use.controllerId || !use.sourceCardId || !use.abilityId ||
      !Number.isSafeInteger(use.round) || use.round < 1) throw new Error('Invalid skill use identity');
  const seen = new Set<string>();
  const offers = offersInTurnOrder.filter(offer => {
    if (!offer.protectorId || !offer.sourceCardId || offer.protectorId === use.controllerId ||
        alreadyUsedThisRound.has(offer.protectorId) || seen.has(offer.protectorId)) return false;
    seen.add(offer.protectorId);
    return true;
  }).map(offer => ({ ...offer }));
  return { use: { ...use }, offers, index: 0, stage: offers.length ? 'offer' : 'settled', recipientIds: [] };
}

export function readSkillUseProtectionDecision(
  pending: PendingSkillUseProtection, currentRound: number, payerMana: number,
): SkillUseProtectionDecision | undefined {
  const offer = pending.offers[pending.index];
  if (pending.stage === 'settled' || pending.use.round !== currentRound || !offer) return undefined;
  return {
    id: JSON.stringify([pending.use.id, pending.index, pending.stage]),
    actorId: pending.stage === 'offer' ? offer.protectorId : pending.use.controllerId,
    options: pending.stage === 'offer' ? ['ask', 'pass'] :
      Number.isSafeInteger(payerMana) && payerMana >= SKILL_USE_PROTECTION_MANA ? ['pay', 'refuse'] : ['refuse'],
  };
}

export function advanceSkillUseProtection(
  pending: PendingSkillUseProtection, currentRound: number, payerMana: number,
  command: SkillUseProtectionCommand,
): SkillUseProtectionStep | undefined {
  const decision = readSkillUseProtectionDecision(pending, currentRound, payerMana);
  if (!decision || decision.actorId !== command.actorId || decision.id !== command.decisionId ||
      !decision.options.includes(command.type)) return undefined;
  const offer = pending.offers[pending.index]!;
  if (command.type === 'ask') {
    return { pending: { ...pending, stage: 'payment' }, consumeRoundUseFor: offer.protectorId };
  }
  const index = pending.index + 1;
  const step: SkillUseProtectionStep = { pending: { ...pending, index,
    stage: index < pending.offers.length ? 'offer' : 'settled',
    recipientIds: command.type === 'refuse' ? [...pending.recipientIds, offer.protectorId] : pending.recipientIds } };
  if (command.type === 'pay') step.manaPayment = { playerId: pending.use.controllerId, amount: SKILL_USE_PROTECTION_MANA };
  return step;
}

export function protectsFromSkillUse(
  protection: SkillUseProtection | undefined, use: SkillUseIdentity | undefined, affectedPlayerId: string,
): boolean {
  if (!protection || !use || use.controllerId === affectedPlayerId) return false;
  const origin = protection.use;
  return origin.id === use.id && origin.round === use.round && origin.controllerId === use.controllerId &&
    origin.sourceCardId === use.sourceCardId && origin.abilityId === use.abilityId &&
    protection.recipientIds.includes(affectedPlayerId);
}
