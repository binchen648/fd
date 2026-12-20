import contentLibrary from '../../../../../data/generated/fd-playtest-v1.content-library.json';
import { resolveCardImageUrl, resolveEntityImageUrl } from '../../state/fd-asset-registry';
import { PEPE_NIRVANA,pepePrintedFace } from '../../state/pepe-printed-faces';
import { vfxDispatcher } from '../v3/vfx/VfxDispatcher';
import type { AnimationSpeed } from '../v3/vfx/vfx-types';

export function resolvePublicAssetUrl(assetPath: string): string {
  const base = ((import.meta as unknown as { env?: Record<string, string> }).env?.BASE_URL ?? '/').replace(/\/$/, '');
  const normalized = assetPath.startsWith('/') ? assetPath : `/${assetPath}`;
  return `${base}${normalized}`;
}

export type PeripheralRoute =
  | 'menu'
  | 'lobby'
  | 'room_prep'
  | 'draft'
  | 'character_select'
  | 'loading'
  | 'playing'
  | 'rules'
  | 'codex'
  | 'settings';

export type PeripheralGlobalErrorKind =
  | 'disconnected'
  | 'reconnecting'
  | 'room_full'
  | 'room_not_found'
  | 'player_left'
  | null;

export interface PeripheralSettings {
  masterVolume: number; // 0..100
  sfxVolume: number; // 0..100
  bgmVolume: number; // 0..100
  animationSpeed: AnimationSpeed;
  reduceMotion: boolean;
  highContrastText: boolean;
  confirmBeforeExit: boolean;
}

const SETTINGS_STORAGE_KEY = 'fd.peripheral.settings.v1';

export const DEFAULT_PERIPHERAL_SETTINGS: PeripheralSettings = {
  masterVolume: 80,
  sfxVolume: 85,
  bgmVolume: 65,
  animationSpeed: 1,
  reduceMotion: false,
  highContrastText: false,
  confirmBeforeExit: true,
};

export function loadPeripheralSettings(): PeripheralSettings {
  if (typeof window === 'undefined') return DEFAULT_PERIPHERAL_SETTINGS;
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_PERIPHERAL_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<PeripheralSettings>;
    return {
      masterVolume: typeof parsed.masterVolume === 'number' ? parsed.masterVolume : 80,
      sfxVolume: typeof parsed.sfxVolume === 'number' ? parsed.sfxVolume : 85,
      bgmVolume: typeof parsed.bgmVolume === 'number' ? parsed.bgmVolume : 65,
      animationSpeed:
        parsed.animationSpeed === 0 ||
        parsed.animationSpeed === 0.5 ||
        parsed.animationSpeed === 1 ||
        parsed.animationSpeed === 1.5
          ? parsed.animationSpeed
          : 1,
      reduceMotion: Boolean(parsed.reduceMotion),
      highContrastText: Boolean(parsed.highContrastText),
      confirmBeforeExit: parsed.confirmBeforeExit !== false,
    };
  } catch {
    return DEFAULT_PERIPHERAL_SETTINGS;
  }
}

export function savePeripheralSettings(next: PeripheralSettings): void {
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota errors
    }
  }
  vfxDispatcher.setSpeed(next.animationSpeed);
  vfxDispatcher.setReducedMotion(next.reduceMotion);
}

export type CodexCategory =
  | 'all'
  | 'master'
  | 'servant'
  | 'servant_skill'
  | 'master_skill'
  | 'noble_phantasm'
  | 'event'
  | 'other';

export interface CodexEntry {
  id: string;
  name: string;
  category: Exclude<CodexCategory, 'all'>;
  categoryLabelZh: string;
  imageUrl: string;
  cost?: number | string;
  power?: number | string;
  servantClass?: string;
  rulesText: string;
  ownerName?: string;
}

type RawPack = {
  rules?: {
    characters?: Record<
      string,
      {
        id: string;
        name: string;
        kind: 'master' | 'servant';
        class?: string;
        publicInformation?: { initialRoster?: string };
      }
    >;
    cards?: Record<
      string,
      {
        id: string;
        name: string;
        cardType?: string;
        printedText?: string;
        ownerId?: string;
        keywords?: string[];
        cardFace?: { cost?: unknown; basePower?: unknown };
        abilities?: Array<{ printedClause?: string }>;
      }
    >;
    eventCatalog?: Record<
      string,
      {
        id: string;
        name: string;
        printedText?: string;
        summaryZh?: string;
        descriptionZh?: string;
      }
    >;
  };
};

function formatFaceStat(raw: unknown): number | string | undefined {
  if (typeof raw === 'number' || typeof raw === 'string') return raw;
  if (raw && typeof raw === 'object') {
    const rec = raw as { printedExpression?: unknown; formula?: unknown };
    if (typeof rec.printedExpression === 'string' && rec.printedExpression.trim()) {
      return rec.printedExpression.trim();
    }
    if (typeof rec.formula === 'string' && rec.formula.trim()) {
      return rec.formula.trim();
    }
  }
  return undefined;
}

let cachedCodex: CodexEntry[] | null = null;

/**
 * Loads 100% real compiled cards & characters from `fd-playtest-v1.content-library.json`.
 * Never fabricates nonexistent cards or skills.
 */
export function loadRealCodexEntries(): CodexEntry[] {
  if (cachedCodex) return cachedCodex;
  const pack = contentLibrary as unknown as RawPack & { cards?: Array<{ id?: string; printedText?: string }> };
  const entries: CodexEntry[] = [];
  const charNameById = new Map<string, string>();
  const displayPrintedTextById = new Map<string, string>();
  for (const displayCard of pack.cards ?? []) {
    if (displayCard.id && typeof displayCard.printedText === 'string' && displayCard.printedText.trim()) {
      displayPrintedTextById.set(displayCard.id, displayCard.printedText.trim());
    }
  }

  for (const ch of Object.values(pack.rules?.characters ?? {})) {
    charNameById.set(ch.id, ch.name);
    if (ch.kind === 'servant' && ch.publicInformation?.initialRoster === 'replacement_only') continue;
    entries.push({
      id: ch.id,
      name: ch.name,
      category: ch.kind === 'master' ? 'master' : 'servant',
      categoryLabelZh: ch.kind === 'master' ? '御主卡' : '从者卡',
      imageUrl: resolveEntityImageUrl(ch.kind, ch.id),
      servantClass: ch.class,
      rulesText: ch.kind === 'master' ? `御主角色卡：${ch.name}` : `从者职阶：${ch.class ?? 'Servant'} · ${ch.name}`,
    });
  }

  for (const card of Object.values(pack.rules?.cards ?? {})) {
    const rawType = (card.cardType ?? '').toLowerCase();
    const isNp =
      rawType.includes('noble') ||
      (card.keywords ?? []).some((k) => k.includes('宝具')) ||
      card.name.includes('宝具');
    let category: Exclude<CodexCategory, 'all'> = 'other';
    let categoryLabelZh = '其他卡牌';
    if (isNp) {
      category = 'noble_phantasm';
      categoryLabelZh = '宝具卡';
    } else if (rawType.includes('servant_skill')) {
      category = 'servant_skill';
      categoryLabelZh = '从者技能卡';
    } else if (rawType.includes('master_skill')) {
      category = 'master_skill';
      categoryLabelZh = '御主技能卡';
    } else if (rawType.includes('event') || rawType.includes('situation')) {
      category = 'event';
      categoryLabelZh = rawType.includes('situation') ? '局势卡' : '事件卡';
    }

    if(card.id===PEPE_NIRVANA)categoryLabelZh='升华技';
    const rulesText =
      pepePrintedFace(card.id)?.printedText?.trim() ||
      displayPrintedTextById.get(card.id) ||
      card.printedText?.trim() ||
      (card.abilities ?? [])
        .map((a) => a.printedClause?.trim())
        .filter(Boolean)
        .join('\n') ||
      '以正式卡面印文为准。';

    entries.push({
      id: card.id,
      name: card.name,
      category,
      categoryLabelZh,
      imageUrl: resolveCardImageUrl({ definitionId: card.id, cardType: card.cardType }),
      cost: formatFaceStat(card.cardFace?.cost),
      power: formatFaceStat(card.cardFace?.basePower),
      rulesText,
      ownerName: card.ownerId ? charNameById.get(card.ownerId) : undefined,
    });
  }

  for (const ev of Object.values(pack.rules?.eventCatalog ?? {})) {
    entries.push({
      id: ev.id,
      name: ev.name,
      category: 'event',
      categoryLabelZh: '事件卡',
      imageUrl: resolveCardImageUrl({ definitionId: ev.id, cardType: 'event' }),
      rulesText: ev.printedText?.trim() || ev.summaryZh?.trim() || ev.descriptionZh?.trim() || '正式事件卡。',
    });
  }

  cachedCodex = entries;
  return entries;
}
