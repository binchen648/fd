import type { AbilityPlayerView, ChooseTargetAction } from '../ability/types';

/** Automation that already chose a staged play should complete its single-target
 * payment/choice instead of alternately cancelling the window and confirming it.
 * Human legality (including an empty cancellation) is deliberately unchanged. */
export function automationTargetMinimum(view: AbilityPlayerView, action: ChooseTargetAction, playerId: string): number {
  const pending = view.pendingDecision;
  if (view.phase !== 'action' || view.actionTurn?.regularPlay !== 'pending' ||
      !pending || pending.id !== action.decisionId || !pending.sourceCardInstanceId ||
      action.min !== 0 || action.max !== 1 || pending.min !== 0 || pending.max !== 1 ||
      !action.candidates.some(id => pending.candidates.includes(id)) ||
      !view.stagedAttacks?.some(batch => batch.playerId === playerId &&
        batch.cards.some(card => card.cardInstanceId === pending.sourceCardInstanceId && !card.faceDown))) return action.min;
  return 1;
}
