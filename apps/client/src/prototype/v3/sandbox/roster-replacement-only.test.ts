import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { compileExecutableCardPack } from '../../../../../../packages/rules/src/ability/executable-card-pack';
import { describe, expect, it, vi } from 'vitest';

const marker = 'servant.artoriac';
const asset = '../../../../../../data/generated/fd-playtest-v1.content-library.json';

describe('replacement-only roster boundary', () => {
  it('keeps a compiled replacement out of browser choices and both Session start paths', async () => {
    vi.resetModules();
    vi.doMock('../../../../../../data/generated/fd-playtest-v1.content-library.json', () => {
      const { library } = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', {
        workspaceRoot: process.cwd(),
      }));
      const input = library.rules.archives.find(archive => archive.id === marker)!;
      const publicInformation = input.publicInformation;
      input.publicInformation = {
        ...(publicInformation !== null && typeof publicInformation === 'object' ? publicInformation : {}),
        initialRoster: 'replacement_only',
      };
      const rules = compileExecutableCardPack(library);
      const character = rules.characters[marker]!;
      expect(rules.decks[marker]).toHaveLength(12);
      expect(character.cardIds.every(id => rules.cards[id])).toBe(true);
      return { default: { ...library, rules } };
    });
    try {
      const { loadCompiledCandidatePool } = await import('./roster-candidate-pool');
      const { createMatchSession } = await import('@fd/rules/match-session');
      const pool = loadCompiledCandidatePool().servants;
      const starters = pool.slice(0, 7).map(servant => servant.id);
      expect(pool.some(servant => servant.id === marker)).toBe(false);
      expect(starters).toHaveLength(7);
      expect(() => createMatchSession({ startingServantIds: [marker, ...starters.slice(1)] }))
        .toThrow('Starting servant pool contains an unavailable servant: ' + marker);
      const explicit = createMatchSession({ startingServantIds: starters, seed: 20261204 });
      expect(explicit.pairings.map(pair => pair.servant.id).sort()).toEqual([...starters].sort());
      for (const seed of [3, 5, 42, 20261204]) {
        expect(createMatchSession({ seed }).pairings.some(pair => pair.servant.id === marker)).toBe(false);
      }
    } finally {
      vi.doUnmock(asset);
      vi.resetModules();
    }
  });
});
