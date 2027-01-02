import {explainBattle,originText,powerReason} from '../battle-explanation';
import {isOpeningHandRefill, automaticJournalRows, replacedAutomaticReceipts, journalRows, situationEffects, publicBoardEvent } from './journal-receipts';
import { describeLog, knownRefs, publicFace, type JournalCategory } from './battle-journal';
import { isHiddenSecretCard } from '../f05d/f05d-card-meta';
import { interactionFace, interactionTitle } from '../target-choice-display';
import { paymentMirror } from '../table-action-owners';
import type {
  ClientAvailableAction,
  ClientInteractionWindow,
  InspectableCard,
  PlaytestClientFixture,
} from '../../../state/playtest-fixture-loader';
import type { MatchClientState, MatchSessionLogEntry } from '@fd/rules/match-session';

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
  abilityModifier?: number;
  otherModifier?: number;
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
  totalModifier?: number;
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
  impactIds?: readonly string[];
  impactSummary?: string;
  impactBySeat?: Record<string,string>;
  effectControllerId?: string;
  personalNotice?: {recipient:string;text:string;restrictionId?:string};
  receiptId?: string;
  privateOnly?: boolean;
  /** Remains in history and authoritative data, but does not enter the ticker. */
  silent?: boolean;
  visualSeq?: number;
  visualSpeech?: string;
  /** An action opening cue, not a committed effect or required input. */
  presentationOnly?: boolean;
  settledNodes?: readonly string[];
  award?: number;
  abilityChanges?: {player:string;resource:'mana'|'vp';amount:number;label:string}[];
  resourceChange?: {resource:'mana'|'vp'; before:number; after:number; label:string; scoreId?:string};
  category?: JournalCategory;
  targets?: readonly {id:string;label:string}[];
  locations?: readonly {id:string;label:string}[];
  affectedCards?: readonly InspectableCard[];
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
  participantIds?: readonly string[];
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
  const decisions = params.interactionWindows.filter(w => !paymentMirror(w));
  const win = decisions.find(w => w.controllerId === params.viewerPlayerId) ?? decisions[0];
  if (!win && !params.pendingRevealName) return null;

  if (!win && params.pendingRevealName) {
    return {
      windowId: 'pending-reveal',
      kind: 'pending_reveal',
      title: `翻开：${params.pendingRevealName}`,
      actorPlayerId: '',
      actorLabel: '其他玩家',
      isSelfController: false,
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
        (a) => a.ownerPlayerId === params.viewerPlayerId && a.backendCommand?.type === 'decline_this_window' && a.backendCommand.windowId === win.id,
      )
    : undefined;
  const sourceCard = win.sourceCardInstanceId
    ? interactionFace(params.cardsById.get(win.sourceCardInstanceId), params.viewerPlayerId)
    : undefined;
  const selectedCount = (params.selectedTargetsByWindow[win.id] ?? []).length;

  return {
    windowId: win.id,
    kind: win.kind,
    title: isSelfController ? interactionTitle(win, params.cardsById, params.viewerPlayerId) : '',
    actorPlayerId: win.controllerId,
    actorLabel: params.playerLabelById.get(win.controllerId) ?? '其他玩家',
    isSelfController,
    isMandatory: !declineAction,
    sourceCardId: isSelfController ? sourceCard?.instanceId : undefined,
    sourceCard: isSelfController ? sourceCard : undefined,
    minSelections: isSelfController ? win.min : undefined,
    maxSelections: isSelfController ? win.max : undefined,
    selectedCount: isSelfController ? selectedCount : 0,
    candidateCount: isSelfController ? (win.candidates?.length ?? 0) : 0,
    declineAction,
    unavailableReasonZh: isSelfController ? params.backendRejection : undefined,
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
      const explanation=explainBattle(raw,pid);
      const {excluded:isExcluded,defeated:isDefeated,reason}=explanation;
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
              label: powerReason({...m,label:typeof m.label==='string'?m.label:'',
                source:typeof m.source==='string'?m.source:undefined}),
              value: m.value as number,
              sourceCardId: typeof m.sourceCardId === 'string' ? m.sourceCardId : undefined,
            }))
        : undefined;

      const publicCards = (player?.attackAreaCardIds ?? [])
        .map((cid) => params.cardsById.get(cid))
        .filter((c): c is InspectableCard => Boolean(c && c.visibility === '公开' && !isHiddenSecretCard(c)));

      const paid = raw.publicAwards instanceof Map ? raw.publicAwards.get(pid) : undefined;
      const vpSources:F06AVpSourceItem[]=[];
      if (paid?.win) vpSources.push({kind:'other',label:'胜利',value:paid.win});
      if (paid?.place) vpSources.push({kind:'contest',label:'地点',value:paid.place});
      for (const part of paid?.special??[]) vpSources.push({kind:'other',...part});
      const statusTags: string[] = [];
      if (isSuppressed && isDefeated) statusTags.push('战败后效果被抑制');
      const notes=[...explanation.notes];
      if (!isExcluded && reason) notes.unshift(reason);
      const omission=originText(entry.terrainOmittedBy);
      if (omission) notes.push(omission+' · 地利不计入合计威力');

      return {
        playerId: pid,
        displayName: params.playerLabelById.get(pid) ?? pid,
        publicCards,
        hiddenCardCount: 0,
        basePower: typeof entry.basePower === 'number' ? entry.basePower : undefined,
        // Aggregate includes terrain and events. Keep category slots empty unless explicitly projected.
        terrainBonus: typeof entry.terrainBonus === 'number' ? entry.terrainBonus : undefined,
        abilityModifier: typeof entry.abilityModifier === 'number' ? entry.abilityModifier : undefined,
        otherModifier: typeof entry.otherModifier === 'number' ? entry.otherModifier : undefined,
        totalModifier: typeof entry.totalModifier === 'number' ? entry.totalModifier : undefined,
        effectivePower: typeof entry.effectivePower === 'number' ? entry.effectivePower : undefined,
        modifiers,
        eligibleToWin: !isExcluded && !isDefeated,
        ineligibleReasonZh: isExcluded ? reason : undefined,
        notes,
        outcomeKind,
        statusTags,
        vpGained: vpSources.reduce((sum,r)=>sum+r.value,0),
        vpSources,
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
const visibleMatchFacts = new Set([
  'round_start', 'round_restarted', 'round_end', 'phase_started',
  'player_deployed', 'player_moved', 'workshop_deployment_mana_awarded',
  'event_placed', 'event_revealed', 'situation_applied',
  'play_public', 'play_hidden', 'ability_activated', 'passive_triggered', 'ability_negated',
  'cards_drawn', 'attached_card_returned',
  'temporary_remove_returned', 'recon_vp', 'location_vp', 'effect_vp',
  'battle_decisions_completed', 'standard_round_end_resolved', 'elimination_batch_resolved', 'final_scoring',
]);

export function adaptTraceableLogs(params: {
  rawLogs: ReadonlyArray<MatchSessionLogEntry | { id: string; type: string; message: string }>;
  match?: Pick<MatchClientState,'round'|'currentEventPlacements'|'currentSituation'>;
  cardsById: ReadonlyMap<string, InspectableCard>;
  playerLabelById: ReadonlyMap<string, string>;
  locationLabelById: ReadonlyMap<string, string>;
}): F06ATraceableLogEntry[] {
  const seen = new Set<string>();
  const replaced = replacedAutomaticReceipts(params.rawLogs.filter((entry):entry is MatchSessionLogEntry=>'round' in entry));
  return params.rawLogs.flatMap((entry): F06ATraceableLogEntry[] => {
    if (entry.type!=='automatic_settlement' && replaced.has(entry.id)) return [];
    if (seen.has(entry.id)) return [];
    seen.add(entry.id);
    if ('round' in entry) {
      const auto=automaticJournalRows(entry,params).filter(row=>{
        if (seen.has(row.id)) return false;
        seen.add(row.id);
        return true;
      });
      if (Array.isArray(entry.payload?.automaticFacts)) {
        if (entry.type==='situation_applied' && typeof entry.payload.name==='string' && entry.payload.name.length>0) {
          return [{id:entry.id,round:entry.round,phase:entry.phase,type:entry.type,category:'action',
            message:'局势生效 · 《'+entry.payload.name+'》'},...auto];
        }
        // A dispatch can carry both automatic settlement and a separate table journal.
        return entry.type==='dispatch_ok' && Array.isArray(entry.payload.tableJournal)
          ? [...auto,...journalRows(entry,params)] : auto;
      }
      const rows=journalRows(entry,params);
      if (rows.length) return rows;
      if (entry.type==='event_placed' || entry.type==='event_revealed') {
        const event=publicBoardEvent(entry,params.match);
        if (!event) return [];
        const loc=params.locationLabelById.get(event.place);
        if (!loc) return [];
        return [{id:entry.id,receiptId:entry.id,round:entry.round,phase:entry.phase,type:entry.type,
          category:'action',message:loc+' · '+(entry.type==='event_revealed'?'事件翻开':event.extra??'事件揭晓')+
            (event.text?' '+event.text:''),locationId:event.place,locationLabel:loc}];
      }
    }
    // Submission, internal decisions and unknown engine rows are not match facts.
    if (!visibleMatchFacts.has(entry.type)) return [];
    const full = entry as Partial<MatchSessionLogEntry>;
    const payload = (full.payload ?? {}) as Record<string, unknown>;
    if (entry.type==='cards_drawn') {
      const count=Array.isArray(payload.drawn) ? payload.drawn.length : payload.drawCount;
      if (!Number.isSafeInteger(count) || Number(count)<=0) return [];
    }
    const confidential = Boolean(payload.privateSelection || payload.faceDown) ||
      (payload.visibility !== undefined && payload.visibility !== 'public');
    if (confidential && entry.type !== 'play_hidden') return [];
    const situation=params.match?.currentSituation;
    const effects=entry.type==='situation_applied' && situation && full.round===params.match?.round &&
      full.message===situation.id && payload.name===situation.name ? situationEffects(situation) : [];
    const actor = knownRefs(
      [full.playerId ?? payload.actorPlayerId ?? payload.playerId], params.playerLabelById,
    )[0];
    const sourceId = payload.sourceCardInstanceId ?? payload.sourceCardId ??
      (['play_public','ability_activated','passive_triggered'].includes(entry.type) ? payload.cardInstanceId : undefined);
    const safeCard = entry.type === 'play_hidden' ? undefined : publicFace(params, sourceId);
    const placement = payload.placement as {locationId?: unknown; visibility?: {scope?: unknown}} | undefined;
    if (entry.type === 'event_revealed' && placement?.visibility?.scope !== 'public') return [];
    const location = knownRefs([payload.locationId ?? payload.battlefieldId ?? placement?.locationId], params.locationLabelById)[0];
    const targets = entry.type === 'play_hidden' ? [] : knownRefs(
      Array.isArray(payload.targetPlayerIds) ? payload.targetPlayerIds : [payload.targetPlayerId],
      params.playerLabelById,
    );
    const deltas = [
      ['战果', payload.vpDelta], ['威力', payload.powerDelta],
      ['魔力', entry.type === 'workshop_deployment_mana_awarded' ? payload.appliedManaReward : payload.manaDelta],
    ] as const;
    const deltaSummary = entry.type === 'play_hidden' ? undefined : deltas.flatMap(([label, n]) =>
      typeof n === 'number' && Number.isFinite(n) && n !== 0 ? [label + ' ' + (n > 0 ? '+' : '') + n] : [],
    ).join(' · ') || undefined;

    return [{
      id: entry.id,
      round: typeof full.round === 'number' ? full.round : undefined,
      phase: typeof full.phase === 'string' ? full.phase : undefined,
      type: entry.type,
      ...describeLog(entry.type, payload),
      ...(isOpeningHandRefill({type:entry.type,phase:full.phase,payload}) ? {silent:true} : {}),
      ...(entry.type==='situation_applied' && typeof payload.name==='string' && payload.name
        ? {message:['局势生效 · 《'+payload.name+'》',...effects].join(' · ')} : {}),
      actorPlayerId: actor?.id,
      actorLabel: actor?.label,
      sourceCardId: safeCard?.instanceId,
      sourceCard: safeCard,
      locationId: location?.id,
      locationLabel: location?.label,
      targets,
      targetPlayerIds: targets.map(t => t.id),
      battleResultId: typeof payload.resultId === 'string' ? payload.resultId : undefined,
      deltaSummary,
    }];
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
      const paidActors = new Set(roundLogs.filter(l=>l.award!==undefined).map(l=>l.actorPlayerId));
      for (const b of roundBattles) {
        for (const p of b.participants) {
          if (p.vpGained === 0 || paidActors.has(p.playerId)) continue;
          const prev = vpMap.get(p.playerId) ?? { displayName: p.displayName, delta: 0, sources: [] };
          prev.delta += p.vpGained;
          for (const s of p.vpSources) prev.sources.push(`${s.label} ${s.value >= 0 ? `+${s.value}` : s.value}`);
          vpMap.set(p.playerId, prev);
        }
      }
      // A paid receipt supersedes synthetic totals; never add the two together.
      for (const row of roundLogs) {
        if (row.award===undefined || !row.actorPlayerId || !row.actorLabel) continue;
        const old=vpMap.get(row.actorPlayerId) ?? {displayName:row.actorLabel,delta:0,sources:[]};
        old.delta+=row.award;
        old.sources.push(row.message);
        vpMap.set(row.actorPlayerId,old);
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
