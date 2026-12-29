import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createMatchRoom, type MatchRoomProjection } from '@fd/rules/match-room';
import { MobileLandscapeShell } from '../../components/MobileLandscapeShell';
import { RemoteMatchRoomClient } from '../../state/match-room-client';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';
import { V3CardInspector } from './V3SessionTable';
import { V3CardInspectorPortal } from './V3CardInspectorPortal';

const FIXED_MASTER_IDS = [
  'master.waver',
  'master.shirou-emiya',
  'master.sieg',
  'master.celenike',
  'master.amakusa',
  'master.maiya',
  'master.peperoncino',
];

const FIXED_SERVANT_IDS = [
  'servant.sitonai',
  'servant.saber',
  'servant.drake',
  'servant.diarmuid',
  'servant.amakusa',
  'servant.shuten',
  'servant.kagetora',
];

function setViewport(width: number, height: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: height });
  Object.defineProperty(window, 'visualViewport', { configurable: true, writable: true, value: undefined });
}

function makeRoomProjection(opts?: {
  phase?: 'battle' | 'action';
  withDecision?: boolean;
  withUnusedBattleAbility?: boolean;
}): MatchRoomProjection {
  const room = createMatchRoom({
    roomId: 'ROOM-MOBILE-P2B',
    hostClientId: 'host',
    hostName: '房主',
    seed: 20261228,
    startingMasterIds: FIXED_MASTER_IDS,
    startingServantIds: FIXED_SERVANT_IDS,
  });
  room.selectSeat('host', 1);
  room.manageBotSeat('host', 'fill_all');
  room.startMatch('host');
  const projection = structuredClone(room.getProjection('host')) as MatchRoomProjection;
  const viewerId = projection.viewer.playerId!;
  const match = projection.match!;
  const phase = opts?.phase ?? 'battle';
  match.phase = phase;
  match.priorityPlayerId = viewerId;
  match.directives = [];
  match.view.phase = phase;

  if (opts?.withDecision) {
    const chooseLegal = {
      type: 'choose_target' as const,
      decisionId: 'dec-p2b-idempotent',
      candidates: ['opt_1', 'opt_2'],
      min: 1,
      max: 1,
    };
    match.view.pendingDecision = {
      id: chooseLegal.decisionId,
      candidates: chooseLegal.candidates,
      min: 1,
      max: 1,
    };
    match.view.legalActions = [chooseLegal];
    match.interactionWindows = [
      {
        id: chooseLegal.decisionId,
        kind: 'target',
        title: '弱网防连点测试窗口',
        controllerId: viewerId,
        min: 1,
        max: 1,
        candidates: [
          { id: 'opt_1', label: '目标甲', kind: 'option' },
          { id: 'opt_2', label: '目标乙', kind: 'option' },
        ],
        legalActions: [chooseLegal],
      },
    ];
  } else if (opts?.withUnusedBattleAbility) {
    const skillCard = match.view.cards.find((c) => c.ownerPlayerId === viewerId && c.zone === 'skill');
    match.view.pendingDecision = undefined;
    match.interactionWindows = [];
    match.view.legalActions = [
      ...(skillCard
        ? [
            {
              type: 'activate_ability' as const,
              cardInstanceId: skillCard.instanceId,
              abilityId: 'unused-battle-ab',
            },
          ]
        : []),
    ];
  } else {
    match.view.pendingDecision = undefined;
    match.interactionWindows = [];
  }
  return projection;
}

function makeClient(projection: MatchRoomProjection) {
  const client = new RemoteMatchRoomClient({
    clientId: 'host',
    reconnectToken: '',
    roomId: projection.roomId,
    httpBaseUrl: '',
    wsBaseUrl: '',
  });
  client.connected = true;
  client.projection = projection;
  const send = vi.spyOn(client, 'send').mockImplementation(() => {});
  vi.spyOn(client, 'subscribe').mockImplementation(() => () => {});
  return { client, send };
}

afterEach(() => {
  setViewport(1280, 720);
  vi.restoreAllMocks();
});

describe('P2-B Multi-Perspective Privacy, Weak-Network Rapid-Tap Idempotency & Tier 1 Quick-Action Guard', () => {
  it('enforces self / opponent / spectator privacy boundaries on mobile inspectors and overlays', () => {
    setViewport(852, 393);

    // 1. Opponent & Spectator NEVER see face-down secret card name/rules/art in V3CardInspector
    const { unmount } = render(
      <MobileLandscapeShell>
        <V3CardInspector
          previewCard={{
            instanceId: 'opp-hidden-1',
            definitionId: 'secret.np',
            name: '绝密暗置宝具',
            cardType: '攻击牌',
            ownerLabel: '对手',
            visibility: '暗置',
            rulesSummaryZh: '绝密规则绝不可泄露给对手或观战者',
            imageUrl: '/secret-art.png',
          }}
          cardsById={new Map()}
          onClose={vi.fn()}
        />
      </MobileLandscapeShell>,
    );
    const dialog = screen.getByRole('dialog');
    expect(dialog.textContent).not.toContain('绝密暗置宝具');
    expect(dialog.textContent).not.toContain('绝密规则绝不可泄露');
    expect(dialog.textContent).toContain('暗置');
    unmount();

    // 2. Spectator perspective in V3CardInspectorPortal & live mobile table
    const { unmount: unmountPortal } = render(
      <MobileLandscapeShell>
        <V3CardInspectorPortal
          viewerId="spectator-0"
          onClose={vi.fn()}
          card={{
            instanceId: 'p1-hidden-2',
            ownerPlayerId: 'p1',
            controllerPlayerId: 'p1',
            zone: 'attack_area',
            publiclyVisible: false,
            faceDown: true,
            name: '观战不可见名称',
            rulesSummaryZh: '观战不可见说明',
            dataSource: 'PRODUCTION',
          }}
        />
      </MobileLandscapeShell>,
    );
    const portalDialog = screen.getByRole('dialog');
    expect(portalDialog.textContent).not.toContain('观战不可见名称');
    expect(portalDialog.textContent).not.toContain('观战不可见说明');
    unmountPortal();

    // 3. Spectator NEVER sees landscape mobile-overlay-action-bar or portrait response sheet
    const specProj = makeRoomProjection({ withDecision: true });
    specProj.viewer.role = 'spectator';
    specProj.viewer.playerId = undefined;
    const { client: specClient } = makeClient(specProj);
    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={specProj} remoteClient={specClient} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );
    expect(screen.queryByTestId('mobile-overlay-action-bar')).toBeNull();
    expect(screen.queryByTestId('mobile-portrait-response-sheet')).toBeNull();
  });

  it('prevents duplicate command submission on weak-network rapid double-tap in both landscape and portrait', () => {
    // 1. Landscape (852x393) rapid double-tap on mobile-action-confirm-choice -> sends exactly 1 command
    setViewport(852, 393);
    const landProj = makeRoomProjection({ withDecision: true });
    const { client: landClient, send: landSend } = makeClient(landProj);
    const { unmount } = render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={landProj} remoteClient={landClient} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );
    fireEvent.click(screen.getByRole('button', { name: /目标甲/ }));
    // Pure-option window auto-opens the mobile drawer; rapid double-tap on drawer's confirm still sends 1 command
    const landConfirm = screen.getByRole('button', { name: '确认选择' }) as HTMLButtonElement;
    fireEvent.click(landConfirm);
    fireEvent.click(landConfirm);
    expect(landConfirm.disabled).toBe(true);
    expect(landSend).toHaveBeenCalledTimes(1);
    unmount();

    // 2. Portrait (393x852) rapid double-tap on portrait-action-confirm -> sends exactly 1 command
    setViewport(393, 852);
    const portProj = makeRoomProjection({ withDecision: true });
    const { client: portClient, send: portSend } = makeClient(portProj);
    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={portProj} remoteClient={portClient} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );
    fireEvent.click(screen.getByTestId('portrait-choice-0'));
    const portConfirm = screen.getByTestId('portrait-action-confirm') as HTMLButtonElement;
    fireEvent.click(portConfirm);
    fireEvent.click(portConfirm);
    expect(portConfirm.disabled).toBe(true);
    expect(portSend).toHaveBeenCalledTimes(1);
  });

  it('mobile-dock-quick-action preserves Tier 1 phase-end confirmation guard when unused battle abilities remain', () => {
    setViewport(852, 393);
    const proj = makeRoomProjection({ phase: 'battle', withUnusedBattleAbility: true });
    const { client, send } = makeClient(proj);

    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={proj} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );

    const quickEndBtn = screen.getByTestId('mobile-dock-quick-action');
    fireEvent.click(quickEndBtn);
    // Must open Tier 1 confirmation dialog and dispatch 0 commands until confirmed
    expect(send).not.toHaveBeenCalled();
    const guardDialog = screen.getByRole('dialog', { name: /尚未发动|确认结束/ });
    expect(guardDialog).toBeTruthy();

    // Clicking cancel/return keeps 0 commands sent
    fireEvent.click(screen.getByRole('button', { name: '↩ 返回继续操作' }));
    expect(send).not.toHaveBeenCalled();
  });
});
