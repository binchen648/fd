import { commandKey, playChoiceLabel } from '../table-action-owners';
import type { ClientAvailableAction, InspectableCard, PlaytestClientFixture } from '../../../state/playtest-fixture-loader';

export type F05DCardActionCategory =
  | 'stage_face_up'
  | 'stage_face_down'
  | 'stage_additional'
  | 'activate_phase_ability'
  | 'activate_master_native'
  | 'respond'
  | 'select_target'
  | 'other';

export interface F05DResolvedCardAction {
  key: string;
  category: F05DCardActionCategory;
  label: string;
  shortLabel: string;
  abilityId?: string;
  action?: ClientAvailableAction;
  isPrimaryTone: boolean;
}

export type ProjectedPlayDiagnostic = NonNullable<PlaytestClientFixture['playDiagnostics']>[number];

const ordinaryPlayReason = new Map([
  ['illegal_timing', '当前时机不能打出'],
  ['illegal_face_down', '此牌当前不能盖放'],
  ['play_forbidden', '当前规则禁止打出'],
  ['play_requirement', '尚未满足出牌条件'],
  ['skill_zone_mana_at_least', '尚未达到技能区的出牌魔力门槛'],
  ['insufficient_mana', '魔力不足'],
  ['insufficient_command_seals', '令咒不足'],
  ['face_up_card_play_limit_reached', '明置出牌次数已达上限'],
  ['attack_play_limit_reached', '攻击牌出牌次数已达上限'],
  ['card_limit_reached', '这张牌的使用次数已达上限'],
  ['append_only', '需要走追加打出的流程'],
  ['restricted_to_drawn_cards', '当前只能打出指定的抽牌'],
  ['defeated_cannot_play', '当前因败北不能出牌'],
  ['sole_play_this_round_active', '本回合已有仅可单独打出的牌'],
]);

// The projection answers ordinary play (not whatever ability also uses this card).
// A legal same-face command always wins over a preview failure. Never interpret
// an absent diagnostic or a missing reason as permission, or publish raw codes.
export function describeOrdinaryPlayRestrictions(
  cardId: string,
  diagnostics: readonly ProjectedPlayDiagnostic[],
  actions: readonly ClientAvailableAction[],
): string[] {
  const descriptions = new Set<string>();
  for (const entry of diagnostics) {
    if (entry.cardInstanceId !== cardId || entry.playKind === 'ability_only' ||
        !entry.reasonCode || entry.reasonCode === 'activation_only') continue;
    const faceHasAction = actions.some(({ backendCommand: cmd }) =>
      (cmd?.type === 'play_card' || cmd?.type === 'stage_attack_card') &&
      cmd.cardInstanceId === cardId && Boolean(cmd.faceDown) === entry.faceDown);
    if (faceHasAction) continue;
    const face = entry.faceDown ? '暗置' : '明置';
    const destination = entry.destinationZone === 'attack_area' ? '攻击区' : '场上';
    descriptions.add('通常' + face + '打出（' + destination + '）：' +
      (ordinaryPlayReason.get(entry.reasonCode) ?? '当前不可用'));
  }
  return [...descriptions];
}

export interface F05DPlayDiagnostic {
  cardInstanceId: string;
  playable?: boolean;
  reasonCode?: string;
  reasonZh?: string;
}

export interface F05DResolvedCardActionSet {
  actions: readonly F05DResolvedCardAction[];
  /** Number of executable Runtime actions (excluding pure inspection). */
  executableCount: number;
  /** True when the card has exactly one executable action (eligible for 1-click quick button). */
  isSingleAction: boolean;
  /** True when the card has 2+ executable actions (must open card-anchored multi-action menu). */
  isMultiAction: boolean;
  /** True when card has both a combat play action AND at least one independent ability/response action. */
  hasPlayAndAbility: boolean;
  /** Authoritative unavailable reason from PR #725 playDiagnostics (if present) or exhaustedReasonZh. */
  unavailableReasonZh: string | null;
}

function classifySingleAction(
  card: InspectableCard,
  action: ClientAvailableAction,
): F05DResolvedCardAction {
  const cmd = action.backendCommand;
  if (cmd?.type === 'stage_attack_card') {
    if (card.requiredAdditionalPlay) {
      return {
        key: action.actionId,
        category: 'stage_additional',
        label: action.label || '追加打出',
        shortLabel: '+追加',
        action,
        isPrimaryTone: true,
      };
    }
    if (cmd.faceDown) {
      return {
        key: action.actionId,
        category: 'stage_face_down',
        label: action.label || '暗置加入攻击区',
        shortLabel: '暗置',
        action,
        isPrimaryTone: false,
      };
    }
    return {
      key: action.actionId,
      category: 'stage_face_up',
      label: action.label || '明置加入攻击区',
      shortLabel: '加入攻击区',
      action,
      isPrimaryTone: true,
    };
  }

  if (cmd?.type === 'activate_ability') {
    const isNative = card.masterSkillKind === 'native';
    const displayLabel =
      action.abilityLabel || action.label || (isNative ? '发动御主固有能力' : '发动阶段能力');
    return {
      key: `${action.actionId}:${cmd.abilityId}`,
      category: isNative ? 'activate_master_native' : 'activate_phase_ability',
      label: displayLabel,
      shortLabel: '发动',
      abilityId: cmd.abilityId,
      action,
      isPrimaryTone: false,
    };
  }

  if (action.kind === 'respond' || cmd?.type === 'resolve_response') {
    return {
      key: `${action.actionId}:${action.abilityId ?? 'respond'}`,
      category: 'respond',
      label: action.abilityLabel || action.label || '响应发动',
      shortLabel: '响应',
      abilityId: action.abilityId,
      action,
      isPrimaryTone: false,
    };
  }

  return {
    key: action.actionId,
    category: 'other',
    label: action.label || '执行操作',
    shortLabel: '操作',
    abilityId: action.abilityId,
    action,
    isPrimaryTone: false,
  };
}

/**
 * D1-01 / D1-02: Unified Card Action Resolver.
 * - Collects ALL matching legal actions for `card.instanceId` (NEVER `.find()`).
 * - Preserves every distinct `abilityId` separately and keeps play vs phase ability distinct.
 * - Reads optional authoritative `playDiagnostics` (PR #725 compatible when present; never fabricates).
 */
export function resolveCardLegalActions(
  card: InspectableCard,
  availableActions: readonly ClientAvailableAction[],
  options: {
    isSpectator: boolean;
    isExhausted: boolean;
    isLegalTarget?: boolean;
    isTargetSelected?: boolean;
    diagnostic?: F05DPlayDiagnostic | null;
  },
): F05DResolvedCardActionSet {
  const actions: F05DResolvedCardAction[] = [];

  if (!options.isSpectator && !options.isExhausted) {
    if (options.isLegalTarget) {
      actions.push({
        key: `target:${card.instanceId}`,
        category: 'select_target',
        label: options.isTargetSelected ? '取消选为目标' : '选择此牌作为目标',
        shortLabel: options.isTargetSelected ? '已选目标' : '选为目标',
        isPrimaryTone: true,
      });
    }

    const seenKeys = new Set<string>();
    for (const act of availableActions) {
      const matchesSource =
        act.sourceCardInstanceId === card.instanceId ||
        (act.backendCommand &&
          'cardInstanceId' in act.backendCommand &&
          act.backendCommand.cardInstanceId === card.instanceId);
      if (!matchesSource) continue;

      const resolved = classifySingleAction(card, act);
      if (act.backendCommand) resolved.key = commandKey(act);
      if (act.backendCommand?.type === 'play_card' ||
          (act.backendCommand?.type === 'stage_attack_card' && act.backendCommand.declaredAttribute)) {
        resolved.label = playChoiceLabel(act);
        resolved.shortLabel = resolved.label;
      }
      if (seenKeys.has(resolved.key)) continue;
      seenKeys.add(resolved.key);
      actions.push(resolved);
    }
  }

  const hasPlay = actions.some(
    (a) =>
      a.category === 'stage_face_up' ||
      a.category === 'stage_face_down' ||
      a.category === 'stage_additional',
  );
  const hasAbility = actions.some(
    (a) =>
      a.category === 'activate_phase_ability' ||
      a.category === 'activate_master_native' ||
      a.category === 'respond',
  );

  // Authoritative unavailable diagnostic ONLY (never frontend guesswork)
  let unavailableReasonZh: string | null = null;
  if (options.isExhausted) {
    unavailableReasonZh = card.exhaustedReasonZh ?? '本局已耗尽 / 已封印';
  } else if (actions.length === 0 && options.diagnostic?.reasonZh) {
    unavailableReasonZh = options.diagnostic.reasonZh;
  }

  return {
    actions,
    executableCount: actions.length,
    isSingleAction: actions.length === 1,
    isMultiAction: actions.length >= 2,
    hasPlayAndAbility: hasPlay && hasAbility,
    unavailableReasonZh,
  };
}
