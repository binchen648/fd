import type { CommitSlotEntry } from './play-commit-state';

interface AbilityTargetPickerProps {
  activeSlotIndex: 0 | 1 | null;
  entry: CommitSlotEntry | null;
  legalLocationNames: string[];
  onCancel: () => void;
}

/**
 * Non-modal map-native AbilityTargetPicker banner.
 * Guides target selection directly on the board without blocking the map with a large modal.
 */
export function AbilityTargetPicker({
  activeSlotIndex,
  entry,
  legalLocationNames,
  onCancel,
}: AbilityTargetPickerProps) {
  if (activeSlotIndex === null || !entry) return null;

  const slotLetter = activeSlotIndex === 0 ? 'A' : 'B';

  return (
    <div
      className="v3-target-picker-bar"
      role="status"
      aria-live="assertive"
      aria-label="地图能力目标选择器"
    >
      <div className="v3-target-picker-bar__info">
        <span className="v3-target-picker-bar__kicker">✦ TARGET PICKER · 正在选择能力目标</span>
        <strong className="v3-target-picker-bar__title">
          Slot {slotLetter}「{entry.card.name}」→ {entry.card.abilityMeta?.label}
        </strong>
        <span className="v3-target-picker-bar__hint">
          请直接点击地图中高亮的合法战场（{legalLocationNames.join(' / ')}）
        </span>
      </div>
      <button
        type="button"
        className="v3-target-picker-bar__cancel"
        onClick={onCancel}
        aria-label="取消目标选择并返回能力配置"
      >
        取消目标选择
      </button>
    </div>
  );
}
