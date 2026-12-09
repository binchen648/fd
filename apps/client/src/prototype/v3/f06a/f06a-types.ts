import type {
  ClientAvailableAction,
  ClientInteractionWindow,
  InspectableCard,
  PlaytestClientFixture,
} from '../../../state/playtest-fixture-loader';
import type { MatchSessionLogEntry } from '@fd/rules/match-session';

/* ============================================================================
 * F06-A Authoritative Frontend View Models
 * Strictly observational: NEVER re-computes battle winners, NEVER fabricates
 * missing breakdown numbers, NEVER leaks private/hidden cards across viewers.
 * ============================================================================ */

export interface F06APendingDecisionModel {
  windowId: string;
  kind: ClientInteractionWindow['kind'] | 'pending_reveal';
  title: string;
  actorPlayerId: string;
  actorLabel: string;
  isSelfController: boolean;
  isMandatory: boolean;
  sourceCardId?: string;
  sourceCard?: InspectableCard;
  minSelections?: number;
  maxSelections?: number;
  selectedCount: number;
  candidateCount: number;
  declineAction?: ClientAvailableAction;
  unavailableReasonZh?: string;
}

export interface F06ACombatParticipant {
  playerId: string;
  displayName: string;
  seat?: number;
  isSelf?: boolean;
  isNpc?: boolean;
  avatarUrl?: string;
  publicAttackCards: readonly InspectableCard[];
  hiddenCardCount: number;
  terrainBonus?: number;
  basePower?: number;
  totalModifier?: number;
  effectivePower?: number;
  modifiers?: ReadonlyArray<{ label: string; value: number; sourceCardId?: string }>;
  effectDefeated: boolean;
  immuneOrNegated?: string[];
  ineligibleReasonZh?: string;
  rawTokens?: unknown;
  residualCards: readonly InspectableCard[];
}

export interface F06ACombatSpotlightModel {
  locationId: string;
  locationName: string;
  round: number;
  phaseLabel: string;
  contestVp?: number;
  reconVp?: number;
  events: ReadonlyArray<{ id: string; label: string; card: InspectableCard }>;
  participants: readonly F06ACombatParticipant[];
}

export type F06ABattleOutcomeKind = 'winner' | 'non_winner' | 'effect_defeated' | 'suppressed';

export interface F06AVpSourceItem {
  kind: 'event' | 'contest' | 'ability' | 'other';
  label: string;
  value: number;
}

export interface F06ABattleSettlementParticipant {
  playerId: string;
  displayName: string;
  isNpc?: boolean;
  publicCards: readonly InspectableCard[];
  hiddenCardCount: number;
  /** Undefined when Runtime does not project itemized breakdown (UI shows explicit notice, never fabricates). */
  basePower?: number;
  terrainBonus?: number;
  abilityModifier?: number;
  otherModifier?: number;
  effectivePower?: number;
  modifiers?: ReadonlyArray<{ label: string; value: number; sourceCardId?: string }>;
  eligibleToWin: boolean;
  ineligibleReasonZh?: string;
  outcomeKind: F06ABattleOutcomeKind;
  statusTags?: readonly string[];
  vpGained: number;
  vpSources: readonly F06AVpSourceItem[];
  notes?: readonly string[];
}

export interface F06ABattleSettlementRecord {
  id: string;
  round: number;
  battlefieldId: string;
  battlefieldName: string;
  phaseLabel: string;
  participants: readonly F06ABattleSettlementParticipant[];
  summaryNoteZh?: string;
}

export interface F06ARoundSummaryRecord {
  round: number;
  vpChanges: ReadonlyArray<{
    playerId: string;
    displayName: string;
    delta: number;
    sources: readonly string[];
  }>;
  battles: readonly F06ABattleSettlementRecord[];
  residualChanges: ReadonlyArray<{ id: string; label: string; cardId?: string }>;
  tokenChanges: ReadonlyArray<{ id: string; label: string }>;
  keyAbilityLogs: readonly F06ATraceableLogEntry[];
  eliminations: ReadonlyArray<{ playerId: string; displayName: string; reasonZh: string }>;
}

export interface F06ATraceableLogEntry {
  id: string;
  round?: number;
  phase?: string;
  type: string;
  message: string;
  actorPlayerId?: string;
  actorLabel?: string;
  sourceCardId?: string;
  sourceCard?: InspectableCard;
  abilityLabel?: string;
  locationId?: string;
  locationLabel?: string;
  targetPlayerIds?: readonly string[];
  battleResultId?: string;
  deltaSummary?: string;
}

const LOCATION_LABELS: Record<string, string> = {
  magic_workshop: '魔术工房',
  miyama_town: '深山町',
  shinto: '新都',
  recon: '侦察',
};

export function resolveLocationLabel(locationId: string, map?: ReadonlyMap<string, string>): string {
  return map?.get(locationId) ?? LOCATION_LABELS[locationId] ?? locationId;
}

/**
 * A1: Builds unified pending decision / multi-player response status model
 * strictly from authoritative interactionWindows, availableActions, and viewer identity.
 */
export function buildPendingDecisionModel(params: {
  interactionWindows: readonly ClientInteractionWindow[];
  availableActions: readonly ClientAvailableAction[];
  cardsById: ReadonlyMap<string, InspectableCard>;
  playerLabelById: ReadonlyMap<string, string>;
  viewerPlayerId?: string;
  priorityPlayerId?: string;
  isSpectator: boolean;
  selectedTargetsByWindow: Record<string, string[]>;
  pendingRevealName?: string;
  backendRejection?: string;
}): F06APendingDecisionModel | null {
  const win = params.interactionWindows[0];
  if (!win && !params.pendingRevealName) return null;

  if (!win && params.pendingRevealName) {
    const actorId = params.priorityPlayerId ?? '';
    return {
      windowId: 'pending-reveal',
      kind: 'pending_reveal',
      title: `待结算揭示：${params.pendingRevealName}`,
      actorPlayerId: actorId,
      actorLabel: params.playerLabelById.get(actorId) ?? (actorId || '当前优先权玩家'),
      isSelfController: !params.isSpectator && Boolean(params.viewerPlayerId && actorId === params.viewerPlayerId),
      isMandatory: false,
      selectedCount: 0,
      candidateCount: 0,
      unavailableReasonZh: params.backendRejection,
    };
  }

  if (!win) return null;
  const isSelfController =
    !params.isSpectator &&
    Boolean(params.viewerPlayerId && win.controllerId === params.viewerPlayerId);
  const declineAction = isSelfController
    ? [...win.actions, ...params.availableActions].find(
        (a) => a.backendCommand?.type === 'decline_this_window',
      )
    : undefined;
  const sourceCard = win.sourceCardInstanceId
    ? params.cardsById.get(win.sourceCardInstanceId)
    : undefined;
  const selectedCount = (params.selectedTargetsByWindow[win.id] ?? []).length;

  return {
    windowId: win.id,
    kind: win.kind,
    title: win.title,
    actorPlayerId: win.controllerId,
    actorLabel: params.playerLabelById.get(win.controllerId) ?? win.controllerId,
    isSelfController,
    isMandatory: !declineAction,
    sourceCardId: win.sourceCardInstanceId,
    sourceCard: sourceCard && sourceCard.visibility !== '暗置' ? sourceCard : undefined,
    minSelections: win.min,
    maxSelections: win.max,
    selectedCount,
    candidateCount: win.candidates?.length ?? 0,
    declineAction,
    unavailableReasonZh: params.backendRejection,
  };
}

/**
 * A3: Adapts authoritative MatchSession `battleHistory` entries into F06ABattleSettlementRecord[].
 * Never re-computes winners or invents missing power terms.
 */
export function adaptBattleHistoryRecords(params: {
  rawBattleHistory: readonly Record<string, unknown>[];
  playerLabelById: ReadonlyMap<string, string>;
  locationLabelById: ReadonlyMap<string, string>;
  cardsById: ReadonlyMap<string, InspectableCard>;
  playersById: ReadonlyMap<string, PlaytestClientFixture['players'][number]>;
}): F06ABattleSettlementRecord[] {
  return params.rawBattleHistory.map((raw, idx) => {
    const round = typeof raw.round === 'number' ? raw.round : idx + 1;
    const battlefieldId = typeof raw.battlefieldId === 'string' ? raw.battlefieldId : 'unknown';
    const battlefieldName = resolveLocationLabel(battlefieldId, params.locationLabelById);
    const winnerIds = new Set<string>(
      Array.isArray(raw.winnerPlayerIds)
        ? raw.winnerPlayerIds.filter((v): v is string => typeof v === 'string')
        : typeof raw.winnerPlayerId === 'string'
          ? [raw.winnerPlayerId]
          : [],
    );
    const excludedIds = new Set<string>(
      Array.isArray(raw.excludedPlayerIds)
        ? raw.excludedPlayerIds.filter((v): v is string => typeof v === 'string')
        : [],
    );
    const defeatedIds = new Set<string>(
      Array.isArray(raw.presenceConcealmentDefeatedPlayerIds)
        ? raw.presenceConcealmentDefeatedPlayerIds.filter((v): v is string => typeof v === 'string')
        : [],
    );
    const suppressedIds = new Set<string>(
      Array.isArray(raw.lossEffectSuppressedPlayerIds)
        ? raw.lossEffectSuppressedPlayerIds.filter((v): v is string => typeof v === 'string')
        : [],
    );

    const rawBreakdowns = Array.isArray(raw.participantBreakdowns)
      ? (raw.participantBreakdowns as Array<Record<string, unknown>>)
      : [];

    const participants: F06ABattleSettlementParticipant[] = rawBreakdowns.map((entry) => {
      const pid = typeof entry.playerId === 'string' ? entry.playerId : 'unknown';
      const player = params.playersById.get(pid);
      const isWinner = winnerIds.has(pid);
      const isExcluded = excludedIds.has(pid);
      const isDefeated = defeatedIds.has(pid) || Boolean(player?.effectDefeated);
      const isSuppressed = suppressedIds.has(pid);

      const outcomeKind: F06ABattleOutcomeKind = isWinner
        ? 'winner'
        : isDefeated
          ? 'effect_defeated'
          : isSuppressed
            ? 'suppressed'
            : 'non_winner';

      const modifiers = Array.isArray(entry.modifiers)
        ? (entry.modifiers as Array<Record<string, unknown>>)
            .filter((m) => typeof m.value === 'number')
            .map((m) => ({
              label:
                typeof m.label === 'string'
                  ? m.label
                  : typeof m.source === 'string'
                    ? m.source
                    : '修正',
              value: m.value as number,
              sourceCardId: typeof m.sourceCardId === 'string' ? m.sourceCardId : undefined,
            }))
        : undefined;

      const publicCards = (player?.attackAreaCardIds ?? [])
        .map((cid) => params.cardsById.get(cid))
        .filter((c): c is InspectableCard => Boolean(c && c.visibility !== '暗置'));

      const statusTags: string[] = [];
      if (isSuppressed) statusTags.push('败北效果免疫');
      if (isExcluded) statusTags.push('规则失去胜出资格');

      return {
        playerId: pid,
        displayName: params.playerLabelById.get(pid) ?? pid,
        publicCards,
        hiddenCardCount: 0,
        basePower: typeof entry.basePower === 'number' ? entry.basePower : undefined,
        abilityModifier: typeof entry.totalModifier === 'number' ? entry.totalModifier : undefined,
        effectivePower: typeof entry.effectivePower === 'number' ? entry.effectivePower : undefined,
        modifiers,
        eligibleToWin: !isExcluded && !isDefeated,
        ineligibleReasonZh: isExcluded ? '受规则/效果影响失去本场胜出资格' : undefined,
        outcomeKind,
        statusTags,
        vpGained: 0,
        vpSources: [],
      };
    });

    return {
      id: `battle:${round}:${battlefieldId}:${idx}`,
      round,
      battlefieldId,
      battlefieldName,
      phaseLabel: '战斗结算',
      participants,
    };
  });
}

/**
 * A5: Adapts structured MatchSession logs into privacy-safe traceable log entries.
 * NEVER guesses targets or hidden identities from natural-language message strings.
 */
export function adaptTraceableLogs(params: {
  rawLogs: ReadonlyArray<MatchSessionLogEntry | { id: string; type: string; message: string }>;
  cardsById: ReadonlyMap<string, InspectableCard>;
  playerLabelById: ReadonlyMap<string, string>;
  locationLabelById: ReadonlyMap<string, string>;
}): F06ATraceableLogEntry[] {
  return params.rawLogs.map((entry) => {
    const full = entry as Partial<MatchSessionLogEntry>;
    const payload = (full.payload ?? {}) as Record<string, unknown>;
    const actorPlayerId =
      typeof full.playerId === 'string'
        ? full.playerId
        : typeof payload.playerId === 'string'
          ? payload.playerId
          : typeof payload.actorPlayerId === 'string'
            ? payload.actorPlayerId
            : undefined;

    const rawCardId =
      typeof payload.cardInstanceId === 'string'
        ? payload.cardInstanceId
        : typeof payload.sourceCardInstanceId === 'string'
          ? payload.sourceCardInstanceId
          : undefined;
    const candidateCard = rawCardId ? params.cardsById.get(rawCardId) : undefined;
    // Privacy guard: never expose hidden/secret card references via log tracing
    const safeCard =
      candidateCard && candidateCard.visibility !== '暗置' && candidateCard.definitionId !== 'hidden-event'
        ? candidateCard
        : undefined;

    const locationId =
      typeof payload.locationId === 'string'
        ? payload.locationId
        : typeof payload.battlefieldId === 'string'
          ? payload.battlefieldId
          : undefined;

    const targetPlayerIds = Array.isArray(payload.targetPlayerIds)
      ? payload.targetPlayerIds.filter((v): v is string => typeof v === 'string')
      : typeof payload.targetPlayerId === 'string'
        ? [payload.targetPlayerId]
        : undefined;

    const deltaSummary =
      typeof payload.vpDelta === 'number' && payload.vpDelta !== 0
        ? `VP ${payload.vpDelta > 0 ? `+${payload.vpDelta}` : payload.vpDelta}`
        : typeof payload.powerDelta === 'number' && payload.powerDelta !== 0
          ? `威力 ${payload.powerDelta > 0 ? `+${payload.powerDelta}` : payload.powerDelta}`
          : typeof payload.manaDelta === 'number' && payload.manaDelta !== 0
            ? `魔力 ${payload.manaDelta > 0 ? `+${payload.manaDelta}` : payload.manaDelta}`
            : undefined;

    return {
      id: entry.id,
      round: typeof full.round === 'number' ? full.round : undefined,
      phase: typeof full.phase === 'string' ? full.phase : undefined,
      type: entry.type,
      message: entry.message,
      actorPlayerId,
      actorLabel: actorPlayerId ? (params.playerLabelById.get(actorPlayerId) ?? actorPlayerId) : undefined,
      sourceCardId: safeCard?.instanceId,
      sourceCard: safeCard,
      abilityLabel: typeof payload.abilityId === 'string' ? payload.abilityId : undefined,
      locationId,
      locationLabel: locationId ? resolveLocationLabel(locationId, params.locationLabelById) : undefined,
      targetPlayerIds,
      battleResultId: typeof payload.resultId === 'string' ? payload.resultId : undefined,
      deltaSummary,
    };
  });
}

/**
 * A4: Groups authoritative battle records and logs by round for Round History queries.
 */
export function buildRoundSummaries(params: {
  currentRound: number;
  battles: readonly F06ABattleSettlementRecord[];
  logs: readonly F06ATraceableLogEntry[];
}): F06ARoundSummaryRecord[] {
  const roundSet = new Set<number>();
  if (params.currentRound > 0) roundSet.add(params.currentRound);
  for (const b of params.battles) roundSet.add(b.round);
  for (const l of params.logs) {
    if (l.round !== undefined) roundSet.add(l.round);
  }

  return [...roundSet]
    .sort((a, b) => b - a)
    .map((round) => {
      const roundBattles = params.battles.filter((b) => b.round === round);
      const roundLogs = params.logs.filter((l) => l.round === round);
      const vpMap = new Map<string, { displayName: string; delta: number; sources: string[] }>();
      for (const b of roundBattles) {
        for (const p of b.participants) {
          if (p.vpGained === 0) continue;
          const prev = vpMap.get(p.playerId) ?? { displayName: p.displayName, delta: 0, sources: [] };
          prev.delta += p.vpGained;
          for (const s of p.vpSources) prev.sources.push(`${s.label} ${s.value >= 0 ? `+${s.value}` : s.value}`);
          vpMap.set(p.playerId, prev);
        }
      }
      const keyAbilityLogs = roundLogs
        .filter((l) => l.type.includes('ability') || l.type.includes('passive') || l.type.includes('battle'))
        .slice(-8);

      return {
        round,
        vpChanges: [...vpMap.entries()].map(([playerId, info]) => ({ playerId, ...info })),
        battles: roundBattles,
        residualChanges: [],
        tokenChanges: [],
        keyAbilityLogs,
        eliminations: [],
      };
    });
}
