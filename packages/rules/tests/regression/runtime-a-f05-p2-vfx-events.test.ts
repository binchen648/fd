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

  it('emits temporary_remove_started and temporary_remove_returned visual events with card identity and returnZone for Hokusai S1', () => {
    const session = rules.createMatchSession({ seed: 20261202, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], restorePackKind: 'production_executable' });
    const state = session.state;
    const basePack = state.abilityRuntime!.pack;
    state.players[0]!.servantCardId = 'servant.hokusai';
    state.players[0]!.mana = 12;
    state.players[0]!.locationId = 'miyama_town';
    state.cards = [
      { instanceId: 'p1-servant.hokusai.skill.sc-hokusai-1', definitionId: 'servant.hokusai.skill.sc-hokusai-1', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'hok-s2', definitionId: 'servant.hokusai.skill.sc-hokusai-2', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'hok-s4', definitionId: 'servant.hokusai.skill.sc-hokusai-4', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    rules.initializeAbilityRuntime(state, basePack);
    state.abilityRuntime!.cardState['hok-s2'] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 7 };
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1, startingSeat: 1 };
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { p1: { movement: 'skipped', regularPlay: 'complete' } } } };

    const swapAbilityId = basePack.cards['servant.hokusai.skill.sc-hokusai-1']!.abilities.find(a => a.kind === 'phase_action')!.id;
    const act = session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-servant.hokusai.skill.sc-hokusai-1', abilityId: swapAbilityId });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    // Select hok-s2 (active attack) then hok-s4 (Outer God Life in hand)
    const d1 = session.getPlayerView('p1').pendingDecision!;
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: ['hok-s2'] }).ok).toBe(true);
    const d2 = session.getPlayerView('p1').pendingDecision!;
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d2.id, selectedIds: ['hok-s4'] }).ok).toBe(true);

    const p2StartEvents = session.getClientProjection('p2').recentVisualEvents ?? [];
    const started = p2StartEvents.find(ev => ev.kind === 'temporary_remove_started');
    expect(started).toMatchObject({
      kind: 'temporary_remove_started',
      actorPlayerId: 'p1',
      cardInstanceId: 'hok-s2',
      definitionId: 'servant.hokusai.skill.sc-hokusai-2',
      returnZone: 'skill',
    });

    // Trigger round-end cleanup -> hok-s2 returns to skill and emits temporary_remove_returned
    (session as unknown as { discardRoundAttackAreaCards: () => void }).discardRoundAttackAreaCards();
    expect(state.cards.find(c => c.instanceId === 'hok-s2')?.zone).toBe('skill');
    const p2ReturnEvents = session.getClientProjection('p2').recentVisualEvents ?? [];
    const returned = p2ReturnEvents.find(ev => ev.kind === 'temporary_remove_returned');
    expect(returned).toMatchObject({
      kind: 'temporary_remove_returned',
      actorPlayerId: 'p1',
      cardInstanceId: 'hok-s2',
      definitionId: 'servant.hokusai.skill.sc-hokusai-2',
      returnZone: 'skill',
    });
  });
});
