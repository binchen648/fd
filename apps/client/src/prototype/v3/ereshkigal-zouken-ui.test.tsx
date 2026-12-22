import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { routeTableActions } from './table-action-owners';
import { V3PlayerStatusRail } from './f05d/V3PlayerStatusRail';
import { projectRemoteRoomFixture } from '../../state/remote-room-fixture';
import type { ClientAvailableAction } from '../../state/playtest-fixture-loader';
import type { MatchRoomProjection } from '@fd/rules';

describe('Ereshkigal field ability routing & Zouken manaCap projection', () => {
  it('routes field card activate_ability (excluded from Zone 3 residualCards) to owners.phase so PhaseAbilityPanel & field chip can execute it', () => {
    const action: ClientAvailableAction = {
      actionId: 'act-eresh-exempt',
      kind: 'respond',
      label: '发动「冥界佑护」：埃列什基伽勒不受【冥界佑护】的影响。',
      ownerPlayerId: 'p1',
      sourceCardInstanceId: 'eresh-s2',
      abilityId: 'sc-ereshkigal-2.self-exempt',
      backendCommand: {
        type: 'activate_ability',
        cardInstanceId: 'eresh-s2',
        abilityId: 'sc-ereshkigal-2.self-exempt',
      },
    };
    const owners = routeTableActions({
      viewer: 'p1',
      actions: [action],
      windows: [],
      skillCards: new Set(),
      residualCards: new Set(),
      specialCards: new Set(),
    });
    expect(owners.residual).toHaveLength(0);
    expect(owners.phase.some(a => a.backendCommand?.type === 'activate_ability' && a.backendCommand.cardInstanceId === 'eresh-s2')).toBe(true);
  });

  it('projects player.manaCap (e.g. Zouken 16) in projectRemoteRoomFixture instead of dropping it', () => {
    const projection: MatchRoomProjection = {
      roomId: 'room-zouken',
      status: 'running',
      hostClientId: 'client-p1',
      clients: [],
      seats: [
        { seat: 1, playerId: 'p1', controller: 'human', displayName: '玩家 1' },
      ],
      viewer: { clientId: 'client-p1', role: 'player', playerId: 'p1', isHost: true },
      match: {
        matchId: 'match-zouken',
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
          players: [
            {
              id: 'p1',
              seat: 1,
              mana: 14,
              manaCap: 16,
              vp: 10,
              commandSpells: 3,
              masterCardId: 'master.zouken',
              handCount: 4,
              deckCount: 8,
            },
          ],
          cards: [],
          legalActions: [],
        },
      },
    };
    const fixture = projectRemoteRoomFixture(projection)!;
    expect(fixture.players[0]?.manaCap).toBe(16);
  });

  it('renders nitocris.buried_events in V3PlayerStatusRail (including publicOnly) with event names on inspect', () => {
    render(
      <V3PlayerStatusRail
        ownerPlayerId="p1"
        publicOnly
        rawTokens={[
          {
            id: 'nitocris.buried_events',
            labelZh: '已埋葬事件',
            stacks: 2,
            tone: 'buff',
            visibility: 'public',
            cleanup: 'permanent',
            summaryZh: '已【埋葬】2 张事件牌：《庆安礼典》(1战果)、《盛宴》(3战果)（合计 4 战果）',
            iconKey: 'star',
          },
        ]}
      />,
    );
    const chip = screen.getByRole('button', { name: /已埋葬事件/ });
    fireEvent.click(chip);
    expect(screen.getByText('已【埋葬】2 张事件牌：《庆安礼典》(1战果)、《盛宴》(3战果)（合计 4 战果）')).toBeTruthy();
  });
});
