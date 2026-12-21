/** Intent, not just the sign of the balance delta, determines whether an ordinary seal was used. */
export type SealMutationKind = 'use' | 'payment' | 'forced_removal' | 'conversion' | 'grant';

// Preserve historical wire labels. Forced-removal evidence still needs producer-side visibility approval.
const receiptSemantics = {
  use: 'actual_ordinary_use', payment: undefined, forced_removal: 'forced_removal',
  conversion: undefined, grant: undefined,
} as const satisfies Record<SealMutationKind, 'actual_ordinary_use' | 'forced_removal' | undefined>;

export function sealReceiptSemantic(kind: SealMutationKind) {
  return receiptSemantics[kind];
}

/** This is the generic adjust_command_seals effect only. Conversions are explicit, not inferred from delta. */
export function classifyAdjustedSeals(delta: number, ownBalance: boolean, commandSpellSource: boolean,
  directive: unknown): Exclude<SealMutationKind,'conversion'> | undefined {
  if (delta === 0) return undefined;
  if (delta > 0) return 'grant';
  if (ownBalance && directive === 'spend_command_spell') return commandSpellSource ? 'use' : 'payment';
  return 'forced_removal';
}
