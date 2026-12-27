import { createMatchRoom, type MatchRoomProjection } from '@fd/rules/match-room';
import { getMasterSaintQuartz } from '@fd/rules/core/saint-quartz';
import { fireEvent, render, screen } from '@testing-library/react';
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
