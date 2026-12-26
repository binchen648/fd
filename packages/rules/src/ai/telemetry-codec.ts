import type { AbilityCommand, AbilityPlayerView, LegalAction } from '../ability/types';
import type { MatchClientState, ProjectedVisualEvent } from '../match-session';
import type { BattleResultState } from '../schema/game';
import {
  MAX_TRACE_CANDIDATES_PER_SAMPLE,
  type CanonicalAction,
  type PlayerMatchTraceV1,
  type PowerBreakdownRecord,
  type VpSourceKind,
} from './telemetry-types';

type ViewCard = AbilityPlayerView['cards'][number];
type ViewPlayer = AbilityPlayerView['players'][number];

export type TelemetryCommand = AbilityCommand | { type: 'pass_turn' };

const PHASE_INDEX: Readonly<Record<string, number>> = {
  preparation: 0,
  advance: 1,
  action: 2,
  battle: 3,
  cleanup: 4,
};

const DRAFT_ACTION_TYPES = new Set<string>(['stage_attack_card', 'cancel_staged_attack']);

export function isDraftOnlyAction(action: { type: string }): boolean {
  return DRAFT_ACTION_TYPES.has(action.type);
}

function isOwnCard(card: ViewCard, playerId: string): boolean {
  return (card.controllerPlayerId ?? card.ownerPlayerId) === playerId;
}

function isReadableCard(card: ViewCard, playerId: string): boolean {
  return isOwnCard(card, playerId) || (card.publiclyVisible === true && !card.faceDown);
}

function cardSemanticId(card: ViewCard | undefined, playerId: string): string | undefined {
  if (!card || !isReadableCard(card, playerId)) return undefined;
  return card.definitionId ?? card.temporaryAttack?.artDefinitionId ?? card.effectiveName;
}

function findCard(view: AbilityPlayerView, instanceId: string | undefined): ViewCard | undefined {
  if (!instanceId) return undefined;
  return view.cards.find((c) => c.instanceId === instanceId);
}

function activeLeaderId(view: AbilityPlayerView): string | undefined {
  let best: ViewPlayer | undefined;
  for (const p of view.players) {
    if (p.effectDefeated || p.eliminated) continue;
    if (!best || p.vp > best.vp || (p.vp === best.vp && p.seat < best.seat)) {
      best = p;
    }
  }
  return best?.id;
}

export function classifyTargetBucket(
  targetId: string,
  view: AbilityPlayerView,
  playerId: string,
): string {
  if (targetId === playerId) return 'self';
  const self = view.players.find((p) => p.id === playerId);
  const targetPlayer = view.players.find((p) => p.id === targetId);
  if (targetPlayer) {
    const leaderId = activeLeaderId(view);
    if (targetPlayer.id === leaderId) return 'leader';
    if (self?.locationId && targetPlayer.locationId === self.locationId) return 'rival_same_loc';
    const maxPower = Math.max(
      0,
      ...view.players.filter((p) => p.id !== playerId && !p.effectDefeated).map((p) => p.totalPower ?? 0),
    );
    if ((targetPlayer.totalPower ?? 0) >= maxPower && maxPower > 0) return 'rival_high_power';
    return 'other_player';
  }
  const card = findCard(view, targetId);
  if (card) {
    const defId = cardSemanticId(card, playerId);
    if (isOwnCard(card, playerId)) return defId ? `own_card:${defId}` : 'own_card';
    return defId ? `public_card:${defId}` : 'hidden_card';
  }
  if (view.terrainSlots && targetId in view.terrainSlots) {
    return `loc:${targetId}`;
  }
  return 'other_target';
}

function manaCostBucket(cost: number | undefined | null): number | undefined {
  if (cost === undefined || cost === null || !Number.isFinite(cost)) return undefined;
  return Math.max(0, Math.min(12, Math.round(cost)));
}

/**
 * Pure, deterministic state feature extraction strictly from AbilityPlayerView + public MatchClientState.
 * Never inspects opponent face-down/private cards or unrevealed servant definitions.
 */
export function extractCompactStateFeatures(
  view: AbilityPlayerView,
  matchView: Pick<MatchClientState, 'round' | 'phase' | 'priorityPlayerId' | 'publicRouteFacts'>,
  playerId: string,
): Record<string, number> {
  const self = view.players.find((p) => p.id === playerId);
  const activeOpponents = view.players.filter(
    (p) => p.id !== playerId && !p.effectDefeated && !p.eliminated,
  );
  const maxOppVp = activeOpponents.reduce((m, p) => Math.max(m, p.vp), 0);
  const maxOppPower = activeOpponents.reduce((m, p) => Math.max(m, p.totalPower ?? 0), 0);
  const sameLocRivals = self?.locationId
    ? activeOpponents.filter((p) => p.locationId === self.locationId)
    : [];
  const maxSameLocRivalPower = sameLocRivals.reduce((m, p) => Math.max(m, p.totalPower ?? 0), 0);

  let ownHandAttacks = 0;
  let ownHandAffordable = 0;
  let ownSkillActive = 0;
  let ownAttackAreaCount = 0;
  let ownFaceDownAttackCount = 0;
  let publicOppAttackCount = 0;
  const selfMana = self?.mana ?? 0;

  for (const card of view.cards) {
    if (isOwnCard(card, playerId)) {
      if (card.zone === 'hand') {
        if ((card.currentPower ?? 0) > 0) ownHandAttacks += 1;
        if (card.currentManaCost != null && card.currentManaCost <= selfMana) ownHandAffordable += 1;
      } else if (card.zone === 'skill') {
        ownSkillActive += 1;
      } else if (card.zone === 'attack_area') {
        ownAttackAreaCount += 1;
        if (card.faceDown) ownFaceDownAttackCount += 1;
      }
    } else if (card.publiclyVisible === true && !card.faceDown && card.zone === 'attack_area') {
      publicOppAttackCount += 1;
    }
  }

  const selfVp = self?.vp ?? 0;
  const selfPower = self?.totalPower ?? 0;
  const rank =
    1 + activeOpponents.filter((p) => p.vp > selfVp || (p.vp === selfVp && p.seat < (self?.seat ?? 0))).length;

  return {
    round: view.round,
    phaseIdx: PHASE_INDEX[view.phase] ?? -1,
    isPriority: matchView.priorityPlayerId === playerId ? 1 : 0,
    selfMana,
    selfManaCap: self?.manaCap ?? 0,
    selfVp,
    selfRank: rank,
    vpGapToLeader: selfVp - Math.max(selfVp, maxOppVp),
    selfCommandSpells: self?.commandSpells ?? 0,
    selfHandCount: self?.handCount ?? 0,
    selfDeckCount: self?.deckCount ?? 0,
    selfPower,
    ownHandAttacks,
    ownHandAffordable,
    ownSkillActive,
    ownAttackAreaCount,
    ownFaceDownAttackCount,
    activeOpponentCount: activeOpponents.length,
    sameLocRivalCount: sameLocRivals.length,
    powerGapSameLoc: selfPower - maxSameLocRivalPower,
    maxOppPower,
    publicOppAttackCount,
    hasPendingDecision: view.pendingDecision ? 1 : 0,
    hasResponseWindow: view.responseWindow ? 1 : 0,
    regularPlayComplete: view.actionTurn?.regularPlay === 'complete' ? 1 : 0,
    movementComplete:
      view.actionTurn?.movement === 'moved' || view.actionTurn?.movement === 'skipped' ? 1 : 0,
  };
}

/**
 * Converts any LegalAction into a UUID-free semantic CanonicalAction.
 * Template actions (choose_target, deploy_player, activate_ability) produce stable templateKeys
 * that match canonicalizeCommand() output.
 */
export function canonicalizeLegalAction(
  action: LegalAction,
  view: AbilityPlayerView,
  playerId: string,
): CanonicalAction {
  switch (action.type) {
    case 'play_card':
    case 'stage_attack_card': {
      const card = findCard(view, action.cardInstanceId);
      const defId = cardSemanticId(card, playerId) ?? 'unknown_card';
      const faceDown = action.faceDown === true;
      const cost = manaCostBucket(card?.currentManaCost);
      return {
        templateKey: `${action.type}:${defId}:fd=${faceDown ? 1 : 0}`,
        actionType: action.type,
        defId,
        ...(cost !== undefined ? { manaCost: cost } : {}),
        isFaceDown: faceDown,
        ...(isDraftOnlyAction(action) ? { isDraftAction: true } : {}),
      };
    }
    case 'cancel_staged_attack':
      return {
        templateKey: 'cancel_staged_attack',
        actionType: 'cancel_staged_attack',
        isDraftAction: true,
      };
    case 'confirm_staged_attack':
      return {
        templateKey: 'confirm_staged_attack',
        actionType: 'confirm_staged_attack',
      };
    case 'complete_empty_regular_play':
      return {
        templateKey: 'complete_empty_regular_play',
        actionType: 'complete_empty_regular_play',
      };
    case 'activate_ability': {
      const card = findCard(view, action.cardInstanceId);
      const defId = cardSemanticId(card, playerId);
      const abilityId = action.abilityId;
      const cost = manaCostBucket(card?.currentManaCost);
      return {
        templateKey: `activate_ability:${abilityId}`,
        actionType: 'activate_ability',
        ...(defId ? { defId } : {}),
        abilityId,
        ...(cost !== undefined ? { manaCost: cost } : {}),
      };
    }
    case 'choose_target': {
      const purpose = view.pendingDecision?.targetPurpose ?? 'generic';
      return {
        templateKey: `choose_target:${purpose}:min=${action.min}:max=${action.max}`,
        actionType: 'choose_target',
      };
    }
    case 'resolve_response': {
      const card = findCard(view, action.cardInstanceId);
      const defId = cardSemanticId(card, playerId);
      const abilityId = action.abilityId;
      return {
        templateKey: `resolve_response:${abilityId}`,
        actionType: 'resolve_response',
        ...(defId ? { defId } : {}),
        abilityId,
      };
    }
    case 'decline_this_window':
      return {
        templateKey: 'decline_this_window',
        actionType: 'decline_this_window',
      };
    case 'deploy_player': {
      const cost = manaCostBucket(action.entryManaCost);
      return {
        templateKey: `deploy_player:${action.locationId}`,
        actionType: 'deploy_player',
        locationId: action.locationId,
        ...(cost !== undefined ? { manaCost: cost } : {}),
      };
    }
    case 'normal_move': {
      const cost = manaCostBucket(action.manaCost);
      return {
        templateKey: `normal_move:${action.locationId}`,
        actionType: 'normal_move',
        locationId: action.locationId,
        ...(cost !== undefined ? { manaCost: cost } : {}),
      };
    }
    case 'undo_last_action':
      return {templateKey: action.type, actionType: action.type};
    case 'skip_normal_move':
      return {
        templateKey: 'skip_normal_move',
        actionType: 'skip_normal_move',
      };
    case 'use_ruler_seal_binding': {
      return {
        templateKey: `use_ruler_seal_binding`,
        actionType: 'use_ruler_seal_binding',
      };
    }
  }
}

/**
 * Canonicalizes a submitted command so its templateKey strictly matches canonicalizeLegalAction(),
 * while extracting template expansions (selectedIds, terrainBid, variables) into paramSummary.
 */
export function canonicalizeCommand(
  command: TelemetryCommand,
  view: AbilityPlayerView,
  playerId: string,
): { action: CanonicalAction; paramSummary?: Record<string, string | number> } {
  if (command.type === 'pass_turn') {
    return {
      action: {
        templateKey: 'pass_turn',
        actionType: 'pass_turn',
      },
    };
  }
  if (command.type === 'pass') {
    return {
      action: {
        templateKey: 'decline_this_window',
        actionType: 'decline_this_window',
      },
    };
  }
  if (command.type === 'choose_target') {
    const matchingOffer = view.legalActions.find(
      (a): a is Extract<LegalAction, { type: 'choose_target' }> =>
        a.type === 'choose_target' && a.decisionId === command.decisionId,
    );
    const min = matchingOffer?.min ?? view.pendingDecision?.min ?? command.selectedIds.length;
    const max = matchingOffer?.max ?? view.pendingDecision?.max ?? command.selectedIds.length;
    const purpose = view.pendingDecision?.targetPurpose ?? 'generic';
    const buckets = command.selectedIds.map((id) => classifyTargetBucket(id, view, playerId));
    const primaryBucket = buckets[0];
    return {
      action: {
        templateKey: `choose_target:${purpose}:min=${min}:max=${max}`,
        actionType: 'choose_target',
        ...(primaryBucket ? { targetBucket: primaryBucket } : {}),
      },
      paramSummary: {
        selectedCount: buckets.length,
        ...(primaryBucket ? { primaryTarget: primaryBucket } : {}),
        ...(buckets.length > 1 ? { secondaryTarget: buckets[1]! } : {}),
      },
    };
  }
  if (command.type === 'deploy_player') {
    const base = canonicalizeLegalAction(command, view, playerId);
    const bid = command.terrainBid ?? 0;
    return {
      action: base,
      ...(bid > 0 ? { paramSummary: { terrainBid: bid } } : {}),
    };
  }
  if (command.type === 'activate_ability') {
    const base = canonicalizeLegalAction(command, view, playerId);
    const vars = command.variables;
    if (vars && Object.keys(vars).length > 0) {
      const total = Object.values(vars).reduce((sum, v) => sum + (Number.isFinite(v) ? v : 0), 0);
      return { action: base, paramSummary: { variableTotal: total } };
    }
    return { action: base };
  }
  return { action: canonicalizeLegalAction(command, view, playerId) };
}

export interface SampledCandidatesResult {
  candidates: CanonicalAction[];
  /** Non-draft distinct semantic legal actions before truncation. */
  totalLegalCount: number;
  /** Pre-truncation count of each semantic key offered in this decision. */
  opportunitiesOffered: Record<string, number>;
}

/**
 * Deduplicates and truncates legal actions while preserving pre-truncation opportunity counts
 * and guaranteeing chosenTemplateKey and heuristicTopKey remain in the candidate list.
 */
export function sampleLegalCandidates(
  legalActions: readonly LegalAction[],
  view: AbilityPlayerView,
  playerId: string,
  chosenTemplateKey: string,
  options?: {
    heuristicTopKey?: string;
    includePassTurn?: boolean;
    maxCandidates?: number;
  },
): SampledCandidatesResult {
  const maxCandidates = Math.max(
    2,
    Math.min(MAX_TRACE_CANDIDATES_PER_SAMPLE, options?.maxCandidates ?? MAX_TRACE_CANDIDATES_PER_SAMPLE),
  );
  const byKey = new Map<string, CanonicalAction>();
  const opportunitiesOffered: Record<string, number> = Object.create(null);

  for (const action of legalActions) {
    if (isDraftOnlyAction(action)) continue;
    const canonical = canonicalizeLegalAction(action, view, playerId);
    if (!byKey.has(canonical.templateKey)) {
      byKey.set(canonical.templateKey, canonical);
    }
  }
  if (options?.includePassTurn && !byKey.has('pass_turn')) {
    byKey.set('pass_turn', { templateKey: 'pass_turn', actionType: 'pass_turn' });
  }

  for (const key of byKey.keys()) {
    opportunitiesOffered[key] = (opportunitiesOffered[key] ?? 0) + 1;
  }

  const all = [...byKey.values()];
  const totalLegalCount = all.length;
  if (all.length <= maxCandidates) {
    return { candidates: all, totalLegalCount, opportunitiesOffered };
  }

  const selected = new Map<string, CanonicalAction>();
  const chosen = byKey.get(chosenTemplateKey);
  if (chosen) selected.set(chosen.templateKey, chosen);
  if (options?.heuristicTopKey) {
    const hTop = byKey.get(options.heuristicTopKey);
    if (hTop) selected.set(hTop.templateKey, hTop);
  }
  for (const item of all) {
    if (selected.size >= maxCandidates) break;
    if (!selected.has(item.templateKey)) {
      selected.set(item.templateKey, item);
    }
  }

  return {
    candidates: [...selected.values()],
    totalLegalCount,
    opportunitiesOffered,
  };
}

/**
 * Extracts a strictly conserved PowerBreakdownRecord from a public BattleResultState.
 * Invariant: basePower + totalModifier + multiplierDelta === effectivePower.
 */
export function extractPowerBreakdown(
  battle: BattleResultState,
  playerId: string,
  round: number,
  battleIndex: number,
): PowerBreakdownRecord | null {
  const row = battle.participantBreakdowns.find((p) => p.playerId === playerId);
  if (!row) return null;

  const bySource = { situation: 0, event: 0, location: 0, skill: 0 };
  const contributors = new Set<string>();
  for (const mod of row.modifiers) {
    if (mod.source !== 'rule') {
      bySource[mod.source] += mod.value;
    }
    if (mod.label) contributors.add(mod.label);
  }

  const multiplierDelta = row.effectivePower - (row.basePower + row.totalModifier);
  return {
    battleIndex,
    round,
    battlefieldId: battle.battlefieldId,
    basePower: row.basePower,
    totalModifier: row.totalModifier,
    multiplierDelta,
    effectivePower: row.effectivePower,
    won: battle.winnerPlayerIds.includes(playerId),
    bySource,
    contributors: [...contributors],
  };
}

/**
 * Aggregates VP sources for a player across battles in a round, strictly conserving totalVpDelta.
 * Invariant: sum(Object.values(result)) === totalVpDelta.
 */
export function extractVpSourcesFromBattles(
  battles: readonly BattleResultState[],
  playerId: string,
  totalVpDelta: number,
): Partial<Record<VpSourceKind, number>> {
  const sources: Partial<Record<VpSourceKind, number>> = {};
  let attributed = 0;

  for (const battle of battles) {
    for (const adj of battle.vpAdjustments ?? []) {
      if (adj.playerId !== playerId || !Number.isFinite(adj.delta) || adj.delta === 0) continue;
      const key: VpSourceKind = adj.source;
      sources[key] = (sources[key] ?? 0) + adj.delta;
      attributed += adj.delta;
    }
  }

  const remainder = totalVpDelta - attributed;
  if (remainder !== 0) {
    sources.other = (sources.other ?? 0) + remainder;
  }
  return sources;
}

/**
 * Pure, stateless derivation of the deciding player's recent semantic action keys
 * from projected visual events and own attack-area cards (safe across seats and save reloads).
 */
export function deriveRecentOwnActionKeys(
  view: AbilityPlayerView,
  matchView: Pick<MatchClientState, 'recentVisualEvents'>,
  playerId: string,
  maxLen = 8,
): string[] {
  const keys: string[] = [];
  const events: readonly ProjectedVisualEvent[] = matchView.recentVisualEvents ?? [];

  for (const ev of events) {
    if (ev.actorPlayerId !== playerId) continue;
    if (ev.kind === 'card_played' && ev.definitionId) {
      keys.push(`play_card:${ev.definitionId}:fd=${ev.visibility === 'owner_only' ? 1 : 0}`);
    } else if (ev.kind === 'ability_activated' && ev.abilityId) {
      keys.push(`activate_ability:${ev.abilityId}`);
    } else if (ev.kind === 'command_spell_used') {
      keys.push(ev.abilityId ? `activate_ability:${ev.abilityId}` : 'command_spell_used');
    }
  }

  if (keys.length === 0) {
    const ownAttacks = view.cards
      .filter((c) => isOwnCard(c, playerId) && c.zone === 'attack_area')
      .sort((a, b) => (a.attackOrder ?? 0) - (b.attackOrder ?? 0));
    for (const card of ownAttacks) {
      const defId = cardSemanticId(card, playerId);
      if (defId) keys.push(`play_card:${defId}:fd=${card.faceDown ? 1 : 0}`);
    }
  }

  return keys.slice(-maxLen);
}

/**
 * Pure, immutable truncation for save-reload / rollback recovery.
 * Drops all round ledgers and samples with round >= resumeRound, marks resumedFromSave: true,
 * and recomputes matchOutcome summary totals from the retained rounds without mutating input.
 */
export function truncateTraceFromRound(
  trace: PlayerMatchTraceV1,
  resumeRound: number,
): PlayerMatchTraceV1 {
  const cutoff = Number.isFinite(resumeRound) ? Math.max(1, Math.floor(resumeRound)) : 1;
  const keptRounds = trace.rounds
    .filter((r) => r.round < cutoff)
    .map((r) => ({
      ...r,
      vpSources: { ...r.vpSources },
      battleTriggers: r.battleTriggers.map((bt) => ({ ...bt })),
      powerBreakdowns: r.powerBreakdowns.map((pb) => ({
        ...pb,
        bySource: { ...pb.bySource },
        contributors: [...pb.contributors],
      })),
      actionSequence: r.actionSequence.map((step) => ({
        ...step,
        ...(step.paramSummary ? { paramSummary: { ...step.paramSummary } } : {}),
      })),
      strategicDecisions: r.strategicDecisions
        .filter((s) => s.round < cutoff)
        .map((s) => ({
          ...s,
          stateFeatures: { ...s.stateFeatures },
          legalCandidates: s.legalCandidates.map((c) => ({ ...c })),
          ...(s.chosenParamSummary ? { chosenParamSummary: { ...s.chosenParamSummary } } : {}),
          ...(s.roundOutcome ? { roundOutcome: { ...s.roundOutcome } } : {}),
        })),
      opportunities: {
        offered: { ...r.opportunities.offered },
        chosen: { ...r.opportunities.chosen },
      },
    }));

  let totalBattles = 0;
  let totalBattlesWon = 0;
  let peakPower = 0;
  let multiDayHighPowerRounds = 0;
  for (const r of keptRounds) {
    totalBattles += r.battlesCount;
    totalBattlesWon += r.battlesWon;
    let roundPeak = 0;
    for (const pb of r.powerBreakdowns) {
      if (pb.effectivePower > roundPeak) roundPeak = pb.effectivePower;
    }
    if (roundPeak > peakPower) peakPower = roundPeak;
    if (roundPeak >= 10) multiDayHighPowerRounds += 1;
  }

  const lastKept = keptRounds[keptRounds.length - 1];
  return {
    ...trace,
    resumedFromSave: true,
    opponentSummary: {
      ...trace.opponentSummary,
      opponents: trace.opponentSummary.opponents.map((o) => ({ ...o })),
    },
    matchOutcome: {
      finished: false,
      finalRank: lastKept?.rankAfterRound ?? 0,
      finalVp: lastKept?.vpEnd ?? 0,
      vpGapToLeader: 0,
      totalRounds: keptRounds.length,
      totalBattles,
      totalBattlesWon,
      peakPower,
      multiDayHighPowerRounds,
    },
    rounds: keptRounds,
  };
}

/**
 * Pure, immutable size-reduction helper for 413 payload-too-large retry.
 * Strips per-step strategicDecisions while preserving round ledgers, actionSequence,
 * pre-truncation opportunities, and matchOutcome.
 */
export function stripOptionalDetailsForRetry(
  trace: PlayerMatchTraceV1,
): PlayerMatchTraceV1 {
  return {
    ...trace,
    opponentSummary: {
      ...trace.opponentSummary,
      opponents: trace.opponentSummary.opponents.map((o) => ({ ...o })),
    },
    matchOutcome: { ...trace.matchOutcome },
    rounds: trace.rounds.map((r) => ({
      ...r,
      vpSources: { ...r.vpSources },
      battleTriggers: r.battleTriggers.map((bt) => ({ ...bt })),
      powerBreakdowns: r.powerBreakdowns.map((pb) => ({
        ...pb,
        bySource: { ...pb.bySource },
        contributors: [...pb.contributors],
      })),
      actionSequence: r.actionSequence.map((step) => ({
        ...step,
        ...(step.paramSummary ? { paramSummary: { ...step.paramSummary } } : {}),
      })),
      strategicDecisions: [],
      opportunities: {
        offered: { ...r.opportunities.offered },
        chosen: { ...r.opportunities.chosen },
      },
    })),
  };
}
