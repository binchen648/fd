import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { createMatchRoom, restoreMatchRoom } from '@fd/rules/match-room';
import { initializeActionTurns } from '@fd/rules';
import { dispatch, finishOpening, referenceSevenMasters, referenceSevenServants } from '../../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import { projectSevenAuthoringSessionFixture } from '../../state/seven-authoring-smoke-fixture';
import { V3SessionTable } from './V3SessionTable';

const temple = 'servant.ozymandias.skill.sc-ozymandias-1';

describe('field card owner projection', () => {
  it.each([1, 2])('withdraws the public Temple after real round-end elimination (owner seat %s)', (seat) => {
    const servants = [...referenceSevenServants] as string[];
    servants[seat - 1] = 'servant.ozymandias';
    const room = createMatchRoom({
      seed: 20261126, hostClientId: 'host', hostName: 'host',
      startingMasterIds: referenceSevenMasters, startingServantIds: servants, preserveRosterOrder: true,
    });
    for (let i = 1; i <= 7; i++) {
      const clientId = i === 1 ? 'host' : 'client-' + i;
      if (i !== 1) room.joinRoom({ clientId, displayName: clientId });
      room.selectSeat(clientId, i);
    }
    room.startMatch('host');
    const session = room.session!;
    finishOpening(session);
    const state = session.state;
    const actor = state.players.find(p => p.seat === seat)!;
    Object.assign(state.round, { activePhase: 'action', prioritySeat: seat, startingSeat: seat });
    state.eventPlacements = [];
    state.currentSituationModifiers = [];
    const runtime = state.abilityRuntime!;
    runtime.hostRequests = [];
    runtime.responseWindows = [];
    delete runtime.pendingDecision;
    for (const p of state.players) { p.locationId = p.id === actor.id ? 'shinto' : 'magic_workshop'; p.mana = 12; }
    initializeActionTurns(state);
    const source = state.cards.find(c => c.ownerPlayerId === actor.id && c.definitionId === temple)!;
    dispatch(session, actor.id, { type: 'skip_normal_move' });
    dispatch(session, actor.id, { type: 'activate_ability', cardInstanceId: source.instanceId, abilityId: temple + '.place-temple' });

    const verifyProjection = () => {
      const match = room.getProjection('host').match!;
      const card = match.view.cards.find(c => c.instanceId === source.instanceId);
      expect(card).toMatchObject({ ownerPlayerId: actor.id, controllerPlayerId: actor.id, zone: 'field', boardLocationId: 'shinto' });
      return match.view.players.find(p => p.id === actor.id);
    };
    expect(verifyProjection()?.eliminated).not.toBe(true);
    const adapter = { createRoom: () => room, restoreRoom: restoreMatchRoom, projectSessionFixture: projectSevenAuthoringSessionFixture };
    const table = () => <V3SessionTable sandboxMode sandboxAdapter={adapter} />;
    const first = render(table());
    const shinto = () => screen.getByRole('region', { name: /\u65b0\u90fd/ });
    expect(shinto()).toHaveTextContent('\u5149\u8f89\u5927\u590d\u5408\u795e\u6bbf');
    first.unmount();

    // Set only the bounded round-end prerequisites; use the production finalizer.
    Object.assign(session.state.round, { activePhase: 'round_end', roundNumber: 8 });
    for (const p of session.state.players) p.vp = p.id === actor.id ? 0 : 20 + p.seat;
    (session as unknown as { finalizeStandardRoundEnd(): void }).finalizeStandardRoundEnd();
    expect(session.state.abilityRuntime?.pendingDecision, 'round-end interaction must complete before elimination').toBeUndefined();
    expect(session.state.abilityRuntime?.responseWindows).toHaveLength(0);
    expect(session.state.abilityRuntime?.hostRequests).toHaveLength(0);
    expect(session.state.players.find(p => p.id === actor.id)?.status).toBe('eliminated');
    expect(verifyProjection()?.eliminated).toBe(true);
    render(table());
    expect(shinto()).not.toHaveTextContent('\u5149\u8f89\u5927\u590d\u5408\u795e\u6bbf');
  });
});
