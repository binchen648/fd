import { isActiveCardSource } from '../core/card-source-state';
import { situationById } from '../core/match-situations';
import type { CardInstance } from '../schema/card';
import type { CombatModifierRule } from '../schema/effect';
import type { EventPlacementState, GameState } from '../schema/game';
import { skillCurrentlyFaceUp as querySkillCurrentlyFaceUp } from './visibility';

export const COLOR_TOKEN_CANONICAL_ATTRIBUTES = ['力量', '迅捷', '魔术', '特殊', '宝具'] as const;
export type ColorTokenAttribute = (typeof COLOR_TOKEN_CANONICAL_ATTRIBUTES)[number];

export const COLOR_TOKEN_SITUATION_TARGET = 'situation:current';
export const COLOR_TOKEN_EXTRA_SITUATION_PREFIX = 'situation:extra:';
export const COLOR_TOKEN_EVENT_PREFIX = 'event_placement:';

export function encodeColorTokenExtraSituationTarget(situationId: string): string {
  return `${COLOR_TOKEN_EXTRA_SITUATION_PREFIX}${situationId}`;
}

export function decodeColorTokenExtraSituationTarget(targetId: string): string | undefined {
  if (!targetId.startsWith(COLOR_TOKEN_EXTRA_SITUATION_PREFIX)) return undefined;
  const id = targetId.slice(COLOR_TOKEN_EXTRA_SITUATION_PREFIX.length);
  return id.length > 0 ? id : undefined;
}

const ATTRIBUTE_ALIAS_TO_CANONICAL: Record<string, ColorTokenAttribute> = {
  力量: '力量',
  迅捷: '迅捷',
  敏捷: '迅捷',
  魔术: '魔术',
  魔法: '魔术',
  特殊: '特殊',
  宝具: '宝具',
};

/** Normalize any of the 5 printable FD attributes (including 敏捷/迅捷, 魔法/魔术 aliases) to canonical form. */
export function normalizeColorTokenAttribute(attr: string): ColorTokenAttribute | undefined {
  return ATTRIBUTE_ALIAS_TO_CANONICAL[attr];
}

/** Single shared predicate: whether a tag is one of the 5 attributes replaceable by a Hokusai 【颜色】 token. */
export function isColorTokenReplaceableAttribute(attr: string): boolean {
  return normalizeColorTokenAttribute(attr) !== undefined;
}

/** Alias-aware attribute comparison (敏捷 === 迅捷, 魔法 === 魔术). */
export function sameColorTokenAttribute(a: string, b: string): boolean {
  const na = normalizeColorTokenAttribute(a);
  const nb = normalizeColorTokenAttribute(b);
  return na !== undefined && nb !== undefined ? na === nb : a === b;
}

/** Map a single attribute tag if replaceable and a color token is active; otherwise return unchanged. */
export function mapReplaceableAttribute(attr: string, colorToken?: string): string {
  if (!colorToken) return attr;
  const canonical = normalizeColorTokenAttribute(colorToken);
  if (!canonical || !isColorTokenReplaceableAttribute(attr)) return attr;
  return canonical;
}

/** Map all replaceable attributes in a list through a color token and deduplicate (preserving non-replaceable tags). */
export function mapReplaceableAttributes(attrs: readonly string[], colorToken?: string): string[] {
  if (!colorToken) return [...attrs];
  const out: string[] = [];
  for (const attr of attrs) {
    const mapped = mapReplaceableAttribute(attr, colorToken);
    if (!out.some((existing) => sameColorTokenAttribute(existing, mapped))) {
      out.push(mapped);
    }
  }
  return out;
}

/** Authoritative check for whether a skill-zone card is publicly face-up (master/servant/ascension skill, excluding command spells & face-down cards). */
export function isFaceUpSkillCardForColorToken(state: GameState, card: CardInstance): boolean {
  const runtime = state.abilityRuntime;
  if (!runtime || card.zone !== 'skill') return false;
  const def = runtime.pack.cards[card.definitionId];
  if (!def || def.cardType === 'command_spell') return false;
  return querySkillCurrentlyFaceUp(state, card, {
    runtime: (s) => s.abilityRuntime!,
    definition: (s, id) => {
      const found = s.cards.find((entry) => entry.instanceId === id);
      return found ? s.abilityRuntime?.pack.cards[found.definitionId] : undefined;
    },
    player: (s, id) => {
      const found = s.players.find((entry) => entry.id === id);
      if (!found) throw new Error(`Unknown player: ${id}`);
      return found;
    },
  });
}

function stableRuleConditionKey(condition: unknown): string {
  if (condition === undefined || condition === null) return '';
  if (typeof condition !== 'object') return String(condition);
  if (Array.isArray(condition)) return `[${condition.map(stableRuleConditionKey).join(',')}]`;
  const rec = condition as Record<string, unknown>;
  return `{${Object.keys(rec).sort().map((k) => `${JSON.stringify(k)}:${stableRuleConditionKey(rec[k])}`).join(',')}}`;
}

/** Map combat modifier rules through a color token and deduplicate only remapped replaceable rules. */
export function mapCombatModifierRulesByColorToken(
  rules: CombatModifierRule[] | undefined,
  colorToken: string | undefined,
): CombatModifierRule[] | undefined {
  if (!rules?.length || !colorToken) return rules;
  const out: CombatModifierRule[] = [];
  const remappedSeen = new Set<string>();
  for (const rule of rules) {
    if (!isColorTokenReplaceableAttribute(rule.targetTag)) {
      out.push(rule);
      continue;
    }
    const targetTag = mapReplaceableAttribute(rule.targetTag, colorToken);
    const dedupeKey = `${rule.sourceId}\0${targetTag}\0${stableRuleConditionKey(rule.condition)}\0${rule.value}`;
    if (remappedSeen.has(dedupeKey)) continue;
    remappedSeen.add(dedupeKey);
    out.push({ ...rule, targetTag });
  }
  return out;
}

/** Read an active color token on a physical card (CardInstance), respecting zone, face-up visibility, and round expiry. */
export function activeCardColorToken(state: GameState, cardInstanceId: string | undefined): ColorTokenAttribute | undefined {
  if (!cardInstanceId) return undefined;
  const cs = state.abilityRuntime?.cardState[cardInstanceId];
  if (!cs?.colorTokenAttribute) return undefined;
  if (cs.colorTokenExpiresAtRound !== undefined && cs.colorTokenExpiresAtRound < state.round.roundNumber) {
    return undefined;
  }
  const physical = state.cards.find((c) => c.instanceId === cardInstanceId);
  if (!physical) return undefined;
  if (physical.zone === 'attack_area' || physical.zone === 'field') {
    if (!isActiveCardSource(state, cardInstanceId)) return undefined;
  } else if (physical.zone === 'skill') {
    if (!isFaceUpSkillCardForColorToken(state, physical)) return undefined;
  } else {
    return undefined;
  }
  return normalizeColorTokenAttribute(cs.colorTokenAttribute);
}

/**
 * Dynamic source-attribute resolver for AST conditions, rule modifiers, and card effects:
 * if `sourceCardId` carries an active 【颜色】 token and `printedAttr` is replaceable,
 * returns the normalized color token attribute; otherwise returns `printedAttr` unchanged.
 */
export function effectiveSourceAttribute(
  state: GameState,
  sourceCardId: string | undefined,
  printedAttr: string,
): string {
  const token = activeCardColorToken(state, sourceCardId);
  return mapReplaceableAttribute(printedAttr, token);
}

/** Zero-allocation check: whether any attribute in `targetAttrs` matches `printedAttr` after resolving `sourceCardId`'s color token once. */
export function cardMatchesSourceAttribute(
  state: GameState,
  sourceCardId: string | undefined,
  targetAttrs: readonly string[],
  printedAttr: string,
): boolean {
  const expected = effectiveSourceAttribute(state, sourceCardId, printedAttr);
  for (let i = 0; i < targetAttrs.length; i++) {
    if (sameColorTokenAttribute(targetAttrs[i]!, expected)) return true;
  }
  return false;
}

/** Zero-allocation check: whether any attribute in `targetAttrs` matches any of `printedAttrs` after resolving `sourceCardId`'s color token once. */
export function anyCardAttrMatchesSource(
  state: GameState,
  sourceCardId: string | undefined,
  targetAttrs: readonly string[],
  printedAttrs: readonly string[],
): boolean {
  const token = activeCardColorToken(state, sourceCardId);
  for (let j = 0; j < printedAttrs.length; j++) {
    const expected = mapReplaceableAttribute(printedAttrs[j]!, token);
    for (let i = 0; i < targetAttrs.length; i++) {
      if (sameColorTokenAttribute(targetAttrs[i]!, expected)) return true;
    }
  }
  return false;
}

/** Zero-allocation check: whether any attribute in `targetAttrs` matches `printedAttr` after resolving an event placement's color token. */
export function placementMatchesAttribute(
  placement: Pick<EventPlacementState, 'colorTokenAttribute'>,
  targetAttrs: readonly string[],
  printedAttr: string,
): boolean {
  const expected = mapReplaceableAttribute(printedAttr, placement.colorTokenAttribute);
  for (let i = 0; i < targetAttrs.length; i++) {
    if (sameColorTokenAttribute(targetAttrs[i]!, expected)) return true;
  }
  return false;
}

export function encodeColorTokenEventTarget(index: number, placement: Pick<EventPlacementState, 'eventCardId'>): string {
  return `${COLOR_TOKEN_EVENT_PREFIX}${index}:${placement.eventCardId}`;
}

export function decodeColorTokenEventTarget(targetId: string): { index: number; eventCardId: string } | undefined {
  if (!targetId.startsWith(COLOR_TOKEN_EVENT_PREFIX)) return undefined;
  const rest = targetId.slice(COLOR_TOKEN_EVENT_PREFIX.length);
  const sep = rest.indexOf(':');
  if (sep <= 0) return undefined;
  const index = Number(rest.slice(0, sep));
  const eventCardId = rest.slice(sep + 1);
  if (!Number.isSafeInteger(index) || index < 0 || !eventCardId) return undefined;
  return { index, eventCardId };
}

/**
 * Single shared refresh entrypoint for derived `modeState.cardPlayForbids`.
 * Preserves all non-situation, non-event entries (e.g. skill / ongoing forbids),
 * and rebuilds situation + public-event forbids dynamically through any active colorTokenAttribute.
 */
export function refreshDerivedCardPlayForbids(
  state: GameState,
  legacyEventForbids?: (eventCardId: string) => readonly string[],
): void {
  const carrier = state as unknown as {
    modeState?: { cardPlayForbids?: Array<Record<string, unknown>> };
  };
  carrier.modeState ??= {};
  const existing = Array.isArray(carrier.modeState.cardPlayForbids)
    ? carrier.modeState.cardPlayForbids
    : [];
  const preserved = existing.filter(
    (entry) => entry.sourceType !== 'situation' && entry.sourceType !== 'event',
  );

  const situation = state.currentSituationCardId
    ? situationById.get(state.currentSituationCardId)
    : undefined;
  const situationForbids = situation?.forbidAttributes?.length
    ? mapReplaceableAttributes(situation.forbidAttributes, state.currentSituationColorToken).map((attribute) => ({
        sourceId: situation.id,
        sourceType: 'situation',
        attribute,
        rule: 'situation_play_forbid',
      }))
    : [];
  for (const extraId of state.extraActiveSituationCardIds ?? []) {
    const extraSit = situationById.get(extraId);
    if (!extraSit?.forbidAttributes?.length) continue;
    for (const attribute of mapReplaceableAttributes(extraSit.forbidAttributes, state.extraSituationColorTokens?.[extraId])) {
      situationForbids.push({
        sourceId: extraSit.id,
        sourceType: 'situation',
        attribute,
        rule: 'situation_play_forbid',
      });
    }
  }

  const packCatalog = state.abilityRuntime?.pack.eventCatalog;
  const eventForbids: Array<Record<string, unknown>> = [];
  for (const placement of state.eventPlacements) {
    if (placement.visibility.scope !== 'public') continue;
    const raw: string[] = [];
    for (const attr of packCatalog?.[placement.eventCardId]?.forbiddenAttributes ?? []) {
      if (!raw.some((e) => sameColorTokenAttribute(e, attr))) raw.push(attr);
    }
    if (legacyEventForbids) {
      for (const attr of legacyEventForbids(placement.eventCardId)) {
        if (!raw.some((e) => sameColorTokenAttribute(e, attr))) raw.push(attr);
      }
    }
    if (!raw.length) continue;
    for (const attribute of mapReplaceableAttributes(raw, placement.colorTokenAttribute)) {
      eventForbids.push({
        sourceId: placement.eventCardId,
        sourceType: 'event',
        locationId: placement.locationId,
        attribute,
        rule: 'play_card_attribute',
      });
    }
  }

  carrier.modeState.cardPlayForbids = [...preserved, ...situationForbids, ...eventForbids];
}
