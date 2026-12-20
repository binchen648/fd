import { V3SeatPublicTokenStrip, V3CardTokenCornerBadge } from './V3TokenSystem';
import { expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { V3PlayerStatusRail } from '../f05d/V3PlayerStatusRail';
import { applyProjectedAttributes } from '../../../state/projected-attributes';

it('uses authorized current attributes, including an empty set, without changing art', () => {
  const original = { keywords: ['迅捷'], imageUrl: 'q' };
  const projection = { definitionId: 'basic', attributeOverrides: ['魔术'] };
  expect(applyProjectedAttributes(original, projection)).toMatchObject({
    printedAttributes: ['迅捷'], keywords: ['魔术'], imageUrl: 'q',
  });
  expect(applyProjectedAttributes(original, {...projection, faceDown:true})).toBe(original);
  expect(applyProjectedAttributes(original, {...projection, attributeOverrides:[]} ).keywords).toEqual([]);
  expect(applyProjectedAttributes(original, {})).toBe(original);
});

it('shows locked zero power publicly and animates private reaction both ways', () => {
  const base = { tone:'buff', cleanup:'permanent', stacks:0 };
  const rail = (stacks:number, publicOnly=false) => <V3PlayerStatusRail publicOnly={publicOnly} rawTokens={[
    {...base, id:'mark.baobhan.echo.a', visibility:'public', labelZh:'分身（威0）'},
    {...base, id:'xiangyu.reaction', visibility:'owner_only', labelZh:'反应', stacks},
  ]}/>;
  const view = render(rail(0));
  expect(view.container.textContent).toContain('威 0');
  const chip = () => view.container.querySelector('[data-token-id="xiangyu.reaction"]');
  view.rerender(rail(2));
  expect(chip()?.classList.contains('is-pop')).toBe(true);
  view.rerender(rail(0));
  expect(chip()?.classList.contains('is-decrease')).toBe(true);
  view.rerender(rail(0,true));
  expect(chip()).toBeNull();
  view.unmount();
});

it.each([
  ['akiha.bloodlust','杀戮冲动'], ['mark.musashi.wheels','五轮'],
  ['muramasa.tameshigiri_power','试斩'], ['ruler.seal','令咒'],
  ['mark.suzuka.wisdom','才智'], ['mark.musashi.tengen','天元·阴阳'],
  ['peperoncino.india.size','异闻带规模'], ['mark.artoria_alt.consecutive_play','连打'],
])('prioritizes projected %s over ordinary effects', (id,labelZh) => {
  const base = { tone:'buff', cleanup:'permanent', stacks:2, visibility:'public' };
  const view = render(<V3SeatPublicTokenStrip playerLabel="御主" maxVisible={1} rawTokens={[
    {...base, id:'aura.other', labelZh:'其他'},
    {...base, id, labelZh},
  ]}/>);
  expect(view.container.querySelector('[data-token-id]')?.getAttribute('data-token-id')).toBe(id);
  expect(view.container.textContent).toContain(id.endsWith('consecutive_play') ? '2 回合' : '×2');
  view.unmount();
});

it('shows the projected next streak only to the owner without a second count', () => {
  const card = { visibility:'公开' as const, tokens:[{id:'mark.artoria_alt.consecutive_play.next',
    labelZh:'连打预备 3 回合', stacks:2, tone:'neutral' as const,
    visibility:'owner_only' as const, cleanup:'expire_at_round_end' as const}] };
  const view = render(<V3CardTokenCornerBadge card={card} isOwnerOrSelf />);
  expect(view.container.textContent).toBe('连打预备 3 回合');
  view.rerender(<V3CardTokenCornerBadge card={card} isOwnerOrSelf={false} />);
  expect(view.container.textContent).toBe('');
  view.unmount();
});

it.each(['fujino.injury.eye','fujino.pain','mark.suzuka.wisdom'])('keeps private %s off the public strip', id => {
  const rawTokens = [{id, labelZh:'本人状态', stacks:1, visibility:'owner_only', tone:'neutral', cleanup:'manual'}];
  const view = render(<V3SeatPublicTokenStrip playerLabel="御主" rawTokens={rawTokens} />);
  expect(view.container.innerHTML).toBe('');
  view.unmount();
});
