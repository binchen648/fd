import { isStoredCardValueId } from './stored-card-value-id';
import type { RuleNode } from './types';

function storedRef(value: unknown): string | undefined {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
  const node = value as RuleNode;
  return Object.keys(node).length === 2 && node.formulaRef === 'card.storedValue' && isStoredCardValueId(node.id)
    ? node.id as string : undefined;
}

/** One selected numeric mode, expressed with the existing gt/lte condition nodes. */
export function isStoredModeGate(conditions: unknown): boolean {
  if (!Array.isArray(conditions) || conditions.length !== 2) return false;
  const [lower, upper] = conditions as RuleNode[];
  if (!lower || !upper || lower.type !== 'gt' || upper.type !== 'lte' ||
      Object.keys(lower).some(key => !['type', 'left', 'right'].includes(key)) ||
      Object.keys(upper).some(key => !['type', 'left', 'right'].includes(key))) return false;
  const firstId = storedRef(lower.left);
  return !!firstId && firstId === storedRef(upper.left) &&
    Number.isSafeInteger(lower.right) && Number.isSafeInteger(upper.right) &&
    (lower.right as number) >= 0 && (lower.right as number) <= 2 &&
    upper.right === (lower.right as number) + 1;
}
