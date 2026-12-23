import library from '../../../../data/generated/fd-playtest-v1.content-library.json';

type Face = { id?: string; printedText?: string; abilities?: readonly { printedClause?: string }[] };
const published = new Map<string, string | undefined>(library.cards.map(c => [c.id, c.printedText]));

/** A definition's public prose, never an authorization to reveal its identity.
 * Pin the published catalogue to the room's pack; old/custom packs keep their own wording. */
export function cardFaceText(card: Face, definitionHash?: string): string {
  const face = definitionHash === library.rules.definitionHash && card.id ? published.get(card.id) : undefined;
  if (face?.trim()) return face;
  if (card.printedText?.trim()) return card.printedText;
  return [...new Set((card.abilities ?? []).map(a => a.printedClause).filter((s): s is string => !!s?.trim()))].join('\n');
}
