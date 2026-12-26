import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { node, nodes, str } from '../../src/ability/authoring-value-readers';

describe('authoring value readers: preserved normalization contract', () => {
  it('preserves non-array object references and returns fresh empty records for all other values', () => {
    const input = { enabled: false, count: 0 };
    expect(node(input)).toBe(input);
    const nullPrototype = Object.create(null);
    expect(node(nullPrototype)).toBe(nullPrototype);
    const date = new Date(0);
    expect(node(date)).toBe(date);
    for (const invalid of [null, undefined, [], false, 0, 123, '', 'object']) {
      expect(node(invalid)).toEqual({});
      expect(node(invalid)).not.toBe(node(invalid));
    }
  });

  it('maps array items independently without coercing scalars or compacting sparse slots', () => {
    const first = { a: 1 };
    const items = [first, null, false, 2, [], 'text'];
    const mapped = nodes(items);
    expect(mapped).toEqual([first, {}, {}, {}, {}, {}]);
    expect(mapped[0]).toBe(first);
    expect(mapped).not.toBe(items);
    expect(mapped[1]).not.toBe(mapped[2]);
    const sparse = new Array(2);
    sparse[1] = first;
    const preserved = nodes(sparse);
    expect(preserved).toHaveLength(2);
    expect(0 in preserved).toBe(false);
    expect(preserved[1]).toBe(first);
    for (const invalid of [undefined, null, {}, false, 2, '[]']) {
      expect(nodes(invalid)).toEqual([]);
      expect(nodes(invalid)).not.toBe(nodes(invalid));
    }
  });

  it('preserves literal string contents and never coerces nonstrings', () => {
    for (const text of ['', '0', 'false', '  exact text  ']) expect(str(text)).toBe(text);
    for (const invalid of [undefined, null, false, 0, 12, {}, [], new String('boxed')]) expect(str(invalid)).toBe('');
  });

  it('keeps the former loader and package entrypoint bindings available', async () => {
    for (const entry of [await import('../../src/ability/loader'), await import('../../src/index')]) {
      expect(entry.node).toBe(node);
      expect(entry.nodes).toBe(nodes);
      expect(entry.str).toBe(str);
    }
  });
  it('preserves adapter-report output through the real authoring loader and consumer', async () => {
    const path = 'data/authoring/servants/servant.artoriac.json';
    const raw = JSON.parse(readFileSync(path, 'utf8'));
    const { loadAuthoringJson } = await import('../../src/ability/loader');
    const { buildAuthoringAdapterReport } = await import('../../src/ability/report');
    const pack = loadAuthoringJson(raw);
    const report = buildAuthoringAdapterReport(pack, raw, path);
    expect(report.summary.cards).toBe(raw.cards.length);
    expect(report.externalDeckDefinitions).toEqual(raw.deck
      .map((entry: { cardId: string }) => entry.cardId)
      .filter((id: string) => !pack.cards[id]));
    expect(report.openQuestions).toEqual(raw.openQuestions ?? []);
  });
});
