import type { GameState } from './schema/game';
import { appendToDoSequence, commitDoAppendSequence, forkDoAppendSequence, isDoAppendSequence } from './do-append-sequence';
import { DoProcessedKeyLedger, reconstructDoProcessedKeys, type DoProcessedKeyCandidate, type DoProcessedKeyOp, type DoProcessedKeyReader } from './do-processed-key-ledger';

/**
 * Private Durable Object staging helpers. No browser/legacy save path uses
 * this contract. The committed prefix is available for native rule queries but
 * cannot be overwritten by speculative work.
 */
/** Detach archived rows from mutable rule-state payloads before sharing. */
export function ownedDoArchiveRows<T>(rows: readonly T[]): T[] {
  const freeze = <V>(value: V): V => {
    if (value && typeof value === 'object') {
      for (const child of Object.values(value)) freeze(child);
      Object.freeze(value);
    }
    return value;
  };
  return rows.map(row => freeze(structuredClone(row)));
}
export function stageAppendOnly<T>(base: T[]) {
  const suffix: T[] = [];
  const count = () => base.length + suffix.length;
  const at = (index: number) => index < base.length ? base[index] : suffix[index - base.length];
  const indexOfKey = (key: PropertyKey) => typeof key === 'string' && /^(0|[1-9][0-9]*)$/.test(key) ? Number(key) : -1;
  const view = new Proxy<T[]>([], {
    get(target,key,receiver) {
      if (key === 'length') return count();
      const i = indexOfKey(key);
      return i === -1 ? Reflect.get(target,key,receiver) : at(i);
    },
    has(target,key) {
      const i = indexOfKey(key);
      return i === -1 ? Reflect.has(target,key) : i < count();
    },
    set(_target,key,value) {
      if (key === 'length') {
        if (!Number.isSafeInteger(value) || value < base.length || value > count()) throw new Error('Invalid durable history boundary');
        suffix.length = value - base.length;
        return true;
      }
      const i = indexOfKey(key);
      if (i < base.length || i > count()) throw new Error('Cannot replace committed durable history');
      suffix[i - base.length] = value as T;
      return true;
    },
    deleteProperty() { throw new Error('Cannot delete durable history'); },
  });
  return { view, suffix, publish: () => { for (const entry of ownedDoArchiveRows(suffix)) base.push(entry); return base; } };
}



type Runtime = NonNullable<GameState['abilityRuntime']>;
type NativeLog = GameState['log'];
export function appendDoNativeLog(log: NativeLog, ...rows: Array<NativeLog[number] | readonly NativeLog[number][]>): NativeLog {
  return appendToDoSequence(log, rows);
}
export function pushDoNativeLog(log: NativeLog, ...rows: NativeLog): void {
  log.push(...rows);
}
type NativeEvent = Runtime['events'][number];
type Position<T> = { position: number; value: T };
interface EventIndex { count: number; byType: Map<string, Position<NativeEvent>[]> }
interface IdIndex { count: number; first: Map<string, number> }
const eventIndexes = new WeakMap<Runtime['events'], { root: EventIndex; prefix: number }>();
const idIndexes = new WeakMap<string[], { root: IdIndex; prefix: number }>();

function eventsIndex(events: Runtime['events']): EventIndex {
  const root: EventIndex = { count: events.length, byType: new Map() };
  for (const [position, value] of events.entries()) addEvent(root, position, value);
  return root;
}
function addEvent(root: EventIndex, position: number, value: NativeEvent) {
  const bucket = root.byType.get(value.type) ?? [];
  bucket.push({ position, value });
  root.byType.set(value.type, bucket);
}
function idsIndex(ids: string[]): IdIndex {
  const first = new Map<string, number>();
  for (const [i, id] of ids.entries()) if (!first.has(id)) first.set(id, i);
  return { count: ids.length, first };
}

/** Keep actual Arrays for old resolver APIs. Share only immutable committed
 * records; V8 still copies references but no lifetime event payload is cloned.
 * Index ownership is per committed array/candidate, not global rule state. */
const thinDoRuntime = (r: Runtime) => ({ ...r, pack: null, events: [], processedEvents: [] });

function copyDoRuntimeLedgers(r: Runtime, rt: Runtime): Runtime {
  const e = eventIndexes.get(r.events);
  const p = idIndexes.get(r.processedEvents);
  rt.pack = r.pack;
  rt.events = forkDoAppendSequence(r.events, ownedDoArchiveRows);
  if (e) {
    eventIndexes.set(rt.events, e);
  } else {
    const root = eventsIndex(rt.events);
    eventIndexes.set(rt.events, { root, prefix: root.count });
  }
  const native = radixStates.get(r.processedEvents);
  if (native) {
    rt.processedEvents = radixView(native.ledger, native.candidate?.fork() ?? native.ledger.fork());
    return rt;
  }
  rt.processedEvents = r.processedEvents.slice();
  if (p) idIndexes.set(rt.processedEvents, p);
  else { const root = idsIndex(rt.processedEvents); idIndexes.set(rt.processedEvents, { root, prefix: root.count }); }
  return rt;
}

export function cloneDoExecutionRuntime(r: Runtime, optIn = false): Runtime | undefined {
  if (!optIn && !eventIndexes.has(r.events)) return undefined;
  return copyDoRuntimeLedgers(r, structuredClone(thinDoRuntime(r)) as unknown as Runtime);
}

export function cloneDoExecutionState(s: GameState, optIn = false): GameState | undefined {
  const r = s.abilityRuntime;
  if (!r || (!optIn && !eventIndexes.has(r.events))) return undefined;
  const copy = structuredClone({ ...s, log: [], abilityRuntime: thinDoRuntime(r) }) as unknown as GameState;
  copy.log = forkDoAppendSequence(s.log, ownedDoArchiveRows);
  copyDoRuntimeLedgers(r, copy.abilityRuntime!);
  return copy;
}

/** Call only after durable commit, or during private cold construction. */
export function commitDoExecutionLedger(state: GameState): void {
  const r = state.abilityRuntime!;
  state.log = commitDoAppendSequence(state.log, ownedDoArchiveRows);
  const e = eventIndexes.get(r.events);
  r.events = commitDoAppendSequence(r.events, ownedDoArchiveRows);
  if (e && e.root.count === e.prefix) {
    for (let i = e.prefix; i < r.events.length; i++) addEvent(e.root, i, r.events[i]!);
    e.root.count = r.events.length;
    eventIndexes.set(r.events, { root: e.root, prefix: e.root.count });
  } else {
    const root = eventsIndex(r.events);
    eventIndexes.set(r.events, { root, prefix: root.count });
  }
  const native = radixStates.get(r.processedEvents);
  if (native) {
    native.candidate?.publishAfterDurableCommit();
    r.processedEvents = radixView(native.ledger);
    return;
  }
  const p = idIndexes.get(r.processedEvents);
  if (p && p.root.count === p.prefix) {
    for (let i = p.prefix; i < r.processedEvents.length; i++) {
      const id = r.processedEvents[i]!;
      if (!p.root.first.has(id)) p.root.first.set(id, i);
    }
    p.root.count = r.processedEvents.length;
    idIndexes.set(r.processedEvents, { root: p.root, prefix: r.processedEvents.length });
  } else {
    const root = idsIndex(r.processedEvents);
    idIndexes.set(r.processedEvents, { root, prefix: root.count });
  }
}

/** Return only exact-type events, in native append order in either execution mode. */
export function doEventsOfType(events: Runtime['events'], type: string): Runtime['events'] {
  const e = eventIndexes.get(events);
  if (!e) return events.filter(event => event.type === type);
  const values: Runtime['events'] = [];
  for (const row of e.root.byType.get(type) ?? []) {
    if (row.position >= e.prefix) break;
    values.push(row.value);
  }
  for (let i = e.prefix; i < events.length; i++) {
    const event = events[i]!;
    if (event.type === type) values.push(event);
  }
  return values;
}

/** Exact, allocation-free first match. Native indexed readers only visit the
 * requested bucket in their own committed prefix, followed by their live suffix. */
export function doFindEventOfType(events: Runtime['events'], type: string, test: (event: NativeEvent) => unknown): NativeEvent | undefined {
  const e = eventIndexes.get(events);
  if (!e) return events.find(event => event.type === type && test(event));
  for (const row of e.root.byType.get(type) ?? []) {
    if (row.position >= e.prefix) break;
    if (test(row.value)) return row.value;
  }
  for (let i = e.prefix; i < events.length; i++) {
    const event = events[i]!;
    if (event.type === type && test(event)) return event;
  }
  return undefined;
}

export function doSomeEventOfType(events: Runtime['events'], type: string, test: (event: NativeEvent) => unknown): boolean {
  return doFindEventOfType(events, type, test) !== undefined;
}
/** Query real append order across a bounded set of types, without scanning an indexed prefix. */
export function doEventsOfTypesInOrder(events: Runtime['events'], types: readonly string[]): Runtime['events'] {
  const selected = new Set(types);
  const e = eventIndexes.get(events);
  if (!e) return events.filter(event => selected.has(event.type));
  const prefix: Position<NativeEvent>[] = [];
  for (const type of selected) {
    for (const row of e.root.byType.get(type) ?? []) {
      if (row.position >= e.prefix) break;
      prefix.push(row);
    }
  }
  prefix.sort((a,b) => a.position-b.position);
  const values = prefix.map(row => row.value);
  for (let i=e.prefix;i<events.length;i++) {
    const event=events[i]!;
    if(selected.has(event.type)) values.push(event);
  }
  return values;
}

/** Exact native append positions for readers that must distinguish adjacent facts from filtered adjacency. */
export function doEventPositionsOfTypesInOrder(events: Runtime['events'], types: readonly string[]): Array<{position:number;value:NativeEvent}> {
  const selected=new Set(types), e=eventIndexes.get(events);
  if(!e)return events.flatMap((value,position)=>selected.has(value.type)?[{position,value}]:[]);
  const rows:Position<NativeEvent>[]=[];
  for(const type of selected){for(const row of e.root.byType.get(type)??[]){if(row.position>=e.prefix)break;rows.push(row);}}
  rows.sort((a,b)=>a.position-b.position);
  for(let position=e.prefix;position<events.length;position++){const value=events[position]!;if(selected.has(value.type))rows.push({position,value});}
  return rows;
}
export function doHasProcessedEvent(ids: string[] | undefined, id: string): boolean {
  if (!ids) return false;
  const native = radixStates.get(ids);
  if (native) return native.reader.has(id);
  const p = idIndexes.get(ids);
  if (!p) return ids.includes(id);
  const position = p.root.first.get(id);
  return (position !== undefined && position < p.prefix) || ids.includes(id, p.prefix);
}

/** Explicit native processed-key operations; both existing modes still store arrays. */
export function appendProcessedKey(ids: string[], id: string): void {
  const native = radixStates.get(ids);
  if (native) {
    if (!native.candidate) throw new Error('Cannot append to published DO processed keys');
    native.candidate.append(id);
    native.invalidate();
  } else ids.push(id);
}

/** Preserve chronology and multiplicity, including duplicate keys. */
export function processedKeysWithPrefix(ids: readonly string[] | undefined, prefix: string): string[] {
  const native = ids && radixStates.get(ids);
  return native ? native.reader.byPrefix(prefix) : ids?.filter(id => id.startsWith(prefix)) ?? [];
}

export function someProcessedKeyWithPrefix(ids: readonly string[] | undefined, prefix: string, test: (id: string) => boolean): boolean {
  const native = ids && radixStates.get(ids);
  return native ? native.reader.byPrefix(prefix).some(test) : ids?.some(id => id.startsWith(prefix) && test(id)) ?? false;
}

export function pruneProcessedRound(ids: readonly string[], round: number): string[] {
  const native = radixStates.get(ids);
  if (native) {
    if (!native.candidate) throw new Error('Cannot prune published DO processed keys');
    const next = native.candidate.fork();
    next.pruneRound(round);
    return radixView(native.ledger, next);
  }
  const prefixes = [`battle:${round}:`, `battle-power:${round}:`, `battle-result:${round}:`,
    `before-lose:${round}:`, `battle-phase:${round}`, `battle-terminal:${round}`,
    `native-play-callback:started:${round}:`, `native-play-callback:completed:${round}:`];
  // Keep the old delimiter-free startsWith semantics for phase and terminal.
  return ids.filter(id => !prefixes.some(prefix => id.startsWith(prefix)));
}

export function processedKeyCount(ids: readonly string[]): number {
  return ids.length;
}

export type DoProcessedUpdate = { kind: 'append' | 'replace'; ids: string[] } | { kind: 'ops'; operations: readonly DoProcessedKeyOp[] };

type RadixState = { ledger: DoProcessedKeyLedger; reader: DoProcessedKeyReader; invalidate: () => void; candidate?: DoProcessedKeyCandidate };
const radixStates = new WeakMap<readonly string[], RadixState>();
function radixView(ledger: DoProcessedKeyLedger, candidate?: DoProcessedKeyCandidate): string[] {
  const reader = candidate?.reader ?? ledger.read();
  let dense: string[] | undefined;
  const compatibilityRead = () => dense ??= reader.materializeForColdValidation();
  // Structured clone of this private view is forbidden. Expose compatibility
  // reads for explicitly materializing an already verified native cold result.
  const result = new Proxy<string[]>([], {
    get(target, key, receiver) {
      if (key === 'length') return reader.activeCount;
      if (key === 'includes') return (id: string, fromIndex = 0) =>
        fromIndex === 0 ? reader.has(id) : compatibilityRead().includes(id, fromIndex);
      if (key === 'slice') return (start?: number, end?: number) => compatibilityRead().slice(start, end);
      if (key === Symbol.iterator) return () => compatibilityRead().values();
      if (typeof key === 'string' && /^(0|[1-9][0-9]*)$/.test(key)) return compatibilityRead()[Number(key)];
      return Reflect.get(target, key, receiver);
    },
    has(target,key) { return typeof key === 'string' && /^(0|[1-9][0-9]*)$/.test(key) ? Number(key) < reader.activeCount : Reflect.has(target,key); },
    ownKeys() { return [...Array.from({ length: reader.activeCount }, (_, i) => String(i)), 'length']; },
    getOwnPropertyDescriptor(target,key) {
      if (typeof key === 'string' && /^(0|[1-9][0-9]*)$/.test(key) && Number(key) < reader.activeCount) {
        return { configurable:true, enumerable:true, writable:false, value:compatibilityRead()[Number(key)] };
      }
      return Reflect.getOwnPropertyDescriptor(target,key);
    },
    set() { throw new Error('Use typed DO processed-key operations'); },
    deleteProperty() { throw new Error('Use typed DO processed-key operations'); },
  });
  radixStates.set(result, { ledger, reader, invalidate: () => { dense = undefined; }, ...(candidate ? { candidate } : {}) });
  return result;
}
function seedDoProcessedKeys(ids: readonly string[]): DoProcessedKeyLedger {
  const ledger = new DoProcessedKeyLedger();
  const initial = ledger.fork();
  for (const id of ids) initial.append(id);
  initial.publishAfterDurableCommit();
  return ledger;
}
/** Only the real DO session opts into this representation. */
export function hasDoStageHistory(state: GameState): boolean {
  const rt = state.abilityRuntime;
  return !!rt && isDoAppendSequence(state.log) && isDoAppendSequence(rt.events) && !!radixStates.get(rt.processedEvents)?.candidate;
}
export function useDoProcessedCandidate(runtime: Runtime): void {
  if (radixStates.has(runtime.processedEvents)) return;
  const ledger = seedDoProcessedKeys(runtime.processedEvents);
  runtime.processedEvents = radixView(ledger, ledger.fork());
}
export function installDoProcessedArchive(runtime: Runtime, ledger: DoProcessedKeyLedger): void {
  runtime.processedEvents = radixView(ledger);
}
/** The caller must verify the signed archive before reconstructing typed ops. */
export function recoverDoProcessedArchive(updates: readonly DoProcessedUpdate[]): DoProcessedKeyLedger {
  function* batches(): Iterable<readonly unknown[]> {
    let first = true;
    for (const update of updates) {
      if (first && update.kind !== 'replace') throw new Error('Missing initial processed-key seed');
      if (update.kind === 'ops') yield update.operations;
      else if (update.kind === 'replace' && first) {
        if (!Array.isArray(update.ids)) throw new Error('Invalid native processed seed');
        yield update.ids.map(id => ({ kind: 'append_processed_id', id }));
      } else throw new Error('Invalid native processed operation history');
      first = false;
    }
    if (first) throw new Error('Missing initial processed-key seed');
  }
  return reconstructDoProcessedKeys(batches());
}

export function doProcessedMutationCount(processedEvents: string[]): number {
  const native = radixStates.get(processedEvents);
  if (native?.candidate) return native.candidate.archiveOps().length;
  return processedKeyCount(processedEvents);
}

/** Cleanup legitimately prunes some active idempotence keys, but that never
 * deletes past records from the archive. Record an explicit replacement only
 * if the active array was replaced by the engine. */
export function captureDoProcessedUpdate(before: string[], after: string[]): DoProcessedUpdate[] {
  const native = radixStates.get(after);
  if (native) {
    if (!native.candidate) throw new Error('Missing native processed candidate before commit');
    const operations = native.candidate.archiveOps();
    return operations.length ? [{ kind:'ops', operations }] : [];
  }
  const from = idIndexes.get(before);
  const to = idIndexes.get(after);
  if (from && to && from.root === to.root && to.prefix === before.length && after.length >= before.length) {
    return after.length === before.length ? [] : [{ kind: 'append', ids: after.slice(before.length) }];
  }
  return [{ kind: 'replace', ids: after.slice() }];
}
