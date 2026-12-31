import { describe, expect, it } from 'vitest';
import { createMatchSession } from '../../../../packages/rules/src/match-session';
import type { MatchRoomProjection } from '../../../../packages/rules/src/match-room';
import { advanceAbilityPhase, initializeActionTurns } from '../../../../packages/rules/src/ability/interpreter';
import { ARASH_STELLA } from '../../../../packages/rules/src/ability/arash-stella';
import { finishOpening, humans } from '../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import { projectRemoteRoomFixture } from './remote-room-fixture';

describe('servant.arash post-death client projection', () => {
  it('clears active servant display to 从者已退场 across remote-room projections after Stella death', () => {
    const session = createMatchSession({
      seed: 20261261,
      preserveRosterOrder: true,
      startingMasterIds: ['master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
      startingServantIds: ['servant.arash', 'servant.billy', 'servant.medusa', 'servant.tomoe', 'servant.gilles', 'servant.brynhildr', 'servant.astolfo'],
      humanPlayerIds: humans,
    });
    finishOpening(session);
    const s = session.state;
    const r = s.abilityRuntime!;
    r.responseWindows = [];
    r.hostRequests = [];
    delete r.pendingDecision;
    delete r.pendingBattleStart;
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    delete s.currentSituationCardId;
    const mode = (s as unknown as { modeState?: Record<string, unknown> }).modeState;
    if (mode) {
      delete mode.roundOpening;
      delete mode.matchReveal;
      delete mode.preparationUpkeepRound;
      delete mode.actionTurns;
      mode.cardPlayForbids = [];
      mode.closedLocations = [];
    }

    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) {
      p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';
    }
    const s3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARASH_STELLA)!;
    const handCard = s.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;
    expect(handCard).toBeDefined();
    p1.mana = 10;
    advanceAbilityPhase(s, 'action', s.round.roundNumber);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s3.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: handCard.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const play = session.dispatchPlayerAction(p1.id, cmd);
      expect(play.ok, JSON.stringify({ cmd, rejection: play.rejection })).toBe(true);
    }
    for (let i = 0; i < 12; i++) {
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

    const projectRoom = (viewerId: string): MatchRoomProjection => ({
      roomId: 'room-arash-death-test',
      status: 'running',
      hostClientId: p1.id,
      clients: session.state.players.map(p => ({
        id: p.id,
        displayName: `玩家 ${p.seat}`,
        role: p.id === p1.id ? ('host' as const) : ('player' as const),
        connected: true,
      })),
      viewer: { clientId: viewerId, playerId: viewerId, role: 'player', isHost: viewerId === p1.id },
      seats: session.state.players.map(p => ({
        seat: p.seat,
        playerId: p.id,
        controller: 'human' as const,
        displayName: `玩家 ${p.seat}`,
        status: 'connected' as const,
        isHost: p.id === p1.id,
      })),
      match: session.projectToClientState(viewerId),
    });

    // Before battle ends: Stella revealed Arash to peer
    const beforePeer = projectRemoteRoomFixture(projectRoom(p2.id))!.players.find(p => p.id === p1.id)!;
    expect(beforePeer.servantRevealed).toBe(true);
    expect(beforePeer.servantName).toBe('阿拉什');
    expect(beforePeer.servantDead).toBeUndefined();

    // Settle battle -> Arash dies after Stella
    session.state.round.activePhase = 'battle';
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

    // After death: self, peer, and spectator remote-room projections all show 从者已退场 with no active servant image/class
    const selfFixture = projectRemoteRoomFixture(projectRoom(p1.id))!;
    expect(selfFixture.self.servantName).toBe('从者已退场');
    const spectatorRoom: MatchRoomProjection = {
      ...projectRoom(p2.id),
      viewer: { clientId: 'spectator:arash', role: 'spectator', isHost: false },
      match: session.projectToClientState('spectator:arash'),
    };
    for (const fixture of [selfFixture, projectRemoteRoomFixture(projectRoom(p2.id))!, projectRemoteRoomFixture(spectatorRoom)!]) {
      const arashRow = fixture.players.find(p => p.id === p1.id)!;
      expect(arashRow.servantDead).toBe(true);
      expect(arashRow.servantRevealed).toBe(false);
      expect(arashRow.servantName).toBe('从者已退场');
      expect(arashRow.servantImageUrl).toBeUndefined();
      expect(arashRow.servantClass).toBeUndefined();
    }
  });
});
