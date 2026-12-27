import { FdPeripheralApp } from './FdPeripheralApp';
import { LocalRoomSession } from '../../session/local-room-session';
import { SaintQuartzShop } from './SaintQuartzShop';
import { createMatchRoom, type MatchRoomProjection } from '@fd/rules/match-room';
import { getMasterSaintQuartz } from '@fd/rules/core/saint-quartz';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LocalRoomRuntime } from '../../session/local-room-runtime';
import { projectRemoteRoomFixture } from '../../state/remote-room-fixture';
import { V3MasterCoreColumn } from '../v3/f05d/V3MasterCoreColumn';
import { loadCompiledCandidatePool } from '../v3/sandbox/roster-candidate-pool';
import { PeripheralDraftPage } from './PeripheralDraftPage';

const pool = loadCompiledCandidatePool();

describe('Saint Quartz 3X draft UI & Pseudo-VP display', () => {
  it('shows Saint Quartz ratings on master choices and purchase shop on servant step in saint_quartz_3x mode', () => {
    const room = createMatchRoom({ seed: 20261227, hostClientId: 'host', emptySeats: true });
    room.manageBotSeat('host', 'fill_all');
    room.startDraft('host', { mode: 'saint_quartz_3x' });

    const step1Draft = room.getProjection('host').draft!;
    const choices = step1Draft.myDraft!.masterChoices;
    const chosenMaster = [...choices].sort((a, b) => getMasterSaintQuartz(b) - getMasterSaintQuartz(a))[0]!;
    const expectedQuartz = getMasterSaintQuartz(chosenMaster);

    const onBuy = vi.fn((option: 'extra_servant' | 'extra_mana' | 'pseudo_vp') => {
      room.buySaintQuartzOption('host', option);
    });

    const { rerender } = render(
      <PeripheralDraftPage
        masters={pool.masters}
        servants={pool.servants}
        draft={step1Draft}
        reduceMotion
        animationSpeed={0}
        onPickMaster={vi.fn()}
        onPickServant={vi.fn()}
        onBuySaintQuartz={onBuy}
        onBackToPrep={vi.fn()}
      />,
    );

    expect(screen.getAllByText(new RegExp(`御主 · 圣晶石 ${expectedQuartz}`)).length).toBeGreaterThan(0);

    room.pickDraftMaster('host', chosenMaster);
    const step2Draft = room.getProjection('host').draft!;
    rerender(
      <PeripheralDraftPage
        masters={pool.masters}
        servants={pool.servants}
        draft={step2Draft}
        reduceMotion
        animationSpeed={0}
        onPickMaster={vi.fn()}
        onPickServant={vi.fn()}
        onBuySaintQuartz={onBuy}
        onBackToPrep={vi.fn()}
      />,
    );

    expect(screen.getByText(`✦ 圣晶石：${expectedQuartz}`)).toBeInTheDocument();
    const buyPseudoBtn = screen.getByRole('button', { name: '伪战果 +1（1 石）' });
    fireEvent.click(buyPseudoBtn);
    expect(onBuy).toHaveBeenCalledWith('pseudo_vp');

    const afterBuyDraft = room.getProjection('host').draft!;
    rerender(
      <PeripheralDraftPage
        masters={pool.masters}
        servants={pool.servants}
        draft={afterBuyDraft}
        reduceMotion
        animationSpeed={0}
        onPickMaster={vi.fn()}
        onPickServant={vi.fn()}
        onBuySaintQuartz={onBuy}
        onBackToPrep={vi.fn()}
      />,
    );

    expect(screen.getByText(`✦ 圣晶石：${expectedQuartz - 1}`)).toBeInTheDocument();
    expect(screen.getByText('伪战果 +1（仅淘汰生效）')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '伪战果 +1（2 石）' })).toBeInTheDocument();
  });

  it('hides Saint Quartz shop in classic draft mode', () => {
    const room = createMatchRoom({ seed: 20261228, hostClientId: 'host', emptySeats: true });
    room.manageBotSeat('host', 'fill_all');
    room.startDraft('host', { mode: 'classic', servantChoiceCount: 3 });
    const masterId = room.getProjection('host').draft!.myDraft!.masterChoices[0]!;
    room.pickDraftMaster('host', masterId);

    render(
      <PeripheralDraftPage
        masters={pool.masters}
        servants={pool.servants}
        draft={room.getProjection('host').draft!}
        reduceMotion
        animationSpeed={0}
        onPickMaster={vi.fn()}
        onPickServant={vi.fn()}
        onBuySaintQuartz={vi.fn()}
        onBackToPrep={vi.fn()}
      />,
    );

    expect(screen.queryByRole('region', { name: '圣晶石消费' })).toBeNull();
  });

  it('forwards pseudoVp in projectRemoteRoomFixture and renders （+x） only when > 0', () => {
    const projection = {
      viewer: { playerId: 'p1' },
      seats: [{ playerId: 'p1', displayName: '测试御主', ready: true }],
      match: {
        round: 8,
        phase: 'action',
        priorityPlayerId: 'p1',
        view: {
          players: [{ id: 'p1', seat: 1, vp: 18, pseudoVp: 2, mana: 8, masterCardId: 'master.test', handCount: 3, deckCount: 9 }],
          cards: [],
          legalActions: [],
          stagedAttacks: [],
        },
        interactionWindows: [],
        directives: [],
        zones: [],
        logs: [],
        replay: [],
      },
    } as unknown as MatchRoomProjection;

    const fixture = projectRemoteRoomFixture(projection)!;
    expect(fixture.players[0]?.pseudoVp).toBe(2);

    const noop = vi.fn();
    const { rerender } = render(
      <V3MasterCoreColumn
        masterName="韦伯"
        mana={8}
        commandSpells={3}
        vp={18}
        pseudoVp={fixture.players[0]?.pseudoVp}
        discardCardIds={[]}
        cardsById={new Map()}
        onOpenMasterModal={noop}
        onOpenDeckModal={noop}
        onInspectCard={noop}
      />,
    );
    expect(screen.getByLabelText('战果 18（+2）')).toHaveTextContent('（+2）');

    rerender(
      <V3MasterCoreColumn
        masterName="韦伯"
        mana={8}
        commandSpells={3}
        vp={18}
        pseudoVp={0}
        discardCardIds={[]}
        cardsById={new Map()}
        onOpenMasterModal={noop}
        onOpenDeckModal={noop}
        onInspectCard={noop}
      />,
    );
    expect(screen.getByLabelText('战果 18')).not.toHaveTextContent('（+');
  });

  it('supports saint_quartz_3x and client:buy_saint_quartz_option in LocalRoomRuntime', () => {
    const runtime = LocalRoomRuntime.create({
      roomId: 'FD-LOCAL-SQ',
      roomName: '本地3X',
      seed: 20261229,
      hostClientId: 'host',
      hostName: '房主',
    });
    const startRes = runtime.dispatch({ type: 'client:start_draft', mode: 'saint_quartz_3x', masterChoiceCount: 3 });
    expect(startRes.kind).toBe('projection');
    if (startRes.kind !== 'projection') return;
    expect(startRes.projection.draft?.mode).toBe('saint_quartz_3x');

    const masterChoices = startRes.projection.draft?.myDraft?.masterChoices ?? [];
    const chosenMaster = [...masterChoices].sort((a, b) => getMasterSaintQuartz(b) - getMasterSaintQuartz(a))[0]!;
    const pickMasterRes = runtime.dispatch({ type: 'client:draft_pick_master', masterId: chosenMaster });
    expect(pickMasterRes.kind).toBe('projection');
    if (pickMasterRes.kind !== 'projection') return;
    expect(pickMasterRes.projection.draft?.myDraft?.servantChoices).toHaveLength(1);

    const buyRes = runtime.dispatch({ type: 'client:buy_saint_quartz_option', option: 'pseudo_vp' });
    expect(buyRes.kind).toBe('projection');
    if (buyRes.kind !== 'projection') return;
    expect(buyRes.projection.draft?.myDraft?.purchased?.pseudo_vp).toBe(1);

    const servantId = buyRes.projection.draft?.myDraft?.servantChoices[0]!;
    const pickServantRes = runtime.dispatch({ type: 'client:draft_pick_servant', servantId });
    expect(pickServantRes.kind).toBe('projection');
    if (pickServantRes.kind !== 'projection') return;
    expect(pickServantRes.projection.status).toBe('running');
    const selfPlayer = pickServantRes.projection.match?.view.players.find(
      (p) => p.id === pickServantRes.projection.viewer.playerId,
    );
    expect(selfPlayer?.pseudoVp).toBe(1);
  });
});


describe('圣晶石购点回执', () => {
  function setup() {
    const room = createMatchRoom({ seed: 100001, hostClientId: 'host', emptySeats: true });
    room.manageBotSeat('host', 'fill_all');
    room.startDraft('host', { mode: 'saint_quartz_3x' });
    room.pickDraftMaster('host', 'master.taiga');
    const draft = () => room.getProjection('host').draft!;
    return { room, draft };
  }

  it('only reports a purchase after an own-seat projection confirms the spend', () => {
    const { room, draft } = setup();
    const buy = vi.fn();
    const shop = (pending = false) => <SaintQuartzShop draft={draft()} pending={pending} buy={buy}/>;
    const view = render(shop());
    const draw = screen.getByRole('button', { name: '再抽 1 名从者（1 石）' });
    fireEvent.click(draw);
    view.rerender(shop(true));
    expect(draw).toBeDisabled();
    expect(screen.queryByText(/已购入/)).toBeNull();
    expect(screen.getByText('✦ 圣晶石：10')).toBeVisible();
    room.buySaintQuartzOption('host', 'extra_servant');
    view.rerender(shop());
    expect(screen.getByText(/已购入.*再抽.*−1 石/)).toBeVisible();
    expect(screen.getByText('候选 2 名')).toBeVisible();
    expect(screen.getByRole('button', { name: '再抽 1 名从者（2 石）' })).toBeEnabled();
    expect(screen.getByRole('button', { name: '开局魔力 +1（1 石）' })).toBeEnabled();
  });

  it('disables exhausted draws, keeps zero explicit and avoids replaying historical purchases', () => {
    const { room, draft } = setup();
    const view = render(<SaintQuartzShop draft={{...draft(), remainingServantPoolCount:0}} pending={false} buy={vi.fn()}/>);
    expect(screen.getByRole('button', {name:/再抽/})).toBeDisabled();
    expect(screen.getByText(/从者池已空/)).toBeVisible();
    view.unmount();
    for(let i=0;i<4;i++) room.buySaintQuartzOption('host','extra_servant');
    render(<SaintQuartzShop draft={draft()} pending={false} buy={vi.fn()}/>);
    expect(screen.getByText('✦ 圣晶石：0')).toBeVisible();
    expect(screen.getByText('候选 5 名')).toBeVisible();
    expect(screen.queryByText(/已购入/)).toBeNull();
    screen.getAllByRole('button').forEach(button => expect(button).toBeDisabled());
  });
});

it('keeps the purchase locked through a slow projection and reconciles the late response', async () => {
  const original = LocalRoomSession.prototype.dispatch;
  let release: (()=>void) | undefined;
  let orders = 0;
  const dispatch = vi.spyOn(LocalRoomSession.prototype,'dispatch').mockImplementation(function(this: LocalRoomSession, message) {
    if (message.type==='client:buy_saint_quartz_option') {
      orders++;
      release = ()=>original.call(this,message);
    } else original.call(this,message);
  });
  try {
    window.localStorage.setItem('fd.peripheral.settings.v1', JSON.stringify({reduceMotion:true}));
    render(<FdPeripheralApp/>);
    fireEvent.click(screen.getByRole('button',{name:/单人离线对战/}));
    fireEvent.click(screen.getByRole('button',{name:/创建房间/}));
    fireEvent.click(await screen.findByRole('button',{name:/圣晶石 3X/}));
    fireEvent.click(screen.getByRole('button',{name:/开始抽卡选人/}));
    fireEvent.click((await screen.findAllByRole('radio',{name:/圣晶石 [1-9]/}))[0]!);
    fireEvent.click(screen.getByRole('button',{name:/锁定御主/}));
    const buy = await screen.findByRole('button',{name:/开局魔力/});
    vi.useFakeTimers();
    fireEvent.click(buy);
    act(()=>{vi.advanceTimersByTime(6100);});
    expect(screen.getByText(/购点仍在处理中/)).toBeVisible();
    expect(buy).toBeDisabled();
    fireEvent.click(buy);
    expect(orders).toBe(1);
    vi.useRealTimers();
    release!();
    expect(await screen.findByText(/已购入.*开局魔力/)).toBeVisible();
    expect(screen.queryByText(/购点仍在处理中/)).toBeNull();
  } finally {
    vi.useRealTimers();
    dispatch.mockRestore();
  }
});
