import { canOfferEventPool, EventPoolPicker } from './EventPoolPicker';
import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DraftMode, SaintQuartzPurchaseOption } from '@fd/rules/core/saint-quartz';
import { validatePlayerHabitProfile, type AiArchetype, type AiSeatConfig } from '@fd/rules/ai';
import { defaultTelemetryStorage } from '../../session/telemetry-storage';
import { flushTelemetryOutbox } from '../../session/telemetry-uploader';
import type {
  MatchRoomProjection,
  RoomDirectoryEntry,
} from '@fd/rules/match-room';
import type { RoomSession } from '../../session/room-session';
import {
  RemoteRoomSession,
  createRemoteRoomSession,
  isRemoteQuotaExceeded,
  joinRemoteRoomSession,
  listRemoteRooms,
  remoteRoomErrorCode,
  resolveMatchServerBaseUrl,
  resumeRemoteRoomSession,
} from '../../session/remote-room-session';
import {
  defaultLocalRoomSaveStore,
  type LocalSaveMeta,
} from '../../session/local-room-storage';
import { usePwaLifecycle } from '../../pwa/usePwaLifecycle';
import { V3SessionTable } from '../v3/V3SessionTable';
import { loadCompiledCandidatePool } from '../v3/sandbox/roster-candidate-pool';
import { useSystemReducedMotion } from '../v3/TableAccess';
import { PeripheralPhaserStage } from './PeripheralPhaserStage';
import { PeripheralCodexPage } from './PeripheralCodexPage';
import { PeripheralRulesPage } from './PeripheralRulesPage';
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
import { cleanRemoteRoomEntryUrl, loadRemoteRoomEntry, peekPreparedRoomEntry, takePreparedRoomEntry, saveRemoteSeat, saveRemoteRetrySeat, type RoomCredentials } from './remote-room-entry';
import './peripheral-ui.css';

function statusLabelZh(status: RoomDirectoryEntry['status']): string {
  if (status === 'draft') return '抽卡选人中';
  if (status === 'running') return '对局中';
  if (status === 'ended') return '已结束';
  return '等待加入';
}

const REJOIN_NOTICE = '旧链接或原座位已失效。请确认房间号后重新加入原房间。';
const QUOTA_EXCEEDED_NOTICE = '今日联机额度已满，可先游玩本地离线模式。';
const TUTORIAL_BANNER_STORAGE_KEY = 'fd.tutorial.banner.dismissed.v1';
const LazyTutorialExperience = lazy(() => import('../../tutorial/TutorialExperience'));

function readTutorialBannerDismissed(): boolean {
  try {
    return typeof localStorage !== 'undefined' && localStorage.getItem(TUTORIAL_BANNER_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}
const LOBBY_POLL_MS = 3000;
const LOBBY_ERROR_BACKOFF_MS = [3000, 6000, 12000, 30000] as const;
const AI_DIFFICULTIES = { novice: '新手', standard: '普通', advanced: '进阶' } satisfies Record<AiSeatConfig['difficulty'], string>;
const AI_ARCHETYPES = { aggressive: '激进', builder: '发育', control: '控场', balanced: '均衡' } satisfies Record<AiArchetype, string>;

type RoomAiMode = 'standard' | 'advanced';

function RoomAiModeSwitch({ value, onChange }: {
  value: AiSeatConfig['difficulty'] | undefined;
  onChange: (mode: RoomAiMode) => void;
}) {
  return (
    <div className="fd-draft-count-switch fd-ai-mode" role="group" aria-label="全体 AI 模式">
      <span className="fd-draft-count-switch__label">{value === undefined ? 'AI 混合' : value === 'novice' ? 'AI 新手' : 'AI 模式'}</span>
      {(['standard', 'advanced'] as const).map(mode => (
        <button key={mode} type="button" aria-pressed={value === mode}
          className={`fd-draft-count-btn ${value === mode ? 'is-active' : ''}`}
          onClick={() => onChange(mode)}>
          全部{AI_DIFFICULTIES[mode]}
        </button>
      ))}
    </div>
  );
}

/**
 * FD Peripheral UI (`?prototype=peripheral-ui`)
 * Powered by Phaser 4 Atmospheric Stage + Real Authoritative MatchRoom (both Live WebSocket & Local MatchRoom).
 * Network rooms start with the host; solo rooms add six AI. Both support seat/ready/bot management,
 * server-dealt disjoint 2-step Draft (Master 3-choose-1 -> Servant N-choose-1), 7-seat privacy-safe Loading Hall,
 * and transitions directly into real V3LiveRuntimeTable (WebSocket or Local AI-driven MatchSession).
 */
export function FdPeripheralApp({ closedRoomNotice }: { closedRoomNotice?: string } = {}) {
  const compiled = useMemo(() => loadCompiledCandidatePool(), []);
  const [settings, setSettings] = useState<PeripheralSettings>(() => loadPeripheralSettings());
  const systemReduceMotion = useSystemReducedMotion();
  const reduceMotion = systemReduceMotion || settings.reduceMotion;
  const pwa = usePwaLifecycle();
  const [initialEntry, setInitialEntry] = useState(() => closedRoomNotice ? {} : (peekPreparedRoomEntry() ?? loadRemoteRoomEntry()));
  const [route, setRoute] = useState<PeripheralRoute>(closedRoomNotice || initialEntry.roomId || initialEntry.oldEntry ? 'lobby' : 'menu');
  const [previousRoute, setPreviousRoute] = useState<PeripheralRoute>('menu');
  const [transitioning, setTransitioning] = useState(false);
  const routeTimer = useRef<number | undefined>();
  const routeFadeTimer = useRef<number | undefined>();
  const [loadingLabel, setLoadingLabel] = useState<string | null>(null);

  // Lobby state
  const [soloAiDifficulty, setSoloAiDifficulty] = useState<RoomAiMode>('standard');
  const [tutorialActive, setTutorialActive] = useState(false);
  const [tutorialBannerDismissed, setTutorialBannerDismissed] = useState<boolean>(readTutorialBannerDismissed);
  const [useHabitAi, setUseHabitAi] = useState<boolean>(false);
  const [lobbyMode, setLobbyMode] = useState<'remote_7p' | 'local_7p'>('remote_7p');
  const [remoteServerUrl, setRemoteServerUrl] = useState(() => import.meta.env.PROD ? window.location.origin : resolveMatchServerBaseUrl());
  const [serverReachable, setServerReachable] = useState<'checking' | 'online' | 'offline'>('checking');
  const [quotaExceeded, setQuotaExceeded] = useState(false);
  const [remoteRooms, setRemoteRooms] = useState<RoomDirectoryEntry[]>([]);
  const [playerNickname, setPlayerNickname] = useState('御主一号');
  const [customRoomName, setCustomRoomName] = useState('');
  const [joinRoomCode, setJoinRoomCode] = useState(initialEntry.roomId ?? '');
  const [lobbyNotice, setLobbyNotice] = useState<string | null>(closedRoomNotice ?? (initialEntry.oldEntry ? REJOIN_NOTICE : null));
  const [dissolveNotice, setDissolveNotice] = useState<string | null>(null);
  const dissolveSequence = useRef(0);
  const dissolveRequestId = useRef<string>();
  const [servantChoiceCount, setServantChoiceCount] = useState<number>(3);
  const [draftMode, setDraftMode] = useState<DraftMode>('saint_quartz_3x');

  // Active room driver: strictly EITHER a LocalRoomSession (Web Worker) OR a RemoteRoomSession (WS/DO)
  const sessionRef = useRef<RoomSession | null>(null);
  const [activeSession, setActiveSession] = useState<RoomSession | null>(null);
  const [localSaveMeta, setLocalSaveMeta] = useState<LocalSaveMeta | null>(null);
  const [retrySeat, setRetrySeat] = useState<RoomCredentials>();
  const resumeTimer = useRef<number>();
  const mountedRef = useRef<boolean>(true);
  const [activeMode, setActiveMode] = useState<'local_7p' | 'remote_7p' | null>(null);
  const [projection, setProjection] = useState<MatchRoomProjection | null>(null);
  const [enteredTable, setEnteredTable] = useState<boolean>(false);

  useEffect(() => {
    void flushTelemetryOutbox();
    const onOnline = () => {
      void flushTelemetryOutbox();
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
    };
  }, []);

  // A pending selection is display-only. The projection alone selects a pool.
  const pendingPool = useRef<{ id: string; requestId: string; generation: number } | null>(null);
  const poolRequestSequence = useRef(0);
  const [pendingPoolId, setPendingPoolId] = useState<string>();
  const [poolError, setPoolError] = useState<string>();
  const clearPoolRequest = useCallback((error?: string) => {
    pendingPool.current = null;
    setPendingPoolId(undefined);
    setPoolError(error);
  }, []);

  useEffect(() => {
    if (!pendingPoolId) return;
    const timer = window.setTimeout(() => {
      clearPoolRequest('房间未确认此次选择，请检查连接后重试。');
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [pendingPoolId, clearPoolRequest]);

  // A broadcast for a different seat is not confirmation of our pick.
  const draftRequest = useRef<{ requestId: string; stage: 'pick_master' | 'pick_servant'; generation: number; purchase?: {option:SaintQuartzPurchaseOption; before:number} } | null>(null);
  const draftSequence = useRef(0);
  const [pendingPick, setPendingPick] = useState<string>();
  const clearPick = useCallback((message: string | null = null) => {
    draftRequest.current = null;
    setPendingPick(undefined);
    setLobbyNotice(message);
  }, []);
  useEffect(() => {
    if (!pendingPick) return;
    const timer = window.setTimeout(() => {
      const request = draftRequest.current;
      if (request?.requestId !== pendingPick) return;
      if (request.purchase) {
        // A timeout does not cancel a purchase. Keep its lock and reconcile from the seat projection.
        setLobbyNotice('购点仍在处理中，正在核对余额…');
        const session = sessionRef.current;
        if (session?.connectionState === 'connected') session.dispatch({type:'client:request_projection'});
        return;
      }
      clearPick('还没收到锁定结果，请确认连接后重试。');
    }, 6000);
    return () => window.clearTimeout(timer);
  }, [pendingPick, clearPick]);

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

  const refreshLocalSaveMeta = useCallback(() => {
    void defaultLocalRoomSaveStore.readMeta().then((meta) => {
      if (mountedRef.current) setLocalSaveMeta(meta);
    });
  }, []);

  useEffect(() => {
    if (route === 'menu' || route === 'lobby') {
      refreshLocalSaveMeta();
    }
  }, [route, refreshLocalSaveMeta]);

  const disconnectCurrentRoom = useCallback((options?: { preserveLocalSave?: boolean }) => {
    window.clearTimeout(resumeTimer.current);
    const current = sessionRef.current;
    if (current?.mode === 'remote') {
      saveRemoteSeat();
    }
    if (current?.mode === 'local' && options?.preserveLocalSave) {
      void current.saveCheckpoint?.().catch(() => {}).finally(() => {
        current.destroy();
        refreshLocalSaveMeta();
      });
    } else {
      current?.destroy();
    }
    sessionRef.current = null;
    setActiveSession(null);
    setRetrySeat(undefined);
    setActiveMode(null);
    setProjection(null);
    setEnteredTable(false);
    dissolveRequestId.current = undefined;
    setDissolveNotice(null);
    clearPick();
    clearPoolRequest();
  }, [clearPick, clearPoolRequest, refreshLocalSaveMeta]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      window.clearTimeout(routeTimer.current);
      window.clearTimeout(routeFadeTimer.current);
      window.clearTimeout(resumeTimer.current);
      sessionRef.current?.destroy();
      sessionRef.current = null;
    };
  }, []);

  const navigate = useCallback(
    (next: PeripheralRoute) => {
      if (next === route) return;
      setPreviousRoute(route);
      if (reduceMotion) {
        setRoute(next);
        return;
      }
      setTransitioning(true);
      window.clearTimeout(routeTimer.current);
      window.clearTimeout(routeFadeTimer.current);
      routeTimer.current = window.setTimeout(() => {
        setRoute(next);
        routeFadeTimer.current = window.setTimeout(() => setTransitioning(false), 160);
      }, 140);
    },
    [route, reduceMotion],
  );

  // Slow requests can span several polling intervals. Only already-applied
  // responses or a change in endpoint/route should invalidate an older one.
  const roomListSequence = useRef(0);
  const roomListApplied = useRef(0);
  // Fetch real public rooms from GET /rooms when viewing Lobby in remote mode
  const refreshRemoteRooms = useCallback(async (): Promise<boolean> => {
    if (lobbyMode !== 'remote_7p') return true;
    const sequence = ++roomListSequence.current;
    try {
      const rooms = await listRemoteRooms(remoteServerUrl);
      if (!mountedRef.current || sequence <= roomListApplied.current) return true;
      roomListApplied.current = sequence;
      setRemoteRooms(rooms);
      setServerReachable('online');
      setQuotaExceeded(false);
      setLobbyNotice((current) => (current === QUOTA_EXCEEDED_NOTICE ? null : current));
      return true;
    } catch (error) {
      if (!mountedRef.current || sequence <= roomListApplied.current) return false;
      roomListApplied.current = sequence;
      setRemoteRooms([]);
      setServerReachable('offline');
      setQuotaExceeded(isRemoteQuotaExceeded(error));
      if (isRemoteQuotaExceeded(error)) setLobbyNotice(null);
      return false;
    }
  }, [lobbyMode, remoteServerUrl]);

  useEffect(() => {
    if (route !== 'lobby' || lobbyMode !== 'remote_7p') return undefined;
    setRemoteRooms([]);
    setServerReachable('checking');
    setQuotaExceeded(false);
    let cancelled = false;
    let failures = 0;
    let timer: number | undefined;
    const clearTimer = () => {
      if (timer !== undefined) {
        window.clearTimeout(timer);
        timer = undefined;
      }
    };
    const schedule = (delay: number) => {
      clearTimer();
      if (cancelled || document.hidden) return;
      timer = window.setTimeout(() => {
        timer = undefined;
        void poll();
      }, delay);
    };
    const poll = async () => {
      if (cancelled || document.hidden) return;
      const ok = await refreshRemoteRooms();
      if (cancelled || document.hidden) return;
      if (ok) {
        failures = 0;
        schedule(LOBBY_POLL_MS);
      } else {
        failures = Math.min(failures + 1, LOBBY_ERROR_BACKOFF_MS.length);
        schedule(LOBBY_ERROR_BACKOFF_MS[Math.min(failures - 1, LOBBY_ERROR_BACKOFF_MS.length - 1)]!);
      }
    };
    const onVisibility = () => {
      clearTimer();
      if (!document.hidden) void poll();
    };
    document.addEventListener('visibilitychange', onVisibility);
    if (!document.hidden) void poll();
    return () => {
      cancelled = true;
      clearTimer();
      document.removeEventListener('visibilitychange', onVisibility);
      roomListApplied.current = roomListSequence.current;
    };
  }, [route, lobbyMode, refreshRemoteRooms]);

  // A live draft transition is the only authority for playing the very first
  // reveal. Joining an existing table or reconnecting is always a quiet baseline.
  const draftScope = useRef<string>();
  const dealScope = JSON.stringify([projection?.roomId, projection?.viewer.clientId, sessionRef.current?.connectionGeneration]);
  useEffect(()=>{
    if(projection?.status==='draft') draftScope.current=dealScope;
    else if(projection?.status!=='running') draftScope.current=undefined;
  },[projection?.status,dealScope]);
  const freshDeal=!!projection&&draftScope.current===dealScope;

  // Synchronize route with authoritative room status (lobby -> draft -> loading -> playing)
  useEffect(() => {
    if (!projection) return;
    if (projection.status === 'lobby' && (route === 'draft' || route === 'loading' || route === 'playing')) {
      setRoute('room_prep');
    } else if (projection.status === 'draft') {
      const myStage = projection.draft?.myDraft?.stage;
      if (myStage === 'pick_master' || myStage === 'pick_servant') {
        if (route !== 'draft') {
          setLobbyNotice(null);
          setRoute('draft');
        }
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

  const attachLocalSession = useCallback(
    (session: RoomSession, resumeDirectly: boolean) => {
      window.clearTimeout(resumeTimer.current);
      sessionRef.current?.destroy();
      clearPoolRequest();
      clearPick();
      session.subscribe((event) => {
        if (sessionRef.current !== session) return;
        if (event.type === 'room_event' && event.event === 'ROOM_CLOSED' && event.roomId === session.roomId) {
          window.clearTimeout(routeTimer.current);
          window.clearTimeout(routeFadeTimer.current);
          disconnectCurrentRoom();
          setConfirmModal(null);
          setLoadingLabel(null);
          setTransitioning(false);
          setLobbyNotice('本地房间已关闭。');
          setRoute('lobby');
          refreshLocalSaveMeta();
          return;
        }
        const pending = pendingPool.current;
        if (event.type === 'projection') {
          const pick = draftRequest.current;
          if (pick && (event.projection.draft?.myDraft?.stage !== pick.stage ||
            (pick.purchase && (event.projection.draft?.myDraft?.purchased?.[pick.purchase.option] ?? 0)>pick.purchase.before))) clearPick();
          setProjection(event.projection);
          if (pending) {
            const next = event.projection.eventPool;
            if (next?.selectedId === pending.id) clearPoolRequest();
            else if (event.projection.status !== 'lobby' || !next?.editable) {
              clearPoolRequest('房间设置已锁定，未应用此次选择。');
            }
          }
        } else if (event.type === 'error') {
          if (event.requestId?.startsWith('draft-pick-')) {
            if (event.requestId === draftRequest.current?.requestId) clearPick(draftRequest.current?.purchase ? '购点未成功，请核对余额及剩余候选。' : '未能锁定，请重新选择。');
          } else if (pending && event.requestId === pending.requestId) {
            clearPoolRequest('房间未接受此次选择，请重试。');
          } else if (!event.requestId?.startsWith('event-pool-')) {
            setLobbyNotice(`本地引擎提示：${event.message}`);
          }
        }
      });
      sessionRef.current = session;
      setActiveSession(session);
      setActiveMode('local_7p');
      setDraftMode('classic');
      const initial = session.projection;
      setProjection(initial);
      if (resumeDirectly && initial) {
        if (initial.status === 'running' || initial.status === 'ended') {
          setEnteredTable(true);
          setRoute('playing');
        } else if (initial.status === 'draft') {
          setEnteredTable(false);
          setRoute(initial.draft?.myDraft?.stage === 'locked' ? 'loading' : 'draft');
        } else {
          setEnteredTable(false);
          setRoute('room_prep');
        }
      } else {
        setEnteredTable(false);
        navigate('room_prep');
      }
    },
    [clearPick, clearPoolRequest, disconnectCurrentRoom, navigate, refreshLocalSaveMeta],
  );

  const attachRemoteSession = useCallback(
    (
      session: RemoteRoomSession,
      credentials: RoomCredentials,
      socketBase: string,
      initialProjection: MatchRoomProjection | null,
    ) => {
      window.clearTimeout(resumeTimer.current);
      sessionRef.current?.destroy();
      const { roomId, clientId, reconnectToken } = credentials;
      setRetrySeat(undefined);
      if (!initialProjection) saveRemoteRetrySeat(credentials);
      clearPoolRequest();
      clearPick();
      let resuming = !initialProjection;
      let retainedSeat = false;
      const pauseResume = () => {
        if (!resuming || sessionRef.current !== session) return;
        resuming = false;
        session.destroy();
        sessionRef.current = null;
        setActiveSession(null);
        setActiveMode(null);
        setRetrySeat(credentials);
        setJoinRoomCode(roomId);
        setLobbyMode('remote_7p');
        setLobbyNotice('暂时未能恢复原座位。可重试，也可确认房间号后重新加入。');
        setRoute('lobby');
      };
      session.subscribe((event) => {
        if (sessionRef.current !== session) return;
        if (event.type === 'room_event' && event.event === 'ROOM_CLOSED' && event.roomId === roomId) {
          window.clearTimeout(routeTimer.current);
          window.clearTimeout(routeFadeTimer.current);
          disconnectCurrentRoom();
          setConfirmModal(null);
          setLoadingLabel(null);
          setTransitioning(false);
          setLobbyNotice('房间已关闭，已返回大厅。');
          setRoute('lobby');
          return;
        }
        const pending = pendingPool.current;
        if (event.type === 'projection') {
          if (event.projection.roomId !== roomId || event.projection.viewer.clientId !== clientId) return;
          if (!retainedSeat && socketBase === window.location.origin) {
            saveRemoteSeat({ roomId, clientId, reconnectToken });
            retainedSeat = true;
          }
          if (resuming) {
            resuming = false;
            window.clearTimeout(resumeTimer.current);
            if (event.projection.status === 'lobby') setRoute('room_prep');
            else if (event.projection.status === 'ended') {
              setEnteredTable(true);
              setRoute('playing');
            } else setRoute('loading');
          }
          const pick = draftRequest.current;
          if (pick && (event.projection.draft?.myDraft?.stage !== pick.stage ||
            (pick.purchase && (event.projection.draft?.myDraft?.purchased?.[pick.purchase.option] ?? 0)>pick.purchase.before))) clearPick();
          else if (pick && session.connectionGeneration !== pick.generation) clearPick('已重新连接，请重新确认选择。');
          setProjection(event.projection);
          if (pending) {
            const next = event.projection.eventPool;
            if (next?.selectedId === pending.id) clearPoolRequest();
            else if (event.projection.status !== 'lobby' || !next?.editable) {
              clearPoolRequest('房间设置已锁定，未应用此次选择。');
            } else if (session.connectionGeneration !== pending.generation) {
              clearPoolRequest('重新连接后未确认此次选择，请重试。');
            }
          }
        } else if (event.type === 'error') {
          if (resuming) { pauseResume(); return; }
          if (event.requestId && event.requestId === dissolveRequestId.current) {
            dissolveRequestId.current = undefined;
            setDissolveNotice('房间未能解散，请确认连接后重试。');
          } else if (event.requestId?.startsWith('draft-pick-')) {
            if (event.requestId === draftRequest.current?.requestId) clearPick(draftRequest.current?.purchase ? '购点未成功，请核对余额及剩余候选。' : '未能锁定，请重新选择。');
          } else if (pending && event.requestId === pending.requestId) {
            clearPoolRequest('房间未接受此次选择，请重试。');
          } else if (!event.requestId?.startsWith('event-pool-')) {
            setLobbyNotice(`服务端提示：${event.message}`);
          }
        }
      });
      sessionRef.current = session;
      setActiveSession(session);
      void session.connect();
      if (resuming) resumeTimer.current = window.setTimeout(pauseResume, 6000);
      setActiveMode('remote_7p');
      setDraftMode('saint_quartz_3x');
      setEnteredTable(false);
      setProjection(initialProjection);
    },
    [clearPoolRequest, clearPick, disconnectCurrentRoom],
  );

  const attachRemoteSocket = useCallback(
    (roomId: string, clientId: string, reconnectToken: string, initialProjection: MatchRoomProjection | null) => {
      const socketBase = initialProjection ? remoteServerUrl : window.location.origin;
      const handle = resumeRemoteRoomSession(socketBase, { roomId, clientId, reconnectToken });
      attachRemoteSession(handle.session, handle.credentials, socketBase, initialProjection);
    },
    [attachRemoteSession, remoteServerUrl],
  );

  useEffect(() => {
    takePreparedRoomEntry();
    const url = new URL(window.location.href);
    const clean = cleanRemoteRoomEntryUrl(url, import.meta.env.DEV);
    if (clean !== url.pathname + url.search + url.hash) window.history.replaceState(window.history.state, '', clean);
    const credentials = initialEntry.credentials;
    setInitialEntry({});
    if (!credentials) return;
    // StrictMode's setup/cleanup pair must not dial twice for the same link.
    const start = window.setTimeout(() => {
      attachRemoteSocket(credentials.roomId, credentials.clientId, credentials.reconnectToken, null);
    }, 0);
    return () => window.clearTimeout(start);
    // The initial link/session is a mount-only request, never triggered by a server field edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleResumeLocalSave = async () => {
    setLobbyNotice(null);
    setLoadingLabel('正在恢复本地离线存档…');
    try {
      const { resumeLocalRoomSession } = await import('../../session/local-room-session');
      const session = await resumeLocalRoomSession();
      if (!mountedRef.current) {
        session?.destroy();
        return;
      }
      setLoadingLabel(null);
      if (!session) {
        setLocalSaveMeta(null);
        setLobbyNotice('旧版或损坏的本地存档已自动清理，请开启新的离线对局。');
        setLobbyMode('local_7p');
        navigate('lobby');
        return;
      }
      attachLocalSession(session, true);
    } catch {
      if (!mountedRef.current) return;
      setLoadingLabel(null);
      await defaultLocalRoomSaveStore.clear();
      setLocalSaveMeta(null);
      setLobbyNotice('本地存档恢复失败，已安全清理，请开启新的离线对局。');
    }
  };

  // Create real room (LocalRoomSession in Web Worker OR RemoteRoomSession via POST /rooms)
  const handleCreateRoom = async () => {
    setLobbyNotice(null);
    const nick = playerNickname.trim() || '御主一号';
    const roomName = customRoomName.trim() || `${nick} 的七人圣杯战`;

    if (lobbyMode === 'local_7p') {
      disconnectCurrentRoom();
      setLoadingLabel('正在启动本地离线引擎…');
      try {
        const { createLocalRoomSession } = await import('../../session/local-room-session');
        const seed = Math.floor(100000 + Math.random() * 899999);
        const roomId = `FD-LOCAL-${String(seed).slice(-4)}`;
        let soloAiHabitProfile;
        if (useHabitAi) {
          const loadedProfile = await defaultTelemetryStorage.loadHabitProfile();
          if (loadedProfile) {
            const check = validatePlayerHabitProfile(loadedProfile);
            if (check.ok) {
              soloAiHabitProfile = check.value;
            }
          }
        }
        const session = await createLocalRoomSession({
          roomId,
          roomName,
          seed,
          hostClientId: 'local-host',
          hostName: nick,
          soloAiDifficulty,
          ...(soloAiHabitProfile ? { soloAiHabitProfile } : {}),
        });
        if (!mountedRef.current) {
          session.destroy();
          return;
        }
        setLoadingLabel(null);
        attachLocalSession(session, false);
      } catch {
        if (!mountedRef.current) return;
        setLoadingLabel(null);
        setLobbyNotice('本地离线引擎启动失败，请重试。');
      }
      return;
    }

    setLoadingLabel('正在创建房间…');
    try {
      const hostClientId = `host-${Math.random().toString(36).slice(2, 8)}`;
      const roomId = `FD-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const handle = await createRemoteRoomSession(remoteServerUrl, {
        roomId,
        roomName,
        emptySeats: true,
        hostClientId,
        hostName: nick,
      });
      setLoadingLabel(null);
      attachRemoteSession(handle.session, handle.credentials, remoteServerUrl, handle.initialProjection);
      setLobbyNotice(null);
      navigate('room_prep');
    } catch (error) {
      setLoadingLabel(null);
      setServerReachable('offline');
      if (isRemoteQuotaExceeded(error)) {
        setQuotaExceeded(true);
        setLobbyNotice(QUOTA_EXCEEDED_NOTICE);
      } else {
        setGlobalError('disconnected');
      }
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
      if (sessionRef.current?.mode === 'local' && sessionRef.current.roomId.toUpperCase() === code.toUpperCase()) {
        navigate('room_prep');
        return;
      }
      setGlobalError('room_not_found');
      return;
    }

    setLoadingLabel(`正在加入联机房间 ${code}…`);
    try {
      const clientId = `player-${Math.random().toString(36).slice(2, 8)}`;
      const handle = await joinRemoteRoomSession(remoteServerUrl, code, {
        clientId,
        displayName: playerNickname.trim() || '御主玩家',
        role: 'player',
      });
      setLoadingLabel(null);
      attachRemoteSession(handle.session, handle.credentials, remoteServerUrl, handle.initialProjection);
      setLobbyNotice(null);
      navigate('room_prep');
    } catch (err) {
      setLoadingLabel(null);
      if (isRemoteQuotaExceeded(err)) {
        setServerReachable('offline');
        setQuotaExceeded(true);
        setLobbyNotice(QUOTA_EXCEEDED_NOTICE);
        return;
      }
      const code = remoteRoomErrorCode(err)?.toLowerCase() ?? '';
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (code.includes('full') || msg.includes('full')) setGlobalError('room_full');
      else if (code === 'room_not_found' || msg.includes('unknown room') || msg.includes('not found') || msg.includes('404')) {
        setGlobalError('room_not_found');
      } else {
        setGlobalError('disconnected');
      }
    }
  };

  // Unified room action helper: dispatches exclusively through the active RoomSession
  const sendRoomAction = useCallback(
    (action: {
      type: 'select_seat' | 'leave_seat' | 'set_ready' | 'manage_bot' | 'set_ai_personality' | 'set_ai_difficulty' | 'start_draft' | 'pick_master' | 'pick_servant' | 'buy_saint_quartz';
      seat?: number;
      ready?: boolean;
      botAction?: 'add' | 'remove' | 'fill_all';
      difficulty?: RoomAiMode;
      archetype?: AiArchetype | 'auto';
      masterId?: string;
      servantId?: string;
      servantChoiceCount?: number;
      mode?: DraftMode;
      option?: SaintQuartzPurchaseOption;
    }) => {
      if (action.type === 'start_draft' && pendingPool.current) return;
      setLobbyNotice(null);
      const session = sessionRef.current;
      if (!session) return;
      if (session.connectionState !== 'connected') {
        setLobbyNotice(session.mode === 'remote' ? '尚未连接到房间，请稍后重试。' : '本地引擎准备中，请稍候。');
        return;
      }
      if (action.type === 'select_seat' && action.seat) {
        session.dispatch({ type: 'client:select_seat', seat: action.seat });
      } else if (action.type === 'leave_seat') {
        session.dispatch({ type: 'client:leave_seat' });
      } else if (action.type === 'set_ready') {
        session.dispatch({ type: 'client:set_ready', ready: Boolean(action.ready) });
      } else if (action.type === 'manage_bot' && action.botAction) {
        session.dispatch({
          type: 'client:manage_bot',
          action: action.botAction,
          ...(action.seat ? { seat: action.seat } : {}),
        });
      } else if (action.type === 'set_ai_personality' && action.seat && action.archetype) {
        session.dispatch({ type: 'client:set_ai_personality', seat: action.seat, archetype: action.archetype });
      } else if (action.type === 'set_ai_difficulty' && action.difficulty) {
        session.dispatch({ type: 'client:set_ai_difficulty', difficulty: action.difficulty });
      } else if (action.type === 'start_draft') {
        const effectiveMode = action.mode ?? draftMode;
        session.dispatch({
          type: 'client:start_draft',
          mode: effectiveMode,
          masterChoiceCount: 3,
          ...(effectiveMode === 'classic'
            ? { servantChoiceCount: action.servantChoiceCount ?? servantChoiceCount }
            : {}),
        });
      } else if (action.type === 'buy_saint_quartz' && action.option) {
        if (draftRequest.current || session.projection?.draft?.myDraft?.stage !== 'pick_servant') return;
        const before=session.projection.draft.myDraft.purchased?.[action.option];
        if(before===undefined) return;
        const requestId='draft-pick-buy-'+(++draftSequence.current);
        draftRequest.current={requestId,stage:'pick_servant',generation:session.connectionGeneration,
          purchase:{option:action.option,before}};
        setPendingPick(requestId);
        session.dispatch({ type: 'client:buy_saint_quartz_option', option: action.option,requestId });
      } else if (action.type === 'pick_master' || action.type === 'pick_servant') {
        if (draftRequest.current || session.projection?.draft?.myDraft?.stage !== action.type) return;
        const requestId = 'draft-pick-' + (++draftSequence.current);
        draftRequest.current = { requestId, stage: action.type, generation: session.connectionGeneration };
        setPendingPick(requestId);
        if (action.type === 'pick_master' && action.masterId) {
          session.dispatch({ type: 'client:draft_pick_master', requestId, masterId: action.masterId });
        } else if (action.type === 'pick_servant' && action.servantId) {
          session.dispatch({ type: 'client:draft_pick_servant', requestId, servantId: action.servantId });
        } else {
          clearPick('请选择一张候选卡。');
        }
      }
    },
    [draftMode, servantChoiceCount, clearPick],
  );

  const selectEventPool = (id: string) => {
    if (!projection?.viewer.isHost || projection.status !== 'lobby' || !projection.eventPool?.editable ||
        pendingPool.current || !canOfferEventPool(projection.eventPool, id) ||
        projection.eventPool.selectedId === id) return;
    setPoolError(undefined);
    const session = sessionRef.current;
    if (!session || session.connectionState !== 'connected') {
      setPoolError('房间连接尚未就绪，请稍后重试。');
      return;
    }
    const requestId = 'event-pool-' + (++poolRequestSequence.current);
    pendingPool.current = { id, requestId, generation: session.connectionGeneration };
    setPendingPoolId(id);
    session.dispatch({ type: 'client:select_event_pool', requestId, eventPoolId: id });
  };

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

  // Dissolving is a deliberate room-wide command, unlike leaving a seat or this view.
  const promptDissolveRoom = projection?.viewer.isHost && activeMode === 'remote_7p' ? () => {
    const session = sessionRef.current;
    const roomId = projection.roomId;
    setConfirmModal({
      title: '解散房间',
      message: `确认解散房间 ${roomId}？所有玩家及观战者都会返回大厅。`,
      confirmLabel: '确认解散',
      onConfirm: () => {
        setConfirmModal(null);
        if (!session || session !== sessionRef.current || session.connectionState !== 'connected' ||
            session.projection?.roomId !== roomId || !session.projection.viewer.isHost) {
          setDissolveNotice('未连接到当前房间，无法解散。');
          return;
        }
        const requestId = `dissolve-${session.connectionGeneration}-${++dissolveSequence.current}`;
        dissolveRequestId.current = requestId;
        session.dispatch({ type: 'client:dissolve_room', requestId });
        setDissolveNotice('等待服务器确认解散。');
      },
    });
  } : undefined;

  // Enter lazy-loaded local-only 2-act tutorial (zero remote/DO impact)
  if (tutorialActive) {
    return (
      <Suspense
        fallback={
          <div
            className="fd-peri-play-host"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              width: '100%',
              height: '100%',
              background: '#080c17',
              color: '#f4d892',
              fontSize: 15,
            }}
          >
            正在载入新手实战教学…
          </div>
        }
      >
        <LazyTutorialExperience
          onExitToLobby={() => {
            setTutorialActive(false);
            setTutorialBannerDismissed(true);
            setRoute('menu');
          }}
        />
      </Suspense>
    );
  }

  // Enter live V3SessionTable when playing!
  if (route === 'playing' && projection && activeSession) {
    const isLocal = activeSession.mode === 'local';
    const returnToLobby = () => setConfirmModal({
      title: isLocal ? '返回单人离线入口' : '返回联机大厅',
      message: isLocal
        ? '当前离线进度会自动保存在本地，确定暂时离开对局吗？'
        : '确定离开当前对局并返回外围联机大厅吗？',
      confirmLabel: '返回大厅',
      onConfirm: () => {
        setConfirmModal(null);
        disconnectCurrentRoom({ preserveLocalSave: isLocal });
        setLobbyMode(isLocal ? 'local_7p' : 'remote_7p');
        setRoute('lobby');
      },
    });

    return (
      <div className="fd-peri-play-host" style={{ position: 'relative', width: '100%', height: '100%' }}>
        <V3SessionTable
          roomSession={activeSession}
          sessionProjection={projection}
          freshDeal={freshDeal}
          sandboxMode={false}
          onBackToLobby={returnToLobby}
          onDissolveRoom={promptDissolveRoom}
        />

        {dissolveNotice && (
          <div className="fd-peri-notice" role="status" style={{ position: 'absolute', top: 48, right: 16 }}>
            {dissolveNotice}
          </div>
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
            className={`fd-peri-nav-item ${(route === 'lobby' || route === 'room_prep') && lobbyMode === 'local_7p' ? 'is-active' : ''}`}
            onClick={() => {
              setLobbyMode('local_7p');
              navigate(projection && activeMode === 'local_7p' && projection.status === 'lobby' ? 'room_prep' : 'lobby');
            }}
          >
            ⚔ 单人离线对战
          </button>
          <button
            type="button"
            className={`fd-peri-nav-item ${(route === 'lobby' || route === 'room_prep') && lobbyMode === 'remote_7p' ? 'is-active' : ''}`}
            onClick={() => {
              setLobbyMode('remote_7p');
              navigate(projection && activeMode === 'remote_7p' && projection.status === 'lobby' ? 'room_prep' : 'lobby');
            }}
          >
            🌐 联机大厅
          </button>
          <button
            type="button"
            className="fd-peri-nav-item"
            data-testid="sidebar-start-tutorial"
            onClick={() => {
              disconnectCurrentRoom({ preserveLocalSave: true });
              setTutorialActive(true);
            }}
          >
            🎓 新手教学（3 分钟）
          </button>
          <button
            type="button"
            className={`fd-peri-nav-item ${route === 'rules' ? 'is-active' : ''}`}
            onClick={() => navigate('rules')}
          >
            📜 规则说明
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
  const unreadySeats = projection?.seats.filter((s) => s.controller === 'human' && s.ready === false)
    .map((s) => 'P' + s.seat).join('、');
  const allHumansReady = projection
    ? projection.seats.every((s) => s.controller !== 'human' || s.ready !== false)
    : false;
  const canStartDraft = Boolean(projection?.status === 'lobby' && projection.viewer.isHost && occupiedCount === 7 && allHumansReady && !pendingPoolId);

  return (
    <div
      className={`fd-peri-shell ${settings.highContrastText ? 'is-high-contrast' : ''}`}
      data-peripheral-ui="true"
      data-peripheral-route={route}
      data-motion={reduceMotion ? 'off' : 'on'}
    >
      <div className="fd-peri-fallback-bg" style={{ backgroundImage: `url("${fallbackBgUrl}")` }} />
      <PeripheralPhaserStage
        route={route}
        reduceMotion={reduceMotion}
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
                  {!tutorialBannerDismissed && (
                    <div
                      className="fd-tutorial-lobby-banner"
                      data-testid="tutorial-first-visit-banner"
                      role="region"
                      aria-label="新手教学推荐提示"
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '8px 12px',
                        borderRadius: 10,
                        border: '1px solid rgba(244, 211, 137, 0.48)',
                        background: 'rgba(16, 24, 44, 0.92)',
                        color: '#f5ebd2',
                        fontSize: 12.5,
                      }}
                    >
                      <span>首次游玩？3 分钟真实牌桌带你打完第 1 天与高潮《天之杯》！</span>
                      <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="fd-peri-btn is-sm is-primary"
                          data-testid="tutorial-banner-start-btn"
                          onClick={() => setTutorialActive(true)}
                        >
                          开始教学
                        </button>
                        <button
                          type="button"
                          className="fd-peri-btn is-sm"
                          data-testid="tutorial-banner-dismiss-btn"
                          onClick={() => {
                            try {
                              localStorage.setItem(TUTORIAL_BANNER_STORAGE_KEY, '1');
                            } catch {
                              // Ignore storage errors
                            }
                            setTutorialBannerDismissed(true);
                          }}
                        >
                          忽略
                        </button>
                      </div>
                    </div>
                  )}
                  <button
                    type="button"
                    className="fd-peri-btn is-primary"
                    data-testid="menu-start-tutorial"
                    onClick={() => setTutorialActive(true)}
                  >
                    🎓 新手教学（3 分钟实战）
                  </button>
                  <button
                    type="button"
                    className="fd-peri-btn is-primary"
                    onClick={() => {
                      setLobbyMode('local_7p');
                      navigate('lobby');
                    }}
                  >
                    ⚔ 单人离线对战
                  </button>
                  <button
                    type="button"
                    className="fd-peri-btn is-primary"
                    onClick={() => {
                      setLobbyMode('remote_7p');
                      navigate('lobby');
                    }}
                  >
                    🌐 联机大厅
                  </button>
                  {localSaveMeta && (
                    <button
                      type="button"
                      className="fd-peri-btn"
                      onClick={() => void handleResumeLocalSave()}
                    >
                      ▶ 继续离线对局（{localSaveMeta.roomName}）
                    </button>
                  )}
                  <button
                    type="button"
                    className="fd-peri-btn fd-peri-btn--rules"
                    onClick={() => navigate('rules')}
                  >
                    <span>📜 规则 / 玩法说明</span>
                    <span className="fd-peri-rec-badge">新手推荐阅读</span>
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
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, pointerEvents: 'auto', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                {pwa.canInstall && (
                  <button
                    type="button"
                    className="fd-peri-btn is-sm"
                    onClick={() => void pwa.promptInstall()}
                  >
                    ⬇ 安装应用
                  </button>
                )}
                <button
                  type="button"
                  className={`fd-peri-btn is-sm${pwa.needRefresh || pwa.updateCheckStatus === 'available' ? ' is-primary' : ''}`}
                  disabled={pwa.updateCheckStatus === 'checking'}
                  data-testid="menu-check-update-btn"
                  title={
                    pwa.needRefresh || pwa.updateCheckStatus === 'available'
                      ? '检测到新版本，点击立即刷新更新'
                      : '检查是否有新版游戏资源可更新'
                  }
                  onClick={() => {
                    if (
                      pwa.needRefresh ||
                      pwa.updateCheckStatus === 'available' ||
                      pwa.updateCheckStatus === 'unsupported'
                    ) {
                      void pwa.applyUpdate();
                    } else {
                      void pwa.checkForUpdates();
                    }
                  }}
                >
                  {pwa.needRefresh || pwa.updateCheckStatus === 'available'
                    ? '✨ 发现新版本 · 立即更新'
                    : pwa.updateCheckStatus === 'checking'
                      ? '↻ 正在检查更新…'
                      : pwa.updateCheckStatus === 'up_to_date'
                        ? '✓ 已是最新版本'
                        : pwa.updateCheckStatus === 'error'
                          ? '⚠ 检查失败 · 重试'
                          : pwa.updateCheckStatus === 'unsupported'
                            ? '↻ 刷新获取新版'
                            : '↻ 检查更新'}
                </button>
                <span className="fd-peri-conn-pill">
                  <span className="fd-peri-conn-dot" />
                  {pwa.offlineReady ? '离线引擎已就绪 · 支持断网单人' : '真实联机协议 + 本地 AI 替身已就绪'}
                </span>
              </div>
            </footer>
          </>
        )}

        {pwa.needRefresh && route !== 'playing' && (
          <div
            className="fd-peri-notice"
            role="status"
            style={{
              position: 'fixed',
              bottom: 18,
              right: 18,
              zIndex: 60,
              display: 'flex',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <span>发现新版本，可安全刷新更新。</span>
            <button
              type="button"
              className="fd-peri-btn is-sm is-primary"
              onClick={() => void pwa.applyUpdate()}
            >
              立即刷新
            </button>
            <button
              type="button"
              className="fd-peri-btn is-sm"
              onClick={pwa.dismissUpdate}
            >
              稍后
            </button>
          </div>
        )}

        {/* P2: Real Lobby (Live GET /rooms directory + Local MatchRoom) */}
        {route === 'lobby' && (
          <div className="fd-peri-hall-layout">
            {renderSidebar()}
            <main className="fd-peri-main" aria-label="联机大厅">
              <div className="fd-peri-header">
                <h1 className="fd-peri-title">圣杯战争 · 房间大厅</h1>
                <span className="fd-peri-conn-pill" role="status">
                  <span className={`fd-peri-conn-dot ${lobbyMode === 'remote_7p' && serverReachable !== 'online' ? 'is-warn' : ''}`} />
                  {lobbyMode === 'local_7p' ? '本地单人 · 无需联网'
                    : serverReachable === 'online' ? '多人联机 · 已连接'
                    : serverReachable === 'checking' ? '多人联机 · 连接中' : '多人联机 · 连接中断'}
                </span>
              </div>

              <section className="fd-peri-panel fd-lobby-entry" aria-label="进入房间">
                <div className="fd-lobby-identity">
                  <label>
                    御主昵称
                    <input className="fd-peri-input" aria-label="玩家昵称" value={playerNickname}
                      onChange={(e) => setPlayerNickname(e.target.value)} placeholder="御主昵称" />
                  </label>
                  {lobbyMode === 'local_7p' && <RoomAiModeSwitch value={soloAiDifficulty} onChange={setSoloAiDifficulty} />}
                  <details className="fd-lobby-network">
                    <summary>连接设置 · {lobbyMode === 'local_7p' ? '本地单人' : '多人联机'}</summary>
                    <div>
                      <select className="fd-peri-select" aria-label="对局模式" value={lobbyMode}
                        onChange={(e) => {
                          setLobbyMode(e.target.value as 'local_7p' | 'remote_7p');
                          setQuotaExceeded(false);
                          setLobbyNotice(null);
                        }}>
                        <option value="remote_7p">多人联机</option>
                        <option value="local_7p">本地单人 + AI 替身</option>
                      </select>
                      {lobbyMode === 'local_7p' && (
                        <>
                          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              aria-label="启用我的玩法习惯 AI"
                              checked={useHabitAi}
                              onChange={(e) => setUseHabitAi(e.target.checked)}
                            />
                            <span>启用我的玩法习惯 AI（无画像时自动回退默认 AI）</span>
                          </label>
                        </>
                      )}
                      {import.meta.env.DEV && lobbyMode === 'remote_7p' && (
                        <label>
                          服务器
                          <input className="fd-peri-input" aria-label="远端服务器地址" value={remoteServerUrl}
                            onChange={(e) => setRemoteServerUrl(e.target.value)} />
                        </label>
                      )}
                    </div>
                  </details>
                </div>
                <div className="fd-lobby-routes">
                  <form onSubmit={(e) => { e.preventDefault(); void handleCreateRoom(); }}>
                    <h2>发起召集</h2>
                    <p>{lobbyMode === 'remote_7p' ? '邀请好友入座，空席可以用 AI 补齐。' : '自动补满 6 名 AI，开局前可统一切换模式。'}</p>
                    <div>
                      <input className="fd-peri-input" aria-label="房间名称" value={customRoomName}
                        onChange={(e) => setCustomRoomName(e.target.value)} placeholder="房间名称（可选）" />
                      <button type="submit" className="fd-peri-btn is-primary" disabled={Boolean(loadingLabel)}>+ 创建房间</button>
                    </div>
                  </form>
                  <form onSubmit={(e) => { e.preventDefault(); void handleJoinRoom(); }}>
                    <h2>{lobbyMode === 'remote_7p' ? '应邀入席' : '返回本地房间'}</h2>
                    <p>{lobbyMode === 'remote_7p' ? '输入好友发来的房间号，或从下方选择公开房间。' : '只可返回本次创建的本地房间，联机请切换连接设置。'}</p>
                    <div>
                      <input className="fd-peri-input" aria-label="输入房间号加入" placeholder="输入房间号"
                        value={joinRoomCode} onChange={(e) => setJoinRoomCode(e.target.value)} />
                      <button type="submit" className="fd-peri-btn" disabled={Boolean(loadingLabel)}>加入房间</button>
                    </div>
                  </form>
                </div>
              </section>

              {lobbyNotice && <div className="fd-peri-notice" role="status">{lobbyNotice}</div>}
              {retrySeat && lobbyMode === 'remote_7p' && (
                <button type="button" className="fd-peri-btn is-sm"
                  onClick={() => attachRemoteSocket(retrySeat.roomId, retrySeat.clientId, retrySeat.reconnectToken, null)}>
                  重试原座位
                </button>
              )}

              <div className="fd-peri-panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="fd-peri-toolbar">
                  <strong style={{ color: '#f4d892' }}>
                    {lobbyMode === 'remote_7p' ? '公开房间' : '本地房间'}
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
                              {room.connectedHumans === 0 && typeof room.emptySince === 'number' && (
                                <span className="fd-peri-badge" style={{ marginLeft: 6 }} title="房主/玩家已断线，等待重连宽限期">
                                  等待重连
                                </span>
                              )}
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
                      {quotaExceeded ? (
                        <>
                          {lobbyNotice !== QUOTA_EXCEEDED_NOTICE && <div>{QUOTA_EXCEEDED_NOTICE}</div>}
                          <div style={{ marginTop: 8, fontSize: 12, color: '#94a3b8' }}>
                            可切换到「本地单人 + AI 替身」立即开始离线对局。
                          </div>
                        </>
                      ) : serverReachable === 'offline' ? (
                        <>
                          <div>暂时无法连接到联机服务器。</div>
                          <div style={{ marginTop: 8, fontSize: 12, color: '#94a3b8' }}>
                            请检查连接设置后刷新，或切换到本地单人模式。
                          </div>
                        </>
                      ) : (
                        <div>{serverReachable === 'checking' ? '正在查找公开房间…' : '还没有公开房间。创建一间，邀请好友加入吧。'}</div>
                      )}
                    </div>
                  )
                ) : (
                  <div style={{ padding: '20px 12px', textAlign: 'center', color: '#cbd5e1', fontSize: 13 }}>
                    {sessionRef.current?.mode === 'local' && projection ? (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ textAlign: 'left' }}>
                          <strong style={{ color: '#f5dfb0' }}>{projection.roomName ?? projection.roomId}</strong>
                          <div style={{ fontSize: 11.5, color: '#94a3b8' }}>{projection.roomId} · 本地离线</div>
                        </div>
                        <button type="button" className="fd-peri-btn is-sm is-primary" onClick={() => navigate('room_prep')}>
                          回到房间
                        </button>
                      </div>
                    ) : localSaveMeta ? (
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                        <div style={{ textAlign: 'left' }}>
                          <strong style={{ color: '#f5dfb0' }}>{localSaveMeta.roomName}</strong>
                          <div style={{ fontSize: 11.5, color: '#94a3b8' }}>
                            {localSaveMeta.roomId} · {statusLabelZh(localSaveMeta.status)}
                            {localSaveMeta.round ? ` · 第 ${localSaveMeta.round} 回合` : ''}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button
                            type="button"
                            className="fd-peri-btn is-sm is-primary"
                            disabled={Boolean(loadingLabel)}
                            onClick={() => void handleResumeLocalSave()}
                          >
                            继续存档
                          </button>
                          <button
                            type="button"
                            className="fd-peri-btn is-sm is-danger"
                            onClick={() => {
                              void defaultLocalRoomSaveStore.clear().then(() => setLocalSaveMeta(null));
                            }}
                          >
                            清除
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div>本地建房在浏览器 Worker 中运行，自动补满 6 个 AI 替身，零网络消耗。</div>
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
                  <div className="fd-prep-meta">
                    <span>房间号：<b>{projection.roomId}</b></span>
                    <span className="fd-peri-badge is-cyan" data-room-mode={activeMode === 'remote_7p' ? 'remote' : 'local'}>
                      {activeMode === 'remote_7p' ? '云端联机' : '本地离线'}
                    </span>
                    <span>{projection.viewer.isHost ? '你是房主' : projection.viewer.role === 'spectator' ? '旁观' : mySeat ? '你的席位 · P' + mySeat.seat : '尚未入座'}</span>
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="fd-peri-btn is-sm"
                    onClick={async () => {
                      const current = sessionRef.current;
                      try {
                        await navigator.clipboard.writeText(projection.roomId);
                        if (current === sessionRef.current &&
                            sessionRef.current?.projection?.status === 'lobby') setLobbyNotice('已复制房间号。');
                      } catch {
                        if (current === sessionRef.current &&
                            sessionRef.current?.projection?.status === 'lobby') setLobbyNotice('未能复制，请选中上方房间号手动复制。');
                      }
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
                  {promptDissolveRoom && (
                    <button type="button" className="fd-peri-btn is-sm is-danger" onClick={promptDissolveRoom}>
                      解散房间
                    </button>
                  )}
                </div>
              </div>

              {(dissolveNotice ?? lobbyNotice) && (
                <div className="fd-peri-notice" role="status">{dissolveNotice ?? lobbyNotice}</div>
              )}

              <EventPoolPicker
                pool={projection.eventPool}
                canEdit={projection.status === 'lobby' && projection.viewer.isHost && projection.eventPool?.editable === true}
                pendingId={pendingPoolId}
                error={poolError}
                onSelect={selectEventPool}
              />

              <div className="fd-peri-panel fd-prep-panel">
                <div className="fd-peri-toolbar">
                  <strong style={{ color: '#f4d892' }}>
                    七席集结 · {occupiedCount}/7 已入座
                    <span className="fd-prep-breakdown">空席 {emptyCount} · {unreadySeats ? unreadySeats + ' 未准备' : '已入座玩家均已准备'}</span>
                  </strong>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    {projection.viewer.isHost && (
                      <>
                        <RoomAiModeSwitch
                          value={projection.seats.some(seat => seat.controller === 'ai' &&
                            seat.aiConfig?.difficulty !== projection.aiDifficulty) ? undefined : projection.aiDifficulty}
                          onChange={difficulty => sendRoomAction({ type: 'set_ai_difficulty', difficulty })}
                        />
                        <div className="fd-draft-count-switch" role="group" aria-label="选人模式">
                          <span className="fd-draft-count-switch__label">选人模式</span>
                          <button
                            type="button"
                            className={`fd-draft-count-btn ${draftMode === 'saint_quartz_3x' ? 'is-active' : ''}`}
                            aria-pressed={draftMode === 'saint_quartz_3x'}
                            onClick={() => setDraftMode('saint_quartz_3x')}
                          >
                            圣晶石 3X
                          </button>
                          <button
                            type="button"
                            className={`fd-draft-count-btn ${draftMode === 'classic' ? 'is-active' : ''}`}
                            aria-pressed={draftMode === 'classic'}
                            onClick={() => setDraftMode('classic')}
                          >
                            经典
                          </button>
                        </div>
                        {draftMode === 'classic' && (
                          <div className="fd-draft-count-switch" role="group" aria-label="从者抽取张数">
                            <span className="fd-draft-count-switch__label">从者抽牌</span>
                            {[3, 4, 5].map((n) => (
                              <button
                                key={n}
                                type="button"
                                className={`fd-draft-count-btn ${servantChoiceCount === n ? 'is-active' : ''}`}
                                aria-pressed={servantChoiceCount === n}
                                onClick={() => setServantChoiceCount(n)}
                              >
                                {n}
                              </button>
                            ))}
                          </div>
                        )}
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

                <div className="fd-peri-seats-grid fd-prep-lineup" role="list" aria-label="七人房间席位">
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
                            P{seat.seat} {isHostSeat ? '房主' : isMine ? '我' : ''}
                          </strong>
                          <span className={`fd-peri-badge ${isEmpty ? '' : isReady ? 'is-cyan' : 'is-crimson'}`}>
                            {isEmpty ? '空席' : isAi ? 'AI 替身' : isReady ? '已准备' : '未准备'}
                          </span>
                        </div>

                        <div
                          style={{
                            minHeight: 48,
                            display: 'flex',
                            flexDirection: 'column',
                            justifyContent: 'center',
                            gap: 4,
                            fontSize: 12.5,
                            color: isEmpty ? '#94a3b8' : '#f1f5f9',
                          }}
                        >
                          <strong style={{ color: isEmpty ? '#bac8db' : '#f5dfb0' }}>{isEmpty ? '等待入座' : seat.displayName}</strong>
                          <span style={{ fontSize: 11, color: '#94a3b8' }}>
                            {isMine ? '我的席位' : isAi ? '自动选人' : isEmpty ? '' : '真人玩家'}
                          </span>
                        </div>

                        {isAi && (projection.viewer.isHost && projection.status === 'lobby' ? (
                          <details className="fd-ai-personality">
                            <summary aria-label={`P${seat.seat} 调整 AI 性格`}>{seat.aiConfig
                              ? `${AI_DIFFICULTIES[seat.aiConfig.difficulty]} · ${seat.aiConfig.archetype ? AI_ARCHETYPES[seat.aiConfig.archetype] : '自动（按职阶）'}`
                              : '旧版 AI'}</summary>
                            <select className="fd-peri-select" aria-label={`P${seat.seat} AI 性格`}
                              value={seat.aiConfig?.archetype ?? 'auto'}
                              onChange={e => {
                                const archetype = e.target.value as AiArchetype | 'auto';
                                sendRoomAction({ type: 'set_ai_personality', seat: seat.seat, archetype });
                              }}>
                              <option value="auto">自动（按职阶）</option>
                              {Object.entries(AI_ARCHETYPES).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
                            </select>
                          </details>
                        ) : (
                          <span className="fd-peri-ai-settings">{seat.aiConfig
                              ? `${AI_DIFFICULTIES[seat.aiConfig.difficulty]} · ${seat.aiConfig.archetype ? AI_ARCHETYPES[seat.aiConfig.archetype] : '自动（按职阶）'}`
                              : '旧版 AI'}</span>
                        ))}

                        <div style={{ display: 'flex', gap: 6, marginTop: 'auto' }}>
                          {isEmpty && projection.viewer.role !== 'spectator' && (
                            <button
                              type="button"
                              className="fd-peri-btn is-sm"
                              style={{ flex: 1, fontSize: 11 }}
                              onClick={() => sendRoomAction({ type: 'select_seat', seat: seat.seat })}
                            >
                              {mySeat ? '换座' : '入座'}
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
                  <span className="fd-prep-caption" role="status">
                    {pendingPoolId ? '事件牌池确认后即可继续。'
                      : projection.viewer.role === 'spectator' ? '你正在旁观本场对局。'
                      : !mySeat && !projection.viewer.isHost ? (emptyCount ? '选择空席入座，再点击准备就绪。' : '暂无空席，请等待房主调整。')
                      : mySeat?.ready === false && !projection.viewer.isHost ? '你已入座，请点击「准备就绪」。'
                      : occupiedCount < 7 ? (projection.viewer.isHost
                        ? `还差 ${emptyCount} 席，可等待好友或用 AI 补齐。`
                        : `你已准备，等待其余 ${emptyCount} 席入座。`)
                      : !allHumansReady ? `等待 ${unreadySeats} 准备。`
                      : projection.viewer.isHost
                        ? draftMode === 'saint_quartz_3x'
                          ? '七席就绪 · 圣晶石 3X（御主 3 选 1 + 初始 1 从者，可用圣晶石购入）。'
                          : `七席就绪 · 经典模式（御主 3 选 1，随后从者 ${servantChoiceCount} 选 1）。`
                        : '七席就绪，等待房主开始选人。'}
                  </span>
                  {projection.viewer.isHost && (
                    <button
                      type="button"
                      className="fd-peri-btn is-primary"
                      disabled={!canStartDraft}
                      onClick={() => sendRoomAction({ type: 'start_draft', mode: draftMode, servantChoiceCount })}
                    >
                      ✦ 开始抽卡选人（{draftMode === 'saint_quartz_3x' ? '圣晶石 3X' : '经典'}）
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
            pending={Boolean(pendingPick)}
            buying={pendingPick?.startsWith('draft-pick-buy-')}
            notice={dissolveNotice ?? lobbyNotice}
            onDissolveRoom={promptDissolveRoom}
            reduceMotion={reduceMotion}
            animationSpeed={settings.animationSpeed}
            onPickMaster={(masterId) => sendRoomAction({ type: 'pick_master', masterId })}
            onPickServant={(servantId) => sendRoomAction({ type: 'pick_servant', servantId })}
            onBuySaintQuartz={(option) => sendRoomAction({ type: 'buy_saint_quartz', option })}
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
            // This legacy prop controls auto-entry, not visual motion. Keep its manual override.
            reduceMotion={settings.reduceMotion}
            animationSpeed={settings.animationSpeed}
            canEnterNow={projection.status === 'running'}
            onEnterMatch={handleEnterLiveMatch}
            onDissolveRoom={promptDissolveRoom}
            dissolveNotice={dissolveNotice}
            onLeaveRoom={() => {
              disconnectCurrentRoom();
              navigate('lobby');
            }}
          />
        )}

        {/* P6-Rules: Beginner Rules & How-to-Play Guide */}
        {route === 'rules' && (
          <div className="fd-peri-hall-layout">
            {renderSidebar()}
            <PeripheralRulesPage
              onBack={() => navigate(previousRoute === 'rules' ? 'menu' : previousRoute)}
              onStartGame={() => navigate('lobby')}
            />
          </div>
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
      <div className={`fd-peri-transition ${transitioning && !reduceMotion ? 'is-active' : ''}`} aria-hidden="true" />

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
