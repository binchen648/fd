import { describe, expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import {
  CIVILIZATION_RUIN_IDS,
  civilizationRuin,
  discardCivilizationRuinCard,
  drawCivilizationRuinCard,
  isCivilizationRuinBattlefield,
  markCivilizationRuinBattlefield,
} from '../../src/ability/altera-tear';
import { stepGameLoop } from '../../src/core/game-loop';

const AUTH = {
  persistenceSecret: 'civilization-ruins-cycle-test',
  persistenceScope: 'civilization-ruins-cycle-test',
};
const SEATS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const SERVANTS = Object.entries(pack.rules.decks)
  .filter(([, deck]) => deck.length === 12)
  .slice(0, 7)
  .map(([id]) => id);
const MASTERS = [
  'master.shinji',
  'master.bazett',
  'master.kayneth',
  'master.kiritsugu',
  'master.maiya',
  'master.gatou',
  'master.chaos',
];

function createTestSession() {
  const session = new MatchSession({
    ...AUTH,
    seed: 20261224,
    startingMasterIds: MASTERS,
    startingServantIds: SERVANTS,
    humanPlayerIds: SEATS,
  });
  for (let i = 0; i < 40; i++) {
    const rt = session.state.abilityRuntime!;
    if (!rt.pendingDecision && rt.responseWindows.length === 0) break;
    const res = rt.pendingDecision
      ? session.dispatchPlayerAction(rt.pendingDecision.controllerId, {
          type: 'choose_target',
          decisionId: rt.pendingDecision.id,
          selectedIds: rt.pendingDecision.candidates.slice(0, rt.pendingDecision.min),
        })
      : session.dispatchPlayerAction(rt.responseWindows[0]!.controllerId, {
          type: 'decline_this_window',
          windowId: rt.responseWindows[0]!.id,
        });
    expect(res.ok).toBe(true);
  }
  return session;
}

describe('Civilization Ruins 3-card deck & discard cycle', () => {
  it('draws without replacement across the 3 ruin cards and reshuffles discard back when exhausted', () => {
    const session = createTestSession();
    const state = session.state;
    markCivilizationRuinBattlefield(state, 'shinto');
    expect(isCivilizationRuinBattlefield(state, 'shinto')).toBe(true);

    const firstThree: string[] = [];
    for (let round = 1; round <= 3; round++) {
      const drawn = drawCivilizationRuinCard(state);
      expect(drawn).toBeDefined();
      expect(CIVILIZATION_RUIN_IDS).toContain(drawn);
      firstThree.push(drawn!);
      discardCivilizationRuinCard(state, drawn!);
    }

    // All 3 distinct Civilization Ruin cards must be drawn once before reshuffling
    expect(new Set(firstThree).size).toBe(3);

    // 4th draw reshuffles the 3 discarded cards back into the deck and draws 1
    const fourth = drawCivilizationRuinCard(state);
    expect(fourth).toBeDefined();
    expect(CIVILIZATION_RUIN_IDS).toContain(fourth);

    const mode = (state as unknown as {
      modeState: { civilizationRuinDeck: string[]; civilizationRuinDiscardPile: string[] };
    }).modeState;
    expect(mode.civilizationRuinDeck).toHaveLength(2);
    expect(mode.civilizationRuinDiscardPile).toHaveLength(0);
  });

  it('cycles Civilization Ruins at round-end cleanup and round-start without touching the normal event deck', () => {
    const session = createTestSession();
    const state = session.state;
    markCivilizationRuinBattlefield(state, 'shinto');

    // Place an initial ruin on shinto (as settleCivilizationRuins would)
    const initialRuin = drawCivilizationRuinCard(state)!;
    state.eventPlacements = [
      {
        locationId: 'shinto',
        eventCardId: initialRuin,
        visibility: { scope: 'public' },
        victoryPoints: 4,
      },
    ];

    // Round-end cleanup moves the ruin to civilizationRuinDiscardPile, never normal eventDiscardPile
    (session as unknown as { discardRoundSituationAndEvents(): void }).discardRoundSituationAndEvents();
    expect(state.eventPlacements).toEqual([]);
    expect((state.eventDiscardPile ?? []).some(e => civilizationRuin(e.eventCardId))).toBe(false);
    expect((state.eventDeck ?? []).some(id => civilizationRuin(id))).toBe(false);

    // Round-start event draw on shinto draws a different ruin from the remaining 2 without touching eventDeck
    const eventDeckBefore = [...(state.eventDeck ?? [])];
    state.round.activePhase = 'round_end';
    const { nextState } = stepGameLoop(state, {
      eventDraws: [{ locationId: 'shinto', eventCardId: eventDeckBefore[0]! }],
    });
    const shintoPlacement = nextState.eventPlacements.find(p => p.locationId === 'shinto');
    expect(shintoPlacement).toBeDefined();
    expect(civilizationRuin(shintoPlacement!.eventCardId)).toBeDefined();
    expect(shintoPlacement!.eventCardId).not.toBe(initialRuin);
    expect(shintoPlacement!.victoryPoints).toBe(4);
    expect(nextState.eventDeck).toEqual(eventDeckBefore);
  });

  it('restores cleanly after Civilization Ruin cleanup and cycling', () => {
    const session = createTestSession();
    const state = session.state;
    markCivilizationRuinBattlefield(state, 'miyama_town');
    const first = drawCivilizationRuinCard(state)!;
    state.eventPlacements = [
      {
        locationId: 'miyama_town',
        eventCardId: first,
        visibility: { scope: 'public' },
        victoryPoints: 4,
      },
    ];
    (session as unknown as { discardRoundSituationAndEvents(): void }).discardRoundSituationAndEvents();

    const restored = restoreMatchSession(session.serializeSession(), AUTH);
    expect(restored.state.eventPlacements).toEqual([]);
    expect(isCivilizationRuinBattlefield(restored.state, 'miyama_town')).toBe(true);
  });
});
