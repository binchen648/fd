import { describe, expect, it } from 'vitest';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import {
  ALTERA,
  ALTERA_PLACEMENT,
  ALTERA_SWORD,
  ALTERA_TEAR,
  isCivilizationRuinBattlefield,
} from '../../src/ability/altera-tear';
import { GILLES_SEA_CARD } from '../../src/ability/loader';
import {
  deriveBattleParticipantsFromState,
  resolveBattlefield,
} from '../../src/core/combat-resolver';
import {
  createPostOpeningSession,
  humans,
  player,
  referenceSevenMasters,
  referenceSevenServants,
} from '../acceptance/seven-roster-test-helpers';

function createSessionWithServant(servantId: string) {
  const otherServants = referenceSevenServants.filter((s) => s !== servantId).slice(0, 6);
  const session = createPostOpeningSession({
    eventPoolId: 'event-set.moon_holy_grail',
    humanPlayerIds: humans,
    preserveRosterOrder: true,
    startingMasterIds: [...referenceSevenMasters],
    startingServantIds: [servantId, ...otherServants],
  });
  const s = session.state;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [], terrainAssignments: {} });
  for (const p of s.players) {
    p.locationId = p.id === 'p1' || p.id === 'p2' ? 'miyama_town' : 'recon';
  }
  return session;
}

function placeAlteraTearAtMiyama(session: ReturnType<typeof createSessionWithServant>) {
  const s = session.state;
  const r = s.abilityRuntime!;
  const sword = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === ALTERA_SWORD)!;
  const tear = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === ALTERA_TEAR)!;
  expect(sword).toBeDefined();
  expect(tear).toBeDefined();

  // Put Altera's Sword active in attack_area and advance to Round 1 battle phase to place Tear
  sword.zone = 'attack_area';
  sword.visibility = { scope: 'public' };
  r.cardState[sword.instanceId] = { active: true, faceDown: false, playedRound: 1 };
  s.round.activePhase = 'battle';
  s.round.prioritySeat = player(session, 'p1').seat;

  const placed = session.dispatchPlayerAction('p1', {
    type: 'activate_ability',
    cardInstanceId: sword.instanceId,
    abilityId: ALTERA_PLACEMENT,
  });
  expect(placed.ok, JSON.stringify(placed.rejection)).toBe(true);

  const placedState = session.state;
  const placedTear = placedState.cards.find((c) => c.instanceId === tear.instanceId)!;
  expect(placedTear.zone).toBe('field');
  expect(placedState.abilityRuntime!.cardState[placedTear.instanceId]).toMatchObject({
    active: true,
    faceDown: false,
    playedRound: 1,
    boardLocationId: 'miyama_town',
  });
  return { swordId: sword.instanceId, tearId: tear.instanceId };
}

describe('Field-zone attack eligibility & Altera Tear battle-start entry', () => {
  it('does not count Altera Tear (+15) in the round it is placed at miyama_town', () => {
    const session = createSessionWithServant(ALTERA);
    const { swordId } = placeAlteraTearAtMiyama(session);
    const s = session.state;
    // Remove Sword from attack_area so only Tear remains in field
    s.cards.find((c) => c.instanceId === swordId)!.zone = 'skill';
    s.abilityRuntime!.cardState[swordId]!.active = false;

    const participants = deriveBattleParticipantsFromState(s, 'miyama_town');
    const p1 = participants.find((p) => p.playerId === 'p1')!;
    expect(p1.totalPower).toBe(0);
    expect(p1.attackCards ?? []).toHaveLength(0);

    const resolved = resolveBattlefield(s, { battlefieldId: 'miyama_town' });
    const breakdown = resolved.nextState.battleResults.at(-1)!.participantBreakdowns.find((p) => p.playerId === 'p1')!;
    expect(breakdown.effectivePower).toBe(0);
  });

  it('does not count Altera Tear (+15) when Altera fights at shinto next round while Tear stays in miyama_town', () => {
    const session = createSessionWithServant(ALTERA);
    const { swordId, tearId } = placeAlteraTearAtMiyama(session);
    const s = session.state;
    s.cards.find((c) => c.instanceId === swordId)!.zone = 'skill';
    s.abilityRuntime!.cardState[swordId]!.active = false;

    // Next round: Altera and p2 fight at shinto, Tear remains in miyama_town
    s.round.roundNumber = 2;
    s.round.activePhase = 'action';
    player(session, 'p1').locationId = 'shinto';
    player(session, 'p2').locationId = 'shinto';
    // Give p2 a basic strength attack at shinto so p2 should win if Altera has 0 power
    s.cards.push({
      instanceId: 'p2-shinto-basic',
      definitionId: 'basic.strength.2',
      ownerPlayerId: 'p2',
      controllerPlayerId: 'p2',
      zone: 'attack_area',
      visibility: { scope: 'public' },
    });
    s.abilityRuntime!.cardState['p2-shinto-basic'] = { active: true, faceDown: false, playedRound: 2 };

    advanceAbilityPhase(s, 'battle', 2);
    expect(s.cards.find((c) => c.instanceId === tearId)!.zone).toBe('field');

    const participants = deriveBattleParticipantsFromState(s, 'shinto');
    const p1 = participants.find((p) => p.playerId === 'p1')!;
    expect(p1.totalPower).toBe(0);

    const resolved = resolveBattlefield(s, { battlefieldId: 'shinto' });
    const battle = resolved.nextState.battleResults.at(-1)!;
    expect(battle.participantBreakdowns.find((p) => p.playerId === 'p1')!.effectivePower).toBe(0);
    expect(battle.winnerPlayerId).toBe('p2');
  });

  it('moves Altera Tear into attack_area at battle phase start at miyama_town, then removes it and installs a Civilization Ruin after battle', () => {
    const session = createSessionWithServant(ALTERA);
    const { swordId, tearId } = placeAlteraTearAtMiyama(session);
    const s = session.state;
    s.cards.find((c) => c.instanceId === swordId)!.zone = 'skill';
    s.abilityRuntime!.cardState[swordId]!.active = false;

    // Round 2: Altera and p2 both at miyama_town; advance from action -> battle
    s.round.roundNumber = 2;
    s.round.activePhase = 'action';
    player(session, 'p1').locationId = 'miyama_town';
    player(session, 'p2').locationId = 'miyama_town';

    advanceAbilityPhase(s, 'battle', 2);

    // Tear MUST enter attack_area right at battle phase start (before resolveBattlefield)
    const tearAfterBattleStart = s.cards.find((c) => c.instanceId === tearId)!;
    expect(tearAfterBattleStart.zone).toBe('attack_area');
    expect(s.abilityRuntime!.revealedServants).toContain('p1');
    expect(
      s.abilityRuntime!.events.filter(
        (e) => e.type === 'altera_orbital_strike_entered' && e.cardInstanceId === tearId && e.details?.round === '2',
      ),
    ).toHaveLength(1);

    const participants = deriveBattleParticipantsFromState(s, 'miyama_town');
    expect(participants.find((p) => p.playerId === 'p1')!.totalPower).toBe(15);

    // Resolve battlefield through real MatchSession battle-phase settlement -> Tear removed_from_game & Civilization Ruin installed
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    for (let i = 0; i < 20; i++) {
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
    const settledState = session.state;
    expect(settledState.cards.find((c) => c.instanceId === tearId)!.zone).toBe('removed_from_game');
    expect(isCivilizationRuinBattlefield(settledState, 'miyama_town')).toBe(true);
    expect(
      settledState.abilityRuntime!.events.filter(
        (e) => e.type === 'altera_orbital_strike_entered' && e.cardInstanceId === tearId && e.details?.round === '2',
      ),
    ).toHaveLength(1);
    expect(
      settledState.abilityRuntime!.events.some(
        (e) => e.type === 'altera_civilization_ruin_installed' && e.details?.locationId === 'miyama_town',
      ),
    ).toBe(true);
    const rows=session.projectToClientState('spectator:journal').logs
      .filter(log=>log.type==='public_board_change').flatMap(log=>log.payload?.tableJournal as Array<Record<string,unknown>>??[]);
    expect(rows.filter(row=>row.change==='event_placed')).toEqual([
      expect.objectContaining({kind:'public_board_change',actor:'p1',change:'event_placed',locationId:'miyama_town',
        eventName:expect.any(String)})
    ]);
    for(const viewer of ['p1','p2']) expect(session.projectToClientState(viewer).logs
      .filter(log=>log.type==='public_board_change').flatMap(log=>log.payload?.tableJournal as unknown[]??[])).toEqual(rows);
  });

  it('does not count Gilles Prelati Spellbook (+8) when Gilles leaves its anchored battlefield and it returns to field zone', () => {
    const session = createSessionWithServant('servant.gilles');
    const s = session.state;
    const r = s.abilityRuntime!;
    const np = s.cards.find((c) => c.ownerPlayerId === 'p1' && c.definitionId === GILLES_SEA_CARD)!;
    expect(np).toBeDefined();

    // Anchor Prelati's Spellbook at miyama_town while Gilles is at miyama_town -> in attack_area (+8)
    np.zone = 'attack_area';
    np.visibility = { scope: 'public' };
    r.cardState[np.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: 1,
      boardLocationId: 'miyama_town',
    };
    expect(deriveBattleParticipantsFromState(s, 'miyama_town').find((p) => p.playerId === 'p1')!.totalPower).toBe(8);

    // Gilles moves away to shinto -> syncGillesSeaAnchors (via advanceAbilityPhase) returns NP to field zone
    player(session, 'p1').locationId = 'shinto';
    player(session, 'p2').locationId = 'shinto';
    s.round.activePhase = 'action';
    advanceAbilityPhase(s, 'battle', 1);

    expect(s.cards.find((c) => c.instanceId === np.instanceId)!.zone).toBe('field');
    const shintoP1 = deriveBattleParticipantsFromState(s, 'shinto').find((p) => p.playerId === 'p1')!;
    expect(shintoP1.totalPower).toBe(0);
    const resolved = resolveBattlefield(s, { battlefieldId: 'shinto' });
    expect(
      resolved.nextState.battleResults.at(-1)!.participantBreakdowns.find((p) => p.playerId === 'p1')!.effectivePower,
    ).toBe(0);

    // Gilles returns to miyama_town -> syncGillesSeaAnchors moves NP back to attack_area (+8)
    player(session, 'p1').locationId = 'miyama_town';
    player(session, 'p2').locationId = 'miyama_town';
    s.round.activePhase = 'action';
    advanceAbilityPhase(s, 'battle', 2);
    expect(s.cards.find((c) => c.instanceId === np.instanceId)!.zone).toBe('attack_area');
    expect(deriveBattleParticipantsFromState(s, 'miyama_town').find((p) => p.playerId === 'p1')!.totalPower).toBe(8);
  });
});
