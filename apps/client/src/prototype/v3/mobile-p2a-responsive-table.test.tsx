import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createMatchRoom, type MatchRoomProjection } from '@fd/rules/match-room';
import { MobileLandscapeShell } from '../../components/MobileLandscapeShell';
import { RemoteMatchRoomClient } from '../../state/match-room-client';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';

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

function makeRoomProjection(opts?: { withDecision?: boolean; withMoonHolyGrail?: boolean }): MatchRoomProjection {
  const room = createMatchRoom({
    roomId: 'ROOM-MOBILE-P2A',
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

  if (opts?.withMoonHolyGrail) {
    match.view.terrainSlots = {
      ...match.view.terrainSlots,
      moon_holy_grail: { bonuses: [3, 1], occupants: [null, null] },
    };
  }

  if (opts?.withDecision) {
    const chooseLegal = {
      type: 'choose_target' as const,
      decisionId: 'dec-portrait-1',
      candidates: ['opt_alpha', 'opt_beta'],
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
        title: '竖屏响应选择',
        controllerId: viewerId,
        min: 1,
        max: 1,
        candidates: [
          { id: 'opt_alpha', label: '选项甲', kind: 'option' },
          { id: 'opt_beta', label: '选项乙', kind: 'option' },
        ],
        legalActions: [chooseLegal],
      },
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

describe('P2-A Mobile Native Responsive Tabletop, Dynamic Locations & Portrait Actionable Response', () => {
  it('enables 1:1 native mobile table layout (no transform: scale), switches dock tabs with 0 commands, and preserves desktop', () => {
    setViewport(852, 393);
    const projection = makeRoomProjection();
    const { client, send } = makeClient(projection);

    const { unmount } = render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );

    const stage = document.querySelector('.fd-mobile-stage') as HTMLElement;
    expect(stage.getAttribute('data-mobile-scaled')).toBe('false');
    expect(stage.getAttribute('data-mobile-scale')).toBe('1');
    expect(stage.getAttribute('data-mobile-native-table')).toBe('true');

    const root = document.querySelector('.v3-table-root') as HTMLElement;
    expect(root.getAttribute('data-mobile-native-layout')).toBe('true');
    expect(root.getAttribute('data-mobile-dock-tab')).toBe('hand');

    // Switch through all 4 dock tabs: 0 game commands dispatched
    fireEvent.click(screen.getByTestId('mobile-tab-skills'));
    expect(root.getAttribute('data-mobile-dock-tab')).toBe('skills');
    fireEvent.click(screen.getByTestId('mobile-tab-master'));
    expect(root.getAttribute('data-mobile-dock-tab')).toBe('master');
    fireEvent.click(screen.getByTestId('mobile-tab-log'));
    expect(root.getAttribute('data-mobile-dock-tab')).toBe('log');
    fireEvent.click(screen.getByTestId('mobile-tab-hand'));
    expect(root.getAttribute('data-mobile-dock-tab')).toBe('hand');
    expect(send).not.toHaveBeenCalled();

    unmount();

    // Desktop (1440x900) has zero mobile native layout attributes or dock tabs
    setViewport(1440, 900);
    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );
    const desktopRoot = document.querySelector('.v3-table-root') as HTMLElement;
    expect(desktopRoot.getAttribute('data-mobile-native-layout')).toBeNull();
    expect(screen.queryByTestId('mobile-dock-tabs')).toBeNull();
  });

  it('dynamically renders 5 locations when moon_holy_grail is enabled without creating a dangling ground connector', () => {
    setViewport(640, 360);
    const projection = makeRoomProjection({ withMoonHolyGrail: true });
    const { client } = makeClient(projection);

    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );

    const locCards = document.querySelectorAll('.v3-loc-card');
    expect(locCards.length).toBe(5);
    expect(document.querySelector('.v3-live-moon-row')).not.toBeNull();
    // 4 ground locations have exactly 3 connectors; moon_holy_grail never adds a dangling 4th connector
    expect(document.querySelectorAll('.v3-move-connector').length).toBe(3);
  });

  it('portrait mode (393x852) suppresses rotate blocker and renders actionable response sheet when a decision window is active', () => {
    setViewport(393, 852);
    const projection = makeRoomProjection({ withDecision: true });
    const { client, send } = makeClient(projection);

    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );

    // Blocking rotate overlay MUST be suppressed while actionable response is open
    expect(screen.queryByRole('dialog', { name: '横屏游玩提示' })).toBeNull();

    const overlayRoot = document.querySelector('[data-mobile-overlay-root="true"]')!;
    const portraitSheet = screen.getByTestId('mobile-portrait-response-sheet');
    expect(overlayRoot.contains(portraitSheet)).toBe(true);
    expect(portraitSheet.textContent).toContain('竖屏响应选择');

    // Select candidate 0 and confirm -> dispatches exactly 1 choose_target command
    const confirmBtn = screen.getByTestId('portrait-action-confirm') as HTMLButtonElement;
    expect(confirmBtn.disabled).toBe(true);

    fireEvent.click(screen.getByTestId('portrait-choice-0'));
    expect(confirmBtn.disabled).toBe(false);

    fireEvent.click(confirmBtn);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toMatchObject({
      type: 'client:dispatch_command',
      command: { type: 'choose_target', decisionId: 'dec-portrait-1', selectedIds: ['opt_alpha'] },
    });
  });

  it('portrait response sheet enforces composite-prefix & playBudget guards and suppresses sheet for shroud/spectator windows', () => {
    setViewport(393, 852);
    // 1. Duplicate composite prefix & over-budget blocked
    const proj = makeRoomProjection({ withDecision: true });
    const viewerId = proj.viewer.playerId!;
    const chooseComposite = {
      type: 'choose_target' as const,
      decisionId: 'dec-composite',
      candidates: ['c1::zoneA', 'c1::zoneB', 'c2::zoneA'],
      min: 1,
      max: 2,
    };
    proj.match!.view.pendingDecision = {
      id: chooseComposite.decisionId,
      candidates: chooseComposite.candidates,
      min: 1,
      max: 2,
      playBudget: { mana: 3, costs: { 'c1::zoneA': 1, 'c1::zoneB': 1, 'c2::zoneA': 5 } },
    };
    proj.match!.view.legalActions = [chooseComposite];
    proj.match!.interactionWindows = [
      {
        id: chooseComposite.decisionId,
        kind: 'target',
        title: '复合选择窗口',
        controllerId: viewerId,
        min: 1,
        max: 2,
        candidates: [
          { id: 'c1::zoneA', label: '牌1·区A', kind: 'option' },
          { id: 'c1::zoneB', label: '牌1·区B', kind: 'option' },
          { id: 'c2::zoneA', label: '牌2·区A', kind: 'option' },
        ],
        legalActions: [chooseComposite],
      },
    ];
    const { client } = makeClient(proj);
    const { unmount } = render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={proj} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );

    const confirmBtn = screen.getByTestId('portrait-action-confirm') as HTMLButtonElement;
    // Select c1::zoneA -> valid (cost 1 <= 3)
    fireEvent.click(screen.getByTestId('portrait-choice-0'));
    expect(screen.getByTestId('portrait-choice-0').getAttribute('aria-pressed')).toBe('true');
    expect(confirmBtn.disabled).toBe(false);
    // Select c1::zoneB (same composite prefix c1::) -> mutually replaces c1::zoneA instead of duplicating prefix
    fireEvent.click(screen.getByTestId('portrait-choice-1'));
    expect(screen.getByTestId('portrait-choice-0').getAttribute('aria-pressed')).toBe('false');
    expect(screen.getByTestId('portrait-choice-1').getAttribute('aria-pressed')).toBe('true');
    expect(confirmBtn.disabled).toBe(false);
    // Deselect and select c2::zoneA (cost 5 > mana 3) -> over-budget disabled!
    fireEvent.click(screen.getByTestId('portrait-action-clear'));
    fireEvent.click(screen.getByTestId('portrait-choice-2'));
    expect(confirmBtn.disabled).toBe(true);
    unmount();

    // 2. Shroud penalty window does NOT suppress rotate blocker or open empty portrait sheet
    const shroudProj = makeRoomProjection({ withDecision: true });
    const shroudLegal = {
      type: 'choose_target' as const,
      decisionId: 'dec-shroud',
      candidates: ['c1::penalty:1', 'c1::penalty:2'],
      min: 1,
      max: 1,
    };
    shroudProj.match!.view.pendingDecision = {
      id: shroudLegal.decisionId,
      candidates: shroudLegal.candidates,
      min: 1,
      max: 1,
    };
    shroudProj.match!.view.legalActions = [shroudLegal];
    shroudProj.match!.interactionWindows = [
      {
        id: shroudLegal.decisionId,
        kind: 'target',
        title: '遮蔽惩罚',
        controllerId: viewerId,
        min: 1,
        max: 1,
        candidates: [
          { id: 'c1::penalty:1', label: '1', kind: 'option' },
          { id: 'c1::penalty:2', label: '2', kind: 'option' },
        ],
        legalActions: [shroudLegal],
      },
    ];
    const { client: shroudClient } = makeClient(shroudProj);
    const { unmount: unmountShroud } = render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={shroudProj} remoteClient={shroudClient} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );
    expect(screen.queryByTestId('mobile-portrait-response-sheet')).toBeNull();
    expect(screen.getByRole('dialog', { name: '横屏游玩提示' })).toBeTruthy();
    unmountShroud();

    // 3. Spectator NEVER gets portrait actionable response sheet
    const specProj = makeRoomProjection({ withDecision: true });
    specProj.viewer.role = 'spectator';
    specProj.viewer.playerId = undefined;
    const { client: specClient } = makeClient(specProj);
    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={specProj} remoteClient={specClient} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );
    expect(screen.queryByTestId('mobile-portrait-response-sheet')).toBeNull();
  });
});
