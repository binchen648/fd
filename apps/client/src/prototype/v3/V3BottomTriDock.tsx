import { FdImage } from '../../components/FdImage';
import type React from 'react';
import type {
  V3ProjectedCard,
  V3SeatView,
  V3SkillCardView,
} from './v3-contracts';
import { CommandSealCrest } from './V3SvgOrnaments';

interface V3BottomTriDockProps {
  selfSeat: V3SeatView;
  hand: V3ProjectedCard[];
  skills: V3SkillCardView[];
  selectedHandCard: V3ProjectedCard | null;
  selectedTargetLocationName: string | null;
  canConfirmDeploy: boolean;
  onSelectHandCard: (cardId: string) => void;
  onConfirmDeploy: () => void;
  onCancelSelection: () => void;
  onTriggerSkillAbility: (skill: V3SkillCardView) => void;
  onPlaySkillAsCard: (skill: V3SkillCardView) => void;
  onInspectCard: (card: V3ProjectedCard, contextLabel?: string) => void;
}

/**
 * Unified 3-Section Master Workbench:
 * Left: Master avatar, Mana bar, Command Seals, resources.
 * Center: Action prompt & confirmation strip + Fanned private hand (select / hover / inspect / deploy).
 * Right: Servant Skills & Noble Phantasm altar with explicit separation of Play Card vs Trigger Ability.
 */
export function V3BottomTriDock({
  selfSeat,
  hand,
  skills,
  selectedHandCard,
  selectedTargetLocationName,
  canConfirmDeploy,
  onSelectHandCard,
  onConfirmDeploy,
  onCancelSelection,
  onTriggerSkillAbility,
  onPlaySkillAsCard,
  onInspectCard,
}: V3BottomTriDockProps) {
  const manaPct = Math.max(0, Math.min(100, Math.round((selfSeat.mana / selfSeat.maxMana) * 100)));
  const anyFullPlayable = skills.some((item) => item.actionState === 'playable_full');

  const promptText = selectedHandCard
    ? selectedTargetLocationName
      ? `已选「${selectedHandCard.name}」→ 目标「${selectedTargetLocationName}」`
      : `已选「${selectedHandCard.name}」→ 请点击地图高亮的合法目标地点`
    : '选择手牌以高亮合法目标地点，或点击右侧技能「发动能力」';

  return (
    <footer className="v3-bottom-dock" aria-label="底部统一三段式御主工作台">
      <div className="v3-workbench-shell">
        {/* SECTION 1: Left Master Crest & Resources */}
        <section className="v3-wb-section v3-wb-master" aria-label="本家御主与资源">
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
              <span className="v3-mana-header__value">
                {selfSeat.mana} / {selfSeat.maxMana}
              </span>
            </div>
            <div
              className="v3-mana-bar"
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
                  size={24}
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

        {/* SECTION 2: Center Hand Stage + Action Prompt & Confirm Strip */}
        <section className="v3-wb-section v3-wb-hand" aria-label="本家私有手牌与出牌确认区">
          <div className="v3-action-prompt-bar" role="status" aria-live="polite">
            <span className={`v3-action-prompt-bar__text ${selectedHandCard ? 'is-active' : ''}`}>
              {promptText}
            </span>
            <div className="v3-action-prompt-bar__controls">
              {selectedHandCard && (
                <>
                  <button
                    type="button"
                    className="v3-wb-btn is-secondary"
                    onClick={() => onInspectCard(selectedHandCard, '本家私有手牌')}
                  >
                    检视
                  </button>
                  <button
                    type="button"
                    className="v3-wb-btn is-primary"
                    disabled={!canConfirmDeploy}
                    onClick={onConfirmDeploy}
                  >
                    {selectedTargetLocationName
                      ? `确认打出至 ${selectedTargetLocationName}`
                      : '请先选地点'}
                  </button>
                  <button
                    type="button"
                    className="v3-wb-btn is-ghost"
                    onClick={onCancelSelection}
                  >
                    取消
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="v3-hand-fan">
            {hand.map((card, index) => {
              const centerIndex = (hand.length - 1) / 2;
              const offset = index - centerIndex;
              const tiltDeg = offset * 5;
              const arcY = Math.abs(offset) * 5;
              const isSelected = selectedHandCard?.instanceId === card.instanceId;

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
                    onClick={() => onSelectHandCard(card.instanceId)}
                    onDoubleClick={() => onInspectCard(card, '本家私有手牌')}
                    aria-pressed={isSelected}
                    aria-label={`手牌 ${card.name}，消耗 ${card.cost ?? 0}，威力 ${card.power ?? '-'}`}
                  >
                    {card.imageUrl && (
                      <FdImage src={card.imageUrl} alt={card.name ?? '手牌'} className="v3-hand-card__art" />
                    )}
                    <div className="v3-hand-card__scrim" />
                    <div className="v3-hand-card__top">
                      <span className="v3-card-pip is-cost">费 {card.cost ?? 0}</span>
                      {card.power !== undefined && (
                        <span className="v3-card-pip is-power">威 {card.power}</span>
                      )}
                    </div>
                    <div className="v3-hand-card__bottom">
                      <span className="v3-hand-card__name">{card.name}</span>
                      {card.attribute && <span className="v3-hand-card__attr">{card.attribute}</span>}
                    </div>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <div className="v3-wb-divider" aria-hidden="true" />

        {/* SECTION 3: Right Servant Skills, NP & Independent Ability Trigger */}
        <section
          className={`v3-wb-section v3-wb-skills ${anyFullPlayable ? 'is-unlocked-glow' : ''}`}
          aria-label="从者技能、宝具与能力发动区"
        >
          <div className="v3-skill-altar__label">
            <span>从者技能 · 宝具</span>
            <span className="v3-skill-altar__hint">
              {anyFullPlayable ? '✦ ≥8魔力可打出' : '权威动作驱动'}
            </span>
          </div>

          <div className="v3-skill-altar__cards">
            {skills.map((skill) => {
              const isSelected = selectedHandCard?.instanceId === skill.card.instanceId;
              return (
                <div
                  key={skill.card.instanceId}
                  className={[
                    'v3-skill-card-shell',
                    `is-${skill.actionState}`,
                    isSelected ? 'is-selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                >
                  <button
                    type="button"
                    className="v3-skill-card"
                    onClick={() =>
                      skill.canPlayAsCard
                        ? onPlaySkillAsCard(skill)
                        : onInspectCard(skill.card, '本家从者技能 / 宝具')
                    }
                    aria-label={`从者技能 ${skill.card.name}，消耗 ${skill.card.cost ?? 0}`}
                  >
                    {skill.card.imageUrl && (
                      <FdImage
                        src={skill.card.imageUrl}
                        alt={skill.card.name ?? '技能牌'}
                        className="v3-skill-card__art"
                      />
                    )}
                    <div className="v3-skill-card__scrim" />
                    <div className="v3-skill-card__top">
                      <span className="v3-card-pip is-cost">费 {skill.card.cost ?? 0}</span>
                      {skill.card.power !== undefined && (
                        <span className="v3-card-pip is-power">威 {skill.card.power}</span>
                      )}
                    </div>
                    <div className="v3-skill-card__bottom">
                      <span className="v3-skill-card__name">{skill.card.name}</span>
                    </div>
                  </button>

                  {/* Explicit separation: Play Card vs Trigger Ability */}
                  <div className="v3-skill-card__actions">
                    {skill.canTriggerPhaseAbility ? (
                      <button
                        type="button"
                        className="v3-skill-trigger-btn is-ability"
                        onClick={() => onTriggerSkillAbility(skill)}
                        aria-label={`发动技能能力 ${skill.card.name}`}
                      >
                        ✦ 发动能力
                      </button>
                    ) : skill.canPlayAsCard ? (
                      <button
                        type="button"
                        className="v3-skill-trigger-btn is-play"
                        onClick={() => onPlaySkillAsCard(skill)}
                        aria-label={`选择打出宝具 ${skill.card.name}`}
                      >
                        选牌打出
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="v3-skill-trigger-btn is-inspect"
                        onClick={() => onInspectCard(skill.card, '从者技能（锁定）')}
                      >
                        检视
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </footer>
  );
}
