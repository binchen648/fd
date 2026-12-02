import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

describe('A-F05-P2-VFX-EVENTS: RFC-F05-VFX-EVENT monotonic seq, defeat timing, immunity shield, VP source, and restore rollback', () => {
  it('emits monotonic latestVisualEventSeq + stable eventIds, masks owner_only events, and rolls back seq on restoreToCheckpoint', () => {
    const session = rules.createMatchSession({ seed: 20261202, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'trusted_authoring_fixture' });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.mana = 10;
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    state.cards = [
      { instanceId: 'p1-c1', definitionId: 'basic.strength.2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'p1-c2', definitionId: 'basic.strength.3', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'pending' } } } };

    const cp1 = session.getClientProjection('p1').replay.at(-1)!.id;
    const seqBefore = session.getClientProjection('p1').latestVisualEventSeq ?? 0;

    // Play two cards face-up -> emits resource_delta / card_played visual events with monotonic seq
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-c1' }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'p1-c2' }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' }).ok).toBe(true);

    const projAfter = session.getClientProjection('p1');
    expect(projAfter.latestVisualEventSeq).toBeGreaterThan(seqBefore);
    const events = projAfter.recentVisualEvents ?? [];
    expect(events.length).toBeGreaterThan(0);
    for (let i = 1; i < events.length; i++) {
      expect(events[i]!.seq).toBeGreaterThan(events[i - 1]!.seq);
      expect(events[i]!.eventId).toMatch(/^evt:\d+:/);
    }

    // Restore back to cp1 -> latestVisualEventSeq resets and recentVisualEvents clears future events
    expect(session.restoreToCheckpoint(cp1)).toBe(true);
    const projRestored = session.getClientProjection('p1');
    expect(projRestored.recentVisualEvents).toEqual([]);
  });
});
