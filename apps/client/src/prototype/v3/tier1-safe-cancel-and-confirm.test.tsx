import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createMatchRoom } from '@fd/rules/match-room';
import { RemoteMatchRoomClient } from '../../state/match-room-client';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';

function makeClient(view: ReturnType<ReturnType<typeof createMatchRoom>['getProjection']>) {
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

describe('Tier 1: Prominent Undo/Reset Controls & Phase-End / Command-Spell Guard Confirms', () => {
  it('renders prominent undo-selection buttons in both side panel and bottom dock during battle/advance/action target selection and clears selection in 1 click', () => {
    const room = createMatchRoom({ roomId: 'ROOM-T1-UNDO', hostClientId: 'host', hostName: '房主', seed: 20261225 });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.startMatch('host');
    const view = structuredClone(room.getProjection('host'));
    const match = view.match!;
    const selfId = view.viewer.playerId!;
    match.priorityPlayerId = selfId;
    match.phase = 'battle';
    match.directives = [];

    const chooseLegal = {
      type: 'choose_target' as const,
      decisionId: 'dec-t1-battle',
      min: 1,
      max: 2,
      candidates: ['opt-a', 'opt-b'],
    };
    match.view.legalActions = [chooseLegal];
    match.view.pendingDecision = {
      id: chooseLegal.decisionId,
      min: 1,
      max: 2,
      candidates: ['opt-a', 'opt-b'],
    };
    match.interactionWindows = [
      {
        id: chooseLegal.decisionId,
        kind: 'target',
        title: '战斗阶段能力：选择目标',
        controllerId: selfId,
        min: 1,
        max: 2,
        candidates: [
          { id: 'opt-a', label: '选项甲', kind: 'option' },
          { id: 'opt-b', label: '选项乙', kind: 'option' },
        ],
        legalActions: [chooseLegal],
      },
    ];

    const { client, send } = makeClient(view);
    const { container, unmount } = render(
      <V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />,
    );

    // Before selecting any target, undo buttons are not shown
    expect(screen.queryByTestId('v3-undo-selection-btn')).toBeNull();
    expect(screen.queryByTestId('v3-dock-undo-selection-btn')).toBeNull();

    // Select one target -> both panel and bottom-dock prominent undo buttons appear
    const chips = container.querySelectorAll<HTMLButtonElement>('.v3-cand-chip');
    fireEvent.click(chips[0]!);
    const panelUndo = screen.getByTestId('v3-undo-selection-btn');
    const dockUndo = screen.getByTestId('v3-dock-undo-selection-btn');
    expect(panelUndo.textContent).toContain('撤回已选（1）');
    expect(dockUndo.textContent).toContain('撤回已选（1）');

    // Clicking undo clears selection locally with zero server commands
    fireEvent.click(dockUndo);
    expect(screen.queryByTestId('v3-undo-selection-btn')).toBeNull();
    expect(screen.queryByTestId('v3-dock-undo-selection-btn')).toBeNull();
    expect(send).not.toHaveBeenCalled();
    unmount();
  });

  it('guards phase end in battle and advance phases when legal phase abilities remain, and allows safe return or explicit confirm', () => {
    for (const phase of ['advance', 'battle'] as const) {
      const room = createMatchRoom({ roomId: `ROOM-T1-${phase}`, hostClientId: 'host', hostName: '房主', seed: 20261226 });
      room.selectSeat('host', 1);
      room.manageBotSeat('host', 'fill_all');
      room.startMatch('host');
      const view = structuredClone(room.getProjection('host'));
      const match = view.match!;
      const selfId = view.viewer.playerId!;
      match.priorityPlayerId = selfId;
      match.phase = phase;
      match.directives = [];
      match.interactionWindows = [];
      match.view.pendingDecision = undefined;
      match.view.responseWindow = undefined;

      const ownCard = match.view.cards.find((c) => c.ownerPlayerId === selfId && c.zone === 'skill')!;
      match.view.legalActions = [
        {
          type: 'activate_ability',
          cardInstanceId: ownCard.instanceId,
          abilityId: `${phase}.test-ability`,
        } as never,
      ];

      const { client, send } = makeClient(view);
      const { container, unmount } = render(
        <V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />,
      );

      const endBtn = container.querySelector<HTMLButtonElement>('.v3-f05d-primary-btn.is-end')!;
      expect(endBtn).not.toBeNull();
      expect(endBtn.disabled).toBe(false);

      // First click opens guard confirmation dialog instead of ending phase immediately
      fireEvent.click(endBtn);
      expect(send).not.toHaveBeenCalled();
      const dialog = screen.getByRole('dialog', { name: '确认结束当前阶段' });
      expect(dialog.textContent).toContain(phase === 'advance' ? '前哨阶段' : '战斗阶段');

      // Clicking "↩ 返回继续操作" cancels cleanly without sending client:end_turn
      fireEvent.click(screen.getByRole('button', { name: '↩ 返回继续操作' }));
      expect(screen.queryByRole('dialog', { name: '确认结束当前阶段' })).toBeNull();
      expect(send).not.toHaveBeenCalled();

      // Clicking end button again and confirming "仍然结束" dispatches client:end_turn
      fireEvent.click(endBtn);
      fireEvent.click(screen.getByRole('button', { name: '仍然结束' }));
      expect(send).toHaveBeenCalledTimes(1);
      expect(send.mock.calls[0]![0]).toMatchObject({ type: 'client:end_turn' });
      unmount();
    }
  });

  it('guards standard Command Spell activation with a cancelable confirmation dialog and zero server send on cancel', () => {
    const room = createMatchRoom({ roomId: 'ROOM-T1-SEAL', hostClientId: 'host', hostName: '房主', seed: 20261227 });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.startMatch('host');
    const view = structuredClone(room.getProjection('host'));
    const match = view.match!;
    const selfId = view.viewer.playerId!;
    match.priorityPlayerId = selfId;
    match.phase = 'battle';
    match.directives = [];
    match.interactionWindows = [];
    match.view.pendingDecision = undefined;
    match.view.responseWindow = undefined;

    // Inject a standard command spell card in viewer's skill zone with a legal activate_ability action
    const sealInstanceId = 'test-own-command-spell-1';
    match.view.cards.push({
      instanceId: sealInstanceId,
      definitionId: 'master.kiritsugu.command_spell',
      ownerPlayerId: selfId,
      controllerPlayerId: selfId,
      zone: 'skill',
      commandSpell: { name: '普通令咒', rulesText: '战斗阶段：合计威力 +3。' },
      publiclyVisible: true,
    } as never);
    match.view.legalActions = [
      {
        type: 'activate_ability',
        cardInstanceId: sealInstanceId,
        abilityId: 'command_spell.power_boost',
        variableCosts: [{ name: 'mana', min: 0, max: 0 }],
      } as never,
    ];

    const { client, send } = makeClient(view);
    const { container, unmount } = render(
      <V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />,
    );

    const openPanelBtn = container.querySelector<HTMLButtonElement>('.v3-right-log__expand-btn');
    if (openPanelBtn) fireEvent.click(openPanelBtn);
    const sealActionBtn = container.querySelector<HTMLButtonElement>('[data-table-submit="activate_ability"]')!;
    expect(sealActionBtn).not.toBeNull();

    // First click opens Command Spell guard confirm dialog
    fireEvent.click(sealActionBtn);
    expect(send).not.toHaveBeenCalled();
    const dialog = screen.getByRole('dialog', { name: '确认使用令咒' });
    expect(dialog.textContent).toContain('消耗 1 划令咒');

    // Cancel aborts with zero server command
    fireEvent.click(screen.getByRole('button', { name: '↩ 撤回取消' }));
    expect(screen.queryByRole('dialog', { name: '确认使用令咒' })).toBeNull();
    expect(send).not.toHaveBeenCalled();

    // Confirm dispatches the exact activate_ability command
    fireEvent.click(sealActionBtn);
    fireEvent.click(screen.getByRole('button', { name: '确认发动令咒' }));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toMatchObject({
      type: 'client:dispatch_command',
      command: {
        type: 'activate_ability',
        cardInstanceId: sealInstanceId,
        abilityId: 'command_spell.power_boost',
      },
    });
    unmount();
  });

  it('renders prominent server-backed Cancel Activation and Undo Step buttons and dispatches undo_last_action', () => {
    const room = createMatchRoom({ roomId: 'ROOM-T2-UNDO', hostClientId: 'host', hostName: '房主', seed: 20261228 });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.startMatch('host');
    const view = structuredClone(room.getProjection('host'));
    const match = view.match!;
    const selfId = view.viewer.playerId!;
    match.priorityPlayerId = selfId;
    match.phase = 'battle';
    match.directives = [];

    const chooseLegal = {
      type: 'choose_target' as const,
      decisionId: 'dec-t2-cancel',
      min: 1,
      max: 1,
      candidates: ['opt-1'],
    };
    match.view.legalActions = [
      chooseLegal,
      { type: 'undo_last_action', mode: 'cancel_decision', labelZh: '取消本次发动' },
    ];
    match.view.pendingDecision = {
      id: chooseLegal.decisionId,
      min: 1,
      max: 1,
      candidates: ['opt-1'],
    };
    match.interactionWindows = [
      {
        id: chooseLegal.decisionId,
        kind: 'target',
        title: '战斗阶段技能：选择目标',
        controllerId: selfId,
        min: 1,
        max: 1,
        candidates: [{ id: 'opt-1', label: '目标 A', kind: 'option' }],
        legalActions: [chooseLegal],
      },
    ];

    const { client, send } = makeClient(view);
    const { unmount } = render(
      <V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />,
    );

    const cancelDecisionBtn = screen.getByTestId('v3-cancel-decision-btn');
    expect(cancelDecisionBtn.textContent).toContain('取消本次发动');
    const dockUndoBtn = screen.getByTestId('v3-undo-last-action-btn');
    expect(dockUndoBtn.textContent).toContain('取消本次发动');

    fireEvent.click(cancelDecisionBtn);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toMatchObject({
      type: 'client:dispatch_command',
      command: { type: 'undo_last_action' },
    });
    unmount();
  });
});
