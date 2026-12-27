import { FdImage } from '../../components/FdImage';
import type React from 'react';
import type {
  DerivedPlayCommitSummary,
  PlayCommitState,
} from './play-commit-state';
import type {
  V3ProjectedCard,
  V3SeatView,
  V3SkillCardView,
} from './v3-contracts';
import { CommandSealCrest } from './V3SvgOrnaments';
import { PlayCommitTray } from './PlayCommitTray';
import { ActionSummaryPanel } from './ActionSummaryPanel';

interface PlayCommitWorkspaceProps {
  selfSeat: V3SeatView;
  hand: V3ProjectedCard[];
  skills: V3SkillCardView[];
  commitState: PlayCommitState;
  summary: DerivedPlayCommitSummary;
  locationNamesById: Map<string, string>;
  onSelectCard: (card: V3ProjectedCard, source: 'hand' | 'skill') => void;
  onRemoveSlot: (slotIndex: 0 | 1) => void;
  onSwapSlots: () => void;
  onToggleOptionalAbility: (slotIndex: 0 | 1) => void;
  onBeginTargetPick: (slotIndex: 0 | 1) => void;
  onClearAll: () => void;
  onCancelTargetOrSelection: () => void;
  onCommit: () => void;
  onInspectCard: (card: V3ProjectedCard, contextLabel?: string) => void;
}

/**
 * Unified 4-Zone Dual-Card Master Workbench (F03):
 * A. Master Status (Left)
 * B. PlayCommitTray (Left Wing: Slot A / Slot B)
 * C. HandSelectionArea (Center: Fanned readable hand cards)
 * D. ActionSummaryPanel (Right Wing: 8-mana gate, Optional Abilities, PowerPreview, CommitBar)
 * + Far Right: Servant Skill & NP Panel (preserved separately from PlayCommitTray)
 */
export function PlayCommitWorkspace({
  selfSeat,
  hand,
  skills,
  commitState,
  summary,
  locationNamesById,
  onSelectCard,
  onRemoveSlot,
  onSwapSlots,
  onToggleOptionalAbility,
  onBeginTargetPick,
  onClearAll,
  onCancelTargetOrSelection,
  onCommit,
  onInspectCard,
}: PlayCommitWorkspaceProps) {
  const manaPct = Math.max(0, Math.min(100, Math.round((selfSeat.mana / selfSeat.maxMana) * 100)));
  const manaInsufficientForSkill =
    summary.skillGate.required && !summary.skillGate.satisfied;

  const slotLetterForCard = (instanceId: string): 'A' | 'B' | null => {
    if (commitState.slots[0]?.card.instanceId === instanceId) return 'A';
    if (commitState.slots[1]?.card.instanceId === instanceId) return 'B';
    return null;
  };

  const primaryCardForInspect =
    commitState.slots[0]?.card ?? commitState.slots[1]?.card ?? null;

  return (
    <footer className="v3-bottom-dock" aria-label="底部双牌出牌工作台与从者技能区">
      <div className="v3-workbench-shell is-f03-grid">
        {/* ZONE A: Left Master Status */}
        <section
          className={`v3-wb-section v3-wb-master ${manaInsufficientForSkill ? 'is-mana-warning' : ''}`}
          aria-label="本家御主与资源"
        >
          <div className="v3-master-hud__portrait-wrap">
            <FdImage
              src={selfSeat.masterImageUrl}
              alt={selfSeat.masterName}
              portraitFallback className="v3-master-hud__avatar"
            />
            {selfSeat.servantImageUrl && (
              <FdImage
                src={selfSeat.servantImageUrl}
                alt={selfSeat.servantName ?? '从者'}
                portraitFallback className="v3-master-hud__servant-sub"
                title={`本家从者：${selfSeat.servantName}`}
              />
            )}
            <span className="v3-master-hud__nameplate">{selfSeat.masterName}</span>
          </div>

          <div className="v3-master-hud__resources">
            <div className="v3-mana-header">
              <span className="v3-mana-header__label">魔力</span>
              <span
                className={`v3-mana-header__value ${manaInsufficientForSkill ? 'is-warning' : ''}`}
              >
                {selfSeat.mana} / {selfSeat.maxMana}
              </span>
            </div>
            <div
              className={`v3-mana-bar ${manaInsufficientForSkill ? 'is-warning' : ''}`}
              role="progressbar"
              aria-valuenow={selfSeat.mana}
              aria-valuemax={selfSeat.maxMana}
            >
              <div className="v3-mana-bar__fill" style={{ width: `${manaPct}%` }} />
            </div>

            <div className="v3-seals-row" aria-label={`令咒剩余 ${selfSeat.commandSpellsRemaining} 枚`}>
              {Array.from({ length: selfSeat.commandSpellsMax }, (_, idx) => (
                <CommandSealCrest
                  key={idx}
                  index={idx}
                  active={idx < selfSeat.commandSpellsRemaining}
                  size={22}
                />
              ))}
            </div>

            <div className="v3-master-hud__meta-pills">
              <span>🏆 {selfSeat.vp}{selfSeat.pseudoVp && selfSeat.pseudoVp > 0 ? `（+${selfSeat.pseudoVp}）` : ''} 战果</span>
              <span>牌库 {selfSeat.deckCount}</span>
              <span>弃牌 {selfSeat.discardCount}</span>
            </div>
          </div>
        </section>

        <div className="v3-wb-divider" aria-hidden="true" />

        {/* ZONE B + C + D: Center Play Commit Workspace */}
        <div className="v3-commit-workspace-core">
          {/* ZONE B: PlayCommitTray (Slot A / Slot B) */}
          <PlayCommitTray
            state={commitState}
            slotStatuses={summary.slotStatuses}
            locationNamesById={locationNamesById}
            onRemoveSlot={onRemoveSlot}
            onSwapSlots={onSwapSlots}
            onToggleAbility={onToggleOptionalAbility}
            onBeginTargetPick={onBeginTargetPick}
            onInspectCard={onInspectCard}
          />

          {/* ZONE C: Central HandSelectionArea */}
          <section className="v3-hand-selection-area" aria-label="中央手牌选择区">
            <div className="v3-hand-fan">
              {hand.map((card, index) => {
                const centerIndex = (hand.length - 1) / 2;
                const offset = index - centerIndex;
                const tiltDeg = offset * 4.5;
                const arcY = Math.abs(offset) * 4;
                const slotLetter = slotLetterForCard(card.instanceId);
                const isSelected = slotLetter !== null;
                const hasOptional =
                  card.abilityMeta?.kind === 'optional_no_target' ||
                  card.abilityMeta?.kind === 'optional_targeted';

                return (
                  <div
                    key={card.instanceId}
                    className={`v3-hand-card-wrap ${isSelected ? 'is-selected' : ''}`}
                    style={
                      {
                        '--v3-tilt': `${tiltDeg}deg`,
                        '--v3-arc-y': `${arcY}px`,
                        zIndex: isSelected ? 24 : 5 + index,
                      } as React.CSSProperties
                    }
                  >
                    <button
                      type="button"
                      className={`v3-hand-card ${isSelected ? 'is-selected' : ''}`}
                      onClick={() => onSelectCard(card, 'hand')}
                      onDoubleClick={() => onInspectCard(card, '本家私有手牌')}
                      aria-pressed={isSelected}
                      aria-label={`手牌 ${card.name}，消耗 ${card.cost ?? 0}，威力 ${card.power ?? '-'}${slotLetter ? `，已选入槽位 ${slotLetter}` : ''}`}
                    >
                      {card.imageUrl && (
                        <FdImage src={card.imageUrl} alt={card.name ?? '手牌'} className="v3-hand-card__art" />
                      )}
                      <div className="v3-hand-card__scrim" />
                      {slotLetter && (
                        <span className="v3-card-slot-tag" aria-hidden="true">
                          Slot {slotLetter}
                        </span>
                      )}
                      <div className="v3-hand-card__top">
                        <span className="v3-card-pip is-cost">费 {card.cost ?? 0}</span>
                        {card.power !== undefined && (
                          <span className="v3-card-pip is-power">威 {card.power}</span>
                        )}
                      </div>
                      <div className="v3-hand-card__bottom">
                        <span className="v3-hand-card__name">{card.name}</span>
                        <span className="v3-hand-card__attr">
                          {hasOptional ? '✦ 可选能力' : card.attribute ?? '攻击'}
                        </span>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* ZONE D (Left part): ActionSummaryPanel */}
          <ActionSummaryPanel
            summary={summary}
            locationNamesById={locationNamesById}
            onToggleOptionalAbility={onToggleOptionalAbility}
            onBeginTargetPick={onBeginTargetPick}
            onInspectFirstSelected={() => {
              if (primaryCardForInspect) {
                onInspectCard(primaryCardForInspect, '本次出牌已选卡牌');
              }
            }}
            onClearAll={onClearAll}
            onCancelTargetOrSelection={onCancelTargetOrSelection}
            onCommit={onCommit}
            primaryCardForInspect={primaryCardForInspect}
          />
        </div>

        <div className="v3-wb-divider" aria-hidden="true" />

        {/* FAR RIGHT: Servant Skill & NP Panel (preserved separately; NO per-card 8-mana badge!) */}
        <section className="v3-wb-section v3-wb-skills" aria-label="从者技能与宝具区">
          <div className="v3-skill-altar__label">
            <span>从者技能 · 宝具</span>
            <span className="v3-skill-altar__hint">点击选入出牌槽</span>
          </div>

          <div className="v3-skill-altar__cards">
            {skills.map((skill) => {
              const slotLetter = slotLetterForCard(skill.card.instanceId);
              const isSelected = slotLetter !== null;
              const hasOptional =
                skill.card.abilityMeta?.kind === 'optional_no_target' ||
                skill.card.abilityMeta?.kind === 'optional_targeted';

              return (
                <div
                  key={skill.card.instanceId}
                  className={`v3-skill-card-shell ${isSelected ? 'is-selected' : ''}`}
                >
                  <button
                    type="button"
                    className={`v3-skill-card ${isSelected ? 'is-selected' : ''}`}
                    onClick={() => onSelectCard(skill.card, 'skill')}
                    onDoubleClick={() => onInspectCard(skill.card, '本家从者技能 / 宝具')}
                    aria-pressed={isSelected}
                    aria-label={`从者技能 ${skill.card.name}，基本威力 ${skill.card.power ?? '-'}${slotLetter ? `，已选入槽位 ${slotLetter}` : ''}`}
                  >
                    {skill.card.imageUrl && (
                      <FdImage
                        src={skill.card.imageUrl}
                        alt={skill.card.name ?? '技能牌'}
                        className="v3-skill-card__art"
                      />
                    )}
                    <div className="v3-skill-card__scrim" />
                    {slotLetter && (
                      <span className="v3-card-slot-tag is-skill" aria-hidden="true">
                        Slot {slotLetter}
                      </span>
                    )}
                    <div className="v3-skill-card__top">
                      <span className="v3-card-pip is-cost">费 {skill.card.cost ?? 0}</span>
                      {skill.card.power !== undefined && (
                        <span className="v3-card-pip is-power">威 {skill.card.power}</span>
                      )}
                    </div>
                    <div className="v3-skill-card__bottom">
                      <span className="v3-skill-card__name">{skill.card.name}</span>
                      {hasOptional && (
                        <span className="v3-skill-card__opt-tag">✦ 可选能力</span>
                      )}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </footer>
  );
}
