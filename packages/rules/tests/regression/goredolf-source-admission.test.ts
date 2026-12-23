import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it('archives the four source-backed Goredolf cards through the public admission manifest', () => {
  const candidate = JSON.parse(readFileSync('data/authoring/masters/master.goredolf.json', 'utf8'));
  expect(candidate.id).toBe('master.goredolf');
  expect(candidate.sources[0].imageOrder.map((p: string) => p.split('/').at(-1))).toEqual([
    'ScreenShot_2025-10-30_183705_864.png', 'ScreenShot_2025-10-30_183710_608.png',
    'ScreenShot_2025-10-30_183715_024.png', 'ScreenShot_2025-10-30_183720_528.png',
  ]);
  const [opening, resolve, fist, ascension] = candidate.cards;
  expect(candidate.cards.map((c: { id: string }) => c.id)).toEqual([
    'master.goredolf.skill.s1', 'master.goredolf.skill.s2', 'master.goredolf.deck.fist', 'master.goredolf.skill.ascension',
  ]);
  expect(opening.printedText).toMatch(/2.{0,8}基础攻击.{0,6}替换/);
  expect(resolve.printedText).toMatch(/\+2.+战场.+移动.+失去2/);
  expect(fist.printedText).toMatch(/获得4.+[\s\S]*双拳/);
  expect(ascension.printedText).toMatch(/\+6.+败者失去2/);
  const pack = readFileSync('data/packs/fd-playtest-v1/pack.json', 'utf8');
  expect(JSON.parse(pack).authoringMasterFiles).toContain('data/authoring/masters/master.goredolf.json');
});

it('makes the four reviewed source images portable without a private CHM extract', () => {
  const candidate = JSON.parse(readFileSync('data/authoring/masters/master.goredolf.json', 'utf8'));
  const images = JSON.parse(readFileSync('data/authoring-candidates/master-goredolf/source-images.json', 'utf8'));
  expect(images).toHaveLength(4);
  expect(images.map((entry: { path: string }) => entry.path.split('/').at(-1)))
    .toEqual(candidate.sources[0].imageOrder.map((path: string) => path.split('/').at(-1)));
  for (const entry of images) {
    const png = readFileSync(entry.path);
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(createHash('sha256').update(png).digest('hex')).toBe(entry.sha256);
  }
});
