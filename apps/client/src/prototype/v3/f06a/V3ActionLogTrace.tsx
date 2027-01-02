import { journalLabels, phaseTitle, type JournalCategory } from './battle-journal';
import { memo, useMemo, useState } from 'react';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';
import type {
  F06ABattleSettlementRecord,
  F06ARoundSummaryRecord,
  F06ATraceableLogEntry,
} from './f06a-types';
import { V3InlineSettlementCard } from './V3InlineSettlementCard';

import { normalizeProjectedTokens, resolveResidualFourTuple, tokenValue } from '../f05b/f05b-types';
import './impact-history.css';

type ImpactPlayer = {id:string;label:string;tokens?:unknown};
const cleanupLabels = {
  expire_at_round_end:'回合结束时解除', while_source_active:'来源失效时解除',
  manual:'按能力条件移除', permanent:'持续生效',
};

function CurrentEffects({player,viewer}: {player:ImpactPlayer;viewer?:string}) {
  const visible=normalizeProjectedTokens(player.tokens)?.filter(t=>t.visibility==='public'||player.id===viewer);
  return <details className="v3-impact-now" open>
    <summary>当前状态 · {visible?.length ?? '—'}</summary>
    {visible?.map(t=><div key={t.id} data-tone={t.tone}>
      <strong>{t.labelZh}{tokenValue(t)}</strong>
      <small>{t.cleanup==='expire_at_round_end' && t.expiresAtRound!==undefined
        ? '第 '+t.expiresAtRound+' 回合结束时解除' : cleanupLabels[t.cleanup]}</small>
      {t.summaryZh && <p>{t.summaryZh}</p>}
    </div>)}
    {!visible?.length && <p>{visible?'暂无可见状态':'未提供当前状态'}</p>}
  </details>;
}

function received(entry:F06ATraceableLogEntry,id:string) {
  if (entry.presentationOnly || (entry.type==='automatic_draw' && entry.silent)) return false;
  if (entry.impactIds?.includes(id)) return true;
  if (entry.privateOnly && entry.targets?.some(target=>target.id===id)) return true;
  if (entry.type==='battle_scored'||entry.type==='recon_reward_scored') return entry.actorPlayerId===id;
  if (entry.type==='battle_reason'||entry.type==='battle_resolved'||entry.type==='battle_power')
    return entry.participantIds?.includes(id);
  // Legacy target selection alone does not prove an effect was applied.
  return false;
}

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
  impactPlayers,
  residualCards,
  viewerPlayerId,
  passiveLogs,
  recentEffects = NO_EFFECTS,
  battleRecords,
  roundSummaries,
  freshLogIds,
  onInspectCard,
  onTraceLocate,
}: {
  impactPlayers?: readonly ImpactPlayer[];
  residualCards?: readonly InspectableCard[];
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
  const [subject,setSubject]=useState('');
  const selected=impactPlayers?.find(p=>p.id===subject);
  const boundCards=selected && residualCards?.filter(card=>card.visibility==='公开' &&
    card.residual?.isResidual && card.residual.bindingTarget.kind==='player' &&
    card.residual.bindingTarget.playerId===selected.id);
  const mineOnly = !selected && mine && !!viewerPlayerId;
  const filteredBattles = useMemo(() => {
    if (selected) return [];
    const records = mineOnly
      ? battleRecords.filter(b => b.participants.some(p => p.playerId === viewerPlayerId))
      : battleRecords;
    if (roundFilter === 'all') return [...records].reverse();
    return records.filter((b) => b.round === roundFilter).reverse();
  }, [battleRecords, roundFilter, mineOnly, viewerPlayerId, selected]);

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
  const recent = !selected && roundFilter === 'all' ? recentEffects.filter(accepts) : [];
  const history = filteredLogs.filter(entry=>accepts(entry) && (!selected || received(entry,selected.id) ||
    entry.type==='standard_round_end_resolved' || entry.type==='round_restarted'));
  const boundaries={standard_round_end_resolved:'回合结束 · 本回合限定效果到期',round_restarted:'回合重开 · 原战斗已取消'};
  const passives = passiveLogs.filter(entry => !selected && !entry.receiptId && (roundFilter === 'all' || entry.round === roundFilter) && accepts(entry));
  const showBattles = category === 'all' || category === 'battle';

  const [pageLimit, setPageLimit] = useState(JOURNAL_PAGE_SIZE);
  const [recentOpen, setRecentOpen] = useState(false);
  const shownRecent = recentOpen ? recent.slice(-pageLimit) : NO_EFFECTS;
  const shownHistory = history.slice(0, pageLimit - shownRecent.length);
  const shownTotal = shownHistory.length + shownRecent.length;
  const total = history.length + (recentOpen ? recent.length : 0);
  const row = (entry: F06ATraceableLogEntry) => (
    selected && (entry.type==='standard_round_end_resolved'||entry.type==='round_restarted')
      ? <li key={entry.id} className="v3-impact-boundary">R{entry.round ?? '—'} · {boundaries[entry.type]}</li>
      : <TraceRow key={entry.id} entry={entry} related={relatesTo(entry, viewerPlayerId)} fresh={freshLogIds.has(entry.id)}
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
        {!selected && !mineOnly && activeSummary && (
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

      {!!impactPlayers?.length && <label className="v3-impact-picker">受到的影响
        <select aria-label="查看玩家受到的影响" value={selected?.id ?? ''}
          onChange={e=>{setSubject(e.target.value);setCategory('all');setPageLimit(JOURNAL_PAGE_SIZE);setSummaryOpen(false);}}>
          <option value="">{selected ? '返回常规战报' : '选择玩家查看影响'}</option>
          {impactPlayers.map(p=><option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </label>}
      {selected && <CurrentEffects key={selected.id} player={selected} viewer={viewerPlayerId}/>}
      {!!boundCards?.length && <details className="v3-impact-now" open>
        <summary>当前绑定的残留牌 · {boundCards.length}</summary>
        {boundCards.map(card=>{
          const meta=card.residual!;
          const controller=impactPlayers?.find(p=>p.id===meta.controllerPlayerId);
          const owner=impactPlayers?.find(p=>p.id===meta.ownerPlayerId);
          const cleanup=resolveResidualFourTuple(meta,new Map(),new Map()).cleanupPolicyLabel;
          return <button type="button" className="v3-impact-residual" key={card.instanceId}
            aria-label={'查看'+card.name} onClick={()=>onInspectCard(card)}>
            <strong>《{card.name}》</strong>
            <span>{controller?.label??'—'}控制 · {owner?.label??'—'}持有 · {cleanup}</span>
          </button>;
        })}
      </details>}
      {!selected && viewerPlayerId && (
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
        <span>{selected ? '影响记录 · 最新在前' : roundFilter === 'all' ? '近期战报' : '本回合记录'} · 显示 {shownTotal}/{total} 条</span>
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
