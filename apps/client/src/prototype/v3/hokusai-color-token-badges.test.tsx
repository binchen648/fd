import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import { applyProjectedAttributes } from '../../state/projected-attributes';
import { projectCurrentBoardEvents } from '../../state/current-event-placements';
import { inspectableSituation } from '../../state/situation-projection';
import { V3FlippableAttackCard } from './f06b/V3FlippableAttackCard';
import { targetChoiceLabel } from './target-choice-display';
import type { InspectableCard } from '../../state/playtest-fixture-loader';

describe('Hokusai color token frontend projection & badges (PR 1)', () => {
  it('propagates colorTokenAttribute for face-up cards, public events, and current situation without leaking on hidden cards', () => {
    const faceUp = applyProjectedAttributes(
      { keywords: ['魔术'] },
      { definitionId: 'basic.magic.3', faceDown: false, attributeOverrides: ['力量'], colorTokenAttribute: '力量' },
    );
    expect(faceUp.colorTokenAttribute).toBe('力量');
    expect(faceUp.keywords).toEqual(['力量']);

    const faceDown = applyProjectedAttributes(
      { keywords: ['魔术'] },
      { definitionId: 'basic.magic.3', faceDown: true, attributeOverrides: ['力量'], colorTokenAttribute: '力量' },
    );
    expect(faceDown).not.toHaveProperty('colorTokenAttribute');

    const { cards: eventCards } = projectCurrentBoardEvents([
      { key: 'pub-ev', locationId: 'miyama_town', visibility: 'public', definitionId: 'event.moon_holy_grail.stand_firm', name: '寸土不让', colorTokenAttribute: '魔术' },
      { key: 'hid-ev', locationId: 'shinto', visibility: 'hidden' },
    ]);
    expect(eventCards[0]?.colorTokenAttribute).toBe('魔术');
    expect(eventCards[1]?.colorTokenAttribute).toBeUndefined();

    const sitCard = inspectableSituation({
      id: 'situation.angra_mainyu_substance',
      name: '安哥拉·曼纽的实质',
      rulesText: '魔术+1',
      manaRecovery: 0,
      effects: [],
      colorTokenAttribute: '力量',
    });
    expect(sitCard.colorTokenAttribute).toBe('力量');
  });

  it('renders color token badge on V3FlippableAttackCard and displays Chinese labels for situation/event targets', () => {
    const card: InspectableCard = {
      instanceId: 'atk-1',
      definitionId: 'basic.strength.3',
      name: '力量 3',
      cardType: '基础攻击牌',
      ownerLabel: '玩家 1',
      visibility: '公开',
      rulesSummaryZh: '',
      power: 3,
      keywords: ['魔术'],
      printedAttributes: ['力量'],
      colorTokenAttribute: '魔术',
    };
    const { container } = render(<V3FlippableAttackCard cardId="atk-1" card={card} motion={false} />);
    const badge = container.querySelector('.v3-attribute-badge.is-color-token');
    expect(badge?.textContent).toBe('颜色·魔术');
    expect(badge?.getAttribute('data-attribute')).toBe('魔术');

    expect(
      targetChoiceLabel(
        { id: 'situation:current', label: '当前局势：安哥拉·曼纽的实质', kind: 'option' },
        0,
      ),
    ).toBe('当前局势：安哥拉·曼纽的实质');
    expect(
      targetChoiceLabel(
        { id: 'event_placement:0:event.moon_holy_grail.stand_firm', label: '事件（深山町）：寸土不让', kind: 'option' },
        1,
      ),
    ).toBe('事件（深山町）：寸土不让');
  });
});
