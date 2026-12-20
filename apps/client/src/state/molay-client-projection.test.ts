import { describe, expect, it } from 'vitest';
import { createMatchSession } from '../../../../packages/rules/src/match-session';
import { advanceAbilityPhase, processAbilityEvent } from '../../../../packages/rules/src/ability/interpreter';
import type { MatchRoomProjection } from '../../../../packages/rules/src/match-room';
import { referenceOpeningMasterIds } from '../test/reference-opening-masters';
import { afterKiritsuguSetup } from '../../../../packages/rules/src/__tests__/kiritsugu-fixture-opening';
import { projectRemoteRoomFixture } from './remote-room-fixture';

describe('servant.molay client projection (Gate B)', () => {
  it('exposes dynamic Foreigner class & female gender only after reveal, never before', () => {
    const humans = Array.from({ length: 7 }, (_, i) => `p${i + 1}`);
    const session = createMatchSession({
      seed: 20261220,
      startingMasterIds: [...referenceOpeningMasterIds],
      startingServantIds: [
        'servant.molay',
        'servant.orion',
        'servant.hassanser',
        'servant.leonidas',
        'servant.scathach',
        'servant.nobunaga',
        'servant.edison',
      ],
      humanPlayerIds: humans,
    });
    afterKiritsuguSetup(session);
    for (let i = 0; i < 12 && session.state.round.activePhase === 'round_start'; i++) {
      const w = session.state.abilityRuntime!.responseWindows[0];
      if (!w) break;
      expect(session.dispatchPlayerAction(w.controllerId, { type: 'decline_this_window', windowId: w.id }).ok).toBe(true);
    }
    const s = session.state;
    const molay = s.players.find((p) => p.servantCardId === 'servant.molay')!;
    const peer = s.players.find((p) => p.id !== molay.id)!;

    const projectRoom = (viewerId: string): MatchRoomProjection => ({
      roomId: 'room-molay-test',
      status: 'running',
      hostClientId: molay.id,
      clients: s.players.map((p) => ({
        id: p.id,
        displayName: `玩家 ${p.seat}`,
        role: p.id === molay.id ? ('host' as const) : ('player' as const),
        connected: true,
      })),
      viewer: { clientId: viewerId, playerId: viewerId, role: 'player', isHost: viewerId === molay.id },
      seats: s.players.map((p) => ({
        seat: p.seat,
        playerId: p.id,
        controller: 'human' as const,
        displayName: `玩家 ${p.seat}`,
        status: 'connected' as const,
        isHost: p.id === molay.id,
      })),
      match: session.projectToClientState(viewerId),
    });

    // Before reveal: peer must NOT see Molay's class or gender.
    const hiddenFixture = projectRemoteRoomFixture(projectRoom(peer.id))!;
    const hiddenMolay = hiddenFixture.players.find((p) => p.id === molay.id)!;
    expect(hiddenMolay.servantRevealed).toBe(false);
    expect(hiddenMolay.servantClass).toBeUndefined();
    expect(hiddenMolay.servantGender).toBeUndefined();

    // Activate sc-molay-2 via trusted battle loss as Foreigner.
    advanceAbilityPhase(s, 'action');
    const r = s.abilityRuntime!;
    r.usedAbilities[JSON.stringify(['molay-foreigner', molay.id])] = s.round.roundNumber;
    for (const p of s.players) p.locationId = p.id === molay.id || p.id === peer.id ? 'shinto' : 'miyama_town';
    const battlePhaseResolutionId = `battle-phase:${s.round.roundNumber}`;
    const battleId = `${battlePhaseResolutionId}:shinto`;
    const resultId = `${battleId}:result`;
    r.trustedBattleResultSnapshots = {
      ...(r.trustedBattleResultSnapshots ?? {}),
      [resultId]: {
        battlePhaseResolutionId,
        battleId,
        resultId,
        battlefieldId: 'shinto',
        battleParticipantIds: [molay.id, peer.id],
        winners: [peer.id],
        loserIds: [molay.id],
      },
    };
    processAbilityEvent(s, {
      id: `${resultId}:lose:${molay.id}`,
      type: 'after_controller_loses_battle',
      playerId: molay.id,
      locationId: 'shinto',
      battlefieldId: 'shinto',
      battlePhaseResolutionId,
      battleId,
      resultId,
      battleParticipantIds: [molay.id, peer.id],
    });

    // After reveal: peer sees Foreigner class, female gender, and female Foreigner token.
    const revealedFixture = projectRemoteRoomFixture(projectRoom(peer.id))!;
    const revealedMolay = revealedFixture.players.find((p) => p.id === molay.id)!;
    expect(revealedMolay.servantRevealed).toBe(true);
    expect(revealedMolay.servantClass).toBe('Foreigner');
    expect(revealedMolay.servantGender).toBe('female');
    expect(revealedMolay.tokens?.find((t) => t.id === 'mark.molay.foreigner')?.labelZh).toBe('女性降临者');
  });
});
