import { describe, expect, it } from 'vitest';
import { createMatchSession } from '../../../../packages/rules/src/match-session';
import type { MatchRoomProjection } from '../../../../packages/rules/src/match-room';
import { referenceOpeningMasterIds } from '../test/reference-opening-masters';
import { afterKiritsuguSetup } from '../../../../packages/rules/src/__tests__/kiritsugu-fixture-opening';
import { projectRemoteRoomFixture } from './remote-room-fixture';

describe('revealed servant starting deck composition (Gate B)', () => {
  it('hides starting deck composition before true-name reveal and shows Chinese labels after reveal', () => {
    const humans = Array.from({ length: 7 }, (_, i) => `p${i + 1}`);
    const session = createMatchSession({
      seed: 20261221,
      startingMasterIds: [...referenceOpeningMasterIds],
      startingServantIds: [
        'servant.nursery',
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
    const s = session.state;
    const nursery = s.players.find((p) => p.servantCardId === 'servant.nursery')!;
    const peer = s.players.find((p) => p.id !== nursery.id)!;

    const projectRoom = (viewerId: string): MatchRoomProjection => ({
      roomId: 'room-nursery-deck',
      status: 'running',
      hostClientId: nursery.id,
      clients: s.players.map((p) => ({
        id: p.id,
        displayName: `玩家 ${p.seat}`,
        role: p.id === nursery.id ? ('host' as const) : ('player' as const),
        connected: true,
      })),
      viewer: { clientId: viewerId, playerId: viewerId, role: 'player', isHost: viewerId === nursery.id },
      seats: s.players.map((p) => ({
        seat: p.seat,
        playerId: p.id,
        controller: 'human' as const,
        displayName: `玩家 ${p.seat}`,
        status: 'connected' as const,
        isHost: p.id === nursery.id,
      })),
      match: session.projectToClientState(viewerId),
    });

    // Before reveal: peer cannot see Nursery's starting deck composition.
    const hiddenFixture = projectRemoteRoomFixture(projectRoom(peer.id))!;
    const hiddenNursery = hiddenFixture.players.find((p) => p.id === nursery.id)!;
    expect(hiddenNursery.servantRevealed).toBe(false);
    expect(hiddenNursery.servantStartingDeck).toBeUndefined();

    // After reveal: peer sees Nursery's 12-card starting deck in Chinese labels (no raw IDs).
    s.abilityRuntime!.revealedServants.push(nursery.id);
    const revealedFixture = projectRemoteRoomFixture(projectRoom(peer.id))!;
    const revealedNursery = revealedFixture.players.find((p) => p.id === nursery.id)!;
    expect(revealedNursery.servantRevealed).toBe(true);
    expect(revealedNursery.servantStartingDeck).toBeDefined();
    const total = revealedNursery.servantStartingDeck!.reduce((sum, entry) => sum + entry.count, 0);
    expect(total).toBe(12);
    for (const entry of revealedNursery.servantStartingDeck!) {
      expect(entry.labelZh).not.toMatch(/^(card\.|basic\.)/);
    }
    expect(revealedNursery.servantStartingDeck!.some((e) => e.labelZh === '力量攻击2' && e.count === 2)).toBe(true);
    expect(revealedNursery.servantStartingDeck!.some((e) => e.labelZh === '幸运' && e.count === 1)).toBe(true);
  });
});
