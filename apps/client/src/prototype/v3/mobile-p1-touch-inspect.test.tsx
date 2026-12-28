import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMatchRoom, type MatchRoomProjection } from '@fd/rules/match-room';
import { MobileLandscapeShell } from '../../components/MobileLandscapeShell';
import { MOBILE_LONG_PRESS_MS } from '../../components/useMobileLongPressInspect';
import { RemoteMatchRoomClient } from '../../state/match-room-client';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';
import { V3CardInspectorPortal } from './V3CardInspectorPortal';
import { V3UnifiedSkillGrid } from './f05d/V3UnifiedSkillGrid';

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

function makeActionPhaseProjection(): {
  projection: MatchRoomProjection;
  firstHandCardId: string;
} {
  const room = createMatchRoom({
    roomId: 'ROOM-MOBILE-P1',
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
  const firstHandCardId = match.view.cards.find((c) => c.ownerPlayerId === viewerId && c.zone === 'hand')!.instanceId;
  match.phase = 'action';
  match.priorityPlayerId = viewerId;
  match.directives = [];
  match.view.phase = 'action';
  match.view.pendingDecision = undefined;
  match.view.legalActions = [
    {
      type: 'stage_attack_card',
      cardInstanceId: firstHandCardId,
      faceDown: false,
    },
  ];
  return { projection, firstHandCardId };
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
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('P1 Mobile Safe Touch, Long-Press Inspect & Full-Viewport Inspector', () => {
  it('mobile single tap opens MobileOverlayRoot focus sheet (0 commands), inspect opens inspector (0 commands), explicit play sends 1 command', () => {
    setViewport(852, 393);
    const { projection } = makeActionPhaseProjection();
    const { client, send } = makeClient(projection);

    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );

    const handButtons = screen.getAllByRole('button', { name: /^真实手牌 / });
    expect(handButtons.length).toBeGreaterThan(0);

    // 1. Single tap on mobile hand card opens focus sheet and sends 0 game commands
    fireEvent.click(handButtons[0]!);
    expect(send).not.toHaveBeenCalled();

    const overlayRoot = document.querySelector('[data-mobile-overlay-root="true"]')!;
    const sheet = screen.getByTestId('mobile-hand-action-sheet');
    expect(overlayRoot.contains(sheet)).toBe(true);
    expect(screen.getByTestId('mobile-hand-action-inspect')).toBeTruthy();
    expect(screen.getByTestId('mobile-hand-action-play')).toBeTruthy();
    expect(screen.getByTestId('mobile-hand-action-cancel')).toBeTruthy();

    // 2. Tap "检视卡牌" -> opens V3CardInspector inside MobileOverlayRoot with 0 game commands
    fireEvent.click(screen.getByTestId('mobile-hand-action-inspect'));
    expect(send).not.toHaveBeenCalled();
    const inspector = screen.getByRole('dialog', { name: /检视卡牌/ });
    expect(overlayRoot.contains(inspector)).toBe(true);
    fireEvent.click(inspector.querySelector('.v3-inspector-card__close')!);
    expect(screen.queryByRole('dialog', { name: /检视卡牌/ })).toBeNull();

    // 3. Re-focus and tap explicit play button -> dispatches exactly 1 game command
    fireEvent.click(handButtons[0]!);
    fireEvent.click(screen.getByTestId('mobile-hand-action-play'));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0]).toMatchObject({
      type: 'client:dispatch_command',
      command: { type: 'stage_attack_card', faceDown: false },
    });
  });

  it('mobile 450ms long-press opens V3CardInspector and suppresses trailing click (0 commands, no sheet)', () => {
    vi.useFakeTimers();
    setViewport(852, 393);
    const { projection } = makeActionPhaseProjection();
    const { client, send } = makeClient(projection);

    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );

    const handCard = screen.getAllByRole('button', { name: /^真实手牌 / })[0]!;
    fireEvent.pointerDown(handCard, { pointerId: 1, pointerType: 'touch', clientX: 200, clientY: 300 });
    act(() => {
      vi.advanceTimersByTime(MOBILE_LONG_PRESS_MS + 20);
    });

    // Inspector opened directly inside MobileOverlayRoot
    const overlayRoot = document.querySelector('[data-mobile-overlay-root="true"]')!;
    const inspector = screen.getByRole('dialog', { name: /检视卡牌/ });
    expect(overlayRoot.contains(inspector)).toBe(true);

    // Trailing pointerup + click MUST be suppressed (no focus sheet, 0 game commands)
    fireEvent.pointerMove(window, { pointerId: 1, pointerType: 'touch', clientX: 250, clientY: 180 });
    fireEvent.pointerUp(window, { pointerId: 1, pointerType: 'touch', clientX: 250, clientY: 180 });
    fireEvent.pointerUp(handCard, { pointerId: 1, pointerType: 'touch' });
    fireEvent.click(handCard);
    expect(document.querySelector('.v3-drag-card-preview')).toBeNull();
    expect(screen.queryByTestId('mobile-hand-action-sheet')).toBeNull();
    expect(send).not.toHaveBeenCalled();
  });

  it('mobile long-press on a skill card action button held for 2s opens inspect and suppresses trailing click (0 dispatches)', () => {
    vi.useFakeTimers();
    setViewport(852, 393);
    const onInspectCard = vi.fn();
    const onDispatch = vi.fn();
    const skillCard = {
      instanceId: 'skill-1',
      definitionId: 'sc-test-1',
      name: '测试技能卡',
      cardType: '从者技能',
      cardRole: 'skill_effect' as const,
      ownerLabel: '你',
      visibility: '公开' as const,
      rulesSummaryZh: '测试规则说明',
    };
    const legalAction = {
      actionId: 'act-skill-1',
      kind: 'respond' as const,
      ownerPlayerId: 'p1',
      label: '发动测试技能',
      sourceCardInstanceId: 'skill-1',
      backendCommand: {
        type: 'activate_ability' as const,
        cardInstanceId: 'skill-1',
        abilityId: 'ab-1',
      },
    };

    render(
      <MobileLandscapeShell>
        <V3UnifiedSkillGrid
          servantSkills={[skillCard]}
          masterSkills={[]}
          masterAttackCards={[]}
          availableActions={[legalAction]}
          isSpectator={false}
          onInspectCard={onInspectCard}
          onDispatch={onDispatch}
        />
      </MobileLandscapeShell>,
    );

    const actBtn = screen.getByRole('button', { name: '发动' });
    const pd = new MouseEvent('pointerdown', { bubbles: true, cancelable: true, clientX: 120, clientY: 120, button: 0 });
    Object.defineProperty(pd, 'pointerId', { value: 1 });
    Object.defineProperty(pd, 'pointerType', { value: 'touch' });
    fireEvent(actBtn, pd);

    // Hold for 2 full seconds (well past 450ms + previous 800ms window) before releasing
    act(() => {
      vi.advanceTimersByTime(2000);
    });
    expect(onInspectCard).toHaveBeenCalledTimes(1);
    expect(onInspectCard).toHaveBeenCalledWith(skillCard);

    // Trailing pointerup + synthesized click on the action button MUST still be suppressed (0 commands)
    const pu = new MouseEvent('pointerup', { bubbles: true, cancelable: true, clientX: 120, clientY: 120, button: 0 });
    Object.defineProperty(pu, 'pointerId', { value: 1 });
    Object.defineProperty(pu, 'pointerType', { value: 'touch' });
    fireEvent(actBtn, pu);
    fireEvent.click(actBtn);
    expect(onDispatch).not.toHaveBeenCalled();
  });

  it('desktop (1440x900) single click on single-mode hand card preserves immediate stage dispatch', () => {
    setViewport(1440, 900);
    const { projection } = makeActionPhaseProjection();
    const { client, send } = makeClient(projection);

    render(
      <MobileLandscapeShell>
        <V3LiveRuntimeTable remoteProjection={projection} remoteClient={client} onBackToLobby={vi.fn()} />
      </MobileLandscapeShell>,
    );

    const handCard = screen.getAllByRole('button', { name: /^真实手牌 / })[0]!;
    fireEvent.click(handCard);
    expect(send).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('mobile-hand-action-sheet')).toBeNull();
  });

  it('V3CardInspectorPortal portals into MobileOverlayRoot on mobile and never leaks opponent face-down cards', () => {
    setViewport(852, 393);
    render(
      <MobileLandscapeShell>
        <V3CardInspectorPortal
          viewerId="p1"
          onClose={vi.fn()}
          card={{
            instanceId: 'opp-secret-1',
            ownerPlayerId: 'p2',
            controllerPlayerId: 'p2',
            zone: 'attack_area',
            publiclyVisible: false,
            faceDown: true,
            name: '绝密宝具名',
            rulesSummaryZh: '绝密规则文本',
            imageUrl: '/secret.png',
            dataSource: 'PRODUCTION',
          }}
        />
      </MobileLandscapeShell>,
    );

    const overlayRoot = document.querySelector('[data-mobile-overlay-root="true"]')!;
    const dialog = screen.getByRole('dialog');
    expect(overlayRoot.contains(dialog)).toBe(true);
    expect(dialog.textContent).not.toContain('绝密宝具名');
    expect(dialog.textContent).not.toContain('绝密规则文本');
  });
});
