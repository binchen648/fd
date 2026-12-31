import type { AbilityPlayerView, ChooseTargetAction } from '../ability/types';

/** Known pre-staging contracts. Unlike ordinary optional effects, these open only
 * after a legal stage command, and a cancellation abandons that same play. */
const preStagePayment = {
  'gareth-lance-discard': { count: 1 },
  additional_discard_play_payment: { count: 2 },
  'sieg-balmung-payment': { count: 1, cancel: 'cancel' },
  'lionking-stallion-payment': { count: 1, cancel: 'cancel' },
  'gil-babylon-play': { count: 1, cancel: 'gil-babylon-cancel' },
  'shirou-meal-food-payment': { count: 1, cancel: 'cancel' },
} as const satisfies Record<string, { count: number; cancel?: string }>;
type Payment = { count: number; cancel?: string };

function continuation(view: AbilityPlayerView, action: ChooseTargetAction, playerId: string): Payment | undefined {
  const pending = view.pendingDecision;
  if (view.phase !== 'action' || view.actionTurn?.regularPlay !== 'pending' ||
      !pending || pending.id !== action.decisionId || !pending.sourceCardInstanceId) return;
  const staged = view.stagedAttacks?.some(batch => batch.playerId === playerId &&
    batch.cards.some(card => card.cardInstanceId === pending.sourceCardInstanceId && !card.faceDown));
  const source = view.cards.find(card => card.instanceId === pending.sourceCardInstanceId && card.controllerPlayerId === playerId);
  const payment: Payment | undefined = source && !staged && ['hand', 'skill'].includes(source.zone) &&
    pending.abilityId && Object.prototype.hasOwnProperty.call(preStagePayment, pending.abilityId)
    ? preStagePayment[pending.abilityId as keyof typeof preStagePayment] : undefined;
  const contract: Payment | undefined = payment ?? (staged ? { count: 1 } : undefined);
  if (!contract || action.max !== contract.count || pending.max !== contract.count) return;
  const expectedMin = contract.cancel ? 1 : 0;
  if (action.min !== expectedMin || pending.min !== expectedMin) return;
  const candidates = new Set(action.candidates.filter(id => pending.candidates.includes(id) && id !== contract.cancel));
  return candidates.size >= contract.count ? contract : undefined;
}

/** AI must complete the selected play's actual payment, not cancel and retry it.
 * Do not modify human legality or force unrelated optional effects. */
export function automationTargetMinimum(view: AbilityPlayerView, action: ChooseTargetAction, playerId: string): number {
  return continuation(view, action, playerId)?.count ?? action.min;
}

/** Explicit cancel choices remain legal for humans, but an AI with a live
 * non-cancel completion should select that continuation. */
export function automationTargetCandidates(view: AbilityPlayerView, action: ChooseTargetAction, playerId: string): string[] {
  const cancel = continuation(view, action, playerId)?.cancel;
  return cancel ? action.candidates.filter(id => id !== cancel) : action.candidates;
}
