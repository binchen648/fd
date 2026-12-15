import { useEffect, useState } from 'react';
import type { RoomDraftProjection } from '@fd/rules/match-room';
import { FdImage } from '../../components/FdImage';
import { resolveEntityImageUrl } from '../../state/fd-asset-registry';
import type { RosterCandidateEntry } from '../v3/sandbox/roster-candidate-pool';

export interface PeripheralLoadingHallPageProps {
  roomName: string;
  roomId: string;
  mapName: string;
  /** Authoritative draft projection while waiting for other humans to finish locking, or null when match is already starting. */
  draft: RoomDraftProjection | null;
  /** Public finalized seats when all 7 seats are locked and match is ready to enter. */
  finalizedSeats?: ReadonlyArray<{
    seat: number;
    playerId: string;
    displayName: string;
    controller: 'human' | 'ai' | 'empty';
    masterId?: string;
    ownServantId?: string;
  }>;
  masters: readonly RosterCandidateEntry[];
  servants: readonly RosterCandidateEntry[];
  viewerPlayerId?: string;
  reduceMotion: boolean;
  animationSpeed: number;
  canEnterNow: boolean;
  onEnterMatch: () => void;
  onLeaveRoom: () => void;
}

function stageLabelZh(stage: 'pick_master' | 'pick_servant' | 'locked'): string {
  if (stage === 'pick_master') return '抽御主中…';
  if (stage === 'pick_servant') return '抽从者中…';
  return '已锁定';
}

/**
 * 7-Seat Waiting & Loading Hall (Authoritative).
 * - While other human players are still drafting, displays real live lock status (`draft.seats`).
 * - Publicly shows locked Masters; strictly hides all 6 opponents' Servants face-down (zero DOM/ARIA/URL leak).
 * - Once all 7 seats are locked (`canEnterNow`), plays a brief loading progress transition into live V3LiveRuntimeTable.
 */
export function PeripheralLoadingHallPage({
  roomName,
  roomId,
  mapName,
  draft,
  finalizedSeats,
  masters,
  servants,
  viewerPlayerId,
  reduceMotion,
  animationSpeed,
  canEnterNow,
  onEnterMatch,
  onLeaveRoom,
}: PeripheralLoadingHallPageProps) {
  const [remainingSec, setRemainingSec] = useState<number>(() =>
    draft ? Math.max(0, Math.ceil((draft.deadlineAt - Date.now()) / 1000)) : 0,
  );
  const [enterProgress, setEnterProgress] = useState<number>(canEnterNow ? (reduceMotion ? 100 : 35) : 0);

  useEffect(() => {
    if (!draft) return undefined;
    const tick = () => setRemainingSec(Math.max(0, Math.ceil((draft.deadlineAt - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [draft]);

  useEffect(() => {
    if (!canEnterNow) return undefined;
    if (reduceMotion || animationSpeed === 0) {
      setEnterProgress(100);
      return undefined;
    }
    const scale = 1 / (animationSpeed || 1);
    const t1 = window.setTimeout(() => setEnterProgress(72), Math.round(350 * scale));
    const t2 = window.setTimeout(() => setEnterProgress(100), Math.round(850 * scale));
    const t3 = window.setTimeout(() => onEnterMatch(), Math.round(1450 * scale));
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [canEnterNow, reduceMotion, animationSpeed, onEnterMatch]);

  const rows = draft
    ? draft.seats.map((s) => {
        const isViewer = s.playerId === viewerPlayerId;
        return {
          seat: s.seat,
          playerId: s.playerId,
          displayName: s.displayName,
          controller: s.controller,
          stage: s.stage,
          masterId: s.lockedMasterId,
          ownServantId: isViewer ? draft.myDraft?.lockedServantId : undefined,
        };
      })
    : (finalizedSeats ?? []).map((s) => ({
        ...s,
        stage: 'locked' as const,
      }));

  const lockedCount = rows.filter((r) => r.stage === 'locked').length;
  const pct = canEnterNow ? enterProgress : Math.round((lockedCount / 7) * 85);

  return (
    <main className="fd-loading-hall" aria-label="七人等待与加载大厅">
      <header className="fd-loading-hall__header">
        <div>
          <span className="fd-peri-badge is-crimson">HOLY GRAIL WAR · 7-SEAT LOADING HALL</span>
          <h1 className="fd-peri-title" style={{ marginTop: 6 }}>
            {roomName}
          </h1>
          <div className="fd-loading-hall__sub">
            房间号：{roomId} · {mapName} · 已锁定 {lockedCount} / 7 席
            {!canEnterNow && draft ? ` · 剩余 ${remainingSec}s（超时自动锁定）` : ''}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button type="button" className="fd-peri-btn is-sm" onClick={onLeaveRoom}>
            返回大厅
          </button>
          {canEnterNow && (
            <button type="button" className="fd-peri-btn is-sm is-primary" onClick={onEnterMatch}>
              ✦ 立即进入战局
            </button>
          )}
        </div>
      </header>

      {/* 7-Seat Lineup: Viewer shows own Master + Servant; Opponents show public Master + strictly face-down Servant */}
      <section className="fd-loading-seats" role="list" aria-label="七席对阵载入状态">
        {rows.map((seat) => {
          const isViewer = seat.playerId === viewerPlayerId;
          const isLocked = seat.stage === 'locked';
          const master = seat.masterId ? masters.find((m) => m.id === seat.masterId) : undefined;
          const ownServant =
            isViewer && seat.ownServantId ? servants.find((s) => s.id === seat.ownServantId) : undefined;

          return (
            <article
              key={seat.seat}
              role="listitem"
              className={`fd-loading-seat ${isViewer ? 'is-viewer' : ''} ${isLocked ? 'is-ready' : ''}`}
              aria-label={
                isViewer
                  ? `P${seat.seat} 本家，御主 ${master?.name ?? '未知'}，从者 ${ownServant?.name ?? '未知'}`
                  : `P${seat.seat} 对手，御主 ${master?.name ?? '选择中'}，从者真名隐藏`
              }
            >
              <div className="fd-loading-seat__top">
                <strong className="fd-loading-seat__title">
                  P{seat.seat} · {seat.displayName}
                </strong>
                <span className={`fd-peri-badge ${isLocked ? 'is-cyan' : ''}`}>
                  {stageLabelZh(seat.stage)}
                </span>
              </div>

              <div className="fd-loading-seat__cards">
                {/* Public Master Card */}
                <div className="fd-loading-card-slot">
                  <div className="fd-loading-card-slot__art">
                    {master ? (
                      <FdImage src={resolveEntityImageUrl('master', master.id)} alt={master.name} />
                    ) : (
                      <span className="fd-loading-card-slot__empty">御主</span>
                    )}
                  </div>
                  <div className="fd-loading-card-slot__label">
                    <span className="fd-loading-card-slot__kicker">御主</span>
                    <strong>{master?.name ?? '抽卡中…'}</strong>
                  </div>
                </div>

                {/* Servant Card: Revealed ONLY for viewer, strictly face-down for opponents */}
                <div className="fd-loading-card-slot">
                  {isViewer && ownServant ? (
                    <>
                      <div className="fd-loading-card-slot__art is-own-servant">
                        <FdImage src={resolveEntityImageUrl('servant', ownServant.id)} alt={ownServant.name} />
                      </div>
                      <div className="fd-loading-card-slot__label">
                        <span className="fd-loading-card-slot__kicker">
                          {ownServant.servantClass ?? '从者'}
                        </span>
                        <strong>{ownServant.name}</strong>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="fd-loading-card-slot__art is-hidden-servant" aria-hidden="true">
                        <div className="fd-loading-mystery-back">
                          <span className="fd-loading-mystery-back__crest">✦</span>
                          <span className="fd-loading-mystery-back__tag">SECRET</span>
                        </div>
                      </div>
                      <div className="fd-loading-card-slot__label">
                        <span className="fd-loading-card-slot__kicker">真名隐藏</span>
                        <strong style={{ color: '#94a3b8' }}>未知从者</strong>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </section>

      {/* Bottom Grail War Progress Bar */}
      <footer className="fd-loading-footer">
        <div className="fd-loading-progress-meta">
          <span className="fd-loading-progress-text">
            {canEnterNow
              ? '✦ 七席集结完毕 · 正在展开冬木战区与权威牌桌…'
              : `✦ 正在等待其他御主完成抽卡（当前 ${lockedCount}/7 已锁定）…`}
          </span>
          <strong className="fd-loading-progress-pct">{pct}%</strong>
        </div>
        <div
          className="fd-loading-progress-track"
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="对局载入进度"
        >
          <div className="fd-loading-progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="fd-loading-privacy-note">
          权威隐私保护：服务端在选人与载入阶段绝不下发对手从者真名与候选池；对手从者仅在牌桌真名解放或公开情报后揭示。
        </div>
      </footer>
    </main>
  );
}
