import { modifierLabel } from '../effect-labels';
import { useState } from 'react';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';
import type { F06ABattleSettlementRecord } from './f06a-types';

/**
 * F06-A A3: Inline Authoritative Battle Settlement Detail inside Action Log.
 * - Never auto-pops; player clicks a battle settlement record in Action Log to expand/collapse anytime.
 * - Strictly separates 4 concepts:
 *     1. Final effective power
 *     2. Eligibility to win (highest power != automatic winner)
 *     3. Actual battle outcome (`winner` gold / `effect_defeated` crimson / `non_winner` neutral)
 *     4. Authoritative VP & itemized VP sources (Event + Contest + Ability)
 * - Explicitly discloses when itemized breakdown is not yet projected by Runtime (never fabricates numbers).
 */
export function V3InlineSettlementCard({
  record,
  defaultExpanded = false,
  onInspectCard,
  onLocateBattlefield,
}: {
  record: F06ABattleSettlementRecord;
  defaultExpanded?: boolean;
  onInspectCard: (card: InspectableCard) => void;
  onLocateBattlefield?: (locationId: string) => void;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [detailPlayerId, setDetailPlayerId] = useState<string | null>(null);

  const winners = record.participants.filter((p) => p.outcomeKind === 'winner');
  const summaryLine =
    winners.length > 0
      ? `胜出：${winners.map((w) => w.displayName).join('、')}`
      : '本场无胜出者';

  return (
    <article
      className={`v3-f06a-settle-inline ${expanded ? 'is-expanded' : ''}`}
      data-f06a-settlement-record={record.id}
    >
      <div className="v3-f06a-settle-inline__head">
        <button
          type="button"
          className="v3-f06a-settle-inline__toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          <span className="v3-f06a-pill is-gold">R{record.round} 战斗结算</span>
          <strong className="v3-f06a-settle-inline__loc">{record.battlefieldName}</strong>
          <span className="v3-f06a-settle-inline__sum">{summaryLine}</span>
          <span className="v3-f06a-settle-inline__chev">{expanded ? '▴' : '▾'}</span>
        </button>
        {onLocateBattlefield && (
          <button
            type="button"
            className="v3-f06a-trace-chip"
            onClick={() => onLocateBattlefield(record.battlefieldId)}
            title={`定位战场 ${record.battlefieldName}`}
          >
            定位
          </button>
        )}
      </div>

      {expanded && (
        <div className="v3-f06a-settle-inline__body">
          {record.summaryNoteZh && (
            <div className="v3-f06a-summary-note">{record.summaryNoteZh}</div>
          )}
          {record.participants.map((p) => {
            const showBreakdown = detailPlayerId === p.playerId;
            const hasBreakdown =
              p.basePower !== undefined ||
              p.terrainBonus !== undefined ||
              p.totalModifier !== undefined ||
              p.otherModifier !== undefined ||
              p.abilityModifier !== undefined ||
              (p.modifiers && p.modifiers.length > 0);
            const outcomeLabel =
              p.outcomeKind === 'winner'
                ? '胜出'
                : p.outcomeKind === 'effect_defeated'
                  ? '效果败北'
                  : p.outcomeKind === 'suppressed'
                    ? '未胜出（战败后效果被抑制）'
                    : '未胜出';

            return (
              <div
                key={p.playerId}
                className={`v3-f06a-settle-row is-${p.outcomeKind}`}
                data-f06a-settle-player={p.playerId}
                data-f06a-outcome={p.outcomeKind}
              >
                <div className="v3-f06a-settle-row__top">
                  <div className="v3-f06a-settle-ident">
                    <strong>{p.displayName}</strong>
                    {p.isNpc && <span className="v3-f06a-pill is-neutral">非玩家角色</span>}
                    <span
                      className={`v3-f06a-pill ${
                        p.outcomeKind === 'winner'
                          ? 'is-gold'
                          : p.outcomeKind === 'effect_defeated'
                            ? 'is-defeat'
                            : 'is-neutral'
                      }`}
                    >
                      {outcomeLabel}
                    </span>
                    <span
                      className={`v3-f06a-pill ${p.eligibleToWin ? 'is-cyan' : 'is-neutral'}`}
                      title={p.ineligibleReasonZh}
                    >
                      {p.eligibleToWin ? '具资格' : '无资格'}
                    </span>
                    {(p.statusTags ?? []).map((tag) => (
                      <span key={tag} className="v3-f06a-pill is-cyan">
                        {tag}
                      </span>
                    ))}
                  </div>
                  <div className="v3-f06a-settle-nums">
                    <span className="v3-f06a-power-chip">
                      威 {p.effectivePower !== undefined ? p.effectivePower : '—'}
                    </span>
                    <span className={`v3-f06a-vp-chip ${p.vpGained > 0 ? 'is-pos' : ''}`}>
                      {p.vpGained > 0 ? `+${p.vpGained} 战果` : `${p.vpGained} 战果`}
                    </span>
                    <button
                      type="button"
                      className="v3-f06a-mini-btn"
                      aria-expanded={showBreakdown}
                      onClick={() => setDetailPlayerId(showBreakdown ? null : p.playerId)}
                    >
                      {showBreakdown ? '收起' : '明细'}
                    </button>
                  </div>
                </div>

                {p.vpSources.length > 0 && (
                  <div className="v3-f06a-vp-sources">
                    {p.vpSources.map((src, i) => (
                      <span key={`${src.kind}-${i}`} className="v3-f06a-vp-tag">
                        {src.label} {src.value >= 0 ? `+${src.value}` : src.value}
                      </span>
                    ))}
                  </div>
                )}

                {(p.publicCards.length > 0 || p.hiddenCardCount > 0) && (
                  <div className="v3-f06a-settle-cards">
                    {p.publicCards.map((c) => (
                      <button
                        key={c.instanceId}
                        type="button"
                        className="v3-f06a-card-pill"
                        onClick={() => onInspectCard(c)}
                      >
                        {c.name}
                      </button>
                    ))}
                    {p.hiddenCardCount > 0 && (
                      <span className="v3-f06a-hidden-pill">暗置 ×{p.hiddenCardCount}</span>
                    )}
                  </div>
                )}

                {showBreakdown && (
                  <div className="v3-f06a-breakdown-drawer" data-f06a-breakdown={p.playerId}>
                    {hasBreakdown ? (
                      <>
                        <div className="v3-f06a-breakdown-grid">
                          <div>
                            <span>基础</span>
                            <strong>{p.basePower ?? '—'}</strong>
                          </div>
                          <div>
                            <span>地利</span>
                            <strong>{p.terrainBonus !== undefined ? `${p.terrainBonus >= 0 ? '+' : ''}${p.terrainBonus}` : '—'}</strong>
                          </div>
                          <div>
                            <span>能力</span>
                            <strong>
                              {p.abilityModifier !== undefined
                                ? p.abilityModifier >= 0
                                  ? `+${p.abilityModifier}`
                                  : p.abilityModifier
                                : '—'}
                            </strong>
                          </div>
                          <div>
                            <span>其他</span>
                            <strong>
                              {p.otherModifier !== undefined
                                ? p.otherModifier >= 0
                                  ? `+${p.otherModifier}`
                                  : p.otherModifier
                                : '—'}
                            </strong>
                          </div>
                          <div className="is-total">
                            <span>合计</span>
                            <strong>{p.effectivePower ?? '—'}</strong>
                          </div>
                        </div>
                        {p.totalModifier !== undefined && (
                          <div>修正合计 {p.totalModifier >= 0 ? '+' : ''}{p.totalModifier}</div>
                        )}
                        {p.modifiers && p.modifiers.length > 0 && (
                          <ul className="v3-f06a-mod-list">
                            {p.modifiers.map((m, idx) => (
                              <li key={`${m.label}-${idx}`}>
                                <span>{modifierLabel(m.label)}</span>
                                <strong className={m.value >= 0 ? 'is-pos' : 'is-neg'}>
                                  {m.value >= 0 ? `+${m.value}` : m.value}
                                </strong>
                              </li>
                            ))}
                          </ul>
                        )}
                      </>
                    ) : (
                      <div className="v3-f06a-missing-notice">
                        暂无威力组成明细，仅显示已结算的合计威力。
                      </div>
                    )}
                    {p.ineligibleReasonZh && (
                      <div className="v3-f06a-note-line">判定依据　{p.ineligibleReasonZh}</div>
                    )}
                    {(p.notes ?? []).map((n, i) => (
                      <div key={i} className="v3-f06a-note-line">
                        {n}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
}
