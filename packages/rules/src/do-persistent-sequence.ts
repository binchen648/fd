const SEGMENT_SIZE = 32;

interface Row<T> {
  readonly value: T;
  readonly previous?: Row<T> | undefined;
}

interface Branch<T> {
  readonly left?: Tree<T> | undefined;
  readonly right?: Tree<T> | undefined;
}

type Tree<T> = Branch<T> | Row<T>;

function segmentAt<T>(node: Tree<T> | undefined, level: number, slot: number): Row<T> | undefined {
  while (node && level > 0) {
    const branch = node as Branch<T>;
    const half = 2 ** (level - 1);
    if (slot < half) {
      node = branch.left;
    } else {
      slot -= half;
      node = branch.right;
    }
    level--;
  }
  return node as Row<T> | undefined;
}

function setSegment<T>(node: Tree<T> | undefined, level: number, slot: number, row: Row<T>): Tree<T> {
  if (level === 0) return row;
  const branch = node as Branch<T> | undefined;
  const half = 2 ** (level - 1);
  return slot < half
    ? { left: setSegment(branch?.left, level - 1, slot, row), right: branch?.right }
    : { left: branch?.left, right: setSegment(branch?.right, level - 1, slot - half, row) };
}

/** Append-only sequence; retain the current instance to fork in O(1).
 * Appending links fresh rows and only copies the affected trie path, never prefix rows.
 * The container is immutable; callers must treat the appended values as immutable too.
 */
export class DoPersistentSequence<T> implements Iterable<T> {
  private constructor(
    public readonly length: number,
    private readonly level: number,
    private readonly tree: Tree<T> | undefined,
  ) {}

  static empty<T>(): DoPersistentSequence<T> {
    return new DoPersistentSequence<T>(0, 0, undefined);
  }

  append(...rows: readonly T[]): DoPersistentSequence<T> {
    return this.appendAll(rows);
  }

  /** Avoid spreading a potentially large cold-start iterable into function arguments. */
  appendAll(rows: Iterable<T>): DoPersistentSequence<T> {
    let { length, level, tree } = this;
    for (const value of rows) {
      if (length === Number.MAX_SAFE_INTEGER) throw new RangeError("persistent sequence capacity exceeded");
      const slot = Math.floor(length / SEGMENT_SIZE);
      if (slot >= 2 ** level) {
        tree = { left: tree };
        level++;
      }
      const previous = length % SEGMENT_SIZE === 0 ? undefined : segmentAt(tree, level, slot);
      tree = setSegment(tree, level, slot, { value, previous });
      length++;
    }
    return length === this.length ? this : new DoPersistentSequence(length, level, tree);
  }

  at(index: number): T | undefined {
    if (!Number.isSafeInteger(index)) return undefined;
    const resolved = index < 0 ? this.length + index : index;
    if (resolved < 0 || resolved >= this.length) return undefined;
    const slot = Math.floor(resolved / SEGMENT_SIZE);
    let row = segmentAt(this.tree, this.level, slot);
    for (let i = this.segmentEnd(slot) - 1; i > resolved; i--) row = row?.previous;
    return row?.value;
  }

  /** Half-open range with nonnegative integer endpoints, clamped to length. */
  range(start: number, end = this.length): T[] {
    if (!Number.isSafeInteger(start) || start < 0 || !Number.isSafeInteger(end) || end < 0) {
      throw new RangeError("invalid persistent sequence range");
    }
    end = Math.min(end, this.length);
    const values = new Array<T>(Math.max(0, end - start));
    for (let stop = end; stop > start;) {
      const slot = Math.floor((stop - 1) / SEGMENT_SIZE);
      const floor = Math.max(start, slot * SEGMENT_SIZE);
      let row = segmentAt(this.tree, this.level, slot);
      for (let i = this.segmentEnd(slot) - 1; i >= floor && row; i--) {
        if (i < stop) values[i - start] = row.value;
        row = row.previous;
      }
      stop = floor;
    }
    return values;
  }

  tail(count: number): T[] {
    if (!Number.isSafeInteger(count) || count < 0) throw new RangeError("invalid persistent sequence tail");
    return this.range(Math.max(0, this.length - count));
  }

  *[Symbol.iterator](): IterableIterator<T> {
    for (let start = 0; start < this.length;) {
      const end = Math.min(this.length, start + SEGMENT_SIZE);
      yield* this.range(start, end);
      start = end;
    }
  }

  private segmentEnd(slot: number): number {
    return Math.min(this.length, (slot + 1) * SEGMENT_SIZE);
  }
}
