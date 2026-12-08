
import { mkdtempSync, readFileSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../playtest-pack-loader';
import { compileExecutableCardPack } from '../../../rules/src/ability/executable-card-pack';

const manifestPath = 'data/packs/fd-playtest-v1/pack.json';
const roles = [
  ['nero', '3'], ['hijikata', '1'], ['okita', '3'], ['shuten', '1'],
] as const;
const specialZeroIds = [
  'servant.artoriac.skill.sc-artoriac-5',
  'servant.ereshkigal.skill.sc-ereshkigal-2',
  'servant.billy.skill.sc-billy-3',
];
const readJson = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const options = { workspaceRoot: process.cwd() };

it('omits all four passive faces from production display without erasing actual Special zeroes', () => {
  const { library } = compileLoadedPlaytestPack(loadPlaytestContentPack(manifestPath, options));
  const emitted = readJson('data/generated/fd-playtest-v1.content-library.json');
  const executable = compileExecutableCardPack(library);
  for (const [role, n] of roles) {
    const id = ['servant', role, 'skill', 'sc-' + role + '-' + n].join('.');
    expect(executable.cards[id]?.playKind).toBe('ability_only');
    for (const cards of [library.cards, emitted.cards]) {
      const face = cards.find((c: { id: string }) => c.id === id);
      expect(face).toBeDefined();
      expect(face).not.toHaveProperty('printedCost');
      expect(face).not.toHaveProperty('printedValue');
    }
  }
  for (const id of specialZeroIds) {
    for (const cards of [library.cards, emitted.cards]) {
      expect(cards.find((card: { id: string }) => card.id === id)).toMatchObject({ printedCost: 0, printedValue: 0 });
    }
  }
});

it.each(['cost', 'basePower'])('rejects a new unprinted zero in %s before compilation', key => {
  const folder = mkdtempSync(join(tmpdir(), 'fd-passive-face-'));
  try {
    const manifest = readJson(manifestPath);
    const nero = 'data/authoring/servants/servant.nero.playtest.json';
    const archive = readJson(nero);
    const card = archive.cards.find((c: { id: string }) => c.id === 'servant.nero.skill.sc-nero-3');
    card.cardFace[key] = 0;
    // Reproduce the bug even when the author also copied ordinary play timing.
    card.playTiming = { phase: 'action', window: 'controller_play_card_window' };
    const invalid = resolve(folder, 'invalid.json');
    const fixture = resolve(folder, 'manifest.json');
    writeFileSync(invalid, JSON.stringify(archive));
    manifest.authoringServantFiles = manifest.authoringServantFiles.map((f: string) => f === nero ? invalid : f);
    writeFileSync(fixture, JSON.stringify(manifest));
    expect(() => loadPlaytestContentPack(fixture, options)).toThrow(/Passive face servant\.nero\.skill\.sc-nero-3 must omit/);
  } finally {
    // Only remove the two test files we created, then remove their empty directory.
    rmSync(join(folder, "invalid.json"), { force: true });
    rmSync(join(folder, "manifest.json"), { force: true });
    rmdirSync(folder);
  }
});
