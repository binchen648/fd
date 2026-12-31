/** Static native pre-stage payment declarations. Runtime eligibility and
 * each payment's settlement remain with its original card-specific validators.
 * Do not add effect-play/payments that use a different continuation lifecycle. */
function payment<I extends string, N extends number, C extends string | undefined>(id: I, count: N, cancel: C) {
  return Object.freeze({ id, count, cancel, human: Object.freeze({ min: cancel === undefined ? 0 : 1, max: count }) });
}
export const GARETH_PAYMENT = payment('gareth-lance-discard', 1, undefined);
export const DISCARD_PAYMENT = payment('additional_discard_play_payment', 2, undefined);
export const SIEG_PAYMENT = payment('sieg-balmung-payment', 1, 'cancel');
export const LIONKING_PAYMENT = payment('lionking-stallion-payment', 1, 'cancel');
export const BABYLON_PAYMENT = payment('gil-babylon-play', 1, 'gil-babylon-cancel');
export const SHIROU_MEAL_PAYMENT = payment('shirou-meal-food-payment', 1, 'cancel');

const nativePayments = [GARETH_PAYMENT, DISCARD_PAYMENT, SIEG_PAYMENT, LIONKING_PAYMENT, BABYLON_PAYMENT, SHIROU_MEAL_PAYMENT] as const;
export function preStagePayment(id: string | undefined) {
  return nativePayments.find(payment => payment.id === id);
}
