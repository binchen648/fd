import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { verifyFdPlaytestV1 } from '../verify-fd-playtest-v1';
import { loadAuthoringJson } from '../../packages/rules/src/ability/loader';
import manifest from '../../data/packs/fd-playtest-v1/pack.json';
import andersen from '../../data/authoring/servants/servant.andersen.playtest.json';

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe('FD playtest v1 end-to-end verifier', () => {
  it('compiles, creates seven normal seats, advances, projects and serializes without leaking private cards', () => {
    const outputDirectory = mkdtempSync(join(tmpdir(), 'fd-playtest-verify-'));
    temporaryDirectories.push(outputDirectory);

    const result = verifyFdPlaytestV1({
      workspaceRoot: resolve('.'),
      outputDirectory,
    });

    const masters = manifest.masterFiles.length + manifest.authoringMasterFiles.length;
    const servants = manifest.servantFiles.length + manifest.authoringServantFiles.length;
    expect(result.summary).toEqual({
      masters,
      servants,
      events: 80,
      servantStartingDeckCards: servants * 12,
      seats: 7,
      blockingIssues: 0,
      privateViewLeaks: 0,
    });
    expect(result.ownerView.self?.hand.map(card => card.definitionId)).toEqual([
      'private.owner.attack.1', 'private.owner.attack.2', 'private.owner.attack.3',
    ]);
    expect(result.opponentView.players.find((player) => player.id === 'player-1')?.hand).toEqual({ count: 3 });
    expect(result.opponentSerialized).not.toContain('private.owner.attack');
    expect(result.frontendFixtureSerialized).not.toContain('servant.bb');
    expect(result.frontendFixtureSerialized).not.toContain('servant.babbage');
    expect(result.frontendFixtureSerialized).not.toContain('月之圣杯');
    expect(() => JSON.parse(result.frontendFixtureSerialized)).not.toThrow();
  });

  it.each(['wrong-source', 'wrong-subject'] as const)('keeps exact authored Story rules but rejects %s', mode => {
    expect(loadAuthoringJson(andersen).report).toEqual([]);
    const changed = structuredClone(andersen);
    const source = changed.cards.find(card => card.id === 'servant.andersen.skill.sc-andersen-2')!;
    const residual = source.abilities.find(ability => ability.id === 'sc-andersen-2.story-residual')!;
    if (mode === 'wrong-source') source.id += '-wrong';
    else residual.ruleModifiers![0]!.scope.subject = 'all_players';
    expect(loadAuthoringJson(changed).report).toContainEqual(expect.objectContaining({
      path: 'ruleModifiers',
      reason: 'Unsupported Story residual modifier',
      status: 'unsupported',
    }));
  });
});
