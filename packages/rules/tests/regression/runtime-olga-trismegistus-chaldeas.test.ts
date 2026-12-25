import { describe, expect, it } from 'vitest';
import { createMatchRoom } from '../../src/match-room';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, processAbilityEvent } from '../../src/ability/interpreter';
import { projectCurrentPlayerPowers, resolveBattlefield } from '../../src/core/combat-resolver';
import { afterRoomKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { finishOpening, humans, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

const OLGA = 'master.olga-marie';
const TRISMEGISTUS = 'master.olga-marie.skill.trismegistus-grief';

describe('Olga-Marie Trismegistus Soul Drag & Chaldeas climax peek', () => {
  it('installs Soul Drag totalPower bonus automatically on real delayed activation without manual while_active dispatch', () => {
    const session = createMatchSession({
      seed: 20260907,
      preserveRosterOrder: true,
      startingMasterIds: referenceSevenMasters,
      humanPlayerIds: [...humans],
    });
    finishOpening(session);
    const state = session.state;
    const olga = state.players.find(p => p.masterCardId === OLGA)!;
    const opponent = state.players.find(p => p.id !== olga.id)!;
    const grief = state.cards.find(c => c.ownerPlayerId === olga.id && c.definitionId === TRISMEGISTUS)!;
    expect(grief.zone).toBe('skill');

    // Simulate Olga's first battle loss in Round 3.
    advanceAbilityPhase(state, 'battle', 3);
    olga.locationId = 'miyama_town';
    opponent.locationId = 'miyama_town';
    processAbilityEvent(state, {
      id: 'olga-first-loss-r3',
      type: 'after_controller_first_loses_battle',
      playerId: olga.id,
      battlefieldId: 'miyama_town',
      lossOrdinal: 1,
    });

    // At round_end of Round 3, delayed activation activates Trismegistus Grief into field.
    advanceAbilityPhase(state, 'round_end', 3);
    const activatedGrief = state.cards.find(c => c.ownerPlayerId === olga.id && c.definitionId === TRISMEGISTUS)!;
    expect(activatedGrief.zone).toBe('field');
    expect(state.abilityRuntime?.cardState[activatedGrief.instanceId]).toMatchObject({
      active: true,
      faceDown: false,
      playedRound: 3,
    });

    // Advance to Round 4 battle without any synthetic while_active event.
    advanceAbilityPhase(state, 'battle', 4);
    const olgaR4 = state.players.find(p => p.id === olga.id)!;
    const oppR4 = state.players.find(p => p.id === opponent.id)!;
    olgaR4.locationId = 'miyama_town';
    oppR4.locationId = 'miyama_town';
    const expectedBonus = Math.ceil(3 / 2); // 2

    // Ongoing effect must be live and applied in both power projection and real combat resolution.
    const soulDragOngoing = state.abilityRuntime!.ongoingEffects.filter(
      o => o.sourceCardId === activatedGrief.instanceId && o.abilityId === 'trismegistus.soul-drag',
    );
    expect(soulDragOngoing).toHaveLength(1);
    expect(soulDragOngoing[0]!.ruleModifiers[0]?.definition.value).toBe(expectedBonus);

    const projected = projectCurrentPlayerPowers(state, [olga.id])[olga.id]!;
    expect(projected).toBe(expectedBonus);

    const combat = resolveBattlefield(state, {
      battlefieldId: 'miyama_town',
      participants: [
        { playerId: olga.id, totalPower: 5 },
        { playerId: opponent.id, totalPower: 6 },
      ],
    });
    const result = combat.nextState.battleResults.at(-1)!;
    expect(result.winnerPlayerIds).toEqual([olga.id]);
    const olgaBreakdown = result.participantBreakdowns?.find(p => p.playerId === olga.id);
    expect(olgaBreakdown?.effectivePower).toBe(5 + expectedBonus);

    // Survives serialize/restore intact without duplicating.
    const restored = restoreMatchSession(session.serializeSession());
    expect(projectCurrentPlayerPowers(restored.state, [olga.id])[olga.id]).toBe(expectedBonus);
  });

  it('hides event_deck and situation_deck bottomCard from Chaldeas holder during climax rounds (R9-R11)', () => {
    const room = createMatchRoom({
      roomId: 'chaldeas-climax-privacy',
      seed: 20260907,
      startingMasterIds: referenceSevenMasters,
      hostClientId: 'host',
    });
    const seats = humans.map((id, index) => {
      const client = room.joinRoom({ clientId: `client-${id}`, displayName: id });
      room.selectSeat(client.id, index + 1);
      return client;
    });
    room.startMatch('host');
    afterRoomKiritsuguSetup(room);
    const session = room.session!;
    const owner = session.state.players.find(p => p.masterCardId === OLGA)!;
    const ownerClient = seats[owner.seat - 1]!;

    // Non-climax round (R1): holder can peek both deck bottoms.
    const r1Match = room.getProjection(ownerClient.id).match!;
    expect(r1Match.zones.find(z => z.id === 'event_deck')?.bottomCard?.id).toBeTruthy();
    expect(r1Match.zones.find(z => z.id === 'situation_deck')?.bottomCard?.id).toBeTruthy();

    // Climax rounds (R9, R10, R11): holder must NOT see event_deck or situation_deck bottomCard.
    for (const roundNumber of [9, 10, 11]) {
      session.state.round.roundNumber = roundNumber;
      const climaxMatch = room.getProjection(ownerClient.id).match!;
      const eventZone = climaxMatch.zones.find(z => z.id === 'event_deck')!;
      const situationZone = climaxMatch.zones.find(z => z.id === 'situation_deck')!;
      expect(eventZone).not.toHaveProperty('bottomCard');
      expect(situationZone).not.toHaveProperty('bottomCard');
    }

    // Even if a climax situation is active on an earlier round number, peek is blocked.
    session.state.round.roundNumber = 8;
    session.state.currentSituationCardId = 'situation.fate_night';
    const climaxSitMatch = room.getProjection(ownerClient.id).match!;
    expect(climaxSitMatch.zones.find(z => z.id === 'event_deck')!).not.toHaveProperty('bottomCard');
    expect(climaxSitMatch.zones.find(z => z.id === 'situation_deck')!).not.toHaveProperty('bottomCard');
  });
});
