import { referenceSevenMasters } from '../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../../../packages/rules/src/__tests__/kiritsugu-fixture-opening';
import { createMatchSession } from '@fd/rules';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  approvedAuthoringMasterIds,
  approvedAuthoringServantIds,
  resolveCardImageUrl,
  resolveBasicAttackFace,
  resolveEntityImageUrl,
  resolvePublicAssetPath,
} from './fd-asset-registry';
import { fdRealAssetManifest } from './fd-asset-manifest';
import { loadPlaytestClientFixture } from './playtest-fixture-loader';
import { createSevenAuthoringMatchSession, loadSevenAuthoringSmokeFixture, projectSevenAuthoringSessionFixture } from './seven-authoring-smoke-fixture';

function publicAssetFile(url: string): string {
  const publicPath = resolvePublicAssetPath(url);
  if (!publicPath) throw new Error(`Expected public asset URL, got ${url}`);
  const assetRoot = resolve(__dirname, '../../public/assets');
  const file = resolve(__dirname, '../../public', publicPath);
  if (!file.startsWith(assetRoot + sep)) throw new Error(`Asset is outside public assets: ${url}`);
  return file;
}

function expectAssetExists(url: string): void {
  expect(existsSync(publicAssetFile(url)), url).toBe(true);
}

const expectedServantDeckEntries: Record<string, string[]> = {
  'servant.achilles': [
    'basic:strength:3:1',
    'basic:strength:4:1',
    'basic:strength:5:1',
    'basic:strength:7:1',
    'basic:agility:3:1',
    'basic:agility:4:1',
    'basic:agility:5:2',
    'basic:agility:7:1',
    'named:basic.luck:1',
    'named:basic.surveil:2',
  ],
  'servant.artoria-alt': [
    'basic:strength:3:1',
    'basic:strength:4:1',
    'basic:strength:5:1',
    'basic:strength:7:3',
    'basic:agility:3:1',
    'basic:magecraft:3:2',
    'basic:magecraft:4:1',
    'named:basic.luck:1',
    'named:basic.surveil:1',
  ],
  'servant.artoriac': [
    'basic:agility:3:2',
    'basic:agility:4:1',
    'basic:magecraft:3:1',
    'basic:magecraft:4:2',
    'basic:magecraft:5:2',
    'basic:magecraft:7:1',
    'named:servant.artoriac.skill.sc-artoriac-4:1',
    'named:servant.artoriac.skill.sc-artoriac-5:1',
    'named:servant.artoriac.skill.sc-artoriac-6:1',
  ],
  'servant.drake': [
    'basic:strength:3:1',
    'basic:strength:4:2',
    'basic:agility:3:1',
    'basic:agility:4:2',
    'basic:agility:5:1',
    'basic:agility:7:1',
    'named:basic.luck:1',
    'named:basic.surveil:3',
  ],
  'servant.ereshkigal': [
    'basic:strength:3:1',
    'basic:strength:5:1',
    'basic:agility:3:1',
    'basic:agility:4:2',
    'basic:agility:5:1',
    'basic:magecraft:3:1',
    'basic:magecraft:5:1',
    'basic:magecraft:7:1',
    'named:basic.luck:1',
    'named:basic.preparation:2',
  ],
  'servant.kintoki': [
    'basic:strength:3:1',
    'basic:strength:4:1',
    'basic:strength:7:4',
    'basic:agility:3:2',
    'basic:agility:5:1',
    'basic:agility:7:1',
    'named:basic.luck:2',
  ],
  'servant.tomoe': [
    'basic:strength:4:1',
    'basic:strength:5:1',
    'basic:strength:7:2',
    'basic:agility:3:2',
    'basic:agility:4:2',
    'basic:agility:5:1',
    'named:basic.luck:1',
    'named:basic.surveil:1',
    'named:basic.preparation:1',
  ],
};

function deckEntryKey(entry: { entryType: string; attribute: string; printedValue?: number | string; cardId?: string; copies: number }): string {
  return entry.entryType === 'named'
    ? `named:${entry.cardId}:${entry.copies}`
    : `basic:${entry.attribute}:${entry.printedValue}:${entry.copies}`;
}

function readAuthoringArchives(kind: 'masters' | 'servants'): Array<{
  id: string;
  sourcePath: string;
  cards: Array<{ id: string; cardType: string }>;
}> {
  const directory = resolve(__dirname, '../../../../data/authoring', kind);
  return readdirSync(directory)
    .filter((name) => name.endsWith('.json'))
    .map((name) => ({ ...JSON.parse(readFileSync(resolve(directory, name), 'utf8')), sourcePath: `data/authoring/${kind}/${name}` }));
}

function playableArchivePaths(): string[] {
  const pack = JSON.parse(readFileSync(resolve(__dirname, '../../../../data/packs/fd-playtest-v1/pack.json'), 'utf8')) as {
    authoringMasterFiles: string[]; authoringServantFiles: string[];
  };
  return [...pack.authoringMasterFiles, ...pack.authoringServantFiles];
}

describe('FD asset registry', () => {
  it('covers the approved nine authoring masters and seven authoring servants', () => {
    expect(approvedAuthoringMasterIds).toHaveLength(9);
    expect(approvedAuthoringServantIds).toHaveLength(7);

    for (const id of approvedAuthoringMasterIds) {
      expectAssetExists(resolveEntityImageUrl('master', id));
      expectAssetExists(resolveCardImageUrl({ definitionId: id, cardType: 'master_overview' }));
    }

    for (const id of approvedAuthoringServantIds) {
      expectAssetExists(resolveEntityImageUrl('servant', id));
      expectAssetExists(resolveCardImageUrl({ definitionId: id, cardType: 'servant_overview' }));
    }
  });

  it('uses reviewed CHM entity art for every approved raw overview identity', () => {
    for (const id of [...approvedAuthoringMasterIds, ...approvedAuthoringServantIds]) {
      const actual = resolveCardImageUrl({ definitionId: id, cardType: id.startsWith('master.') ? 'master_overview' : 'servant_overview' });
      // New production URLs retain the reviewed overview bytes for the original roster.
      const digest = (url: string) => createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex');
      expect(digest(actual), id).toBe(digest(fdRealAssetManifest.entities[id]));
    }
  });

  it('shows owner overview art for the fourteen printed master abilities instead of generic placeholders', () => {
    const paths = new Set(playableArchivePaths());
    const archives = readAuthoringArchives('masters').filter(archive => paths.has(archive.sourcePath));
    const inline = archives.flatMap(archive => archive.cards
      .filter(card => card.cardType === 'master_skill' && !Object.prototype.hasOwnProperty.call(fdRealAssetManifest.cards, card.id))
      .map(card => ({ owner: archive.id, card })));
    const variantOnly = inline.filter(({ card }) => card.id === 'master.caules.skill.s3');
    expect(variantOnly).toHaveLength(1);
    expect(inline).toHaveLength(15);
    for (const { owner, card } of inline.filter(entry => !variantOnly.includes(entry))) {
      expect(resolveCardImageUrl({ definitionId: card.id, cardType: card.cardType }), card.id)
        .toBe(resolveEntityImageUrl('master', owner));
    }
    // A plausible prefix alone is not an approved mapping.
    expect(resolveCardImageUrl({ definitionId: 'master.kayneth.skill.unreviewed', cardType: 'master_skill' }))
      .toBe('/assets/fd/placeholders/skill.svg');
  });

  it('keeps the imported CHM real-asset manifest loadable', () => {
    expect(Object.keys(fdRealAssetManifest.entities)).toHaveLength(16);
    expect(Object.keys(fdRealAssetManifest.cards).length).toBeGreaterThanOrEqual(50);

    for (const url of [
      ...Object.values(fdRealAssetManifest.entities),
      ...Object.values(fdRealAssetManifest.cards),
    ]) {
      expectAssetExists(url);
    }
  });

  it('gives every seven-authoring projected card either a loadable image URL or a public event text face', () => {
    const fixture = loadSevenAuthoringSmokeFixture();

    expect(fixture.players).toHaveLength(7);
    for (const player of fixture.players) {
      expect(player.masterImageUrl, player.masterName).toBeTruthy();
      expect(player.servantImageUrl, player.servantName).toBeTruthy();
      expectAssetExists(player.masterImageUrl!);
      expectAssetExists(player.servantImageUrl!);
    }

    const missing = fixture.cards.filter((card) => !card.imageUrl);
    expect(missing.every((card) => card.cardType === '事件牌' && card.visibility === '公开')).toBe(true);
    for (const card of fixture.cards.filter((card) => card.imageUrl)) expectAssetExists(card.imageUrl!);

    expect(fixture.self.servantDeckGuideCardId).toBeTruthy();
    const servantDeckGuide = fixture.cards.find((card) => card.instanceId === fixture.self.servantDeckGuideCardId);
    expect(servantDeckGuide).toMatchObject({
      cardType: '从者牌库说明',
      visibility: '仅本人',
    });
    expectAssetExists(servantDeckGuide!.imageUrl!);

    for (const id of ['basic.preparation', 'basic.surveil', 'basic.luck']) {
      expectAssetExists(resolveCardImageUrl({ definitionId: id, cardType: 'basic_attack' }));
    }
    expect(fixture.self.deck.entries.reduce((sum, entry) => sum + entry.copies, 0)).toBe(12);
  });

  it('projects the seven reference starting decks from the reviewed overview cards', () => {
    const session = createMatchSession({
      humanPlayerId: 'p1',
      startingServantIds: [...approvedAuthoringServantIds],
      seed: 20261128,
    });
    // Printed starting decks are measured before any game-start replacement or draw.
    for (const pairing of session.pairings) {
      const fixture = projectSevenAuthoringSessionFixture(session, pairing.playerId);
      const servantDeckGuide = fixture.cards.find((card) => card.instanceId === fixture.self.servantDeckGuideCardId);

      expect(fixture.self.deck.entries.map(deckEntryKey).sort(), pairing.servant.id).toEqual([...expectedServantDeckEntries[pairing.servant.id]!].sort());
      expect(servantDeckGuide?.rulesSummaryZh, pairing.servant.id).toContain('初始牌库构成');
    }
  });

  it('projects Medea when one reference servant is replaced in the seven-seat roster', () => {
    const startingServantIds: string[] = [...approvedAuthoringServantIds];
    startingServantIds[0] = 'servant.medea';
    const session = afterKiritsuguSetup(createMatchSession({ humanPlayerId: 'p1', startingServantIds, seed: 20261128 }));
    session.runUntilHumanInputOrRoundEnd();
    const pairing = session.pairings.find((candidate) => candidate.servant.id === 'servant.medea');

    expect(pairing).toBeDefined();
    const fixture = projectSevenAuthoringSessionFixture(session, pairing!.playerId);
    const servantDeckGuide = fixture.cards.find((card) => card.instanceId === fixture.self.servantDeckGuideCardId);

    expect(fixture.self.deck.entries.reduce((sum, entry) => sum + entry.copies, 0)).toBe(12);
    expect(servantDeckGuide).toMatchObject({ cardType: '从者牌库说明', visibility: '仅本人' });
    expect(servantDeckGuide?.rulesSummaryZh).toContain('初始牌库构成');
  });

  it('projects Jeanne when one reference servant is replaced in the seven-seat roster', () => {
    const startingServantIds: string[] = [...approvedAuthoringServantIds];
    startingServantIds[0] = 'servant.jeanne';
    const session = afterKiritsuguSetup(createMatchSession({ humanPlayerId: 'p1', startingServantIds, seed: 20261128 }));
    session.runUntilHumanInputOrRoundEnd();
    const pairing = session.pairings.find((candidate) => candidate.servant.id === 'servant.jeanne');

    expect(pairing).toBeDefined();
    const fixture = projectSevenAuthoringSessionFixture(session, pairing!.playerId);
    const servantDeckGuide = fixture.cards.find((card) => card.instanceId === fixture.self.servantDeckGuideCardId);

    expect(fixture.self.deck.entries.reduce((sum, entry) => sum + entry.copies, 0)).toBe(12);
    expect(servantDeckGuide).toMatchObject({ cardType: '从者牌库说明', visibility: '仅本人' });
    expect(servantDeckGuide?.rulesSummaryZh).toContain('初始牌库构成');
  });

  it('projects Maiya Support Shot as a master skill card in her player workbench', () => {
    const session = createSevenAuthoringMatchSession(referenceSevenMasters);
    const maiyaPairing = session.pairings.find((pairing) => pairing.master.id === 'master.maiya')!;
    const fixture = projectSevenAuthoringSessionFixture(session, maiyaPairing.playerId);
    const supportShot = fixture.self.masterSkills
      ?.map((id) => fixture.cards.find((card) => card.instanceId === id))
      .find((card) => card?.definitionId === 'master.maiya.deck.support-shot');

    expect(supportShot).toMatchObject({
      name: '援护射击',
      cardType: '御主技能',
      visibility: '仅本人',
    });
  });

  it('shows backend target-window notes in inspectable skill descriptions', () => {
    const session = afterKiritsuguSetup(createMatchSession({ humanPlayerId: 'p1', startingServantIds: [...approvedAuthoringServantIds] }));
    session.runUntilHumanInputOrRoundEnd();
    const ereshPairing = session.pairings.find((pairing) => pairing.servant.id === 'servant.ereshkigal')!;
    const fixture = projectSevenAuthoringSessionFixture(session, ereshPairing.playerId);
    const battleContinuation = fixture.cards.find((card) => card.definitionId === 'servant.ereshkigal.skill.sc-ereshkigal-1');

    expect(battleContinuation?.rulesSummaryZh).toContain('移动至除魔术工房外');
    expect(battleContinuation?.rulesSummaryZh).toContain('系统目标窗口：可选择除魔术工房外的地点');
    expect(battleContinuation?.rulesSummaryZh).toContain('不会包含当前所在地');
  });

  it('resolves every card in the approved authoring archives', () => {
    // Use published art approval to select archives for mandatory real art checks.
    const root = resolve(__dirname, '../../../..');
    const paths = playableArchivePaths();
    const archives = paths.map(path => JSON.parse(readFileSync(resolve(root, path), 'utf8')) as {
      id: string; cards: Array<{ id: string; cardType: string }>;
    }).filter(archive => Object.prototype.hasOwnProperty.call(fdRealAssetManifest.entities, archive.id));
    expect(new Set(archives.map(archive => archive.id)).size).toBe(16);
    expect(archives.map((archive) => archive.id).sort()).toEqual([
      ...approvedAuthoringMasterIds,
      ...approvedAuthoringServantIds,
    ].sort());

    for (const archive of archives) {
      expectAssetExists(resolveCardImageUrl({
        definitionId: archive.id,
        cardType: archive.id.startsWith('master.') ? 'master_overview' : 'servant_overview',
      }));
      for (const card of archive.cards) {
        const url = resolveCardImageUrl({ definitionId: card.id, cardType: card.cardType });
        // The single definition represents five Thunder variants, each with different printed rules.
        // Until the renderer receives the chosen variant, don't display the face of an arbitrary one.
        if (card.id === 'master.caules.skill.s3') {
          expect(url).toContain('/placeholders/skill.svg');
          expectAssetExists(url);
          continue;
        }
        expect(url, card.id).not.toContain('/placeholders/');
        expectAssetExists(url);
      }
    }
  });

  it('keeps the full source catalog distinct from explicit playable and art admission', () => {
    const catalog = [...readAuthoringArchives('masters'), ...readAuthoringArchives('servants')];
    const ids = catalog.map(archive => archive.id);
    // Split migration archives may deliberately share an owner ID; admission uses paths.
    expect(new Set(catalog.map(archive => archive.sourcePath)).size).toBe(catalog.length);
    const approved = [...approvedAuthoringMasterIds, ...approvedAuthoringServantIds];
    for (const id of approved) expect(ids).toContain(id);
    const approvedSet = new Set<string>(approved);
    const unapproved = ids.filter(id => !approvedSet.has(id));
    expect(unapproved.length).toBeGreaterThan(0);
    const paths = playableArchivePaths();
    for (const variant of ['data/authoring/masters/master.irisviel.fm08.json', 'data/authoring/masters/master.kayneth.p3-s3.json']) {
      expect(catalog.some(archive => archive.sourcePath === variant)).toBe(true);
      expect(paths).not.toContain(variant);
    }
    for (const id of approved) expect(catalog.filter(archive => archive.id === id && paths.includes(archive.sourcePath))).toHaveLength(1);

    expect(Object.keys(fdRealAssetManifest.entities).sort()).toEqual([...approved].sort());
    const generated = JSON.parse(readFileSync(resolve(__dirname, '../../../../data/generated/fd-playtest-v1.content-library.json'), 'utf8')) as {
      masters: Array<{ id: string }>; servants: Array<{ id: string }>;
    };
    expect(generated.masters.map(entity => entity.id).sort()).toEqual([...approvedAuthoringMasterIds].sort());
    const admittedServantIds = paths.filter(path => path.startsWith('data/authoring/servants/')).map(path =>
      (JSON.parse(readFileSync(resolve(__dirname, '../../../..', path), 'utf8')) as { id: string }).id);
    expect(generated.servants.map(entity => entity.id).sort()).toEqual(admittedServantIds.sort());
    for (const id of unapproved) expect(Object.prototype.hasOwnProperty.call(fdRealAssetManifest.entities, id), id).toBe(false);
  });

  it('rejects external or escaping asset paths and detects missing files', () => {
    expect(() => publicAssetFile('https://example.invalid/card.png')).toThrow('Expected public asset');
    expect(() => publicAssetFile('/assets/../../package.json')).toThrow('outside public assets');
    expect(() => expectAssetExists('/assets/fd/asset-gate-missing-image.png')).toThrow();
  });

  it('keeps the generated playtest fixture free of broken card art URLs', () => {
    const fixture = loadPlaytestClientFixture();

    for (const player of fixture.players) {
      expectAssetExists(player.masterImageUrl!);
      expectAssetExists(player.servantImageUrl!);
    }
    for (const card of fixture.cards) expectAssetExists(card.imageUrl!);
  });
});

it('resolves all fifteen three-color basic attacks to dedicated, existing faces', () => {
  const urls = new Set<string>();
  const families = ['strength', 'agility', 'magecraft'] as const;
  for (const family of families) {
    for (let power = 1; power <= 5; power++) {
      const url = resolveCardImageUrl({ definitionId: `basic.${family}.${power}` });
      expect(url).toBe(`/assets/fd/cards/basic-${family}-${power}.svg`);
      expectAssetExists(url);
      expect(readFileSync(publicAssetFile(url), 'utf8')).toMatch(new RegExp(`(?:>| )${power}</text>`));
      urls.add(url);
    }
  }
  expect(urls.size).toBe(15);
});

it('reads printed legacy power and cost while retaining canonical basic faces', () => {
  expect(resolveBasicAttackFace('card.carda5')).toMatchObject({ name: '魔术攻击7', power: 7, cost: 3, attribute: '魔术' });
  expect(resolveBasicAttackFace('card.cardb1')).toMatchObject({ name: '力量攻击2', power: 2, cost: 0, attribute: '力量' });
  expect(resolveBasicAttackFace('card.cardq2')).toMatchObject({ name: '敏捷攻击3', power: 3, cost: 0, attribute: '迅捷' });
  expect(resolveBasicAttackFace('card.cardq4')).toMatchObject({ name: '敏捷攻击5', power: 5, cost: 1, attribute: '迅捷' });
  expect(resolveBasicAttackFace('basic.agility.4')).toMatchObject({ name: '敏捷攻击4', power: 4, cost: 0 });
  for (const [id, family] of [['a', 'magecraft'], ['b', 'strength'], ['q', 'agility']] as const) {
    for (const [index, power] of [2, 3, 4, 5, 7].entries()) {
      const definitionId = `card.card${id}${index + 1}`;
      const url = resolveCardImageUrl({definitionId});
      expect(url).toBe(`/assets/fd/real/basic-attacks/basic-${family}-${power}.png`);
      expectAssetExists(url);
    }
  }
});
