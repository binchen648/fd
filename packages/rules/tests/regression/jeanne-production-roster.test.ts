import { describe, expect, it } from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { createRandomRosterSession, finishOpening, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const jeanne = 'servant.jeanne';

describe('Jeanne in the generated production roster', () => {
  it('can be drawn and initializes all three skills and the printed deck', () => {
    const drawn: Array<Array<string | undefined>> = [];
    for (let offset = 0; offset < library.servants.length * 2; offset++) {
      const roster = createRandomRosterSession({ seed: 20261126 + offset }).state.players.map(player => player.servantCardId);
      drawn.push(roster);
      if (roster.includes(jeanne)) break;
    }
    expect(drawn.some(roster => roster.includes(jeanne))).toBe(true);
    expect(drawn.every(roster => new Set(roster).size === 7)).toBe(true);

    const session = createMatchSession({
      seed: 20261126,
      preserveRosterOrder: true,
      startingMasterIds: referenceSevenMasters,
      startingServantIds: referenceSevenServants.map(id => id === 'servant.artoria-alt' ? jeanne : id),
    });
    finishOpening(session);
    const owner = session.state.players.find(player => player.servantCardId === jeanne)!;
    const cards = session.state.cards.filter(card => card.ownerPlayerId === owner.id);
    const skillIds = ['1', '2', '3'].map(id => `${jeanne}.skill.sc-jeanne-${id}`);
    expect(cards.filter(card => card.zone === 'skill').map(card => card.definitionId)).toEqual(expect.arrayContaining(skillIds));
    const deck = library.rules.decks[jeanne];
    expect(deck).toHaveLength(12);
    expect(cards.filter(card => ['hand', 'deck'].includes(card.zone)).map(card => card.definitionId).sort()).toEqual([...deck].sort());
    const restored = restoreMatchSession(session.serializeSession());
    expect(restored.state.players.find(player => player.id === owner.id)?.servantCardId).toBe(jeanne);
  });
});
