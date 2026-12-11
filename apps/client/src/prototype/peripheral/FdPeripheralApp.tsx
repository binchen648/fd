import { useEffect, useMemo, useRef, useState } from 'react';
import { FdImage } from '../../components/FdImage';
import { resolveCardImageUrl, resolveEntityImageUrl } from '../../state/fd-asset-registry';
import { createRemoteRoom, joinRemoteRoom } from '../../state/match-room-client';
import { V3LiveRuntimeTable } from '../v3/V3LiveRuntimeTable';
import {
  loadCompiledCandidatePool,
  validateSevenSeatRoster,
  type RosterCandidateEntry,
  type SeatRosterAssignment,
} from '../v3/sandbox/roster-candidate-pool';
import { PeripheralPhaserStage } from './PeripheralPhaserStage';
import { PeripheralCodexPage } from './PeripheralCodexPage';
import { PeripheralSettingsPage } from './PeripheralSettingsPage';
import {
  loadPeripheralSettings,
  resolvePublicAssetUrl,
  savePeripheralSettings,
  type PeripheralGlobalErrorKind,
  type PeripheralRoute,
  type PeripheralSettings,
} from './peripheral-store';
import './peripheral-ui.css';

interface LocalRoomDescriptor {
  roomId: string;
  name: string;
  mode: 'local_7p' | 'remote_7p';
  mapName: string;
  hostName: string;
  status: 'preparing' | 'playing';
  seats: SeatRosterAssignment[];
  readySeats: number[];
}

function createInitialLocalSeats(
  masters: readonly RosterCandidateEntry[],
  servants: readonly RosterCandidateEntry[],
): SeatRosterAssignment[] {
  return Array.from({ length: 7 }, (_, i) => ({
    seat: i + 1,
    masterId: masters[i]?.id ?? '',
    servantId: servants[i]?.id ?? '',
  }));
}

/**
 * FD Peripheral UI (`?prototype=peripheral-ui`)
 * Complete P1–P8 Web Game Peripheral Shell powered by Phaser 4 Atmospheric Stage + React HUD.
 * Flows seamlessly into real 7-player `V3LiveRuntimeTable` without modifying Runtime/Rules.
 */
export function FdPeripheralApp() {
  const compiled = useMemo(() => loadCompiledCandidatePool(), []);
  const [settings, setSettings] = useState<PeripheralSettings>(() => loadPeripheralSettings());
  const [route, setRoute] = useState<PeripheralRoute>('menu');
  const [previousRoute, setPreviousRoute] = useState<PeripheralRoute>('menu');
  const [transitioning, setTransitioning] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState<string | null>(null);

  // Lobby & Room Prep State (Local 7P + real Remote Create/Join API)
  const [lobbyMode, setLobbyMode] = useState<'local_7p' | 'remote_7p'>('local_7p');
  const [remoteServerUrl, setRemoteServerUrl] = useState('http://127.0.0.1:8787');
  const [playerNickname, setPlayerNickname] = useState('御主一号');
  const [joinRoomCode, setJoinRoomCode] = useState('');
  const [lobbyNotice, setLobbyNotice] = useState<string | null>(null);

  const [activeRoom, setActiveRoom] = useState<LocalRoomDescriptor>(() => ({
    roomId: 'FD-LOCAL-01',
    name: '冬木市 · 本地七人圣杯战',
    mode: 'local_7p',
    mapName: '冬木标准战区（魔术工房 / 深山町 / 新都 / 侦察）',
    hostName: '御主一号',
    status: 'preparing',
    seats: createInitialLocalSeats(compiled.masters, compiled.servants),
    readySeats: [1, 2, 3, 4, 5, 6, 7],
  }));

  // P4 Character Select State
  const [editingSeat, setEditingSeat] = useState<number>(1);
  const [pickerTab, setPickerTab] = useState<'master' | 'servant'>('servant');
  const [pickerSearch, setPickerSearch] = useState('');
  const [focusedEntryId, setFocusedEntryId] = useState<string>(
    compiled.servants[0]?.id ?? compiled.masters[0]?.id ?? '',
  );

  // P5 Contract Ritual State
  const [contractPhase, setContractPhase] = useState<'idle' | 'summoning' | 'linked' | 'complete'>('idle');
  const contractTimersRef = useRef<number[]>([]);

  // P8 Global Error & Confirm Modals
  const [globalError, setGlobalError] = useState<PeripheralGlobalErrorKind>(null);
  const [confirmModal, setConfirmModal] = useState<{
    title: string;
    message: string;
    confirmLabel: string;
    onConfirm: () => void;
  } | null>(null);

  useEffect(() => {
    savePeripheralSettings(settings);
  }, [settings]);

  useEffect(() => {
    return () => {
      for (const tid of contractTimersRef.current) window.clearTimeout(tid);
      contractTimersRef.current = [];
    };
  }, []);

  const navigate = (next: PeripheralRoute) => {
    if (next === route) return;
    setPreviousRoute(route);
    if (settings.reduceMotion) {
      setRoute(next);
      return;
    }
    setTransitioning(true);
    window.setTimeout(() => {
      setRoute(next);
      window.setTimeout(() => setTransitioning(false), 160);
    }, 140);
  };

  // Start P5 Contract Ritual choreography -> live V3LiveRuntimeTable
  const startContractRitual = () => {
    for (const tid of contractTimersRef.current) window.clearTimeout(tid);
    contractTimersRef.current = [];
    setContractPhase('summoning');
    navigate('contract');

    const scale = settings.reduceMotion ? 0.25 : 1 / (settings.animationSpeed || 1);
    const t1 = window.setTimeout(() => setContractPhase('linked'), Math.round(900 * scale));
    const t2 = window.setTimeout(() => setContractPhase('complete'), Math.round(1900 * scale));
    const t3 = window.setTimeout(() => {
      setActiveRoom((r) => ({ ...r, status: 'playing' }));
      setRoute('playing');
    }, Math.round(3000 * scale));
    contractTimersRef.current = [t1, t2, t3];
  };

  const skipContractToMatch = () => {
    for (const tid of contractTimersRef.current) window.clearTimeout(tid);
    contractTimersRef.current = [];
    setContractPhase('complete');
    setActiveRoom((r) => ({ ...r, status: 'playing' }));
    setRoute('playing');
  };

  // Real Remote Create / Join handlers (honest error classification on failure)
  const handleCreateRoom = async () => {
    setLobbyNotice(null);
    if (lobbyMode === 'local_7p') {
      const code = `FD-LOCAL-${String(Math.floor(10 + Math.random() * 89))}`;
      setActiveRoom({
        roomId: code,
        name: `${playerNickname || '御主'} 的七人圣杯战`,
        mode: 'local_7p',
        mapName: '冬木标准战区',
        hostName: playerNickname || '御主一号',
        status: 'preparing',
        seats: createInitialLocalSeats(compiled.masters, compiled.servants),
        readySeats: [1, 2, 3, 4, 5, 6, 7],
      });
      navigate('room_prep');
      return;
    }

    setLoadingLabel('正在连接远端房间服务器并创建七人房间…');
    try {
      const res = await createRemoteRoom(remoteServerUrl, {
        displayName: playerNickname || '房主',
        startingServantIds: activeRoom.seats.map((s) => s.servantId).filter(Boolean),
      } as never);
      setLoadingLabel(null);
      setActiveRoom((prev) => ({
        ...prev,
        roomId: res.roomId,
        mode: 'remote_7p',
        hostName: playerNickname || '房主',
      }));
      setLobbyNotice(`远端房间已创建：${res.roomId}`);
      navigate('room_prep');
    } catch {
      setLoadingLabel(null);
      setGlobalError('disconnected');
    }
  };

  const handleJoinRemoteByCode = async () => {
    const code = joinRoomCode.trim();
    if (!code) {
      setLobbyNotice('请输入房间号。');
      return;
    }
    if (code.toUpperCase() === activeRoom.roomId.toUpperCase()) {
      navigate('room_prep');
      return;
    }
    if (lobbyMode === 'local_7p') {
      setGlobalError('room_not_found');
      return;
    }
    setLoadingLabel(`正在加入远端房间 ${code}…`);
    try {
      await joinRemoteRoom(remoteServerUrl, code, {
        clientId: `client-${Math.random().toString(36).slice(2, 8)}`,
        displayName: playerNickname || '玩家',
        role: 'player',
      });
      setLoadingLabel(null);
      setActiveRoom((prev) => ({ ...prev, roomId: code, mode: 'remote_7p' }));
      navigate('room_prep');
    } catch (err) {
      setLoadingLabel(null);
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('full')) setGlobalError('room_full');
      else if (msg.includes('not found') || msg.includes('404')) setGlobalError('room_not_found');
      else setGlobalError('disconnected');
    }
  };

  const compiledIdSet = useMemo(
    () => new Set([...compiled.masters.map((m) => m.id), ...compiled.servants.map((s) => s.id)]),
    [compiled],
  );
  const rosterValidation = useMemo(
    () => validateSevenSeatRoster(activeRoom.seats, compiledIdSet),
    [activeRoom.seats, compiledIdSet],
  );

  const seat1 = activeRoom.seats[0];
  const seat1Master = compiled.masters.find((m) => m.id === seat1?.masterId) ?? compiled.masters[0];
  const seat1Servant = compiled.servants.find((s) => s.id === seat1?.servantId) ?? compiled.servants[0];

  // Enter live V3LiveRuntimeTable cleanly when playing!
  if (route === 'playing') {
    return (
      <div style={{ position: 'relative', width: '100vw', height: '100vh' }}>
        <div
          style={{
            position: 'fixed',
            top: 4,
            right: 12,
            zIndex: 120,
            display: 'flex',
            gap: 6,
          }}
        >
          <button
            type="button"
            className="fd-peri-btn is-sm"
            onClick={() =>
              setConfirmModal({
                title: '返回联机大厅',
                message: '确定离开当前对局并返回外围联机大厅吗？',
                confirmLabel: '返回大厅',
                onConfirm: () => {
                  setConfirmModal(null);
                  setRoute('lobby');
                },
              })
            }
          >
            返回大厅
          </button>
        </div>
        <V3LiveRuntimeTable
          initialStartingServantIds={activeRoom.seats.map((s) => s.servantId)}
          sandboxMode
        />
        {confirmModal && (
          <div className="fd-peri-modal-backdrop" role="dialog" aria-modal="true">
            <div className="fd-peri-modal" style={{ width: 'min(420px, 90vw)' }}>
              <h2 style={{ margin: 0, color: '#f4d892' }}>{confirmModal.title}</h2>
              <p style={{ margin: 0, fontSize: 13.5, color: '#e2e8f0' }}>{confirmModal.message}</p>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="fd-peri-btn is-sm" onClick={() => setConfirmModal(null)}>
                  取消
                </button>
                <button
                  type="button"
                  className="fd-peri-btn is-sm is-danger"
                  onClick={confirmModal.onConfirm}
                >
                  {confirmModal.confirmLabel}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  const fallbackBgUrl = resolvePublicAssetUrl(
    route === 'menu' ? '/assets/fd/peripheral/main-menu-bg.jpg' : '/assets/fd/peripheral/lobby-hall-bg.jpg',
  );

  const renderSidebar = () => (
    <aside className="fd-peri-sidebar" aria-label="外围导航栏">
      <div>
        <div className="fd-peri-sidebar__brand">
          <h2 className="fd-peri-sidebar__brand-title">Fate Domination</h2>
          <div className="fd-peri-sidebar__brand-sub">圣杯战争 · CARD GAME</div>
        </div>
        <nav className="fd-peri-sidebar__nav">
          <button
            type="button"
            className={`fd-peri-nav-item ${route === 'lobby' || route === 'room_prep' || route === 'character_select' ? 'is-active' : ''}`}
            onClick={() => navigate('lobby')}
          >
            ⚔ 联机大厅
          </button>
          <button
            type="button"
            className={`fd-peri-nav-item ${route === 'codex' ? 'is-active' : ''}`}
            onClick={() => navigate('codex')}
          >
            📖 卡牌图鉴
          </button>
          <button
            type="button"
            className={`fd-peri-nav-item ${route === 'settings' ? 'is-active' : ''}`}
            onClick={() => navigate('settings')}
          >
            ⚙ 系统设置
          </button>
        </nav>
      </div>
      <button
        type="button"
        className="fd-peri-nav-item"
        onClick={() => navigate('menu')}
      >
        ↩ 返回主菜单
      </button>
    </aside>
  );

  const pickerPool = pickerTab === 'master' ? compiled.masters : compiled.servants;
  const filteredPickerPool = pickerPool.filter((entry) => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return true;
    return entry.name.toLowerCase().includes(q) || entry.id.toLowerCase().includes(q);
  });
  const focusedEntry =
    pickerPool.find((e) => e.id === focusedEntryId) ?? filteredPickerPool[0] ?? pickerPool[0];
  const currentSeatAssignment = activeRoom.seats.find((s) => s.seat === editingSeat);
  const takenIdsByOtherSeats = new Set(
    activeRoom.seats
      .filter((s) => s.seat !== editingSeat)
      .map((s) => (pickerTab === 'master' ? s.masterId : s.servantId))
      .filter(Boolean),
  );

  return (
    <div
      className={`fd-peri-shell ${settings.highContrastText ? 'is-high-contrast' : ''}`}
      data-peripheral-ui="true"
      data-peripheral-route={route}
    >
      <div className="fd-peri-fallback-bg" style={{ backgroundImage: `url("${fallbackBgUrl}")` }} />
      <PeripheralPhaserStage
        route={route}
        reduceMotion={settings.reduceMotion}
        animationSpeed={settings.animationSpeed}
        contractPhase={contractPhase}
      />
      <div className="fd-peri-vignette" />

      <div className="fd-peri-hud">
        {/* P1: Main Menu */}
        {route === 'menu' && (
          <>
            <main className="fd-peri-menu" aria-label="主菜单">
              <div className="fd-peri-menu-right">
                <div className="fd-peri-logo">
                  <svg className="fd-peri-logo__crest" viewBox="0 0 48 60" fill="none" aria-hidden="true">
                    <path d="M24 2L28 22H44L28 27L24 58L20 27L4 22H20L24 2Z" fill="url(#fdCrossGrad)" />
                    <defs>
                      <linearGradient id="fdCrossGrad" x1="24" y1="2" x2="24" y2="58" gradientUnits="userSpaceOnUse">
                        <stop stopColor="#FFF7D6" />
                        <stop offset="0.55" stopColor="#E4BA60" />
                        <stop offset="1" stopColor="#9C6B21" />
                      </linearGradient>
                    </defs>
                  </svg>
                  <span className="fd-peri-logo__top">FATE</span>
                  <h1 className="fd-peri-logo__main">DOMINATION</h1>
                  <span className="fd-peri-logo__sub">—— 圣杯战争 · 卡牌对战 ——</span>
                </div>

                <nav className="fd-peri-menu-nav" aria-label="主菜单核心入口">
                  <button
                    type="button"
                    className="fd-peri-btn is-primary"
                    onClick={() => navigate('lobby')}
                  >
                    ⚔ 开始游戏
                  </button>
                  <button
                    type="button"
                    className="fd-peri-btn"
                    onClick={() => navigate('codex')}
                  >
                    📖 查看图鉴
                  </button>
                  <button
                    type="button"
                    className="fd-peri-btn"
                    onClick={() => navigate('settings')}
                  >
                    ⚙ 设置
                  </button>
                  <button
                    type="button"
                    className="fd-peri-btn"
                    onClick={() =>
                      setConfirmModal({
                        title: '退出游戏',
                        message: '确定退出当前外围界面并返回默认入口吗？',
                        confirmLabel: '确认退出',
                        onConfirm: () => {
                          setConfirmModal(null);
                          if (typeof window !== 'undefined') {
                            window.location.href = resolvePublicAssetUrl('/');
                          }
                        },
                      })
                    }
                  >
                    ⏻ 退出游戏
                  </button>
                </nav>
              </div>
            </main>
            <footer className="fd-peri-menu-footer">
              <span>FD Build v1.0 · Phaser 4 + A-Track Runtime</span>
              <span className="fd-peri-conn-pill">
                <span className="fd-peri-conn-dot" />
                本地真机引擎就绪 · 远端联机可连接
              </span>
            </footer>
          </>
        )}

        {/* P2: Lobby */}
        {route === 'lobby' && (
          <div className="fd-peri-hall-layout">
            {renderSidebar()}
            <main className="fd-peri-main" aria-label="联机大厅">
              <div className="fd-peri-header">
                <h1 className="fd-peri-title">✦ 房间大厅 ✦</h1>
                <span className="fd-peri-conn-pill">
                  <span className={`fd-peri-conn-dot ${lobbyMode === 'remote_7p' ? 'is-warn' : ''}`} />
                  {lobbyMode === 'local_7p' ? '本地七人真机模式' : `远端联机 (${remoteServerUrl})`}
                </span>
              </div>

              <div className="fd-peri-panel fd-peri-toolbar">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  <select
                    className="fd-peri-select"
                    aria-label="对局模式"
                    value={lobbyMode}
                    onChange={(e) => setLobbyMode(e.target.value as 'local_7p' | 'remote_7p')}
                  >
                    <option value="local_7p">圣杯战争（本地七人真机）</option>
                    <option value="remote_7p">圣杯战争（远端联机服务器）</option>
                  </select>
                  <input
                    type="text"
                    className="fd-peri-input"
                    aria-label="玩家昵称"
                    value={playerNickname}
                    onChange={(e) => setPlayerNickname(e.target.value)}
                    placeholder="御主昵称"
                    style={{ width: 130 }}
                  />
                  {lobbyMode === 'remote_7p' && (
                    <input
                      type="text"
                      className="fd-peri-input"
                      aria-label="远端服务器地址"
                      value={remoteServerUrl}
                      onChange={(e) => setRemoteServerUrl(e.target.value)}
                      style={{ width: 190 }}
                    />
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                  <input
                    type="text"
                    className="fd-peri-input"
                    aria-label="输入房间号加入"
                    placeholder="输入房间号加入…"
                    value={joinRoomCode}
                    onChange={(e) => setJoinRoomCode(e.target.value)}
                    style={{ width: 150 }}
                  />
                  <button type="button" className="fd-peri-btn is-sm" onClick={handleJoinRemoteByCode}>
                    加入房间
                  </button>
                  <button type="button" className="fd-peri-btn is-sm is-primary" onClick={handleCreateRoom}>
                    + 创建房间
                  </button>
                </div>
              </div>

              {lobbyNotice && <div className="fd-peri-notice">{lobbyNotice}</div>}

              <div className="fd-peri-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <table className="fd-peri-room-table" aria-label="可用房间列表">
                  <thead>
                    <tr>
                      <th>房间名 / 房间号</th>
                      <th>模式与地图</th>
                      <th>房主</th>
                      <th>人数</th>
                      <th>状态</th>
                      <th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>
                        <strong>{activeRoom.name}</strong>
                        <div style={{ fontSize: 11, color: '#94a3b8' }}>{activeRoom.roomId}</div>
                      </td>
                      <td>标准七人战 · 冬木战区</td>
                      <td>{activeRoom.hostName}</td>
                      <td>7 / 7</td>
                      <td>
                        <span className="fd-peri-badge is-cyan">
                          {activeRoom.status === 'playing' ? '对局中' : '准备中'}
                        </span>
                      </td>
                      <td>
                        <button
                          type="button"
                          className="fd-peri-btn is-sm is-primary"
                          onClick={() => navigate('room_prep')}
                        >
                          进入房间
                        </button>
                      </td>
                    </tr>
                  </tbody>
                </table>
                <div style={{ fontSize: 11.5, color: 'rgba(203, 213, 225, 0.72)' }}>
                  注：远端服务器当前支持真实 <code>POST /rooms</code> 创建与 <code>POST /rooms/:id/join</code> 按房间号加入；公共房间目录 <code>GET /rooms</code> 尚待后端补充，不展示虚假在线房间。
                </div>
              </div>
            </main>
          </div>
        )}

        {/* P3: Room Preparation (7 Seats) */}
        {route === 'room_prep' && (
          <div className="fd-peri-hall-layout">
            {renderSidebar()}
            <main className="fd-peri-main" aria-label="房间准备界面">
              <div className="fd-peri-header">
                <div>
                  <h1 className="fd-peri-title">{activeRoom.name}</h1>
                  <span style={{ fontSize: 12, color: '#cbd5e1' }}>
                    房间号：{activeRoom.roomId} · 房主：{activeRoom.hostName} · {activeRoom.mapName}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="fd-peri-btn is-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(activeRoom.roomId).catch(() => {});
                      setLobbyNotice(`已复制邀请房间号：${activeRoom.roomId}`);
                    }}
                  >
                    复制邀请码
                  </button>
                  <button
                    type="button"
                    className="fd-peri-btn is-sm is-danger"
                    onClick={() =>
                      setConfirmModal({
                        title: '退出当前房间',
                        message: `确定退出房间 ${activeRoom.roomId} 并返回大厅吗？`,
                        confirmLabel: '确认退出',
                        onConfirm: () => {
                          setConfirmModal(null);
                          navigate('lobby');
                        },
                      })
                    }
                  >
                    退出房间
                  </button>
                </div>
              </div>

              {lobbyNotice && <div className="fd-peri-notice">{lobbyNotice}</div>}

              <div className="fd-peri-panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div className="fd-peri-toolbar">
                  <strong style={{ color: '#f4d892' }}>
                    七人圣杯战争席位（点击任意席位进入御主/从者选择）
                  </strong>
                  <button
                    type="button"
                    className="fd-peri-btn is-sm"
                    onClick={() =>
                      setActiveRoom((prev) => ({
                        ...prev,
                        seats: createInitialLocalSeats(compiled.masters, compiled.servants),
                        readySeats: [1, 2, 3, 4, 5, 6, 7],
                      }))
                    }
                  >
                    一键填入默认 7 席
                  </button>
                </div>

                <div className="fd-peri-seats-grid" role="list" aria-label="七人房间席位">
                  {activeRoom.seats.map((seat) => {
                    const m = compiled.masters.find((x) => x.id === seat.masterId);
                    const s = compiled.servants.find((x) => x.id === seat.servantId);
                    const isReady = activeRoom.readySeats.includes(seat.seat);
                    return (
                      <div
                        key={seat.seat}
                        role="listitem"
                        className={`fd-peri-seat-card ${isReady ? 'is-ready' : ''} ${editingSeat === seat.seat ? 'is-selected' : ''}`}
                        onClick={() => {
                          setEditingSeat(seat.seat);
                          setFocusedEntryId(seat.servantId || compiled.servants[0]?.id || '');
                          setPickerTab('servant');
                          navigate('character_select');
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong>P{seat.seat} {seat.seat === 1 ? '（房主）' : ''}</strong>
                          <span className={`fd-peri-badge ${isReady ? 'is-cyan' : ''}`}>
                            {isReady ? '已准备' : '等待中'}
                          </span>
                        </div>
                        <div className="fd-peri-seat-thumbs">
                          <div className="fd-peri-seat-thumb">
                            {m ? <FdImage src={resolveEntityImageUrl('master', m.id)} alt={m.name} /> : '未选御主'}
                          </div>
                          <div className="fd-peri-seat-thumb">
                            {s ? <FdImage src={resolveEntityImageUrl('servant', s.id)} alt={s.name} /> : '未选从者'}
                          </div>
                        </div>
                        <div style={{ fontSize: 11.5, color: '#e2e8f0' }}>
                          <div>御主：{m?.name ?? '未选择'}</div>
                          <div>从者：{s?.name ?? '未选择'}</div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="fd-peri-toolbar" style={{ paddingTop: 6 }}>
                  <span style={{ fontSize: 12.5, color: rosterValidation.valid ? '#86efac' : '#fca5a5' }}>
                    {rosterValidation.valid
                      ? '✦ 七席御主与从者配置均已合法且无重复，可缔结主从契约开局。'
                      : `配置未完成：${rosterValidation.errors[0]}`}
                  </span>
                  <button
                    type="button"
                    className="fd-peri-btn is-primary"
                    disabled={!rosterValidation.valid}
                    onClick={startContractRitual}
                  >
                    ✦ 缔结契约并开始游戏
                  </button>
                </div>
              </div>
            </main>
          </div>
        )}

        {/* P4: Master & Servant Selection */}
        {route === 'character_select' && (
          <div className="fd-peri-hall-layout">
            {renderSidebar()}
            <main className="fd-peri-main" aria-label="御主与从者选择">
              <div className="fd-peri-header">
                <div>
                  <h1 className="fd-peri-title">P{editingSeat} 席位 · 御主与从者选择</h1>
                  <span style={{ fontSize: 12, color: '#cbd5e1' }}>
                    真实编译池：{compiled.masters.length} 名御主 / {compiled.servants.length} 名从者（所有技能与宝具均来自正式卡面）
                  </span>
                </div>
                <button type="button" className="fd-peri-btn is-sm" onClick={() => navigate('room_prep')}>
                  返回房间准备
                </button>
              </div>

              <div className="fd-peri-select-grid">
                {/* Left: Large Character Portrait + Real Skills */}
                <section className="fd-peri-panel fd-peri-hero-showcase" aria-label="选中角色详情">
                  {focusedEntry && (
                    <>
                      <div className="fd-peri-hero-art-box">
                        <FdImage
                          src={resolveEntityImageUrl(focusedEntry.kind, focusedEntry.id)}
                          alt={focusedEntry.name}
                        />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <h2 style={{ margin: 0, fontSize: 20, color: '#f5dfb0' }}>{focusedEntry.name}</h2>
                        <span className="fd-peri-badge is-cyan">
                          {focusedEntry.kind === 'master' ? '御主' : (focusedEntry.servantClass ?? '从者')}
                        </span>
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto', maxHeight: 170 }}>
                        {focusedEntry.cards.slice(0, 4).map((c) => (
                          <div
                            key={c.id}
                            style={{
                              display: 'flex',
                              gap: 8,
                              alignItems: 'center',
                              padding: '6px 8px',
                              borderRadius: 6,
                              background: 'rgba(6,10,20,0.78)',
                              border: '1px solid rgba(212,175,55,0.22)',
                            }}
                          >
                            <FdImage
                              src={resolveCardImageUrl({ definitionId: c.id, cardType: c.cardType })}
                              alt={c.name}
                              style={{ width: 34, height: 46, objectFit: 'cover', borderRadius: 3, flexShrink: 0 }}
                            />
                            <div style={{ minWidth: 0 }}>
                              <strong style={{ fontSize: 12, color: '#fef3c7' }}>{c.name}</strong>
                              <div
                                style={{
                                  fontSize: 11,
                                  color: '#cbd5e1',
                                  display: '-webkit-box',
                                  WebkitLineClamp: 2,
                                  WebkitBoxOrient: 'vertical',
                                  overflow: 'hidden',
                                }}
                              >
                                {c.printedText}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                      <div style={{ display: 'flex', gap: 10, marginTop: 'auto' }}>
                        <button
                          type="button"
                          className="fd-peri-btn is-sm is-primary"
                          disabled={takenIdsByOtherSeats.has(focusedEntry.id)}
                          onClick={() => {
                            setActiveRoom((prev) => ({
                              ...prev,
                              seats: prev.seats.map((s) =>
                                s.seat === editingSeat
                                  ? pickerTab === 'master'
                                    ? { ...s, masterId: focusedEntry.id }
                                    : { ...s, servantId: focusedEntry.id }
                                  : s,
                              ),
                            }));
                            setLobbyNotice(`P${editingSeat} 已确认选择：${focusedEntry.name}`);
                          }}
                        >
                          {takenIdsByOtherSeats.has(focusedEntry.id) ? '已被其他席位占用' : `确认选择 ${focusedEntry.name}`}
                        </button>
                      </div>
                    </>
                  )}
                </section>

                {/* Right: Filter, Search & Roster Grid */}
                <section className="fd-peri-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div className="fd-peri-toolbar">
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className={`fd-peri-btn is-sm ${pickerTab === 'master' ? 'is-primary' : ''}`}
                        onClick={() => {
                          setPickerTab('master');
                          setFocusedEntryId(currentSeatAssignment?.masterId || compiled.masters[0]?.id || '');
                        }}
                      >
                        御主 ({compiled.masters.length})
                      </button>
                      <button
                        type="button"
                        className={`fd-peri-btn is-sm ${pickerTab === 'servant' ? 'is-primary' : ''}`}
                        onClick={() => {
                          setPickerTab('servant');
                          setFocusedEntryId(currentSeatAssignment?.servantId || compiled.servants[0]?.id || '');
                        }}
                      >
                        从者 ({compiled.servants.length})
                      </button>
                    </div>
                    <input
                      type="search"
                      className="fd-peri-input"
                      aria-label="搜索御主或从者"
                      placeholder="搜索名称…"
                      value={pickerSearch}
                      onChange={(e) => setPickerSearch(e.target.value)}
                    />
                  </div>

                  <div className="fd-peri-roster-cards" role="list" aria-label="可选角色列表">
                    {filteredPickerPool.map((entry) => {
                      const isCurrent =
                        (pickerTab === 'master'
                          ? currentSeatAssignment?.masterId
                          : currentSeatAssignment?.servantId) === entry.id;
                      const isTaken = takenIdsByOtherSeats.has(entry.id);
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          role="listitem"
                          className={`fd-peri-roster-tile ${focusedEntry?.id === entry.id || isCurrent ? 'is-active' : ''} ${isTaken ? 'is-taken' : ''}`}
                          onClick={() => setFocusedEntryId(entry.id)}
                        >
                          <FdImage src={resolveEntityImageUrl(entry.kind, entry.id)} alt={entry.name} />
                          <span className="fd-peri-roster-tile__name">{entry.name}</span>
                          {isCurrent && <span className="fd-peri-badge is-cyan">已选</span>}
                          {isTaken && <span className="fd-peri-badge is-crimson">占用</span>}
                        </button>
                      );
                    })}
                  </div>
                </section>
              </div>
            </main>
          </div>
        )}

        {/* P5: Master-Servant Contract Ritual */}
        {route === 'contract' && (
          <main className="fd-peri-contract" aria-label="主从契约召唤演出">
            <div style={{ textAlign: 'center' }}>
              <span className="fd-peri-badge is-crimson">HOLY GRAIL WAR · SUMMONING RITUAL</span>
              <h1 className="fd-peri-title" style={{ marginTop: 8 }}>
                {contractPhase === 'complete'
                  ? '✦ 契约成立 · 圣杯战争开幕 ✦'
                  : contractPhase === 'linked'
                    ? '令咒呼应 · 主从魔力回路连接中…'
                    : '召唤阵显现 · 呼唤英灵降临…'}
              </h1>
            </div>

            <div className="fd-peri-contract-pair">
              <div className="fd-peri-contract-card">
                {seat1Master && (
                  <FdImage src={resolveEntityImageUrl('master', seat1Master.id)} alt={seat1Master.name} />
                )}
                <span className="fd-peri-badge">御主 · MASTER</span>
                <strong style={{ fontSize: 18, color: '#f5dfb0' }}>{seat1Master?.name}</strong>
              </div>

              <div className="fd-peri-contract-seal" aria-hidden="true">
                ✦
              </div>

              <div className="fd-peri-contract-card">
                {seat1Servant && (
                  <FdImage src={resolveEntityImageUrl('servant', seat1Servant.id)} alt={seat1Servant.name} />
                )}
                <span className="fd-peri-badge is-cyan">从者 · {seat1Servant?.servantClass ?? 'SERVANT'}</span>
                <strong style={{ fontSize: 18, color: '#f5dfb0' }}>{seat1Servant?.name}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 12 }}>
              <button type="button" className="fd-peri-btn is-sm" onClick={skipContractToMatch}>
                跳过演出并立即进入牌桌
              </button>
            </div>
          </main>
        )}

        {/* P6: Card Codex */}
        {route === 'codex' && (
          <div className="fd-peri-hall-layout">
            {renderSidebar()}
            <PeripheralCodexPage onBack={() => navigate(previousRoute === 'codex' ? 'menu' : previousRoute)} />
          </div>
        )}

        {/* P7: Settings */}
        {route === 'settings' && (
          <div className="fd-peri-hall-layout">
            {renderSidebar()}
            <PeripheralSettingsPage
              settings={settings}
              onSave={(next) => setSettings(next)}
              onBack={() => navigate(previousRoute === 'settings' ? 'menu' : previousRoute)}
            />
          </div>
        )}
      </div>

      {/* P8: Page Transition Curtain */}
      <div className={`fd-peri-transition ${transitioning ? 'is-active' : ''}`} aria-hidden="true" />

      {/* P8: Global Loading Overlay */}
      {loadingLabel && (
        <div className="fd-peri-modal-backdrop" role="status" aria-live="polite">
          <div className="fd-peri-modal" style={{ width: 'min(420px, 90vw)', textAlign: 'center' }}>
            <strong style={{ color: '#f4d892', fontSize: 16 }}>✦ {loadingLabel}</strong>
          </div>
        </div>
      )}

      {/* P8: Global Network & Room Error Modal */}
      {globalError && (
        <div className="fd-peri-modal-backdrop" role="alertdialog" aria-modal="true">
          <div className="fd-peri-modal" style={{ width: 'min(440px, 90vw)' }}>
            <h2 style={{ margin: 0, color: '#fca5a5' }}>
              {globalError === 'disconnected'
                ? '网络连接已断开'
                : globalError === 'reconnecting'
                  ? '正在尝试重新连接…'
                  : globalError === 'room_full'
                    ? '房间人数已满 (7/7)'
                    : globalError === 'room_not_found'
                      ? '房间不存在或已关闭'
                      : '有玩家已离开房间'}
            </h2>
            <p style={{ margin: 0, fontSize: 13.5, color: '#e2e8f0' }}>
              {globalError === 'disconnected'
                ? `无法连接到远端房间服务器（${remoteServerUrl}）。你可以切换为「本地七人真机模式」离线开局，或稍后重试连接。`
                : globalError === 'room_not_found'
                  ? '请核对房间号是否正确，或直接创建新的七人房间。'
                  : '请检查房间席位状态后继续操作。'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button
                type="button"
                className="fd-peri-btn is-sm"
                onClick={() => {
                  setLobbyMode('local_7p');
                  setGlobalError(null);
                }}
              >
                切回本地七人模式
              </button>
              <button type="button" className="fd-peri-btn is-sm is-primary" onClick={() => setGlobalError(null)}>
                知道了
              </button>
            </div>
          </div>
        </div>
      )}

      {/* P8: Confirmation Modal */}
      {confirmModal && (
        <div className="fd-peri-modal-backdrop" role="dialog" aria-modal="true">
          <div className="fd-peri-modal" style={{ width: 'min(420px, 90vw)' }}>
            <h2 style={{ margin: 0, color: '#f4d892' }}>{confirmModal.title}</h2>
            <p style={{ margin: 0, fontSize: 13.5, color: '#e2e8f0' }}>{confirmModal.message}</p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
              <button type="button" className="fd-peri-btn is-sm" onClick={() => setConfirmModal(null)}>
                取消
              </button>
              <button
                type="button"
                className="fd-peri-btn is-sm is-danger"
                onClick={confirmModal.onConfirm}
              >
                {confirmModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
