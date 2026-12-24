import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { modifierLabel } from './effect-labels';
import { V3CombatSpotlight } from './V3CombatSpotlight';
import { projectRemoteRoomFixture } from '../../state/remote-room-fixture';
import type { MatchRoomProjection } from '@fd/rules';
import type { V3LocationView, V3SeatView } from './v3-contracts';

describe('Batch 1 UI gates: #3 labels, #7 solo spotlight, #10 handCount', () => {
  it('#3: modifierLabel maps participant-relative total_power sources to unambiguous Chinese labels', () => {
    expect(modifierLabel('total_power.command_spell', 'skill')).toBe('令咒加战');
    expect(modifierLabel('total_power.self_buff', 'skill')).toBe('自身效果加战');
    expect(modifierLabel('total_power.self_debuff', 'skill')).toBe('自身效果减战');
    expect(modifierLabel('total_power.other_buff', 'skill')).toBe('他人效果加战');
    expect(modifierLabel('total_power.other_debuff', 'skill')).toBe('他人效果减战');
    expect(modifierLabel('合计威力保底归零', 'rule')).toBe('合计威力保底归零');
  });

  it('#7: V3CombatSpotlight suppresses competition VP label when solo on battlefield', () => {
    const soloSeat: V3SeatView = {
      id: 'p1',
      seat: 1,
      displayName: '玩家 1',
      isSelf: true,
      isPriority: false,
      masterName: '你',
      masterImageUrl: '',
      servantRevealed: true,
      servantName: '宫本武藏',
      vp: 0,
      mana: 6,
      maxMana: 12,
      commandSpellsRemaining: 3,
      commandSpellsMax: 3,
      handCount: 4,
      deckCount: 8,
      discardCount: 0,
      locationId: 'shinto',
      eliminated: false,
      dataSource: 'PRODUCTION',
    };
    const shinto: V3LocationView = {
      id: 'shinto',
      name: '新都',
      subtitleEn: 'Shinto',
      isBattlefield: true,
      isSatelliteDomain: false,
      isEngagedBattle: false,
      imageUrl: '',
      capacityMax: null,
      contestVp: 3,
      residentIds: ['p1'],
      events: [],
      dataSource: 'PRODUCTION',
    };

    const { rerender } = render(
      <V3CombatSpotlight
        location={shinto}
        seatsById={new Map([['p1', soloSeat]])}
        publicCardsByPlayer={{ p1: [] }}
        viewerId="p1"
        onInspectCard={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText(/单人战场无竞争战果/)).toBeTruthy();

    const oppSeat: V3SeatView = {
      ...soloSeat,
      id: 'p2',
      seat: 2,
      displayName: '玩家 2',
      isSelf: false,
      masterName: '对手',
    };
    rerender(
      <V3CombatSpotlight
        location={{ ...shinto, isEngagedBattle: true, residentIds: ['p1', 'p2'] }}
        seatsById={new Map([['p1', soloSeat], ['p2', oppSeat]])}
        publicCardsByPlayer={{ p1: [], p2: [] }}
        viewerId="p1"
        onInspectCard={() => {}}
        onClose={() => {}}
      />,
    );
    expect(screen.getByText(/竞争战果 \+3 战果/)).toBeTruthy();
  });

  it('#10: projectRemoteRoomFixture forwards 7-seat opponent handCount without leaking opponent hand card arrays', () => {
    const players = Array.from({ length: 7 }, (_, i) => ({
      id: `p${i + 1}`,
      seat: i + 1,
      mana: 6,
      manaCap: 12,
      vp: 0,
      commandSpells: 3,
      masterCardId: 'master.kayneth',
      handCount: i + 1,
      deckCount: 12 - (i + 1),
    }));
    const projection: MatchRoomProjection = {
      roomId: 'room-handcount',
      status: 'running',
      hostClientId: 'client-p1',
      clients: [],
      seats: players.map(p => ({ seat: p.seat, playerId: p.id, controller: 'human', displayName: `玩家 ${p.seat}` })),
      viewer: { clientId: 'client-p1', role: 'player', playerId: 'p1', isHost: true },
      match: {
        matchId: 'match-handcount',
        contentPack: { id: 'fd-playtest-v1', version: 1, definitionHash: 'test' },
        humanPlayerId: 'p1',
        round: 1,
        phase: 'action',
        priorityPlayerId: 'p1',
        interactionWindows: [],
        directives: [],
        currentEventPlacements: [],
        zones: [],
        logs: [],
        replay: [],
        battleBreakdowns: [],
        finalRanking: [],
        view: {
          revision: 1,
          round: 1,
          phase: 'action',
          players,
          cards: [
            {
              instanceId: 'p1-hand-1',
              definitionId: 'basic.strength-4',
              ownerPlayerId: 'p1',
              controllerPlayerId: 'p1',
              zone: 'hand',
              publiclyVisible: false,
            },
            {
              instanceId: 'hidden-hand-p2',
              ownerPlayerId: 'p2',
              controllerPlayerId: 'p2',
              zone: 'hand',
              publiclyVisible: false,
            },
          ],
          legalActions: [],
          abilityStates: [],
        },
      },
    };

    const fixture = projectRemoteRoomFixture(projection);
    expect(fixture).not.toBeNull();
    expect(fixture!.players).toHaveLength(7);
    for (let i = 0; i < 7; i++) {
      expect(fixture!.players[i]?.handCount).toBe(i + 1);
      expect('hand' in fixture!.players[i]!).toBe(false);
    }
    expect(fixture!.self.hand).toEqual(['p1-hand-1']);
  });
});
