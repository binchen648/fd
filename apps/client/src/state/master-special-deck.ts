import contentLibrary from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { resolveCardImageUrl } from './fd-asset-registry';

export interface MasterSpecialDeckStaticEntry {
  cardId: string;
  name: string;
  copies: number;
  imageUrl: string;
  printedText: string;
}

export interface ProjectedSpecialDeckSummaryLike {
  key: string;
  labelZh: string;
  deckCount: number;
  handCount?: number;
  discardCount?: number;
}

export interface MasterSpecialDeckView {
  key: string;
  labelZh: string;
  handCardIds: string[];
  discardCardIds: string[];
  deckRemaining?: number;
  deckTotal?: number;
  staticEntries?: MasterSpecialDeckStaticEntry[];
}

type RawMasterRecord = {
  id: string;
  name: string;
  independentDeck?: {
    entries?: Array<{ cardId: string; copies?: number }>;
  };
};

type NativeSetupEffect = { type?: string; definitions?: Array<{ definitionId?: string; quantity?: number }>; definitionIds?: string[] };

const nativeRules = contentLibrary.rules as unknown as {
  characters: Record<string, { cardIds: string[] }>;
  cards: Record<string, { abilities: Array<{ activation?: { trigger?: string }; effects: NativeSetupEffect[] }> }>;
};

function gameStartEffects(masterId?: string) {
  return (masterId ? nativeRules.characters[masterId]?.cardIds : [])?.flatMap(id =>
    nativeRules.cards[id]?.abilities
      .filter(a => a.activation?.trigger === 'game_start')
      .flatMap(a => a.effects) ?? []) ?? [];
}

type RawCardRecord = {
  id: string;
  name: string;
  cardType?: string;
  printedText?: string;
};

const masterById = new Map<string, RawMasterRecord>(
  ((contentLibrary as unknown as { masters?: RawMasterRecord[] }).masters ?? []).map((m) => [m.id, m]),
);

const cardById = new Map<string, RawCardRecord>(
  ((contentLibrary as unknown as { cards?: RawCardRecord[] }).cards ?? []).map((c) => [c.id, c]),
);

/**
 * Projects a Master's special deck (e.g. Nrvnqsr Chaos's 15-card Beast side deck,
 * Kiritsugu's Origin Bullet independent deck, Kayneth's Volumen Hydrargyrum independent deck)
 * from authoritative visible cards & compiled content metadata.
 */
export function buildMasterSpecialDeckView(input: {
  masterId?: string;
  viewerId?: string;
  visibleCards: ReadonlyArray<{
    instanceId: string;
    definitionId?: string;
    ownerPlayerId: string;
    zone: string;
  }>;
  projectedSpecialDecks?: ReadonlyArray<ProjectedSpecialDeckSummaryLike>;
  exactSideDeckRemaining?: number;
  exactIndependentDeckRemaining?: number;
}): MasterSpecialDeckView | undefined {
  const {
    masterId,
    viewerId,
    visibleCards,
    projectedSpecialDecks,
    exactSideDeckRemaining,
    exactIndependentDeckRemaining,
  } = input;
  if (!viewerId) return undefined;

  const findProjectedSummary = (kind: 'side' | 'independent'): ProjectedSpecialDeckSummaryLike | undefined => {
    if (!projectedSpecialDecks || projectedSpecialDecks.length === 0) return undefined;
    if (kind === 'side') {
      return (
        projectedSpecialDecks.find((s) => /side|beast|chaos/i.test(s.key)) ??
        (projectedSpecialDecks.length === 1 ? projectedSpecialDecks[0] : undefined)
      );
    }
    return (
      projectedSpecialDecks.find((s) => /independent/i.test(s.key)) ??
      (projectedSpecialDecks.length === 1 ? projectedSpecialDecks[0] : undefined)
    );
  };

  const handCardIds = visibleCards
    .filter((c) => c.ownerPlayerId === viewerId && c.zone === 'definition_side_hand')
    .map((c) => c.instanceId);
  const discardCardIds = visibleCards
    .filter((c) => c.ownerPlayerId === viewerId && c.zone === 'definition_side_discard')
    .map((c) => c.instanceId);

  const setup = gameStartEffects(masterId);
  const beastIds = setup.find(effect => effect.type === 'definition_side_deck_setup')?.definitionIds;
  const isChaos = masterId === 'master.chaos';
  if (isChaos || handCardIds.length > 0 || discardCardIds.length > 0) {
    const projected = findProjectedSummary('side');
    const visibleActiveBeasts = visibleCards.filter(
      (c) =>
        c.ownerPlayerId === viewerId &&
        typeof c.definitionId === 'string' &&
        beastIds?.includes(c.definitionId) &&
        ['attack_area', 'field', 'definition_side_hand', 'definition_side_discard'].includes(c.zone),
    ).length;
    const deckTotal = beastIds?.length;
    const deckRemaining =
      projected !== undefined
        ? projected.deckCount
        : exactSideDeckRemaining !== undefined
          ? exactSideDeckRemaining
          : deckTotal !== undefined
            ? Math.max(0, deckTotal - visibleActiveBeasts)
            : undefined;
    return {
      key: projected?.key ?? (isChaos ? 'master.chaos.beasts' : `${masterId ?? 'master'}.side_deck`),
      labelZh: projected?.labelZh ?? (isChaos ? '兽群牌堆' : '御主侧牌堆'),
      handCardIds,
      discardCardIds,
      ...(deckRemaining !== undefined ? { deckRemaining } : {}),
      ...(deckTotal !== undefined ? { deckTotal } : {}),
    };
  }

  const masterRecord = masterId ? masterById.get(masterId) : undefined;
  const projected = findProjectedSummary('independent');
  const remaining = projected?.deckCount ?? exactIndependentDeckRemaining;
  // A legacy deck may still exist in a restored room. Without an authoritative positive
  // count/summary, a catalogue reference alone does not establish a physical pile.
  const hasLegacyDeck = projected !== undefined || (remaining !== undefined && remaining > 0);
  const explicitDeck = setup.find(effect => effect.type === 'create_independent_deck')?.definitions;
  const entries = explicitDeck
    ? explicitDeck.flatMap(entry => entry.definitionId && Number.isSafeInteger(entry.quantity) && entry.quantity! > 0
        ? [{cardId: entry.definitionId, copies: entry.quantity}] : [])
    : hasLegacyDeck ? masterRecord?.independentDeck?.entries ?? [] : [];
  if (entries.length > 0) {
    const staticEntries: MasterSpecialDeckStaticEntry[] = entries.map((entry) => {
      const card = cardById.get(entry.cardId);
      return {
        cardId: entry.cardId,
        name: card?.name ?? entry.cardId,
        copies: entry.copies ?? 1,
        imageUrl: resolveCardImageUrl({ definitionId: entry.cardId, cardType: card?.cardType ?? 'master_deck_card' }),
        printedText: card?.printedText ?? '御主独立牌堆专属卡牌。',
      };
    });
    const deckTotal = staticEntries.reduce((sum, e) => sum + e.copies, 0);
    return {
      key: projected?.key ?? `${masterId}.independent_deck`,
      labelZh: projected?.labelZh ?? '御主独立牌堆',
      handCardIds: [],
      discardCardIds: [],
      deckTotal,
      ...(remaining !== undefined ? { deckRemaining: remaining } : {}),
      staticEntries,
    };
  }

  if (projectedSpecialDecks && projectedSpecialDecks.length > 0) {
    const primary = projectedSpecialDecks[0]!;
    return {
      key: primary.key,
      labelZh: primary.labelZh,
      handCardIds: [],
      discardCardIds: [],
      deckRemaining: primary.deckCount,
    };
  }

  return undefined;
}
