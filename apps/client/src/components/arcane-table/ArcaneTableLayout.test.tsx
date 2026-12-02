import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import MatchTable from '../../pages/MatchTable';
import { loadPlaytestClientFixture, type PlaytestClientFixture } from '../../state/playtest-fixture-loader';
import { ArcaneCard } from './ArcaneCard';
import { ArcaneTableLayout } from './ArcaneTableLayout';
import { OverlayShell } from './OverlayShell';

describe('Arcane Table components & contracts', () => {
  it('renders 4-track tabletop shell without blurring or collapsing the battlefield', () => {
    const { container } = render(
      <ArcaneTableLayout
        workbenchFocused
        workbenchCollapsed={false}
        hud={<div>HUD</div>}
        seats={<div>SEATS</div>}
        battlefield={<section aria-label='中央地图'>BATTLEFIELD</section>}
        decisionDock={<aside>DOCK</aside>}
        workbench={<section aria-label='本人操作台'>WORKBENCH</section>}
        confirmDock={<button type='button'>CONFIRM</button>}
      />,
    );

    const root = container.querySelector('main.match-table');
    expect(root).toHaveClass('match-table--workbench-focused');
    expect(root).not.toHaveClass('match-table--workbench-collapsed');
    expect(screen.getByText('BATTLEFIELD')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'CONFIRM' })).toBeInTheDocument();
  });

  it('traps focus, supports Escape close, and restores focus to trigger in OverlayShell', async () => {
    const user = userEvent.setup();
    const { useState } = await import('react');

    function Harness() {
      const [open, setOpen] = useState(false);
      return (
        <div>
          <button type='button' onClick={() => setOpen(true)}>
            打开弹窗
          </button>
          {open ? (
            <OverlayShell ariaLabel='测试仪式窗' onClose={() => setOpen(false)}>
              <button type='button'>首按钮</button>
              <button type='button'>末按钮</button>
            </OverlayShell>
          ) : null}
        </div>
      );
    }

    render(<Harness />);
    const trigger = screen.getByRole('button', { name: '打开弹窗' });
    await user.click(trigger);

    const first = screen.getByRole('button', { name: '首按钮' });
    const last = screen.getByRole('button', { name: '末按钮' });
    expect(first).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');

    await user.tab();
    expect(last).toHaveFocus();
    await user.tab();
    expect(first).toHaveFocus();

    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: '测试仪式窗' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
    expect(document.body.style.overflow).toBe('');
  });

  it('mounts hover preview in document.body escape portal outside overflow containers', async () => {
    const user = userEvent.setup();
    render(
      <div style={{ overflow: 'hidden', width: 50, height: 50 }} data-testid='clipped-box'>
        <ArcaneCard
          card={{
            instanceId: 'c1',
            definitionId: 'basic.luck',
            name: '幸运',
            cardType: '基础牌',
            ownerLabel: '你',
            visibility: '仅本人',
            rulesSummaryZh: '测试悬停逃逸层',
          }}
          onInspect={vi.fn()}
          state={{ playable: true }}
        />
      </div>,
    );

    await user.hover(screen.getByRole('button', { name: '检视 幸运' }));
    const tooltip = screen.getByRole('tooltip');
    expect(tooltip.parentElement).toBe(document.body);
    expect(tooltip).toHaveTextContent('测试悬停逃逸层');
  });

  it('tracks independent multi-variable payment inputs and does not leak raw zone cardIds in title', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const base = loadPlaytestClientFixture();
    const multiVarFixture: PlaytestClientFixture = {
      ...base,
      interactionWindows: [
        {
          id: 'pay:multi',
          kind: 'payment',
          title: '多重变量支付',
          controllerId: base.match.priorityPlayerId,
          currentMana: 8,
          min: 0,
          variableCosts: [
            { name: 'X', min: 0, max: 5 },
            { name: 'Y', min: 1, max: 4 },
          ],
          actions: [
            {
              actionId: 'pay:confirm',
              kind: 'respond',
              ownerPlayerId: base.match.priorityPlayerId,
              label: '提交变量支付',
              backendCommand: {
                type: 'activate_ability',
                cardInstanceId: 'c1',
                abilityId: 'multi.var',
                variableCosts: [
                  { name: 'X', min: 0, max: 5 },
                  { name: 'Y', min: 1, max: 4 },
                ],
              },
            },
          ],
        },
      ],
      zones: [
        { id: 'hand', label: '手牌', cardIds: ['secret-id-1', 'secret-id-2'], count: 2, status: 'enabled' },
      ],
    };

    render(<MatchTable fixture={multiVarFixture} onAction={onAction} />);

    const handZoneBtn = screen.getByRole('button', { name: /手牌/ });
    expect(handZoneBtn).not.toHaveAttribute('title');

    const spinButtons = screen.getAllByRole('spinbutton');
    await user.clear(spinButtons[0]!);
    await user.type(spinButtons[0]!, '4');
    await user.clear(spinButtons[1]!);
    await user.type(spinButtons[1]!, '3');
    await user.click(screen.getByRole('button', { name: '提交变量支付' }));

    expect(onAction).toHaveBeenCalledWith(
      expect.objectContaining({
        backendCommand: expect.objectContaining({
          variables: { X: 4, Y: 3 },
        }),
      }),
    );
  });
});
