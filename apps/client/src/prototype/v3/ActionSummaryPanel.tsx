import { useState } from 'react';
import type { DerivedPlayCommitSummary } from './play-commit-state';
import type { V3ProjectedCard } from './v3-contracts';

interface ActionSummaryPanelProps {
  summary: DerivedPlayCommitSummary;
  locationNamesById: Map<string, string>;
  onToggleOptionalAbility: (slotIndex: 0 | 1) => void;
  onBeginTargetPick: (slotIndex: 0 | 1) => void;
  onInspectFirstSelected: () => void;
  onClearAll: () => void;
  onCancelTargetOrSelection: () => void;
  onCommit: () => void;
  primaryCardForInspect: V3ProjectedCard | null;
}

const PHASE_BADGES: Record<DerivedPlayCommitSummary['phase'], string> = {
  IDLE: '待选牌',
  SELECTING_CARDS: '选牌中',
  CONFIGURING_ABILITIES: '配置能力',
  SELECTING_TARGET: '选目标中',
  READY_TO_COMMIT: '可确认打出',
  SUBMITTING: '提交中…',
  SUBMITTED: '已模拟提交',
  INVALID: '条件未满足',
};

/**
 * Right Wing of the Center Commit Area:
 * Layer 1: Action status
 * Layer 2: Unified 8-Mana Skill Gate Indicator (checked ONCE even for 2 skill cards)
 * Layer 3: Optional Abilities Overview (compact by default, only when optional abilities exist)
 * Layer 4: Power Preview ("PREVIEW · 非权威结算")
 * Layer 5: Commit Action Bar (检视 / 清空 / 取消 / 确认打出)
 * On 720p, details collapse cleanly into an expandable drawer while Commit stays unobstructed.
 */
export function ActionSummaryPanel({
  summary,
  locationNamesById,
  onToggleOptionalAbility,
  onBeginTargetPick,
  onInspectFirstSelected,
  onClearAll,
  onCancelTargetOrSelection,
  onCommit,
  primaryCardForInspect,
}: ActionSummaryPanelProps) {
  const [abilitiesExpanded, setAbilitiesExpanded] = useState(false);
  const [drawerOpen720, setDrawerOpen720] = useState(false);

  const { skillGate, optionalSlots, powerPreview, canCommit, invalidReasons } = summary;

  return (
    <section
      className={`v3-action-summary ${drawerOpen720 ? 'is-drawer-open' : ''}`}
      aria-label="动作摘要、8蓝门槛与战力预估"
    >
      {/* Layer 1: Action Status Header + 720p Drawer Toggle */}
      <div className="v3-summary-head">
        <div className="v3-summary-head__left">
          <span className="v3-summary-head__title">动作摘要</span>
          <span className={`v3-summary-phase is-${summary.phase.toLowerCase()}`}>
            {PHASE_BADGES[summary.phase]}
          </span>
        </div>
        <button
          type="button"
          className="v3-summary-drawer-toggle"
          onClick={() => setDrawerOpen720((prev) => !prev)}
          aria-expanded={drawerOpen720}
          aria-label="展开或收起动作摘要详情"
        >
          {drawerOpen720 ? '收起 ▾' : '详情 ▴'}
        </button>
      </div>

      {/* Collapsible Detail Body (Always visible on 900p/1080p; expandable drawer on 720p) */}
      <div className="v3-summary-body">
        {/* Layer 2: Unified Skill Gate Indicator (Checked ONCE for 1 or 2 skill cards) */}
        <div
          className={[
            'v3-skill-gate',
            skillGate.required
              ? skillGate.satisfied
                ? 'is-satisfied'
                : 'is-failed'
              : 'is-not-required',
          ].join(' ')}
          data-gate-required={skillGate.required ? 'true' : 'false'}
          data-gate-satisfied={skillGate.satisfied ? 'true' : 'false'}
          aria-label="统一技能出牌门槛检查"
        >
          {!skillGate.required ? (
            <span className="v3-skill-gate__none">无需技能出牌门槛（普通牌）</span>
          ) : (
            <>
              <div className="v3-skill-gate__row">
                <span>统一技能门槛（{skillGate.skillCount}张技能）：8 蓝</span>
                <strong>
                  {skillGate.currentMana}/12 · {skillGate.satisfied ? '✓ 满足' : '✕ 不满足'}
                </strong>
              </div>
              {skillGate.reason && (
                <span className="v3-skill-gate__reason">{skillGate.reason}</span>
              )}
            </>
          )}
        </div>

        {/* Layer 3: Optional Abilities Overview (ONLY when optional abilities exist) */}
        {optionalSlots.length > 0 && (
          <div className="v3-opt-overview" aria-label="可选阶段能力总览">
            <div className="v3-opt-overview__head">
              <span>可选阶段能力 ({optionalSlots.length})</span>
              <button
                type="button"
                className="v3-opt-overview__toggle"
                onClick={() => setAbilitiesExpanded((prev) => !prev)}
              >
                {abilitiesExpanded ? '收起说明' : '展开说明'}
              </button>
            </div>
            <div className="v3-opt-overview__list">
              {optionalSlots.map((item) => {
                const targetName = item.entry.targetLocationId
                  ? locationNamesById.get(item.entry.targetLocationId) ?? item.entry.targetLocationId
                  : null;
                return (
                  <div key={item.slotIndex} className="v3-opt-row">
                    <span className="v3-opt-row__name">
                      {item.slotLabel} · {item.entry.card.name}
                    </span>
                    <button
                      type="button"
                      className={`v3-opt-row__state ${item.entry.abilityActivation === 'on' ? 'is-on' : ''}`}
                      onClick={() => onToggleOptionalAbility(item.slotIndex)}
                    >
                      {item.entry.abilityActivation === 'on' ? '已发动' : '不发动'}
                    </button>
                    {item.needsTarget && (
                      <button
                        type="button"
                        className="v3-opt-row__target"
                        onClick={() => onBeginTargetPick(item.slotIndex)}
                      >
                        {targetName ? `→ ${targetName}` : '选目标'}
                      </button>
                    )}
                    {abilitiesExpanded && item.entry.card.abilityMeta && (
                      <p className="v3-opt-row__desc">{item.entry.card.abilityMeta.effectSummary}</p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Layer 4: Power Preview ("PREVIEW · 非权威结算") */}
        <div className="v3-power-preview" aria-label="实时战力预估">
          <div className="v3-power-preview__head">
            <span>战力预估</span>
            <span className="v3-power-preview__tag">PREVIEW · 非权威结算</span>
          </div>
          {summary.selectedCount === 0 ? (
            <div className="v3-power-preview__empty">选择两张牌后显示已知基础威力与修正</div>
          ) : (
            <div className="v3-power-preview__metrics">
              <span>基础 {powerPreview.basePowerSum}</span>
              <span className={powerPreview.knownModifierSum > 0 ? 'is-delta-up' : ''}>
                修正 {powerPreview.knownModifierSum >= 0 ? `+${powerPreview.knownModifierSum}` : powerPreview.knownModifierSum}
              </span>
              <strong className="v3-power-preview__total">
                预计 {powerPreview.estimatedTotal}
              </strong>
              {powerPreview.pendingEffects.length > 0 && (
                <span className="v3-power-preview__pending" title={powerPreview.pendingEffects.join('；')}>
                  含待结算
                </span>
              )}
            </div>
          )}
        </div>

        {invalidReasons.length > 0 && summary.selectedCount > 0 && (
          <div className="v3-summary-warning" role="status">
            {invalidReasons[0]}
          </div>
        )}
      </div>

      {/* Layer 5: Commit Action Bar (Always accessible, never occluded) */}
      <div className="v3-commit-bar">
        <button
          type="button"
          className="v3-wb-btn is-ghost"
          disabled={!primaryCardForInspect}
          onClick={onInspectFirstSelected}
        >
          检视
        </button>
        <button
          type="button"
          className="v3-wb-btn is-ghost"
          disabled={summary.selectedCount === 0}
          onClick={onClearAll}
        >
          清空
        </button>
        <button
          type="button"
          className="v3-wb-btn is-secondary"
          disabled={summary.selectedCount === 0 && summary.phase !== 'SELECTING_TARGET'}
          onClick={onCancelTargetOrSelection}
        >
          取消
        </button>
        <button
          type="button"
          className="v3-wb-btn is-primary"
          disabled={!canCommit}
          onClick={onCommit}
          title={canCommit ? '一次性确认打出两张牌（PROTOTYPE_FIXTURE 模拟提交）' : invalidReasons[0] ?? '请选择两张合法卡牌'}
        >
          {summary.phase === 'SUBMITTING' ? '提交中…' : '确认打出'}
        </button>
      </div>
    </section>
  );
}
