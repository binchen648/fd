import type { ProjectedVisualEvent as Event } from '@fd/rules/match-session';

export function orderedVisuals(events: readonly Event[]) {
  const seen = new Set<string>();
  return [...events].sort((a,b) => a.seq - b.seq).filter(event => {
    if (seen.has(event.eventId)) return false;
    seen.add(event.eventId);
    return true;
  });
}

export type Terminal = Event & { kind: 'chain_node_updated'; resolutionStatus: 'resolved'|'negated'|'declined'|'cancelled' };
export function isTerminal(event: Event): event is Terminal {
  return event.kind === 'chain_node_updated' && !!event.nodeId && !!event.chainId &&
    ['resolved','negated','declined','cancelled'].includes(event.resolutionStatus ?? '');
}

// Advance by the server cursor, not the visible list length: private events create gaps.
// The bounded identity ledger also handles multiple notices for a single activation.
export class TableVisualStream {
  private scope?: string;
  private seq = 0;
  private revision?: number;
  private seen = new Set<string>();
  private remember(key: string) {
    if (this.seen.has(key)) return false;
    this.seen.add(key);
    if (this.seen.size > 384) this.seen.delete(this.seen.values().next().value!);
    return true;
  }
  ingest(scope: string, snapshot: readonly Event[], latest?: number, revision?: number) {
    const ordered = orderedVisuals(snapshot);
    const seq = latest ?? ordered[ordered.length-1]?.seq ?? 0;
    const reset = this.scope !== scope || seq < this.seq ||
      (revision !== undefined && this.revision !== undefined && revision < this.revision);
    this.revision = revision;
    if (reset) this.seen.clear();
    const fresh = ordered.filter(event => {
      if (event.seq > seq || !this.remember('event:' + event.eventId)) return false;
      if (event.chainId && event.nodeId && (event.kind === 'ability_activated' || isTerminal(event))) {
        if (!this.remember(JSON.stringify([event.kind,event.chainId,event.nodeId]))) return false;
      }
      return !reset && event.seq > this.seq;
    });
    this.scope = scope;
    this.seq = seq;
    return { fresh, reset, terminals: fresh.filter(isTerminal) };
  }
}

export interface TerminalReceipt {
  scope: string;
  events: readonly Terminal[];
}

const NO_TERMINALS: readonly Terminal[] = [];
/** Prevent even a one-frame render of the previous view or rolled-back receipt. */
export function visibleTerminals(receipt: TerminalReceipt | null, scope: string, latest?: number) {
  if (!receipt || receipt.scope !== scope) return NO_TERMINALS;
  if (latest !== undefined && receipt.events.some(event => event.seq > latest)) return NO_TERMINALS;
  return receipt.events;
}
