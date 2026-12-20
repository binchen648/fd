import contentLibrary from '../../../../../../data/generated/fd-playtest-v1.content-library.json';

export interface CandidateCardSummary {
  id: string;
  name: string;
  cardType: string;
  cost?: number | string;
  power?: number | string;
  printedText: string;
}

export interface RosterCandidateEntry {
  id: string;
  name: string;
  kind: 'master' | 'servant';
  servantClass?: string;
  source: 'compiled_runtime' | 'browser_imported';
  initialRoster?: 'replacement_only';
  cards: CandidateCardSummary[];
}

export interface SeatRosterAssignment {
  seat: number;
  masterId: string;
  servantId: string;
}

const IMPORTED_POOL_STORAGE_KEY = 'fd.roster-sandbox.imported-candidates.v1';

type RawRuleCard = {
  id: string;
  name: string;
  cardType: string;
  printedText?: string;
  initialPlacement?: string;
  ownerId?: string;
  cardFace?: { cost?: unknown; basePower?: unknown };
  abilities?: Array<{ printedClause?: string }>;
};

type RawRuleCharacter = {
  id: string;
  name: string;
  kind: 'master' | 'servant';
  class?: string;
  cardIds?: string[];
  publicInformation?: { initialRoster?: string };
};

function readScalar(v: unknown): number | string | undefined {
  if (typeof v === 'number' || typeof v === 'string') return v;
  if (v && typeof v === 'object') {
    const expr = (v as { printedExpression?: unknown }).printedExpression;
    if (typeof expr === 'number' || typeof expr === 'string') return expr;
  }
  return undefined;
}

function summarizeCompiledCard(c: RawRuleCard): CandidateCardSummary {
  const clauses = (c.abilities ?? [])
    .map((a) => a.printedClause)
    .filter((s): s is string => Boolean(s))
    .join('\n');
  return {
    id: c.id,
    name: c.name,
    cardType: c.cardType,
    cost: readScalar(c.cardFace?.cost),
    power: readScalar(c.cardFace?.basePower),
    printedText: clauses || c.printedText || '',
  };
}

// Draft inspection only. This is not an in-match card instance or a grant.
export function compiledDraftAscension(master: RosterCandidateEntry, catalogueHash?: string) {
  const rules = contentLibrary.rules;
  if (master.kind !== 'master' || master.source !== 'compiled_runtime' ||
      !catalogueHash || catalogueHash !== rules.definitionHash) return;
  const id = master.id + '.skill.ascension';
  const character = (rules.characters as Record<string, RawRuleCharacter>)[master.id];
  const card = (rules.cards as Record<string, RawRuleCard>)[id];
  if (character?.kind !== 'master' || !character.cardIds?.includes(id) ||
      card?.id !== id || card.ownerId !== master.id ||
      card.cardType !== 'master_skill' || card.initialPlacement !== 'outside_game') return;
  if (master.cards.some(c => c.id === id && c.cardType === card.cardType && c.name === card.name)) {
    return summarizeCompiledCard(card);
  }
}

export function loadCompiledCandidatePool(): {
  masters: RosterCandidateEntry[];
  servants: RosterCandidateEntry[];
  replacementOnlyIds: ReadonlySet<string>;
} {
  const rules = (
    contentLibrary as unknown as {
      rules: {
        cards: Record<string, RawRuleCard>;
        characters: Record<string, RawRuleCharacter>;
        decks: Record<string, string[]>;
      };
    }
  ).rules;

  const masters: RosterCandidateEntry[] = [];
  const servants: RosterCandidateEntry[] = [];
  const replacementOnlyIds = new Set<string>();

  for (const ch of Object.values(rules.characters)) {
    if (ch.publicInformation?.initialRoster === 'replacement_only') {
      replacementOnlyIds.add(ch.id);
      continue;
    }
    // MatchSession only accepts starting servants with a complete twelve-card deck.
    if (ch.kind === 'servant' && rules.decks[ch.id]?.length !== 12) continue;
    const cards: CandidateCardSummary[] = (ch.cardIds ?? [])
      .map((cid) => rules.cards[cid])
      .filter((c): c is RawRuleCard => Boolean(c))
      .map(summarizeCompiledCard);

    const entry: RosterCandidateEntry = {
      id: ch.id,
      name: ch.name,
      kind: ch.kind,
      servantClass: ch.class,
      source: 'compiled_runtime',
      cards,
    };

    if (ch.kind === 'master') masters.push(entry);
    else servants.push(entry);
  }

  return { masters, servants, replacementOnlyIds };
}

export function loadBrowserImportedCandidates(): RosterCandidateEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(IMPORTED_POOL_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as RosterCandidateEntry[]) : [];
  } catch {
    return [];
  }
}

export function saveBrowserImportedCandidates(entries: RosterCandidateEntry[]): void {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(IMPORTED_POOL_STORAGE_KEY, JSON.stringify(entries));
}

/**
 * Parses a B-track authoring JSON file (single master or servant archive)
 * so colleagues can preview & stage newly authored characters in their own browser pool.
 */
export function parseCandidateAuthoringJson(rawText: string): RosterCandidateEntry {
  const parsed = JSON.parse(rawText) as Record<string, unknown>;
  const id = typeof parsed.id === 'string' ? parsed.id.trim() : '';
  const name = typeof parsed.name === 'string' ? parsed.name.trim() : '';
  if (!id || !name) {
    throw new Error('候选 JSON 缺少必填字段 id 或 name');
  }
  const kind: 'master' | 'servant' =
    parsed.kind === 'master' || id.startsWith('master.') ? 'master' : 'servant';
  const rawCards = Array.isArray(parsed.cards) ? (parsed.cards as RawRuleCard[]) : [];
  const cards: CandidateCardSummary[] = rawCards.map((c) => ({
    id: String(c.id ?? ''),
    name: String(c.name ?? c.id ?? '未命名卡牌'),
    cardType: String(c.cardType ?? 'unknown'),
    cost: readScalar(c.cardFace?.cost),
    power: readScalar(c.cardFace?.basePower),
    printedText:
      (c.abilities ?? [])
        .map((a) => a.printedClause)
        .filter((s): s is string => Boolean(s))
        .join('\n') ||
      String(c.printedText ?? ''),
  }));

  return {
    id,
    name,
    kind,
    servantClass: typeof parsed.class === 'string' ? parsed.class : undefined,
    source: 'browser_imported',
    ...((parsed.publicInformation as { initialRoster?: unknown } | undefined)?.initialRoster === 'replacement_only'
      ? { initialRoster: 'replacement_only' as const } : {}),
    cards,
  };
}

export function validateSevenSeatRoster(
  seats: readonly SeatRosterAssignment[],
  compiledIds: ReadonlySet<string>,
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (seats.length !== 7) {
    errors.push(`必须配置满 7 个席位（当前 ${seats.length}/7）`);
  }
  const usedMasters = new Set<string>();
  const usedServants = new Set<string>();

  for (const s of seats) {
    if (!s.masterId) errors.push(`P${s.seat} 尚未选择御主`);
    if (!s.servantId) errors.push(`P${s.seat} 尚未选择从者`);
    if (s.masterId) {
      if (usedMasters.has(s.masterId)) errors.push(`御主重复选择：${s.masterId}`);
      usedMasters.add(s.masterId);
      if (!compiledIds.has(s.masterId)) {
        errors.push(`P${s.seat} 所选御主「${s.masterId}」为未编译候选，需合入内容包后才能实机开局`);
      }
    }
    if (s.servantId) {
      if (usedServants.has(s.servantId)) errors.push(`从者重复选择：${s.servantId}`);
      usedServants.add(s.servantId);
      if (!compiledIds.has(s.servantId)) {
        errors.push(`P${s.seat} 所选从者「${s.servantId}」为未编译候选，需合入内容包后才能实机开局`);
      }
    }
  }

  return { valid: errors.length === 0, errors };
}
