import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { V3SeatPublicTokenStrip } from '../f05b/V3TokenSystem';
import { V3PlayerStatusRail } from './V3PlayerStatusRail';

const shield = { id: 'shield', labelZh: '护盾', stacks: 2, tone: 'buff', visibility: 'public',
  cleanup: 'expire_at_round_end', expiresAtRound: 4, summaryZh: '本回合威力 +2' };
const privateMark = { ...shield, id: 'hidden-id', labelZh: '私有创伤', visibility: 'owner_only',
  tone: 'debuff', cleanup: 'manual', expiresAtRound: undefined, summaryZh: '不公开的效果' };
const counter = { ...shield, id: 'count', labelZh: '指示物', tone: 'neutral',
  cleanup: 'while_source_active', expiresAtRound: undefined, summaryZh: undefined };

describe('P1-02 status inspection', () => {
  it('reserves the rail without declaring zero when the projection omitted tokens', () => {
    const { container, rerender } = render(<V3PlayerStatusRail rawTokens={undefined} />);
    const rail = container.querySelector('[data-f05d-status-rail]')!;
    expect(rail).not.toHaveAttribute('data-token-count');
    expect(rail).not.toHaveTextContent('无常驻状态');
    rerender(<V3PlayerStatusRail rawTokens={[]} />);
    expect(rail).toHaveAttribute('data-token-count', '0');
    expect(rail).toHaveTextContent('无常驻状态');
  });

  it('gives precise timing in the detail and returns focus on close', () => {
    const { rerender } = render(<V3PlayerStatusRail rawTokens={[shield]} />);
    const trigger = screen.getByRole('button', { name: /护盾/ });
    fireEvent.click(trigger);
    const detail = screen.getByRole('dialog');
    expect(detail).toHaveTextContent('增益');
    expect(detail).toHaveTextContent('×2');
    expect(detail).toHaveTextContent('本回合威力 +2');
    expect(detail).toHaveTextContent('第 4 回合结束时清除');
    rerender(<V3PlayerStatusRail rawTokens={[{ ...shield, cleanup: 'permanent' }]} />);
    expect(detail).toHaveTextContent('第 4 回合');
    expect(detail).not.toHaveTextContent('永久持续');
    fireEvent.click(within(detail).getByRole('button', { name: '关闭状态详情' }));
    expect(trigger).toHaveFocus();
  });

  it('makes all overflow details readable, including hidden-by-count entries, but not other seats’ private entries', () => {
    const marks = [shield, privateMark, counter, { ...counter, id: 'permanent', labelZh: '旗帜', cleanup: 'permanent' }];
    const { container, rerender } = render(<V3PlayerStatusRail ownerPlayerId="p1" rawTokens={marks} maxVisible={1} />);
    const more = screen.getByRole('button', { name: /其余 3/ });
    fireEvent.click(more);
    const detail = screen.getByRole('dialog');
    for (const text of ['计数', '来源持续期间有效', '减益', '手动移除', '永久持续', '第 4 回合结束时清除']) {
      expect(detail).toHaveTextContent(text);
    }
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(more).toHaveFocus();
    fireEvent.click(more);
    rerender(<V3PlayerStatusRail ownerPlayerId="p1" rawTokens={marks} publicOnly maxVisible={1} />);
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /其余 2/ }));
    expect(container.innerHTML).not.toMatch(/hidden-id|私有创伤|不公开的效果/);
    rerender(<V3SeatPublicTokenStrip playerLabel="对手" rawTokens={marks} maxVisible={1} />);
    fireEvent.click(screen.getByRole('button', { name: /其余 2/ }));
    expect(screen.getByRole('dialog')).toHaveTextContent('来源持续期间有效');
    expect(container.innerHTML).not.toMatch(/hidden-id|私有创伤|不公开的效果/);
  });
});


it('prioritizes the authoritative red defeat status ahead of unrelated counters without inventing a token',()=>{
  const marks=[{...counter,id:'mark.a'},{...counter,id:'mark.b'},{...counter,id:'mark.c'}];
  const defeat={id:'status.effect_defeat',labelZh:'败北',stacks:1,tone:'debuff',visibility:'public',cleanup:'expire_at_round_end',expiresAtRound:4,summaryZh:'玩家能力赋予败北',iconKey:'curse'};
  const {container,rerender}=render(<V3PlayerStatusRail rawTokens={[...marks,defeat]} maxVisible={2}/>);
  expect(container.querySelector('[data-token-id="status.effect_defeat"]')).toHaveAttribute('data-token-tone','debuff');
  rerender(<V3SeatPublicTokenStrip playerLabel="对手" rawTokens={[...marks,defeat]} maxVisible={2}/>);
  expect(container.querySelector('[data-token-id="status.effect_defeat"]')).not.toBeNull();
  rerender(<V3SeatPublicTokenStrip playerLabel="对手" rawTokens={marks} maxVisible={2}/>);
  expect(container.querySelector('[data-token-id="status.effect_defeat"]')).toBeNull();
});
