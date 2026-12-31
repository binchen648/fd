import { isActiveCardSource } from '../core/card-source-state';
import { trustedBattleOutcome } from './trusted-battle-outcome';
import { appendProcessedKey, doEventsOfType, doHasProcessedEvent, processedKeysWithPrefix } from '../do-incremental-capture';
import { nativeRoundAttempt } from './round-attempt-event';
import { exactKeys } from './native-master-contracts';
import type { GameState } from '../schema/game';
import type { CardInstance } from '../schema/card';
import { exactBookReplacementEvents } from './attack-entry-facts';
import { isHistoricalAmakusaCopiedSource } from './amakusa-linked-copy';
import { readMeltCopyOrigin } from './meltryllis-copy-origin';
import { hasSakuraOwnershipAtIndex } from './sakura-master';
import type { EffectContext, PendingDecision, RuleNode, SafeEvent } from './types';

export const ASHWATTHAMA = 'servant.ashwatthama';
export const ASHWATTHAMA_S1 = `${ASHWATTHAMA}.skill.sc-ashwatthama-1`;
export const ASHWATTHAMA_S2 = `${ASHWATTHAMA}.skill.sc-ashwatthama-2`;
export const ASHWATTHAMA_S3 = `${ASHWATTHAMA}.skill.sc-ashwatthama-3`;

export const ASHWATTHAMA_CURSE_ABILITY = 'sc-ashwatthama-1.krishna-curse';
export const ASHWATTHAMA_CURSE_EFFECT = 'ashwatthama_krishna_curse';
export const ASHWATTHAMA_CURSE_TARGET = 'ashwatthama-krishna-curse';

export const ASHWATTHAMA_ANGER_ABILITY = 'sc-ashwatthama-1.anger-incarnate';
export const ASHWATTHAMA_ANGER_EFFECT = 'ashwatthama_anger_incarnate';

export const ASHWATTHAMA_TIME_ABILITY = 'sc-ashwatthama-2.time-turn';
export const ASHWATTHAMA_TIME_EFFECT = 'ashwatthama_time_turn';
export const ASHWATTHAMA_EXTRA_SITUATION_TARGET = 'ashwatthama-extra-situation';
export const ASHWATTHAMA_EXTRA_SITUATION_EVENT = 'ashwatthama_extra_situation_chosen';

export const ASHWATTHAMA_DUST_ABILITY = 'sc-ashwatthama-3.dust-to-dust';
export const ASHWATTHAMA_DUST_EFFECT = 'ashwatthama_dust_to_dust';
export const ASHWATTHAMA_DUST_TARGET = 'ashwatthama-dust-situations';

export function ashwatthamaAngerDoubleKey(playerId: string): string {
  return `ashwatthama-anger-double:${playerId}`;
}

export function ashwatthamaBurnSituationsKey(): string {
  return 'ashwatthama-burn-all-situations';
}

export function ashwatthamaExtraSituationDueKey(playerId: string): string {
  return `ashwatthama-extra-situation-due:${playerId}`;
}

export function ashwatthamaDustBonusKey(sourceCardId: string, roundNumber: number): string {
  return `ashwatthama-dust-bonus:${sourceCardId}:${roundNumber}`;
}

const ASH_PHASE_EVENT = 'ashwatthama_phase_committed';
const ASH_PHASE_WITNESS = 'ashwatthama-phase-commit:';
const ashPhaseDefinition = (abilityId: string | undefined) => abilityId === ASHWATTHAMA_ANGER_ABILITY ? ASHWATTHAMA_S1 :
  abilityId === ASHWATTHAMA_TIME_ABILITY ? ASHWATTHAMA_S2 : abilityId === ASHWATTHAMA_DUST_ABILITY ? ASHWATTHAMA_S3 : undefined;
const phaseUseKey = (round: number, source: string, ability: string) => `phase_action:${round}:${source}:${ability}`;
const ashWitness = (e: SafeEvent) => ASH_PHASE_WITNESS + JSON.stringify([e.triggerEventId,e.roundNumber,e.controllerId,e.sourceCardId,e.abilityId,e.details?.attempt,e.details?.entryIndex,e.details?.movedIds]);
function ashPhysicalEntryIndex(state: GameState, source: CardInstance, actor: string, beforeIndex: number): number | undefined {
  const r=state.abilityRuntime;if(!r)return;
  for(let i=beforeIndex-1;i>=0;i--){
    const e=r.events[i]!;
    if(e.type!=='visual_card_transition_committed'||e.cardInstanceId!==source.instanceId)continue;
    if(['deck','removed_from_game'].includes(e.toZone??''))return;
    if(!['attack_area','field'].includes(e.toZone??''))continue;
    if(e.playerId!==actor)return;
    if(e.details?.transitionKind==='transfer'&&['skill','hand','discard'].includes(e.fromZone??''))return i;
    // A full-text generated attack must already have its separately verified
    // origin; a raw generated row alone is not source authority.
    if(e.details?.transitionKind==='generate'&&source.generatedBy)return i;
    return;
  }
}
function ashReceipt(state: GameState, e: SafeEvent, requireCurrentAttempt = true): { round: number; attempt: number; ids: string[]; source: CardInstance } | undefined {
  const r = state.abilityRuntime, definitionId = ashPhaseDefinition(e.abilityId), source = state.cards.find(c => c.instanceId === e.sourceCardId);
  if (!r || !definitionId || !source || source.definitionId !== definitionId || !e.controllerId || e.playerId !== e.controllerId ||
      e.cardInstanceId !== e.sourceCardId || e.visibility !== e.controllerId || !e.roundNumber || !Number.isSafeInteger(e.roundNumber) ||
      e.roundNumber > state.round.roundNumber || !/^ashwatthama-phase-[1-9][0-9]*$/.test(e.triggerEventId ?? '') ||
      Number(e.triggerEventId!.slice('ashwatthama-phase-'.length)) > r.sequence ||
      !exactKeys(e, ['type','playerId','controllerId','sourceCardId','cardInstanceId','abilityId','roundNumber','visibility','triggerEventId','details']) ||
      !exactKeys(e.details, ['attempt','entryIndex','movedIds']) || !/^(0|[1-9][0-9]*)$/.test(e.details!.attempt ?? '') ||
      !doHasProcessedEvent(r.processedEvents, ashWitness(e))) return;
  const index = r.events.indexOf(e), attempt = Number(e.details!.attempt);
  if (index < 0 || attempt !== nativeRoundAttempt(state, e.roundNumber, index) ||
      !/^(0|[1-9][0-9]*)$/.test(e.details!.entryIndex ?? '') || ashPhysicalEntryIndex(state,source,e.controllerId,index) !== Number(e.details!.entryIndex) ||
      !ashwatthamaSourceIdentityAt(state, source, e.controllerId, e.roundNumber, index, true)) return;
  const currentAttempt = attempt === nativeRoundAttempt(state,e.roundNumber);
  if (requireCurrentAttempt && !currentAttempt) return;
  if (currentAttempt && !((r.abilityUsage[phaseUseKey(e.roundNumber,source.instanceId,e.abilityId!)] ?? 0) > 0)) return;
  try {
    const ids: unknown = JSON.parse(e.details!.movedIds ?? 'null');
    if (!Array.isArray(ids) || ids.some(id => typeof id !== 'string') || new Set(ids).size !== ids.length ||
        (e.abilityId === ASHWATTHAMA_DUST_ABILITY ? ids.length > 3 || currentAttempt && ids.some(id => !state.burnedSituationCardIds?.includes(id)) : ids.length !== 0)) return;
    return {round:e.roundNumber,attempt,ids,source};
  } catch { return; }
}
function ashCommittedRows(state: GameState, abilityId: string, round: number, sourceId?: string, actor?: string) {
  const r = state.abilityRuntime;
  return !r ? [] : doEventsOfType(r.events, ASH_PHASE_EVENT).filter(e => e.type === ASH_PHASE_EVENT && e.abilityId === abilityId &&
    e.roundNumber === round && (!sourceId || sourceId === e.sourceCardId) && (!actor || actor === e.controllerId)).flatMap(e => {
      const proof = ashReceipt(state, e);
      return proof ? [{event:e,...proof}] : [];
    });
}
/** Called only from real committed effect dispatch (Dust only after actual move). */
export function recordAshwatthamaPhaseCommit(state: GameState, ctx: EffectContext, invocationId: string, movedIds: readonly string[] = []): boolean {
  const r = state.abilityRuntime, definitionId = ashPhaseDefinition(ctx.abilityId), round = state.round.roundNumber;
  if (!r || !definitionId || state.round.activePhase !== 'action' || !liveAshwatthamaSource(state,ctx.sourceCardId,ctx.controllerId,definitionId) ||
      !((r.abilityUsage[phaseUseKey(round,ctx.sourceCardId,ctx.abilityId)] ?? 0) > 0) || r.events.some(e => e.type === ASH_PHASE_EVENT && e.triggerEventId === invocationId)) return false;
  if (ctx.abilityId !== ASHWATTHAMA_DUST_ABILITY && movedIds.length || movedIds.length > 3 || new Set(movedIds).size !== movedIds.length ||
      movedIds.some(id => !state.burnedSituationCardIds?.includes(id))) return false;
  const source = state.cards.find(c=>c.instanceId===ctx.sourceCardId)!;
  const entryIndex = ashPhysicalEntryIndex(state,source,ctx.controllerId,r.events.length);
  if(entryIndex===undefined)return false;
  const e: SafeEvent = {type:ASH_PHASE_EVENT,roundNumber:round,playerId:ctx.controllerId,controllerId:ctx.controllerId,
    visibility:ctx.controllerId,sourceCardId:ctx.sourceCardId,cardInstanceId:ctx.sourceCardId,abilityId:ctx.abilityId,
    triggerEventId:invocationId,details:{attempt:String(nativeRoundAttempt(state)),entryIndex:String(entryIndex),movedIds:JSON.stringify(movedIds)}};
  appendProcessedKey(r.processedEvents,ashWitness(e));r.events.push(e);
  return !!ashReceipt(state,e);
}

export function validAshwatthamaPhaseHistoryForRestore(state: GameState): boolean {
  const r = state.abilityRuntime;if (!r) return true;
  const events = doEventsOfType(r.events,ASH_PHASE_EVENT).filter(e=>e.type===ASH_PHASE_EVENT);
  const keys = processedKeysWithPrefix(r.processedEvents,ASH_PHASE_WITNESS);
  if (!events.length && !keys.length) return true;
  const witnesses = new Set<string>(), invocations = new Set<string>();
  for (const e of events) {
    if (!ashReceipt(state,e,false) || witnesses.has(ashWitness(e)) || invocations.has(e.triggerEventId!)) return false;
    witnesses.add(ashWitness(e));invocations.add(e.triggerEventId!);
  }
  return keys.length === witnesses.size && new Set(keys).size === keys.length && keys.every(key=>witnesses.has(key));
}
export function hasAshwatthamaAngerDouble(state: GameState, playerId: string): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  return r.abilityUsage[ashwatthamaAngerDoubleKey(playerId)] === state.round.roundNumber && ashCommittedRows(state,ASHWATTHAMA_ANGER_ABILITY,state.round.roundNumber,undefined,playerId).length > 0;
}

export function hasAshwatthamaBurnAllSituations(state: GameState): boolean {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return false;
  return r.abilityUsage[ashwatthamaBurnSituationsKey()] === state.round.roundNumber && ashCommittedRows(state,ASHWATTHAMA_ANGER_ABILITY,state.round.roundNumber).length > 0;
}

export function ashwatthamaDustBonus(state: GameState, sourceCardId: string): number {
  const r = state.abilityRuntime;
  if (!r || r.preventEffects) return 0;
  if (!((r.abilityUsage[ashwatthamaDustBonusKey(sourceCardId,state.round.roundNumber)] ?? 0) > 0)) return 0;
  return new Set(ashCommittedRows(state,ASHWATTHAMA_DUST_ABILITY,state.round.roundNumber,sourceCardId).flatMap(row=>row.ids)).size * 2;
}

const ashwatthamaCards = [ASHWATTHAMA_S1, ASHWATTHAMA_S2, ASHWATTHAMA_S3];

/** Native birth, exact Book replacement, historical Sakura ownership, and the
 * two existing full-text copy capabilities. Mere generatedBy is not authority. */
function ashwatthamaSourceIdentityAt(state: GameState, src: CardInstance, actor: string, round: number, beforeIndex: number, historical = false): boolean {
  const r = state.abilityRuntime;
  if (!r || !ashwatthamaCards.includes(src.definitionId)) return false;
  const birth = !src.generatedBy ? state.players.find(p => src.instanceId === p.id + '-' + src.definitionId)?.id :
    state.players.flatMap(p => exactBookReplacementEvents(state, p.id).filter(e => {
      if (e.sourceCardId !== src.generatedBy || e.details?.servantDefinitionId !== ASHWATTHAMA || !e.roundNumber ||
          e.roundNumber > round || r.events.indexOf(e) >= beforeIndex) return false;
      try {
        const pairs: unknown = JSON.parse(e.details?.skillInstances ?? 'null');
        if (!Array.isArray(pairs) || pairs.length !== ashwatthamaCards.length) return false;
        const ids = pairs.map((pair, i) => {
          if (!Array.isArray(pair) || pair.length !== 2 || typeof pair[0] !== 'string' || pair[1] !== ashwatthamaCards[i]) return undefined;
          const card = state.cards.find(c => c.instanceId === pair[0]);
          return !!card && card.definitionId === pair[1] && card.generatedBy === e.sourceCardId && /^servant-replace-skill-[1-9][0-9]*$/.test(card.instanceId) ? card.instanceId : undefined;
        });
        return ids.every(Boolean) && new Set(ids).size === ids.length && ids.includes(src.instanceId);
      } catch { return false; }
    }).map(() => p.id));
  const nativeActor = typeof birth === 'string' ? birth : birth?.length === 1 ? birth[0] : undefined;
  return !!nativeActor && (nativeActor === actor || hasSakuraOwnershipAtIndex(state, src, nativeActor, actor, beforeIndex)) ||
    !!src.generatedBy && (isHistoricalAmakusaCopiedSource(state, actor, src.instanceId, src.definitionId, round, beforeIndex) ||
      readMeltCopyOrigin(state, src.instanceId, actor, round, historical)?.definitionId === src.definitionId);
}

function liveAshwatthamaSource(state: GameState, sourceCardId: string, controllerId: string, definitionId: string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean): boolean {
  const r = state.abilityRuntime, src = state.cards.find(c => c.instanceId === sourceCardId);
  return !!r && !r.preventEffects && !!src && src.definitionId === definitionId && src.ownerPlayerId === controllerId &&
    src.controllerPlayerId === controllerId && ['attack_area', 'field'].includes(src.zone) &&
    isActiveCardSource(state, sourceCardId) && !isTextSuppressed?.(state, sourceCardId) &&
    ashwatthamaSourceIdentityAt(state, src, controllerId, state.round.roundNumber, r.events.length);
}

export function isNativeAshwatthamaS1Source(state: GameState, sourceCardId: string, controllerId: string, abilityId: string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean): boolean {
  return (abilityId === ASHWATTHAMA_CURSE_ABILITY || abilityId === ASHWATTHAMA_ANGER_ABILITY) &&
    liveAshwatthamaSource(state, sourceCardId, controllerId, ASHWATTHAMA_S1, isTextSuppressed);
}
export function isNativeAshwatthamaS2Source(state: GameState, sourceCardId: string, controllerId: string, abilityId: string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean): boolean {
  return abilityId === ASHWATTHAMA_TIME_ABILITY && liveAshwatthamaSource(state, sourceCardId, controllerId, ASHWATTHAMA_S2, isTextSuppressed);
}
export function isNativeAshwatthamaS3Source(state: GameState, sourceCardId: string, controllerId: string, abilityId: string,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean): boolean {
  return abilityId === ASHWATTHAMA_DUST_ABILITY && liveAshwatthamaSource(state, sourceCardId, controllerId, ASHWATTHAMA_S3, isTextSuppressed);
}
/** Non-active situation IDs currently in the situation discard pile. */
export function ashwatthamaDiscardSituationCandidates(state: GameState): string[] {
  const activeIds = new Set<string>();
  if (state.currentSituationCardId) activeIds.add(state.currentSituationCardId);
  for (const extraId of state.extraActiveSituationCardIds ?? []) activeIds.add(extraId);
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of state.situationDiscardPile ?? []) {
    if (activeIds.has(id) || seen.has(id)) continue;
    seen.add(id);
    result.push(id);
  }
  return result.sort();
}

export function buildAshwatthamaCurseDecision(ctx: EffectContext, id: string): PendingDecision {
  const target: RuleNode = {
    id: ASHWATTHAMA_CURSE_TARGET,
    type: 'choice',
    selection: 'choose',
    count: { min: 1, max: 1 },
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates: ['pay_vp', 'close'],
    min: 1,
    max: 1,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function ashwatthamaCurseLiveCandidates(state: GameState, controllerId: string): string[] {
  const pl = state.players.find(p => p.id === controllerId && p.status === 'active');
  return pl && pl.vp >= 1 ? ['pay_vp', 'close'] : ['close'];
}

/** A curse continuation is the current, just-dispatched card group of the
 * shared post-scoring cursor, not a freely queued player/source pair. */
export function ashwatthamaCurseAtTrustedWin(state: GameState, ctx: EffectContext): boolean {
  const r = state.abilityRuntime, cursor = r?.pendingPostScoringCursor, event = ctx.event;
  const result = trustedBattleOutcome(state, event, ctx.controllerId, 'win');
  if (!r || !cursor || !event || !result || state.round.activePhase !== 'battle' ||
      result.battlePhaseResolutionId !== `battle-phase:${state.round.roundNumber}` ||
      cursor.rootId !== result.resultId || r.pendingPostBattleEvents?.[0]?.id !== result.resultId ||
      cursor.stage !== 'cards' || cursor.step < 1 || !doHasProcessedEvent(r.processedEvents, event.id) ||
      r.events.some(row => row.type === 'victory_points_committed' && row.playerId === ctx.controllerId &&
        row.sourceCardId === ctx.sourceCardId && row.abilityId === ASHWATTHAMA_CURSE_ABILITY &&
        row.resultId === result.resultId && row.triggerEventId === event.id && row.details?.vpSemantic === 'cost')) return false;
  const member = cursor.groups[cursor.step - 1];
  return member?.length === 1 && member[0]!.controllerId === ctx.controllerId &&
    member[0]!.cardInstanceId === ctx.sourceCardId && member[0]!.abilityId === ASHWATTHAMA_CURSE_ABILITY &&
    ctx.abilityId === ASHWATTHAMA_CURSE_ABILITY;
}
export function validAshwatthamaCurseDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean,
): boolean {
  if (!ashwatthamaCurseAtTrustedWin(state, decision.context)) return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (decision.context.abilityId !== ASHWATTHAMA_CURSE_ABILITY) return false;
  if (!isNativeAshwatthamaS1Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId, isTextSuppressed)) {
    return false;
  }
  const count = decision.target.count;
  if (!count || typeof count !== 'object' || Array.isArray(count)) return false;
  const limits = count as Record<string, unknown>;
  return (
    /^ashwatthama-curse-\d+$/.test(decision.id) &&
    decision.target.id === ASHWATTHAMA_CURSE_TARGET && decision.target.type === 'choice' &&
    decision.target.selection === 'choose' && limits.min === 1 && limits.max === 1 &&
    Object.keys(decision.target).sort().join(',') === 'count,id,selection,type' &&
    Object.keys(limits).sort().join(',') === 'max,min' &&
    decision.interaction === undefined &&
    decision.min === 1 && decision.max === 1 &&
    decision.candidates.length === 2 && decision.candidates[0] === 'pay_vp' && decision.candidates[1] === 'close'
  );
}

function nextAshwatthamaSituationUse(state: GameState, actor: string) {
  const r = state.abilityRuntime, round = state.round.roundNumber;
  if (!r || r.preventEffects || round < 2 || r.abilityUsage[ashwatthamaExtraSituationDueKey(actor)] !== round) return;
  return ashCommittedRows(state,ASHWATTHAMA_TIME_ABILITY,round-1,undefined,actor).find(row =>
    !r.events.some(e=>e.type===ASHWATTHAMA_EXTRA_SITUATION_EVENT && e.triggerEventId===row.event.triggerEventId));
}
export function hasAshwatthamaExtraSituationDue(state: GameState, actor: string): boolean {
  return !!nextAshwatthamaSituationUse(state,actor);
}
export function ashwatthamaExtraSituationInvocation(state: GameState, actor: string): string | undefined {
  return nextAshwatthamaSituationUse(state,actor)?.event.triggerEventId;
}
export function buildAshwatthamaExtraSituationDecision(
  state: GameState,
  controllerId: string,
  id: string,
): PendingDecision | undefined {
  const candidates = ashwatthamaDiscardSituationCandidates(state);
  const use = nextAshwatthamaSituationUse(state,controllerId);
  if (!candidates.length || !use) return undefined;
  const sourceCardId = use.source.instanceId;
  const target: RuleNode = {
    id: ASHWATTHAMA_EXTRA_SITUATION_TARGET,
    type: 'choice',
    selection: 'choose',
    count: { min: 1, max: 1 },
  };
  return {
    id,
    controllerId,
    target,
    candidates,
    min: 1,
    max: 1,
    context: {
      sourceCardId,
      abilityId: ASHWATTHAMA_TIME_ABILITY,
      controllerId,
      variables: { invocation: Number(use.event.triggerEventId!.slice('ashwatthama-phase-'.length)) },
      selections: {},
    },
    remainingEffects: [],
  };
}

export function validAshwatthamaExtraSituationDecision(state: GameState, decision: PendingDecision): boolean {
  if (state.round.activePhase !== 'round_start') return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (decision.context.abilityId !== ASHWATTHAMA_TIME_ABILITY) return false;
  const use = nextAshwatthamaSituationUse(state,decision.controllerId);
  if (!use || decision.context.sourceCardId !== use.source.instanceId ||
      !exactKeys(decision.context.variables,['invocation']) || decision.context.variables.invocation !== Number(use.event.triggerEventId!.slice('ashwatthama-phase-'.length)) ||
      Object.keys(decision.context.selections).length) return false;  const expected = ashwatthamaDiscardSituationCandidates(state);
  return (
    expected.length > 0 &&
    decision.min === 1 &&
    decision.max === 1 &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}

export function buildAshwatthamaDustDecision(
  state: GameState,
  ctx: EffectContext,
  id: string,
): PendingDecision {
  const candidates = ashwatthamaDiscardSituationCandidates(state);
  const max = Math.min(3, candidates.length);
  const target: RuleNode = {
    id: ASHWATTHAMA_DUST_TARGET,
    type: 'choice',
    selection: 'choose',
    count: { min: 0, max },
  };
  return {
    id,
    controllerId: ctx.controllerId,
    target,
    candidates,
    min: 0,
    max,
    context: { ...ctx },
    remainingEffects: [],
  };
}

export function validAshwatthamaDustDecision(
  state: GameState,
  decision: PendingDecision,
  isTextSuppressed?: (state: GameState, cardInstanceId: string) => boolean,
): boolean {
  if (state.round.activePhase !== 'action') return false;
  if (decision.controllerId !== decision.context.controllerId || decision.remainingEffects.length !== 0) return false;
  if (!isNativeAshwatthamaS3Source(state, decision.context.sourceCardId, decision.controllerId, decision.context.abilityId, isTextSuppressed)) {
    return false;
  }
  const expected = ashwatthamaDiscardSituationCandidates(state);
  const expectedMax = Math.min(3, expected.length);
  return (
    decision.min === 0 &&
    decision.max === expectedMax &&
    decision.candidates.length === expected.length &&
    decision.candidates.every((id, idx) => id === expected[idx])
  );
}
