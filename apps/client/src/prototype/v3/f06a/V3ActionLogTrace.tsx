import { journalLabels, phaseTitle, type JournalCategory } from './battle-journal';
import { memo, useMemo, useState } from 'react';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';
import type {
  F06ABattleSettlementRecord,
  F06ARoundSummaryRecord,
  F06ATraceableLogEntry,
} from './f06a-types';
import { V3InlineSettlementCard } from './V3InlineSettlementCard';

type TraceHandlers = {
  onInspectCard: (card: InspectableCard) => void;
  onTraceLocate: (target: { locationId?: string; playerId?: string }) => void;
};

const JOURNAL_PAGE_SIZE = 80;
const NO_EFFECTS: readonly F06ATraceableLogEntry[] = [];

function relatesTo(entry: F06ATraceableLogEntry, viewer?: string): boolean {
  return !!viewer && (entry.actorPlayerId === viewer || entry.privateOnly === true ||
    entry.targets?.some(target => target.id === viewer) === true ||
    entry.targetPlayerIds?.includes(viewer) === true || entry.participantIds?.includes(viewer) === true);
}

const TraceRow = memo(function TraceRow({ entry, fresh, related, onInspectCard, onTraceLocate }: TraceHandlers & {
  entry: F06ATraceableLogEntry;
  fresh: boolean;
  related: boolean;
}) {
  const phase = phaseTitle(entry.phase);
  const places = entry.locations ?? (entry.locationLabel && entry.locationId
    ? [{id:entry.locationId,label:entry.locationLabel}] : []);
  const hasLinks = entry.sourceCard || entry.affectedCards?.length || places.length || entry.targets?.length;
  return (
    <li
      className={`v3-log-item v3-f06a-log-item ${fresh ? 'fd-vfx-log-new' : ''}`}
      data-log-fresh={fresh ? 'true' : 'false'}
      data-related={related || undefined}
      data-category={entry.category}
      data-f06a-log-id={entry.id}>
      <div className="v3-log-item__body">
        <div className="v3-f06a-log-meta">
          {entry.round !== undefined && <span className="v3-f06a-log-round">R{entry.round}</span>}
          {related && <span className="v3-journal-self">与我有关</span>}
          {phase && <span>{phase}</span>}
          {entry.actorLabel && entry.actorPlayerId && (
            <button type="button" className="v3-log-item__actor"
              aria-label={'定位：' + entry.actorLabel}
              onClick={() => onTraceLocate({playerId:entry.actorPlayerId})}>{entry.actorLabel}</button>
          )}
          {entry.deltaSummary && <span className="v3-f06a-log-delta">{entry.deltaSummary}</span>}
        </div>
        <p className="v3-log-item__summary">{entry.message}</p>
        {hasLinks ? (
          <div className="v3-f06a-log-chips">
            {entry.sourceCard && <button type="button" className="v3-f06a-trace-chip is-card"
              onClick={() => onInspectCard(entry.sourceCard!)}>来源：{entry.sourceCard.name}</button>}
            {entry.affectedCards?.map(card => (
              <button key={card.instanceId} type="button" className="v3-f06a-trace-chip is-card"
                onClick={() => onInspectCard(card)}>涉及：{card.name}</button>
            ))}
            {entry.targets?.map(target => (
              <button key={target.id} type="button" className="v3-f06a-trace-chip"
                onClick={() => onTraceLocate({playerId:target.id})}>对象：{target.label}</button>
            ))}
            {places.map(place => (
              <button key={place.id} type="button" className="v3-f06a-trace-chip is-loc"
                onClick={() => onTraceLocate({locationId:place.id})}>地点：{place.label}</button>
            ))}
          </div>
        ) : null}
      </div>
    </li>
  );
});

/**
 * F06-A A4 & A5: Round Summary Filter + Structured Traceable Action Log.
 * Lives natively inside the existing right-drawer `行动与被动日志` tab (zero extra modal or 3rd tab).
 * - Top bar: Round filter (`全部 / R1 / R2 …`) + collapsible compact Round Summary card.
 * - Battle settlement records rendered inline & expandable on click (repeat inspection).
 * - Traceable log items expose structured provenance chips (actor, public source card, location, delta)
 *   and briefly highlight the referenced battlefield/player on click.
 */
export const V3ActionLogTrace = memo(function V3ActionLogTrace({
  logs,
  viewerPlayerId,
  passiveLogs,
  recentEffects = NO_EFFECTS,
  battleRecords,
  roundSummaries,
  freshLogIds,
  onInspectCard,
  onTraceLocate,
}: {
  viewerPlayerId?: string;
  logs: readonly F06ATraceableLogEntry[];
  recentEffects?: readonly F06ATraceableLogEntry[];
  passiveLogs: readonly F06ATraceableLogEntry[];
  battleRecords: readonly F06ABattleSettlementRecord[];
  roundSummaries: readonly F06ARoundSummaryRecord[];
  freshLogIds: ReadonlySet<string>;
} & TraceHandlers) {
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

  const [mine, setMine] = useState(false);
  const mineOnly = mine && !!viewerPlayerId;
  const filteredBattles = useMemo(() => {
    const records = mineOnly
      ? battleRecords.filter(b => b.participants.some(p => p.playerId === viewerPlayerId))
      : battleRecords;
    if (roundFilter === 'all') return [...records].reverse();
    return records.filter((b) => b.round === roundFilter).reverse();
  }, [battleRecords, roundFilter, mineOnly, viewerPlayerId]);

  const filteredLogs = useMemo(() => {
    const list =
      roundFilter === 'all'
        ? logs
        : logs.filter((l) => l.round === roundFilter);
    // Show the newest receipt first, but never reverse a batch of physical plays.
    const groups: F06ATraceableLogEntry[][] = [];
    for (const row of list) {
      const last=groups[groups.length-1];
      if (row.receiptId && last?.[0]?.receiptId===row.receiptId) last.push(row);
      else groups.push([row]);
    }
    return groups.reverse().flat();
  }, [logs, roundFilter]);

  const [category, setCategory] = useState<JournalCategory | 'all'>('all');
  const accepts = (entry: F06ATraceableLogEntry) =>
    (category === 'all' || category === entry.category) && (!mineOnly || relatesTo(entry, viewerPlayerId));
  const recent = roundFilter === 'all' ? recentEffects.filter(accepts) : [];
  const history = filteredLogs.filter(accepts);
  const passives = passiveLogs.filter(entry => !entry.receiptId && (roundFilter === 'all' || entry.round === roundFilter) && accepts(entry));
  const showBattles = category === 'all' || category === 'battle';

  const [pageLimit, setPageLimit] = useState(JOURNAL_PAGE_SIZE);
  const [recentOpen, setRecentOpen] = useState(false);
  const shownRecent = recentOpen ? recent.slice(-pageLimit) : NO_EFFECTS;
  const shownHistory = history.slice(0, pageLimit - shownRecent.length);
  const shownTotal = shownHistory.length + shownRecent.length;
  const total = history.length + (recentOpen ? recent.length : 0);
  const row = (entry: F06ATraceableLogEntry) => (
    <TraceRow key={entry.id} entry={entry} related={relatesTo(entry, viewerPlayerId)} fresh={freshLogIds.has(entry.id)}
      onInspectCard={onInspectCard} onTraceLocate={onTraceLocate} />
  );
  const selectRound = (round: number | 'all') => {
    setRoundFilter(round);
    setPageLimit(JOURNAL_PAGE_SIZE);
  };

  return (
    <div className="v3-f06a-log-root" aria-label="实时对局行动与被动日志">
      {/* A4: Round Filter + Collapsible Round Summary */}
      <div className="v3-f06a-round-bar" data-f06a-round-bar="true">
        <div className="v3-f06a-round-pills" role="tablist" aria-label="按回合筛选日志">
          <button
            type="button"
            role="tab"
            aria-selected={roundFilter === 'all'}
            className={`v3-f06a-round-pill ${roundFilter === 'all' ? 'is-active' : ''}`}
            onClick={() => selectRound('all')}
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
              onClick={() => selectRound(r)}
            >
              R{r}
            </button>
          ))}
        </div>
        {!mineOnly && activeSummary && (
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

      {viewerPlayerId && (
        <div role="group" aria-label="按关联筛选战报" className="v3-journal-scope">
          {[false,true].map(self => (
            <button type="button" key={String(self)} aria-pressed={mineOnly === self}
              onClick={() => { setMine(self); setPageLimit(JOURNAL_PAGE_SIZE); }}>
              {self ? '与我有关' : '全部'}
            </button>
          ))}
        </div>
      )}
      <div className="v3-journal-filter">
        <span>{roundFilter === 'all' ? '近期战报' : '本回合记录'} · 显示 {shownTotal}/{total} 条</span>
        <select aria-label="按内容筛选战报" value={category}
          onChange={event => {
            setCategory(event.target.value as JournalCategory | 'all');
            setPageLimit(JOURNAL_PAGE_SIZE);
          }}>
          <option value="all">全部内容</option>
          {Object.entries(journalLabels).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      {recent.length > 0 && (
        <details className="v3-journal-recent" open={recentOpen}>
          <summary onClick={event => {
            event.preventDefault();
            setRecentOpen(open => !open);
          }}>近期效果 · {recent.length}</summary>
          {recentOpen && <ol className="v3-right-log__list" aria-label="近期效果记录">{shownRecent.map(row)}</ol>}
        </details>
      )}
      {!mineOnly && summaryOpen && activeSummary && (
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
                    {vc.delta >= 0 ? `+${vc.delta}` : vc.delta} 战果
                  </strong>
                  {vc.sources.length > 0 && <small>{vc.sources.join(' · ')}</small>}
                </div>
              ))}
            </div>
          ) : (
            <div className="v3-f06a-muted">本回合暂无已结算战果变动记录。</div>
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
      {showBattles && filteredBattles.length > 0 && (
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
      {passives.length > 0 && (
        <div className="v3-passive-strip" aria-label="权威被动触发记录">
          <span className="v3-passive-strip__title">被动触发</span>
          {passives.slice(-3).map((entry) => (
            <div key={entry.id} className="v3-passive-strip__item" data-related={relatesTo(entry,viewerPlayerId) || undefined}>
              {entry.message}
            </div>
          ))}
        </div>
      )}

      {history.length > 0 ? (
        <ol className="v3-right-log__list" aria-label="近期行动记录">{shownHistory.map(row)}</ol>
      ) : <p className="v3-f06a-muted">当前筛选下没有行动记录。</p>}
      {shownTotal < total && (
        <button type="button" className="v3-f06a-mini-btn"
          onClick={() => setPageLimit(limit => limit + JOURNAL_PAGE_SIZE)}>
          展开更早记录（{total - shownTotal} 条）
        </button>
      )}
      {pageLimit > JOURNAL_PAGE_SIZE && (
        <button type="button" className="v3-f06a-mini-btn" onClick={() => setPageLimit(JOURNAL_PAGE_SIZE)}>
          收起更早记录
        </button>
      )}
    </div>
  );
});
