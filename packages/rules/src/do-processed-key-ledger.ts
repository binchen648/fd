/**
 * Internal DO-only building block. Not installed in GameState or the legacy
 * save/replay path. Callers must authenticate and order the archive before
 * reconstructing it here. Publishing is only allowed after durable commit.
 */
export type DoProcessedKeyOp =
  | Readonly<{ kind: 'append_processed_id'; id: string }>
  | Readonly<{ kind: 'prune_round_processed_ids'; round: number }>;

type Occurrence = Readonly<{ ordinal: number; previous: Occurrence | undefined }>;
type Node = Readonly<{ children: ReadonlyMap<string, Node>; occurrences?: Occurrence; active: number }>;
type Version = Readonly<{ root: Node | undefined; appended: number }>;
const EMPTY: Node = { children: new Map(), active: 0 };

function validateId(id: unknown): asserts id is string {
  if (typeof id !== 'string' || id.length === 0 || id.length > 4096) throw new Error('Invalid durable processed ID');
}
function cleanupPrefixes(round: number): string[] {
  if (!Number.isSafeInteger(round) || round < 1 || round > 11) throw new Error('Invalid durable cleanup round');
  // The original predicate intentionally has no final delimiter for the
  // battle-phase and terminal keys. Match startsWith exactly, including 1/10.
  return [`battle:${round}:`, `battle-power:${round}:`, `battle-result:${round}:`,
    `before-lose:${round}:`, `battle-phase:${round}`, `battle-terminal:${round}`,
    `native-play-callback:started:${round}:`, `native-play-callback:completed:${round}:`];
}
function find(root: Node | undefined, prefix: string): Node | undefined {
  for (let i = 0; i < prefix.length && root; i++) root = root.children.get(prefix[i]!);
  return root;
}

export interface DoProcessedKeyReader {
  readonly activeCount: number;
  has(id: string): boolean;
  /** For explicit native prefix queries, not ordinary enumeration. */
  byPrefix(prefix: string): string[];
  /** Cold validation only; reconstruct the legacy array in native order. */
  materializeForColdValidation(): string[];
}
export interface DoProcessedKeyCandidate {
  readonly reader: DoProcessedKeyReader;
  fork(): DoProcessedKeyCandidate;
  append(id: string): void;
  pruneRound(round: number): void;
  archiveOps(): readonly DoProcessedKeyOp[];
  publishAfterDurableCommit(): void;
  discard(): void;
}

export class DoProcessedKeyLedger {
  #head: Version = { root: undefined, appended: 0 };
  #nodeWrites = 0;

  /** Diagnostics count only path-copied trie nodes, never card/ID payloads. */
  diagnostics(): Readonly<{ nodeWrites: number }> { return { nodeWrites: this.#nodeWrites }; }

  #path(root: Node | undefined, id: string) {
    const path: Node[] = [];
    for (let i = 0; i < id.length; i++) {
      path.push(root ?? EMPTY);
      root = root?.children.get(id[i]!);
    }
    return { path, leaf: root };
  }
  #rewrite(path: Node[], id: string, terminal: Node | undefined): Node | undefined {
    let child = terminal;
    for (let i = path.length - 1; i >= 0; i--) {
      const node = path[i]!, key = id[i]!;
      const active = node.active - (node.children.get(key)?.active ?? 0) + (child?.active ?? 0);
      const children = new Map(node.children);
      if (child) children.set(key, child); else children.delete(key);
      child = active ? { ...node, children, active } : undefined;
      this.#nodeWrites++;
    }
    return child;
  }
  #reader(version: () => Version): DoProcessedKeyReader {
    const rows = (prefix: string) => {
      const leaf = find(version().root, prefix);
      if (!leaf) return [];
      const stack: [string, Node][] = [[prefix, leaf]];
      const found: [number, string][] = [];
      while (stack.length) {
        const [key, node] = stack.pop()!;
        for (let stamp = node.occurrences; stamp; stamp = stamp.previous) found.push([stamp.ordinal, key]);
        for (const [unit, next] of node.children) stack.push([key + unit, next]);
      }
      return found.sort((a, b) => a[0] - b[0]).map(([, id]) => id);
    };
    return {
      get activeCount() { return version().root?.active ?? 0; },
      has: id => !!find(version().root, id)?.occurrences,
      byPrefix: prefix => {
        if (!prefix) throw new Error('Empty processed key prefix');
        return rows(prefix);
      },
      materializeForColdValidation: () => rows(''),
    };
  }

  read(): DoProcessedKeyReader {
    const fixed = this.#head;
    return this.#reader(() => fixed);
  }
  fork(): DoProcessedKeyCandidate { return this.#fork(this.#head, this.#head, []); }

  #fork(parent: Version, base: Version, inherited: readonly DoProcessedKeyOp[]): DoProcessedKeyCandidate {
    let version = base, closed = false;
    const ops: DoProcessedKeyOp[] = inherited.slice();
    const active = () => {
      if (closed) throw new Error('Closed durable processed candidate');
      return version;
    };
    return {
      reader: this.#reader(active),
      fork: () => this.#fork(parent, active(), ops),
      append: id => {
        const prior = active();
        validateId(id);
        if (prior.appended === Number.MAX_SAFE_INTEGER) throw new Error('Processed ordinal limit');
        const { path, leaf = EMPTY } = this.#path(prior.root, id);
        version = { appended: prior.appended + 1, root: this.#rewrite(path, id, {
          ...leaf, occurrences: { ordinal: prior.appended, previous: leaf.occurrences }, active: leaf.active + 1,
        }) };
        this.#nodeWrites++;
        ops.push(Object.freeze({ kind: 'append_processed_id', id }));
      },
      pruneRound: round => {
        const prior = active();
        const prefixes = cleanupPrefixes(round);
        let root = prior.root;
        for (const prefix of prefixes) {
          const { path, leaf } = this.#path(root, prefix);
          if (leaf) root = this.#rewrite(path, prefix, undefined);
        }
        version = { ...prior, root };
        ops.push(Object.freeze({ kind: 'prune_round_processed_ids', round }));
      },
      archiveOps: () => { active(); return ops.slice(); },
      publishAfterDurableCommit: () => {
        active();
        if (this.#head !== parent) throw new Error('Stale durable processed candidate');
        // Even an empty published candidate consumes its parent identity.
        this.#head = { ...version };
        closed = true;
      },
      discard: () => { closed = true; },
    };
  }
}

/** Replay an already authenticated, ordered batch; any invalid op aborts it. */
export function reconstructDoProcessedKeys(batches: Iterable<readonly unknown[]>): DoProcessedKeyLedger {
  const ledger = new DoProcessedKeyLedger();
  for (const batch of batches) {
    if (!Array.isArray(batch)) throw new Error('Invalid durable processed batch');
    const stage = ledger.fork();
    try {
      for (const value of batch) {
        if (!value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== 2)
          throw new Error('Invalid durable processed op');
        const op = value as Record<string, unknown>;
        if (op.kind === 'append_processed_id') {
          validateId(op.id);
          stage.append(op.id);
        } else if (op.kind === 'prune_round_processed_ids' && typeof op.round === 'number') {
          stage.pruneRound(op.round);
        } else throw new Error('Invalid durable processed op');
      }
      stage.publishAfterDurableCommit();
    } catch (error) { stage.discard(); throw error; }
  }
  return ledger;
}
