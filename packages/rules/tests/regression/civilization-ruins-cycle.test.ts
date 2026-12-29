import { describe, expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import {
  ALTERA,
  ALTERA_PLACEMENT,
  ALTERA_SWORD,
  ALTERA_TEAR,
  CIVILIZATION_RUIN_IDS,
  civilizationRuin,
  discardCivilizationRuinCard,
  drawCivilizationRuinCard,
  isCivilizationRuinBattlefield,
  markCivilizationRuinBattlefield,
} from '../../src/ability/altera-tear';
import { stepGameLoop } from '../../src/core/game-loop';
import { advanceAbilityPhase } from '../../src/ability/interpreter';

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
const MASTERS_WITH_OLGA = [
  'master.olga-marie',
  'master.bazett',
  'master.kayneth',
  'master.kiritsugu',
  'master.maiya',
  'master.gatou',
  'master.chaos',
];
const ALTERA_RUIN_SERVANTS = [
  'servant.altera',
  'servant.billy',
  'servant.medusa',
  'servant.tomoe',
  'servant.gilles',
  'servant.brynhildr',
  'servant.astolfo',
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

  it('flips multiple distinct Civilization Ruins cards during Climax situations (heavens_cup: 3 public, fate_night: hidden+public + Shinto reveal) and preserves restore provenance', () => {
    const drainOpening = (session: MatchSession) => {
      for (let i = 0; i < 60; i++) {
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
        expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
      }
    };
    const advanceToRound = (session: MatchSession, targetRound: number) => {
      for (let r = session.state.round.roundNumber + 1; r <= targetRound; r++) {
        advanceAbilityPhase(session.state, 'round_end', r - 1);
        drainOpening(session);
        (session as unknown as { discardRoundSituationAndEvents(): void }).discardRoundSituationAndEvents();
        (session as unknown as { startRound(round: number, s: typeof session.state): void }).startRound(r, session.state);
        drainOpening(session);
      }
    };
    const convertBattlefieldViaAlteraTear = (session: MatchSession, locationId: 'miyama_town' | 'shinto') => {
      drainOpening(session);
      const s = session.state;
      const r = s.abilityRuntime!;
      const sword = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === ALTERA_SWORD)!;
      const tear = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === ALTERA_TEAR)!;
      for (const p of s.players) p.locationId = p.id === 'p1' || p.id === 'p2' ? locationId : 'recon';
      sword.zone = 'attack_area';
      sword.visibility = { scope: 'public' };
      r.cardState[sword.instanceId] = { active: true, faceDown: false, playedRound: 1 };
      s.round.activePhase = 'battle';
      s.round.prioritySeat = s.players.find((p) => p.id === 'p1')!.seat;
      const placed = session.dispatchPlayerAction('p1', {
        type: 'activate_ability',
        cardInstanceId: sword.instanceId,
        abilityId: ALTERA_PLACEMENT,
      });
      expect(placed.ok, JSON.stringify(placed.rejection)).toBe(true);
      // Advance to Round 2 and trigger real Tear battle-start entry & settlement to install Civilization Ruin provenance
      advanceToRound(session, 2);
      for (const p of s.players) p.locationId = p.id === 'p1' || p.id === 'p2' ? locationId : 'recon';
      s.round.activePhase = 'action';
      advanceAbilityPhase(s, 'battle', 2);
      (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
      drainOpening(session);
      expect(s.cards.find((c) => c.instanceId === tear.instanceId)!.zone).toBe('removed_from_game');
      expect(isCivilizationRuinBattlefield(s, locationId)).toBe(true);
      return session;
    };

    // Case 1: Climax round 11 (situation.heavens_cup) schedules 3 public events at miyama_town
    const session = convertBattlefieldViaAlteraTear(
      new MatchSession({
        persistenceSecret: AUTH.persistenceSecret,
        persistenceScope: AUTH.persistenceScope,
        seed: 20261224,
        startingMasterIds: MASTERS,
        startingServantIds: ALTERA_RUIN_SERVANTS,
        humanPlayerIds: SEATS,
        preserveRosterOrder: true,
      }),
      'miyama_town',
    );
    const state = session.state;
    advanceToRound(session, 10);
    const eventDeckBefore = [...(state.eventDeck ?? [])];
    advanceToRound(session, 11);

    expect(state.currentSituationCardId).toBe('situation.heavens_cup');
    const miyamaRuins = state.eventPlacements.filter(p => p.locationId === 'miyama_town');
    expect(miyamaRuins).toHaveLength(3);
    expect(new Set(miyamaRuins.map(p => p.eventCardId)).size).toBe(3);
    expect(miyamaRuins.every(p => !!civilizationRuin(p.eventCardId) && p.visibility.scope === 'public' && p.victoryPoints === 4)).toBe(true);
    expect(state.eventDeck).toEqual(eventDeckBefore);

    session.logs = [];
    session.replay = [];
    session.replaySnapshots = [];
    session.battleHistory = [];
    const restoredHeavens = restoreMatchSession(session.serializeSession(), AUTH);
    expect(restoredHeavens.state.eventPlacements.filter(p => p.locationId === 'miyama_town')).toHaveLength(3);

    // Negative provenance guard: a forged ruin at an unconverted battlefield (shinto) must still be rejected
    const forgedSnapshot = session.serializeSession();
    forgedSnapshot.state.eventPlacements[0] = {
      ...forgedSnapshot.state.eventPlacements[0]!,
      locationId: 'shinto',
    };
    expect(() => restoreMatchSession(forgedSnapshot, AUTH)).toThrow();

    // Round-end cleanup discards all 3 ruins back into civilizationRuinDiscardPile without polluting eventDiscardPile
    const discardBefore = [...(state.eventDiscardPile ?? [])];
    (session as unknown as { discardRoundSituationAndEvents(): void }).discardRoundSituationAndEvents();
    expect(state.eventPlacements).toEqual([]);
    expect((state.eventDiscardPile ?? []).some(p => !!civilizationRuin(p.eventCardId))).toBe(false);
    expect((state.eventDiscardPile ?? []).length).toBe(discardBefore.length);

    // Case 2: Climax round 9 (situation.fate_night) schedules 1 hidden + 1 public at shinto (with Olga-Marie present)
    const session2 = convertBattlefieldViaAlteraTear(
      new MatchSession({
        persistenceSecret: AUTH.persistenceSecret,
        persistenceScope: AUTH.persistenceScope,
        seed: 20261224,
        startingMasterIds: MASTERS_WITH_OLGA,
        startingServantIds: ALTERA_RUIN_SERVANTS,
        humanPlayerIds: SEATS,
        preserveRosterOrder: true,
      }),
      'shinto',
    );
    const state2 = session2.state;
    advanceToRound(session2, 9);

    expect(state2.currentSituationCardId).toBe('situation.fate_night');
    const shintoRuins = state2.eventPlacements.filter(p => p.locationId === 'shinto');
    expect(shintoRuins).toHaveLength(2);
    expect(new Set(shintoRuins.map(p => p.eventCardId)).size).toBe(2);
    expect(shintoRuins.map(p => p.visibility.scope)).toEqual(['hidden_until_trigger', 'public']);
    session2.logs = [];
    session2.replay = [];
    session2.replaySnapshots = [];
    session2.battleHistory = [];
    const restoredFateBeforeReveal = restoreMatchSession(session2.serializeSession(), AUTH);
    expect(restoredFateBeforeReveal.state.eventPlacements.filter(p => p.locationId === 'shinto')).toHaveLength(2);

    // Action-phase Shinto reveal must flip the hidden ruin to public (preserving VP=4 & no battleModifiers) without opening Chaldeas
    state2.round.activePhase = 'action';
    (session2 as unknown as { finishActionReveal(): void }).finishActionReveal();
    expect(state2.abilityRuntime?.responseWindows).toHaveLength(0);
    const revealedShintoRuins = state2.eventPlacements.filter(p => p.locationId === 'shinto');
    expect(revealedShintoRuins).toHaveLength(2);
    expect(revealedShintoRuins.every(p => p.visibility.scope === 'public' && p.victoryPoints === 4 && p.battleModifiers === undefined)).toBe(true);
    session2.logs = [];
    session2.replay = [];
    session2.replaySnapshots = [];
    session2.battleHistory = [];
    const restoredFateAfterReveal = restoreMatchSession(session2.serializeSession(), AUTH);
    expect(restoredFateAfterReveal.state.eventPlacements.filter(p => p.locationId === 'shinto')).toHaveLength(2);
  });

  it('stepGameLoop flips multiple distinct Civilization Ruins cards when scheduledDraws has multiple draws for the same battlefield', () => {
    const session = createTestSession();
    const state = session.state;
    markCivilizationRuinBattlefield(state, 'miyama_town');
    (session as unknown as { discardRoundSituationAndEvents(): void }).discardRoundSituationAndEvents();
    const eventDeckBefore = [...(state.eventDeck ?? [])];
    state.round.activePhase = 'round_end';

    const { nextState } = stepGameLoop(state, {
      eventDraws: [
        { locationId: 'miyama_town', eventCardId: eventDeckBefore[0]! },
        { locationId: 'miyama_town', eventCardId: eventDeckBefore[1]! },
        { locationId: 'miyama_town', eventCardId: eventDeckBefore[2]! },
      ],
    });
    const miyamaRuins = nextState.eventPlacements.filter(p => p.locationId === 'miyama_town');
    expect(miyamaRuins).toHaveLength(3);
    expect(new Set(miyamaRuins.map(p => p.eventCardId)).size).toBe(3);
    expect(nextState.eventDeck).toEqual(eventDeckBefore);
  });
});
