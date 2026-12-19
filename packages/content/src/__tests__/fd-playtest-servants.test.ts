import { sourceAssetPath } from './source-assets';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { loadPlaytestContentPack, validateLoadedPlaytestPack } from '../playtest-pack-loader';

const pack = loadPlaytestContentPack(resolve('data/packs/fd-playtest-v1/pack.json'), {
  workspaceRoot: resolve('.'),
});

const legacySeven = [
  'servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.artoria-alt',
  'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki',
];
const readJson = <T>(path: string): T => JSON.parse(readFileSync(resolve(path), 'utf8')) as T;
const art = readJson<{ cards: Record<string, string>; entities: Record<string, string> }>('apps/client/src/state/fd-production-servant-art.json');
const digest = (path: string) => createHash('sha256').update(readFileSync(resolve(path))).digest('hex');

describe('fd-playtest-v1 servant content', () => {
  it('loads every manifest servant in order and retains the original seven', () => {
    const files = [...pack.manifest.servantFiles, ...(pack.manifest.authoringServantFiles ?? [])];
    const approvedIds = files.map(path => readJson<{ id: string }>(path).id);
    const actualIds = pack.servants.map(servant => servant.id);
    expect(actualIds).toEqual(approvedIds);
    expect(new Set(actualIds).size).toBe(actualIds.length);
    expect(actualIds.slice(0, legacySeven.length)).toEqual(legacySeven);

    const compiled = readJson<{ rules: { characters: Record<string, {
      publicInformation?: { initialRoster?: string };
    }> } }>('data/generated/fd-playtest-v1.content-library.json');
    expect(actualIds.filter(id => compiled.rules.characters[id]?.publicInformation?.initialRoster === 'replacement_only'))
      .toEqual(['servant.albion']);
    for (const id of actualIds) expect(compiled.rules.characters[id], id).toBeDefined();
  });

  it('gives every servant a valid twelve-card starting deck and three skills', () => {
    const cardIds = new Set(pack.cards.map((card) => card.id));
    const resolvableCardIds = new Set([
      ...cardIds,
      ...Object.values(pack.dictionaries.basicAttacks).map((entry) => entry.id),
    ]);
    for (const servant of pack.servants) {
      const total = servant.startingDeck.entries.reduce((sum, entry) => sum + entry.copies, 0);
      expect(total, servant.id).toBe(12);
      expect(servant.startingDeck.size).toBe(12);
      expect(servant.skillCardIds).toHaveLength(3);
      expect(cardIds.has(servant.overviewCardId), servant.id).toBe(true);
      for (const cardId of [
        ...servant.skillCardIds,
        ...(servant.linkedCards.generated ?? []),
      ]) {
        expect(cardIds.has(cardId), `${servant.id} -> ${cardId}`).toBe(true);
      }
      for (const entry of servant.startingDeck.entries) {
        if (entry.entryType === 'named') expect(resolvableCardIds.has(entry.cardId!), entry.cardId).toBe(true);
      }
    }
  });

  it('preserves card text, timing, cost, power and original source evidence for product display', () => {
    const cards = pack.cards.filter((card) => card.id.startsWith('servant.'));

    expect(cards.length).toBeGreaterThan(25);
    expect(cards.some((card) => card.printedText?.length)).toBe(true);
    expect(cards.some((card) => card.timing?.includes('action'))).toBe(true);
    expect(cards.some((card) => card.printedCost !== undefined)).toBe(true);
    expect(cards.some((card) => card.printedValue !== undefined || card.printedValueExpression)).toBe(true);

    // Provenance metadata is not a claim that every original bitmap exists in this
    // CHM extraction or that its positional path is the exact rendered card.
    // Keep the legacy seven's original evidence and the served PNGs as separate checks.
    for (const card of cards) {
      expect(card.source.htmPath).toMatch(/^chm-extract\//);
      expect(existsSync(sourceAssetPath(card.source.htmPath)), card.id).toBe(true);
      expect(card.source.imagePath).toMatch(/^(?:chm-extract\/|apps\/client\/public\/assets\/fd\/real\/production-servants\/|batch3-evidence\/[a-z-]+\/).+\.png$/i);
      expect(card.source.reviewedAgainstImage, card.id).toBe(true);
      if (legacySeven.some(id => card.id.startsWith(id + '.'))) {
        expect(card.source.imagePath).toMatch(/^chm-extract\/图包\//);
        expect(existsSync(sourceAssetPath(card.source.imagePath)), card.id).toBe(true);
      }
      const served = art.cards[card.id] ?? (card.cardType === 'servant_overview'
        ? art.entities[card.id.replace(/\.overview$/, '')] : undefined);
      expect(typeof served, card.id).toBe('string');
      expect(served, card.id).toMatch(/^\/assets\/fd\/real\/production-servants\/[^/]+\.png$/);
      expect(existsSync(resolve('apps/client/public' + served)), card.id).toBe(true);
    }
  });

  it('corroborates Euryale Independent Action served art with its exact authored CHM evidence', () => {
    const id = 'servant.euryale.skill.sc-euryale-1';
    const expectedHash = 'ed44780ea7dd9ed5d4d6738a848992fa31f09e16d49deb686c17740562a0e934';
    const raw = readJson<{ cards: { id: string; source?: { imagePath: string; imageSha256: string }; }[] }>(
      'data/authoring/servants/servant.euryale.json',
    );
    const source = raw.cards.find(card => card.id === id)?.source;
    expect(source).toMatchObject({
      imagePath: 'chm-extract/图包/ScreenShot_2025-10-30_192733_130.png',
      imageSha256: expectedHash,
    });
    expect(pack.cards.find(card => card.id === id)?.source).toMatchObject({
      imagePath: source!.imagePath, imageIndex: 4, reviewedAgainstImage: true,
    });
    // The different, undigested record is not promoted as exact evidence.
    expect(pack.cards.find(card => card.id === 'servant.euryale.skill.sc-euryale-3')?.source).toMatchObject({
      imagePath: 'chm-extract/图包/ScreenShot_2025-11-01_160409_161.png', imageIndex: 2,
    });
    expect(digest(sourceAssetPath(source!.imagePath))).toBe(expectedHash);
    expect(art.cards[id]).toBe('/assets/fd/real/production-servants/' + id + '.png');
    expect(digest('apps/client/public' + art.cards[id])).toBe(expectedHash);
  });

  it('validates without blocking issues', () => {
    expect(validateLoadedPlaytestPack(pack, { workspaceRoot: resolve('.') }).filter((issue) => issue.blocking)).toEqual([]);
  });
});
