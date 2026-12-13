import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { compileExecutableCardPack } from '../../../../../../packages/rules/src/ability/executable-card-pack';
import { describe, expect, it, vi } from 'vitest';

const servantMarker = 'servant.artoriac';
const masterMarker = 'master.kayneth';
const asset = '../../../../../../data/generated/fd-playtest-v1.content-library.json';

describe('replacement-only roster boundary', () => {
  it('keeps both compiled replacements out of browser choices and both Session start paths', async () => {
    vi.resetModules();
    vi.doMock('../../../../../../data/generated/fd-playtest-v1.content-library.json', () => {
      const requestedPack = 'data/packs/fd-playtest-v1/pack.json';
      const workspaceRoot = [process.cwd(), resolve(process.cwd(), '../..')]
        .find(root => existsSync(resolve(root, requestedPack)));
      if (!workspaceRoot) throw new Error('Expected the FD workspace root or apps/client');
      const { library } = compileLoadedPlaytestPack(loadPlaytestContentPack(resolve(workspaceRoot, requestedPack), {
        workspaceRoot,
      }));
      for (const marker of [masterMarker, servantMarker]) {
        const input = library.rules.archives.find(archive => archive.id === marker)!;
        const publicInformation = input.publicInformation;
        input.publicInformation = {
          ...(publicInformation !== null && typeof publicInformation === 'object' ? publicInformation : {}),
          initialRoster: 'replacement_only',
        };
      }
      const rules = compileExecutableCardPack(library);
      expect(rules.decks[servantMarker]).toHaveLength(12);
      for (const marker of [masterMarker, servantMarker]) {
        const character = rules.characters[marker]!;
        expect(character.publicInformation?.initialRoster).toBe('replacement_only');
        expect(character.cardIds.length).toBeGreaterThan(0);
        expect(character.cardIds.every(id => rules.cards[id])).toBe(true);
      }
      return { default: { ...library, rules } };
    });
    try {
      const { loadCompiledCandidatePool } = await import('./roster-candidate-pool');
      const { createMatchSession } = await import('@fd/rules/match-session');
      const { createMatchRoom } = await import('@fd/rules/match-room');
      const { masters, servants, replacementOnlyIds } = loadCompiledCandidatePool();
      const startingMasterIds = masters.slice(0, 7).map(master => master.id);
      const startingServantIds = servants.slice(0, 7).map(servant => servant.id);
      expect([...replacementOnlyIds]).toEqual(expect.arrayContaining([masterMarker, servantMarker]));
      expect(masters.some(master => master.id === masterMarker)).toBe(false);
      expect(servants.some(servant => servant.id === servantMarker)).toBe(false);
      expect(startingMasterIds).toHaveLength(7);
      expect(startingServantIds).toHaveLength(7);
      expect(() => createMatchSession({ startingMasterIds: [masterMarker, ...startingMasterIds.slice(1)] }))
        .toThrow('Starting master pool contains an unavailable master: ' + masterMarker);
      expect(() => createMatchRoom({ startingMasterIds: [masterMarker, ...startingMasterIds.slice(1)] }))
        .toThrow('Starting master pool contains an unavailable master: ' + masterMarker);
      expect(() => createMatchSession({ startingServantIds: [servantMarker, ...startingServantIds.slice(1)] }))
        .toThrow('Starting servant pool contains an unavailable servant: ' + servantMarker);
      const explicit = createMatchSession({ startingMasterIds, startingServantIds, seed: 20261204 });
      expect(explicit.pairings.map(pair => pair.master.id).sort()).toEqual([...startingMasterIds].sort());
      expect(explicit.pairings.map(pair => pair.servant.id).sort()).toEqual([...startingServantIds].sort());
      for (const seed of [3, 5, 42, 20261204]) {
        const automatic = createMatchSession({ seed });
        expect(automatic.pairings.some(pair => pair.master.id === masterMarker || pair.servant.id === servantMarker)).toBe(false);
      }
    } finally {
      vi.doUnmock(asset);
      vi.resetModules();
    }
  });
});
