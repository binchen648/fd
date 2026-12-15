import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { AiArchetype, AiSeatConfig } from '@fd/rules/ai';
import {
  createMatchRoom,
  type MatchRoom,
  type MatchRoomProjection,
  type RoomDirectoryEntry,
} from '@fd/rules/match-room';
import {
  RemoteMatchRoomClient,
  createRemoteRoom,
  joinRemoteRoom,
  listRemoteRooms,
} from '../../state/match-room-client';
import { V3LiveRuntimeTable } from '../v3/V3LiveRuntimeTable';
import { loadCompiledCandidatePool } from '../v3/sandbox/roster-candidate-pool';
import { PeripheralPhaserStage } from './PeripheralPhaserStage';
import { PeripheralCodexPage } from './PeripheralCodexPage';
import { PeripheralSettingsPage } from './PeripheralSettingsPage';
import { PeripheralDraftPage } from './PeripheralDraftPage';
import { PeripheralLoadingHallPage } from './PeripheralLoadingHallPage';
import {
  loadPeripheralSettings,
  resolvePublicAssetUrl,
  savePeripheralSettings,
  type PeripheralGlobalErrorKind,
  type PeripheralRoute,
  type PeripheralSettings,
} from './peripheral-store';
import './peripheral-ui.css';

function toWsBaseUrl(httpUrl: string): string {
  const trimmed = httpUrl.trim().replace(/\/$/, '');
  if (trimmed.startsWith('https://')) return `wss://${trimmed.slice('https://'.length)}`;
  if (trimmed.startsWith('http://')) return `ws://${trimmed.slice('http://'.length)}`;
  return trimmed;
}

function defaultServerBaseUrl(): string {
  if (typeof window === 'undefined') return 'http://127.0.0.1:8787';
  const params = new URLSearchParams(window.location.search);
  return params.get('server') || 'http://127.0.0.1:8787';
}

function statusLabelZh(status: RoomDirectoryEntry['status']): string {
  if (status === 'draft') return '抽卡选人中';
  if (status === 'running') return '对局中';
  if (status === 'ended') return '已结束';
  return '等待加入';
}

const AI_DIFFICULTIES = { novice: '新手', standard: '标准', advanced: '进阶' } satisfies Record<AiSeatConfig['difficulty'], string>;
const AI_ARCHETYPES = { aggressive: '激进', builder: '发育', control: '控场', balanced: '均衡' } satisfies Record<AiArchetype, string>;

/**
 * FD Peripheral UI (`?prototype=peripheral-ui`)
 * Powered by Phaser 4 Atmospheric Stage + Real Authoritative MatchRoom (both Live WebSocket & Local MatchRoom).
 * Network rooms start with the host; solo rooms add six AI. Both support seat/ready/bot management,
 * server-dealt disjoint 2-step Draft (Master 3-choose-1 -> Servant N-choose-1), 7-seat privacy-safe Loading Hall,
 * and transitions directly into real V3LiveRuntimeTable (WebSocket or Local AI-driven MatchSession).
 */
export function FdPeripheralApp() {
  const compiled = useMemo(() => loadCompiledCandidatePool(), []);
  const [settings, setSettings] = useState<PeripheralSettings>(() => loadPeripheralSettings());
  const [route, setRoute] = useState<PeripheralRoute>('menu');
  const [previousRoute, setPreviousRoute] = useState<PeripheralRoute>('menu');
  const [transitioning, setTransitioning] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState<string | null>(null);

  // Lobby state
  const [soloAiDifficulty, setSoloAiDifficulty] = useState<'novice'|'standard'|'advanced'>('standard');
  const [lobbyMode, setLobbyMode] = useState<'remote_7p' | 'local_7p'>('remote_7p');
  const [remoteServerUrl, setRemoteServerUrl] = useState<string>(() => defaultServerBaseUrl());
  const [serverReachable, setServerReachable] = useState<'checking' | 'online' | 'offline'>('checking');
  const [remoteRooms, setRemoteRooms] = useState<RoomDirectoryEntry[]>([]);
  const [playerNickname, setPlayerNickname] = useState('御主一号');
  const [customRoomName, setCustomRoomName] = useState('');
  const [joinRoomCode, setJoinRoomCode] = useState('');
  const [lobbyNotice, setLobbyNotice] = useState<string | null>(null);
  const [servantChoiceCount, setServantChoiceCount] = useState<number>(3);

  // Active room engine: EITHER a real local MatchRoom OR a real RemoteMatchRoomClient WebSocket
  const localRoomRef = useRef<MatchRoom | null>(null);
  const remoteClientRef = useRef<RemoteMatchRoomClient | null>(null);
  const mountedRef = useRef<boolean>(true);
  const [activeMode, setActiveMode] = useState<'local_7p' | 'remote_7p' | null>(null);
  const [projection, setProjection] = useState<MatchRoomProjection | null>(null);
  const [enteredTable, setEnteredTable] = useState<boolean>(false);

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

  const disconnectCurrentRoom = useCallback(() => {
    remoteClientRef.current?.close();
    remoteClientRef.current = null;
    localRoomRef.current = null;
    setActiveMode(null);
    setProjection(null);
    setEnteredTable(false);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      remoteClientRef.current?.close();
    };
  }, []);

  const navigate = useCallback(
    (next: PeripheralRoute) => {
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
    },
    [route, settings.reduceMotion],
  );

  // Fetch real public rooms from GET /rooms when viewing Lobby in remote mode
  const refreshRemoteRooms = useCallback(async () => {
    if (lobbyMode !== 'remote_7p') return;
    try {
      const rooms = await listRemoteRooms(remoteServerUrl);
      if (!mountedRef.current) return;
      setRemoteRooms(rooms);
      setServerReachable('online');
    } catch {
      if (!mountedRef.current) return;
      setRemoteRooms([]);
      setServerReachable('offline');
    }
  }, [lobbyMode, remoteServerUrl]);

  useEffect(() => {
    if (route !== 'lobby' || lobbyMode !== 'remote_7p') return undefined;
    void refreshRemoteRooms();
    const timer = window.setInterval(() => {
      void refreshRemoteRooms();
    }, 3000);
    return () => window.clearInterval(timer);
  }, [route, lobbyMode, refreshRemoteRooms]);

  // Synchronize route with authoritative room status (lobby -> draft -> loading -> playing)
  useEffect(() => {
    if (!projection) return;
    if (projection.status === 'lobby' && (route === 'draft' || route === 'loading' || route === 'playing')) {
      setRoute('room_prep');
    } else if (projection.status === 'draft') {
      const myStage = projection.draft?.myDraft?.stage;
      if (myStage === 'pick_master' || myStage === 'pick_servant') {
        if (route !== 'draft') setRoute('draft');
      } else {
        if (route !== 'loading') setRoute('loading');
      }
    } else if (projection.status === 'running') {
      if (enteredTable) {
        if (route !== 'playing') setRoute('playing');
      } else if (route !== 'loading' && route !== 'playing') {
        setRoute('loading');
      }
    }
  }, [projection, route, enteredTable]);

  // Local room draft deadline sweep
  useEffect(() => {
    if (activeMode !== 'local_7p' || projection?.status !== 'draft') return undefined;
    const id = window.setInterval(() => {
      const room = localRoomRef.current;
      if (!room) return;
      if (room.autoLockExpiredDraft(Date.now())) {
        setProjection(room.getProjection(room.hostClientId));
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [activeMode, projection?.status]);

  const attachRemoteSocket = useCallback(
    (roomId: string, clientId: string, reconnectToken: string, initialProjection: MatchRoomProjection) => {
      remoteClientRef.current?.close();
      const client = new RemoteMatchRoomClient({
        httpBaseUrl: remoteServerUrl,
        wsBaseUrl: toWsBaseUrl(remoteServerUrl),
        roomId,
        clientId,
        reconnectToken,
      });
      client.subscribe((msg) => {
        if (msg.type === 'server:projection') {
          setProjection(msg.projection);
        } else if (msg.type === 'server:error') {
          setLobbyNotice(`服务端提示：${msg.message}`);
        }
      });
      client.connect();
      remoteClientRef.current = client;
      localRoomRef.current = null;
      setActiveMode('remote_7p');
      setEnteredTable(false);
      setProjection(initialProjection);
    },
    [remoteServerUrl],
  );

  // Create real room (either real remote POST /rooms or real local MatchRoom with emptySeats: true)
  const handleCreateRoom = async () => {
    setLobbyNotice(null);
    const nick = playerNickname.trim() || '御主一号';
    const roomName = customRoomName.trim() || `${nick} 的七人圣杯战`;

    if (lobbyMode === 'local_7p') {
      disconnectCurrentRoom();
      const seed = Math.floor(100000 + Math.random() * 899999);
      const roomId = `FD-LOCAL-${String(seed).slice(-4)}`;
      const room = createMatchRoom({
        roomId,
        roomName,
        emptySeats: true,
        seed,
        hostClientId: 'local-host',
        hostName: nick,
        manualAiSteps: true,
        soloDefaultAiConfig: {difficulty:soloAiDifficulty},
      });
      room.manageBotSeat('local-host','fill_all');
      localRoomRef.current = room;
      setActiveMode('local_7p');
      setEnteredTable(false);
      setProjection(room.getProjection('local-host'));
      navigate('room_prep');
      return;
    }

    setLoadingLabel('正在连接联机服务器并创建真实七人房间…');
    try {
      const hostClientId = `host-${Math.random().toString(36).slice(2, 8)}`;
      const roomId = `FD-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const res = await createRemoteRoom(remoteServerUrl, {
        roomId,
        roomName,
        emptySeats: true,
        hostClientId,
        hostName: nick,
      });
      setLoadingLabel(null);
      attachRemoteSocket(res.roomId, res.clientId, res.reconnectToken, res.projection);
      setLobbyNotice(`已创建联机房间 ${res.roomId}，可复制房间号邀请其他玩家加入。`);
      navigate('room_prep');
    } catch {
      setLoadingLabel(null);
      setServerReachable('offline');
      setGlobalError('disconnected');
    }
  };

  // Join an existing remote room by roomId (either clicked from directory or typed manually)
  const handleJoinRoom = async (targetRoomId?: string) => {
    const code = (targetRoomId ?? joinRoomCode).trim();
    if (!code) {
      setLobbyNotice('请输入房间号。');
      return;
    }
    if (lobbyMode === 'local_7p') {
      if (localRoomRef.current && localRoomRef.current.roomId.toUpperCase() === code.toUpperCase()) {
        navigate('room_prep');
        return;
      }
      setGlobalError('room_not_found');
      return;
    }

    setLoadingLabel(`正在加入联机房间 ${code}…`);
    try {
      const clientId = `player-${Math.random().toString(36).slice(2, 8)}`;
      const res = await joinRemoteRoom(remoteServerUrl, code, {
        clientId,
        displayName: playerNickname.trim() || '御主玩家',
        role: 'player',
      });
      setLoadingLabel(null);
      attachRemoteSocket(res.roomId, res.clientId, res.reconnectToken, res.projection);
      setLobbyNotice(`已加入房间 ${res.roomId}，请点击空席落座并准备。`);
      navigate('room_prep');
    } catch (err) {
      setLoadingLabel(null);
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('full')) setGlobalError('room_full');
      else if (msg.includes('unknown room') || msg.includes('not found') || msg.includes('404')) {
        setGlobalError('room_not_found');
      } else {
        setGlobalError('disconnected');
      }
    }
  };

  // Unified room action helpers (work identically on Local MatchRoom & Remote WebSocket!)
  const sendRoomAction = useCallback(
    (action: {
      type: 'select_seat' | 'leave_seat' | 'set_ready' | 'manage_bot' | 'set_ai_config' | 'start_draft' | 'pick_master' | 'pick_servant';
      seat?: number;
      ready?: boolean;
      botAction?: 'add' | 'remove' | 'fill_all';
      aiConfig?: AiSeatConfig;
      masterId?: string;
      servantId?: string;
      servantChoiceCount?: number;
    }) => {
      setLobbyNotice(null);
      if (activeMode === 'remote_7p' && remoteClientRef.current) {
        const rc = remoteClientRef.current;
        if (action.type === 'select_seat' && action.seat) rc.send({ type: 'client:select_seat', seat: action.seat });
        else if (action.type === 'leave_seat') rc.send({ type: 'client:leave_seat' });
        else if (action.type === 'set_ready') rc.send({ type: 'client:set_ready', ready: Boolean(action.ready) });
        else if (action.type === 'manage_bot' && action.botAction) {
          rc.send({ type: 'client:manage_bot', action: action.botAction, ...(action.seat ? { seat: action.seat } : {}) });
        } else if (action.type === 'set_ai_config' && action.seat && action.aiConfig) {
          if (!rc.connected) {
            setLobbyNotice('正在重新连接，AI 设置未保存，请重试。');
            return;
          }
          rc.send({ type: 'client:set_ai_seat_config', seat: action.seat, aiConfig: action.aiConfig });
        } else if (action.type === 'start_draft') {
          rc.send({
            type: 'client:start_draft',
            masterChoiceCount: 3,
            servantChoiceCount: action.servantChoiceCount ?? servantChoiceCount,
            durationMs: 90_000,
          });
        } else if (action.type === 'pick_master' && action.masterId) {
          rc.send({ type: 'client:draft_pick_master', masterId: action.masterId });
        } else if (action.type === 'pick_servant' && action.servantId) {
          rc.send({ type: 'client:draft_pick_servant', servantId: action.servantId });
        }
        return;
      }

      const room = localRoomRef.current;
      if (!room) return;
      const cid = room.hostClientId;
      try {
        if (action.type === 'select_seat' && action.seat) room.selectSeat(cid, action.seat);
        else if (action.type === 'leave_seat') room.leaveSeat(cid);
        else if (action.type === 'set_ready') room.setSeatReady(cid, Boolean(action.ready));
        else if (action.type === 'manage_bot' && action.botAction) {
          room.manageBotSeat(cid, action.botAction, action.seat);
        } else if (action.type === 'set_ai_config' && action.seat && action.aiConfig) {
          room.setAiSeatConfig(cid, action.seat, action.aiConfig);
        } else if (action.type === 'start_draft') {
          room.startDraft(cid, {
            masterChoiceCount: 3,
            servantChoiceCount: action.servantChoiceCount ?? servantChoiceCount,
            durationMs: 90_000,
          });
        } else if (action.type === 'pick_master' && action.masterId) {
          room.pickDraftMaster(cid, action.masterId);
        } else if (action.type === 'pick_servant' && action.servantId) {
          room.pickDraftServant(cid, action.servantId);
        }
        setProjection(room.getProjection(cid));
      } catch (err) {
        setLobbyNotice(err instanceof Error ? err.message : '操作失败');
      }
    },
    [activeMode, servantChoiceCount],
  );

  const handleEnterLiveMatch = useCallback(() => {
    setEnteredTable(true);
    setRoute('playing');
  }, []);

  // Derive finalized roster for Loading Hall / Local V3LiveRuntimeTable once match is running
  const finalizedSeats = useMemo(() => {
    if (!projection?.match) return undefined;
    const viewerPlayerId = projection.viewer.playerId;
    const finalizedServantId = (playerId: string): string | undefined => {
      const mp = projection.match?.view.players.find((p) => p.id === playerId);
      if (mp?.servantPackage?.id) return mp.servantPackage.id;
      const ownCard = projection.match?.view.cards.find(
        (c) => c.ownerPlayerId === playerId && typeof c.definitionId === 'string' && c.definitionId.startsWith('servant.'),
      );
      if (!ownCard?.definitionId) return undefined;
      const m = ownCard.definitionId.match(/^(servant\.[^.]+)/);
      return m?.[1];
    };
    return projection.seats.map((seat) => {
      const mp = projection.match?.view.players.find((p) => p.id === seat.playerId);
      const isViewer = seat.playerId === viewerPlayerId;
      return {
        seat: seat.seat,
        playerId: seat.playerId,
        displayName: seat.displayName,
        controller: seat.controller,
        masterId: mp?.masterCardId,
        ownServantId: isViewer ? finalizedServantId(seat.playerId) : undefined,
      };
    });
  }, [projection]);

  // Enter live V3LiveRuntimeTable when playing!
  if (route === 'playing' && projection) {
    const isRemote = activeMode === 'remote_7p' && Boolean(remoteClientRef.current);
    const soloRoom = localRoomRef.current;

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
                  disconnectCurrentRoom();
                  setRoute('lobby');
                },
              })
            }
          >
            返回大厅
          </button>
        </div>

        {isRemote ? (
          <V3LiveRuntimeTable
            remoteClient={remoteClientRef.current}
            remoteProjection={projection}
            sandboxMode={false}
          />
        ) : (
          <V3LiveRuntimeTable soloRoom={soloRoom} />
        )}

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
    route === 'menu'
      ? '/assets/fd/peripheral/main-menu-bg.jpg'
      : route === 'draft' || route === 'loading'
        ? '/assets/fd/peripheral/draft-terrace-bg.jpg'
        : '/assets/fd/peripheral/lobby-hall-bg.jpg',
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
            className={`fd-peri-nav-item ${route === 'lobby' || route === 'room_prep' ? 'is-active' : ''}`}
            onClick={() => navigate(projection && projection.status === 'lobby' ? 'room_prep' : 'lobby')}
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
      <button type="button" className="fd-peri-nav-item" onClick={() => navigate('menu')}>
        ↩ 返回主菜单
      </button>
    </aside>
  );

  const mySeat = projection?.seats.find((s) => s.clientId === projection.viewer.clientId);
  const occupiedCount = projection ? projection.seats.filter((s) => s.controller !== 'empty').length : 0;
  const emptyCount = projection ? projection.seats.filter((s) => s.controller === 'empty').length : 0;
  const allHumansReady = projection
    ? projection.seats.every((s) => s.controller !== 'human' || s.ready !== false)
    : false;
  const canStartDraft = Boolean(projection?.viewer.isHost && occupiedCount === 7 && allHumansReady);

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
        draftStep={projection?.draft?.myDraft?.stage === 'pick_servant' ? 'servant' : 'master'}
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
                  <button type="button" className="fd-peri-btn is-primary" onClick={() => navigate('lobby')}>
                    ⚔ 开始游戏
                  </button>
                  <button type="button" className="fd-peri-btn" onClick={() => navigate('codex')}>
                    📖 查看图鉴
                  </button>
                  <button type="button" className="fd-peri-btn" onClick={() => navigate('settings')}>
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
              <span>FD Build v1.0 · {compiled.masters.length} 御主 / {compiled.servants.length} 从者 · Phaser 4 + A-Track Runtime</span>
              <span className="fd-peri-conn-pill">
                <span className="fd-peri-conn-dot" />
                真实联机协议 + 本地 AI 替身已就绪
              </span>
            </footer>
          </>
        )}

        {/* P2: Real Lobby (Live GET /rooms directory + Local MatchRoom) */}
        {route === 'lobby' && (
          <div className="fd-peri-hall-layout">
            {renderSidebar()}
            <main className="fd-peri-main" aria-label="联机大厅">
              <div className="fd-peri-header">
                <h1 className="fd-peri-title">✦ 圣杯战争 · 房间大厅 ✦</h1>
                <span className="fd-peri-conn-pill">
                  <span
                    className={`fd-peri-conn-dot ${
                      lobbyMode === 'remote_7p' && serverReachable === 'offline' ? 'is-warn' : ''
                    }`}
                  />
                  {lobbyMode === 'local_7p'
                    ? '本地单人 / 替身模式（真实 MatchRoom）'
                    : serverReachable === 'online'
                      ? `联机服务器在线 (${remoteServerUrl})`
                      : serverReachable === 'checking'
                        ? `正在检测联机服务器 (${remoteServerUrl})…`
                        : `联机服务器离线 (${remoteServerUrl})`}
                </span>
              </div>

              <div className="fd-peri-panel fd-peri-toolbar">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  <select
                    className="fd-peri-select"
                    aria-label="对局模式"
                    value={lobbyMode}
                    onChange={(e) => {
                      setLobbyMode(e.target.value as 'local_7p' | 'remote_7p');
                      setLobbyNotice(null);
                    }}
                  >
                    <option value="remote_7p">多人联机服务器（真实 WebSocket）</option>
                    <option value="local_7p">本地单人 + AI 替身（离线真机）</option>
                  </select>
                  {lobbyMode === 'local_7p' && (
                    <select className="fd-peri-select" aria-label="AI 难度" value={soloAiDifficulty}
                      onChange={e=>setSoloAiDifficulty(e.target.value as typeof soloAiDifficulty)}>
                      <option value="novice">新手</option>
                      <option value="standard">标准</option>
                      <option value="advanced">进阶</option>
                    </select>
                  )}
                  <input
                    type="text"
                    className="fd-peri-input"
                    aria-label="玩家昵称"
                    value={playerNickname}
                    onChange={(e) => setPlayerNickname(e.target.value)}
                    placeholder="御主昵称"
                    style={{ width: 120 }}
                  />
                  <input
                    type="text"
                    className="fd-peri-input"
                    aria-label="房间名称"
                    value={customRoomName}
                    onChange={(e) => setCustomRoomName(e.target.value)}
                    placeholder="自定义房间名（可选）"
                    style={{ width: 165 }}
                  />
                  {lobbyMode === 'remote_7p' && (
                    <input
                      type="text"
                      className="fd-peri-input"
                      aria-label="远端服务器地址"
                      value={remoteServerUrl}
                      onChange={(e) => setRemoteServerUrl(e.target.value)}
                      style={{ width: 175 }}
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
                    style={{ width: 145 }}
                  />
                  <button type="button" className="fd-peri-btn is-sm" onClick={() => void handleJoinRoom()}>
                    加入房间
                  </button>
                  <button type="button" className="fd-peri-btn is-sm is-primary" onClick={() => void handleCreateRoom()}>
                    + 创建房间
                  </button>
                </div>
              </div>

              {lobbyNotice && <div className="fd-peri-notice">{lobbyNotice}</div>}

              <div className="fd-peri-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="fd-peri-toolbar">
                  <strong style={{ color: '#f4d892' }}>
                    {lobbyMode === 'remote_7p' ? '当前在线公开房间（实时 GET /rooms）' : '本地房间'}
                  </strong>
                  {lobbyMode === 'remote_7p' && (
                    <button type="button" className="fd-peri-btn is-sm" onClick={() => void refreshRemoteRooms()}>
                      ↻ 刷新房间列表
                    </button>
                  )}
                </div>

                {lobbyMode === 'remote_7p' ? (
                  remoteRooms.length > 0 ? (
                    <table className="fd-peri-room-table" aria-label="可用房间列表">
                      <thead>
                        <tr>
                          <th>房间名 / 房间号</th>
                          <th>房主</th>
                          <th>已入座</th>
                          <th>状态</th>
                          <th>操作</th>
                        </tr>
                      </thead>
                      <tbody>
                        {remoteRooms.map((room) => (
                          <tr key={room.roomId}>
                            <td>
                              <strong>{room.roomName}</strong>
                              <div style={{ fontSize: 11, color: '#94a3b8' }}>{room.roomId}</div>
                            </td>
                            <td>{room.hostName}</td>
                            <td>
                              {room.occupiedCount} / {room.maxSeats}（真人 {room.humanCount}）
                            </td>
                            <td>
                              <span className={`fd-peri-badge ${room.status === 'lobby' ? 'is-cyan' : ''}`}>
                                {statusLabelZh(room.status)}
                              </span>
                            </td>
                            <td>
                              <button
                                type="button"
                                className="fd-peri-btn is-sm is-primary"
                                disabled={room.status !== 'lobby'}
                                onClick={() => void handleJoinRoom(room.roomId)}
                              >
                                {room.status === 'lobby' ? '加入房间' : '已开局'}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : (
                    <div style={{ padding: '24px 12px', textAlign: 'center', color: '#cbd5e1', fontSize: 13 }}>
                      {serverReachable === 'offline' ? (
                        <>
                          <div>当前无法连接到联机服务器（<code>{remoteServerUrl}</code>）。</div>
                          <div style={{ marginTop: 8, fontSize: 12, color: '#94a3b8' }}>
                            请先启动 <code>npm run dev --workspace @fd/server</code>，或切换为「本地单人 + AI 替身」立即体验完整真实流程。
                          </div>
                        </>
                      ) : (
                        <div>当前服务器上暂无公开房间，点击右上角「+ 创建房间」即可建立真实 1/7 房间！</div>
                      )}
                    </div>
                  )
                ) : (
                  <div style={{ padding: '20px 12px', textAlign: 'center', color: '#cbd5e1', fontSize: 13 }}>
                    {localRoomRef.current ? (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ textAlign: 'left' }}>
                          <strong style={{ color: '#f5dfb0' }}>{localRoomRef.current.roomName}</strong>
                          <div style={{ fontSize: 11.5, color: '#94a3b8' }}>{localRoomRef.current.roomId}</div>
                        </div>
                        <button type="button" className="fd-peri-btn is-sm is-primary" onClick={() => navigate('room_prep')}>
                          回到房间
                        </button>
                      </div>
                    ) : (
                      <div>本地建房会自动补满 6 个 AI 替身，可逐席调整难度和性格，或直接开始抽卡。</div>
                    )}
                  </div>
                )}
              </div>
            </main>
          </div>
        )}

        {/* P3: Real Room Preparation (remote starts at 1/7; local starts at 1 + 6 AI) */}
        {route === 'room_prep' && projection && (
          <div className="fd-peri-hall-layout">
            {renderSidebar()}
            <main className="fd-peri-main" aria-label="房间准备界面">
              <div className="fd-peri-header">
                <div>
                  <h1 className="fd-peri-title">{projection.roomName ?? projection.roomId}</h1>
                  <span style={{ fontSize: 12, color: '#cbd5e1' }}>
                    房间号：{projection.roomId} · 席位：{occupiedCount} / 7（空席 {emptyCount}）·{' '}
                    {activeMode === 'remote_7p' ? '真实联机 WebSocket' : '本地真机 MatchRoom'}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="fd-peri-btn is-sm"
                    onClick={() => {
                      navigator.clipboard?.writeText(projection.roomId).catch(() => {});
                      setLobbyNotice(`已复制邀请房间号：${projection.roomId}`);
                    }}
                  >
                    复制房间号
                  </button>
                  <button
                    type="button"
                    className="fd-peri-btn is-sm is-danger"
                    onClick={() =>
                      setConfirmModal({
                        title: '离开当前房间',
                        message: `确定离开房间 ${projection.roomId} 并返回大厅吗？`,
                        confirmLabel: '确认离开',
                        onConfirm: () => {
                          setConfirmModal(null);
                          disconnectCurrentRoom();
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
                    七人圣杯战争席位（点击空席落座；房主可添加/移除 AI 替身补齐 7 席）
                  </strong>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    {projection.viewer.isHost && (
                      <>
                        <div className="fd-draft-count-switch" role="group" aria-label="从者抽取张数">
                          <span className="fd-draft-count-switch__label">从者抽牌</span>
                          {[3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              className={`fd-draft-count-btn ${servantChoiceCount === n ? 'is-active' : ''}`}
                              onClick={() => setServantChoiceCount(n)}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                        {emptyCount > 0 && (
                          <button
                            type="button"
                            className="fd-peri-btn is-sm"
                            onClick={() => sendRoomAction({ type: 'manage_bot', botAction: 'fill_all' })}
                          >
                            + 一键填充 {emptyCount} 个 AI 替身
                          </button>
                        )}
                      </>
                    )}
                    {mySeat && !projection.viewer.isHost && (
                      <button
                        type="button"
                        className={`fd-peri-btn is-sm ${mySeat.ready ? '' : 'is-primary'}`}
                        onClick={() => sendRoomAction({ type: 'set_ready', ready: !mySeat.ready })}
                      >
                        {mySeat.ready ? '取消准备' : '✦ 准备就绪'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="fd-peri-seats-grid" role="list" aria-label="七人房间席位">
                  {projection.seats.map((seat) => {
                    const isMine = seat.clientId === projection.viewer.clientId;
                    const isEmpty = seat.controller === 'empty';
                    const isAi = seat.controller === 'ai';
                    const isHostSeat = seat.clientId === projection.hostClientId;
                    const isReady = !isEmpty && seat.ready !== false;

                    return (
                      <div
                        key={seat.seat}
                        role="listitem"
                        className={`fd-peri-seat-card ${isReady ? 'is-ready' : ''} ${isMine ? 'is-selected' : ''}`}
                        style={{
                          opacity: isEmpty ? 0.78 : 1,
                          borderStyle: isEmpty ? 'dashed' : 'solid',
                          cursor: 'default',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <strong>
                            P{seat.seat} {isHostSeat ? '（房主）' : isMine ? '（我）' : ''}
                          </strong>
                          <span className={`fd-peri-badge ${isEmpty ? '' : isReady ? 'is-cyan' : 'is-crimson'}`}>
                            {isEmpty ? '空席' : isAi ? 'AI 替身' : isReady ? '已准备' : '未准备'}
                          </span>
                        </div>

                        <div
                          style={{
                            minHeight: 62,
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                            gap: 4,
                            fontSize: 12.5,
                            color: isEmpty ? '#94a3b8' : '#f1f5f9',
                          }}
                        >
                          <strong style={{ color: isEmpty ? '#64748b' : '#f5dfb0' }}>{seat.displayName}</strong>
                          <span style={{ fontSize: 11, color: '#94a3b8' }}>
                            {isEmpty
                              ? '等待真人加入或 AI 补位'
                              : isAi
                                ? '开局后自动抽卡并由规则 AI 驱动'
                                : '开局后进入独立抽御主 / 抽从者'}
                          </span>
                        </div>

                        {isAi && (projection.viewer.isHost && projection.status === 'lobby' ? (
                          <div className="fd-peri-ai-settings">
                            <label>
                              难度
                              <select
                                className="fd-peri-select"
                                aria-label={`P${seat.seat} AI 难度`}
                                value={seat.aiConfig?.difficulty ?? ''}
                                onChange={(e) => {
                                  const difficulty = e.target.value as AiSeatConfig['difficulty'];
                                  if (!difficulty) return;
                                  sendRoomAction({ type: 'set_ai_config', seat: seat.seat, aiConfig: { ...seat.aiConfig, difficulty } });
                                }}
                              >
                                {!seat.aiConfig && <option value="" disabled>旧版 AI</option>}
                                {Object.entries(AI_DIFFICULTIES).map(([value, label]) => (
                                  <option key={value} value={value}>{label}</option>
                                ))}
                              </select>
                            </label>
                            <label>
                              性格
                              <select
                                className="fd-peri-select"
                                aria-label={`P${seat.seat} AI 性格`}
                                value={seat.aiConfig?.archetype ?? 'auto'}
                                onChange={(e) => {
                                  const archetype = e.target.value as AiArchetype | 'auto';
                                  sendRoomAction({
                                    type: 'set_ai_config', seat: seat.seat,
                                    aiConfig: {
                                      difficulty: seat.aiConfig?.difficulty ?? 'standard',
                                      ...(archetype === 'auto' ? {} : { archetype }),
                                    },
                                  });
                                }}
                              >
                                <option value="auto">自动（按职阶）</option>
                                {Object.entries(AI_ARCHETYPES).map(([value, label]) => (
                                  <option key={value} value={value}>{label}</option>
                                ))}
                              </select>
                            </label>
                          </div>
                        ) : (
                          <span className="fd-peri-ai-settings">
                            {seat.aiConfig
                              ? `${AI_DIFFICULTIES[seat.aiConfig.difficulty]} · ${seat.aiConfig.archetype ? AI_ARCHETYPES[seat.aiConfig.archetype] : '自动（按职阶）'}`
                              : '旧版 AI'}
                          </span>
                        ))}

                        <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                          {isEmpty && (
                            <button
                              type="button"
                              className="fd-peri-btn is-sm"
                              style={{ flex: 1, fontSize: 11 }}
                              onClick={() => sendRoomAction({ type: 'select_seat', seat: seat.seat })}
                            >
                              入座
                            </button>
                          )}
                          {isEmpty && projection.viewer.isHost && (
                            <button
                              type="button"
                              className="fd-peri-btn is-sm"
                              style={{ flex: 1, fontSize: 11 }}
                              onClick={() => sendRoomAction({ type: 'manage_bot', botAction: 'add', seat: seat.seat })}
                            >
                              + AI
                            </button>
                          )}
                          {isAi && projection.viewer.isHost && (
                            <button
                              type="button"
                              className="fd-peri-btn is-sm is-danger"
                              style={{ flex: 1, fontSize: 11 }}
                              onClick={() => sendRoomAction({ type: 'manage_bot', botAction: 'remove', seat: seat.seat })}
                            >
                              移除 AI
                            </button>
                          )}
                          {isMine && !isHostSeat && (
                            <button
                              type="button"
                              className="fd-peri-btn is-sm"
                              style={{ flex: 1, fontSize: 11 }}
                              onClick={() => sendRoomAction({ type: 'leave_seat' })}
                            >
                              离座
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="fd-peri-toolbar" style={{ paddingTop: 6 }}>
                  <span style={{ fontSize: 12.5, color: canStartDraft ? '#86efac' : '#cbd5e1' }}>
                    {occupiedCount < 7
                      ? `当前 ${occupiedCount}/7 席已入座，还差 ${emptyCount} 席（可等真人加入或点「一键填充 AI 替身」）。`
                      : !allHumansReady
                        ? '仍有真人玩家尚未点击「准备就绪」。'
                        : projection.viewer.isHost
                          ? `✦ 七席全员就绪！点击开始后将由服务端派发互不重复的御主（3选1）与从者（${servantChoiceCount}选1）候选池。`
                          : '✦ 七席已就绪，等待房主开启抽卡选人…'}
                  </span>
                  {projection.viewer.isHost && (
                    <button
                      type="button"
                      className="fd-peri-btn is-primary"
                      disabled={!canStartDraft}
                      onClick={() => sendRoomAction({ type: 'start_draft', servantChoiceCount })}
                    >
                      ✦ 开始抽卡选人（抽御主 → 抽从者）
                    </button>
                  )}
                </div>
              </div>
            </main>
          </div>
        )}

        {/* P4-Draft: Authoritative Two-Step Draft */}
        {route === 'draft' && projection?.draft && (
          <PeripheralDraftPage
            masters={compiled.masters}
            servants={compiled.servants}
            draft={projection.draft}
            reduceMotion={settings.reduceMotion}
            animationSpeed={settings.animationSpeed}
            onPickMaster={(masterId) => sendRoomAction({ type: 'pick_master', masterId })}
            onPickServant={(servantId) => sendRoomAction({ type: 'pick_servant', servantId })}
            onBackToPrep={() => {
              disconnectCurrentRoom();
              navigate('lobby');
            }}
          />
        )}

        {/* P5: Authoritative 7-Seat Waiting & Loading Hall */}
        {route === 'loading' && projection && (
          <PeripheralLoadingHallPage
            roomName={projection.roomName ?? projection.roomId}
            roomId={projection.roomId}
            mapName="冬木标准战区（魔术工房 / 深山町 / 新都 / 侦察）"
            draft={projection.draft ?? null}
            finalizedSeats={finalizedSeats}
            masters={compiled.masters}
            servants={compiled.servants}
            viewerPlayerId={projection.viewer.playerId}
            reduceMotion={settings.reduceMotion}
            animationSpeed={settings.animationSpeed}
            canEnterNow={projection.status === 'running'}
            onEnterMatch={handleEnterLiveMatch}
            onLeaveRoom={() => {
              disconnectCurrentRoom();
              navigate('lobby');
            }}
          />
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
                ? '无法连接联机服务器'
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
                ? `无法连接到远端服务器（${remoteServerUrl}）。你可以切回「本地单人 + AI 替身」离线开局，或启动本地联机服务后重试。`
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
                切到本地单人 + AI 模式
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
