import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { targetChoiceLabel } from '../target-choice-display';
import { buildMasterSpecialDeckView } from '../../../state/master-special-deck';
import { V3MasterCoreColumn } from '../f05d/V3MasterCoreColumn';
import { V3RuleVfxOverlay } from './V3RuleVfxOverlay';
import { VfxDispatcher } from '../vfx/VfxDispatcher';
import { AnimationManager } from '../vfx/AnimationManager';
import type { CardFlightVfxItem } from '../vfx/vfx-types';

describe('Master Special Deck UI & Draw / Shuffle / Board-Flow VFX', () => {
  it('labels offered Contest Seal effects by their semantic ID, not their positions', () => {
    const window = { id: 'chaos-beast-scramble-12', controllerId: 'p1' };
    const label = (id: string, index: number) =>
      targetChoiceLabel({ id, label: id, kind: 'option' }, index, new Map(), 'p1', window);
    expect(label('mana', 2)).toBe('获得 2 魔力，并抽 1 张兽');
    expect(label('victory', 1)).toBe('本回合获胜后 +2 战果');
    expect(label('beast', 0)).toBe('额外打出一张兽');
    expect(label('move:shinto', 3)).toBe('移至新都');
    expect(targetChoiceLabel({ id:'mana',label:'mana',kind:'option' }, 0, new Map(), 'p2', window)).toBe('选项 1');
  });

  it('keeps Contest Seals separate from zero ordinary seals', () => {
    render(<V3MasterCoreColumn masterName="尼禄·卡欧斯" mana={5} commandSpells={0}
      contestSeals={{remaining:2,max:3}} vp={0} cardsById={new Map()} discardCardIds={[]}
      onOpenMasterModal={vi.fn()} onOpenDeckModal={vi.fn()} onInspectCard={vi.fn()}/>);
    expect(screen.getByRole('group', { name: '令咒（剩余 0/3）' })).toBeTruthy();
    expect(screen.getByRole('group', { name: '争夺令咒（剩余 2/3）' }).textContent).toContain('争夺令咒 2/3');
  });

  it('projects Nrvnqsr Chaos beast side deck, Kiritsugu/Kayneth independent decks, and omits ordinary masters', () => {
    const chaos = buildMasterSpecialDeckView({
      masterId: 'master.chaos',
      viewerId: 'p1',
      visibleCards: [
        { instanceId: 'chaos-1', definitionId: 'master.chaos.skill.s2', ownerPlayerId: 'p1', zone: 'definition_side_hand' },
        { instanceId: 'chaos-2', definitionId: 'master.chaos.skill.s3', ownerPlayerId: 'p1', zone: 'definition_side_discard' },
      ],
      exactSideDeckRemaining: 13,
    });
    expect(chaos).toMatchObject({
      key: 'master.chaos.beasts',
      labelZh: '兽群牌堆',
      handCardIds: ['chaos-1'],
      discardCardIds: ['chaos-2'],
      deckRemaining: 13,
      deckTotal: 15,
    });

    const kiritsugu = buildMasterSpecialDeckView({
      masterId: 'master.kiritsugu',
      viewerId: 'p1',
      visibleCards: [],
      exactIndependentDeckRemaining: 1,
    });
    expect(kiritsugu?.labelZh).toBe('御主独立牌堆');
    expect(kiritsugu?.deckTotal).toBe(1);
    expect(kiritsugu?.staticEntries?.[0]?.cardId).toBe('master.kiritsugu.deck.origin-bullet');

    const kayneth = buildMasterSpecialDeckView({
      masterId: 'master.kayneth',
      viewerId: 'p1',
      visibleCards: [],
    });
    expect(kayneth?.labelZh).toBe('御主独立牌堆');
    expect((kayneth?.staticEntries?.length ?? 0)).toBeGreaterThan(0);

    const ordinary = buildMasterSpecialDeckView({
      masterId: 'master.waver',
      viewerId: 'p1',
      visibleCards: [],
    });
    expect(ordinary).toBeUndefined();
  });

  it('renders Master Special Deck button in V3MasterCoreColumn and triggers modal callback', () => {
    const onOpenSpecial = vi.fn();
    render(
      <V3MasterCoreColumn
        masterName="尼禄·卡欧斯"
        mana={4}
        commandSpells={0}
        vp={2}
        discardCardIds={[]}
        cardsById={new Map()}
        deckRemaining={7}
        deckSize={12}
        masterSpecialDeck={{
          key: 'master.chaos.beasts',
          labelZh: '兽群牌堆',
          handCardIds: ['b1', 'b2'],
          discardCardIds: [],
          deckRemaining: 13,
          deckTotal: 15,
        }}
        onOpenMasterModal={() => {}}
        onOpenDeckModal={() => {}}
        onOpenSpecialDeckModal={onOpenSpecial}
        onInspectCard={() => {}}
      />,
    );

    const btn = screen.getByRole('button', { name: /查看兽群牌堆/ });
    expect(btn.textContent).toContain('兽群牌堆');
    expect(btn.textContent).toContain('手2');
    expect(btn.textContent).toContain('牌13');
    fireEvent.click(btn);
    expect(onOpenSpecial).toHaveBeenCalledTimes(1);
  });

  it('routes card_draw, special_draw, and deck_shuffle into AnimationManager card flights with stagger delay', () => {
    const anim = new AnimationManager();
    const dispatcher = new VfxDispatcher(anim);
    const flights: CardFlightVfxItem[] = [];
    anim.onCardFlight((f) => flights.push(f));

    const rect = { left: 10, top: 20, width: 60, height: 84 };
    dispatcher.dispatch({
      kind: 'card_draw',
      eventId: 'draw-1',
      fromRect: rect,
      toRect: { left: 200, top: 20, width: 60, height: 84 },
      delayMs: 75,
    });
    dispatcher.dispatch({
      kind: 'card_draw',
      eventId: 'special-draw-1',
      fromRect: rect,
      toRect: { left: 260, top: 20, width: 60, height: 84 },
      special: true,
      label: '兽群牌堆 +1',
      delayMs: 80,
    });
    dispatcher.dispatch({
      kind: 'deck_shuffle',
      eventId: 'shuffle-1',
      fromRect: rect,
      toRect: { left: 80, top: 20, width: 60, height: 84 },
    });

    expect(flights).toHaveLength(3);
    expect(flights[0]).toMatchObject({ kind: 'draw', delayMs: 75 });
    expect(flights[1]).toMatchObject({ kind: 'special_draw', label: '兽群牌堆 +1', delayMs: 80 });
    expect(flights[2]).toMatchObject({ kind: 'shuffle', label: '洗牌' });
  });

  it('renders merged pulses without clobbering and deduplicates already-seen pulse IDs in V3RuleVfxOverlay', () => {
    const firstBatch = [
      {
        kind: 'phase_banner' as const,
        level: 'L1' as const,
        defaultDurationMs: 420,
        id: 'phase-1',
        round: 1,
        phaseLabel: '准备阶段',
      },
      {
        kind: 'situation_event_flip' as const,
        level: 'L1' as const,
        defaultDurationMs: 420,
        id: 'sit-1',
        anchorSelector: '.non-existent',
        labelZh: '局势揭示 · 完美的流动',
      },
    ];
    const { rerender } = render(<V3RuleVfxOverlay incomingPulses={firstBatch} />);
    expect(screen.getByText(/准备阶段/)).toBeTruthy();
    expect(screen.getByText(/局势揭示 · 完美的流动/)).toBeTruthy();

    // Re-passing the same pulse IDs alongside a new one must not duplicate existing items
    rerender(
      <V3RuleVfxOverlay
        incomingPulses={[
          ...firstBatch,
          {
            kind: 'situation_event_flip',
            level: 'L1',
            defaultDurationMs: 420,
            id: 'sit-2',
            anchorSelector: '.non-existent',
            labelZh: '局势揭示 · 转机',
          },
        ]}
      />,
    );
    expect(screen.getAllByText(/局势揭示 · 完美的流动/)).toHaveLength(1);
    expect(screen.getByText(/局势揭示 · 转机/)).toBeTruthy();
  });

  it('consumes authoritative projectedSpecialDecks and remote visibleCards fallback for Kiritsugu/Kayneth', () => {
    const kaynethAuthoritative = buildMasterSpecialDeckView({
      masterId: 'master.kayneth',
      viewerId: 'p1',
      visibleCards: [],
      projectedSpecialDecks: [
        { key: 'independent-p1-kayneth', labelZh: '月灵髓液牌堆', deckCount: 0, discardCount: 3 },
      ],
    });
    expect(kaynethAuthoritative).toMatchObject({
      key: 'independent-p1-kayneth',
      labelZh: '月灵髓液牌堆',
      deckRemaining: 0,
    });

    const kiritsuguRemoteBefore = buildMasterSpecialDeckView({
      masterId: 'master.kiritsugu',
      viewerId: 'p1',
      visibleCards: [],
    });
    expect(kiritsuguRemoteBefore?.deckRemaining).toBe(1);

    const kiritsuguRemoteAfterDraw = buildMasterSpecialDeckView({
      masterId: 'master.kiritsugu',
      viewerId: 'p1',
      visibleCards: [
        {
          instanceId: 'ob-1',
          definitionId: 'master.kiritsugu.deck.origin-bullet',
          ownerPlayerId: 'p1',
          zone: 'hand',
        },
      ],
    });
    expect(kiritsuguRemoteAfterDraw?.deckRemaining).toBe(0);
  });

});
