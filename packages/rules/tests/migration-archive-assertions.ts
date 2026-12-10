import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
import { expect } from 'vitest';

type Card = { id: string; cardType: string; abilities: { id: string }[] };
type Archive = { id: string; cards?: Card[] };
type Compiled = {
  rules: {
    cards: Record<string, { initialZone?: string; abilities: { id: string }[] }>;
    characters: Record<string, { cardIds: string[] }>;
    decks: Record<string, string[]>;
  };
};

function read<T>(root: string, path: string): T {
  return JSON.parse(readFileSync(resolve(root, path), 'utf8').replace(/^\uFEFF/, '')) as T;
}

function productionFiles(root: string): string[] {
  const manifest = read<Record<string, string[]>>(root, 'data/packs/fd-playtest-v1/pack.json');
  return ['authoringServantFiles', 'authoringMasterFiles', 'authoringMasterRuleFiles', 'authoringMasterSupportFiles']
    .flatMap(key => manifest[key] ?? []);
}

export function assertFullPlaytestArchive(root: string, owner: string, migratedId: string): void {
  const legacy = `data/authoring/servants/${owner}.json`;
  const playtest = `data/authoring/servants/${owner}.playtest.json`;
  const sources = productionFiles(root);
  expect(sources).not.toContain(legacy);
  expect(sources.filter(path => path === playtest)).toHaveLength(1);
  const archive = read<Archive>(root, playtest);
  const { rules } = read<Compiled>(root, 'data/generated/fd-playtest-v1.content-library.json');
  expect(archive.id).toBe(owner);
  const archiveCards = archive.cards ?? [];
  const cardIds = archiveCards.map(card => card.id);
  expect(new Set(cardIds).size).toBe(cardIds.length);
  expect(cardIds).toContain(migratedId);
  expect(rules.characters[owner]?.cardIds.slice().sort()).toEqual(cardIds.slice().sort());
  const skills = archiveCards.filter(card => card.cardType === 'servant_skill').map(card => card.id);
  expect(skills).toHaveLength(3);
  expect(cardIds.filter(id => rules.cards[id]?.initialZone === 'skill').sort()).toEqual(skills.slice().sort());
  expect(rules.decks[owner]).toHaveLength(12);
  for (const card of archiveCards) {
    expect(rules.cards[card.id]?.abilities.map(ability => ability.id)).toEqual(card.abilities.map(ability => ability.id));
  }
}

export function assertNotInPlaytest(root: string, owner: string, id: string): void {
  const sources = productionFiles(root);
  expect(sources).not.toContain(`data/authoring/servants/${owner}.json`);
  expect(sources).not.toContain(`data/authoring/servants/${owner}.playtest.json`);
  expect(read<Compiled>(root, 'data/generated/fd-playtest-v1.content-library.json').rules.cards[id]).toBeUndefined();
}

function jsonFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? jsonFiles(path) : entry.name.endsWith('.json') ? [path] : [];
  });
}

export function assertFrozenArchiveIdentity(root: string, expectedStandaloneIds: readonly string[],
  exclusiveArchiveById: Readonly<Record<string, string>> = {}): void {
  type Row = { canonicalAbilityId: string };
  const inventory = read<{ staticSkills: Row[]; dynamicSkills: Row[] }>(root, 'data/phase3/full-roster-ability-inventory.json');
  const frozen = new Set([...inventory.staticSkills, ...inventory.dynamicSkills].map(row => row.canonicalAbilityId));
  expect(frozen.size).toBe(944);
  const production = productionFiles(root);
  expect(new Set(production).size).toBe(production.length);
  const productionSet = new Set(production);
  const byId = new Map<string, { file: string; archiveId: string }[]>();
  for (const path of jsonFiles(resolve(root, 'data/authoring'))) {
    const file = relative(root, path).split(sep).join('/');
    const archive = read<Archive>(root, file);
    for (const { id } of archive.cards ?? []) {
      if (!frozen.has(id)) continue;
      const files = byId.get(id) ?? [];
      files.push({ file, archiveId: archive.id });
      byId.set(id, files);
    }
  }
  const duplicates: { id: string; files: string[] }[] = [];
  for (const [id, rows] of byId) {
    if (rows.length < 2) continue;
    // A canonical frozen migration may coexist with exactly one registered full production archive for its owner.
    // Anything else (including duplicate rows in either file) is still a real duplicate.
    const owner = id.split('.skill.')[0];
    const admittedMaster = owner === 'master.caules' || owner === 'master.darnic';
    if (admittedMaster) {
      const legacyMaster = `data/authoring/masters/${owner}.json`;
      const liveMaster = `data/authoring/masters/${owner}.playtest.json`;
      const manifest = read<Record<string, string[]>>(root, 'data/packs/fd-playtest-v1/pack.json');
      const live = read<Archive>(root, liveMaster);
      const expected = owner === 'master.darnic' ? ['s1', 's1a', 'ascension'] : ['s1', 's1a', 's2', 's3', 'ascension'];
      const full = live.id === owner && JSON.stringify(live.cards?.map(c => c.id).sort()) ===
        JSON.stringify(expected.map(key => `${owner}.skill.${key}`).sort());
      if (full && rows.length === 2 && rows.every(row => row.archiveId === owner) &&
          rows.some(row => row.file === legacyMaster) && rows.some(row => row.file === liveMaster) &&
          !productionSet.has(legacyMaster) && manifest.authoringMasterFiles?.filter(file => file === liveMaster).length === 1) continue;
    }
    const legacy = `data/authoring/servants/${owner}.json`;
    const playtest = `data/authoring/servants/${owner}.playtest.json`;
    if (owner === 'servant.shakespeare') {
      const registered = read<Record<string, string[]>>(root, 'data/packs/fd-playtest-v1/pack.json').authoringServantFiles ?? [];
      const full = read<Archive & { deck?: unknown[] }>(root, playtest);
      expect(registered.filter(file => file === playtest)).toEqual([playtest]);
      expect(full.id).toBe(owner);
      expect(full.cards?.map(c => c.id).sort()).toEqual([1, 2, 3].map(i => owner + '.skill.sc-shakespeare-' + i));
      expect(full.deck).toHaveLength(12);
    }
    if (rows.length === 2 && rows.every(row => row.archiveId === owner) &&
        rows.some(row => row.file === legacy) && rows.some(row => row.file === playtest) &&
        !productionSet.has(legacy) && productionSet.has(playtest)) continue;
    duplicates.push({ id, files: rows.map(row => row.file) });
  }
  expect(duplicates).toEqual([]);
  for (const [id, file] of Object.entries(exclusiveArchiveById)) {
    expect(byId.get(id)?.map(row => row.file)).toEqual([file]);
  }
  for (const id of expectedStandaloneIds) {
    const owner = id.split('.skill.')[0];
    expect(byId.get(id)?.filter(row => row.file === `data/authoring/servants/${owner}.json`)).toHaveLength(1);
  }
}
