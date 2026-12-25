import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { createMatchRoom } from '@fd/rules/match-room';
import { interactionFace, targetChoiceLabel } from './target-choice-display';
import { V3PhaseAbilityPanel } from './V3PhaseAbilityPanel';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';
import { V3FlippableAttackCard } from './f06b/V3FlippableAttackCard';
import { RemoteMatchRoomClient, type RemoteRoomListener } from '../../state/match-room-client';
import { projectRemoteRoomFixture } from '../../state/remote-room-fixture';
import type { ClientAvailableAction, ClientInteractionWindow, InspectableCard } from '../../state/playtest-fixture-loader';

function makeCard(overrides: Partial<InspectableCard>): InspectableCard {
  return {
    instanceId: 'card-1',
    definitionId: 'basic.strength.3',
    name: '力量攻击3',
    cardType: '手牌',
    cardRole: 'combat_card',
    zone: 'hand',
    ownerLabel: 'p2',
    visibility: '公开',
    rulesSummaryZh: '基础攻击',
    revealPolicy: '公开',
    ...overrides,
  };
}

describe('Batch 1: Choice delivery, privacy boundaries, budget & deadlock guards', () => {
  it('allows grantedPeek ("获准查看") and authorized non-table labels, while strictly masking unauthorized hidden cards', () => {
    const peeked = makeCard({ instanceId: 'opp-peek', name: '投影魔术', visibility: '获准查看' });
    const hidden = makeCard({ instanceId: 'opp-hidden', definitionId: 'opp-hidden', name: '暗置卡', visibility: '暗置' });
    const cards = new Map<string, InspectableCard>([
      [peeked.instanceId, peeked],
      [hidden.instanceId, hidden],
    ]);
    const ownWin = { id: 'dec-1', controllerId: 'p1', abilityId: 'test.peek' };

    expect(interactionFace(peeked, 'p1')).toBe(peeked);
    expect(interactionFace(peeked, undefined)).toBeUndefined();
    expect(interactionFace(hidden, 'p1')).toBeUndefined();

    // Authorized grantedPeek card shows real face name
    expect(
      targetChoiceLabel({ id: 'opp-peek', label: '投影魔术', kind: 'card', zone: 'hand' }, 0, cards, 'p1', ownWin),
    ).toBe('投影魔术');

    // Authorized non-table zones (independent_deck / definition_side_deck) trust server label for controller only
    expect(
      targetChoiceLabel({ id: 'auction-1', label: '黄金律', kind: 'card', zone: 'independent_deck' }, 0, cards, 'p1', ownWin),
    ).toBe('黄金律');
    expect(
      targetChoiceLabel({ id: 'beast-1', label: '巨鲨', kind: 'card', zone: 'definition_side_deck' }, 1, cards, 'p1', ownWin),
    ).toBe('巨鲨');
    // Chinese option ID where label === id preserves Chinese text
    expect(
      targetChoiceLabel({ id: '力量', label: '力量', kind: 'option' }, 0, cards, 'p1', ownWin),
    ).toBe('力量');

    // PRIVACY REDLINE: unauthorized hidden card NEVER leaks candidate.label
    expect(
      targetChoiceLabel({ id: 'opp-hidden', label: '绝密宝具真名', kind: 'card', zone: 'hand' }, 0, cards, 'p1', ownWin),
    ).toBe('暗置牌 1');
    // Spectator / non-controller NEVER sees non-table candidate.label
    expect(
      targetChoiceLabel({ id: 'auction-1', label: '黄金律', kind: 'card', zone: 'independent_deck' }, 0, cards, 'p2', ownWin),
    ).toBe('暗置牌 1');
    // Non-allowlisted deck card absent from cardsById NEVER leaks label
    expect(
      targetChoiceLabel({ id: 'opp-deck-1', label: '对手牌库秘密牌', kind: 'card', zone: 'deck' }, 2, cards, 'p1', ownWin),
    ).toBe('暗置牌 3');
    // English opaque option ID still falls back safely
    expect(
      targetChoiceLabel({ id: 'opaque_option_id', label: 'opaque_option_id', kind: 'option' }, 1, cards, 'p1', ownWin),
    ).toBe('选项 2');
  });

  it('enforces server playBudget quotes, disables unquoted/over-budget cards, and restores budget on deselect', () => {
    const c1 = makeCard({ instanceId: 'c1', name: '重击A' });
    const c2 = makeCard({ instanceId: 'c2', name: '重击B' });
    const c3 = makeCard({ instanceId: 'c3', name: '轻击C' });
    const c4 = makeCard({ instanceId: 'c4', name: '无报价D' });
    const cardsById = new Map<string, InspectableCard>([c1, c2, c3, c4].map((c) => [c.instanceId, c]));

    const chooseAction: ClientAvailableAction = {
      actionId: 'choose:0',
      kind: 'respond',
      ownerPlayerId: 'p1',
      label: '确认选择',
      minTargets: 0,
      maxTargets: 3,
      backendCommand: { type: 'choose_target', decisionId: 'dec-budget', selectedIds: [] },
    };
    const win: ClientInteractionWindow = {
      id: 'dec-budget',
      kind: 'target',
      title: '选择要打出的牌',
      controllerId: 'p1',
      min: 0,
      max: 3,
      playBudget: { mana: 4, costs: { c1: 3, c2: 2, c3: 1 } },
      actions: [chooseAction],
      candidates: [
        { id: 'c1', label: '重击A', kind: 'card', zone: 'hand' },
        { id: 'c2', label: '重击B', kind: 'card', zone: 'hand' },
        { id: 'c3', label: '轻击C', kind: 'card', zone: 'hand' },
        { id: 'c4', label: '无报价D', kind: 'card', zone: 'hand' },
      ],
    };

    const Wrapper = () => {
      const [selected, setSelected] = React.useState<Record<string, string[]>>({});
      return (
        <V3PhaseAbilityPanel
          phaseLabel="行动阶段"
          viewerPlayerId="p1"
          interactionWindows={[win]}
          availableActions={[chooseAction]}
          cardsById={cardsById}
          cardZoneLabelById={new Map()}
          selectedTargetsByWindow={selected}
          isSubmitting={false}
          onToggleCandidate={(wid: string, cid: string, max?: number) =>
            setSelected((prev) => {
              const cur = prev[wid] ?? [];
              const next = cur.includes(cid) ? cur.filter((x) => x !== cid) : [...cur, cid].slice(0, max ?? 1);
              return { ...prev, [wid]: next };
            })
          }
          onDispatchAction={vi.fn()}
          onInspectCard={vi.fn()}
        />
      );
    };

    render(<Wrapper />);
    const btnC1 = screen.getByRole('button', { name: /重击A/ });
    const btnC2 = screen.getByRole('button', { name: /重击B/ });
    const btnC3 = screen.getByRole('button', { name: /轻击C/ });
    const btnC4 = screen.getByRole('button', { name: /无报价D/ });

    // Unquoted card is disabled immediately
    expect(btnC4).toBeDisabled();
    expect(btnC1).not.toBeDisabled();
    expect(btnC2).not.toBeDisabled();

    // Pick c1 (cost 3): remaining budget is 1, so c2 (cost 2) becomes disabled while c3 (cost 1) remains enabled
    fireEvent.click(btnC1);
    expect(screen.getByText(/魔力预算 3 \/ 4（剩余 1）/)).toBeInTheDocument();
    expect(btnC2).toBeDisabled();
    expect(btnC3).not.toBeDisabled();

    // Deselect c1: budget rolls back to 4, c2 becomes selectable again
    fireEvent.click(btnC1);
    expect(screen.getByText(/魔力预算 0 \/ 4（剩余 4）/)).toBeInTheDocument();
    expect(btnC2).not.toBeDisabled();
  });

  it('accepts a zero-cost mandatory play at zero mana and still blocks a positive-cost alternative', () => {
    const free = makeCard({ instanceId:'free', name:'Free attack', ownerLabel:'p1' });
    const paid = makeCard({ instanceId:'paid', name:'Paid attack', ownerLabel:'p1' });
    const action:ClientAvailableAction={actionId:'choose:zero',kind:'respond',ownerPlayerId:'p1',
      label:'Confirm choice',minTargets:1,maxTargets:1,
      backendCommand:{type:'choose_target',decisionId:'zero-budget',selectedIds:[]}};
    const win:ClientInteractionWindow={id:'zero-budget',kind:'target',title:'Select attack',controllerId:'p1',min:1,max:1,
      playBudget:{mana:0,costs:{free:0,paid:1}},actions:[action],
      candidates:[{id:'free',label:'Free attack',kind:'card',zone:'hand'},{id:'paid',label:'Paid attack',kind:'card',zone:'hand'}]};
    const dispatch=vi.fn();
    const Wrapper=()=>{
      const [selected,setSelected]=React.useState<Record<string,string[]>>({});
      return <V3PhaseAbilityPanel phaseLabel="Action" viewerPlayerId="p1" interactionWindows={[win]}
        availableActions={[action]} cardsById={new Map([[free.instanceId,free],[paid.instanceId,paid]])}
        cardZoneLabelById={new Map()} selectedTargetsByWindow={selected} isSubmitting={false}
        onToggleCandidate={(wid,cid)=>setSelected({[wid]:[cid]})} onDispatchAction={dispatch} onInspectCard={vi.fn()} />;
    };
    render(<Wrapper/>);
    const freeButton=screen.getByRole('button',{name:/Free attack/});
    expect(freeButton).not.toBeDisabled();
    expect(screen.getByRole('button',{name:/Paid attack/})).toBeDisabled();
    const confirm=screen.getByRole('button',{name:/Confirm choice|确认选择/});
    expect(confirm).toBeDisabled();
    fireEvent.click(freeButton);
    expect(confirm).not.toBeDisabled();
    fireEvent.click(confirm);
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({
      backendCommand:{type:'choose_target',decisionId:'zero-budget',selectedIds:['free']},
    }));
  });

  it('enforces card::zone composite exclusivity in V3PhaseAbilityPanel and blocks duplicate prefixes', () => {
    const chooseAction: ClientAvailableAction = {
      actionId: 'choose:0',
      kind: 'respond',
      ownerPlayerId: 'p1',
      label: '确认选择',
      minTargets: 2,
      maxTargets: 2,
      backendCommand: { type: 'choose_target', decisionId: 'dec-valk', selectedIds: [] },
    };
    const win: ClientInteractionWindow = {
      id: 'dec-valk',
      kind: 'target',
      title: '少女降临',
      controllerId: 'p1',
      min: 2,
      max: 2,
      actions: [chooseAction],
      candidates: [
        { id: 'card.x-commanderortlinde::hand', label: '奥特琳德 → 手牌', kind: 'option' },
        { id: 'card.x-commanderortlinde::attack_area', label: '奥特琳德 → 攻击区', kind: 'option' },
        { id: 'card.x-commanderhildr::hand', label: '希露德 → 手牌', kind: 'option' },
        { id: 'card.x-commanderhildr::attack_area', label: '希露德 → 攻击区', kind: 'option' },
      ],
    };

    // If duplicate prefix somehow exists in selectedIds, confirm is disabled
    render(
      <V3PhaseAbilityPanel
        phaseLabel="前哨阶段"
        viewerPlayerId="p1"
        interactionWindows={[win]}
        availableActions={[chooseAction]}
        cardsById={new Map()}
        cardZoneLabelById={new Map()}
        selectedTargetsByWindow={{ 'dec-valk': ['card.x-commanderortlinde::hand', 'card.x-commanderortlinde::attack_area'] }}
        isSubmitting={false}
        onToggleCandidate={vi.fn()}
        onDispatchAction={vi.fn()}
        onInspectCard={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: '确认选择' })).toBeDisabled();
  });

  it('distinguishes target-selection mode from inspect mode on V3FlippableAttackCard without leaking hidden cards', () => {
    const publicCard = makeCard({ instanceId: 'atk-pub', name: '炽天覆七重圆环', zone: 'attack_area', visibility: '公开' });
    const hiddenCard = makeCard({ instanceId: 'atk-hid', definitionId: 'atk-hid', name: '暗置卡', zone: 'attack_area', visibility: '暗置' });
    const onInspect = vi.fn();
    const onToggle = vi.fn();

    const { rerender } = render(
      <V3FlippableAttackCard
        cardId={publicCard.instanceId}
        card={publicCard}
        choiceIndex={0}
        choiceSelected={false}
        onInspect={onInspect}
        onToggleTarget={onToggle}
      />,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(onToggle).toHaveBeenCalledWith('atk-pub');
    expect(onInspect).not.toHaveBeenCalled();

    // Hidden opponent card in target-selection mode is clickable to toggle target, with zero secret leak
    onToggle.mockClear();
    rerender(
      <V3FlippableAttackCard
        cardId={hiddenCard.instanceId}
        card={hiddenCard}
        choiceIndex={1}
        choiceSelected={false}
        onInspect={onInspect}
        onToggleTarget={onToggle}
      />,
    );
    const hiddenBtn = screen.getByRole('button', { name: '本轮战场出牌：暗置卡 · 点击选中目标' });
    fireEvent.click(hiddenBtn);
    expect(onToggle).toHaveBeenCalledWith('atk-hid');
    expect(onInspect).not.toHaveBeenCalled();

    // Out of target-selection mode, public card opens inspector
    rerender(
      <V3FlippableAttackCard
        cardId={publicCard.instanceId}
        card={publicCard}
        choiceIndex={-1}
        onInspect={onInspect}
      />,
    );
    fireEvent.click(screen.getByRole('button'));
    expect(onInspect).toHaveBeenCalledWith(publicCard);
  });

  it('emits local server:error instead of silently dropping sends when RemoteMatchRoomClient socket is not ready', () => {
    const client = new RemoteMatchRoomClient({
      httpBaseUrl: 'http://127.0.0.1:8787',
      wsBaseUrl: 'ws://127.0.0.1:8787',
      roomId: 'R1',
      clientId: 'c1',
      reconnectToken: 'tok',
    });
    const received: unknown[] = [];
    client.subscribe((msg) => received.push(msg));
    client.send({
      type: 'client:dispatch_command',
      requestId: 'req-123',
      expectedRevision: 1,
      command: { type: 'skip_normal_move' },
    });
    expect(received).toContainEqual(
      expect.objectContaining({
        type: 'server:error',
        requestId: 'req-123',
        code: 'TRANSPORT_NOT_READY',
      }),
    );
  });

  it('keeps rejection alert across plain revision bumps, auto-dismisses after 4.5s, and guards REVISION_MISMATCH resync', () => {
    vi.useFakeTimers();
    try {
      const room = createMatchRoom({ roomId: 'batch1-resync', hostClientId: 'host', hostName: '房主', seed: 91 });
      room.selectSeat('host', 1);
      room.manageBotSeat('host', 'fill_all');
      room.startMatch('host');
      const view = structuredClone(room.getProjection('host'));
      const match = view.match!;
      const selfId = view.viewer.playerId!;
      match.priorityPlayerId = selfId;
      match.phase = 'action';
      match.directives = [];
      const chooseLegal = { type: 'choose_target' as const, decisionId: 'dec-live', min: 1, max: 1, candidates: ['opt-1'] };
      match.view.legalActions = [chooseLegal];
      match.view.pendingDecision = {
        id: 'dec-live',
        min: 1,
        max: 1,
        candidates: ['opt-1'],
      };
      match.interactionWindows = [{
        id: 'dec-live',
        kind: 'target',
        title: '选择目标',
        controllerId: selfId,
        min: 1,
        max: 1,
        candidates: [{ id: 'opt-1', label: '力量', kind: 'option' }],
        legalActions: [chooseLegal],
      }];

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
      let receive!: RemoteRoomListener;
      vi.spyOn(client, 'subscribe').mockImplementation((listener) => {
        receive = listener;
        return () => {};
      });

      const { container, rerender, unmount } = render(
        <V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />,
      );
      const panel = () => container.querySelector('.v3-right-log')!;
      const confirm = () => container.querySelector<HTMLButtonElement>('[data-table-submit="choose_target"]')!;

      fireEvent.click(panel().querySelector('.v3-cand-chip')!);
      fireEvent.click(confirm());
      expect(send).toHaveBeenCalledTimes(1);
      const firstReqId = send.mock.calls[0]![0].requestId!;

      // Server responds with REVISION_MISMATCH: should show alert and trigger client:request_projection
      act(() => receive({
        type: 'server:error',
        requestId: firstReqId,
        roomId: view.roomId,
        code: 'REVISION_MISMATCH',
        message: '对局版本已更新',
      }));
      expect(screen.getByRole('alert')).toHaveTextContent('对局版本已更新');
      expect(send).toHaveBeenCalledTimes(2);
      expect(send.mock.calls[1]![0]).toMatchObject({ type: 'client:request_projection' });

      // While resync is in flight, clicking confirm again must NOT send a duplicate command
      fireEvent.click(confirm());
      expect(send).toHaveBeenCalledTimes(2);
      expect(screen.getByRole('alert')).toHaveTextContent('正在同步最新对局状态');

      // Plain revision bump (e.g. AI progressed while same window remains): alert must survive
      const bumped = structuredClone(view);
      bumped.match!.view.revision += 1;
      client.projection = bumped;
      act(() => receive({ type: 'server:projection', roomId: bumped.roomId, version: 2, projection: bumped }));
      rerender(<V3LiveRuntimeTable remoteProjection={bumped} remoteClient={client} />);
      expect(screen.getByRole('alert')).toHaveTextContent('正在同步最新对局状态');

      // After 4.5s timer, alert auto-dismisses
      act(() => vi.advanceTimersByTime(4600));
      expect(screen.queryByRole('alert')).toBeNull();
      unmount();
    } finally {
      vi.useRealTimers();
    }
  });

  it('replaces same-prefix card::zone candidate in V3LiveRuntimeTable even at max selection count', () => {
    const room = createMatchRoom({ roomId: 'batch1-valk', hostClientId: 'host', hostName: '房主', seed: 92 });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.startMatch('host');
    const view = structuredClone(room.getProjection('host'));
    const match = view.match!;
    const selfId = view.viewer.playerId!;
    match.priorityPlayerId = selfId;
    match.phase = 'action';
    match.directives = [];
    const candidates = [
      { id: 'card.x-ortlinde::hand', label: '奥特琳德 → 手牌', kind: 'option' as const },
      { id: 'card.x-ortlinde::attack_area', label: '奥特琳德 → 攻击区', kind: 'option' as const },
      { id: 'card.x-hildr::hand', label: '希露德 → 手牌', kind: 'option' as const },
      { id: 'card.x-hildr::attack_area', label: '希露德 → 攻击区', kind: 'option' as const },
    ];
    const candIds = candidates.map((c) => c.id);
    const chooseLegal = { type: 'choose_target' as const, decisionId: 'dec-valk-live', min: 2, max: 2, candidates: candIds };
    match.view.legalActions = [chooseLegal];
    match.view.pendingDecision = {
      id: 'dec-valk-live',
      min: 2,
      max: 2,
      candidates: candIds,
    };
    match.interactionWindows = [{
      id: 'dec-valk-live',
      kind: 'target',
      title: '少女降临',
      controllerId: selfId,
      min: 2,
      max: 2,
      candidates,
      legalActions: [chooseLegal],
    }];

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

    const { container, unmount } = render(
      <V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />,
    );
    const confirm = () => container.querySelector<HTMLButtonElement>('[data-table-submit="choose_target"]')!;

    // Select 2 different cards (reaches max = 2)
    fireEvent.click(screen.getByRole('button', { name: /奥特琳德 → 手牌/ }));
    fireEvent.click(screen.getByRole('button', { name: /希露德 → 手牌/ }));
    expect(confirm()).toBeEnabled();

    // Now click 奥特琳德 → 攻击区 while already at max = 2: should replace 奥特琳德 → 手牌!
    fireEvent.click(screen.getByRole('button', { name: /奥特琳德 → 攻击区/ }));
    expect(confirm()).toBeEnabled();
    fireEvent.click(confirm());
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toMatchObject({
      type: 'client:dispatch_command',
      command: {
        type: 'choose_target',
        decisionId: 'dec-valk-live',
        selectedIds: ['card.x-hildr::hand', 'card.x-ortlinde::attack_area'],
      },
    });
    unmount();
  });

  it('maps play_card actions to Chinese labels in both availableActions and interactionWindows', () => {
    const room = createMatchRoom({ roomId: 'batch1-playcard-label', hostClientId: 'host', hostName: '房主', seed: 93 });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.startMatch('host');
    const view = structuredClone(room.getProjection('host'));
    const match = view.match!;
    const selfId = view.viewer.playerId!;
    const cardId = match.view.cards.find((c) => c.ownerPlayerId === selfId)!.instanceId;
    const playUp = { type: 'play_card' as const, cardInstanceId: cardId, faceDown: false };
    const playDown = { type: 'play_card' as const, cardInstanceId: cardId, faceDown: true };
    match.view.legalActions = [playUp, playDown];
    match.interactionWindows = [{
      id: 'win-play-card',
      kind: 'response',
      title: '打出特殊牌',
      controllerId: selfId,
      legalActions: [playUp, playDown],
    }];

    const fixture = projectRemoteRoomFixture(view);
    expect(fixture).not.toBeNull();
    expect(fixture!.availableActions.map((a) => a.label)).toEqual(['打出此牌', '暗置打出']);
    expect(fixture!.interactionWindows?.[0]?.actions.map((a) => a.label)).toEqual(['打出此牌', '暗置打出']);
  });

  it('disables candidates when max === 0 and emits TRANSPORT_SEND_FAILED when socket.send throws', () => {
    const chooseAction: ClientAvailableAction = {
      actionId: 'choose:0',
      kind: 'respond',
      ownerPlayerId: 'p1',
      label: '确认选择',
      minTargets: 0,
      maxTargets: 0,
      backendCommand: { type: 'choose_target', decisionId: 'dec-zero', selectedIds: [] },
    };
    const win: ClientInteractionWindow = {
      id: 'dec-zero',
      kind: 'target',
      title: '零上限选择',
      controllerId: 'p1',
      min: 0,
      max: 0,
      actions: [chooseAction],
      candidates: [{ id: 'opt-z', label: '不可选', kind: 'option' }],
    };
    render(
      <V3PhaseAbilityPanel
        phaseLabel="行动阶段"
        viewerPlayerId="p1"
        interactionWindows={[win]}
        availableActions={[chooseAction]}
        cardsById={new Map()}
        cardZoneLabelById={new Map()}
        selectedTargetsByWindow={{}}
        isSubmitting={false}
        onToggleCandidate={vi.fn()}
        onDispatchAction={vi.fn()}
        onInspectCard={vi.fn()}
      />,
    );
    expect(screen.getByRole('button', { name: /不可选/ })).toBeDisabled();

    const client = new RemoteMatchRoomClient({
      httpBaseUrl: 'http://127.0.0.1:8787',
      wsBaseUrl: 'ws://127.0.0.1:8787',
      roomId: 'R2',
      clientId: 'c1',
      reconnectToken: 'tok',
    });
    client.connected = true;
    (client as unknown as { socket: { readyState: number; send: () => void } }).socket = {
      readyState: 1,
      send: () => { throw new Error('socket closing'); },
    };
    const received: unknown[] = [];
    client.subscribe((msg) => received.push(msg));
    client.send({
      type: 'client:dispatch_command',
      requestId: 'req-throw',
      expectedRevision: 1,
      command: { type: 'skip_normal_move' },
    });
    expect(received).toContainEqual(
      expect.objectContaining({
        type: 'server:error',
        requestId: 'req-throw',
        code: 'TRANSPORT_SEND_FAILED',
      }),
    );
  });

  it('surfaces synchronous RemoteMatchRoomClient.send local errors in V3LiveRuntimeTable alert without overwriting them', () => {
    const room = createMatchRoom({ roomId: 'batch1-sync-err', hostClientId: 'host', hostName: '房主', seed: 94 });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.startMatch('host');
    const view = structuredClone(room.getProjection('host'));
    const match = view.match!;
    const selfId = view.viewer.playerId!;
    match.priorityPlayerId = selfId;
    match.phase = 'action';
    match.directives = [];
    const chooseLegal = { type: 'choose_target' as const, decisionId: 'dec-sync-err', min: 1, max: 1, candidates: ['opt-1'] };
    match.view.legalActions = [chooseLegal];
    match.view.pendingDecision = { id: 'dec-sync-err', min: 1, max: 1, candidates: ['opt-1'] };
    match.interactionWindows = [{
      id: 'dec-sync-err',
      kind: 'target',
      title: '选择目标',
      controllerId: selfId,
      min: 1,
      max: 1,
      candidates: [{ id: 'opt-1', label: '力量', kind: 'option' }],
      legalActions: [chooseLegal],
    }];

    const client = new RemoteMatchRoomClient({
      clientId: 'host',
      reconnectToken: '',
      roomId: view.roomId,
      httpBaseUrl: '',
      wsBaseUrl: '',
    });
    client.connected = true;
    client.projection = view;
    (client as unknown as { socket: { readyState: number; send: () => void } }).socket = {
      readyState: 1,
      send: () => { throw new Error('socket closing'); },
    };

    const { container, unmount } = render(
      <V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />,
    );
    const panel = () => container.querySelector('.v3-right-log')!;
    const confirm = () => container.querySelector<HTMLButtonElement>('[data-table-submit="choose_target"]')!;
    fireEvent.click(panel().querySelector('.v3-cand-chip')!);
    fireEvent.click(confirm());

    expect(screen.getByRole('alert')).toHaveTextContent('发送指令失败，请重试');
    expect(confirm()).toBeEnabled();
    unmount();
  });
});
