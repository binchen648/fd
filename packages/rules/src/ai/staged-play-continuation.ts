import type { AbilityPlayerView, ChooseTargetAction } from '../ability/types';
import { preStagePayment } from '../ability/pre-stage-payment-contract';
type Payment = { count: number; cancel?: string | undefined; human: { min: number; max: number } };

function continuation(view: AbilityPlayerView, action: ChooseTargetAction, playerId: string): Payment | undefined {
  const pending = view.pendingDecision;
  if (view.phase !== 'action' || view.actionTurn?.regularPlay !== 'pending' ||
      !pending || pending.id !== action.decisionId || !pending.sourceCardInstanceId) return;
  const staged = view.stagedAttacks?.some(batch => batch.playerId === playerId &&
    batch.cards.some(card => card.cardInstanceId === pending.sourceCardInstanceId && !card.faceDown));
  const source = view.cards.find(card => card.instanceId === pending.sourceCardInstanceId && card.controllerPlayerId === playerId);
  const payment: Payment | undefined = source && !staged && ['hand', 'skill'].includes(source.zone) &&
    pending.abilityId ? preStagePayment(pending.abilityId) : undefined;
  const contract: Payment | undefined = payment ?? (staged ? { count: 1, human: { min: 0, max: 1 } } : undefined);
  if (!contract || action.max !== contract.human.max || pending.max !== contract.human.max) return;
  if (action.min !== contract.human.min || pending.min !== contract.human.min) return;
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
