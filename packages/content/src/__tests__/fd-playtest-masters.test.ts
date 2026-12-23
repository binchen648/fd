import { sourceAssetPath } from './source-assets';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { loadPlaytestContentPack, validateLoadedPlaytestPack } from '../playtest-pack-loader';

const pack = loadPlaytestContentPack(resolve('data/packs/fd-playtest-v1/pack.json'), {
  workspaceRoot: resolve('.'),
});

describe('fd-playtest-v1 master content', () => {
  it('loads every independently registered master and retains the previously approved playable baseline', () => {
    const expected = [
      'master.akasha',
      'master.akiha',
      'master.alice',
      'master.amakusa',
      'master.araya',
      'master.bazett',
      'master.caren',
      'master.caules',
      'master.caules-yggdmillennia',
      'master.celenike',
      'master.chaos',
      'master.dan',
      'master.darnic',
      'master.fiore',
      'master.fou',
      'master.fujino',
      'master.gatou',
      'master.iliya',
      'master.irisviel',
      'master.kayneth',
      'master.kiritsugu',
      'master.maiya',
      'master.olga-marie',
      'master.peperoncino',
      'master.rin',
      'master.shinji',
      'master.shirou-emiya',
      'master.sieg',
      'master.sion',
      'master.taiga',
      'master.waver',
      'master.zouken',
    ];
    const read = (path: string) => JSON.parse(readFileSync(resolve(path), 'utf8'));
    const manifest = read('data/packs/fd-playtest-v1/pack.json');
    const registered = [...manifest.masterFiles, ...manifest.authoringMasterFiles].map(path => read(path).id);
    expect(new Set(registered).size).toBe(registered.length);
    expect(registered).toEqual(expect.arrayContaining(expected));
    expect(pack.masters.map(master => master.id).sort()).toEqual(registered.sort());
  });

  it('keeps every master overview, skill, command spell and generated card resolvable', () => {
    const cardIds = new Set(pack.cards.map((card) => card.id));

    for (const master of pack.masters) {
      expect(cardIds.has(master.overviewCardId), master.id).toBe(true);
      for (const cardId of [
        ...master.skillCardIds,
        ...master.commandSpellCardIds,
        ...(master.linkedCards.generated ?? []),
      ]) {
        expect(cardIds.has(cardId), `${master.id} -> ${cardId}`).toBe(true);
      }
    }
  });

  it('preserves card text, timing, cost, power and original source evidence for product display', () => {
    const cards = pack.cards.filter((card) => card.id.startsWith('master.'));

    expect(cards.length).toBeGreaterThan(20);
    expect(cards.some((card) => card.printedText?.length)).toBe(true);
    expect(cards.some((card) => card.timing?.includes('action'))).toBe(true);
    expect(cards.some((card) => card.printedCost !== undefined)).toBe(true);
    expect(cards.some((card) => card.printedValue !== undefined)).toBe(true);

    const historical = new Set(['kayneth', 'shinji', 'kiritsugu', 'maiya', 'gatou', 'irisviel', 'olga-marie']);
    for (const card of cards) {
      expect(card.source.htmPath, card.id).toMatch(/^chm-extract\//);
      expect(card.source.imagePath, card.id).toMatch(/\.(png|webp)$/i);
      expect(typeof card.source.reviewedAgainstImage, card.id).toBe('boolean');
      // These seven archives are the original verified CHM image group. Later
      // batches can have documented external or packaged art sources.
      if (historical.has(card.id.split('.')[1]!)) {
        expect(card.source.imagePath).toMatch(/^chm-extract\/图包\//);
        expect(existsSync(sourceAssetPath(card.source.imagePath)), card.id).toBe(true);
      }
    }
  });

  it('validates without blocking issues', () => {
    expect(validateLoadedPlaytestPack(pack, { workspaceRoot: resolve('.') }).filter((issue) => issue.blocking)).toEqual([]);
  });
});
