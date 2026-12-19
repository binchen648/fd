import { DoPersistentSequence } from './do-persistent-sequence';

/** Array-shaped compatibility only for audited DO-native callers.
 * This view never enters an opaque clone/serialization or client projection. */
type BranchState<T> = { prefix: DoPersistentSequence<T>; suffix: T[] };
const views = new WeakMap<readonly unknown[], BranchState<unknown>>();
const appendPrefix = <T>(prefix: DoPersistentSequence<T>, value: T) => prefix.append(value);

function at<T>(b: BranchState<T>, i: number): T | undefined {
  if (i < 0) return undefined;
  return i >= b.prefix.length ? b.suffix[i - b.prefix.length] : b.prefix.at(i);
}
const arrayIndex = (key: PropertyKey): number =>
  typeof key === 'string' && /^(0|[1-9][0-9]*)$/.test(key) ? Number(key) : -1;
const lengthOf = <T>(b: BranchState<T>) => b.prefix.length + b.suffix.length;
const asInteger = (value: number) => Number.isNaN(value) ? 0 : Math.trunc(value);
function clampIndex(value: number, length: number): number {
  const i = asInteger(value);
  return i < 0 ? Math.max(length + i, 0) : Math.min(i, length);
}
function slice<T>(b: BranchState<T>, from = 0, to?: number): T[] {
  const length = lengthOf(b), start = clampIndex(from, length), end = clampIndex(to ?? length, length);
  if (start >= b.prefix.length) return b.suffix.slice(start - b.prefix.length, Math.max(start,end) - b.prefix.length);
  const result: T[] = [];
  for (let i = start; i < end; i++) result.push(at(b,i)!);
  return result;
}
function concat<T>(b: BranchState<T>, parts: readonly (T | readonly T[])[]): T[] {
  const suffix = b.suffix.slice();
  for (const part of parts) {
    if (Array.isArray(part)) { for (const row of part) suffix.push(row); }
    else suffix.push(part as T);
  }
  return view({ prefix: b.prefix, suffix });
}
function view<T>(b: BranchState<T>): T[] {
  const result = new Proxy<T[]>([], {
    get(target, key, receiver) {
      if (key === 'length') return lengthOf(b);
      if (key === 'slice') return (start?: number, end?: number) => slice(b, start, end);
      if (key === 'concat') return (...parts: (T | readonly T[])[]) => concat(b, parts);
      const i = arrayIndex(key);
      return i < 0 ? Reflect.get(target, key, receiver) : at(b, i);
    },
    has(target, key) {
      const i = arrayIndex(key);
      return i < 0 ? Reflect.has(target, key) : i < lengthOf(b);
    },
    set(_target, key, value) {
      const length = lengthOf(b);
      if (key === 'length') {
        if (!Number.isSafeInteger(value) || value < b.prefix.length || value > length) throw new Error('Cannot resize durable sequence');
        b.suffix.length = value - b.prefix.length;
        return true;
      }
      const i = arrayIndex(key);
      if (i < b.prefix.length || i > length) throw new Error('Cannot alter durable sequence prefix');
      b.suffix[i - b.prefix.length] = value as T;
      return true;
    },
    getOwnPropertyDescriptor(target, key) {
      const i = arrayIndex(key);
      if (i >= 0 && i < lengthOf(b)) return { configurable: true, enumerable: true, writable: true, value: at(b,i) };
      return Reflect.getOwnPropertyDescriptor(target,key);
    },
    ownKeys() { return [...Array.from({ length: lengthOf(b) }, (_, i) => String(i)), 'length']; },
    defineProperty() { throw new Error('Cannot define properties on durable sequence'); },
    deleteProperty() { throw new Error('Cannot delete durable sequence rows'); },
  });
  views.set(result, b as unknown as BranchState<unknown>);
  return result;
}
const state = <T>(value: readonly T[]) => views.get(value) as BranchState<T> | undefined;
export const isDoAppendSequence = (value: readonly unknown[]) => views.has(value);

/** Legacy inputs instantiate a prefix only at genesis/cold construction. */
export function forkDoAppendSequence<T>(value: readonly T[], own: (rows: readonly T[]) => T[]): T[] {
  const current = state(value);
  if (current) return view({ prefix: current.prefix, suffix: structuredClone(current.suffix) });
  const prefix = own(value).reduce<DoPersistentSequence<T>>(appendPrefix, DoPersistentSequence.empty<T>());
  return view({ prefix, suffix: [] });
}
export function commitDoAppendSequence<T>(value: readonly T[], own: (rows: readonly T[]) => T[]): T[] {
  const current = state(value);
  if (!current) return forkDoAppendSequence(value, own);
  return view({ prefix: own(current.suffix).reduce<DoPersistentSequence<T>>(appendPrefix, current.prefix), suffix: [] });
}
export function appendToDoSequence<T>(value: T[], parts: readonly (T | readonly T[])[]): T[] {
  const current = state(value);
  return current ? concat(current, parts) : value.concat(...parts as (T | ConcatArray<T>)[]);
}
