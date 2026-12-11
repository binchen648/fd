import { FdImage } from '../../../components/FdImage';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';
import { V3SeatPublicTokenStrip } from '../f05b/V3TokenSystem';
import type { F06ACombatSpotlightModel } from './f06a-types';

/**
 * F06-A A2: Inline Battlefield Detail embedded inside the existing Right Panel.
 * - Activated simply by clicking any existing battlefield card (restrained antique-gold border on map,
 *   zero dimming, zero blocking, zero extra focus button or 3rd permanent tab).
 * - Strictly consumes viewer-projected data (NEVER reads full private GameState).
 * - Supports 1–7 players + NPC, separates public attack cards from face-down card backs,
 *   and preserves full power & cards even when `effectDefeated` is true.
 */
export function V3InlineBattlefieldDetail({
  spotlight,
  onClearSelection,
  onInspectCard,
}: {
  spotlight: F06ACombatSpotlightModel | null;
  onClearSelection: () => void;
  onInspectCard: (card: InspectableCard) => void;
}) {
  if (!spotlight) return null;

  return (
    <section
      className="v3-f06a-inline-bf"
      aria-label={`选中战场详情：${spotlight.locationName}`}
      data-f06a-inline-battlefield={spotlight.locationId}
    >
      <div className="v3-f06a-inline-bf__head">
        <div className="v3-f06a-inline-bf__title-wrap">
          <span className="v3-f06a-kicker">
            R{spotlight.round} · {spotlight.phaseLabel} · 选中战场
          </span>
          <strong className="v3-f06a-inline-bf__title">
            {spotlight.locationName}（{spotlight.participants.length} 方）
          </strong>
        </div>
        <div className="v3-f06a-inline-bf__meta">
          {spotlight.contestVp !== undefined && (
            <span className="v3-f06a-pill is-gold">竞争 +{spotlight.contestVp}</span>
          )}
          {spotlight.reconVp !== undefined && (
            <span className="v3-f06a-pill is-cyan">侦查 +{spotlight.reconVp}</span>
          )}
          <button
            type="button"
            className="v3-f06a-close-btn"
            aria-label="收起选中战场详情"
            onClick={onClearSelection}
          >
            ✕
          </button>
        </div>
      </div>

      {spotlight.events.length > 0 && (
        <div className="v3-f06a-spotlight-events" aria-label="战场公开事件">
          {spotlight.events.map((ev) => (
            <button
              key={ev.id}
              type="button"
              className="v3-f06a-event-chip"
              onClick={() => onInspectCard(ev.card)}
            >
              <span className="v3-f06a-event-chip__tag">事件</span>
              <span>{ev.card.name}</span>
            </button>
          ))}
        </div>
      )}

      <div className="v3-f06a-inline-bf__list">
        {spotlight.participants.length === 0 ? (
          <div className="v3-f06a-empty">当前地点暂无参战御主。</div>
        ) : (
          spotlight.participants.map((p) => (
            <article
              key={p.playerId}
              className={[
                'v3-f06a-combatant-card',
                p.isSelf ? 'is-self' : '',
                p.isNpc ? 'is-npc' : '',
                p.effectDefeated ? 'is-defeated' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              data-f06a-combatant={p.playerId}
            >
              <div className="v3-f06a-combatant-head">
                <div className="v3-f06a-combatant-ident">
                  {p.avatarUrl && (
                    <FdImage src={p.avatarUrl} alt={p.displayName} className="v3-f06a-mini-avatar" />
                  )}
                  <div className="v3-f06a-combatant-names">
                    <strong>{p.displayName}</strong>
                    <div className="v3-f06a-status-row">
                      {p.isNpc && <span className="v3-f06a-pill is-neutral">NPC</span>}
                      {p.effectDefeated && (
                        <span
                          className="v3-f06a-pill is-defeat"
                          title="效果败北仅影响本场胜负，不等于整局淘汰"
                        >
                          效果败北
                        </span>
                      )}
                      {p.ineligibleReasonZh && (
                        <span className="v3-f06a-pill is-neutral" title={p.ineligibleReasonZh}>
                          无胜出资格
                        </span>
                      )}
                      {(p.immuneOrNegated ?? []).map((tag) => (
                        <span key={tag} className="v3-f06a-pill is-cyan">
                          {tag}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="v3-f06a-power-box">
                  <span className="v3-f06a-power-box__label">合计</span>
                  <strong className="v3-f06a-power-box__val">
                    {p.effectivePower !== undefined ? p.effectivePower : '—'}
                  </strong>
                </div>
              </div>

              <div className="v3-f06a-power-terms">
                {p.basePower !== undefined ? (
                  <>
                    <span>基础 {p.basePower}</span>
                    {p.terrainBonus !== undefined && <span>地利 +{p.terrainBonus}</span>}
                    {p.totalModifier !== undefined && p.totalModifier !== 0 && (
                      <span className={p.totalModifier > 0 ? 'is-pos' : 'is-neg'}>
                        修正 {p.totalModifier > 0 ? `+${p.totalModifier}` : p.totalModifier}
                      </span>
                    )}
                  </>
                ) : (
                  <span className="v3-f06a-muted">威力明细待结算投影</span>
                )}
              </div>

              <div className="v3-f06a-attack-strip" aria-label={`${p.displayName} 本回合攻击区`}>
                {p.publicAttackCards.map((c) => (
                  <button
                    key={c.instanceId}
                    type="button"
                    className="v3-f06a-card-pill"
                    onClick={() => onInspectCard(c)}
                  >
                    <span>{c.name}</span>
                    {c.power !== undefined && c.power !== '' && (
                      <small>威 {c.currentPower ?? c.power}</small>
                    )}
                  </button>
                ))}
                {p.hiddenCardCount > 0 && (
                  <span className="v3-f06a-hidden-pill">暗置牌背 ×{p.hiddenCardCount}</span>
                )}
                {p.publicAttackCards.length === 0 && p.hiddenCardCount === 0 && (
                  <span className="v3-f06a-muted">暂无公开攻击牌</span>
                )}
              </div>

              {(Boolean(p.rawTokens) || p.residualCards.length > 0) && (
                <div className="v3-f06a-combatant-extras">
                  {Boolean(p.rawTokens) && (
                    <V3SeatPublicTokenStrip
                      rawTokens={p.rawTokens}
                      playerLabel={p.displayName}
                      ownerPlayerId={p.playerId}
                      maxVisible={3}
                    />
                  )}
                  {p.residualCards.map((rc) => (
                    <button
                      key={rc.instanceId}
                      type="button"
                      className="v3-f06a-residual-chip"
                      onClick={() => onInspectCard(rc)}
                    >
                      留场：{rc.name}
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))
        )}
      </div>
    </section>
  );
}
