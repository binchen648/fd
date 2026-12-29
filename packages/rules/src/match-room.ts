import type { AiSeatConfig } from './ai/types';
import { validatePlayerHabitProfile, validateStyleOverrides } from './ai/telemetry-types';
import {
  DRAFT_MODES,
  emptySaintQuartzPurchases,
  getMasterSaintQuartz,
  nextSaintQuartzOptionCost,
  type DraftMode,
  type SaintQuartzPurchaseCounts,
  type SaintQuartzPurchaseOption,
} from './core/saint-quartz';
import contentLibrary from '../../../data/generated/fd-playtest-v1.content-library.json';
import {
  createMatchSession,
  chooseAiStartingPair,
  DEFAULT_EVENT_POOL_ID,
  LEGACY_IMPLICIT_EVENT_POOL_ID,
  listMatchEventPools,
  validateFormalMatchEventPoolId,
  validateMatchEventPoolId,
  type MatchEventPoolSummary,
  listPlayableStartingMasterIds,
  listPlayableStartingServantIds,
  restoreMatchSession,
  validateStartingMasterIds,
  type AiStepResult,
  type MatchClientState,
  type MatchSession,
  type MatchSessionConfig,
  type MatchSessionSnapshot,
  type MatchSnapshotInputSource,
} from './match-session';
import type { AbilityCommand, DispatchResult } from './ability/types';
import {
  resolveOpponentCloseToOnePersistenceScope,
  resolveOpponentCloseToOnePersistenceSecret,
  rotateOpponentCloseToOnePersistenceScope,
} from './ability/opponent-close-to-one-authority';

export type RoomStatus = 'lobby' | 'draft' | 'running' | 'ended';
export type RoomClientRole = 'host' | 'player' | 'spectator';
export type SeatController = 'human' | 'ai' | 'empty';
export type DraftSeatStage = 'pick_master' | 'pick_servant' | 'locked';

export interface RoomClient {
  id: string;
  displayName: string;
  role: RoomClientRole;
  connected: boolean;
}

export interface PersistedRoomClient extends RoomClient {
  reconnectToken: string;
}

export interface RoomSeat {
  seat: number;
  playerId: string;
  controller: SeatController;
  clientId?: string;
  displayName: string;
  ready?: boolean;
  aiConfig?: AiSeatConfig;
}

export interface RoomDraftSeatPrivate {
  seat: number;
  playerId: string;
  stage: DraftSeatStage;
  masterChoices: string[];
  servantChoices: string[];
  lockedMasterId?: string;
  lockedServantId?: string;
  saintQuartz?: number;
  purchased?: SaintQuartzPurchaseCounts;
}

export interface RoomDraftSeatPublic {
  seat: number;
  playerId: string;
  displayName: string;
  controller: SeatController;
  stage: DraftSeatStage;
  lockedMasterId?: string;
}

export interface RoomDraftProjection {
  /** Catalogue compatibility only, never unlocks a card. Omitted on older rooms and after master lock. */
  masterCatalogueHash?: string;
  mode?: DraftMode;
  masterChoiceCount: number;
  servantChoiceCount: number;
  remainingServantPoolCount?: number;
  deadlineAt: number | null;
  lockedCount: number;
  seats: RoomDraftSeatPublic[];
  myDraft: RoomDraftSeatPrivate | null;
}

export interface RoomDirectoryEntry {
  roomId: string;
  roomName: string;
  hostName: string;
  status: RoomStatus;
  humanCount: number;
  occupiedCount: number;
  readyCount: number;
  maxSeats: number;
  connectedHumans?: number;
  lastActiveAt?: number;
  emptySince?: number;
  emptyGraceMs?: number;
}

export interface MatchRoomConfig extends MatchSessionConfig {
  roomId?: string;
  roomName?: string;
  emptySeats?: boolean;
  soloDefaultAiConfig?: AiSeatConfig;
  hostClientId?: string;
  hostName?: string;
}

export function resolveMatchRoomId(config: Pick<MatchRoomConfig, 'roomId' | 'seed'>): string {
  if (config.roomId === undefined) return `fd-room-${config.seed ?? 20260904}`;
  if (typeof config.roomId !== 'string' || config.roomId.trim().length === 0) throw new Error('Invalid room id');
  return config.roomId;
}

export interface MatchRoomProjection {
  /** Default for new bots. Existing mixed rooms retain per-seat settings. */
  aiDifficulty?: AiSeatConfig['difficulty'];
  roomId: string;
  roomName?: string;
  status: RoomStatus;
  viewer: { telemetryTraceId?: string; clientId: string; role: RoomClientRole; playerId?: string; isHost: boolean };
  hostClientId: string;
  clients: RoomClient[];
  seats: RoomSeat[];
  draft?: RoomDraftProjection | null;
  match: MatchClientState | null;
  /** Always provided by new servers; optional for legacy client fixtures. */
  eventPool?: {selectedId:string; editable:boolean; options:MatchEventPoolSummary[]};
}

export interface MatchRoomSnapshot {
  telemetrySeatIds?: string[];
  version: 1;
  roomId: string;
  roomName?: string;
  hostClientId: string;
  seed: number;
  eventPoolId?: string;
  status: RoomStatus;
  clients: PersistedRoomClient[];
  seats: RoomSeat[];
  startingMasterIds?: readonly string[];
  startingServantIds?: readonly string[];
  startingBonusManaByPlayerId?: Record<string, number>;
  startingPseudoVpByPlayerId?: Record<string, number>;
  preserveRosterOrder?: boolean;
  /** Saved for fresh lobbies/drafts; never causes a restored match to reassign seats. */
  randomizeInitialSeats?: boolean;
  manualAiSteps?: boolean;
  autoSkipAiHostDirectives?: boolean;
  soloDefaultAiConfig?: AiSeatConfig;
  draft?: {
    mode?: DraftMode;
    masterChoiceCount: number;
    servantChoiceCount: number;
    remainingServantPool?: string[];
    deadlineAt: number | null;
    seats: RoomDraftSeatPrivate[];
  };
  session?: MatchSessionSnapshot;
}

function randomCredential(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(32));
  return `reconnect-v2-${Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')}`;
}

function defaultSeats(emptySeats = false, hostClientId?: string, hostName?: string): RoomSeat[] {
  return Array.from({ length: 7 }, (_, index) => {
    const seat = index + 1;
    if (emptySeats) {
      if (seat === 1 && hostClientId) {
        return {
          seat,
          playerId: `p${seat}`,
          controller: 'human',
          clientId: hostClientId,
          displayName: hostName ?? '房主',
          ready: true,
        };
      }
      return {
        seat,
        playerId: `p${seat}`,
        controller: 'empty',
        displayName: '空席',
        ready: false,
      };
    }
    return {
      seat,
      playerId: `p${seat}`,
      controller: 'ai',
      displayName: `AI ${seat}`,
      ready: true,
    };
  });
}

function seededShuffle<T>(items: readonly T[], seed: number): T[] {
  const result = items.slice();
  let state = (seed >>> 0) || 1;
  for (let i = result.length - 1; i > 0; i--) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const j = state % (i + 1);
    const tmp = result[i]!;
    result[i] = result[j]!;
    result[j] = tmp;
  }
  return result;
}

const SAFE_AI_IDENTIFIER = /^[a-zA-Z0-9._-]{1,128}$/;

function botConfigError(location: string, reason: string, fix: string): Error {
  return new Error(`Invalid bot settings: [违规位置] ${location} | [禁止原因] ${reason} | [推荐替代] ${fix}`);
}

export function validateRoomAiSeatConfig(
  value: unknown,
  options?: { allowInlineHabitProfile?: boolean },
): AiSeatConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw botConfigError('aiConfig', '配置必须为非空对象', '传入包含 difficulty 的有效 AiSeatConfig 对象');
  }
  const raw = value as Record<string, unknown>;
  const difficulty = raw.difficulty;
  const archetype = raw.archetype;
  if (typeof difficulty !== 'string' || !['novice', 'standard', 'advanced'].includes(difficulty)) {
    throw botConfigError('aiConfig.difficulty', '难度值不在允许集合内', '使用 novice | standard | advanced');
  }
  if (
    archetype !== undefined &&
    (typeof archetype !== 'string' || !['aggressive', 'builder', 'control', 'balanced'].includes(archetype))
  ) {
    throw botConfigError('aiConfig.archetype', '流派值不在允许集合内', '使用 aggressive | builder | control | balanced 或省略');
  }

  const result: AiSeatConfig = {
    difficulty: difficulty as AiSeatConfig['difficulty'],
    ...(archetype ? { archetype: archetype as NonNullable<AiSeatConfig['archetype']> } : {}),
  };

  if (raw.personaId !== undefined) {
    if (typeof raw.personaId !== 'string' || !SAFE_AI_IDENTIFIER.test(raw.personaId)) {
      throw botConfigError(
        'aiConfig.personaId',
        'personaId 必须为 1–128 位安全标识符（仅字母、数字、.、_、-）',
        '传入合法的已注册 personaId 或省略该字段',
      );
    }
    result.personaId = raw.personaId;
  }

  if (raw.playbookId !== undefined) {
    if (typeof raw.playbookId !== 'string' || !SAFE_AI_IDENTIFIER.test(raw.playbookId)) {
      throw botConfigError(
        'aiConfig.playbookId',
        'playbookId 必须为 1–128 位安全标识符（仅字母、数字、.、_、-）',
        '传入合法的已注册 playbookId 或省略该字段',
      );
    }
    result.playbookId = raw.playbookId;
  }

  if (raw.styleOverrides !== undefined) {
    const check = validateStyleOverrides(raw.styleOverrides);
    if (!check.ok) {
      throw botConfigError(
        'aiConfig.styleOverrides',
        check.error,
        '仅传入合法的 8 维策略键且数值严格在 [0, 2] 有限区间内',
      );
    }
    result.styleOverrides = check.value;
  }

  if (raw.habitProfile !== undefined) {
    if (options?.allowInlineHabitProfile !== true) {
      throw botConfigError(
        'aiConfig.habitProfile',
        '联机/默认房间禁止内联完整 habitProfile 以防配置体积膨胀与反序列化攻击面扩大',
        '线上请改用已注册的 personaId / playbookId；本地离线房间请显式传入 { allowInlineHabitProfile: true }',
      );
    }
    const check = validatePlayerHabitProfile(raw.habitProfile);
    if (!check.ok) {
      throw botConfigError(
        'aiConfig.habitProfile',
        check.error,
        '确保 habitProfile 通过 validatePlayerHabitProfile 且不超过上限（cardPlayBias<=60, locationPreference<=16, comboHabits<=20, preferredPairings<=20）',
      );
    }
    result.habitProfile = check.value;
  }

  return result;
}

export class MatchRoom {
  readonly roomId: string;
  private telemetrySeatIds: string[] | undefined;
  readonly roomName: string;
  readonly seed: number;
  private selectedEventPoolId: string;
  get eventPoolId(): string { return this.selectedEventPoolId; }
  hostClientId: string;
  status: RoomStatus = 'lobby';
  clients: RoomClient[];
  seats: RoomSeat[];
  session: MatchSession | undefined;
  private startingMasterIds: readonly string[] | undefined;
  private startingServantIds: readonly string[] | undefined;
  private startingBonusManaByPlayerId: Record<string, number> | undefined;
  private startingPseudoVpByPlayerId: Record<string, number> | undefined;
  private preserveRosterOrder: boolean;
  private readonly randomizeInitialSeats: boolean;
  /** Server-owned launch policy; used to validate unsigned lobby/draft imports. */
  get randomizesInitialSeatsOnLaunch(): boolean { return this.randomizeInitialSeats; }
  private readonly requestedManualSteps: boolean;
  private serverSoloPacing = false;
  get manualAiSteps(): boolean { return this.session?.manualAiSteps ?? this.requestedManualSteps; }

  /** Server integration only; an existing signed session keeps its original mode. */
  enableSoloPacingOnLaunch(): void { this.serverSoloPacing = true; }
  private soloDefaultAiConfig: AiSeatConfig | undefined;
  private readonly initialAutoSkipAiHostDirectives: boolean;
  private draftState: {
    mode?: DraftMode;
    masterChoiceCount: number;
    servantChoiceCount: number;
    remainingServantPool?: string[];
    deadlineAt: number | null;
    seats: RoomDraftSeatPrivate[];
  } | null = null;
  private readonly persistenceSecret: string;
  private readonly persistenceScope: string;
  private readonly restorePackKind: NonNullable<MatchSessionConfig['restorePackKind']>;
  private readonly offlineReplaySnapshots: 'none' | undefined;
  private readonly credentials = new Map<string, string>();

  constructor(config: MatchRoomConfig = {}, private readonly localHabits = false, traceIds?: string[]) {
    this.restoreTelemetrySeats(traceIds);
    this.roomId = resolveMatchRoomId(config);
    this.seed = config.seed ?? 20260904;
    this.selectedEventPoolId = validateMatchEventPoolId(config.eventPoolId === undefined ? DEFAULT_EVENT_POOL_ID : config.eventPoolId);
    if (config.startingMasterIds !== undefined) validateStartingMasterIds(config.startingMasterIds);
    if (config.startingServantIds !== undefined) validateStartingServantIds(config.startingServantIds);
    this.startingMasterIds = config.startingMasterIds?.slice();
    this.startingServantIds = config.startingServantIds?.slice();
    this.startingBonusManaByPlayerId = config.startingBonusManaByPlayerId ? { ...config.startingBonusManaByPlayerId } : undefined;
    this.startingPseudoVpByPlayerId = config.startingPseudoVpByPlayerId ? { ...config.startingPseudoVpByPlayerId } : undefined;
    this.preserveRosterOrder = config.preserveRosterOrder === true;
    this.randomizeInitialSeats = config.randomizeInitialSeats === true;
    this.requestedManualSteps = config.manualAiSteps===true;
    const allowInlineHabitProfile = this.localHabits;
    this.soloDefaultAiConfig = config.soloDefaultAiConfig
      ? validateRoomAiSeatConfig(config.soloDefaultAiConfig, { allowInlineHabitProfile })
      : undefined;
    this.initialAutoSkipAiHostDirectives=config.autoSkipAiHostDirectives===true;
    this.hostClientId = config.hostClientId ?? 'host';
    const hostDisplayName = config.hostName ?? '房主';
    this.roomName =
      typeof config.roomName === 'string' && config.roomName.trim()
        ? config.roomName.trim()
        : `${hostDisplayName} 的七人圣杯战`;
    this.persistenceSecret = config.persistenceSecret ?? resolveOpponentCloseToOnePersistenceSecret();
    this.persistenceScope = config.persistenceScope ?? rotateOpponentCloseToOnePersistenceScope(this.roomId);
    this.restorePackKind = config.restorePackKind ?? 'production_executable';
    this.offlineReplaySnapshots = config.offlineReplaySnapshots === 'none' ? 'none' : undefined;
    this.clients = [{
      id: this.hostClientId,
      displayName: hostDisplayName,
      role: 'host',
      connected: true,
    }];
    this.credentials.set(this.hostClientId, randomCredential());
    this.seats = defaultSeats(config.emptySeats === true, this.hostClientId, hostDisplayName);
  }

  joinRoom(input: { clientId: string; displayName: string; role?: RoomClientRole }): PersistedRoomClient {
    const existing = this.clients.find((client) => client.id === input.clientId);
    if (existing) throw new Error('Identity already exists; authenticated reconnect required');
    if (typeof input.clientId !== 'string' || !input.clientId || typeof input.displayName !== 'string' || !input.displayName
      || !['player', 'spectator'].includes(input.role ?? 'player')) {
      throw new Error('Invalid new client identity or role');
    }
    const client: RoomClient = {
      id: input.clientId,
      displayName: input.displayName,
      role: input.role ?? 'player',
      connected: true,
    };
    this.credentials.set(client.id, randomCredential());
    this.clients.push(client);
    return { ...client, reconnectToken: this.getIssuedCredential(client.id) };
  }

  // Trusted in-process issuance only; transport must never expose this via projection.
  getIssuedCredential(clientId: string): string {
    this.requireClient(clientId);
    const token = this.credentials.get(clientId);
    if (!token) throw new Error('Missing private client credential');
    return token;
  }

  authenticateClient(clientId: string, token: string): void {
    if (typeof token !== 'string' || !/^reconnect-v2-[0-9a-f]{64}$/.test(token)
      || this.credentials.get(clientId) !== token) throw new Error('Invalid reconnect token for client');
    this.requireClient(clientId);
  }

  telemetrySnapshot(): Pick<MatchRoomSnapshot, 'telemetrySeatIds'> {
    return this.telemetrySeatIds ? {telemetrySeatIds:[...this.telemetrySeatIds]} : {};
  }

  restoreTelemetrySeats(ids: string[] | undefined): void {
    // A cold-open shell has unrelated fresh IDs. Old signed snapshots must stay untracked.
    this.telemetrySeatIds = Array.isArray(ids) && ids.length === 7 && new Set(ids).size === 7 &&
      ids.every(id => typeof id === 'string' && /^trace-[0-9a-f-]{36}$/.test(id)) ? [...ids] : undefined;
  }

  restoreClients(clients: PersistedRoomClient[]): void {
    if (!Array.isArray(clients) || !clients.some(client => client?.id === this.hostClientId)) throw new Error('Unknown client: missing host');
    const credentials = new Map<string, string>();
    const publicClients: RoomClient[] = [];
    for (const client of clients) {
      if (!client || typeof client.id !== 'string' || !client.id || typeof client.displayName !== 'string'
        || typeof client.connected !== 'boolean' || !['host', 'player', 'spectator'].includes(client.role)
        || (client.role === 'host') !== (client.id === this.hostClientId) || credentials.has(client.id)
        || typeof client.reconnectToken !== 'string' || !/^reconnect-v2-[0-9a-f]{64}$/.test(client.reconnectToken)
        || [...credentials.values()].includes(client.reconnectToken)) {
        throw new Error('Unsafe or invalid persisted client credentials; legacy reconnect sessions must be recreated');
      }
      credentials.set(client.id, client.reconnectToken);
      publicClients.push({ id: client.id, displayName: client.displayName, role: client.role, connected: client.connected });
    }
    this.credentials.clear();
    for (const [id, token] of credentials) this.credentials.set(id, token);
    this.clients = publicClients;
  }

  selectSeat(clientId: string, seatNumber: number): RoomSeat {
    if (this.status !== 'lobby') throw new Error('Seats can only be selected in the lobby');
    const client = this.requireClient(clientId);
    if (client.role === 'spectator') throw new Error('Spectators cannot select seats');
    const seat = this.seats.find((candidate) => candidate.seat === seatNumber);
    if (!seat) throw new Error(`Unknown seat: ${seatNumber}`);
    if (seat.controller === 'human' && seat.clientId !== clientId) throw new Error('Seat is already occupied');
    const usesEmptySeats = this.seats.some((s) => s.controller === 'empty');
    for (const candidate of this.seats) {
      if (candidate.clientId === clientId) {
        candidate.controller = usesEmptySeats ? 'empty' : 'ai';
        delete candidate.aiConfig;
        delete candidate.clientId;
        candidate.displayName = usesEmptySeats ? '空席' : `AI ${candidate.seat}`;
        candidate.ready = !usesEmptySeats;
      }
    }
    seat.controller = 'human';
    delete seat.aiConfig;
    seat.clientId = clientId;
    seat.displayName = client.displayName;
    seat.ready = clientId === this.hostClientId;
    return seat;
  }

  leaveSeat(clientId: string): void {
    if (this.status !== 'lobby') throw new Error('Seats can only be vacated in the lobby');
    this.requireClient(clientId);
    for (const candidate of this.seats) {
      if (candidate.clientId === clientId) {
        candidate.controller = 'empty';
        delete candidate.aiConfig;
        delete candidate.clientId;
        candidate.displayName = '空席';
        candidate.ready = false;
      }
    }
  }

  setSeatReady(clientId: string, ready: boolean): RoomSeat {
    if (this.status !== 'lobby') throw new Error('Ready state can only change in the lobby');
    this.requireClient(clientId);
    const seat = this.seats.find((candidate) => candidate.clientId === clientId);
    if (!seat) throw new Error('Client must occupy a seat before setting ready state');
    seat.ready = Boolean(ready);
    return seat;
  }

  manageBotSeat(clientId: string, action: 'add' | 'remove' | 'fill_all', seatNumber?: number): void {
    this.requireHost(clientId);
    if (this.status !== 'lobby') throw new Error('Bot seats can only be changed in the lobby');
    const defaultAiConfig = this.soloDefaultAiConfig ?? { difficulty: 'standard' } as const;
    if (action === 'fill_all') {
      for (const seat of this.seats) {
        if (seat.controller === 'empty') {
          seat.controller = 'ai';
          delete seat.clientId;
          seat.displayName = `AI 替身 ${seat.seat}`;
          seat.ready = true;
          seat.aiConfig = { ...defaultAiConfig };
        }
      }
      return;
    }
    const seat = this.seats.find((candidate) => candidate.seat === seatNumber);
    if (!seat) throw new Error(`Unknown seat: ${String(seatNumber)}`);
    if (seat.controller === 'human') throw new Error('Cannot overwrite a human-occupied seat');
    if (action === 'add') {
      seat.controller = 'ai';
      delete seat.clientId;
      seat.displayName = `AI 替身 ${seat.seat}`;
      seat.ready = true;
      seat.aiConfig ??= { ...defaultAiConfig };
    } else if (action === 'remove') {
      seat.controller = 'empty';
      delete seat.aiConfig;
      delete seat.clientId;
      seat.displayName = '空席';
      seat.ready = false;
    } else {
      throw new Error(`Invalid bot action: ${String(action)}`);
    }
  }

  setAllAiDifficulty(clientId:string,difficulty:unknown):void {
    this.requireHost(clientId);
    if (this.status!=='lobby') throw new Error('Bot settings are locked after the lobby');
    if (difficulty!=='standard' && difficulty!=='advanced') throw new Error('Invalid room AI mode');
    this.soloDefaultAiConfig={...this.soloDefaultAiConfig,difficulty};
    for (const seat of this.seats) {
      if (seat.controller==='ai') seat.aiConfig={...(seat.aiConfig ?? this.soloDefaultAiConfig),difficulty};
    }
  }

  setAiPersonality(clientId:string,seatNumber:number,archetype:unknown):void {
    this.requireHost(clientId);
    if (this.status!=='lobby') throw new Error('Bot settings are locked after the lobby');
    const seat=this.seats.find(s=>s.seat===seatNumber && s.controller==='ai');
    if (!seat) throw new Error('Bot settings require an AI seat');
    if (typeof archetype!=='string') throw new Error('Invalid AI personality');
    const current=seat.aiConfig ?? this.soloDefaultAiConfig ?? {difficulty:'standard'};
    this.setAiSeatConfig(clientId,seatNumber,{...current,archetype:archetype==='auto'?undefined:archetype});
  }

  setAiSeatConfig(clientId:string,seatNumber:number,config:unknown):void {
    this.requireHost(clientId);
    if(this.status!=='lobby')throw new Error('Bot settings are locked after the lobby');
    const seat=this.seats.find(s=>s.seat===seatNumber && s.controller==='ai');
    if(!seat)throw new Error('Bot settings require an AI seat');
    seat.aiConfig = validateRoomAiSeatConfig(config, {
      allowInlineHabitProfile: this.localHabits,
    });
  }

  stepSoloAi(clientId:string):AiStepResult {
    this.requireHost(clientId);
    if(!this.session || !this.manualAiSteps)throw new Error('This room does not use local AI stepping');
    const result=this.session.stepAiOnce(true);
    if(result.pauseReason==='match_complete')this.status='ended';
    return result;
  }

  setSoloAiHostSkip(clientId:string,enabled:boolean):void {
    this.requireHost(clientId);
    if(!this.session || !this.manualAiSteps)throw new Error('This room does not use local AI stepping');
    this.session.setAutoSkipAiHostDirectives(enabled);
  }

  assignAiToEmptySeats(): void {
    for (const seat of this.seats) {
      if (seat.controller === 'human') continue;
      seat.controller = 'ai';
      delete seat.clientId;
      seat.displayName = `AI ${seat.seat}`;
      seat.ready = true;
      if(!seat.aiConfig && this.soloDefaultAiConfig) seat.aiConfig={...this.soloDefaultAiConfig};
    }
  }

  startDraft(
    clientId: string,
    options: { mode?: DraftMode; masterChoiceCount?: number; servantChoiceCount?: number; durationMs?: number } = {},
  ): void {
    this.requireHost(clientId);
    if (this.status !== 'lobby') throw new Error('Draft can only be started from the lobby');
    const unreadyHuman = this.seats.find((s) => s.controller === 'human' && s.ready === false);
    if (unreadyHuman) {
      throw new Error(`席位 P${unreadyHuman.seat}（${unreadyHuman.displayName}）尚未准备`);
    }
    const emptySeat = this.seats.find((s) => s.controller === 'empty');
    if (emptySeat) {
      throw new Error(`尚有空席（P${emptySeat.seat}），请等待玩家加入或添加 AI 替身补齐 7 席`);
    }

    const mode: DraftMode = options.mode ?? 'classic';
    if (!DRAFT_MODES.includes(mode)) {
      throw new Error('Invalid draft mode');
    }
    const rawMasterCount = options.masterChoiceCount ?? 3;
    const rawServantCount = options.servantChoiceCount ?? (mode === 'saint_quartz_3x' ? 1 : 3);
    const rawDurationMs = options.durationMs ?? 120_000;
    if (
      typeof rawMasterCount !== 'number' || !Number.isFinite(rawMasterCount) ||
      typeof rawServantCount !== 'number' || !Number.isFinite(rawServantCount) ||
      typeof rawDurationMs !== 'number' || !Number.isFinite(rawDurationMs)
    ) {
      throw new Error('Invalid draft options: numeric values must be finite');
    }

    const masterChoiceCount = Math.max(1, Math.min(4, Math.floor(rawMasterCount)));
    const servantChoiceCount = mode === 'saint_quartz_3x'
      ? 1
      : Math.max(3, Math.min(5, Math.floor(rawServantCount)));
    const timed = this.seats.filter(seat => seat.controller === 'human').length >= 2;

    const allMasters = seededShuffle(listPlayableStartingMasterIds(), this.seed ^ 0x517cc1b7);
    const advanced = this.seats.some(s => s.controller === 'ai' &&
      (s.aiConfig ?? this.soloDefaultAiConfig)?.difficulty === 'advanced');
    const pool = listPlayableStartingServantIds().filter(id => !advanced || id !== 'servant.musashi');
    const allServants = seededShuffle(pool, this.seed ^ 0x9e3779b9);
    if (allMasters.length < 7 * masterChoiceCount) {
      throw new Error('Not enough playable masters for disjoint 7-seat draft');
    }
    if (allServants.length < 7 * servantChoiceCount) {
      throw new Error('Not enough playable servants for disjoint 7-seat draft');
    }

    const remainingServantPool = mode === 'saint_quartz_3x' ? allServants.slice(7 * servantChoiceCount) : undefined;
    const draftSeats: RoomDraftSeatPrivate[] = this.seats.map((seat, idx) => {
      const masterChoices = allMasters.slice(idx * masterChoiceCount, (idx + 1) * masterChoiceCount);
      const servantChoices = allServants.slice(idx * servantChoiceCount, (idx + 1) * servantChoiceCount);
      if (seat.controller === 'ai') {
        const aiConfig = seat.aiConfig ?? this.soloDefaultAiConfig ?? { difficulty: 'standard' };
        if (mode === 'saint_quartz_3x') {
          const bestMaster = masterChoices
            .slice()
            .sort((a, b) => getMasterSaintQuartz(b) - getMasterSaintQuartz(a))[0] ?? masterChoices[0]!;
          let saintQuartz = getMasterSaintQuartz(bestMaster);
          const purchased = emptySaintQuartzPurchases();
          while (true) {
            const extraCost = nextSaintQuartzOptionCost(purchased, 'extra_servant');
            if (
              purchased.extra_servant < 2 &&
              saintQuartz >= extraCost &&
              remainingServantPool &&
              remainingServantPool.length > 0
            ) {
              saintQuartz -= extraCost;
              purchased.extra_servant += 1;
              servantChoices.push(remainingServantPool.shift()!);
              continue;
            }
            const manaCost = nextSaintQuartzOptionCost(purchased, 'extra_mana');
            const vpCost = nextSaintQuartzOptionCost(purchased, 'pseudo_vp');
            if (saintQuartz >= manaCost && (manaCost <= vpCost || saintQuartz < vpCost)) {
              saintQuartz -= manaCost;
              purchased.extra_mana += 1;
              continue;
            }
            if (saintQuartz >= vpCost) {
              saintQuartz -= vpCost;
              purchased.pseudo_vp += 1;
              continue;
            }
            break;
          }
          const pair = chooseAiStartingPair([bestMaster], servantChoices, aiConfig);
          return {
            seat: seat.seat,
            playerId: seat.playerId,
            stage: 'locked',
            masterChoices,
            servantChoices,
            lockedMasterId: bestMaster,
            lockedServantId: pair?.servantId ?? servantChoices[0]!,
            saintQuartz,
            purchased,
          };
        }
        const pair = chooseAiStartingPair(masterChoices, servantChoices, aiConfig);
        return {
          seat: seat.seat,
          playerId: seat.playerId,
          stage: 'locked',
          masterChoices,
          servantChoices,
          lockedMasterId: pair?.masterId ?? masterChoices[0]!,
          lockedServantId: pair?.servantId ?? servantChoices[0]!,
        };
      }
      return {
        seat: seat.seat,
        playerId: seat.playerId,
        stage: 'pick_master',
        masterChoices,
        servantChoices,
        ...(mode === 'saint_quartz_3x' ? { purchased: emptySaintQuartzPurchases() } : {}),
      };
    });

    this.draftState = {
      ...(mode === 'saint_quartz_3x' && remainingServantPool ? { mode, remainingServantPool } : {}),
      masterChoiceCount,
      servantChoiceCount,
      deadlineAt: timed ? Date.now() + 120_000 : null,
      seats: draftSeats,
    };
    this.status = 'draft';

    // If all 7 seats are AI (e.g., spectator-only test), launch immediately
    if (draftSeats.every((s) => s.stage === 'locked')) {
      this.finalizeDraftAndStartMatch();
    }
  }

  selectEventPool(clientId: string, eventPoolId: unknown): void {
    this.requireHost(clientId);
    if (this.status !== 'lobby') throw new Error('Event pool is locked once the draft or match starts');
    this.selectedEventPoolId = validateFormalMatchEventPoolId(eventPoolId);
  }

  pickDraftMaster(clientId: string, masterId: string): void {
    if (this.status !== 'draft' || !this.draftState) throw new Error('Room is not in draft phase');
    this.requireClient(clientId);
    const seat = this.seats.find((s) => s.clientId === clientId);
    if (!seat) throw new Error('Client does not control a seat');
    const draftSeat = this.draftState.seats.find((s) => s.seat === seat.seat);
    if (!draftSeat) throw new Error('Missing draft seat state');
    if (draftSeat.stage !== 'pick_master') throw new Error('Master is already locked for this seat');
    if (!draftSeat.masterChoices.includes(masterId)) {
      throw new Error('Selected master is not in your authorized candidate pool');
    }
    draftSeat.lockedMasterId = masterId;
    draftSeat.stage = 'pick_servant';
    if (this.draftState.mode === 'saint_quartz_3x') {
      draftSeat.saintQuartz = getMasterSaintQuartz(masterId);
      draftSeat.purchased ??= emptySaintQuartzPurchases();
    }
  }

  buySaintQuartzOption(clientId: string, option: SaintQuartzPurchaseOption): void {
    if (this.status !== 'draft' || !this.draftState) throw new Error('Room is not in draft phase');
    if (this.draftState.mode !== 'saint_quartz_3x') {
      throw new Error('Saint Quartz purchasing is only available in 3X mode');
    }
    this.requireClient(clientId);
    const seat = this.seats.find((s) => s.clientId === clientId);
    if (!seat) throw new Error('Client does not control a seat');
    const draftSeat = this.draftState.seats.find((s) => s.seat === seat.seat);
    if (!draftSeat) throw new Error('Missing draft seat state');
    if (draftSeat.stage !== 'pick_servant' || !draftSeat.lockedMasterId) {
      throw new Error('Must lock a master before spending Saint Quartz');
    }
    const purchased = (draftSeat.purchased ??= emptySaintQuartzPurchases());
    const cost = nextSaintQuartzOptionCost(purchased, option);
    const balance = draftSeat.saintQuartz ?? 0;
    if (balance < cost) {
      throw new Error('Insufficient Saint Quartz');
    }
    if (option === 'extra_servant') {
      const pool = this.draftState.remainingServantPool;
      if (!pool || pool.length === 0) {
        throw new Error('No remaining servants in pool');
      }
      draftSeat.servantChoices.push(pool.shift()!);
    }
    draftSeat.saintQuartz = balance - cost;
    purchased[option] += 1;
  }

  pickDraftServant(clientId: string, servantId: string): void {
    if (this.status !== 'draft' || !this.draftState) throw new Error('Room is not in draft phase');
    this.requireClient(clientId);
    const seat = this.seats.find((s) => s.clientId === clientId);
    if (!seat) throw new Error('Client does not control a seat');
    const draftSeat = this.draftState.seats.find((s) => s.seat === seat.seat);
    if (!draftSeat) throw new Error('Missing draft seat state');
    if (draftSeat.stage !== 'pick_servant' || !draftSeat.lockedMasterId) {
      throw new Error('Must lock a master before selecting a servant');
    }
    if (!draftSeat.servantChoices.includes(servantId)) {
      throw new Error('Selected servant is not in your authorized candidate pool');
    }
    draftSeat.lockedServantId = servantId;
    draftSeat.stage = 'locked';

    if (this.draftState.seats.every((s) => s.stage === 'locked')) {
      this.finalizeDraftAndStartMatch();
    }
  }

  autoLockExpiredDraft(now = Date.now()): boolean {
    if (this.status !== 'draft' || !this.draftState) return false;
    if (this.draftState.deadlineAt === null || now < this.draftState.deadlineAt) return false;
    for (const s of this.draftState.seats) {
      if (!s.lockedMasterId) s.lockedMasterId = s.masterChoices[0]!;
      if (!s.lockedServantId) s.lockedServantId = s.servantChoices[0]!;
      s.stage = 'locked';
    }
    this.finalizeDraftAndStartMatch();
    return true;
  }

  private finalizeDraftAndStartMatch(): void {
    if (!this.draftState) return;
    const ordered = this.draftState.seats.slice().sort((a, b) => a.seat - b.seat);
    this.startingMasterIds = ordered.map((s) => s.lockedMasterId!);
    this.startingServantIds = ordered.map((s) => s.lockedServantId!);
    if (this.draftState.mode === 'saint_quartz_3x') {
      const bonusMana: Record<string, number> = {};
      const pseudoVp: Record<string, number> = {};
      for (const s of ordered) {
        if ((s.purchased?.extra_mana ?? 0) > 0) bonusMana[s.playerId] = s.purchased!.extra_mana;
        if ((s.purchased?.pseudo_vp ?? 0) > 0) pseudoVp[s.playerId] = s.purchased!.pseudo_vp;
      }
      this.startingBonusManaByPlayerId = Object.keys(bonusMana).length ? bonusMana : undefined;
      this.startingPseudoVpByPlayerId = Object.keys(pseudoVp).length ? pseudoVp : undefined;
    } else {
      this.startingBonusManaByPlayerId = undefined;
      this.startingPseudoVpByPlayerId = undefined;
    }
    this.preserveRosterOrder = true;
    this.draftState = null;
    this.launchMatchSession();
  }

  private launchMatchSession(): MatchClientState {
    this.assignAiToEmptySeats();
    const humanPlayerIds = this.seats
      .filter((seat) => seat.controller === 'human')
      .map((seat) => seat.playerId);
    const primaryHuman = humanPlayerIds[0] ?? 'p1';
    const aiSeatConfigs=Object.fromEntries(this.seats.filter(s=>s.controller==='ai'&&s.playerId!==primaryHuman&&s.aiConfig).map(s=>[s.playerId,s.aiConfig!]));
    // Only the one-human, six configured bots path already using HeuristicPolicy.
    // Do not silently replace the legacy unconfigured bot policy or pace multiplayer.
    const manualAiSteps = this.requestedManualSteps || (this.serverSoloPacing &&
      humanPlayerIds.length === 1 && Object.keys(aiSeatConfigs).length === 6);
    this.session = createMatchSession({
      seed: this.seed,
      eventPoolId: this.selectedEventPoolId,
      ...(this.startingMasterIds ? { startingMasterIds: this.startingMasterIds } : {}),
      ...(this.startingServantIds ? { startingServantIds: this.startingServantIds } : {}),
      ...(this.startingBonusManaByPlayerId ? { startingBonusManaByPlayerId: this.startingBonusManaByPlayerId } : {}),
      ...(this.startingPseudoVpByPlayerId ? { startingPseudoVpByPlayerId: this.startingPseudoVpByPlayerId } : {}),
      ...(this.preserveRosterOrder ? { preserveRosterOrder: true } : {}),
      ...(this.randomizeInitialSeats ? { randomizeInitialSeats: true } : {}),
      localHabits: this.localHabits,
      humanPlayerId: primaryHuman,
      humanPlayerIds: humanPlayerIds.length ? humanPlayerIds : [primaryHuman],
      ...(manualAiSteps || Object.keys(aiSeatConfigs).length ? {aiSeatConfigs,manualAiSteps,autoSkipAiHostDirectives:this.initialAutoSkipAiHostDirectives}:{}),
      persistenceSecret: this.persistenceSecret,
      persistenceScope: this.persistenceScope,
      ...(this.offlineReplaySnapshots === 'none' ? { offlineReplaySnapshots: 'none' as const } : {}),
    });
    this.status = 'running';
    if(!this.manualAiSteps) this.session.runUntilHumanInputOrStop();
    return this.session.projectToClientState(primaryHuman);
  }

  startMatch(clientId: string): MatchClientState {
    this.requireHost(clientId);
    if (this.status !== 'lobby') throw new Error('Match has already started');
    return this.launchMatchSession();
  }

  getDirectoryEntry(): RoomDirectoryEntry {
    const host = this.clients.find((c) => c.id === this.hostClientId);
    const humanCount = this.seats.filter((s) => s.controller === 'human').length;
    const occupiedCount = this.seats.filter((s) => s.controller !== 'empty').length;
    const readyCount = this.seats.filter((s) => s.controller !== 'empty' && s.ready !== false).length;
    return {
      roomId: this.roomId,
      roomName: this.roomName,
      hostName: host?.displayName ?? '房主',
      status: this.status,
      humanCount,
      occupiedCount,
      readyCount,
      maxSeats: this.seats.length,
    };
  }

  reconnect(reconnectToken: string): RoomClient {
    const client = this.clients.find((candidate) => this.credentials.get(candidate.id) === reconnectToken);
    if (!client) throw new Error('Invalid reconnect token');
    this.authenticateClient(client.id, reconnectToken);
    client.connected = true;
    return client;
  }

  disconnect(clientId: string): void {
    this.requireClient(clientId).connected = false;
  }

  dispatchClientCommand(clientId: string, command: AbilityCommand): DispatchResult {
    if (!this.session) throw new Error('Match has not started');
    const client = this.requireClient(clientId);
    if (!client.connected) throw new Error('Client is disconnected');
    const seat = this.seats.find((candidate) => candidate.clientId === clientId);
    if (!seat) throw new Error('Client does not control a seat');
    const result = this.session.dispatchPlayerCommand(seat.playerId, command);
    if (result.ok) {
      if(!this.manualAiSteps) this.session.runUntilHumanInputOrStop();
      if (this.session.stopReason === 'match_complete') this.status = 'ended';
    }
    return result;
  }

  endClientTurn(clientId: string): DispatchResult {
    if (!this.session) throw new Error('Match has not started');
    const client = this.requireClient(clientId);
    if (!client.connected) throw new Error('Client is disconnected');
    const seat = this.seats.find((candidate) => candidate.clientId === clientId);
    if (!seat) throw new Error('Client does not control a seat');
    const result = this.session.passPriority(seat.playerId);
    if (result.ok) {
      if(!this.manualAiSteps) this.session.runUntilHumanInputOrStop();
      if (this.session.stopReason === 'match_complete') this.status = 'ended';
    }
    return result;
  }

  consumeDirective(clientId: string, directiveId: string): boolean {
    this.requireHost(clientId);
    if (!this.session) throw new Error('Match has not started');
    const consumed = this.session.consumeDirective(directiveId);
    if (consumed) {
      if(!this.manualAiSteps) this.session.runUntilHumanInputOrStop();
      if (this.session.stopReason === 'match_complete') this.status = 'ended';
    }
    return consumed;
  }

  restoreToReplayCheckpoint(clientId: string, checkpointId: string): boolean {
    this.requireHost(clientId);
    if (!this.session) throw new Error('Match has not started');
    const restored = this.session.restoreToCheckpoint(checkpointId);
    if (restored) {
      this.resumeRestoredBoundary();
      this.status = this.session.stopReason === 'match_complete' ? 'ended' : 'running';
    }
    return restored;
  }

  /** Invoke only after authenticated replay or durable restore has validated. */
  resumeRestoredBoundary(): void {
    if (!this.session || !['round_end', 'round_start', 'cleanup'].includes(this.session.state.round.activePhase)) return;
    if(!this.manualAiSteps) this.session.runUntilHumanInputOrStop();
    this.status = this.session.stopReason === 'match_complete' ? 'ended' : 'running';
  }

  /** Validate the client as projection does, without building a view just to read its revision. */
  getClientRevision(clientId: string): number | undefined {
    this.requireClient(clientId);
    return this.session?.state.abilityRuntime?.revision;
  }

  getProjection(clientId: string): MatchRoomProjection {
    const client = this.requireClient(clientId);
    const controlledSeat = this.seats.find((seat) => seat.clientId === clientId);
    const viewerId = controlledSeat?.playerId ?? `spectator:${clientId}`;
    let draftProjection: RoomDraftProjection | null = null;
    if (this.status === 'draft' && this.draftState) {
      const publicSeats: RoomDraftSeatPublic[] = this.draftState.seats.map((ds) => {
        const seatMeta = this.seats.find((s) => s.seat === ds.seat);
        return {
          seat: ds.seat,
          playerId: ds.playerId,
          displayName: seatMeta?.displayName ?? `P${ds.seat}`,
          controller: seatMeta?.controller ?? 'ai',
          stage: ds.stage,
          ...(ds.lockedMasterId ? { lockedMasterId: ds.lockedMasterId } : {}),
        };
      });
      const own = controlledSeat
        ? this.draftState.seats.find((ds) => ds.seat === controlledSeat.seat) ?? null
        : null;
      draftProjection = {
        ...(own?.stage === 'pick_master' ? { masterCatalogueHash: contentLibrary.rules.definitionHash } : {}),
        ...(this.draftState.mode ? { mode: this.draftState.mode } : {}),
        masterChoiceCount: this.draftState.masterChoiceCount,
        servantChoiceCount: this.draftState.servantChoiceCount,
        ...(this.draftState.remainingServantPool ? { remainingServantPoolCount: this.draftState.remainingServantPool.length } : {}),
        deadlineAt: this.draftState.deadlineAt,
        lockedCount: this.draftState.seats.filter((ds) => ds.stage === 'locked').length,
        seats: publicSeats,
        myDraft: own ? structuredClone(own) : null,
      };
    }
    // Lobby seats bind credentials and roster selections to participant IDs.
    // Once a match exists, publish the engine's actual seating without mutating
    // that stable lobby mapping (the host and AI still control the same IDs).
    const projectedSeats = structuredClone(this.seats);
    if (this.session) {
      for (const seat of projectedSeats) {
        const gameSeat = this.session.state.players.find(p=>p.id===seat.playerId)?.seat;
        if (gameSeat !== undefined) seat.seat = gameSeat;
      }
      projectedSeats.sort((a,b)=>a.seat-b.seat);
    }
    return {
      roomId: this.roomId,
      roomName: this.roomName,
      status: this.status,
      ...(this.status==='lobby' ? {aiDifficulty:this.soloDefaultAiConfig?.difficulty ?? 'standard'} : {}),
      viewer: {
        clientId,
        role: client.role,
        ...(controlledSeat ? { playerId: controlledSeat.playerId } : {}),
        ...(controlledSeat?.controller === 'human' && client.role !== 'spectator' && this.telemetrySeatIds &&
          (this.session || this.status === 'draft')
          ? { telemetryTraceId: this.telemetrySeatIds[controlledSeat.seat - 1] } : {}),
        isHost: clientId === this.hostClientId,
      },
      hostClientId: this.hostClientId,
      clients: this.clients.map(({ id, displayName, role, connected }) => ({ id, displayName, role, connected })),
      seats: projectedSeats,
      draft: draftProjection,
      eventPool: { selectedId: this.selectedEventPoolId, editable: this.status === 'lobby' && clientId === this.hostClientId, options: listMatchEventPools() },
      match: this.session ? this.session.projectToClientState(viewerId) : null,
    };
  }

  getPersistenceContext(): Pick<MatchSessionConfig, 'persistenceSecret' | 'persistenceScope' | 'restorePackKind'> {
    return {
      persistenceSecret: this.persistenceSecret,
      persistenceScope: this.persistenceScope,
      restorePackKind: this.session?.getRestorePackKind() ?? this.restorePackKind,
    };
  }

  serializeRoom(copyReplaySnapshots = true): MatchRoomSnapshot {
    return {
      version: 1,
      ...this.telemetrySnapshot(),
      roomId: this.roomId,
      roomName: this.roomName,
      hostClientId: this.hostClientId,
      seed: this.seed,
      ...(this.selectedEventPoolId !== LEGACY_IMPLICIT_EVENT_POOL_ID ? {eventPoolId:this.selectedEventPoolId} : {}),
      status: this.status,
      clients: this.clients.map(client => ({ ...client, reconnectToken: this.getIssuedCredential(client.id) })),
      seats: structuredClone(this.seats),
      ...(this.startingMasterIds ? { startingMasterIds: this.startingMasterIds.slice() } : {}),
      ...(this.startingServantIds ? { startingServantIds: this.startingServantIds.slice() } : {}),
      ...(this.startingBonusManaByPlayerId ? { startingBonusManaByPlayerId: { ...this.startingBonusManaByPlayerId } } : {}),
      ...(this.startingPseudoVpByPlayerId ? { startingPseudoVpByPlayerId: { ...this.startingPseudoVpByPlayerId } } : {}),
      ...(this.preserveRosterOrder ? { preserveRosterOrder: true } : {}),
      ...(this.randomizeInitialSeats ? { randomizeInitialSeats: true } : {}),
      ...(this.manualAiSteps ? {manualAiSteps:true}:{}),
      ...(this.initialAutoSkipAiHostDirectives ? {autoSkipAiHostDirectives:true}:{}),
      ...(this.soloDefaultAiConfig ? {soloDefaultAiConfig:{...this.soloDefaultAiConfig}}:{}),
      ...(this.draftState ? { draft: structuredClone(this.draftState) } : {}),
      ...(this.session ? { session: this.session.serializeSession(copyReplaySnapshots) } : {}),
    };
  }

  private requireClient(clientId: string): RoomClient {
    const client = this.clients.find((candidate) => candidate.id === clientId);
    if (!client) throw new Error(`Unknown client: ${clientId}`);
    return client;
  }

  private requireHost(clientId: string): void {
    if (clientId !== this.hostClientId) throw new Error('Host permission required');
  }
}

export function createMatchRoom(config?: MatchRoomConfig, environment?: 'local_offline'): MatchRoom {
  // Opaque per-seat keys survive reconnects without exposing a room, player or credential.
  const local = environment === 'local_offline';
  const ids = !local && globalThis.crypto?.randomUUID
    ? Array.from({length:7}, () => 'trace-' + globalThis.crypto.randomUUID()) : undefined;
  return new MatchRoom(config, local, ids);
}

export { applyMatchRoomLobbyCommand } from './match-room-commands';

function validateStartingServantIds(ids: readonly string[]): void {
  if (!Array.isArray(ids) || ids.length !== 7 || new Set(ids).size !== 7) {
    throw new Error('Starting servant pool must contain exactly seven distinct registered servants');
  }
  const playable = new Set(listPlayableStartingServantIds());
  for (const id of ids) {
    if (typeof id !== 'string' || !playable.has(id)) {
      throw new Error(`Starting servant pool contains an unavailable servant: ${String(id)}`);
    }
  }
}

function validateDraftSnapshot(status: RoomStatus, draft: MatchRoomSnapshot['draft']): void {
  if (status !== 'draft') {
    if (draft !== undefined) throw new Error('Unexpected draft state for non-draft room');
    return;
  }
  if (!draft || typeof draft !== 'object') throw new Error('Missing draft state for room in draft status');
  const { mode, masterChoiceCount, servantChoiceCount, remainingServantPool, deadlineAt, seats } = draft;
  const resolvedMode: DraftMode = mode ?? 'classic';
  if (
    !DRAFT_MODES.includes(resolvedMode) ||
    typeof masterChoiceCount !== 'number' || !Number.isInteger(masterChoiceCount) || masterChoiceCount < 1 || masterChoiceCount > 4 ||
    typeof servantChoiceCount !== 'number' || !Number.isInteger(servantChoiceCount) ||
    (resolvedMode === 'classic' ? (servantChoiceCount < 3 || servantChoiceCount > 5) : servantChoiceCount !== 1) ||
    (remainingServantPool !== undefined && !Array.isArray(remainingServantPool)) ||
    (deadlineAt !== null && (typeof deadlineAt !== 'number' || !Number.isFinite(deadlineAt))) ||
    !Array.isArray(seats) || seats.length !== 7
  ) {
    throw new Error('Malformed draft snapshot metadata or seat count');
  }
  const playableMasters = new Set(listPlayableStartingMasterIds());
  const playableServants = new Set(listPlayableStartingServantIds());
  const seenSeats = new Set<number>();
  const seenMasters = new Set<string>();
  const seenServants = new Set<string>();
  for (const s of seats) {
    const validServantCount = resolvedMode === 'saint_quartz_3x'
      ? Array.isArray(s?.servantChoices) && s.servantChoices.length >= 1
      : Array.isArray(s?.servantChoices) && s.servantChoices.length === servantChoiceCount;
    if (
      !s || typeof s !== 'object' ||
      typeof s.seat !== 'number' || !Number.isInteger(s.seat) || s.seat < 1 || s.seat > 7 || seenSeats.has(s.seat) ||
      s.playerId !== `p${s.seat}` ||
      !['pick_master', 'pick_servant', 'locked'].includes(s.stage) ||
      !Array.isArray(s.masterChoices) || s.masterChoices.length !== masterChoiceCount ||
      !validServantCount
    ) {
      throw new Error('Malformed draft seat in snapshot');
    }
    if (s.saintQuartz !== undefined && (!Number.isSafeInteger(s.saintQuartz) || s.saintQuartz < 0)) {
      throw new Error('Invalid Saint Quartz balance in draft snapshot');
    }
    if (s.purchased !== undefined) {
      const p = s.purchased;
      if (
        !p || typeof p !== 'object' ||
        !Number.isSafeInteger(p.extra_servant) || p.extra_servant < 0 ||
        !Number.isSafeInteger(p.extra_mana) || p.extra_mana < 0 ||
        !Number.isSafeInteger(p.pseudo_vp) || p.pseudo_vp < 0
      ) {
        throw new Error('Invalid Saint Quartz purchase record in draft snapshot');
      }
    }
    seenSeats.add(s.seat);
    for (const mid of s.masterChoices) {
      if (typeof mid !== 'string' || !playableMasters.has(mid) || seenMasters.has(mid)) {
        throw new Error('Invalid or duplicate master choice in draft snapshot');
      }
      seenMasters.add(mid);
    }
    for (const sid of s.servantChoices) {
      if (typeof sid !== 'string' || !playableServants.has(sid) || seenServants.has(sid)) {
        throw new Error('Invalid or duplicate servant choice in draft snapshot');
      }
      seenServants.add(sid);
    }
    if (s.stage === 'pick_master') {
      if (s.lockedMasterId !== undefined || s.lockedServantId !== undefined) {
        throw new Error('Unexpected locked character in pick_master stage');
      }
    } else if (s.stage === 'pick_servant') {
      if (typeof s.lockedMasterId !== 'string' || !s.masterChoices.includes(s.lockedMasterId) || s.lockedServantId !== undefined) {
        throw new Error('Invalid lock state in pick_servant stage');
      }
    } else {
      if (
        typeof s.lockedMasterId !== 'string' || !s.masterChoices.includes(s.lockedMasterId) ||
        typeof s.lockedServantId !== 'string' || !s.servantChoices.includes(s.lockedServantId)
      ) {
        throw new Error('Invalid lock state in locked stage');
      }
    }
  }
  if (remainingServantPool !== undefined) {
    for (const sid of remainingServantPool) {
      if (typeof sid !== 'string' || !playableServants.has(sid) || seenServants.has(sid)) {
        throw new Error('Invalid or duplicate servant in remaining draft pool');
      }
      seenServants.add(sid);
    }
  }
}

export function restoreMatchRoom(
  snapshot: MatchRoomSnapshot,
  persistence: Pick<MatchSessionConfig, 'persistenceSecret' | 'persistenceScope' | 'restorePackKind'> = {},
  reconcileReplayTrust = true,
  inputSource: MatchSnapshotInputSource = 'in_process',
  environment?: 'local_offline',
): MatchRoom {
  if (snapshot.version !== 1) throw new Error(`Unsupported MatchRoom snapshot version: ${snapshot.version}`);
  const persistenceScope = persistence.persistenceScope ?? resolveOpponentCloseToOnePersistenceScope(snapshot.roomId);
  const eventPoolId = snapshot.eventPoolId === undefined ? LEGACY_IMPLICIT_EVENT_POOL_ID : snapshot.eventPoolId;
  const room = new MatchRoom({
    roomId: snapshot.roomId,
    ...(snapshot.roomName ? { roomName: snapshot.roomName } : {}),
    seed: snapshot.seed,
    eventPoolId,
    ...(snapshot.startingMasterIds !== undefined ? { startingMasterIds: snapshot.startingMasterIds } : {}),
    ...(snapshot.startingServantIds !== undefined ? { startingServantIds: snapshot.startingServantIds } : {}),
    ...(snapshot.startingBonusManaByPlayerId !== undefined ? { startingBonusManaByPlayerId: snapshot.startingBonusManaByPlayerId } : {}),
    ...(snapshot.startingPseudoVpByPlayerId !== undefined ? { startingPseudoVpByPlayerId: snapshot.startingPseudoVpByPlayerId } : {}),
    ...(snapshot.preserveRosterOrder ? { preserveRosterOrder: true } : {}),
    ...(snapshot.randomizeInitialSeats === true ? { randomizeInitialSeats: true } : {}),
    ...(snapshot.manualAiSteps ? {manualAiSteps:true}:{}),
    ...(snapshot.autoSkipAiHostDirectives ? {autoSkipAiHostDirectives:true}:{}),
    ...(snapshot.soloDefaultAiConfig ? {soloDefaultAiConfig:snapshot.soloDefaultAiConfig}:{}),
    ...(snapshot.session?.offlineReplaySnapshots === 'none' ? { offlineReplaySnapshots: 'none' as const } : {}),
    hostClientId: snapshot.hostClientId,
    ...persistence,
    persistenceScope,
  }, environment === 'local_offline', snapshot.telemetrySeatIds);
  const persistenceContext = room.getPersistenceContext();
  room.restoreClients(snapshot.clients);
  const restoredSession = snapshot.session
    ? restoreMatchSession(snapshot.session, persistenceContext, false, inputSource, environment)
    : undefined;
  if (restoredSession && restoredSession.eventPoolId !== eventPoolId) {
    throw new Error('Restored event pool does not match the authenticated match selection');
  }
  if (restoredSession && snapshot.startingMasterIds !== undefined) {
    const selected = new Set(snapshot.startingMasterIds);
    // Restore has already authenticated the current session logs. The opening
    // roster survives identity replacement and queued/pruned replay checkpoints.
    const openingRecords = restoredSession.logs.filter(entry => entry.type === 'session_start');
    const rows: unknown = openingRecords[0]?.payload?.pairings;
    const playerIds = new Set(restoredSession.state.players.map(player => player.id));
    const openingMasters = new Set<string>();
    const openingSeats = new Set<string>();
    const valid = openingRecords.length === 1 && Array.isArray(rows) && rows.length === selected.size &&
      playerIds.size === selected.size && rows.every((row: unknown) => {
        if (typeof row !== 'object' || row === null) return false;
        const { playerId, master } = row as { playerId?: unknown; master?: unknown };
        if (typeof playerId !== 'string' || typeof master !== 'string' || !playerIds.has(playerId) ||
            !selected.has(master) || openingSeats.has(playerId) || openingMasters.has(master)) return false;
        openingSeats.add(playerId);
        openingMasters.add(master);
        return true;
      });
    if (!valid || snapshot.seed !== restoredSession.seed) {
      throw new Error('Restored master roster does not match the selected starting master pool');
    }
  }
  validateDraftSnapshot(snapshot.status, snapshot.draft);
  if (restoredSession && snapshot.startingServantIds !== undefined) {
    const selectedServants = new Set(snapshot.startingServantIds);
    const openingRecords = restoredSession.logs.filter(entry => entry.type === 'session_start');
    const rows: unknown = openingRecords[0]?.payload?.pairings;
    const seenServants = new Set<string>();
    const validServants =
      openingRecords.length === 1 &&
      Array.isArray(rows) &&
      rows.length === selectedServants.size &&
      rows.every((row: unknown) => {
        if (typeof row !== 'object' || row === null) return false;
        const { servant } = row as { servant?: unknown };
        if (typeof servant !== 'string' || !selectedServants.has(servant) || seenServants.has(servant)) return false;
        seenServants.add(servant);
        return true;
      });
    if (!validServants) {
      throw new Error('Restored servant roster does not match the selected starting servant pool');
    }
  }
  if(restoredSession && restoredSession.manualAiSteps!==room.manualAiSteps)throw new Error('Restored AI stepping mode does not match signed session');
  room.status = snapshot.status;
  room.seats = structuredClone(snapshot.seats);
  const allowInlineHabitProfile = environment === 'local_offline';
  for(const seat of room.seats) if(seat.aiConfig){
    if(seat.controller!=='ai')delete seat.aiConfig;
    else seat.aiConfig=validateRoomAiSeatConfig(seat.aiConfig, { allowInlineHabitProfile });
  }
  if (snapshot.draft) {
    (room as unknown as { draftState: MatchRoomSnapshot['draft'] }).draftState = structuredClone(snapshot.draft);
  }
  room.session = restoredSession;
  // Bulk restore deliberately defers execution until every room has validated.
  if (reconcileReplayTrust) {
    restoredSession?.reconcileReplayPersistenceTrust();
    room.resumeRestoredBoundary();
  }
  return room;
}
