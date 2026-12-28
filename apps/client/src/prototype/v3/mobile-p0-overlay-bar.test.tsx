import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createMatchRoom, type MatchRoomProjection } from '@fd/rules/match-room';
import { MobileLandscapeShell } from '../../components/MobileLandscapeShell';
import { RemoteMatchRoomClient } from '../../state/match-room-client';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';

function setMobileViewport(width = 852, height = 393) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: width });
  Object.defineProperty(window, 'innerHeight', { configurable: true, writable: true, value: height });
  Object.defineProperty(window, 'visualViewport', { configurable: true, writable: true, value: undefined });
}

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

function makeRoomProjection(revision = 10): MatchRoomProjection {
  const room = createMatchRoom({
    roomId: 'ROOM-MOBILE-P0',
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
  match.phase = 'battle';
  match.priorityPlayerId = viewerId;
  match.directives = [];
  match.view.phase = 'battle';
  match.view.revision = revision;
  const chooseLegal = {
    type: 'choose_target' as const,
    decisionId: `dec-mobile-${revision}`,
    candidates: ['opt_a', 'opt_b'],
    min: 1,
    max: 1,
  };
  match.view.pendingDecision = {
    id: chooseLegal.decisionId,
    candidates: chooseLegal.candidates,
    min: 1,
    max: 1,
  };
  match.view.legalActions = [
    chooseLegal,
    {
      type: 'undo_last_action',
      mode: 'cancel_decision',
      labelZh: '取消本次发动',
    },
  ];
  match.interactionWindows = [
    {
      id: chooseLegal.decisionId,
      kind: 'target',
      title: '测试响应选项',
      controllerId: viewerId,
      min: 1,
      max: 1,
      candidates: [
        { id: 'opt_a', label: '选项甲', kind: 'option' },
        { id: 'opt_b', label: '选项乙', kind: 'option' },
      ],
      legalActions: [chooseLegal],
    },
  ];
  return projection;
}

function makeClient(view: MatchRoomProjection) {
  const client = new RemoteMatchRoomClient({
    clientId: 'host',
    reconnectToken: '',
    roomId: view.roomId,
    httpBaseUrl: '',
    wsBaseUrl: '',
  });
  client.connected = true;
  client.projection = view;
  const send = vi.spyOn(client, 'send').mockImplementation(() => {});
  vi.spyOn(client, 'subscribe').mockImplementation(() => () => {});
  return { client, send };
}

describe('P0 Mobile Overlay Action Bar & Menu Integration', () => {
  afterEach(() => {
    setMobileViewport(1280, 720);
    vi.restoreAllMocks();
  });

  it('mounts mobile action bar inside MobileOverlayRoot, sends 0 commands on menu open/close, 1 command on confirm, and clears stale selection on new revision', () => {
    setMobileViewport(852, 393);
    const projection = makeRoomProjection(10);
    const { client, send } = makeClient(projection);
    const onBackToLobby = vi.fn();

    const { container, rerender } = render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable
          remoteProjection={projection}
          remoteClient={client}
          onBackToLobby={onBackToLobby}
        />
      </MobileLandscapeShell>,
    );

    const stage = container.querySelector('.fd-mobile-stage') as HTMLElement;
    const overlayRoot = container.querySelector('[data-mobile-overlay-root="true"]') as HTMLElement;
    // Pure-option decision window auto-opens mobile drawer so option buttons are immediately reachable;
    // collapsing the drawer exposes the compact MobileOverlayRoot action bar without overlap.
    expect(container.querySelector('.v3-table-root')?.getAttribute('data-mobile-drawer')).toBe('open');
    fireEvent.click(screen.getByRole('button', { name: '收起右侧面板' }));
    const actionBar = screen.getByTestId('mobile-overlay-action-bar');
    expect(overlayRoot.contains(actionBar)).toBe(true);
    expect(stage.contains(actionBar)).toBe(false);

    // Menu opens/closes with 0 game commands sent, hides action bar while menu is open, and exposes separated Exit Game button
    fireEvent.click(screen.getByTestId('mobile-menu-trigger'));
    expect(screen.getByTestId('mobile-menu-fullscreen-btn')).toBeTruthy();
    expect(screen.getByTestId('mobile-menu-lobby-btn')).toBeTruthy();
    expect(screen.queryByTestId('mobile-overlay-action-bar')).toBeNull();
    fireEvent.click(screen.getByTestId('mobile-menu-close'));
    expect(screen.getByTestId('mobile-overlay-action-bar')).toBeTruthy();
    expect(send).toHaveBeenCalledTimes(0);

    // Before selecting a candidate, confirm button in mobile bar is disabled
    const confirmBtn = screen.getByTestId('mobile-action-confirm-choice') as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    // Pick option A in the panel -> mobile overlay bar reflects selection and enables confirm
    fireEvent.click(screen.getByRole('button', { name: /选项甲/ }));
    expect(confirmBtn.disabled).toBe(false);
    expect(screen.getByTestId('mobile-action-clear-selection')).toBeTruthy();
    expect(send).toHaveBeenCalledTimes(0);

    // Server pushes a new revision with a new window -> stale local selection MUST clear automatically
    const nextProjection = makeRoomProjection(11);
    client.projection = nextProjection;
    rerender(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable
          remoteProjection={nextProjection}
          remoteClient={client}
          onBackToLobby={onBackToLobby}
        />
      </MobileLandscapeShell>,
    );
    // New pure-option decision auto-opens mobile drawer again; collapse to inspect compact action bar state
    expect(container.querySelector('.v3-table-root')?.getAttribute('data-mobile-drawer')).toBe('open');
    fireEvent.click(screen.getByRole('button', { name: '收起右侧面板' }));
    expect((screen.getByTestId('mobile-action-confirm-choice') as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByTestId('mobile-action-clear-selection')).toBeNull();

    // Select option B on new revision and confirm via mobile overlay bar -> exactly 1 command sent
    fireEvent.click(screen.getByRole('button', { name: /选项乙/ }));
    fireEvent.click(screen.getByTestId('mobile-action-confirm-choice'));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'client:dispatch_command',
        expectedRevision: 11,
        command: expect.objectContaining({
          type: 'choose_target',
          decisionId: 'dec-mobile-11',
          selectedIds: ['opt_b'],
        }),
      }),
    );
  });

  it('hides mobile action bar for spectators, enforces playBudget & resolve/decline actions, and portals TableDialog into MobileOverlayRoot', () => {
    setMobileViewport(852, 393);

    // 1) Spectator view never shows mobile action bar
    const specProj = makeRoomProjection(20);
    specProj.viewer = { ...specProj.viewer, role: 'spectator', playerId: undefined };
    const { client: specClient } = makeClient(specProj);
    const { unmount: unmountSpec } = render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={specProj} remoteClient={specClient} />
      </MobileLandscapeShell>,
    );
    expect(screen.queryByTestId('mobile-overlay-action-bar')).toBeNull();
    unmountSpec();

    // 2) Response window (resolve_response + decline_this_window) renders both buttons in MobileOverlayRoot
    const respProj = makeRoomProjection(21);
    const viewerId = respProj.viewer.playerId!;
    const match = respProj.match!;
    const resolveCmd = {
      type: 'resolve_response' as const,
      windowId: 'win-resp-21',
      cardInstanceId: 'card-resp-1',
      abilityId: 'ab-resp-1',
    };
    const declineCmd = {
      type: 'decline_this_window' as const,
      windowId: 'win-resp-21',
    };
    delete match.view.pendingDecision;
    match.view.responseWindow = {
      id: 'win-resp-21',
      kind: 'response',
      opens: 'response',
    };
    match.view.legalActions = [resolveCmd, declineCmd];
    match.interactionWindows = [
      {
        id: 'win-resp-21',
        kind: 'response',
        title: '响应窗口',
        controllerId: viewerId,
        legalActions: [resolveCmd, declineCmd],
      },
    ];
    const { client: respClient, send: respSend } = makeClient(respProj);
    const { container, unmount } = render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={respProj} remoteClient={respClient} />
      </MobileLandscapeShell>,
    );
    expect(screen.getByTestId('mobile-action-resolve-response')).toBeTruthy();
    expect(screen.getByTestId('mobile-action-decline-response')).toBeTruthy();

    // Opening a TableDialog (e.g., deck modal) mounts inside MobileOverlayRoot (above menu) and hides action bar
    const overlayRoot = container.querySelector('[data-mobile-overlay-root="true"]') as HTMLElement;
    const deckBtn = screen.getByRole('button', { name: /牌库/ });
    fireEvent.click(deckBtn);
    const dialog = screen.getByRole('dialog', { name: /牌库/ });
    expect(overlayRoot.contains(dialog)).toBe(true);
    expect(screen.queryByTestId('mobile-overlay-action-bar')).toBeNull();
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.getByTestId('mobile-overlay-action-bar')).toBeTruthy();

    // Dispatch decline_this_window via mobile action bar
    fireEvent.click(screen.getByTestId('mobile-action-decline-response'));
    expect(respSend).toHaveBeenCalledTimes(1);
    expect(respSend).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'client:dispatch_command',
        command: declineCmd,
      }),
    );
    unmount();

    // 3) playBudget over-budget keeps mobile confirm button disabled (zero invalid send)
    const budgetProj = makeRoomProjection(22);
    budgetProj.match!.view.pendingDecision!.playBudget = {
      mana: 1,
      costs: { opt_a: 3, opt_b: 1 },
    };
    const { client: budgetClient, send: budgetSend } = makeClient(budgetProj);
    const { unmount: unmountBudget } = render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={budgetProj} remoteClient={budgetClient} />
      </MobileLandscapeShell>,
    );
    // Collapse auto-opened pure-option drawer to verify compact mobile overlay bar enforces playBudget too
    fireEvent.click(screen.getByRole('button', { name: '收起右侧面板' }));
    // Expensive opt_a (3 mana > 1 mana) is disabled; clicking it does not enable confirm or send any command
    const confirmBudgetBtn = screen.getByTestId('mobile-action-confirm-choice') as HTMLButtonElement;
    const expensiveOpt = screen.getByRole('button', { name: /选项甲/ }) as HTMLButtonElement;
    expect(expensiveOpt.disabled).toBe(true);
    fireEvent.click(expensiveOpt);
    expect(confirmBudgetBtn.disabled).toBe(true);
    expect(budgetSend).toHaveBeenCalledTimes(0);
    fireEvent.click(screen.getByRole('button', { name: /选项乙/ }));
    expect(confirmBudgetBtn.disabled).toBe(false);
    fireEvent.click(confirmBudgetBtn);
    expect(budgetSend).toHaveBeenCalledTimes(1);
    unmountBudget();

    // 4) Multiple concealed resolve_response actions whose source cards are NOT in cardsById MUST NOT leak raw labels or collide
    const multiConcealedProj = makeRoomProjection(23);
    const mViewer = multiConcealedProj.viewer.playerId!;
    const mMatch = multiConcealedProj.match!;
    const r1 = { type: 'resolve_response' as const, windowId: 'win-multi-23', cardInstanceId: 'secret-card-1', abilityId: 'ab-1' };
    const r2 = { type: 'resolve_response' as const, windowId: 'win-multi-23', cardInstanceId: 'secret-card-2', abilityId: 'ab-2' };
    const d1 = { type: 'decline_this_window' as const, windowId: 'win-multi-23' };
    delete mMatch.view.pendingDecision;
    mMatch.view.responseWindow = { id: 'win-multi-23', kind: 'response', opens: 'response' };
    mMatch.view.legalActions = [r1, r2, d1];
    mMatch.interactionWindows = [
      {
        id: 'win-multi-23',
        kind: 'response',
        title: '多重隐匿响应',
        controllerId: mViewer,
        legalActions: [r1, r2, d1],
      },
    ];
    const { client: multiClient } = makeClient(multiConcealedProj);
    const { unmount: unmountMulti } = render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={multiConcealedProj} remoteClient={multiClient} />
      </MobileLandscapeShell>,
    );
    expect(screen.getByTestId('mobile-action-resolve-response').textContent).toBe('响应 · 选项 1');
    expect(screen.getByTestId('mobile-action-resolve-response-1').textContent).toBe('响应 · 选项 2');
    expect(screen.getByTestId('mobile-action-decline-response').textContent).toBe('放弃响应');
    unmountMulti();
  });
});
