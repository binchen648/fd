import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import type {
  EventSetDefinition,
  NamedCardDefinition,
} from '../playtest-content-pack';

interface PackManifest {
  eventSetFiles: string[];
  eventCardFiles: string[];
  authoringEventRuleFiles: string[];
}

interface EventCard extends NamedCardDefinition {
  printedReward: number;
  applicableLocations: Array<'deep_mountain' | 'new_capital'>;
}

function readJson<T>(workspaceRelativePath: string): T {
  return JSON.parse(readFileSync(resolve(workspaceRelativePath), 'utf8')) as T;
}

const manifest = readJson<PackManifest>('data/packs/fd-playtest-v1/pack.json');
const eventSets = manifest.eventSetFiles.map((path) => readJson<EventSetDefinition>(path));
const eventCards = manifest.eventCardFiles.map((path) => readJson<EventCard>(path));
const dedicatedEvents = readJson<{events:{id:string;printedReward:number}[]}>('data/authoring/sideboards/alien-god-lostbelt.source.json').events;
const dedicatedIds = new Set(dedicatedEvents.map(event => event.id));

function findEvent(id: string): EventCard {
  const card = eventCards.find((candidate) => candidate.id === id);
  expect(card, `Missing event ${id}`).toBeDefined();
  return card!;
}

it('admits only the eight printed private Lostbelt events without altering any ordinary deck', () => {
  expect(dedicatedEvents).toHaveLength(8);
  expect(eventCards.filter(card => dedicatedIds.has(card.id)).map(card=>[card.id,card.printedReward]).sort()).toEqual(
    dedicatedEvents.map(card=>[card.id,card.printedReward]).sort(),
  );
  expect(eventSets.flatMap(set=>set.cardIds).filter(id=>dedicatedIds.has(id))).toEqual([]);
});

describe('Waxing Moon Ritual event set', () => {
  it('contains one normal twenty-slot event set with eighteen unique reviewed cards', () => {
    expect(eventSets).toHaveLength(4);
    expect(eventSets[0]!.id).toBe('event-set.waxing_moon_ritual');
    expect(eventSets[0]!.name).toBe('盈月之仪');
    expect(eventSets[0]!.cardIds).toHaveLength(20);
    // Normal deck remains 18 unique definitions; supplemental registration is not deck admission.
    const activeCards = eventCards.filter(card => eventSets[0]!.cardIds.includes(card.id));
    expect(activeCards).toHaveLength(18);
    expect(eventCards.filter(card => !dedicatedIds.has(card.id))).toHaveLength(70);
    expect(eventCards.filter(card => !dedicatedIds.has(card.id) && !eventSets.some(set => set.cardIds.includes(card.id))).map(card => card.id).sort()).toEqual([
      'event.civilization-ruins.city', 'event.civilization-ruins.harbor', 'event.civilization-ruins.temple',
    ]);

    const slotCounts = eventSets[0]!.cardIds.reduce<Record<string, number>>((counts, id) => {
      counts[id] = (counts[id] ?? 0) + 1;
      return counts;
    }, {});

    expect(slotCounts['event.waxing_moon_ritual.ritual']).toBe(2);
    expect(slotCounts['event.waxing_moon_ritual.vengeful_spirit_barrier']).toBe(2);
    expect(Object.values(slotCounts).reduce((sum, count) => sum + count, 0)).toBe(20);
    expect(new Set(eventSets[0]!.cardIds)).toEqual(new Set(activeCards.map((card) => card.id)));
  });

  it('preserves each event reward and source-image occurrence from the HTM page', () => {
    expect(findEvent('event.waxing_moon_ritual.ritual')).toMatchObject({
      printedReward: 4,
      source: {
        htmPath: 'chm-extract/盈月之仪.htm',
        imagePath: 'chm-extract/图包/ScreenShot_2025-10-27_211319_640.png',
        imageIndex: 0,
        reviewedAgainstImage: true,
      },
    });
    expect(findEvent('event.waxing_moon_ritual.vengeful_spirit_barrier')).toMatchObject({
      printedReward: 2,
      source: {
        imagePath: 'chm-extract/图包/ScreenShot_2025-10-27_211226_007.png',
        imageIndex: 13,
      },
    });
    expect(findEvent('event.waxing_moon_ritual.keian_ceremony')).toMatchObject({
      printedReward: 1,
      source: {
        imagePath: 'chm-extract/图包/ScreenShot_2025-10-27_211220_295.png',
        imageIndex: 19,
      },
    });
  });

  it('requires every reviewed event card to include printed text and applicable locations', () => {
    for (const card of eventCards) {
      expect(card.cardType, card.id).toBe('event');
      const printedText = card.printedText;
      expect(printedText, card.id).toEqual(expect.any(String));
      expect(printedText?.trim().length, card.id).toBeGreaterThan(0);
      if (eventSets[0]!.cardIds.includes(card.id)) {
        expect(card.timing?.length, card.id).toBeGreaterThan(0);
        expect(card.interactions?.length, card.id).toBeGreaterThan(0);
        expect(card.effects?.length, card.id).toBeGreaterThan(0);
      }
      if (card.id.startsWith('event.civilization-ruins.')) {
        expect(card.printedReward, card.id).toBe(4);
        expect(eventSets.every(set => !set.cardIds.includes(card.id)), card.id).toBe(true);
      }
      expect(card.applicableLocations, card.id).toEqual(dedicatedIds.has(card.id) ? ['deep_mountain'] : ['deep_mountain', 'new_capital']);
    }
  });

  it('captures representative Waxing Moon Ritual mechanics as stable primitives', () => {
    expect(findEvent('event.waxing_moon_ritual.resistance').effects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'grant_masterless_servant', servantName: '阿周那' }),
        expect.objectContaining({ type: 'battle_participation_choice_at_action_end' }),
      ]),
    );
    expect(findEvent('event.waxing_moon_ritual.banquet').effects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'grant_masterless_servant', servantName: '暗耳刻' }),
        expect.objectContaining({ type: 'grant_terrain_to_first_entry_each_other_player' }),
      ]),
    );
    expect(findEvent('event.waxing_moon_ritual.narrow_path_encounter').effects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'block_entry_for_other_players' }),
        expect.objectContaining({ type: 'winner_only_strips_other_participants_round_rewards' }),
      ]),
    );
    expect(findEvent('event.waxing_moon_ritual.keian_ceremony').effects).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'draw_and_place_another_event_here' }),
        expect.objectContaining({ type: 'return_to_event_deck_instead_of_discard_or_removal' }),
      ]),
    );
  });

  it('uses reviewed workspace-relative source image metadata', () => {
    for (const entity of [...eventSets, ...eventCards]) {
      expect(entity.source.reviewedAgainstImage).toBe(true);
      expect(entity.source.htmPath).toMatch(/^chm-extract\//);
      if (entity.id.startsWith('event.civilization-ruins.')) {
        expect(entity.source.imagePath).toMatch(/^chm-extract\/图包\/文明废墟[红绿蓝]\.png$/);
      } else {
        expect(entity.source.imagePath).toMatch(/^chm-extract\/图包\/ScreenShot_/);
      }
    }
  });
});

it('admits the three exact 20-slot event decks through source-linked typed archives', () => {
  const supplemental = eventSets.slice(1);
  expect(supplemental.map(set => [set.id, set.cardIds.length, new Set(set.cardIds).size])).toEqual([
    ['event-set.moon_holy_grail', 20, 15],
    ['event-set.witch_on_the_holy_night', 20, 16],
    ['event-set.midsummer', 20, 18],
  ]);
  const ids = new Set(supplemental.flatMap(set => set.cardIds));
  expect(ids.size).toBe(49);
  const rules = manifest.authoringEventRuleFiles.flatMap(path =>
    readJson<{cards: {id: string; printedText: string; source: unknown}[]}>(path).cards,
  );
  const ordinaryRules = rules.filter(rule => !dedicatedIds.has(rule.id));
  expect(ordinaryRules).toHaveLength(49);
  expect(new Set(ordinaryRules.map(rule => rule.id))).toEqual(ids);
  expect(rules.filter(rule => dedicatedIds.has(rule.id)).map(rule => rule.id).sort()).toEqual([...dedicatedIds].sort());
  for (const rule of rules) {
    const card = findEvent(rule.id);
    expect(rule.printedText).toBe(card.printedText);
    expect(rule.source).toEqual(card.source);
  }
});
