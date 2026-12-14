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

  const isChaos = masterId === 'master.chaos';
  if (isChaos || handCardIds.length > 0 || discardCardIds.length > 0) {
    const projected = findProjectedSummary('side');
    const visibleActiveBeasts = visibleCards.filter(
      (c) =>
        c.ownerPlayerId === viewerId &&
        typeof c.definitionId === 'string' &&
        c.definitionId.startsWith('master.chaos.skill.s') &&
        ['attack_area', 'field', 'definition_side_hand', 'definition_side_discard'].includes(c.zone),
    ).length;
    const deckTotal = isChaos ? 15 : undefined;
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
  const entries = masterRecord?.independentDeck?.entries ?? [];
  if (entries.length > 0) {
    const projected = findProjectedSummary('independent');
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
    const entryCardIds = new Set(staticEntries.map((e) => e.cardId));
    const visibleDrawnOrSpent = visibleCards.filter(
      (c) =>
        c.ownerPlayerId === viewerId &&
        typeof c.definitionId === 'string' &&
        entryCardIds.has(c.definitionId) &&
        c.zone !== 'independent_deck',
    ).length;
    const deckRemaining =
      projected !== undefined
        ? projected.deckCount
        : exactIndependentDeckRemaining !== undefined
          ? exactIndependentDeckRemaining
          : Math.max(0, deckTotal - visibleDrawnOrSpent);
    return {
      key: projected?.key ?? `${masterId}.independent_deck`,
      labelZh: projected?.labelZh ?? '御主独立牌堆',
      handCardIds: [],
      discardCardIds: [],
      deckTotal,
      deckRemaining,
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
