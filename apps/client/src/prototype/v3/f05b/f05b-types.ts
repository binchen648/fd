import { effectText } from '../effect-labels';
import type {
  ClientAvailableAction,
  ClientInteractionWindow,
  InspectableCard,
} from '../../../state/playtest-fixture-loader';

/**
 * Frontend optional extension types aligned with RFC-F05-TOKEN & RFC-F05-RESIDUAL.
 * Does NOT modify packages/rules; strictly validates incoming projections at runtime.
 */

export type TokenTone = 'buff' | 'debuff' | 'neutral';
export type TokenVisibility = 'public' | 'owner_only';
export type TokenCleanup =
  | 'expire_at_round_end'
  | 'while_source_active'
  | 'manual'
  | 'permanent';

export const TOKEN_ICON_WHITELIST = [
  'reaction',
  'ruler',
  'shield',
  'flame',
  'mana',
  'power',
  'seal',
  'curse',
  'star',
  'default',
] as const;

export type TokenIconKey = (typeof TOKEN_ICON_WHITELIST)[number];

const TOKEN_ICON_SET: ReadonlySet<string> = new Set(TOKEN_ICON_WHITELIST);
const TOKEN_TONE_SET: ReadonlySet<string> = new Set(['buff', 'debuff', 'neutral']);
const TOKEN_VISIBILITY_SET: ReadonlySet<string> = new Set(['public', 'owner_only']);
const TOKEN_CLEANUP_SET: ReadonlySet<string> = new Set([
  'expire_at_round_end',
  'while_source_active',
  'manual',
  'permanent',
]);

export interface ProjectedPlayerToken {
  id: string;
  labelZh: string;
  stacks: number;
  tone: TokenTone;
  visibility: TokenVisibility;
  cleanup: TokenCleanup;
  expiresAtRound?: number;
  summaryZh?: string;
  iconKey?: TokenIconKey;
}

export type ProjectedCardToken = ProjectedPlayerToken;

export type ResidualBindingTarget =
  | { kind: 'player'; playerId: string }
  | { kind: 'location'; locationId: string }
  | { kind: 'global' };

export type ResidualCleanupPolicy =
  | 'remain_active'
  | 'expire_after_duration'
  | 'close_at_round_end'
  | 'discard_at_round_end'
  | 'manual';

export interface ProjectedResidualMeta {
  isResidual: true;
  ownerPlayerId: string;
  controllerPlayerId: string;
  bindingTarget: ResidualBindingTarget;
  currentLocationId?: string | null;
  cleanupPolicy: ResidualCleanupPolicy;
  hasActivePhaseAbility: boolean;
}

/**
 * Canonical ownership belongs to RFC-F05-PLAY / RFC-F05-ABILITY.
 * Listed here as an optional frontend mirror for strict typing only.
 */
export interface ProjectedSkillAvailability {
  cardInstanceId: string;
  abilityId?: string;
  scope: 'card_play' | 'ability_activation';
  availability:
    | 'available'
    | 'temporarily_unavailable'
    | 'exhausted_for_match';
  reasonCode?: string;
}

/**
 * Optional structured discriminator for card-token target windows.
 * A-track gap: current PendingDecision only emits generic `template: 'target'`;
 * frontend never guesses from UI text and only activates card-token mode when
 * this structured field is explicitly present.
 */
export interface F05BInteractionWindowExt extends ClientInteractionWindow {
  targetPurpose?: 'card_token_attachment' | 'general_target';
}

export function resolveTokenIconKey(raw: unknown): TokenIconKey {
  if (typeof raw === 'string' && TOKEN_ICON_SET.has(raw)) {
    return raw as TokenIconKey;
  }
  return 'default';
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

const echoPrefix = 'mark.baobhan.echo.';
const streakId = 'mark.artoria_alt.consecutive_play';
const counters = new Set(['xiangyu.reaction', 'muramasa.tameshigiri_power', 'ruler.seal', 'akiha.bloodlust', 'fujino.pain', 'peperoncino.india.size']);

export function isPriorityCounter({ id }: ProjectedPlayerToken) {
  return counters.has(id) || id.startsWith('mark.') || id.startsWith('fujino.injury.');
}

function priority(token: ProjectedPlayerToken) {
  const { id, tone } = token;
  // Keep a real public defeat visible even when counters fill a compact rail.
  if (tone === 'debuff' && (id === 'status.effect_defeat' || id === 'olga.return_silence_defeat')) return 2;
  return Number(isPriorityCounter(token));
}

const additiveSignedLabelPattern = /[+-]\d+(?:威|魔|点)?$/;
const trailingSignLabelPattern = /[+-]$/;
const powerOrManaGainPattern = /(?:合计威力|威力|魔力获得|获得魔力)/;
const manaCostPattern = /(?:魔力消耗|魔耗)/;

export function tokenValue({id, labelZh, stacks, tone}: ProjectedPlayerToken) {
  if (id.startsWith(echoPrefix)) return '威 ' + stacks;
  if (id === streakId + '.next') return ''; // The projected label already states the forecast.
  if (id === streakId) return stacks + ' 回合';
  if (additiveSignedLabelPattern.test(labelZh)) return '';
  if (id === 'round.total_power_bonus' || powerOrManaGainPattern.test(labelZh)) {
    if (trailingSignLabelPattern.test(labelZh)) return String(stacks);
    return (tone === 'debuff' ? '-' : '+') + stacks;
  }
  if (manaCostPattern.test(labelZh)) {
    if (trailingSignLabelPattern.test(labelZh)) return String(stacks);
    return (tone === 'buff' ? '-' : '+') + stacks;
  }
  return '×' + stacks;
}

function parseSingleToken(raw: unknown): ProjectedPlayerToken | null {
  if (!isRecord(raw)) return null;
  if (typeof raw.id !== 'string' || raw.id.length === 0) return null;
  if (typeof raw.labelZh !== 'string' || raw.labelZh.length === 0) return null;
  const echo = raw.id.startsWith(echoPrefix);
  const emptyReaction = raw.id === 'xiangyu.reaction' && raw.visibility === 'owner_only' && raw.stacks === 0;
  if (typeof raw.stacks !== 'number' || !Number.isFinite(raw.stacks)) return null;
  if (!echo && !emptyReaction && raw.stacks < 1) return null;
  if (typeof raw.tone !== 'string' || !TOKEN_TONE_SET.has(raw.tone)) return null;
  if (typeof raw.visibility !== 'string' || !TOKEN_VISIBILITY_SET.has(raw.visibility)) return null;
  if (typeof raw.cleanup !== 'string' || !TOKEN_CLEANUP_SET.has(raw.cleanup)) return null;

  const iconKey =
    raw.iconKey !== undefined ? resolveTokenIconKey(raw.iconKey) : undefined;
  const expiresAtRound =
    typeof raw.expiresAtRound === 'number' && Number.isFinite(raw.expiresAtRound)
      ? raw.expiresAtRound
      : undefined;
  const summaryZh = typeof raw.summaryZh === 'string' ? raw.summaryZh : undefined;

  return {
    id: raw.id,
    labelZh: echo ? '分身' : raw.id === streakId ? '连打' : effectText(raw.labelZh, raw.tone === 'buff' ? '增益' : raw.tone === 'debuff' ? '减益' : '状态'),
    // Normalize the displayed count here so the badge, accessible label and animation agree.
    stacks: (raw.id==='status.effect_defeat'||raw.id==='olga.return_silence_defeat') &&
      typeof raw.defeatLayers==='number' && Number.isSafeInteger(raw.defeatLayers) && raw.defeatLayers>0
      ? raw.defeatLayers : echo ? raw.stacks : Math.floor(raw.stacks),
    tone: raw.tone as TokenTone,
    visibility: raw.visibility as TokenVisibility,
    cleanup: raw.cleanup as TokenCleanup,
    ...(expiresAtRound !== undefined ? { expiresAtRound } : {}),
    ...(summaryZh !== undefined ? { summaryZh: effectText(summaryZh, '暂无效果说明') } : {}),
    ...(iconKey !== undefined ? { iconKey } : {}),
  };
}

/**
 * Strictly preserves `undefined` (not projected by Runtime) vs `[]` (authoritative empty).
 */
export function normalizeProjectedTokens(raw: unknown): ProjectedPlayerToken[] | undefined {
  if (raw === undefined) return undefined;
  if (!Array.isArray(raw)) return undefined;
  const parsed: ProjectedPlayerToken[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const token = parseSingleToken(item);
    if (!token || seen.has(token.id)) continue;
    seen.add(token.id);
    parsed.push(token);
  }
  return parsed.sort((a, b) => priority(b) - priority(a));
}

/**
 * Defense-in-depth filter for top 7-seat public capsules.
 * Server MUST strip private tokens first; frontend also enforces visibility === 'public'.
 */
export function filterPublicTokens(
  tokens: readonly ProjectedPlayerToken[] | undefined,
): ProjectedPlayerToken[] | undefined {
  if (tokens === undefined) return undefined;
  return tokens.filter((t) => t.visibility === 'public');
}

/**
 * Defense-in-depth filter for card-attached tokens.
 * Hidden / unrevealed opponent face-down cards must never expose attached tokens.
 */
export function filterCardAttachedTokens(
  card: Pick<InspectableCard, 'visibility' | 'tokens'> & { faceDown?: boolean },
  isOwnerOrSelf: boolean,
): ProjectedCardToken[] | undefined {
  const normalized = normalizeProjectedTokens(card.tokens);
  if (normalized === undefined) return undefined;
  const hiddenFromViewer =
    !isOwnerOrSelf &&
    (card.faceDown === true ||
      card.visibility === '暗置' ||
      card.visibility === '仅本人' ||
      card.visibility === '隐藏');
  if (hiddenFromViewer) return undefined;
  return isOwnerOrSelf ? normalized : normalized.filter((t) => t.visibility === 'public');
}

const RESIDUAL_CLEANUP_SET: ReadonlySet<string> = new Set([
  'remain_active',
  'expire_after_duration',
  'close_at_round_end',
  'discard_at_round_end',
  'manual',
]);

export function normalizeResidualMeta(raw: unknown): ProjectedResidualMeta | undefined {
  if (!isRecord(raw) || raw.isResidual !== true) return undefined;
  if (typeof raw.ownerPlayerId !== 'string' || typeof raw.controllerPlayerId !== 'string') {
    return undefined;
  }
  if (!isRecord(raw.bindingTarget) || typeof raw.bindingTarget.kind !== 'string') {
    return undefined;
  }
  let bindingTarget: ResidualBindingTarget;
  if (raw.bindingTarget.kind === 'player' && typeof raw.bindingTarget.playerId === 'string') {
    bindingTarget = { kind: 'player', playerId: raw.bindingTarget.playerId };
  } else if (
    raw.bindingTarget.kind === 'location' &&
    typeof raw.bindingTarget.locationId === 'string'
  ) {
    bindingTarget = { kind: 'location', locationId: raw.bindingTarget.locationId };
  } else if (raw.bindingTarget.kind === 'global') {
    bindingTarget = { kind: 'global' };
  } else {
    return undefined;
  }

  const cleanupPolicy: ResidualCleanupPolicy =
    typeof raw.cleanupPolicy === 'string' && RESIDUAL_CLEANUP_SET.has(raw.cleanupPolicy)
      ? (raw.cleanupPolicy as ResidualCleanupPolicy)
      : 'remain_active';

  const currentLocationId =
    typeof raw.currentLocationId === 'string'
      ? raw.currentLocationId
      : raw.currentLocationId === null
        ? null
        : undefined;

  return {
    isResidual: true,
    ownerPlayerId: raw.ownerPlayerId,
    controllerPlayerId: raw.controllerPlayerId,
    bindingTarget,
    ...(currentLocationId !== undefined ? { currentLocationId } : {}),
    cleanupPolicy,
    hasActivePhaseAbility: Boolean(raw.hasActivePhaseAbility),
  };
}

export interface PartitionedResiduals {
  /** Zone 1: residuals bound to non-self players, keyed by bound playerId */
  zone1ByPlayerId: Map<string, InspectableCard[]>;
  /** Zone 2: residuals bound to selfPlayerId (strictly by bindingTarget, never controllerPlayerId) */
  zone2Self: InspectableCard[];
  /** Zone 3: residuals bound to any locationId (supports arbitrary future locations) */
  zone3ByLocationId: Map<string, InspectableCard[]>;
  /** Global residuals: bindingTarget.kind === 'global', kept out of Zones 1-3 */
  globalResiduals: InspectableCard[];
}

export function partitionResidualCards(
  cards: readonly InspectableCard[],
  selfPlayerId: string | undefined,
): PartitionedResiduals {
  const zone1ByPlayerId = new Map<string, InspectableCard[]>();
  const zone2Self: InspectableCard[] = [];
  const zone3ByLocationId = new Map<string, InspectableCard[]>();
  const globalResiduals: InspectableCard[] = [];

  for (const card of cards) {
    const meta = normalizeResidualMeta(card.residual);
    if (!meta) continue;
    if (meta.bindingTarget.kind === 'player') {
      if (selfPlayerId && meta.bindingTarget.playerId === selfPlayerId) {
        zone2Self.push(card);
      } else {
        const list = zone1ByPlayerId.get(meta.bindingTarget.playerId) ?? [];
        list.push(card);
        zone1ByPlayerId.set(meta.bindingTarget.playerId, list);
      }
    } else if (meta.bindingTarget.kind === 'location') {
      const list = zone3ByLocationId.get(meta.bindingTarget.locationId) ?? [];
      list.push(card);
      zone3ByLocationId.set(meta.bindingTarget.locationId, list);
    } else {
      globalResiduals.push(card);
    }
  }

  return { zone1ByPlayerId, zone2Self, zone3ByLocationId, globalResiduals };
}

/**
 * Only returns authoritative legal actions matching both cardInstanceId & abilityId.
 * `hasActivePhaseAbility === true` without a matching action never creates a clickable button.
 */
export function findLegalResidualActions(
  cardInstanceId: string,
  availableActions: readonly ClientAvailableAction[],
): ClientAvailableAction[] {
  return availableActions.filter(
    (action) =>
      action.sourceCardInstanceId === cardInstanceId &&
      typeof action.abilityId === 'string' &&
      action.abilityId.length > 0,
  );
}

/** Authoritative mana cost from Runtime (never computed from token stacks). */
export function resolveAuthoritativeCardManaCost(
  card: Pick<InspectableCard, 'cost' | 'currentManaCost'>,
): number | string | undefined {
  if (typeof card.currentManaCost === 'number' && Number.isFinite(card.currentManaCost)) {
    return card.currentManaCost;
  }
  return card.cost;
}

/** Authoritative power from Runtime (never computed from token stacks). */
export function resolveAuthoritativeCardPower(
  card: Pick<InspectableCard, 'power' | 'currentPower'>,
): number | string | undefined {
  if (typeof card.currentPower === 'number' && Number.isFinite(card.currentPower)) {
    return card.currentPower;
  }
  return card.power;
}

/**
 * Strictly checks structured `targetPurpose === 'card_token_attachment'`.
 * Never guesses from UI title/label copy.
 */
export function isCardTokenTargetWindow(
  win: ClientInteractionWindow | undefined,
): boolean {
  if (!win || win.kind !== 'target') return false;
  const ext = win as F05BInteractionWindowExt;
  return ext.targetPurpose === 'card_token_attachment';
}

export interface ResidualFourTupleView {
  owner: string;
  controller: string;
  bindingTarget: string;
  currentLocation: string;
  cleanupPolicyLabel: string;
  isControlTransferred: boolean;
}

const CLEANUP_LABEL_ZH: Record<ResidualCleanupPolicy, string> = {
  remain_active: '持续留场',
  expire_after_duration: '持续期满后清除',
  close_at_round_end: '回合末关闭',
  discard_at_round_end: '回合末弃置',
  manual: '由效果/手动移除',
};

export function resolveResidualFourTuple(
  rawResidual: unknown,
  playerLabelById: ReadonlyMap<string, string>,
  locationLabelById: ReadonlyMap<string, string>,
): ResidualFourTupleView {
  const meta = normalizeResidualMeta(rawResidual);
  if (!meta) {
    return {
      owner: '未提供',
      controller: '未提供',
      bindingTarget: '未提供',
      currentLocation: '未提供',
      cleanupPolicyLabel: '未提供',
      isControlTransferred: false,
    };
  }
  const playerName = (id: string) => (id ? (playerLabelById.get(id) ?? id) : '未提供');
  const locName = (id: string | null | undefined) =>
    id ? (locationLabelById.get(id) ?? id) : '未提供';

  let bindingTarget = '未提供';
  if (meta.bindingTarget.kind === 'player') {
    bindingTarget = `玩家 · ${playerName(meta.bindingTarget.playerId)}`;
  } else if (meta.bindingTarget.kind === 'location') {
    bindingTarget = `地点 · ${locName(meta.bindingTarget.locationId)}`;
  } else if (meta.bindingTarget.kind === 'global') {
    bindingTarget = '全局战场';
  }

  return {
    owner: playerName(meta.ownerPlayerId),
    controller: playerName(meta.controllerPlayerId),
    bindingTarget,
    currentLocation: locName(meta.currentLocationId),
    cleanupPolicyLabel: CLEANUP_LABEL_ZH[meta.cleanupPolicy] ?? '未提供',
    isControlTransferred: meta.ownerPlayerId !== meta.controllerPlayerId,
  };
}
