import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BoardSlots } from './BoardSlots';
import { V3EventDiscard } from './event-discard';

afterEach(cleanup);

describe('V3EventDiscard', () => {
  it('shows empty state and restores focus to trigger on Escape', () => {
    render(<V3EventDiscard cardIds={[]} cardsById={new Map()} onInspect={vi.fn()} />);

    const trigger = screen.getByRole('button', { name: '事件弃牌 0' });
    fireEvent.click(trigger);

    const dialog = screen.getByRole('dialog', { name: '事件弃牌堆' });
    expect(within(dialog).getByText('当前事件弃牌堆为空')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: '事件弃牌堆' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('lists discarded event cards from the catalog and calls onInspect when clicked', () => {
    const onInspect = vi.fn();
    render(
      <V3EventDiscard
        cardIds={['event.moon_holy_grail.intimidation', 'event.fuyuki.mana_exhaustion']}
        cardsById={new Map()}
        onInspect={onInspect}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: '事件弃牌 2' }));
    const dialog = screen.getByRole('dialog', { name: '事件弃牌堆' });
    expect(within(dialog).getByText('事件弃牌堆 · 2 张')).toBeInTheDocument();

    const buttons = within(dialog).getAllByRole('button', { name: /^查看已弃置事件 / });
    expect(buttons).toHaveLength(2);

    fireEvent.click(buttons[0]!);
    expect(onInspect).toHaveBeenCalledTimes(1);
    expect(onInspect.mock.calls[0]![0]).toMatchObject({
      instanceId: 'event.moon_holy_grail.intimidation',
      definitionId: 'event.moon_holy_grail.intimidation',
      name: '恫吓',
      cardType: '事件牌',
      zone: 'event_discard',
    });
    expect(onInspect.mock.calls[0]![0].rulesSummaryZh).toContain('特殊攻击于此战场禁止打出');
  });
});

describe('BoardSlots moon_holy_grail', () => {
  it('displays +4/+2/+1 terrain slots and Moon Cancer combat vs +2 mana rule details', () => {
    render(
      <BoardSlots
        id="moon_holy_grail"
        name="月之圣杯"
        residents={[]}
        contestVp={3}
        sourceNames={new Map()}
      />,
    );

    expect(screen.getByText('有Moon Cancer时开战·否则回2魔')).toBeInTheDocument();
    expect(screen.getByText('地利 +4')).toBeInTheDocument();
    expect(screen.getByText('地利 +2')).toBeInTheDocument();
    expect(screen.getByText('地利 +1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '查看月之圣杯位置与收益' }));
    expect(screen.getByText(/仅当 Moon Cancer 职介从者处于此地时发生战斗结算/)).toBeInTheDocument();
  });
});
