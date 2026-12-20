import type { InspectableCard } from './playtest-fixture-loader';

export function applyProjectedAttributes<T extends Pick<InspectableCard, 'keywords'>>(
  face: T,
  card: { definitionId?: string; faceDown?: boolean; attributeOverrides?: readonly string[] },
): T & { printedAttributes?: string[] } {
  if (!card.definitionId || card.faceDown || !card.attributeOverrides) return face;
  const keywords = [...new Set(card.attributeOverrides)];
  const printedAttributes = face.keywords ?? [];
  if (keywords.length === printedAttributes.length && keywords.every(k => printedAttributes.includes(k))) return face;
  return { ...face, printedAttributes, keywords };
}
