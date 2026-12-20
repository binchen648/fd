import { reservedAscensionIdentity } from './ascension-access';

/** Only the ordinary public skills; overview prose may include unrevealed ascensions. */
export function publicMasterRules(cards: readonly {
  id: string; name: string; cardType: string; initialPlacement?: string; printedText?: string;
}[], fallback: string) {
  return cards.filter(card => card.cardType === 'master_skill' && card.initialPlacement !== 'outside_game' &&
    !reservedAscensionIdentity(card.id)).map(card => {
    const text = card.printedText?.trim();
    return text ? '【' + card.name + '】\n' + text : '【' + card.name + '】';
  }).join('\n\n') || fallback;
}
