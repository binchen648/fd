import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { BattlefieldPrototypeStudio } from './BattlefieldPrototypeStudio';

describe('BattlefieldPrototypeStudio', () => {
  it('switches across all 4 structurally distinct battlefield templates', async () => {
    const user = userEvent.setup();
    render(<BattlefieldPrototypeStudio />);

    expect(
      screen.getByRole('main', { name: '当前战场模板：古典圣杯仪式盘' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /环形灵脉星盘/ }));
    expect(
      screen.getByRole('main', { name: '当前战场模板：环形灵脉星盘' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('灵脉星盘核心')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /多地点战术分轨版图/ }));
    expect(
      screen.getByRole('main', { name: '当前战场模板：多地点战术分轨版图' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('主战线（战场区）')).toBeInTheDocument();
    expect(screen.getByLabelText('战术支援线（非战场区）')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /月杯／异界领域战场/ }));
    expect(
      screen.getByRole('main', { name: '当前战场模板：月杯／异界领域战场' }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('现世灵脉地平线')).toBeInTheDocument();
  });

  it('adapts dynamically across 3, 4, 5, and 7 locations and supports live add/remove', async () => {
    const user = userEvent.setup();
    render(<BattlefieldPrototypeStudio />);

    expect(screen.getAllByRole('article')).toHaveLength(4);

    await user.click(screen.getByRole('button', { name: '少量(3)' }));
    expect(screen.getAllByRole('article')).toHaveLength(3);

    await user.click(screen.getByRole('button', { name: '含月杯(5)' }));
    expect(screen.getAllByRole('article')).toHaveLength(5);
    expect(screen.getByLabelText('地点：月之圣杯')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '多地点(7)' }));
    expect(screen.getAllByRole('article')).toHaveLength(7);

    await user.click(screen.getByRole('button', { name: '+ 新增地点' }));
    expect(screen.getAllByRole('article')).toHaveLength(8);

    await user.click(screen.getByRole('button', { name: '- 移除地点' }));
    expect(screen.getAllByRole('article')).toHaveLength(7);
  });

  it('supports card selection, non-occluding preview, playing to a legal battlefield, and combat state distinction', async () => {
    const user = userEvent.setup();
    render(<BattlefieldPrototypeStudio />);

    const inspector = screen.getByLabelText('卡牌信息检视窗（不遮挡中央战场）');
    await user.hover(screen.getByRole('listitem', { name: '手牌 迦勒底亚斯' }));
    expect(inspector).toHaveTextContent('纯效果牌（无威力值）');

    await user.click(screen.getByRole('listitem', { name: '手牌 魔术攻击 5' }));
    await user.click(screen.getByLabelText('地点：深山町'));
    await user.click(screen.getByRole('button', { name: /打出「魔术攻击 5」至 深山町/ }));

    expect(
      within(screen.getByLabelText('地点：深山町')).getByLabelText('深山町已打出卡牌'),
    ).toHaveTextContent('魔术攻击 5');

    await user.click(screen.getByRole('button', { name: '败北≠淘汰' }));
    expect(screen.getAllByText(/本回合败北·仍参战/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/VP 淘汰（只读观战）/).length).toBeGreaterThan(0);
  });
});
