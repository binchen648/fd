import type { ClientAvailableAction, InspectableCard } from '../../../state/playtest-fixture-loader';
import { resolveAuthoritativeCardManaCost } from '../f05b/f05b-types';
import {
  resolveCardLegalActions,
  type F05DPlayDiagnostic,
  type F05DResolvedCardActionSet,
} from './f05d-card-actions';

export type F05DAbilityKind = 'passive' | 'phase' | 'response' | 'combat' | 'active';

export interface F05DSkillDisplayMeta {
  /** Authoritative mana cost to render, or null when not applicable (missing != 0). */
  manaCostLabel: string | null;
  /** Authoritative power to render, or null when not applicable (missing != 0). */
  powerLabel: string | null;
  /** True ONLY when structured fields indicate a pure passive with no active/phase/combat semantics. */
  isPassive: boolean;
  /** Whether this is a Master card's built-in native ability (`masterSkillKind === 'native'`). */
  isMasterNative: boolean;
  /** Whether the card is a Noble Phantasm. */
  isNoblePhantasm: boolean;
  /** Whether the card is permanently exhausted for the match. */
  isExhausted: boolean;
  /** Primary semantic category for styling. */
  abilityKind: F05DAbilityKind;
  /** Primary badge text for compact card corner. */
  roleBadge: string | null;
  /** Multi-semantic badges when a card combines multiple roles (e.g. ['宝具', '阶段']). */
  semanticBadges: readonly string[];
  /** Current factual availability status (strictly from Runtime state / diagnostics, never guessed). */
  availabilityStatusZh: string;
  /** True when the player currently has at least one legal Runtime action on this card. */
  hasLegalAction: boolean;
  /** Full resolved Runtime legal action set for this card. */
  actionSet: F05DResolvedCardActionSet;
}

export function isCardExhaustedForMatch(card: InspectableCard): boolean {
  return (
    card.playLifecycle === 'exhausted_for_match' &&
    (!card.abilityUsageStates?.length ||
      card.abilityUsageStates.every((u) => u.state === 'exhausted_for_match'))
  );
}

/**
 * D1-05: Safe check for hidden / unrevealed cards so DOM/ARIA/inspector never leak secrets.
 */
export function isHiddenSecretCard(card: InspectableCard): boolean {
  return (
    card.definitionId === 'hidden-event' ||
    card.name === '暗置卡' ||
    card.visibility === '暗置' ||
    card.visibility === '背面暗置'
  );
}

/**
 * D1-05: Distinguishes character portrait-only art from full printed card scans.
 */
export function isPortraitOnlyAsset(card: InspectableCard): boolean {
  const url = card.imageUrl ?? '';
  if (card.cardType === '御主主卡' || card.cardType === '从者主卡') {
    return /\/assets\/fd\/(masters|servants)\//i.test(url) || !url.includes('card');
  }
  return false;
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

/**
 * D1-03: Authoritative metadata resolver for Column ④ & Card Inspector.
 * Priority:
 *   1. Structured Runtime fields (`playKind`, `cardRole`, `abilityUsageStates`, `currentManaCost`, `currentPower`, `playLifecycle`, `effectTiming`)
 *   2. Runtime `availableActions` & optional `playDiagnostics` (PR #725)
 *   3. Printed text is strictly for human reading, NEVER used to infer action legality or override structured fields.
 * Zero hardcoded `selfMana < 8` rule inference.
 */
export function resolveF05DSkillDisplayMeta(
  card: InspectableCard,
  availableActions: readonly ClientAvailableAction[],
  options: {
    group: 'servant' | 'master' | 'unclassified';
    isSpectator: boolean;
    isLegalTarget?: boolean;
    isTargetSelected?: boolean;
    diagnostic?: F05DPlayDiagnostic | null;
  },
): F05DSkillDisplayMeta {
  const isExhausted = isCardExhaustedForMatch(card);
  const actionSet = resolveCardLegalActions(card, availableActions, {
    isSpectator: options.isSpectator,
    isExhausted,
    isLegalTarget: options.isLegalTarget,
    isTargetSelected: options.isTargetSelected,
    diagnostic: options.diagnostic,
  });
  const hasLegalAction = actionSet.executableCount > 0;

  const isNoblePhantasm = Boolean(
    card.keywords?.includes('宝具') || card.cardType.includes('宝具'),
  );
  const isMasterNative = card.masterSkillKind === 'native';

  const isCombatPlayable =
    card.playKind === 'attack' ||
    card.playKind === 'support' ||
    card.cardRole === 'combat_card' ||
    card.cardType === '基础攻击牌' ||
    card.cardType === '御主攻击牌' ||
    Boolean(
      card.keywords?.some((k) => k === '力量' || k === '敏捷' || k === '魔术'),
    );

  const isAbilityOnly =
    card.playKind === 'ability_only' ||
    card.cardRole === 'public_state' ||
    (card.cardType === '御主技能' &&
      card.playKind !== 'attack' &&
      card.playKind !== 'support' &&
      !card.requiredAdditionalPlay);

  const usageStates = card.abilityUsageStates ?? [];
  const hasPhaseOrActiveTiming = Boolean(
    card.effectTiming &&
      /前哨|行动|战斗|准备|回合开始|回合结束|清理|阶段|响应/.test(card.effectTiming),
  );
  const hasActiveUsageCategory = usageStates.some(
    (u) =>
      u.state === 'available' ||
      ('category' in u &&
        ((u as { category?: string }).category === 'phase_action' ||
          (u as { category?: string }).category === 'residual_phase_action')),
  );
  const hasPassiveUsageCategory = usageStates.some(
    (u) => 'category' in u && (u as { category?: string }).category === 'passive_continuous',
  );

  // Strictly structured passive check: never misclassify a temporarily unavailable active/phase skill as passive
  const isPassive =
    !hasLegalAction &&
    !isCombatPlayable &&
    !hasActiveUsageCategory &&
    !hasPhaseOrActiveTiming &&
    (hasPassiveUsageCategory ||
      card.effectTiming === '被动' ||
      card.effectTiming === '常驻' ||
      (isAbilityOnly && !card.effectTiming && usageStates.length === 0));

  // --- Authoritative Mana Cost (missing != 0; real 0 on playable cards preserved; X formulas preserved) ---
  const authoritativeCost = resolveAuthoritativeCardManaCost(card);
  const hasPrintedZeroCost =
    card.cost === 0 || (typeof card.cost === 'string' && card.cost.trim() === '0');
  const showZeroCost = !isAbilityOnly && !isPassive && (isCombatPlayable || hasPrintedZeroCost);
  let manaCostLabel: string | null = null;
  if (card.cardRole !== 'public_state') {
    if (typeof authoritativeCost === 'number' && authoritativeCost > 0) {
      manaCostLabel = `费 ${authoritativeCost}`;
    } else if (hasExplicitFormula(authoritativeCost ?? card.cost)) {
      manaCostLabel = `费 ${String(authoritativeCost ?? card.cost).trim()}`;
    } else if (authoritativeCost === 0 && showZeroCost) {
      manaCostLabel = '费 0';
    }
  }

  // --- Authoritative Power (missing != 0; dynamic currentPower & X formulas preserved) ---
  let powerLabel: string | null = null;
  // The remote skill zone can lack playKind. An authored printed 0 on a
  // non-ability-only card still represents a real 0 stat (missing stays hidden).
  const hasPrintedZero = card.power === 0 || (typeof card.power === 'string' && card.power.trim() === '0');
  const showZeroPower = !isAbilityOnly && !isPassive && (isCombatPlayable || hasPrintedZero);
  if (card.cardRole !== 'public_state') {
    if (typeof card.currentPower==='number' && Number.isFinite(card.currentPower) && (card.currentPower !== 0 || showZeroPower)) {
      powerLabel = `威 ${card.currentPower}`;
    } else if (hasExplicitFormula(card.power)) {
      powerLabel = `威 ${String(card.power).trim()}`;
    } else if (card.power != null && card.power !== '') {
      if (!isZeroScalar(card.power)) {
        powerLabel = `威 ${card.power}`;
      } else if (showZeroPower && hasPrintedZero) {
        powerLabel = '威 0';
      }
    }
  }

  // --- Semantic Kind & Multi-Semantic Badges ---
  const hasResponse = actionSet.actions.some((a) => a.category === 'respond');
  const hasPhaseAbility =
    actionSet.actions.some(
      (a) =>
        a.category === 'activate_phase_ability' ||
        a.category === 'activate_master_native',
    ) ||
    hasActiveUsageCategory ||
    hasPhaseOrActiveTiming;

  let abilityKind: F05DAbilityKind = 'active';
  if (isPassive) {
    abilityKind = 'passive';
  } else if (hasResponse || card.effectTiming?.includes('响应')) {
    abilityKind = 'response';
  } else if (hasPhaseAbility) {
    abilityKind = 'phase';
  } else if (isCombatPlayable) {
    abilityKind = 'combat';
  }

  const semanticBadges: string[] = [];
  if (isNoblePhantasm) semanticBadges.push('宝具');
  if (hasResponse) semanticBadges.push('响应');
  if (hasPhaseAbility) semanticBadges.push('阶段');
  if (hasPassiveUsageCategory || isPassive) semanticBadges.push('被动');
  if (isMasterNative) semanticBadges.push('卡面固有');
  else if (options.group === 'master' && semanticBadges.length === 0) semanticBadges.push('御主');

  const roleBadge = semanticBadges[0] ?? null;

  // --- Factual Availability Status (Zero Frontend Rule Guesswork) ---
  let availabilityStatusZh = '当前阶段待机';
  if (isExhausted) {
    availabilityStatusZh = card.exhaustedReasonZh ?? '本局已耗尽 / 已封印';
  } else if (actionSet.isMultiAction) {
    availabilityStatusZh = `当前有 ${actionSet.executableCount} 项合法操作可用`;
  } else if (actionSet.isSingleAction) {
    availabilityStatusZh = `当前可执行：${actionSet.actions[0]!.label}`;
  } else if (actionSet.unavailableReasonZh) {
    availabilityStatusZh = actionSet.unavailableReasonZh;
  } else if (isPassive) {
    availabilityStatusZh = '被动常驻（由 Runtime 按规则自动处理）';
  } else if (hasPhaseAbility) {
    availabilityStatusZh = '阶段能力（进入对应阶段后可选择发动）';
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
    semanticBadges,
    availabilityStatusZh,
    hasLegalAction,
    actionSet,
  };
}
