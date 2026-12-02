import type { V3ProjectedCard } from './v3-contracts';

export type PlayCommitPhase =
  | 'IDLE'
  | 'SELECTING_CARDS'
  | 'CONFIGURING_ABILITIES'
  | 'SELECTING_TARGET'
  | 'READY_TO_COMMIT'
  | 'SUBMITTING'
  | 'SUBMITTED'
  | 'INVALID';

export type CommitSlotStatus =
  | 'EMPTY'
  | 'SELECTED'
  | 'ABILITY_AVAILABLE'
  | 'ABILITY_ACTIVE'
  | 'TARGET_PENDING'
  | 'INVALID';

export interface CommitSlotEntry {
  card: V3ProjectedCard;
  source: 'hand' | 'skill';
  /** Optional phase ability defaults to 'off'; never forces a modal confirmation. */
  abilityActivation: 'off' | 'on';
  targetLocationId: string | null;
}

export interface PlayCommitState {
  slots: [CommitSlotEntry | null, CommitSlotEntry | null];
  activeTargetSlotIndex: 0 | 1 | null;
  submitStatus: 'idle' | 'submitting' | 'submitted';
  slotFullNotice: string | null;
  lastSnappedSlotIndex: 0 | 1 | null;
}

export const INITIAL_PLAY_COMMIT_STATE: PlayCommitState = {
  slots: [null, null],
  activeTargetSlotIndex: null,
  submitStatus: 'idle',
  slotFullNotice: null,
  lastSnappedSlotIndex: null,
};

export type PlayCommitAction =
  | { type: 'SELECT_CARD'; card: V3ProjectedCard; source: 'hand' | 'skill' }
  | { type: 'REPLACE_SLOT'; slotIndex: 0 | 1; card: V3ProjectedCard; source: 'hand' | 'skill' }
  | { type: 'REMOVE_SLOT'; slotIndex: 0 | 1 }
  | { type: 'SWAP_SLOTS' }
  | { type: 'TOGGLE_OPTIONAL_ABILITY'; slotIndex: 0 | 1 }
  | { type: 'BEGIN_TARGET_PICK'; slotIndex: 0 | 1 }
  | { type: 'PICK_TARGET_LOCATION'; locationId: string }
  | { type: 'CANCEL_TARGET_PICK' }
  | { type: 'CLEAR_ALL' }
  | { type: 'START_SUBMIT' }
  | { type: 'FINISH_SUBMIT' };

export function playCommitReducer(
  state: PlayCommitState,
  action: PlayCommitAction,
): PlayCommitState {
  switch (action.type) {
    case 'SELECT_CARD': {
      // Prevent duplicate selection of the same card across Slot A and Slot B
      const existingIdx = state.slots.findIndex(
        (entry) => entry?.card.instanceId === action.card.instanceId,
      );
      if (existingIdx !== -1) {
        // Clicking an already-selected card removes it cleanly (idempotent toggle)
        return playCommitReducer(state, {
          type: 'REMOVE_SLOT',
          slotIndex: existingIdx as 0 | 1,
        });
      }

      const emptyIdx = state.slots[0] === null ? 0 : state.slots[1] === null ? 1 : -1;
      if (emptyIdx === -1) {
        return {
          ...state,
          slotFullNotice: '已选满 2/2 张牌，请先移除或替换槽位中的卡牌，不会静默覆盖。',
        };
      }

      const nextSlots: [CommitSlotEntry | null, CommitSlotEntry | null] = [...state.slots] as [
        CommitSlotEntry | null,
        CommitSlotEntry | null,
      ];
      nextSlots[emptyIdx] = {
        card: action.card,
        source: action.source,
        abilityActivation: 'off',
        targetLocationId: null,
      };
      return {
        ...state,
        slots: nextSlots,
        submitStatus: 'idle',
        slotFullNotice: null,
        lastSnappedSlotIndex: emptyIdx as 0 | 1,
      };
    }

    case 'REPLACE_SLOT': {
      const duplicateOther = state.slots[action.slotIndex === 0 ? 1 : 0];
      if (duplicateOther?.card.instanceId === action.card.instanceId) {
        return {
          ...state,
          slotFullNotice: '同一张卡牌不能同时放入 Slot A 与 Slot B。',
        };
      }
      const nextSlots: [CommitSlotEntry | null, CommitSlotEntry | null] = [...state.slots] as [
        CommitSlotEntry | null,
        CommitSlotEntry | null,
      ];
      nextSlots[action.slotIndex] = {
        card: action.card,
        source: action.source,
        abilityActivation: 'off',
        targetLocationId: null,
      };
      return {
        ...state,
        slots: nextSlots,
        activeTargetSlotIndex:
          state.activeTargetSlotIndex === action.slotIndex ? null : state.activeTargetSlotIndex,
        submitStatus: 'idle',
        slotFullNotice: null,
        lastSnappedSlotIndex: action.slotIndex,
      };
    }

    case 'REMOVE_SLOT': {
      const nextSlots: [CommitSlotEntry | null, CommitSlotEntry | null] = [...state.slots] as [
        CommitSlotEntry | null,
        CommitSlotEntry | null,
      ];
      nextSlots[action.slotIndex] = null;
      return {
        ...state,
        slots: nextSlots,
        activeTargetSlotIndex:
          state.activeTargetSlotIndex === action.slotIndex ? null : state.activeTargetSlotIndex,
        submitStatus: 'idle',
        slotFullNotice: null,
      };
    }

    case 'SWAP_SLOTS': {
      const [a, b] = state.slots;
      return {
        ...state,
        slots: [b, a],
        activeTargetSlotIndex:
          state.activeTargetSlotIndex === 0
            ? 1
            : state.activeTargetSlotIndex === 1
              ? 0
              : null,
        slotFullNotice: null,
      };
    }

    case 'TOGGLE_OPTIONAL_ABILITY': {
      const entry = state.slots[action.slotIndex];
      if (!entry) return state;
      const kind = entry.card.abilityMeta?.kind ?? 'none';
      if (kind !== 'optional_no_target' && kind !== 'optional_targeted') return state;

      const nextActivation = entry.abilityActivation === 'on' ? 'off' : 'on';
      const nextSlots: [CommitSlotEntry | null, CommitSlotEntry | null] = [...state.slots] as [
        CommitSlotEntry | null,
        CommitSlotEntry | null,
      ];
      nextSlots[action.slotIndex] = {
        ...entry,
        abilityActivation: nextActivation,
        // Turning off clears any previously selected target so no stale target leaks
        targetLocationId: nextActivation === 'off' ? null : entry.targetLocationId,
      };

      const shouldPickTarget = nextActivation === 'on' && kind === 'optional_targeted';
      return {
        ...state,
        slots: nextSlots,
        activeTargetSlotIndex: shouldPickTarget
          ? action.slotIndex
          : state.activeTargetSlotIndex === action.slotIndex
            ? null
            : state.activeTargetSlotIndex,
        slotFullNotice: null,
      };
    }

    case 'BEGIN_TARGET_PICK': {
      const entry = state.slots[action.slotIndex];
      if (!entry || entry.card.abilityMeta?.kind !== 'optional_targeted') return state;
      const nextSlots: [CommitSlotEntry | null, CommitSlotEntry | null] = [...state.slots] as [
        CommitSlotEntry | null,
        CommitSlotEntry | null,
      ];
      nextSlots[action.slotIndex] = {
        ...entry,
        abilityActivation: 'on',
      };
      return {
        ...state,
        slots: nextSlots,
        activeTargetSlotIndex: action.slotIndex,
        slotFullNotice: null,
      };
    }

    case 'PICK_TARGET_LOCATION': {
      const idx = state.activeTargetSlotIndex;
      if (idx === null) return state;
      const entry = state.slots[idx];
      if (!entry) return { ...state, activeTargetSlotIndex: null };
      const legal = entry.card.abilityMeta?.legalTargetLocationIds ?? [];
      if (!legal.includes(action.locationId)) {
        return {
          ...state,
          slotFullNotice: '所选地点不在该能力的合法目标范围内。',
        };
      }
      const nextSlots: [CommitSlotEntry | null, CommitSlotEntry | null] = [...state.slots] as [
        CommitSlotEntry | null,
        CommitSlotEntry | null,
      ];
      nextSlots[idx] = {
        ...entry,
        abilityActivation: 'on',
        targetLocationId: action.locationId,
      };
      return {
        ...state,
        slots: nextSlots,
        activeTargetSlotIndex: null,
        slotFullNotice: null,
      };
    }

    case 'CANCEL_TARGET_PICK': {
      const idx = state.activeTargetSlotIndex;
      if (idx === null) return state;
      const entry = state.slots[idx];
      const nextSlots: [CommitSlotEntry | null, CommitSlotEntry | null] = [...state.slots] as [
        CommitSlotEntry | null,
        CommitSlotEntry | null,
      ];
      // If no target was locked yet, cancel returns cleanly to configuring abilities with ability off
      if (entry && !entry.targetLocationId) {
        nextSlots[idx] = {
          ...entry,
          abilityActivation: 'off',
          targetLocationId: null,
        };
      }
      return {
        ...state,
        slots: nextSlots,
        activeTargetSlotIndex: null,
        slotFullNotice: null,
      };
    }

    case 'CLEAR_ALL':
      return INITIAL_PLAY_COMMIT_STATE;

    case 'START_SUBMIT':
      return {
        ...state,
        activeTargetSlotIndex: null,
        submitStatus: 'submitting',
        slotFullNotice: null,
      };

    case 'FINISH_SUBMIT':
      return {
        ...INITIAL_PLAY_COMMIT_STATE,
        submitStatus: 'submitted',
      };

    default:
      return state;
  }
}

export interface UnifiedSkillGateView {
  required: boolean;
  skillCount: number;
  threshold: number;
  currentMana: number;
  satisfied: boolean;
  reason?: string;
}

export interface PowerPreviewItem {
  slotLabel: 'Slot A' | 'Slot B';
  cardName: string;
  basePower: number;
  knownDelta: number;
  pendingNote?: string;
}

export interface PowerPreviewModel {
  basePowerSum: number;
  knownModifierSum: number;
  estimatedTotal: number;
  items: PowerPreviewItem[];
  pendingEffects: string[];
}

export interface DerivedPlayCommitSummary {
  phase: PlayCommitPhase;
  selectedCount: number;
  slotStatuses: [CommitSlotStatus, CommitSlotStatus];
  skillGate: UnifiedSkillGateView;
  optionalSlots: Array<{
    slotIndex: 0 | 1;
    slotLabel: 'Slot A' | 'Slot B';
    entry: CommitSlotEntry;
    needsTarget: boolean;
    targetValid: boolean;
  }>;
  autoTriggerNotes: Array<{
    slotLabel: 'Slot A' | 'Slot B';
    cardName: string;
    label: string;
  }>;
  powerPreview: PowerPreviewModel;
  invalidReasons: string[];
  canCommit: boolean;
}

export function derivePlayCommitSummary(
  state: PlayCommitState,
  currentMana: number,
  activeLocationIds: ReadonlySet<string>,
): DerivedPlayCommitSummary {
  const entries = state.slots;
  const selectedEntries = entries.filter((e): e is CommitSlotEntry => e !== null);
  const selectedCount = selectedEntries.length;
  const skillCount = selectedEntries.filter((e) => e.source === 'skill').length;

  // Unified 8-mana gate checked ONCE for the entire dual-card action
  const gateRequired = skillCount > 0;
  const gateSatisfied = !gateRequired || currentMana >= 8;
  const skillGate: UnifiedSkillGateView = {
    required: gateRequired,
    skillCount,
    threshold: 8,
    currentMana,
    satisfied: gateSatisfied,
    reason: gateRequired && !gateSatisfied ? `当前魔力不足（${currentMana}/8）` : undefined,
  };

  const invalidReasons: string[] = [];
  if (selectedCount > 0 && selectedCount < 2) {
    invalidReasons.push(`常规出牌需选满 2 张牌（当前 ${selectedCount}/2）`);
  }
  if (!gateSatisfied) {
    invalidReasons.push(`统一技能门槛未满足：需 8 蓝，当前 ${currentMana}/12`);
  }

  const slotStatuses: [CommitSlotStatus, CommitSlotStatus] = ['EMPTY', 'EMPTY'];
  const optionalSlots: DerivedPlayCommitSummary['optionalSlots'] = [];
  const autoTriggerNotes: DerivedPlayCommitSummary['autoTriggerNotes'] = [];
  const powerItems: PowerPreviewItem[] = [];
  const pendingEffects: string[] = [];

  let basePowerSum = 0;
  let knownModifierSum = 0;

  ([0, 1] as const).forEach((idx) => {
    const entry = entries[idx];
    const slotLabel = idx === 0 ? 'Slot A' : 'Slot B';
    if (!entry) {
      slotStatuses[idx] = 'EMPTY';
      return;
    }

    const meta = entry.card.abilityMeta;
    const kind = meta?.kind ?? 'none';
    const isOptional = kind === 'optional_no_target' || kind === 'optional_targeted';
    const needsTarget = kind === 'optional_targeted' && entry.abilityActivation === 'on';
    const legalTargets = (meta?.legalTargetLocationIds ?? []).filter((id) =>
      activeLocationIds.has(id),
    );
    const targetValid =
      !needsTarget ||
      (entry.targetLocationId !== null && legalTargets.includes(entry.targetLocationId));

    if (kind === 'auto_trigger' && meta) {
      autoTriggerNotes.push({
        slotLabel,
        cardName: entry.card.name ?? '卡牌',
        label: meta.label,
      });
      if (meta.hasPendingEffect) {
        pendingEffects.push(`${entry.card.name}：${meta.label}（待结算）`);
      }
    }

    if (isOptional) {
      optionalSlots.push({
        slotIndex: idx,
        slotLabel,
        entry,
        needsTarget,
        targetValid,
      });
    }

    if (needsTarget && !targetValid) {
      invalidReasons.push(`${slotLabel}「${entry.card.name}」已发动能力，尚未选择合法目标`);
    }

    // Determine slot visual status
    if (entry.source === 'skill' && !gateSatisfied) {
      slotStatuses[idx] = 'INVALID';
    } else if (state.activeTargetSlotIndex === idx || (needsTarget && !targetValid)) {
      slotStatuses[idx] = 'TARGET_PENDING';
    } else if (isOptional && entry.abilityActivation === 'on') {
      slotStatuses[idx] = 'ABILITY_ACTIVE';
    } else if (isOptional) {
      slotStatuses[idx] = 'ABILITY_AVAILABLE';
    } else {
      slotStatuses[idx] = 'SELECTED';
    }

    // Power Preview calculation (only deterministic printed values + known activated deltas)
    const rawPower = entry.card.power;
    const isDynamicPower = typeof rawPower === 'string';
    const basePower = typeof rawPower === 'number' ? rawPower : 0;
    const knownDelta =
      entry.abilityActivation === 'on' && meta?.knownPowerDelta !== undefined
        ? meta.knownPowerDelta
        : 0;
    basePowerSum += basePower;
    knownModifierSum += knownDelta;

    const pendingNote = isDynamicPower
      ? `威力 ${rawPower}（动态公式待结算）`
      : entry.abilityActivation === 'on' && meta?.hasPendingEffect
        ? '含待结算效果'
        : kind === 'auto_trigger' && meta?.hasPendingEffect
          ? '自动触发·待结算'
          : undefined;
    if (isDynamicPower) {
      pendingEffects.push(`${entry.card.name}：威力 ${rawPower}（动态公式待结算）`);
    }
    if (entry.abilityActivation === 'on' && meta?.hasPendingEffect && meta) {
      pendingEffects.push(`${entry.card.name}：${meta.label}（待结算）`);
    }

    powerItems.push({
      slotLabel,
      cardName: entry.card.name ?? '卡牌',
      basePower,
      knownDelta,
      pendingNote,
    });
  });

  const canCommit =
    state.submitStatus !== 'submitting' &&
    selectedCount === 2 &&
    gateSatisfied &&
    invalidReasons.length === 0;

  let phase: PlayCommitPhase = 'IDLE';
  if (state.submitStatus === 'submitting') {
    phase = 'SUBMITTING';
  } else if (state.submitStatus === 'submitted' && selectedCount === 0) {
    phase = 'SUBMITTED';
  } else if (selectedCount === 0) {
    phase = 'IDLE';
  } else if (state.activeTargetSlotIndex !== null) {
    phase = 'SELECTING_TARGET';
  } else if (!gateSatisfied) {
    phase = 'INVALID';
  } else if (selectedCount < 2) {
    phase = 'SELECTING_CARDS';
  } else if (invalidReasons.length > 0) {
    phase = 'CONFIGURING_ABILITIES';
  } else {
    phase = 'READY_TO_COMMIT';
  }

  return {
    phase,
    selectedCount,
    slotStatuses,
    skillGate,
    optionalSlots,
    autoTriggerNotes,
    powerPreview: {
      basePowerSum,
      knownModifierSum,
      estimatedTotal: basePowerSum + knownModifierSum,
      items: powerItems,
      pendingEffects,
    },
    invalidReasons,
    canCommit,
  };
}
