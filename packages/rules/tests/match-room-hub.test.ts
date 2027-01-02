import { referenceSevenMasters, referenceSevenServants } from './acceptance/seven-roster-test-helpers';
import { describe, expect, it, vi } from 'vitest';
import * as persistenceAuthority from '../src/ability/opponent-close-to-one-authority';

import { createMatchRoomHub } from '../src/match-room-hub';
import { advanceAbilityPhase, isPresenceConcealmentAssassinationSemantic } from '../src/ability/interpreter';
import { isRulerSealUseSemantic } from '../src/ability/ruler-seal';

function realUnrelatedAbility(snapshot: any) {
  const state = snapshot.session.state;
  const pack = state.abilityRuntime.pack;
  for (const card of state.cards) {
    const definition = pack.cards[card.definitionId];
    for (const ability of definition?.abilities ?? []) {
      if (!isPresenceConcealmentAssassinationSemantic(ability) && !isRulerSealUseSemantic(ability)) {
        return { card, ability };
      }
    }
  }
  throw new Error('Expected a real unrelated production ability fixture');
}

describe('MatchRoomHub local multiplayer transport layer', () => {
  it('rejects invalid or duplicate room creation before revoking trust or changing the running room', () => {
    const hub = createMatchRoomHub();
    const roomId = hub.createRoom({ hostClientId: 'host' }).roomId;
    hub.selectSeat(roomId, 'host', 1);
    hub.startMatch(roomId, 'host');
    const room = hub.getRoom(roomId);
    const session = room.session;
    const before = structuredClone(room.serializeRoom());
    const version = hub.version(roomId);
    const projection = structuredClone(hub.project(roomId, 'host'));
    const scope = room.getPersistenceContext().persistenceScope;
    const token = room.getIssuedCredential('host');
    const revoke = vi.spyOn(persistenceAuthority, 'revokeOpponentCloseToOnePersistenceTrust');
    try {
      for (const roomId of [undefined, 'fd-room-20260904', '', '   ', null, 42, {}, []]) {
        expect(() => hub.createRoom({ roomId, hostClientId: 'replacement-host' } as any)).toThrow(/Room already exists|Invalid room id/);
        expect(hub.getRoom(before.roomId)).toBe(room);
        expect(room.session).toBe(session);
        expect(room.serializeRoom()).toEqual(before);
        expect(hub.version(before.roomId)).toBe(version);
        expect(hub.project(before.roomId, 'host')).toEqual(projection);
        expect(room.getIssuedCredential('host')).toBe(token);
        expect(persistenceAuthority.resolveOpponentCloseToOnePersistenceScope(before.roomId)).toBe(scope);
        expect(revoke).not.toHaveBeenCalled();
      }
    } finally {
      revoke.mockRestore();
    }
  });
  it('rejects missing, invalid and stale revisions for both mutation commands without any side effects', () => {
    const hub = createMatchRoomHub();
    const roomId = hub.createRoom({ roomId: 'required-revision', hostClientId: 'host', seed:20260904,preserveRosterOrder:true,startingMasterIds:['master.kuzuki','master.irisviel','master.ryuunosuke','master.tokiomi','master.shishigou','master.leonardo','master.rin'],startingServantIds:['servant.carmilla','servant.meltryllis','servant.gawain','servant.hijikata','servant.donquixote','servant.passionlip','servant.romulus'] }).roomId;
    hub.selectSeat(roomId, 'host', 1);
    hub.startMatch(roomId, 'host');
    const room = hub.getRoom(roomId);
    const revision = room.session!.state.abilityRuntime!.revision;
    const before = structuredClone(room.serializeRoom());
    const projection = structuredClone(hub.project(roomId, 'host'));
    const version = hub.version(roomId);
    for (const value of [undefined, null, '2', NaN, Infinity, -1, 0.5, Number.MAX_SAFE_INTEGER + 1, revision - 1]) {
      for (const mutation of [
        () => hub.endTurn(roomId, 'host', value as number),
        () => hub.dispatchCommand(roomId, 'host', { type: 'activate_ability', cardInstanceId: 'forged', abilityId: 'forged' }, value as number),
      ]) {
        expect(mutation).toThrow(/expected_revision|Stale command revision/);
        expect(room.serializeRoom()).toEqual(before);
        expect(hub.project(roomId, 'host')).toEqual(projection);
        expect(hub.version(roomId)).toBe(version);
      }
    }
    expect(hub.endTurn(roomId, 'host', revision).result.ok).toBe(true);
    expect(hub.version(roomId)).toBe(version + 1);
  });
  it('manages a room through create, join, seat, start, project, disconnect, reconnect, and restore', () => {
    const hub = createMatchRoomHub();
    const hostProjection = hub.createRoom({ seed: 20260905, hostClientId: 'host-a' });
    const roomId = hostProjection.roomId;
    hub.joinRoom(roomId, { clientId: 'alice', displayName: 'Alice' });
    const aliceToken = hub.getRoom(roomId).getIssuedCredential('alice');
    hub.joinRoom(roomId, { clientId: 'bob', displayName: 'Bob' });
    hub.selectSeat(roomId, 'alice', 1);
    hub.selectSeat(roomId, 'bob', 2);
    hub.startMatch(roomId, 'host-a');

    expect(hub.project(roomId, 'alice').viewer.playerId).toBe('p1');
    expect(hub.project(roomId, 'bob').viewer.playerId).toBe('p2');
    expect(hub.version(roomId)).toBeGreaterThanOrEqual(5);

    hub.disconnect(roomId, 'alice');
    expect(hub.project(roomId, 'alice').clients.find((client) => client.id === 'alice')?.connected).toBe(false);
    hub.reconnect(roomId, aliceToken);
    expect(hub.project(roomId, 'alice').clients.find((client) => client.id === 'alice')?.connected).toBe(true);

    const snapshot = hub.serialize();
    const restoredHub = createMatchRoomHub();
    restoredHub.restore(snapshot);
    expect(restoredHub.project(roomId, 'bob').viewer.playerId).toBe('p2');
  });

  it('keeps room identity, state, and Hub version unchanged when top-level restored GameState is malformed', () => {
    const hub = createMatchRoomHub();
    const roomId = hub.createRoom({ roomId: 'restore-atomic-room', seed: 20260905, hostClientId: 'host-a' }).roomId;
    hub.joinRoom(roomId, { clientId: 'alice', displayName: 'Alice' });
    hub.joinRoom(roomId, { clientId: 'bob', displayName: 'Bob' });
    hub.selectSeat(roomId, 'alice', 1);
    hub.selectSeat(roomId, 'bob', 2);
    hub.startMatch(roomId, 'host-a');

    const beforeRoom = hub.getRoom(roomId);
    const beforeSnapshot = structuredClone(beforeRoom.serializeRoom());
    const beforeVersion = hub.version(roomId);
    const malformed: any = structuredClone(beforeSnapshot);
    malformed.session.state.players = [null];

    expect(() => hub.restoreRoom(roomId, malformed)).toThrow('Invalid MatchSession state container');
    expect(hub.getRoom(roomId)).toBe(beforeRoom);
    expect(hub.getRoom(roomId).serializeRoom()).toEqual(beforeSnapshot);
    expect(hub.version(roomId)).toBe(beforeVersion);
  });

  it('rejects deferred runtime state sealed for a different room scope without replacing the target room', () => {
    const hub = createMatchRoomHub();
    const persistenceSecret = 'fb2-49-persistence-secret:shared-room-scope-regression';
    const roomA = hub.createRoom({
      startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, roomId: 'deferred-scope-room-a',
      seed: 20260904,
      hostClientId: 'host-a',
      persistenceSecret,
    }).roomId;
    const roomB = hub.createRoom({
      startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, roomId: 'deferred-scope-room-b',
      seed: 20260904,
      hostClientId: 'host-b',
      persistenceSecret,
    }).roomId;
    hub.startMatch(roomA, 'host-a');
    hub.startMatch(roomB, 'host-b');

    const sessionA = hub.getRoom(roomA).session!;
    advanceAbilityPhase(sessionA.state, 'action', sessionA.state.round.roundNumber);
    sessionA.state.round.prioritySeat = 5;
    sessionA.state.players.find((player) => player.id === 'p5')!.mana = 12;
    const staff = sessionA.state.cards.find((card) =>
      card.ownerPlayerId === 'p5' && card.definitionId === 'servant.artoriac.skill.sc-artoriac-2')!;
    expect(staff).toBeTruthy();
    expect(sessionA.dispatchPlayerAction('p5', { type: 'skip_normal_move' }).ok).toBe(true);
    expect(sessionA.dispatchPlayerAction('p5', { type: 'stage_attack_card', cardInstanceId: staff.instanceId }).ok).toBe(true);
    const supplement = sessionA.getPlayerView('p5').legalActions.find(action => action.type === 'stage_attack_card');
    expect(supplement).toBeDefined();
    expect(sessionA.dispatchPlayerAction('p5', supplement!).ok).toBe(true);
    expect(sessionA.dispatchPlayerAction('p5', { type: 'confirm_staged_attack' }).ok).toBe(true);
    sessionA.state.round.prioritySeat = 5;
    expect(sessionA.dispatchPlayerAction('p5', {
      type: 'activate_ability',
      cardInstanceId: staff.instanceId,
      abilityId: 'sc-artoriac-2.pay-x-look-x-plus-two',
      variables: { X: 2 },
    }).ok).toBe(true);

    const roomASnapshot = structuredClone(hub.getRoom(roomA).serializeRoom());
    const beforeRoomB = hub.getRoom(roomB);
    const beforeRoomBSnapshot = structuredClone(beforeRoomB.serializeRoom());
    const beforeVersionB = hub.version(roomB);
    const substituted: any = structuredClone(beforeRoomBSnapshot);
    substituted.session.state = structuredClone(roomASnapshot.session!.state);
    substituted.session.deferredRuntimeStateSeal = structuredClone(roomASnapshot.session!.deferredRuntimeStateSeal);

    expect(() => hub.restoreRoom(roomB, substituted)).toThrow('Invalid or missing deferred runtime state authority');
    expect(hub.getRoom(roomB)).toBe(beforeRoomB);
    expect(hub.getRoom(roomB).serializeRoom()).toEqual(beforeRoomBSnapshot);
    expect(hub.version(roomB)).toBe(beforeVersionB);
  });

  it('rotates deferred authority when a fresh room lifecycle reuses the same public room id', () => {
    const hub = createMatchRoomHub();
    const roomId = 'deferred-same-id-lifecycle';
    hub.createRoom({ roomId, hostClientId: 'host-old', seed:111,preserveRosterOrder:true,startingMasterIds:['master.kirei','master.akiha','master.fou','master.celenike','master.rin','master.ryuunosuke','master.fiore'],startingServantIds:['servant.skadi','servant.lionking','servant.drake','servant.hassanhf','servant.molay','servant.nero','servant.tezcat'] });
    hub.startMatch(roomId, 'host-old');
    const oldSnapshot = structuredClone(hub.getRoom(roomId).serializeRoom());

    // A fresh Hub may reuse the public ID; create never replaces a live room in one Hub.
    const freshHub = createMatchRoomHub();
    freshHub.createRoom({ roomId, hostClientId: 'host-fresh', seed:222,preserveRosterOrder:true,startingMasterIds:['master.alice','master.kiritsugu','master.artoira','master.rin','master.fujino','master.caules','master.zouken'],startingServantIds:['servant.melusine','servant.bedivere','servant.passionlip','servant.morgan','servant.shuten','servant.jaguarman','servant.mozart'] });
    freshHub.startMatch(roomId, 'host-fresh');
    const beforeRoom = freshHub.getRoom(roomId);
    const beforeSnapshot = structuredClone(beforeRoom.serializeRoom());
    const beforeVersion = freshHub.version(roomId);
    const mixed: any = structuredClone(beforeSnapshot);
    mixed.session.state = structuredClone(oldSnapshot.session!.state);
    mixed.session.deferredRuntimeStateSeal = structuredClone(oldSnapshot.session!.deferredRuntimeStateSeal);

    expect(() => freshHub.restoreRoom(roomId, mixed)).toThrow('Invalid or missing deferred runtime state authority');
    expect(freshHub.getRoom(roomId)).toBe(beforeRoom);
    expect(freshHub.getRoom(roomId).serializeRoom()).toEqual(beforeSnapshot);
    expect(freshHub.version(roomId)).toBe(beforeVersion);
  });

  it('rejects referentially invalid restored board state without replacing the room', () => {
    const hub = createMatchRoomHub();
    const roomId = hub.createRoom({ roomId: 'restore-reference-room', seed: 20260905, hostClientId: 'host-a', preserveRosterOrder: true, startingMasterIds: ['master.taiga','master.waver','master.fujino','master.sakura','master.zouken','master.kiritsugu','master.fou'], startingServantIds: ['servant.okita-alt','servant.diarmuid','servant.ishtar','servant.melusine','servant.nursery','servant.achilles','servant.amakusa'] }).roomId;
    hub.joinRoom(roomId, { clientId: 'alice', displayName: 'Alice' });
    hub.joinRoom(roomId, { clientId: 'bob', displayName: 'Bob' });
    hub.selectSeat(roomId, 'alice', 1);
    hub.selectSeat(roomId, 'bob', 2);
    hub.startMatch(roomId, 'host-a');

    const beforeRoom = hub.getRoom(roomId);
    const beforeSnapshot = structuredClone(beforeRoom.serializeRoom());
    const beforeVersion = hub.version(roomId);
    const corruptions: Array<(snapshot: any) => void> = [
      snapshot => { snapshot.session.state.cards[0].definitionId = 'missing-definition'; },
      snapshot => { snapshot.session.state.cards[0].controllerPlayerId = 'ghost-player'; },
      snapshot => { snapshot.session.state.players[0].locationId = 'missing-location'; },
      snapshot => { snapshot.session.state.players[0].servantCardId = 'servant.missing'; },
      snapshot => { snapshot.session.state.players[0].masterCardId = snapshot.session.state.players[0].servantCardId; },
      snapshot => { snapshot.session.state.eventPlacements[0].eventCardId = 'event.missing'; },
      snapshot => { snapshot.session.state.map.playerCount = 999; },
      snapshot => { snapshot.session.state.players[0].seat = 999; },
      snapshot => {
        snapshot.session.state.abilityRuntime.pendingPreBattleDefeats = [{
          round: snapshot.session.state.round.roundNumber,
          battlefieldId: 'miyama_town',
          controllerId: 'ghost-player',
          sourceCardId: 'missing-card',
          abilityId: 'missing-ability',
          targetPlayerIds: ['p2'],
        }];
      },
      snapshot => {
        snapshot.session.state.abilityRuntime.pendingDelayedActivations = [{
          controllerId: 'p1',
          sourceCardId: 'missing-card',
          abilityId: 'missing-ability',
          definitionId: 'basic.strength.5',
          triggerEventId: 'forged-trigger',
          round: snapshot.session.state.round.roundNumber,
        }];
      },
    ];
    for (const corrupt of corruptions) {
      const malformed: any = structuredClone(beforeSnapshot);
      corrupt(malformed);
      expect(() => hub.restoreRoom(roomId, malformed)).toThrow('Invalid MatchSession state container');
      expect(hub.getRoom(roomId)).toBe(beforeRoom);
      expect(hub.getRoom(roomId).serializeRoom()).toEqual(beforeSnapshot);
      expect(hub.version(roomId)).toBe(beforeVersion);
    }
  });

  it('rejects deferred authority and generic continuations forged from an existing unrelated production ability', () => {
    const hub = createMatchRoomHub();
    const roomId = hub.createRoom({ roomId: 'restore-semantic-provenance-room', seed: 20260905, hostClientId: 'host-a' }).roomId;
    hub.joinRoom(roomId, { clientId: 'alice', displayName: 'Alice' });
    hub.joinRoom(roomId, { clientId: 'bob', displayName: 'Bob' });
    hub.selectSeat(roomId, 'alice', 1);
    hub.selectSeat(roomId, 'bob', 2);
    hub.startMatch(roomId, 'host-a');

    const beforeRoom = hub.getRoom(roomId);
    const beforeSnapshot = structuredClone(beforeRoom.serializeRoom());
    const beforeVersion = hub.version(roomId);
    const unrelated = realUnrelatedAbility(beforeSnapshot);
    const controllerId = unrelated.card.controllerPlayerId as string;
    const otherId = beforeSnapshot.session.state.players.find((player) => player.id !== controllerId)!.id;
    const sourceCardId = unrelated.card.instanceId as string;
    const abilityId = unrelated.ability.id as string;
    const round = beforeSnapshot.session.state.round.roundNumber;

    const stateCorruptions: Array<(snapshot: any) => void> = [
      snapshot => {
        snapshot.session.state.abilityRuntime.pendingPresenceConcealmentDefeats = [{
          controllerId,
          sourceCardId,
          abilityId,
          triggerEventId: 'forged-presence-root',
          resultId: 'forged-presence-result',
          battlefieldId: 'miyama_town',
          participantIds: [controllerId, otherId],
          participantPowers: { [controllerId]: 10, [otherId]: 20 },
          targetPlayerIds: [otherId],
        }];
      },
      snapshot => {
        snapshot.session.state.abilityRuntime.pendingRulerSealRewards = [{
          sealId: 'forged-seal',
          issuerPlayerId: controllerId,
          boundPlayerId: otherId,
          sourceCardId,
          abilityId,
          round,
          rewardVp: 2,
        }];
      },
      snapshot => {
        snapshot.session.state.abilityRuntime.pendingDecision = {
          id: 'forged-generic-decision',
          controllerId,
          target: { id: 'forged-choice', type: 'choice', count: { min: 1, max: 1 }, options: [{ id: 'ok' }] },
          candidates: ['ok'],
          min: 1,
          max: 1,
          context: { controllerId, sourceCardId, abilityId, variables: {}, selections: {} },
          remainingEffects: [{ type: 'adjust_victory_points', player: 'controller', amount: 100 }],
        };
      },
    ];
    for (const corrupt of stateCorruptions) {
      const malformed: any = structuredClone(beforeSnapshot);
      corrupt(malformed);
      expect(() => hub.restoreRoom(roomId, malformed)).toThrow('Invalid MatchSession state container');
      expect(hub.getRoom(roomId)).toBe(beforeRoom);
      expect(hub.getRoom(roomId).serializeRoom()).toEqual(beforeSnapshot);
      expect(hub.version(roomId)).toBe(beforeVersion);
    }

    const forgedPostBattle: any = structuredClone(beforeSnapshot);
    forgedPostBattle.session.state.abilityRuntime.pendingPostBattleEvents = [{
      id: 'forged-enter-miyama',
      type: 'after_controller_enters_location',
      playerId: controllerId,
      locationId: 'miyama_town',
    }];
    expect(() => hub.restoreRoom(roomId, forgedPostBattle)).toThrow('Invalid MatchSession snapshot container');
    expect(hub.getRoom(roomId)).toBe(beforeRoom);
    expect(hub.getRoom(roomId).serializeRoom()).toEqual(beforeSnapshot);
    expect(hub.version(roomId)).toBe(beforeVersion);
  });

  it('rejects malformed required AbilityRuntime and optional GameState containers before replacing the room', () => {
    const hub = createMatchRoomHub();
    const roomId = hub.createRoom({ roomId: 'restore-runtime-boundary-room', seed: 20260905, hostClientId: 'host-a' }).roomId;
    hub.joinRoom(roomId, { clientId: 'alice', displayName: 'Alice' });
    hub.selectSeat(roomId, 'alice', 1);
    hub.startMatch(roomId, 'host-a');

    const beforeRoom = hub.getRoom(roomId);
    const beforeSnapshot = structuredClone(beforeRoom.serializeRoom());
    const beforeVersion = hub.version(roomId);
    const corruptions: Array<(snapshot: any) => void> = [
      snapshot => { snapshot.session.state.abilityRuntime.processedEvents = null; },
      snapshot => { snapshot.session.state.abilityRuntime.roomMode = 'invalid-mode'; },
      snapshot => { snapshot.session.state.abilityRuntime.manaCaps = null; },
      snapshot => { snapshot.session.state.abilityRuntime.eventRuleZoneRevision = 'bad'; },
      snapshot => { snapshot.session.state.eventDeck = [123]; },
      snapshot => { snapshot.session.state.ruleOverrides = []; },
    ];
    for (const corrupt of corruptions) {
      const malformed: any = structuredClone(beforeSnapshot);
      corrupt(malformed);
      expect(() => hub.restoreRoom(roomId, malformed)).toThrow('Invalid MatchSession state container');
      expect(hub.getRoom(roomId)).toBe(beforeRoom);
      expect(hub.getRoom(roomId).serializeRoom()).toEqual(beforeSnapshot);
      expect(hub.version(roomId)).toBe(beforeVersion);
    }
  });

  it('keeps bulk Hub restore atomic for malformed session logs and event placements', () => {
    const hub = createMatchRoomHub();
    const roomId = hub.createRoom({ roomId: 'bulk-restore-atomic-room', seed: 20260905, hostClientId: 'host-a' }).roomId;
    hub.joinRoom(roomId, { clientId: 'alice', displayName: 'Alice' });
    hub.selectSeat(roomId, 'alice', 1);
    hub.startMatch(roomId, 'host-a');

    const beforeRoom = hub.getRoom(roomId);
    const beforeRoomSnapshot = structuredClone(beforeRoom.serializeRoom());
    const beforeHubSnapshot = structuredClone(hub.serialize());
    const beforeVersion = hub.version(roomId);

    const nullLogs: any = structuredClone(beforeHubSnapshot);
    nullLogs.rooms[0].session.logs = null;
    expect(() => hub.restore(nullLogs)).toThrow('Invalid MatchSession snapshot container');
    expect(hub.getRoom(roomId)).toBe(beforeRoom);
    expect(hub.getRoom(roomId).serializeRoom()).toEqual(beforeRoomSnapshot);
    expect(hub.version(roomId)).toBe(beforeVersion);

    const emptyPlacement: any = structuredClone(beforeHubSnapshot);
    emptyPlacement.rooms[0].session.state.eventPlacements = [{}];
    expect(() => hub.restore(emptyPlacement)).toThrow('Invalid MatchSession state container');
    expect(hub.getRoom(roomId)).toBe(beforeRoom);
    expect(hub.getRoom(roomId).serializeRoom()).toEqual(beforeRoomSnapshot);
    expect(hub.version(roomId)).toBe(beforeVersion);

    const missingHostClient: any = structuredClone(beforeHubSnapshot);
    missingHostClient.rooms[0].clients = [];
    expect(() => hub.restore(missingHostClient)).toThrow('Unknown client');
    expect(hub.getRoom(roomId)).toBe(beforeRoom);
    expect(hub.getRoom(roomId).serializeRoom()).toEqual(beforeRoomSnapshot);
    expect(hub.version(roomId)).toBe(beforeVersion);
  });

});
