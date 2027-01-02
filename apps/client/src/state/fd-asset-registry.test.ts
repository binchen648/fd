import { referenceOpeningMasterIds } from '../test/reference-opening-masters';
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
  resolveProjectedTokenImageUrl,
} from './fd-asset-registry';
import { fdRealAssetManifest } from './fd-asset-manifest';
import { loadPlaytestClientFixture } from './playtest-fixture-loader';
import { createSevenAuthoringMatchSession, projectSevenAuthoringSessionFixture } from './seven-authoring-smoke-fixture';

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
    'basic:strength:2:1',
    'basic:strength:3:1',
    'basic:strength:4:1',
    'basic:strength:5:1',
    'basic:agility:2:1',
    'basic:agility:3:1',
    'basic:agility:4:2',
    'basic:agility:5:1',
    'named:basic.luck:1',
    'named:basic.surveil:2',
  ],
  'servant.artoria-alt': [
    'basic:strength:2:1',
    'basic:strength:3:1',
    'basic:strength:4:1',
    'basic:strength:5:3',
    'basic:agility:2:1',
    'basic:magecraft:2:2',
    'basic:magecraft:3:1',
    'named:basic.luck:1',
    'named:basic.surveil:1',
  ],
  'servant.artoriac': [
    'basic:agility:2:2',
    'basic:agility:3:1',
    'basic:magecraft:2:1',
    'basic:magecraft:3:2',
    'basic:magecraft:4:2',
    'basic:magecraft:5:1',
    'named:servant.artoriac.skill.sc-artoriac-4:1',
    'named:servant.artoriac.skill.sc-artoriac-5:1',
    'named:servant.artoriac.skill.sc-artoriac-6:1',
  ],
  'servant.drake': [
    'basic:strength:2:1',
    'basic:strength:3:2',
    'basic:agility:2:1',
    'basic:agility:3:2',
    'basic:agility:4:1',
    'basic:agility:5:1',
    'named:basic.luck:1',
    'named:basic.surveil:3',
  ],
  'servant.ereshkigal': [
    'basic:strength:2:1',
    'basic:strength:4:1',
    'basic:agility:2:1',
    'basic:agility:3:2',
    'basic:agility:4:1',
    'basic:magecraft:2:1',
    'basic:magecraft:4:1',
    'basic:magecraft:5:1',
    'named:basic.luck:1',
    'named:basic.preparation:2',
  ],
  'servant.kintoki': [
    'basic:strength:2:1',
    'basic:strength:3:1',
    'basic:strength:5:2',
    'named:card.cardb5:strength:7:2',
    'basic:agility:2:2',
    'basic:agility:4:1',
    'basic:agility:5:1',
    'named:basic.luck:2',
  ],
  'servant.tomoe': [
    'basic:strength:3:1',
    'basic:strength:4:1',
    'basic:strength:5:2',
    'basic:agility:2:2',
    'basic:agility:3:2',
    'basic:agility:4:1',
    'named:basic.luck:1',
    'named:basic.surveil:1',
    'named:basic.preparation:1',
  ],
};

function deckEntryKey(entry: { entryType: string; attribute: string; printedValue?: number | string; cardId?: string; copies: number }): string {
  return entry.entryType === 'named'
    ? `named:${entry.cardId}:${entry.printedValue === undefined ? '' : `${entry.attribute}:${entry.printedValue}:`}${entry.copies}`
    : `basic:${entry.attribute}:${entry.printedValue}:${entry.copies}`;
}

function readAuthoringArchives(kind: 'masters' | 'servants'): Array<{
  id: string;
  sourcePath: string;
  publicInformation?: { initialRoster?: string };
  cards: Array<{ id: string; cardType: string }>;
}> {
  const directory = resolve(__dirname, '../../../../data/authoring', kind);
  return readdirSync(directory)
    .filter((name) => name.endsWith('.json'))
    .map((name) => ({ ...JSON.parse(readFileSync(resolve(directory, name), 'utf8')), sourcePath: `data/authoring/${kind}/${name}` }));
}

function playableArchivePaths(kind?: 'master' | 'servant'): string[] {
  const pack = JSON.parse(readFileSync(resolve(__dirname, '../../../../data/packs/fd-playtest-v1/pack.json'), 'utf8')) as {
    authoringMasterFiles: string[]; authoringServantFiles: string[];
  };
  if (kind === 'master') return pack.authoringMasterFiles;
  if (kind === 'servant') return pack.authoringServantFiles;
  return [...pack.authoringMasterFiles, ...pack.authoringServantFiles];
}

describe('FD asset registry', () => {
  it('covers the approved authoring master and servant rosters', () => {
    const paths = new Set(playableArchivePaths('master'));
    const officialStarterMasters = readAuthoringArchives('masters').filter(a =>
      paths.has(a.sourcePath) && a.publicInformation?.initialRoster !== 'replacement_only');
    expect([...approvedAuthoringMasterIds].sort()).toEqual(officialStarterMasters.map(a => a.id).sort());
    expect(approvedAuthoringMasterIds).toContain('master.rin');
    expect(approvedAuthoringMasterIds).toContain('master.shirou-emiya');
    expect(approvedAuthoringMasterIds).toContain('master.chaos');
    for (const [key,index] of [['skill.s1','00'],['skill.s11','10'],['skill.s12','11'],['skill.s13','12'],['skill.ascension','17'],['command-spell','18']]) {
      const actual=resolveCardImageUrl({definitionId:'master.chaos.'+key,cardType:key==='command-spell'?'command_spell':'master_skill'});
      expect(actual).toBe('/assets/fd/real/chm-used/masters/master-chaos/'+index+'.png');
      expectAssetExists(actual);
    }
    expect(approvedAuthoringMasterIds).toContain('master.fou');
    expect(approvedAuthoringMasterIds).toContain('master.akasha');
    for (const [key,index] of [["overview", "00"], ["skill.s1", "00"], ["skill.s1a", "00"], ["skill.s2", "01"], ["skill.s3", "02"], ["skill.s4", "03"], ["skill.s5", "04"], ["skill.s6", "05"], ["command-spell", "06"], ["skill.ascension", "07"]]) {
      const url = resolveCardImageUrl({ definitionId:'master.akasha.'+key,cardType:key==='command-spell'?'command_spell':'master_skill' });
      expect(url).toBe('/assets/fd/real/chm-used/masters/master-akasha/'+index+'.png');
      expectAssetExists(url);
    }
    for (const [key, index] of [['skill.s1','00'],['command-spell','01'],['skill.ascension','02']]) {
      const url = resolveCardImageUrl({ definitionId:'master.fou.' + key, cardType:key === 'command-spell' ? 'command_spell' : 'master_skill' });
      expect(url).toBe('/assets/fd/real/chm-used/masters/master-fou/' + index + '.png');
      expectAssetExists(url);
    }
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

  // These authoring definitions summarize several distinct prints, not a single card.
  const aggregateMasterSkills = [
    'master.caules.skill.s3',
    'master.fujino.skill.s4',
    'master.peperoncino.skill.s4',
  ];

  it('covers exactly the reviewed master skills printed on the owner overview', () => {
    const printedOnOverview = [
      'master.kayneth.skill.double-master', 'master.kayneth.skill.alchemist', 'master.kayneth.skill.pride',
      'master.shinji.skill.drain-command', 'master.shinji.skill.useless-person', 'master.shinji.skill.clown',
      'master.kiritsugu.skill.magus-killer', 'master.kiritsugu.skill.time-alter', 'master.kiritsugu.skill.square-accel',
      'master.maiya.skill.military', 'master.gatou.skill.seeker',
      'master.irisviel.skill.proxy-master', 'master.irisviel.skill.conversion-magic',
      'master.olga-marie.skill.astronomical-science',
    ];
    const paths = new Set(playableArchivePaths());
    const archives = readAuthoringArchives('masters').filter(archive => paths.has(archive.sourcePath));
    const withoutOwnPrint = archives.flatMap(archive => archive.cards
      .filter(card => card.cardType === 'master_skill' && !Object.prototype.hasOwnProperty.call(fdRealAssetManifest.cards, card.id))
      .map(card => ({ owner: archive.id, card })));
    expect(withoutOwnPrint.map(({ card }) => card.id).sort())
      .toEqual([...printedOnOverview, ...aggregateMasterSkills].sort());
    for (const { owner, card } of withoutOwnPrint) {
      const url = resolveCardImageUrl({ definitionId: card.id, cardType: card.cardType });
      expect(url, card.id).toBe(printedOnOverview.includes(card.id)
        ? resolveEntityImageUrl('master', owner)
        : '/assets/fd/placeholders/skill.svg');
    }
    expect(resolveCardImageUrl({ definitionId: 'master.kayneth.skill.unreviewed', cardType: 'master_skill' }))
      .toBe('/assets/fd/placeholders/skill.svg');
  });

  it('uses each physical Fujino injury and pain print without assigning an arbitrary S4 face', () => {
    const dir = '/assets/fd/real/chm-used/masters/master-fujino/';
    const ids = ['fujino.injury.head', 'fujino.injury.shoulder', 'fujino.injury.stomach',
      'fujino.injury.wrist', 'fujino.injury.leg', 'fujino.injury.spine', 'fujino.pain'];
    ids.forEach((id, index) => {
      const url = resolveProjectedTokenImageUrl(id);
      expect(url, id).toBe(dir + String(index + 3).padStart(2, '0') + '.png');
      expectAssetExists(url!);
    });
    expect(resolveProjectedTokenImageUrl('fujino.injury.unknown')).toBeUndefined();
  });

  it('uses each physical India event print without assigning an arbitrary S4 face', () => {
    const ids = ['lotus.1', 'hunting.1', 'survey.1', 'rock.1', 'lotus.2',
      'hunting.2', 'survey.2', 'town.1', 'plain.1', 'milk.1'];
    ids.forEach((id, index) => {
      const url = resolveCardImageUrl({ definitionId: 'event.india.' + id, cardType: 'event' });
      expect(url).toBe('/assets/fd/real/chm-used/masters/master-peperoncino/' + (index + 10) + '.png');
      expectAssetExists(url);
    });
  });
  it('keeps the imported CHM real-asset manifest loadable', () => {
    expect(Object.keys(fdRealAssetManifest.entities).sort()).toEqual([...approvedAuthoringMasterIds, ...approvedAuthoringServantIds].sort());
    expect(Object.keys(fdRealAssetManifest.cards).length).toBeGreaterThanOrEqual(50);

    for (const url of [
      ...Object.values(fdRealAssetManifest.entities),
      ...Object.values(fdRealAssetManifest.cards),
    ]) {
      expectAssetExists(url);
    }
  });

  it('gives every seven-authoring projected card either a loadable image URL or a public event text face', () => {
    // Actual pre-Kariya main (8ea144ed) default seed 20260904 paired Fou
    // with Carmilla. A legal Kuzuki opening adds two physical Snakes; this
    // legacy twelve-card art fixture must preserve its original successful seats.
    const session = createMatchSession({ humanPlayerId: 'p1', seed: 20260904,
      preserveRosterOrder: true, randomizeInitialSeats: false,
      startingMasterIds: ['master.fou','master.alice','master.roche','master.kuzuki','master.dan','master.goredolf','master.reines'],
      startingServantIds: ['servant.carmilla','servant.meltryllis','servant.gawain','servant.hijikata','servant.donquixote','servant.passionlip','servant.romulus'],
    });
    session.runUntilHumanInputOrRoundEnd();
    const fixture = projectSevenAuthoringSessionFixture(session);

    expect(fixture.players).toHaveLength(7);
    for (const player of fixture.players) {
      expect(player.masterImageUrl, player.masterName).toBeTruthy();
      expect(player.servantImageUrl, player.servantName).toBeTruthy();
      expectAssetExists(player.masterImageUrl!);
      expectAssetExists(player.servantImageUrl!);
    }

    const missing = fixture.cards.filter((card) => !card.imageUrl);
    // Anonymous event placeholders must never carry an identifying image.
    const hiddenEvents = fixture.cards.filter(card => card.definitionId === 'hidden-event');
    for (const card of hiddenEvents) {
      expect(card).toMatchObject({ name: '暗置事件', cardType: '事件牌', visibility: '暗置' });
      expect(card.imageUrl).toBeUndefined();
    }
    expect(missing.filter(card => card.definitionId !== 'hidden-event').every((card) => card.cardType === '事件牌' && card.visibility === '公开')).toBe(true);
    for (const card of fixture.cards.filter((card) => card.imageUrl)) expectAssetExists(card.imageUrl!);

    expect(fixture.self.servantDeckGuideCardId).toBeTruthy();
    const servantDeckGuide = fixture.cards.find((card) => card.instanceId === fixture.self.servantDeckGuideCardId);
    expect(servantDeckGuide).toMatchObject({
      cardType: '从者牌库说明',
      visibility: '仅本人',
    });
    expectAssetExists(servantDeckGuide!.imageUrl!);

    expect(resolveCardImageUrl({ definitionId: 'card.luck', cardType: 'basic_attack' })).toBe(
      resolveCardImageUrl({ definitionId: 'basic.luck', cardType: 'basic_attack' }),
    );
    for (const id of ['basic.preparation', 'basic.surveil', 'basic.luck']) {
      expectAssetExists(resolveCardImageUrl({ definitionId: id, cardType: 'basic_attack' }));
    }
    expect(fixture.self.deck.entries.reduce((sum, entry) => sum + entry.copies, 0)).toBe(12);
  });

  it('projects the seven reference starting decks from the reviewed overview cards', () => {
    const session = createMatchSession({
      humanPlayerId: 'p1',
      // Exact prior seat pairing: this assertion measures the twelve printed
      // servant cards, not the independent master's legal deck additions.
      preserveRosterOrder:true,
      startingMasterIds:['master.kayneth','master.alice','master.caules-yggdmillennia','master.rin','master.amakusa','master.shirou-emiya','master.sion'],
      startingServantIds:['servant.tomoe','servant.artoriac','servant.kintoki','servant.ereshkigal','servant.artoria-alt','servant.achilles','servant.drake'],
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

  it('does not reclassify existing named commander, golem or dual-attribute deck summaries', () => {
    const preserved = [
      ['servant.valkyrie', { 'card.x-commanderortlinde': 1, 'card.x-commanderhildr': 1, 'card.x-commanderthrud': 1 }],
      ['servant.avicebron', { 'servant.avicebron.skill.sc-avicebron-4': 2, 'servant.avicebron.skill.sc-avicebron-5': 3 }],
      ['servant.musashi', { 'card.x-musashi-twin-flowers': 2 }],
    ] as const;
    const preservedIds = new Set<string>(preserved.map(([id]) => id));
    const others = approvedAuthoringServantIds.filter((id) => !preservedIds.has(id)).slice(0, 4);
    const session = createMatchSession({ eventPoolId: 'event-set.midsummer', seed: 405, preserveRosterOrder: true,
      startingServantIds: [...preserved.map(([id]) => id), ...others] });
    for (const [servantId, named] of preserved) {
      const pairing = session.pairings.find((item) => item.servant.id === servantId)!;
      const fixture = projectSevenAuthoringSessionFixture(session, pairing.playerId);
      for (const [cardId, copies] of Object.entries(named)) {
        const entry = fixture.self.deck.entries.find((item) => item.cardId === cardId);
        expect(entry, cardId).toMatchObject({ entryType: 'named', attribute: 'special', copies });
        expect(entry?.printedValue, cardId).toBeUndefined();
      }
    }
  });

  it('projects Medea when one reference servant is replaced in the seven-seat roster', () => {
    // Preserve the 799d prior successful seven-seat pairing; the printed 12-card
    // servant deck is not the independent master's legal opening additions.
    const session = createMatchSession({
      humanPlayerId: 'p1', seed: 20261128, preserveRosterOrder: true, randomizeInitialSeats: false,
      startingMasterIds: ['master.roche','master.akasha','master.fujino','master.ciel','master.artoira','master.sion','master.chaos'],
      startingServantIds: ['servant.tomoe','servant.artoriac','servant.kintoki','servant.ereshkigal','servant.artoria-alt','servant.medea','servant.drake'],
    });
    finishOpening(session);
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
    // Preserve the 799d prior successful seven-seat pairing; the printed 12-card
    // servant deck is not the independent master's legal opening additions.
    const session = createMatchSession({
      humanPlayerId: 'p1', seed: 20261128, preserveRosterOrder: true, randomizeInitialSeats: false,
      startingMasterIds: ['master.roche','master.akasha','master.fujino','master.ciel','master.artoira','master.sion','master.chaos'],
      startingServantIds: ['servant.tomoe','servant.artoriac','servant.kintoki','servant.ereshkigal','servant.artoria-alt','servant.jeanne','servant.drake'],
    });
    finishOpening(session);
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
    const session = createSevenAuthoringMatchSession(referenceOpeningMasterIds);
    const maiyaPairing = session.pairings.find((pairing) => pairing.master.id === 'master.maiya')!;
    const fixture = projectSevenAuthoringSessionFixture(session, maiyaPairing.playerId);
    const supportShot = fixture.self.masterSkills
      ?.map((id) => fixture.cards.find((card) => card.instanceId === id))
      .find((card) => card?.definitionId === 'master.maiya.deck.support-shot');

    expect(supportShot).toMatchObject({
      name: '援护射击',
      cardType: '御主技能',
      visibility: '公开',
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
    expect(new Set(archives.map(archive => archive.id)).size).toBe(archives.length);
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
        // Aggregate definitions are audited separately; a single print cannot represent them.
        if (aggregateMasterSkills.includes(card.id)) continue;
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
      rules: { characters: Record<string, { publicInformation?: { initialRoster?: string } }> };
    };
    const startingMasters = generated.masters.filter(entity => generated.rules.characters[entity.id]?.publicInformation?.initialRoster !== 'replacement_only');
    expect(startingMasters.map(entity => entity.id).sort()).toEqual([...approvedAuthoringMasterIds].sort());
    const admittedServantIds = playableArchivePaths('servant').map(path =>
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

it('maps the original Amakusa overview, roles, command seal and ascension to their verified prints', () => {
  const artworks = ["f1e2148d8cb12ba62ab5964725559668131944e9d040a912fa1735439544c1c2","f01fdee1c368acd61902b63df70e7b8cf76dad4eb9e113ea06f54910b8f2bf4a","9640f7d129131cb674bd64bf68b65ae5342f77007badb3de70b8a950abbe730f","799cf183d069fe853c1a4cb6cb331572ce213546659749f16e499e4990a4b916","63af71e7db4f34118a9200c579e98354eedc3c8e4804c6e091ec04d32d81abee"];
  const cards = { 'overview': 0, 'skill.s1': 0, 'skill.s1a': 0, 'skill.s2': 1, 'skill.s3': 2, 'command-spell': 3, 'skill.ascension': 4 };
  expect(resolveEntityImageUrl('master', 'master.amakusa')).toBe('/assets/fd/real/chm-used/masters/master-amakusa/00.png');
  for(const [key,index] of Object.entries(cards)){
    const url=resolveCardImageUrl({definitionId:'master.amakusa.'+key, cardType:key==='overview'?'master_overview':key==='command-spell'?'command_spell':'master_skill'});
    expect(createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex')).toBe(artworks[index]);
  }
});

it('maps Araya portrait, base skills, command seal and ascension to the three original prints', () => {
  const hashes = ["4d1ad60b3b65821cf6a92ed89ccb43c0bcd0aeac88b378477d5233f256cb96de","26c9a1c990c9204ce52144b417e9da87c26c42c1b69ad3c64d395f88fff2517a","3bbe09ab2b914ed18594eb5281e7baa833b16bf6d1566f6f3ff56a247af443fd"];
  expect(resolveEntityImageUrl('master','master.araya')).toBe('/assets/fd/real/chm-used/masters/master-araya/00.png');
  const cards = {'overview':0,'skill.s1':0,'skill.s1a':0,'command-spell':1,'skill.ascension':2};
  for(const [name,ix] of Object.entries(cards)){
    const url=resolveCardImageUrl({definitionId:'master.araya.'+name,cardType:name==='overview'?'master_overview':name==='command-spell'?'command_spell':'master_skill'});
    expect(createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex')).toBe(hashes[ix]);
  }
});

it('maps only the original Master Sieg prints, not the Caster Servant prints', () => {
  const hashes = ['5d9a20abc547c7fec6ec70a3929c4686b5217f7b0d73f0c7df96a4c2f9a3fffa','6ce799c47d7b9a04ebea9b36c0c319d870e64760be3e55be5d56558cba39d263','924742ac554f135ae234a1ab1857fd36d5a84441cce743f0770c06b4b74dc289','0a8cd9bcfc5c8fc725c9b63e9fd91e966290a6bcd4be14d86580e1bd37681887'];
  expect(resolveEntityImageUrl('master','master.sieg')).toBe('/assets/fd/real/chm-used/masters/master-sieg/00.png');
  const cards={'overview':0,'skill.s1':0,'skill.s1a':0,'skill.s2':1,'skill.s2.counter':1,'command-spell':2,'skill.ascension':3};
  for(const [name,idx] of Object.entries(cards)){
    const url=resolveCardImageUrl({definitionId:'master.sieg.'+name,cardType:name==='overview'?'master_overview':name==='command-spell'?'command_spell':'master_skill'});
    expect(createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex')).toBe(hashes[idx]);
  }
});

it('maps Iliya portrait, three printed skills, Heavenly Garment, seal and ascension to four original prints', () => {
  const hashes = ['952a95d9efd32180a2cc32ce6ba3f6fb8896a1e38588897eb094d54af7f1cbe0',
    'd89df419deb22b8b741b81b6f4f5f1df13ec3cdbf0f7e5d85d21e3b2418d3867',
    'a21a5897fc1ef4c5453c95be95ff7d6c31abad4cc8119641b7bef0b7b36b73b7',
    '2bfc9be9ce5b55868e391946c1c1e8b2b1ce3a48fdef90df2fea237123ca1c97'];
  const portrait = resolveEntityImageUrl('master', 'master.iliya');
  expect(createHash('sha256').update(readFileSync(publicAssetFile(portrait))).digest('hex')).toBe(hashes[0]);
  const cards = { overview:0, 'skill.s1':0, 'skill.s2':0, 'skill.s3':0, 'skill.s4':1, 'command-spell':2, 'skill.ascension':3 };
  for (const [key, ix] of Object.entries(cards)) {
    const url = resolveCardImageUrl({ definitionId:'master.iliya.'+key,
      cardType:key==='overview'?'master_overview':key==='command-spell'?'command_spell':'master_skill' });
    expect(createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex')).toBe(hashes[ix]);
  }
});

it('maps Akiha portrait, Bloodline, red form, seal and ascension to the five original images',()=>{
  const hashes=["c8a72aba4a710614be93395d69af05d1018f462f9bde03b290624ac80e1526d1","08bc34e16a7eb4e3f6518f31862f14033cacc01f69979815da1912a8bff82b8e","eec48b173a442d4220cbae01db7a6f6c191601baa4b0d5d91444fe44f1c689c6","3fd74c4c335a7beb24c44373a4d2c895fda052a4bfe355781d05e14b2c0a6e6f","2c51bc5c7d70b5428103ed5849316554b741c30d2541b9c98d6b9439f2f98488"];
  expect(resolveEntityImageUrl('master','master.akiha')).toBe('/assets/fd/real/chm-used/masters/master-akiha/00.png');
  const images={"overview":0,"skill.s1":0,"skill.s1a":0,"skill.s2":2,"skill.s3":1,"command-spell":3,"skill.ascension":4};
  for(const [key,ix] of Object.entries(images)){
    const url=resolveCardImageUrl({definitionId:'master.akiha.'+key,cardType:key==='overview'?'master_overview':key==='command-spell'?'command_spell':'master_skill'});
    expect(createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex')).toBe(hashes[ix]);
  }
});

it('maps Fiore circuit defect and docility to their distinct original prints', () => {
  for (const [id, image] of [['s3', '03'], ['s4', '05']]) {
    const url = resolveCardImageUrl({ definitionId: `master.fiore.skill.${id}`, cardType: 'master_skill' });
    expect(url).toBe(`/assets/fd/real/chm-used/masters/master-fiore/${image}.png`);
    expectAssetExists(url);
  }
});

it('maps verified Sion prints, keeping EX cards distinct from their New Chaldea counterparts', () => {
  const base = '/assets/fd/real/chm-used/masters/master-sion/';
  expect(resolveEntityImageUrl('master', 'master.sion')).toBe(base + '00.png');
  expect(resolveCardImageUrl({ definitionId: 'master.sion', cardType: 'master_overview' })).toBe(base + '00.png');
  const cards = {
    overview: '00', 'skill.s1': '00', 'skill.s2': '01', 'skill.s3': '02', 'skill.s4': '03',
    'command-spell': '04', 'skill.ascension': '05',
    'skill.new-chaldea.magic-resistance-saber': '06', 'skill.new-chaldea.battle-continuation': '07',
    'skill.new-chaldea.independent-action': '08', 'skill.new-chaldea.riding': '09',
    'skill.new-chaldea.concealment': '10', 'skill.new-chaldea.berserker': '11',
  };
  for (const [key, image] of Object.entries(cards)) {
    const url = resolveCardImageUrl({ definitionId: 'master.sion.' + key });
    expect(url).toBe(base + image + '.png');
    expectAssetExists(url);
  }
  for (let index = 5; index <= 17; index++) {
    const url = resolveCardImageUrl({ definitionId: `master.sion.skill.s${index}`, cardType: 'master_skill' });
    expect(url).toBe(base + String(index + 7).padStart(2, '0') + '.png');
    expectAssetExists(url);
  }
  expect(resolveCardImageUrl({ definitionId: 'master.sion.skill.unknown', cardType: 'master_skill' }))
    .toBe('/assets/fd/placeholders/skill.svg');
});
it('resolves each Kayneth Volumen Hydrargyrum variant to its original print', () => {
  const originals = [
    ['volumen-hydrargyrum-alt', '02.png', '3b8ff42a3419ff9de2e897445aecadcdac0485ec258fb3c434fbeec98ed5acbd'],
    ['volumen-hydrargyrum-zero', '03.png', 'd1f7d34d6cb05b4fe6f6f7f40f027857eca7d3107111fbe5613c50bbd0d47ca6'],
  ];
  for (const [suffix, filename, sha256] of originals) {
    const url = resolveCardImageUrl({ definitionId: 'master.kayneth.deck.' + suffix, cardType: 'master_skill' });
    expect(url).toBe('/assets/fd/real/chm-used/masters/master-kayneth/' + filename);
    expect(createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex')).toBe(sha256);
  }
});
it('uses the exact standard Sakura original for each authorised face identity', () => {
  const manifest = JSON.parse(readFileSync(resolve(__dirname, '../../../../docs/audits/assets/master-sakura-original-faces.json'), 'utf8')) as {
    prints: Array<{assetUrl: string; sha256: string; cardIds: string[]}>;
  };
  expect(approvedAuthoringMasterIds).toContain('master.sakura');
  expect(manifest.prints).toHaveLength(5);
  expect(new Set(manifest.prints.map(print => print.sha256)).size).toBe(5);
  for (const {assetUrl, sha256, cardIds} of manifest.prints) {
    for (const definitionId of cardIds) {
      const actual = definitionId === 'master.sakura'
        ? resolveEntityImageUrl('master', definitionId)
        : resolveCardImageUrl({definitionId});
      expect(actual, definitionId).toBe(assetUrl);
      expect(createHash('sha256').update(readFileSync(publicAssetFile(actual))).digest('hex'), definitionId).toBe(sha256);
    }
  }
});

it('routes all four Goredolf original faces through the release asset registry',()=>{
  const id='master.goredolf';
  const base='/assets/fd/real/chm-used/masters/master-goredolf/';
  const sources=JSON.parse(readFileSync(resolve(__dirname,'../../../../data/authoring-candidates/master-goredolf/source-images.json'),'utf8')) as {sha256:string}[];
  const face=(key:string,cardType:string)=>resolveCardImageUrl({definitionId:id+'.'+key,cardType});
  const urls=[face('overview','master_overview'),face('deck.fist','master_deck_card'),
    face('command-spell','command_spell'),face('skill.ascension','master_skill')];
  expect(urls).toEqual(['00.png','01.png','02.png','03.png'].map(s=>base+s));
  expect(resolveEntityImageUrl('master',id)).toBe(urls[0]);
  for(const ability of ['skill.s1','skill.s2']) expect(face(ability,'master_skill')).toBe(urls[0]);
  for(const [i,url] of urls.entries()){
    expect(createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex')).toBe(sources[i]!.sha256);
  }
});

it('uses the five original Ryuunosuke faces with the shared ordinary seal identity',()=>{
  const id='master.ryuunosuke';
  const base='/assets/fd/real/chm-used/masters/master-ryuunosuke/';
  const urls=[resolveEntityImageUrl('master',id),...[id+'.skill.s2.closed',id+'.skill.s2',id+'.command-spell',id+'.skill.ascension'].map(definitionId=>resolveCardImageUrl({definitionId}))];
  expect(urls).toEqual(['00.png','01.png','02.png','03.png','04.png'].map(file=>base+file));
  expect(urls.map(url=>createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex'))).toEqual([
    '414d7e180f5f01b528d864be3ea377371dd18e58701e9d2a93476679e7694dac',
    '9ef6a8faca99bdb81e9b3a71aac733c23472095f3921356272a170c846bbd292',
    '71920445546a65fdac48a31dfdeb31e446c48a929bc1d3e75cd20f67a77d14a4',
    'bfa8d073a89de6ec845ee245f19a3dfa270689d12220ad549678bae775038f9d',
    '1ff3e7fc26a4671afdcc037c15046b325fc2b21a8c78b1cf6fc952e09a38adb9',
  ]);
});

it('projects Kuzuki’s authentic four images and two additional physical Snakes only to the proper deck owner',()=>{
  const id='master.kuzuki', snake=id+'.deck.snake';
  const base='/assets/fd/real/chm-used/masters/master-kuzuki/';
  const face=(suffix:string)=>resolveCardImageUrl({definitionId:id+'.'+suffix});
  const urls=[resolveEntityImageUrl('master',id),face('deck.snake'),face('command-spell'),face('skill.ascension')];
  expect(urls).toEqual(['214201_649','214208_537','214212_936','214217_432'].map(s=>base+'ScreenShot_2025-10-29_'+s+'.png'));
  expect(face('overview')).toBe(urls[0]);expect(face('skill.assassination')).toBe(urls[0]);expect(face('skill.outsider')).toBe(urls[0]);
  expect(urls.map(url=>createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex'))).toEqual([
    'cba3021186a84c8e592c8f3c472387eb76bf7b68aaecca1ec2f4e2f9dc5174a8',
    'b4ee486e3c244a32fd17260918fc9cfe0d37e1002d1fb9bf2782f6bbe9b33326',
    'b50c4ff4c71f8fa658d38f7c909621c849883c00f40afa236befb6f8824e6432',
    'c8dd8382869b57eb5dd26b213c3fc2fef6cac57851d71f608fd92f8179bee4ee',
  ]);
  const session=createMatchSession({seed:1216,preserveRosterOrder:true,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:[id,'master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
    startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
  const snakes=session.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId===snake);
  expect(snakes).toHaveLength(2);
  expect(session.state.abilityRuntime!.pack.cards[snake]!.cardFace).toMatchObject({cost:0,basePower:5,attributes:['力量','迅捷']});
  const local=projectSevenAuthoringSessionFixture(session,'p1');
  expect(local.self.deck.size).toBe(14);expect(local.self.deck.currentSize).toBe(14);
  expect(local.self.deck.entries.map(deckEntryKey)).toContain('named:'+snake+':2');
  const owner=session.projectToClientState('p1'), opponent=session.projectToClientState('p2'), observer=session.projectToClientState('spectator');
  expect(owner.ownDeckComposition).toMatchObject({playerId:'p1',currentSize:14});
  expect(owner.ownDeckComposition?.entries).toContainEqual(expect.objectContaining({entryType:'named',label:'蛇',copies:2}));
  expect(opponent.ownDeckComposition).toMatchObject({playerId:'p2',currentSize:12});
  expect(observer.ownDeckComposition).toBeUndefined();
  for(const view of [opponent,observer]){
    expect(view.view.players.find(p=>p.id==='p1')?.initialDeckSize).toBe(14);
    for(const card of snakes) expect(JSON.stringify(view.view)).not.toContain(card.instanceId);
    expect(view.ownDeckComposition?.entries.some(e=>e.label==='蛇')).not.toBe(true);
  }
});

it('renders Tokiomi’s eight verified originals, public tools, Fire Blast and solely the owner’s Shakespeare Crest preview',()=>{
  const id='master.tokiomi', base='/assets/fd/real/chm-used/masters/master-tokiomi/';
  expect(approvedAuthoringMasterIds).toContain(id);
  const face=(suffix:string)=>resolveCardImageUrl({definitionId:id+'.'+suffix});
  const urls=[resolveEntityImageUrl('master',id),face('skill.fire-blast'),face('tool.silver-sword'),face('tool.grimoire'),
    face('tool.gem'),face('tool.mana-meter'),face('command-spell'),face('skill.ascension')];
  expect(urls).toEqual(Array.from({length:8},(_,i)=>base+String(i).padStart(2,'0')+'.png'));
  expect([face('overview'),face('skill.elementalist'),face('skill.teacher')]).toEqual([urls[0],urls[0],urls[0]]);
  expect(urls.map(url=>createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex'))).toEqual([
    'e5953b0ea4ffdd85355e7ee3b7230adfb3c7d53c38f33d36477a320a5b4b1abd',
    'c6237bfb39af67583e730d3fbd2b8867a1b9b5600d91d37d40fb691fe211333c',
    '1576294a5bd1d4ad0241bd1125b5c49683d2839c0dfe334d71d910f5317ec517',
    '9d14ea48f232159e1627061eb8f639a0ea007ed636a6767ee28255421de10974',
    '74948f2201ec22a775fb92a7ef73d02f0b063a99873fbb449997eddd573871e7',
    '37dadc35e5aa1c2ebd17eb761d3373d141fa9d32a2728ee0d846594d7db2e137',
    'e8b48727f6c1a8b230b736b2da4ec1036bc37d216629917eac67f87bd5048334',
    'b28d90adb8073b85e16cf5ece2008a43ea0705ce50f07edfedc9fc6cfc9d1532',
  ]);
  const room=createMatchSession({seed:17,preserveRosterOrder:true,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:[id,'master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
    startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
  const added=room.state.cards.filter(c=>c.definitionId===id+'.skill.fire-blast'||c.definitionId.startsWith(id+'.tool.'));
  expect(added).toHaveLength(5);
  const original=room.state.cards.find(c=>c.definitionId===id+'.skill.fire-blast')!;
  expect(original.zone).toBe('skill');
  const own=room.projectToClientState('p1');expect(own.ownAscensionPreview).toMatchObject({definitionId:id+'.skill.ascension'});
  expect(projectSevenAuthoringSessionFixture(room,'p1').self.ownAscensionPreview).toMatchObject({imageUrl:urls[7]});
  for(const who of ['p1','p2','spectator']){
    const view=room.projectToClientState(who);
    for(const c of added){
      const physical=view.view.cards.find(row=>row.instanceId===c.instanceId);
      expect(physical).toMatchObject({definitionId:c.definitionId,zone:c.zone,publiclyVisible:true});
      expect(resolveCardImageUrl({definitionId:physical!.definitionId!})).toBe(face(c.definitionId.slice((id+'.').length)));
    }
    expect(view.view.cards.some(c=>c.definitionId===id+'.skill.ascension')).toBe(false);
    if(who!=='p1')expect(view.ownAscensionPreview?.definitionId).not.toBe(id+'.skill.ascension');
  }
});

it('renders Leonardo three verified original faces, both intrinsic clauses and only the owner ascension preview',()=>{
  const id='master.leonardo', base='/assets/fd/real/chm-used/masters/master-leonardo/';
  expect(approvedAuthoringMasterIds).toContain(id);
  const face=(suffix:string)=>resolveCardImageUrl({definitionId:id+'.'+suffix});
  const urls=[resolveEntityImageUrl('master',id),face('command-spell'),face('skill.ascension')];
  expect(urls).toEqual([base+'00.png',base+'01.png',base+'02.png']);
  expect([face('overview'),face('skill.s1')]).toEqual([urls[0],urls[0]]);
  expect(urls.map(url=>createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex'))).toEqual([
    'd09c0a6d4a69f8d9746ea0ef9b7fb29f60df0d06486adea3b34f75c5e66717ec',
    '095d5dd9b06f7cd640f9be2d53af883a8ae05c0fe5f6191347f2a0f0a44e6f58',
    '789d97c2769a3b123f23654ab088ec30db514af82f4a34b0b6ee3d6452dbc817',
  ]);
  const room=createMatchSession({seed:17,preserveRosterOrder:true,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:[id,'master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
    startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
  for(let i=0;i<40&&room.state.round.activePhase==='round_start';i++){
    const rt=room.state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];
    expect(d||w).toBeTruthy();
    const result=d?room.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      room.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  expect(room.state.round.activePhase).not.toBe('round_start');
  const own=room.projectToClientState('p1');
  expect(own.ownAscensionPreview).toMatchObject({definitionId:id+'.skill.ascension'});
  expect(projectSevenAuthoringSessionFixture(room,'p1').self.ownAscensionPreview).toMatchObject({imageUrl:urls[2]});
  for(const viewer of ['p1','p2','spectator']){
    const projection=room.projectToClientState(viewer);
    expect(projection.view.cards.some(c=>c.definitionId===id+'.skill.ascension')).toBe(false);
    if(viewer!=='p1')expect(projection.ownAscensionPreview?.definitionId).not.toBe(id+'.skill.ascension');
  }
});

it('renders Ryougi’s five verified original faces and owner-only ungranted ascension preview',()=>{
  const id='master.shiki-ryougi',base='/assets/fd/real/chm-used/masters/master-shiki-ryougi/';
  expect(approvedAuthoringMasterIds).toContain(id);
  const face=(suffix:string)=>resolveCardImageUrl({definitionId:id+'.'+suffix});
  const urls=[resolveEntityImageUrl('master',id),face('skill.s2'),face('skill.s3'),face('command-spell'),face('skill.ascension')];
  expect(urls).toEqual(Array.from({length:5},(_,i)=>base+String(i).padStart(2,'0')+'.png'));
  expect([face('overview'),face('skill.s1'),face('skill.s1a'),face('skill.s1b')]).toEqual([urls[0],urls[0],urls[0],urls[0]]);
  expect(urls.map(url=>createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex'))).toEqual([
    '73e510c9bcfcfb366c9548e9d821e42378cff241acaa97f2dfc1381825bf1435',
    'cd5e0beec3dda40a940c849ee8bc3dabc64b0e91472e1e031cb09ec5962a009b',
    '09b46d65420ca8bfa21c4ce5d51842e36839cbc984661692435d6f5e8a390ba7',
    '14080ac1db2210f6b99b4870e075e23129a7d6f16d2182f973ab8239177d2826',
    '2e5a3b1f9ffaeaa875643534c59f70dbea0b18849f3c2c0bab3dbf7964e4f02c',
  ]);
  const room=createMatchSession({seed:17,preserveRosterOrder:true,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:[id,'master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
    startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
  for(const suffix of ['skill.s2','skill.s3'])expect(room.state.cards.filter(c=>c.definitionId===id+'.'+suffix&&c.zone==='skill')).toHaveLength(1);
  expect(room.projectToClientState('p1').ownAscensionPreview).toMatchObject({definitionId:id+'.skill.ascension'});
  expect(projectSevenAuthoringSessionFixture(room,'p1').self.ownAscensionPreview).toMatchObject({imageUrl:urls[4]});
  for(const who of ['p2','spectator'])expect(room.projectToClientState(who).ownAscensionPreview?.definitionId).not.toBe(id+'.skill.ascension');
});

it('uses Ciel authentic independent overview, Cremation, Scripture, standard seal and ascension faces',()=>{
  const id='master.ciel',base='/assets/fd/real/chm-used/masters/master-ciel/';
  const face=(suffix:string)=>resolveCardImageUrl({definitionId:id+'.'+suffix});
  const urls=[resolveEntityImageUrl('master',id),face('skill.s2'),face('skill.s3'),face('command-spell'),face('skill.ascension')];
  expect(urls).toEqual(['222822_116','222826_787','222831_843','222836_300','222841_684'].map(s=>base+'ScreenShot_2025-10-29_'+s+'.png'));
  for(const suffix of ['overview','skill.s1','skill.s1a','skill.s1b'])expect(face(suffix)).toBe(urls[0]);
  expect(urls.map(url=>createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex'))).toEqual([
    'cc087466c5648eb261ac93a3bc1e14e7516f1d4718ddb053886c4e5b2cfd7c32',
    '9dec1184d0d74191403a703f51a357adbf94fc04fed6793affe1c904eb667cf8',
    '5bfe0fc1ac87b66f64c72266dd48f12871cf674b410b53a90bf468af8d80b089',
    '6417f8eadf490a8b9874164d0eb7ec356f9f5f0944d1600941e6636ec64b3f4a',
    '7d16afb91b5619b508ee822fab9bd9186089d67e29589f32f0524a1e1fc6baec',
  ]);
});

import { finishOpening, humans } from '../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
it('renders four original Jinako faces and keeps the ungranted ascension solely as owner preview',()=>{
 const id='master.jinako',base='/assets/fd/real/chm-used/masters/master-jinako/';
 expect(approvedAuthoringMasterIds).toContain(id);
 const face=(suffix:string)=>resolveCardImageUrl({definitionId:id+'.'+suffix});
 const urls=[resolveEntityImageUrl('master',id),face('skill.s2'),face('command-spell'),face('skill.ascension')];
 expect(urls).toEqual(Array.from({length:4},(_,i)=>base+String(i).padStart(2,'0')+'.png'));
 expect(face('skill.s1')).toBe(urls[0]);expect(face('overview')).toBe(urls[0]);
 expect(urls.map(url=>createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex'))).toEqual([
  'd862608924dd301bae090763681cab0e262c9a1e6787c1d076c4b1c9e1819518',
  'c86c9f184bc8ee67a296c325625bb4492fa8efaf5cf0dcadffd059f65aa6bbc5',
  '204ade620c4f07ddf000fc63222154bf24b1f1aa32347bc79bd877fa1ab9695c',
  'e974eba94c037f6c71a6e9043cabc34004edcf72a2735698eafe3ece4dd827e9',
 ]);
 const room=createMatchSession({seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.jinako','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],startingServantIds:['servant.shakespeare','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
 finishOpening(room);
 const native=room.state.cards.find(c=>c.definitionId===id+'.skill.s2')!;expect(native.zone).toBe('skill');
 expect(room.projectToClientState('p1').ownAscensionPreview).toMatchObject({definitionId:id+'.skill.ascension'});
 expect(projectSevenAuthoringSessionFixture(room,'p1').self.ownAscensionPreview).toMatchObject({imageUrl:urls[3]});
 for(const who of ['p1','p2','spectator']){const view=room.projectToClientState(who);expect(view.view.cards.some(c=>c.definitionId===id+'.skill.ascension')).toBe(false);if(who!=='p1')expect(view.ownAscensionPreview?.definitionId).not.toBe(id+'.skill.ascension');}
});

import {initializeActionTurns} from '@fd/rules/ability-interpreter';
it('local production fixture projects converted face but preserves original physical identity',()=>{
 const room=createMatchSession({seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.jinako','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});finishOpening(room);
 const s=room.state;s.round.activePhase='action';s.round.startingSeat=1;s.round.prioritySeat=1;s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 for(const p of s.players){p.locationId=p.id==='p1'?'miyama_town':'shinto';if(p.id==='p1')p.mana=12;}initializeActionTurns(s);
 const attack=s.cards.find(c=>c.ownerPlayerId==='p1'&&['card.cardb3','card.cardq3','card.carda3','basic.strength.4','basic.agility.4','basic.magecraft.4'].includes(c.definitionId))!;expect(attack).toBeDefined();
 if(attack.zone!=='hand'){s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')!.zone='deck';attack.zone='hand';attack.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 const other=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&c.instanceId!==attack.instanceId)!;
 expect(room.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);expect(room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'p1-master.jinako.skill.s2',abilityId:'jinako.basic-conversion'}).ok).toBe(true);
 expect(room.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:attack.instanceId,basicAttackConversion:'basic.luck'}).ok).toBe(true);expect(room.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:other.instanceId,faceDown:true}).ok).toBe(true);expect(room.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(true);
 for(const viewer of ['p1','p2','spectator']){const card=projectSevenAuthoringSessionFixture(room,viewer).cards.find(c=>c.instanceId===attack.instanceId)!;expect(card.definitionId).toBe(attack.definitionId);expect(card.name).toBe('\u5e78\u8fd0');expect(card.imageUrl).toBe(resolveCardImageUrl({definitionId:'basic.luck'}));}
});

it('renders all five original Kirei faces through real production registration without red-skill or private-name leakage',()=>{
 const id='master.kirei',base='/assets/fd/real/chm-used/masters/master-kirei/';
 expect(approvedAuthoringMasterIds).toContain(id);
 const face=(suffix:string)=>resolveCardImageUrl({definitionId:id+'.'+suffix});
 const urls=[resolveEntityImageUrl('master',id),face('skill.supervisor'),face('skill.executor'),face('command-spell'),face('skill.ascension')];
 expect(urls).toEqual(Array.from({length:5},(_,i)=>base+String(i).padStart(2,'0')+'.png'));
 expect(face('skill.s1')).toBe(urls[0]);expect(face('overview')).toBe(urls[0]);
 expect(urls.map(url=>createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex'))).toEqual([
  '923d7cc6637fb0c8cee9c9828d6e22ef15dea05f1976ac0f3bf85b335b37a290',
  'e56035eb85b0959285862ad5f62439040a34726040568bf06ca445c539f94594',
  'd91c19549ac4a376f063e0987a5c5bfe0c6080967e4c44e5f9c6a7938efa4b9c',
  '5f2feab62904d105e8922b91282fe6c8e69700ed145b4ceb0888ce9089543d7c',
  '74c29b7e986052ec9cf75c0722b0e2c79a60fac705f79cc6569c71d2e83b91e0',
 ]);
 const room=createMatchSession({seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.kirei','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],
  startingServantIds:['servant.shakespeare','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
 finishOpening(room);
 const kirei=room.state.players.find(p=>p.id==='p1')!;
 expect(kirei.masterCardId).toBe(id);
 for(const suffix of ['skill.s1','skill.supervisor','skill.executor']){
  const instance=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===id+'.'+suffix)!;
  expect(instance.zone).toBe('skill');
  expect(room.state.abilityRuntime!.pack.cards[instance.definitionId]!.playTiming.mode).toBe('ability_only');
 }
 const local=projectSevenAuthoringSessionFixture(room,'p1');
 expect(local.self.ownAscensionPreview).toMatchObject({imageUrl:urls[4]});
 expect(Object.keys(local.knownServantClassByPlayer??{})).toHaveLength(6);
 for(const who of ['p2','spectator']){
  const view=projectSevenAuthoringSessionFixture(room,who);
  expect(view.knownServantClassByPlayer).toBeUndefined();
  expect(view.players.find(p=>p.id==='p1')?.servantName).not.toBe('莎士比亚');
 }
});

it('projects revised school-uniform Artoira original prints and a real granted paid X attack to all legitimate viewers',()=>{
 const id='master.artoira',base='/assets/fd/real/chm-used/masters/master-artoira/';
 expect(approvedAuthoringMasterIds).toContain(id);
 const face=(suffix:string)=>resolveCardImageUrl({definitionId:id+'.'+suffix});
 const urls=[resolveEntityImageUrl('master',id),face('command-spell'),face('skill.ascension')];
 expect(urls).toEqual(Array.from({length:3},(_,i)=>base+String(i).padStart(2,'0')+'.png'));
 expect(face('skill.s1')).toBe(urls[0]);expect(face('overview')).toBe(urls[0]);
 expect(urls.map(u=>createHash('sha256').update(readFileSync(publicAssetFile(u))).digest('hex'))).toEqual([
  'ff1bfa6d654d1068d9afcbe9be64606ccee77f24b8cb2c4184c4de4f5c06b1d2',
  '8731664767c66c343e6502f10e31a7f7abb17ae1f46a1f4fb69cc531c0b5a67c',
  '80ca4d16f4341ad2d534fc68139ddf523440b2b38d3c28e82b10569ec2674a20',
 ]);
 const room=createMatchSession({seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.artoira','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],startingServantIds:['servant.shakespeare','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
 finishOpening(room);
 expect(projectSevenAuthoringSessionFixture(room,'p1').self.ownAscensionPreview).toMatchObject({imageUrl:urls[2]});
 for(const who of ['p1','p2','spectator']){const view=room.projectToClientState(who);expect(view.view.cards.some(c=>c.definitionId===id+'.skill.ascension')).toBe(false);if(who!=='p1')expect(view.ownAscensionPreview?.definitionId).not.toBe(id+'.skill.ascension');}
 const s=room.state;s.round.activePhase='action';s.round.startingSeat=1;s.round.prioritySeat=1;s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 for(const p of s.players){p.locationId=p.id==='p1'?'miyama_town':'shinto';if(p.id==='p1')p.mana=16;}
 initializeActionTurns(s);
 const luck=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.generatedBy==='p1-'+id+'.skill.s1'&&c.definitionId==='basic.luck')!;
 expect(luck).toBeDefined();if(luck.zone==='deck'){luck.zone='hand';luck.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 const send=(command:Parameters<typeof room.dispatchPlayerAction>[1])=>{const result=room.dispatchPlayerAction('p1',command);expect(result.ok,JSON.stringify([command,result.rejection])).toBe(true);};
 send({type:'activate_ability',cardInstanceId:'p1-servant.shakespeare.skill.sc-shakespeare-2',abilityId:'sc-shakespeare-2.role-reversal'});
 const asc=s.cards.find(c=>c.definitionId===id+'.skill.ascension')!;expect(asc.zone).toBe('skill');
 send({type:'skip_normal_move'});send({type:'stage_attack_card',cardInstanceId:luck.instanceId});send({type:'stage_attack_card',cardInstanceId:asc.instanceId});
 const second=room.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown)!;expect(second).toBeDefined();send(second as never);
 send({type:'confirm_staged_attack'});
 for(const who of ['p1','p2','spectator']){const card=projectSevenAuthoringSessionFixture(room,who).cards.find(c=>c.instanceId===asc.instanceId)!;expect(card).toMatchObject({definitionId:id+'.skill.ascension',imageUrl:urls[2],power:'X',currentPower:4});}
},15000);

it('renders all five exact native Shishigou faces and actual own ascension preview',()=>{
 const id='master.shishigou',base='/assets/fd/real/chm-used/masters/master-shishigou/';
 expect(approvedAuthoringMasterIds).toContain(id);
 const face=(suffix:string)=>resolveCardImageUrl({definitionId:id+'.'+suffix});
 const urls=[resolveEntityImageUrl('master',id),face('skill.s2'),face('skill.s3'),face('command-spell'),face('skill.ascension')];
 expect(urls).toEqual(Array.from({length:5},(_,i)=>base+String(i).padStart(2,'0')+'.png'));
 expect(face('skill.s1')).toBe(urls[0]);expect(face('overview')).toBe(urls[0]);
 expect(urls.map(u=>createHash('sha256').update(readFileSync(publicAssetFile(u))).digest('hex'))).toEqual([
 '7b2d187e6466eebd3977bd8bbf43f3319f5abfe16c47e3e0e5584ffc09beb7bb','6c455b13531a7b7310c6c97c6981d189bdd01dc04b0780004cd77e9d3a492e86','2967800ed1d7a42eda4e71c561ff03886067bcb8229a53ddf3f97a852743dc97','dabcc12fa0f72d11995005b9fdf6e8d12b0f2b5669d72c6070f9fd1080e22cd8','43bc777d8b966ef02c9e704eafa60bb55f571b9aed6e7e4b5c10fecb7f03b4ba']);
 const room=createMatchSession({seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
 startingMasterIds:['master.shishigou','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],
 startingServantIds:['servant.shakespeare','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
 finishOpening(room);
 expect(projectSevenAuthoringSessionFixture(room,'p1').self.ownAscensionPreview).toMatchObject({imageUrl:urls[4]});
 for(const who of ['p2','spectator'])expect(room.projectToClientState(who).ownAscensionPreview?.definitionId).not.toBe(id+'.skill.ascension');
});

it('renders the three original Julius faces and the native ability-only package with a private ascension preview',()=>{
 const id='master.julius',base='/assets/fd/real/chm-used/masters/master-julius/';
 expect(approvedAuthoringMasterIds).toContain(id);
 const face=(suffix:string)=>resolveCardImageUrl({definitionId:id+'.'+suffix});
 const urls=[resolveEntityImageUrl('master',id),face('command-spell'),face('skill.ascension')];
 expect(urls).toEqual(Array.from({length:3},(_,i)=>base+String(i).padStart(2,'0')+'.png'));
 for(const suffix of ['overview','skill.s1','skill.s1a'])expect(face(suffix)).toBe(urls[0]);
 expect(urls.map(url=>createHash('sha256').update(readFileSync(publicAssetFile(url))).digest('hex'))).toEqual([
  '1166e0c83f579bac9ffab9ad3bc33796c4712168a8b1db0fb26f56421672fbdd','be064a1f58b596829b9dbc79cb8cba58a77c15dd5e17e51c52ae4022fe97388d','494a1a65f6eb5cf90ab490eeddb89469fdf47a07c4b40a2aedacf26b5c749f3c']);
 const room=createMatchSession({seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.julius','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],startingServantIds:['servant.shakespeare','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
 finishOpening(room);
 for(const suffix of ['skill.s1','skill.s1a']){const c=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===id+'.'+suffix)!;expect(c.zone).toBe('skill');expect(room.state.abilityRuntime!.pack.cards[c.definitionId]!.playTiming.mode).toBe('ability_only');}
 expect(projectSevenAuthoringSessionFixture(room,'p1').self.ownAscensionPreview).toMatchObject({imageUrl:urls[2]});
 for(const who of ['p2','spectator'])expect(room.projectToClientState(who).ownAscensionPreview?.definitionId).not.toBe(id+'.skill.ascension');
});
