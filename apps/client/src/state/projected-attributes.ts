import type { InspectableCard } from './playtest-fixture-loader';

export function applyProjectedAttributes<T extends Pick<InspectableCard, 'keywords'>>(
  face: T,
  card: { definitionId?: string; faceDown?: boolean; attributeOverrides?: readonly string[]; colorTokenAttribute?: string },
): T & { printedAttributes?: string[]; colorTokenAttribute?: string } {
  if (!card.definitionId || card.faceDown) return face;
  const colorTokenPatch = card.colorTokenAttribute ? { colorTokenAttribute: card.colorTokenAttribute } : {};
  if (!card.attributeOverrides) {
    return card.colorTokenAttribute ? { ...face, ...colorTokenPatch } : face;
  }
  const keywords = [...new Set(card.attributeOverrides)];
  const printedAttributes = face.keywords ?? [];
  if (keywords.length === printedAttributes.length && keywords.every(k => printedAttributes.includes(k))) {
    return card.colorTokenAttribute ? { ...face, ...colorTokenPatch } : face;
  }
  return { ...face, printedAttributes, keywords, ...colorTokenPatch };
}
