import { doHasProcessedEvent } from '../do-incremental-capture';
import type { AbilityEvent, AbilityRuntime } from './types';

type TerminalRuntime = Readonly<Pick<AbilityRuntime,
  'processedEvents' | 'battleTerminalRefundEventId' | 'pendingBattleTerminalEvent' | 'trustedBattleResultSnapshots'
>>;

/** Ephemeral evidence of the current terminal after its refund dispatch; not an
 * authorization to settle an ability. Do not persist or cache across revisions.
 * An already-opened native effect may keep its receipt after pending terminal
 * cleanup. Only callers requiring a still-pending exact payload use the
 * stronger reader below. */
interface RefundedTerminalReceipt {
  readonly phaseId: string;
  readonly eventId: string;
  readonly resultIds: readonly string[];
}

function canonicalTerminal(round: number, event?: AbilityEvent): RefundedTerminalReceipt | undefined {
  const phaseId = 'battle-phase:' + round;
  if (event?.type !== 'after_battle_ended' || event.battlePhaseResolutionId !== phaseId ||
      event.id !== phaseId + ':after_battle_ended') return undefined;
  return { phaseId, eventId: event.id, resultIds: event.resultIds ?? [] };
}
function refundedAndProcessed(runtime: TerminalRuntime, receipt: RefundedTerminalReceipt): boolean {
  const id = receipt.eventId;
  return runtime.battleTerminalRefundEventId === id && doHasProcessedEvent(runtime.processedEvents, id);
}

export function readRefundedTerminalReceipt(runtime: TerminalRuntime, round: number, event?: AbilityEvent): RefundedTerminalReceipt | undefined {
  const receipt = canonicalTerminal(round, event);
  return receipt && refundedAndProcessed(runtime, receipt) ? receipt : undefined;
}

/** Strong receipt: the terminal must still be pending and its complete payload
 * must equal the event under the existing exact restore comparator. Native
 * phase, source, ownership and obligation policy remain with the caller. */
export function readPendingRefundedTerminalReceipt(
  runtime: TerminalRuntime, round: number, event: AbilityEvent | undefined,
  exact: (left: unknown, right: unknown) => boolean,
): RefundedTerminalReceipt | undefined {
  const receipt = canonicalTerminal(round, event);
  if (!receipt || !runtime.pendingBattleTerminalEvent || !exact(event, runtime.pendingBattleTerminalEvent) ||
      !refundedAndProcessed(runtime, receipt)) return undefined;
  return receipt;
}

/** Read only the trusted, processed result snapshots of this same phase, in
 * the recorded result order (including duplicates). Player participation,
 * winning/losing or power predicates are the native consumers' own rules. */
type TerminalResultEvidence = Readonly<{
  resultId: string;
  battleParticipantIds: readonly string[];
  battleParticipantPowers?: Readonly<Record<string, number>>;
  winners: readonly string[];
  loserIds: readonly string[];
}>;
export function* readProcessedTerminalResults(runtime: TerminalRuntime, receipt: RefundedTerminalReceipt): Generator<TerminalResultEvidence> {
  for (const id of receipt.resultIds) {
    const result = runtime.trustedBattleResultSnapshots?.[id];
    if (!result || result.resultId !== id || result.battlePhaseResolutionId !== receipt.phaseId ||
        !doHasProcessedEvent(runtime.processedEvents, id)) continue;
    yield result;
  }
}
