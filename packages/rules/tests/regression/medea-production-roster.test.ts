import { cardManaCost, calculateCardPower } from '../../src/ability/interpreter';
import { describe, expect, it } from 'vitest';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const medea = 'servant.medea';

describe('Medea in the generated production roster', () => {
  it('is eligible for the starting roster and initializes all three skills and the printed deck', () => {
    const fixedRoster = referenceSevenServants.map(id => id === 'servant.artoria-alt' ? medea : id);

    const session = createMatchSession({
      seed: 20261126,
      preserveRosterOrder: true,
      startingMasterIds: referenceSevenMasters,
      startingServantIds: fixedRoster,
    });
    expect(session.state.players.map(player => player.servantCardId).sort()).toEqual([...fixedRoster].sort());
    finishOpening(session);
    const owner = session.state.players.find(player => player.servantCardId === medea)!;
    const cards = session.state.cards.filter(card => card.ownerPlayerId === owner.id);
    const skillIds = ['1', '2', 'np'].map(id => `${medea}.skill.sc-medea-${id}`);
    expect(cards.filter(card => card.zone === 'skill').map(card => card.definitionId)).toEqual(expect.arrayContaining(skillIds));
    const deck = library.rules.decks[medea];
    expect(deck).toHaveLength(12);
    expect(cards.filter(card => ['hand', 'deck'].includes(card.zone)).map(card => card.definitionId).sort()).toEqual([...deck].sort());
    const restored = restoreMatchSession(session.serializeSession());
    expect(restored.state.players.find(player => player.id === owner.id)?.servantCardId).toBe(medea);
  });
  it.each([[1, 14], [4, 8], [7, 2], [8, 0]])('uses B114 Construction cost and printed power in round %i', (round, expectedCost) => {
    const session = createMatchSession({ startingMasterIds:referenceSevenMasters, preserveRosterOrder:true, startingServantIds: referenceSevenServants.map(id => id === 'servant.artoria-alt' ? medea : id) });
    const source = session.state.cards.find(card => card.definitionId === 'servant.medea.skill.sc-medea-2')!;
    session.state.round.roundNumber = round;
    expect(cardManaCost(session.state, source.instanceId)).toBe(expectedCost);
    expect(calculateCardPower(session.state, source.instanceId).value).toBe(2);
  });
});
