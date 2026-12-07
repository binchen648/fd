import { FdImage } from '../../components/FdImage';
import type {
  CommitSlotEntry,
  CommitSlotStatus,
  PlayCommitState,
} from './play-commit-state';
import type { V3ProjectedCard } from './v3-contracts';

interface PlayCommitTrayProps {
  state: PlayCommitState;
  slotStatuses: [CommitSlotStatus, CommitSlotStatus];
  locationNamesById: Map<string, string>;
  onRemoveSlot: (slotIndex: 0 | 1) => void;
  onSwapSlots: () => void;
  onToggleAbility: (slotIndex: 0 | 1) => void;
  onBeginTargetPick: (slotIndex: 0 | 1) => void;
  onInspectCard: (card: V3ProjectedCard, contextLabel?: string) => void;
}

const SLOT_STATUS_LABELS: Record<CommitSlotStatus, string> = {
  EMPTY: '空槽',
  SELECTED: '已选',
  ABILITY_AVAILABLE: '含可选能力',
  ABILITY_ACTIVE: '能力已发动',
  TARGET_PENDING: '待选目标',
  INVALID: '不满足门槛',
};

export function PlayCommitTray({
  state,
  slotStatuses,
  locationNamesById,
  onRemoveSlot,
  onSwapSlots,
  onToggleAbility,
  onBeginTargetPick,
  onInspectCard,
}: PlayCommitTrayProps) {
  const selectedCount = state.slots.filter(Boolean).length;
  const isCompactIdle = selectedCount === 0;

  return (
    <section
      className={`v3-commit-tray ${isCompactIdle ? 'is-idle-compact' : 'is-expanded'} ${state.submitStatus === 'submitting' ? 'is-converging' : ''}`}
      aria-label="本次双牌出牌槽位"
    >
      <div className="v3-commit-tray__head">
        <span className="v3-commit-tray__title">本次出牌</span>
        <span className={`v3-commit-tray__count ${selectedCount === 2 ? 'is-full' : ''}`}>
          {selectedCount}/2
        </span>
        {selectedCount === 2 && (
          <button
            type="button"
            className="v3-commit-tray__swap"
            onClick={onSwapSlots}
            title="调整 Slot A 与 Slot B 顺序（不改变规则结算顺序）"
            aria-label="交换槽位 A 与 B 顺序"
          >
            ⇄
          </button>
        )}
      </div>

      {state.slotFullNotice && (
        <div className="v3-commit-tray__notice" role="alert">
          {state.slotFullNotice}
        </div>
      )}

      <div className="v3-commit-tray__slots">
        {([0, 1] as const).map((idx) => (
          <CommitCardSlot
            key={idx}
            slotIndex={idx}
            entry={state.slots[idx]}
            status={slotStatuses[idx]}
            isSnapped={state.lastSnappedSlotIndex === idx}
            locationNamesById={locationNamesById}
            onRemove={() => onRemoveSlot(idx)}
            onToggleAbility={() => onToggleAbility(idx)}
            onBeginTargetPick={() => onBeginTargetPick(idx)}
            onInspectCard={onInspectCard}
          />
        ))}
      </div>
    </section>
  );
}

function CommitCardSlot({
  slotIndex,
  entry,
  status,
  isSnapped,
  locationNamesById,
  onRemove,
  onToggleAbility,
  onBeginTargetPick,
  onInspectCard,
}: {
  slotIndex: 0 | 1;
  entry: CommitSlotEntry | null;
  status: CommitSlotStatus;
  isSnapped: boolean;
  locationNamesById: Map<string, string>;
  onRemove: () => void;
  onToggleAbility: () => void;
  onBeginTargetPick: () => void;
  onInspectCard: (card: V3ProjectedCard, contextLabel?: string) => void;
}) {
  const slotLetter = slotIndex === 0 ? 'A' : 'B';

  if (!entry) {
    return (
      <div
        className="v3-commit-slot is-empty"
        data-slot={slotLetter}
        aria-label={`槽位 ${slotLetter}：空`}
      >
        <span className="v3-commit-slot__letter">{slotLetter}</span>
        <span className="v3-commit-slot__placeholder">点击手牌/技能加入</span>
      </div>
    );
  }

  const meta = entry.card.abilityMeta;
  const kind = meta?.kind ?? 'none';
  const isOptional = kind === 'optional_no_target' || kind === 'optional_targeted';
  const isTargeted = kind === 'optional_targeted';
  const targetName = entry.targetLocationId
    ? locationNamesById.get(entry.targetLocationId) ?? entry.targetLocationId
    : null;

  return (
    <div
      className={[
        'v3-commit-slot',
        `is-status-${status.toLowerCase()}`,
        isSnapped ? 'is-snapped' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      data-slot={slotLetter}
      data-slot-status={status}
      aria-label={`槽位 ${slotLetter}：${entry.card.name}（${SLOT_STATUS_LABELS[status]}）`}
    >
      <div className="v3-commit-slot__main">
        <button
          type="button"
          className="v3-commit-slot__thumb"
          onClick={() => onInspectCard(entry.card, `本次出牌 Slot ${slotLetter}`)}
          title="点击检视完整卡牌"
        >
          {entry.card.imageUrl && (
            <FdImage src={entry.card.imageUrl} alt={entry.card.name ?? '卡牌'} />
          )}
          <span className="v3-commit-slot__badge">{slotLetter}</span>
        </button>

        <div className="v3-commit-slot__info">
          <div className="v3-commit-slot__top">
            <span className="v3-commit-slot__name" title={entry.card.name}>
              {entry.card.name}
            </span>
            <button
              type="button"
              className="v3-commit-slot__remove"
              onClick={onRemove}
              aria-label={`移除槽位 ${slotLetter} 的 ${entry.card.name}`}
              title="移除此牌"
            >
              ✕
            </button>
          </div>
          <div className="v3-commit-slot__meta">
            <span>{entry.source === 'skill' ? '技能牌' : entry.card.attribute ?? '攻击牌'}</span>
            {entry.card.power !== undefined && <strong>威 {entry.card.power}</strong>}
          </div>
        </div>
      </div>

      {/* CardAbilityControl: ONLY shown when card has an optional or auto-trigger ability */}
      {isOptional && meta && (
        <div className="v3-card-ability-ctrl">
          <button
            type="button"
            className={`v3-ability-toggle ${entry.abilityActivation === 'on' ? 'is-on' : 'is-off'}`}
            onClick={onToggleAbility}
            aria-pressed={entry.abilityActivation === 'on'}
            aria-label={`Slot ${slotLetter} ${entry.card.name} 阶段能力：${entry.abilityActivation === 'on' ? '已发动' : '不发动'}`}
          >
            {entry.abilityActivation === 'on' ? '✦ 能力：已发动' : '◇ 能力：不发动'}
          </button>

          {isTargeted && entry.abilityActivation === 'on' && (
            <button
              type="button"
              className={`v3-ability-target-chip ${targetName ? 'is-locked' : 'is-pending'}`}
              onClick={onBeginTargetPick}
              aria-label={`为 Slot ${slotLetter} 选择能力目标`}
            >
              {targetName ? `目标：${targetName}` : '选目标 →'}
            </button>
          )}
        </div>
      )}

      {kind === 'auto_trigger' && meta && (
        <div className="v3-card-ability-auto" title={meta.effectSummary}>
          ⚡ 自动：{meta.label}
        </div>
      )}
    </div>
  );
}
