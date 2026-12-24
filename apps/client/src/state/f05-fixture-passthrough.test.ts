import { afterKiritsuguSetup } from '../../../../packages/rules/src/__tests__/kiritsugu-fixture-opening';
import { describe, expect, it } from 'vitest';
import { createMatchSession } from '@fd/rules/match-session';
import { projectSevenAuthoringSessionFixture } from './seven-authoring-smoke-fixture';
import { projectRemoteRoomFixture } from './remote-room-fixture';

const LINEUP = [
  'servant.jeanne',
  'servant.achilles',
  'servant.ibaraki',
  'servant.billy',
  'servant.hokusai',
  'servant.ozymandias',
  'servant.suzuka',
] as const;

function makeRemoteProjection(session: ReturnType<typeof createMatchSession>, viewerId: string) {
  return {
    roomId: 'room-test',
    status: 'running' as const,
    hostClientId: 'c1',
    clients: [],
    viewer: { clientId: 'c1', role: 'player' as const, playerId: viewerId, isHost: true },
    seats: session.state.players.map((p) => ({
      seat: p.seat,
      playerId: p.id,
      controller: 'human' as const,
      clientId: `c${p.seat}`,
      displayName: `P${p.seat}`,
      connected: true,
      ready: true,
    })),
    match: session.projectToClientState(viewerId),
  };
}

function completeFormalOpening(session: ReturnType<typeof createMatchSession>) {
  afterKiritsuguSetup(session);
  for (let n=0; n<8; n++) {
    const d=session.state.abilityRuntime?.pendingDecision;
    if (d?.context.abilityId!=='goredolf.opening') return session;
    expect(d.controllerId).toBe('p5');
    const a=session.getPlayerView(d.controllerId).legalActions.find(a=>a.type==='choose_target' && a.decisionId===d.id);
    if(a?.type!=='choose_target'||a.candidates.length<a.min||a.max<a.min) throw new Error('No legal opening choice');
    expect(session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:a.candidates.slice(0,a.min)}).ok).toBe(true);
  }
  throw new Error('Opening did not complete');
}

describe('F05 P0/P1 client state fixture passthrough', () => {
  it('forwards persistent exposedIntelByPlayer & ownerKnownExposure in both local and remote fixtures after re-hiding', () => {
    const session = completeFormalOpening(createMatchSession({
      seed: 20261203,
      humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
      startingServantIds: [...LINEUP],
    }));
    const p1 = session.state.players[0]!;
    const p2 = session.state.players[1]!;
    const handCard = session.state.cards.find((c) => c.ownerPlayerId === p1.id && c.zone === 'hand')!;

    // Expose p1's hand card publicly in round 1, then re-hide it to owner_only
    session.state.abilityRuntime!.cardExposureLedger = [
      {
        instanceId: handCard.instanceId,
        definitionId: handCard.definitionId,
        ownerPlayerId: p1.id,
        scope: 'public',
        viewerIds: [],
        ownerNotified: true,
        firstExposedRound: 1,
      },
    ];
    handCard.visibility = { scope: 'owner_only', ownerPlayerId: p1.id };

    const localOwner = projectSevenAuthoringSessionFixture(session, p1.id);
    const localOpp = projectSevenAuthoringSessionFixture(session, p2.id);

    expect(localOwner.cards.find((c) => c.instanceId === handCard.instanceId)?.ownerKnownExposure).toBe('public_revealed');
    expect(localOwner.exposedIntelByPlayer?.[p1.id]?.some((e) => e.instanceId === handCard.instanceId && e.firstExposedRound === 1)).toBe(true);
    expect(localOpp.exposedIntelByPlayer?.[p1.id]?.some((e) => e.instanceId === handCard.instanceId && e.name)).toBe(true);

    // Verify remote room fixture parity
    const remoteOwner = projectRemoteRoomFixture(makeRemoteProjection(session, p1.id))!;
    const remoteOpp = projectRemoteRoomFixture(makeRemoteProjection(session, p2.id))!;
    expect(remoteOwner.cards.find((c) => c.instanceId === handCard.instanceId)?.ownerKnownExposure).toBe('public_revealed');
    expect(remoteOwner.exposedIntelByPlayer?.[p1.id]?.some((e) => e.instanceId === handCard.instanceId)).toBe(true);
    expect(remoteOpp.exposedIntelByPlayer?.[p1.id]?.some((e) => e.instanceId === handCard.instanceId)).toBe(true);
  });

  it('forwards playLifecycle, abilityUsageStates, abilityStates, playSummary, playDiagnostics, and tokens in local and remote fixtures', () => {
    const session = completeFormalOpening(createMatchSession({
      seed: 20261203,
      humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
      startingServantIds: [...LINEUP],
    }));
    const state = session.state;
    const jeanneSkill = state.cards.find((c) => c.definitionId === 'servant.jeanne.skill.sc-jeanne-1')!;
    const pid = jeanneSkill.ownerPlayerId;
    const abilityId = 'sc-jeanne-1.ruler-binding';

    // Mark per-game limit exhausted (3/3 uses)
    state.abilityRuntime!.abilityUsage[`${jeanneSkill.instanceId}:${abilityId}`] = 3;
    state.abilityRuntime!.rulerSealBindings.push({
      id: 'seal-test-1',
      issuerPlayerId: pid,
      boundPlayerId: state.players.find((p) => p.id !== pid)!.id,
      sourceCardId: jeanneSkill.instanceId,
      abilityId,
      grantedRound: 1,
      spent: false,
    });

    const fixture = projectSevenAuthoringSessionFixture(session, pid);
    const card = fixture.cards.find((c) => c.instanceId === jeanneSkill.instanceId)!;
    expect(card.abilityUsageStates).toContainEqual({ abilityId, state: 'exhausted_for_match' });
    expect(fixture.abilityStates?.some((a) => a.cardInstanceId === jeanneSkill.instanceId && a.usageState === 'exhausted_for_match')).toBe(true);
    expect(fixture.playSummary).toBeDefined();
    expect(fixture.playDiagnostics?.length).toBeGreaterThan(0);

    const boundPlayerId = state.abilityRuntime!.rulerSealBindings[0]!.boundPlayerId;
    const boundPlayer = fixture.players.find((p) => p.id === boundPlayerId)!;
    expect(boundPlayer.tokens?.some((t) => t.id === 'ruler.seal' && t.iconKey === 'ruler')).toBe(true);

    // Card-token target window targetPurpose passthrough (local & remote)
    const handCard = state.cards.find((c) => c.ownerPlayerId === pid && c.zone === 'hand')!;
    state.abilityRuntime!.pendingDecision = {
      id: 'dec-f05b-token',
      controllerId: pid,
      target: { id: 'target_card', type: 'card', count: { min: 1, max: 1 } },
      candidates: [handCard.instanceId],
      min: 1,
      max: 1,
      context: { controllerId: pid, sourceCardId: jeanneSkill.instanceId, abilityId, selections: {}, variables: {} },
      remainingEffects: [{ type: 'add_card_token', target: 'target_card', tokenId: 'mark' }],
    };
    const fixtureWithWindow = projectSevenAuthoringSessionFixture(session, pid);
    expect(fixtureWithWindow.interactionWindows?.find((w) => w.id === 'dec-f05b-token')?.targetPurpose).toBe('card_token_attachment');

    // Remote fixture passthrough check
    const remoteFixture = projectRemoteRoomFixture(makeRemoteProjection(session, pid))!;
    expect(remoteFixture.cards.find((c) => c.instanceId === jeanneSkill.instanceId)?.abilityUsageStates).toContainEqual({
      abilityId,
      state: 'exhausted_for_match',
    });
    expect(remoteFixture.playSummary).toBeDefined();
    expect(remoteFixture.players.find((p) => p.id === boundPlayerId)?.tokens?.some((t) => t.id === 'ruler.seal' && t.iconKey === 'ruler')).toBe(true);
    expect(remoteFixture.interactionWindows?.find((w) => w.id === 'dec-f05b-token')?.targetPurpose).toBe('card_token_attachment');
  });
});
