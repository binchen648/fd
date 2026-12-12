import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { SituationEffectBar } from './SituationEffectBar';
import type { InspectableCard } from '../state/playtest-fixture-loader';

const card: InspectableCard = {
  instanceId: 'situation-example',
  definitionId: 'situation.furious',
  name: '怒不可遏',
  cardType: '局势牌',
  ownerLabel: '公共区域',
  visibility: '公开',
  rulesSummaryZh: '力量攻击于深山町和新都获得威力+2。',
};

const effects = [
  {
    id: 'power',
    sourceId: card.definitionId,
    label: '力量攻击 +2',
    detail: '深山町和新都的每张力量攻击获得加成。',
    kind: 'power' as const,
    status: 'active' as const,
  },
  {
    id: 'mana',
    sourceId: card.definitionId,
    label: '恢复魔力 +2',
    detail: '回合开始获得魔力，按个人规则结算。',
    kind: 'resource' as const,
    status: 'resolved' as const,
  },
];

describe('public situation effect rail', () => {
  it('opens the original card from real buttons and labels duration versus resolved grants', () => {
    const inspect = vi.fn();
    render(<SituationEffectBar card={card} effects={effects} onInspect={inspect} />);
    const button = screen.getByRole('button', { name: /怒不可遏.*力量攻击/ });
    expect(button).toHaveAttribute('title', expect.stringContaining('深山町和新都'));
    expect(screen.getByText('本回合')).toBeInTheDocument();
    expect(screen.getByText('已结算')).toBeInTheDocument();
    fireEvent.click(button);
    expect(inspect).toHaveBeenCalledWith(card);
  });

  it('opens the original card when clicking the source card chip', () => {
    const inspect = vi.fn();
    render(<SituationEffectBar card={card} effects={effects} onInspect={inspect} />);
    const sourceBtn = screen.getByRole('button', { name: /查看当前局势原卡：怒不可遏/ });
    fireEvent.click(sourceBtn);
    expect(inspect).toHaveBeenCalledWith(card);
  });

  it('shows authoritative detail tooltip on hover/focus and clears on mouse leave', () => {
    render(<SituationEffectBar card={card} effects={effects} onInspect={() => {}} />);
    const button = screen.getByRole('button', { name: /怒不可遏.*力量攻击/ });
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();

    fireEvent.mouseEnter(button);
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip).toHaveTextContent('深山町和新都的每张力量攻击获得加成。');
    expect(tooltip).toHaveTextContent('来源：怒不可遏');

    fireEvent.mouseLeave(screen.getByLabelText('局势公共效果'));
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('does not invent missing effects and clears old effect buttons when projection changes', () => {
    const { rerender } = render(<SituationEffectBar card={card} effects={effects} onInspect={() => {}} />);
    rerender(<SituationEffectBar card={card} effects={[]} onInspect={() => {}} />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('distinguishes an unresolved opening event from a completed placement', () => {
    render(
      <SituationEffectBar
        card={card}
        effects={[{ ...effects[1]!, kind: 'event', status: 'pending' }]}
        onInspect={() => {}}
      />,
    );
    expect(screen.getByText('结算中')).toBeInTheDocument();
    expect(screen.queryByText('已结算')).not.toBeInTheDocument();
  });
});

describe('situation prominence and keyboard inspection', () => {
  const prohibition = { ...effects[0]!, id: 'entry', label: '新都关闭', kind: 'restriction' as const };
  it('puts active restrictions before resource and event history without changing the projection', () => {
    const incoming = [effects[1]!, effects[0]!, prohibition];
    const expected = ['mana', 'power', 'entry'];
    render(<SituationEffectBar card={card} effects={incoming} onInspect={() => {}} />);
    const labels = screen.getAllByRole('listitem').map(item => item.textContent);
    expect(labels[0]).toContain('新都关闭');
    expect(labels[1]).toContain('力量攻击 +2');
    expect(labels[2]).toContain('恢复魔力 +2');
    expect(incoming.map(effect => effect.id)).toEqual(expected);
  });

  it('restores the keyboard detail when the pointer leaves, and dismisses it when inspecting', () => {
    const inspect = vi.fn();
    render(<SituationEffectBar card={card} effects={effects} onInspect={inspect} />);
    const power = screen.getByRole('button', { name: /怒不可遏.*力量攻击/ });
    const mana = screen.getByRole('button', { name: /怒不可遏.*恢复魔力/ });
    fireEvent.focus(power);
    fireEvent.mouseEnter(mana);
    expect(screen.getByRole('tooltip')).toHaveTextContent('回合开始获得魔力');
    fireEvent.mouseLeave(screen.getByLabelText('局势公共效果'));
    expect(screen.getByRole('tooltip')).toHaveTextContent('深山町和新都');
    fireEvent.click(power);
    expect(inspect).toHaveBeenCalledWith(card);
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });
});
