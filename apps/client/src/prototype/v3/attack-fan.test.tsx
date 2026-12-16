import { fireEvent, render, within } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';

const scenario = vi.hoisted(() => ({ count: 0 }));
vi.mock('../../state/seven-authoring-smoke-fixture', async (load) => {
  const real = await load<typeof import('../../state/seven-authoring-smoke-fixture')>();
  return { ...real, projectSevenAuthoringSessionFixture(...args: Parameters<typeof real.projectSevenAuthoringSessionFixture>) {
    const fixture = real.projectSevenAuthoringSessionFixture(...args);
    const player = fixture.players[0]!;
    fixture.locations[0]!.occupants = [player.id];
    player.attackAreaCardIds = Array.from({ length: scenario.count }, (_, i) => {
      const instanceId = 'fan-' + i;
      fixture.cards.push({ ...fixture.cards[0]!, instanceId, name: '测试牌' + i, visibility: i === 3 ? '暗置' : '公开' });
      return instanceId;
    });
    return fixture;
  }};
});

it.each([0, 3, 4, 7, 12])('preserves %i attack cards in projection order', (count) => {
  scenario.count = count;
  const { container } = render(<V3LiveRuntimeTable sandboxMode />);
  const seat = container.querySelector<HTMLElement>('.v3-medallion-unit')!;
  const cards = seat.querySelectorAll('.v3-public-cards [data-f06b-face]');
  expect(Array.from(cards, c => c.getAttribute('data-card-id'))).toEqual(
    Array.from({ length: count }, (_, i) => i === 3 ? null : 'fan-' + i),
  );
  if (count > 3) {
    expect(cards[3]).toHaveAttribute('data-f06b-face', 'back');
    expect(cards[3].outerHTML).not.toMatch(/测试牌3|fan-3/);
    fireEvent.click(within(seat).getByRole('button', { name: /查看.*战场出牌/ }));
    expect(container.textContent).not.toContain('测试牌3');
    expect(container.textContent).toContain('本轮战场出牌（' + count + ' 张）');
  }
});
