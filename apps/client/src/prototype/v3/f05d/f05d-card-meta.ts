import type { ClientAvailableAction, InspectableCard } from '../../../state/playtest-fixture-loader';
import { resolveAuthoritativeCardManaCost } from '../f05b/f05b-types';
import { resolveCardStageActions } from '../live-attack-workspace';

export type F05DAbilityKind = 'passive' | 'phase' | 'response' | 'combat' | 'active';

export interface F05DSkillDisplayMeta {
  /** Authoritative mana cost to render, or null when not applicable (never fake 0). */
  manaCostLabel: string | null;
  /** Authoritative power to render, or null when not applicable (never fake 0). */
  powerLabel: string | null;
  /** Whether the card is a pure passive ability (no manual activation button). */
  isPassive: boolean;
  /** Whether this is a Master card's built-in native ability (printed on Master card, not a separate entity card). */
  isMasterNative: boolean;
  /** Whether the card is a Noble Phantasm. */
  isNoblePhantasm: boolean;
  /** Whether the card is permanently exhausted for the match. */
  isExhausted: boolean;
  /** Semantic category for layering card face badges. */
  abilityKind: F05DAbilityKind;
  /** Short badge text for the card face (e.g. '被动', '阶段', '响应', '宝具', '卡面能力'). */
  roleBadge: string | null;
  /** Current human-readable availability status for hover preview & inspector. */
  availabilityStatusZh: string;
  /** True when the player currently has at least one legal Runtime action on this card. */
  hasLegalAction: boolean;
}

export function isCardExhaustedForMatch(card: InspectableCard): boolean {
  return (
    card.playLifecycle === 'exhausted_for_match' &&
    (!card.abilityUsageStates?.length ||
      card.abilityUsageStates.every((u) => u.state === 'exhausted_for_match'))
  );
}

function isZeroScalar(val: number | string | null | undefined): boolean {
  if (val === null || val === undefined || val === '') return true;
  if (typeof val === 'number') return val === 0;
  const trimmed = String(val).trim();
  return trimmed === '' || trimmed === '0';
}

function hasExplicitFormula(val: number | string | null | undefined): boolean {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  return trimmed.length > 0 && Number.isNaN(Number(trimmed));
}

function looksPhaseActivatableText(card: InspectableCard): boolean {
  const timing = card.effectTiming ?? '';
  const summary = (card.rulesSummaryZh ?? '').trim();
  if (/前哨|行动|战斗|回合开始|回合结束|清理|准备/.test(timing)) return true;
  if (/^(被动|【被动】)\s*[/／]\s*(前哨|行动|战斗|回合开始|回合结束|清理|准备)/.test(summary)) {
    return true;
  }
  return false;
}

function looksPurePassiveText(card: InspectableCard): boolean {
  if (looksPhaseActivatableText(card)) return false;
  const timing = card.effectTiming ?? '';
  const summary = (card.rulesSummaryZh ?? '').trim();
  if (timing.includes('被动') || timing.includes('常驻')) return true;
  if (/^(被动|常驻|【被动】|【常驻】)/.test(summary)) return true;
  return false;
}

/**
 * Resolves authoritative display metadata for a skill/ability card in Column ④.
 * Strictly obeys F05-D Rev2 Section 4:
 * - Missing field != 0.
 * - Never renders meaningless `费 0` or `威 0` on passive, pure-effect, or master ability-only cards.
 * - Never guesses cost/power from card name.
 */
export function resolveF05DSkillDisplayMeta(
  card: InspectableCard,
  availableActions: readonly ClientAvailableAction[],
  options: {
    group: 'servant' | 'master';
    selfMana: number;
    inActionPhase: boolean;
    isSpectator: boolean;
  },
): F05DSkillDisplayMeta {
  const cid = card.instanceId;
  const isExhausted = isCardExhaustedForMatch(card);
  const { faceUp, faceDown } = resolveCardStageActions(availableActions, cid);
  const activateAction = availableActions.find(
    (a) =>
      a.backendCommand?.type === 'activate_ability' &&
      a.sourceCardInstanceId === cid,
  );
  const responseAction = availableActions.find(
    (a) => a.kind === 'respond' && a.sourceCardInstanceId === cid,
  );
  const hasLegalAction = !options.isSpectator && !isExhausted && Boolean(faceUp || faceDown || activateAction || responseAction);

  const isNoblePhantasm = Boolean(
    card.keywords?.includes('宝具') || card.cardType.includes('宝具'),
  );
  const isMasterNative = card.masterSkillKind === 'native';

  const isCombatPlayable =
    card.playKind === 'attack' ||
    card.cardType === '基础攻击牌' ||
    card.cardType === '御主攻击牌' ||
    Boolean(
      card.keywords?.some((k) => k === '力量' || k === '敏捷' || k === '魔术'),
    );

  const isAbilityOnly =
    card.playKind === 'ability_only' ||
    card.cardRole === 'public_state' ||
    (options.group === 'master' && !isCombatPlayable && card.cardType !== '升华技');

  const isPassive =
    !hasLegalAction &&
    !isCombatPlayable &&
    (looksPurePassiveText(card) ||
      (card.playKind === 'ability_only' &&
        !card.effectTiming?.includes('行动') &&
        !card.effectTiming?.includes('阶段') &&
        !card.effectTiming?.includes('响应') &&
        !card.abilityUsageStates?.some((u) => u.state === 'available')));

  // --- Mana Cost ---
  const authoritativeCost = resolveAuthoritativeCardManaCost(card);
  let manaCostLabel: string | null = null;
  if (!isPassive && card.cardRole !== 'public_state') {
    if (typeof authoritativeCost === 'number' && authoritativeCost > 0) {
      manaCostLabel = `费 ${authoritativeCost}`;
    } else if (hasExplicitFormula(authoritativeCost ?? card.cost)) {
      manaCostLabel = `费 ${String(authoritativeCost ?? card.cost).trim()}`;
    } else if (
      authoritativeCost === 0 &&
      !isAbilityOnly &&
      isCombatPlayable
    ) {
      manaCostLabel = '费 0';
    }
  }

  // --- Power ---
  let powerLabel: string | null = null;
  if (!isPassive && card.cardRole !== 'public_state') {
    if (card.currentPower !== undefined && (card.currentPower !== 0 || isCombatPlayable)) {
      powerLabel = `威 ${card.currentPower}`;
    } else if (hasExplicitFormula(card.power)) {
      powerLabel = `威 ${String(card.power).trim()}`;
    } else if (card.power !== undefined && card.power !== '') {
      if (!isZeroScalar(card.power)) {
        powerLabel = `威 ${card.power}`;
      } else if (isCombatPlayable && !isAbilityOnly) {
        powerLabel = '威 0';
      }
    }
  }

  // --- Semantic Kind & Role Badge ---
  let abilityKind: F05DAbilityKind = 'active';
  if (isPassive) {
    abilityKind = 'passive';
  } else if (responseAction || card.effectTiming?.includes('响应')) {
    abilityKind = 'response';
  } else if (activateAction || card.effectTiming?.includes('阶段') || looksPhaseActivatableText(card)) {
    abilityKind = 'phase';
  } else if (isCombatPlayable) {
    abilityKind = 'combat';
  }

  let roleBadge: string | null = null;
  if (isNoblePhantasm) {
    roleBadge = '宝具';
  } else if (abilityKind === 'response') {
    roleBadge = '响应';
  } else if (abilityKind === 'phase') {
    roleBadge = '阶段';
  } else if (options.group === 'master') {
    roleBadge = '御主';
  } else if (isPassive) {
    roleBadge = '被动';
  }

  // --- Availability Status ---
  let availabilityStatusZh = '当前阶段待机';
  if (isExhausted) {
    availabilityStatusZh = card.exhaustedReasonZh ?? '本局已耗尽 / 已封印';
  } else if (isPassive) {
    availabilityStatusZh = '被动常驻（满足条件自动生效）';
  } else if (responseAction) {
    availabilityStatusZh = '当前可响应发动';
  } else if (activateAction) {
    availabilityStatusZh = '当前可发动阶段能力';
  } else if (faceUp || faceDown) {
    availabilityStatusZh = card.requiredAdditionalPlay ? '当前可追加打出' : '当前可加入攻击区';
  } else if (
    options.group === 'servant' &&
    !isAbilityOnly &&
    options.inActionPhase &&
    options.selfMana < 8
  ) {
    availabilityStatusZh = `魔力不足（需 8 蓝解锁，当前 ${options.selfMana}）`;
  }

  return {
    manaCostLabel,
    powerLabel,
    isPassive,
    isMasterNative,
    isNoblePhantasm,
    isExhausted,
    abilityKind,
    roleBadge,
    availabilityStatusZh,
    hasLegalAction,
  };
}
