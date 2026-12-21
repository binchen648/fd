import type { SealMutationKind } from './seal-mutation';

interface SealInventory {
  commandSpells?: number;
}

/** Each caller declares intent; amounts are magnitudes except for a signed conversion. */
type SealInventoryChange = {
  [Kind in SealMutationKind]: { kind: Kind; amount: number };
}[SealMutationKind];

function inventoryDelta(change: SealInventoryChange): number {
  switch (change.kind) {
    case 'use':
    case 'payment':
    case 'forced_removal':
      return -change.amount;
    case 'grant':
    case 'conversion':
      return change.amount;
    default: {
      const exhaustive: never = change;
      return exhaustive;
    }
  }
}

/** Writes only the balance. Existing owners still emit facts and dispatch hooks. */
export function commitSealInventory(player: SealInventory, change: SealInventoryChange) {
  const before = Number(player.commandSpells ?? 3);
  const delta = inventoryDelta(change);
  const after = before + delta;
  if (!Number.isSafeInteger(change.amount) || (change.kind !== 'conversion' && change.amount < 0) ||
      !Number.isSafeInteger(before) || !Number.isSafeInteger(after) || after < 0) {
    throw new RangeError('Invalid command seal inventory change');
  }
  player.commandSpells = after;
  return { before, after, delta: delta === 0 ? 0 : delta };
}
