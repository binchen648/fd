import { useMemo, useState } from 'react';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';
import type {
  F06ABattleSettlementRecord,
  F06ARoundSummaryRecord,
  F06ATraceableLogEntry,
} from './f06a-types';
import { V3InlineSettlementCard } from './V3InlineSettlementCard';

/**
 * F06-A A4 & A5: Round Summary Filter + Structured Traceable Action Log.
 * Lives natively inside the existing right-drawer `行动与被动日志` tab (zero extra modal or 3rd tab).
 * - Top bar: Round filter (`全部 / R1 / R2 …`) + collapsible compact Round Summary card.
 * - Battle settlement records rendered inline & expandable on click (repeat inspection).
 * - Traceable log items expose structured provenance chips (actor, public source card, location, delta)
 *   and briefly highlight the referenced battlefield/player on click.
 */
export function V3ActionLogTrace({
  logs,
  passiveLogs,
  battleRecords,
  roundSummaries,
  freshLogIds,
  onInspectCard,
  onTraceLocate,
}: {
  logs: readonly F06ATraceableLogEntry[];
  passiveLogs: readonly F06ATraceableLogEntry[];
  battleRecords: readonly F06ABattleSettlementRecord[];
  roundSummaries: readonly F06ARoundSummaryRecord[];
  freshLogIds: ReadonlySet<string>;
  onInspectCard: (card: InspectableCard) => void;
  onTraceLocate: (target: { locationId?: string; playerId?: string }) => void;
}) {
  const [roundFilter, setRoundFilter] = useState<number | 'all'>('all');
  const [summaryOpen, setSummaryOpen] = useState<boolean>(false);

  const availableRounds = useMemo(
    () => roundSummaries.map((s) => s.round).sort((a, b) => b - a),
    [roundSummaries],
  );

  const activeSummary = useMemo(() => {
    if (roundFilter !== 'all') {
      return roundSummaries.find((s) => s.round === roundFilter) ?? null;
    }
    return roundSummaries[0] ?? null;
  }, [roundFilter, roundSummaries]);

  const filteredBattles = useMemo(() => {
    if (roundFilter === 'all') return [...battleRecords].reverse();
    return battleRecords.filter((b) => b.round === roundFilter).reverse();
  }, [battleRecords, roundFilter]);

  const filteredLogs = useMemo(() => {
    const list =
      roundFilter === 'all'
        ? logs
        : logs.filter((l) => l.round === roundFilter);
    return [...list].reverse();
  }, [logs, roundFilter]);

  return (
    <div className="v3-f06a-log-root" aria-label="实时对局行动、战斗结算与回合总结">
      {/* A4: Round Filter + Collapsible Round Summary */}
      <div className="v3-f06a-round-bar" data-f06a-round-bar="true">
        <div className="v3-f06a-round-pills" role="tablist" aria-label="按回合筛选日志">
          <button
            type="button"
            role="tab"
            aria-selected={roundFilter === 'all'}
            className={`v3-f06a-round-pill ${roundFilter === 'all' ? 'is-active' : ''}`}
            onClick={() => setRoundFilter('all')}
          >
            全部
          </button>
          {availableRounds.map((r) => (
            <button
              key={r}
              type="button"
              role="tab"
              aria-selected={roundFilter === r}
              className={`v3-f06a-round-pill ${roundFilter === r ? 'is-active' : ''}`}
              onClick={() => setRoundFilter(r)}
            >
              R{r}
            </button>
          ))}
        </div>
        {activeSummary && (
          <button
            type="button"
            className="v3-f06a-summary-toggle"
            aria-expanded={summaryOpen}
            onClick={() => setSummaryOpen((v) => !v)}
          >
            R{activeSummary.round} 总结 {summaryOpen ? '▴' : '▾'}
          </button>
        )}
      </div>

      {summaryOpen && activeSummary && (
        <section
          className="v3-f06a-round-summary"
          aria-label={`第 ${activeSummary.round} 回合总结`}
          data-f06a-round-summary={activeSummary.round}
        >
          <div className="v3-f06a-round-summary__head">
            <strong>第 {activeSummary.round} 回合简要总结</strong>
            <span>战斗 {activeSummary.battles.length} 场</span>
          </div>
          {activeSummary.vpChanges.length > 0 ? (
            <div className="v3-f06a-round-summary__vp">
              {activeSummary.vpChanges.map((vc) => (
                <div key={vc.playerId} className="v3-f06a-round-summary__row">
                  <span>{vc.displayName}</span>
                  <strong className={vc.delta >= 0 ? 'is-pos' : 'is-neg'}>
                    {vc.delta >= 0 ? `+${vc.delta}` : vc.delta} VP
                  </strong>
                  {vc.sources.length > 0 && <small>{vc.sources.join(' · ')}</small>}
                </div>
              ))}
            </div>
          ) : (
            <div className="v3-f06a-muted">本回合暂无已结算 VP 变动记录。</div>
          )}
          {activeSummary.eliminations.length > 0 && (
            <div className="v3-f06a-round-summary__elim">
              {activeSummary.eliminations.map((el) => (
                <span key={el.playerId} className="v3-f06a-pill is-defeat">
                  淘汰：{el.displayName}（{el.reasonZh}）
                </span>
              ))}
            </div>
          )}
        </section>
      )}

      {/* A3: Authoritative Battle Settlement Records (Expandable inline) */}
      {filteredBattles.length > 0 && (
        <div className="v3-f06a-settle-group" aria-label="已结算战斗记录">
          {filteredBattles.map((rec) => (
            <V3InlineSettlementCard
              key={rec.id}
              record={rec}
              onInspectCard={onInspectCard}
              onLocateBattlefield={(locationId) => onTraceLocate({ locationId })}
            />
          ))}
        </div>
      )}

      {/* Passive trigger strip */}
      {passiveLogs.length > 0 && (
        <div className="v3-passive-strip" aria-label="权威被动触发记录">
          <span className="v3-passive-strip__title">⚡ Runtime 自动被动触发</span>
          {passiveLogs.slice(-3).map((entry) => (
            <div key={entry.id} className="v3-passive-strip__item">
              {entry.message}
            </div>
          ))}
        </div>
      )}

      {/* A5: Structured Traceable Action Log */}
      <ol className="v3-right-log__list">
        {filteredLogs.map((entry) => {
          const isTraceable = Boolean(
            entry.sourceCard || entry.locationId || entry.actorPlayerId || entry.targetPlayerIds?.length,
          );
          return (
            <li
              key={entry.id}
              className={`v3-log-item v3-f06a-log-item ${freshLogIds.has(entry.id) ? 'fd-vfx-log-new' : ''} ${isTraceable ? 'is-traceable' : ''}`}
              data-log-fresh={freshLogIds.has(entry.id) ? 'true' : 'false'}
              data-f06a-log-id={entry.id}
              onClick={() => {
                if (entry.locationId) {
                  onTraceLocate({ locationId: entry.locationId });
                } else if (entry.targetPlayerIds?.[0]) {
                  onTraceLocate({ playerId: entry.targetPlayerIds[0] });
                } else if (entry.actorPlayerId) {
                  onTraceLocate({ playerId: entry.actorPlayerId });
                }
              }}
            >
              <div className="v3-log-item__body">
                <div className="v3-f06a-log-meta">
                  {entry.round !== undefined && (
                    <span className="v3-f06a-log-round">R{entry.round}</span>
                  )}
                  <span className="v3-log-item__actor">{entry.actorLabel ?? entry.type}</span>
                  {entry.deltaSummary && (
                    <span className="v3-f06a-log-delta">{entry.deltaSummary}</span>
                  )}
                </div>
                <p className="v3-log-item__summary">{entry.message}</p>
                {(entry.sourceCard || entry.locationLabel) && (
                  <div className="v3-f06a-log-chips">
                    {entry.sourceCard && (
                      <button
                        type="button"
                        className="v3-f06a-trace-chip is-card"
                        onClick={(e) => {
                          e.stopPropagation();
                          onInspectCard(entry.sourceCard!);
                        }}
                      >
                        来源：{entry.sourceCard.name}
                      </button>
                    )}
                    {entry.locationLabel && entry.locationId && (
                      <button
                        type="button"
                        className="v3-f06a-trace-chip is-loc"
                        onClick={(e) => {
                          e.stopPropagation();
                          onTraceLocate({ locationId: entry.locationId });
                        }}
                      >
                        地点：{entry.locationLabel}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
