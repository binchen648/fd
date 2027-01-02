import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type {
  ClientAvailableAction,
  ClientInteractionWindow,
  InspectableCard,
} from '../../../state/playtest-fixture-loader';
import {
  filterCardAttachedTokens,
  filterPublicTokens,
  findLegalResidualActions,
  isCardTokenTargetWindow,
  normalizeProjectedTokens,
  partitionResidualCards,
  resolveAuthoritativeCardManaCost,
  resolveAuthoritativeCardPower,
  resolveResidualFourTuple,
  resolveTokenIconKey,
  tokenValue,
  type F05BInteractionWindowExt,
  type ProjectedPlayerToken,
} from './f05b-types';
import {
  V3CardTokenCornerBadge,
  V3SeatPublicTokenStrip,
  V3SelfStatusTokenBar,
} from './V3TokenSystem';
import {
  V3GlobalResidualStrip,
  V3ResidualFourTuplePanel,
  V3Zone1OpponentResiduals,
  V3Zone2SelfResidualTray,
  V3Zone3LocationResiduals,
} from './V3ResidualZones';

function makeResidualCard(
  overrides: Partial<InspectableCard> & {
    instanceId: string;
    name: string;
    residual: NonNullable<InspectableCard['residual']>;
  },
): InspectableCard {
  return {
    definitionId: `fixture.${overrides.instanceId}`,
    cardType: '从者技能',
    ownerLabel: 'P1',
    visibility: '公开',
    rulesSummaryZh: '[PROTOTYPE_FIXTURE] 残留牌测试样例',
    ...overrides,
  };
}

function makeToken(
  overrides: Partial<ProjectedPlayerToken> & { id: string; labelZh: string },
): ProjectedPlayerToken {
  return {
    stacks: 1,
    tone: 'buff',
    visibility: 'public',
    cleanup: 'expire_at_round_end',
    ...overrides,
  };
}

describe('F05-B 8.1 — U-03 Residual 3-Zone Mounting & 4-Tuple Ownership [PROTOTYPE_FIXTURE]', () => {
  it('partitions self-bound to Zone 2, opponent-bound to Zone 1, location-bound to Zone 3, global to Global (never confusing controller with bindingTarget)', () => {
    const selfBound = makeResidualCard({
      instanceId: 'res-self',
      name: '誓约之星',
      residual: {
        isResidual: true,
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        bindingTarget: { kind: 'player', playerId: 'p1' },
        currentLocationId: 'loc.shinto',
        cleanupPolicy: 'remain_active',
        hasActivePhaseAbility: true,
      },
    });
    // Controlled by self (p1) but bound to opponent (p2) -> MUST stay in Zone 1 under p2!
    const controlledBySelfBoundToOpp = makeResidualCard({
      instanceId: 'res-opp-xfer',
      name: '夺取的咒印',
      residual: {
        isResidual: true,
        ownerPlayerId: 'p2',
        controllerPlayerId: 'p1',
        bindingTarget: { kind: 'player', playerId: 'p2' },
        currentLocationId: 'loc.miyama',
        cleanupPolicy: 'manual',
        hasActivePhaseAbility: false,
      },
    });
    const locBoundFuture = makeResidualCard({
      instanceId: 'res-loc-5',
      name: '冥界佑护',
      residual: {
        isResidual: true,
        ownerPlayerId: 'p3',
        controllerPlayerId: 'p3',
        bindingTarget: { kind: 'location', locationId: 'loc.future_battlefield_5' },
        currentLocationId: 'loc.future_battlefield_5',
        cleanupPolicy: 'expire_after_duration',
        hasActivePhaseAbility: false,
      },
    });
    const globalBound = makeResidualCard({
      instanceId: 'res-global',
      name: '大圣杯律令',
      residual: {
        isResidual: true,
        ownerPlayerId: 'p4',
        controllerPlayerId: 'p4',
        bindingTarget: { kind: 'global' },
        cleanupPolicy: 'remain_active',
        hasActivePhaseAbility: false,
      },
    });

    const p = partitionResidualCards(
      [selfBound, controlledBySelfBoundToOpp, locBoundFuture, globalBound],
      'p1',
    );
    expect(p.zone2Self.map((c) => c.instanceId)).toEqual(['res-self']);
    expect(p.zone1ByPlayerId.get('p2')?.map((c) => c.instanceId)).toEqual(['res-opp-xfer']);
    expect(p.zone3ByLocationId.get('loc.future_battlefield_5')?.map((c) => c.instanceId)).toEqual([
      'res-loc-5',
    ]);
    expect(p.globalResiduals.map((c) => c.instanceId)).toEqual(['res-global']);
  });

  it('renders Zone 3 independently of event cards & supports arbitrary future location IDs', () => {
    const locCard = makeResidualCard({
      instanceId: 'res-loc-6',
      name: '星辰结界',
      residual: {
        isResidual: true,
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        bindingTarget: { kind: 'location', locationId: 'loc.future_6' },
        currentLocationId: 'loc.future_6',
        cleanupPolicy: 'remain_active',
        hasActivePhaseAbility: false,
      },
    });
    const onInspect = vi.fn();
    render(
      <V3Zone3LocationResiduals
        locationId="loc.future_6"
        locationName="第六战场"
        cards={[locCard]}
        onInspect={onInspect}
      />,
    );
    const zone = screen.getByLabelText('第六战场 地点残留牌（Zone 3）');
    expect(zone.getAttribute('data-location-residual-zone')).toBe('loc.future_6');
    fireEvent.click(screen.getByText('星辰结界'));
    expect(onInspect).toHaveBeenCalledWith(locCard);
  });

  it('collapses >2 Zone 1 residuals into +N popover, opens on click, closes on Escape, and disappears when removed', () => {
    const cards = ['r1', 'r2', 'r3'].map((id, idx) =>
      makeResidualCard({
        instanceId: id,
        name: `残留${idx + 1}`,
        residual: {
          isResidual: true,
          ownerPlayerId: 'p2',
          controllerPlayerId: 'p2',
          bindingTarget: { kind: 'player', playerId: 'p2' },
          cleanupPolicy: 'remain_active',
          hasActivePhaseAbility: false,
        },
      }),
    );
    const onInspect = vi.fn();
    const { rerender } = render(
      <V3Zone1OpponentResiduals cards={cards} playerLabel="P2 舞弥" onInspect={onInspect} />,
    );
    expect(screen.getByText('残留1')).toBeTruthy();
    expect(screen.getByText('残留2')).toBeTruthy();
    expect(screen.queryByText('残留3')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /展开 P2 舞弥 其余 1 张残留牌/ }));
    expect(screen.getByRole('dialog', { name: 'P2 舞弥 全部残留牌' })).toBeTruthy();
    expect(screen.getByText('❖ 残留3')).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    // Removed / destroyed residual disappears immediately
    rerender(<V3Zone1OpponentResiduals cards={[]} playerLabel="P2 舞弥" onInspect={onInspect} />);
    expect(screen.queryByLabelText('P2 舞弥 残留牌（Zone 1）')).toBeNull();
  });

  it('only renders Zone 2 activate button when availableActions authorizes matching cardInstanceId + abilityId', () => {
    const card = makeResidualCard({
      instanceId: 'res-act',
      name: '黄金剧场',
      residual: {
        isResidual: true,
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        bindingTarget: { kind: 'player', playerId: 'p1' },
        cleanupPolicy: 'remain_active',
        hasActivePhaseAbility: true,
      },
    });
    const onInspect = vi.fn();
    const onExec = vi.fn();

    // No legal action -> inspect only, no activate button even though hasActivePhaseAbility === true
    const { rerender } = render(
      <V3Zone2SelfResidualTray
        cards={[card]}
        availableActions={[]}
        onInspect={onInspect}
        onExecuteAction={onExec}
      />,
    );
    expect(findLegalResidualActions('res-act', [])).toEqual([]);
    expect(screen.queryByText(/✦/)).toBeNull();

    const legalAction: ClientAvailableAction = {
      actionId: 'act-1',
      kind: 'respond',
      ownerPlayerId: 'p1',
      label: '发动黄金剧场',
      sourceCardInstanceId: 'res-act',
      abilityId: 'ab.golden_theater',
      abilityLabel: '剧场演出',
    };
    rerender(
      <V3Zone2SelfResidualTray
        cards={[card]}
        availableActions={[legalAction]}
        onInspect={onInspect}
        onExecuteAction={onExec}
      />,
    );
    fireEvent.click(screen.getByText('✦ 剧场演出'));
    expect(onExec).toHaveBeenCalledWith(legalAction);
  });

  it('renders 4-tuple ownership inspector accurately, updates on control transfer and location change, and shows 未提供 when missing', () => {
    const players = new Map([
      ['p1', 'P1 爱丽丝菲尔'],
      ['p2', 'P2 久宇舞弥'],
    ]);
    const locs = new Map([
      ['loc.miyama', '深山町'],
      ['loc.shinto', '新都'],
    ]);

    const { rerender } = render(
      <V3ResidualFourTuplePanel
        residual={{
          isResidual: true,
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p2',
          bindingTarget: { kind: 'player', playerId: 'p1' },
          currentLocationId: 'loc.miyama',
          cleanupPolicy: 'manual',
          hasActivePhaseAbility: false,
        }}
        playerLabelById={players}
        locationLabelById={locs}
      />,
    );
    expect(screen.getByTestId('residual-owner').textContent).toBe('P1 爱丽丝菲尔');
    expect(screen.getByTestId('residual-controller').textContent).toBe('P2 久宇舞弥');
    expect(screen.getByTestId('residual-binding').textContent).toBe('玩家 · P1 爱丽丝菲尔');
    expect(screen.getByTestId('residual-location').textContent).toBe('深山町');
    expect(screen.getByText('控制权已转移')).toBeTruthy();

    // Location changes & missing location -> 未提供
    rerender(
      <V3ResidualFourTuplePanel
        residual={{
          isResidual: true,
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          bindingTarget: { kind: 'player', playerId: 'p1' },
          currentLocationId: null,
          cleanupPolicy: 'remain_active',
          hasActivePhaseAbility: false,
        }}
        playerLabelById={players}
        locationLabelById={locs}
      />,
    );
    expect(screen.getByTestId('residual-location').textContent).toBe('未提供');
    expect(screen.queryByText('控制权已转移')).toBeNull();
    expect(resolveResidualFourTuple(undefined, players, locs).owner).toBe('未提供');
  });

  it('renders Global residual strip separately from Zones 1-3', () => {
    const globalCard = makeResidualCard({
      instanceId: 'g-1',
      name: '圣杯显现',
      residual: {
        isResidual: true,
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        bindingTarget: { kind: 'global' },
        cleanupPolicy: 'remain_active',
        hasActivePhaseAbility: false,
      },
    });
    render(
      <V3GlobalResidualStrip
        cards={[globalCard]}
        availableActions={[]}
        onInspect={vi.fn()}
      />,
    );
    expect(screen.getByLabelText('全局残留牌区')).toBeTruthy();
    expect(screen.getByText('圣杯显现')).toBeTruthy();
  });
});

describe('F05-B 8.2 & 8.4 — U-02 Tokens, Card-Attached Tokens, Target Guard & Data Security [PROTOTYPE_FIXTURE]', () => {
  afterEach(() => vi.useRealTimers());

  it('distinguishes tokens === undefined (unmounted) vs tokens === [] (explicit empty) vs populated, and pops once on stack increase', () => {
    vi.useFakeTimers();
    const { rerender, container } = render(<V3SelfStatusTokenBar rawTokens={undefined} />);
    expect(container.firstChild).toBeNull();

    rerender(<V3SelfStatusTokenBar rawTokens={[]} />);
    expect(screen.getByText('无状态标记')).toBeTruthy();
    expect(screen.getByLabelText('U-02 本家状态与标记条').getAttribute('data-token-state')).toBe(
      'empty',
    );

    // Gain token
    const t1 = makeToken({ id: 'xiangyu.reaction', labelZh: '反应', stacks: 1, iconKey: 'reaction' });
    rerender(<V3SelfStatusTokenBar rawTokens={[t1]} />);
    expect(screen.getByText('反应')).toBeTruthy();
    expect(screen.getByText('×1')).toBeTruthy();

    // Stack increases -> single pop (<= 1.15x) then clears
    const t2 = makeToken({ id: 'xiangyu.reaction', labelZh: '反应', stacks: 3, iconKey: 'reaction' });
    rerender(<V3SelfStatusTokenBar rawTokens={[t2]} />);
    const chip = container.querySelector('[data-token-id="xiangyu.reaction"]')!;
    expect(chip.classList.contains('is-pop')).toBe(true);
    act(() => vi.advanceTimersByTime(300));
    expect(chip.classList.contains('is-pop')).toBe(false);

    // Consume (decrease) -> no pop
    const t3 = makeToken({ id: 'xiangyu.reaction', labelZh: '反应', stacks: 2, iconKey: 'reaction' });
    rerender(<V3SelfStatusTokenBar rawTokens={[t3]} />);
    expect(chip.classList.contains('is-pop')).toBe(false);

    // Expire -> back to explicit empty
    rerender(<V3SelfStatusTokenBar rawTokens={[]} />);
    expect(screen.getByText('无状态标记')).toBeTruthy();
  });

  it('strips owner_only tokens from top seat public strip and collapses >2 public tokens into +N popover', () => {
    const tokens = [
      makeToken({ id: 'pub-1', labelZh: '护盾', visibility: 'public', iconKey: 'shield' }),
      makeToken({ id: 'priv-1', labelZh: '暗谋', visibility: 'owner_only', tone: 'debuff' }),
      makeToken({ id: 'pub-2', labelZh: '裁决印', visibility: 'public', iconKey: 'ruler' }),
      makeToken({ id: 'pub-3', labelZh: '业火', visibility: 'public', tone: 'debuff', iconKey: 'flame' }),
    ];
    expect(filterPublicTokens(tokens)?.map((t) => t.id)).toEqual(['pub-1', 'pub-2', 'pub-3']);

    render(<V3SeatPublicTokenStrip rawTokens={tokens} playerLabel="P3" maxVisible={2} />);
    expect(screen.queryByText('暗谋')).toBeNull();
    expect(screen.getByText('护盾')).toBeTruthy();
    expect(screen.getByText('裁决印')).toBeTruthy();
    expect(screen.queryByText('业火')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /展开 P3 其余 1 枚公开标记/ }));
    const dialog = screen.getByRole('dialog', { name: 'P3 全部公开标记' });
    expect(within(dialog).getByText('业火')).toBeTruthy();
    expect(within(dialog).queryByText('暗谋')).toBeNull();
  });

  it('never leaks card-attached tokens on opponent face-down/hidden cards and enforces iconKey whitelist', () => {
    expect(resolveTokenIconKey('https://evil.example/x.svg')).toBe('default');
    expect(resolveTokenIconKey('injected-class')).toBe('default');
    expect(resolveTokenIconKey('flame')).toBe('flame');

    const hiddenOpponentCard = {
      visibility: '暗置',
      faceDown: true,
      tokens: [
        makeToken({
          id: 'ct-1',
          labelZh: '减费',
          stacks: 2,
          summaryZh: '魔力消耗降低',
          iconKey: 'mana',
        }),
      ],
    };
    expect(filterCardAttachedTokens(hiddenOpponentCard, false)).toBeUndefined();
    const { container: hiddenDom } = render(
      <V3CardTokenCornerBadge card={hiddenOpponentCard} isOwnerOrSelf={false} />,
    );
    expect(hiddenDom.innerHTML).toBe('');

    // Owner/public card renders badge with plain summaryZh tooltip
    const publicCard = {
      visibility: '公开',
      tokens: [
        makeToken({
          id: 'ct-1',
          labelZh: '减费',
          stacks: 2,
          summaryZh: '权威费用以 currentManaCost 为准',
          iconKey: 'mana',
        }),
      ],
    };
    render(<V3CardTokenCornerBadge card={publicCard} isOwnerOrSelf={true} />);
    const badge = screen.getByTitle('权威费用以当前魔力消耗为准');
    expect(badge.textContent).toContain('减费');
    expect(badge.textContent).toContain('×2');
  });

  it('reads authoritative currentManaCost & currentPower directly (never computes from token stacks)', () => {
    const card: Pick<InspectableCard, 'cost' | 'currentManaCost' | 'power' | 'currentPower'> = {
      cost: 4,
      currentManaCost: 2,
      power: 5,
      currentPower: 8,
    };
    expect(resolveAuthoritativeCardManaCost(card)).toBe(2);
    expect(resolveAuthoritativeCardPower(card)).toBe(8);
    expect(resolveAuthoritativeCardManaCost({ cost: 3 })).toBe(3);
    expect(resolveAuthoritativeCardPower({ power: 6 })).toBe(6);
  });

  it('identifies card-token target window strictly by structured targetPurpose (never guesses from UI title)', () => {
    const genericWindow: ClientInteractionWindow = {
      id: 'w-1',
      kind: 'target',
      title: '选择一张手牌放置标记',
      controllerId: 'p1',
      actions: [],
    };
    expect(isCardTokenTargetWindow(genericWindow)).toBe(false);

    const structuredWindow: F05BInteractionWindowExt = {
      ...genericWindow,
      targetPurpose: 'card_token_attachment',
    };
    expect(isCardTokenTargetWindow(structuredWindow)).toBe(true);
    expect(normalizeProjectedTokens(undefined)).toBeUndefined();
    expect(normalizeProjectedTokens([])).toEqual([]);
  });

  it('formats additive power, mana gain, and mana cost deltas with +/- instead of ×', () => {
    const normalized = normalizeProjectedTokens([
      makeToken({ id: 'round.total_power_bonus', labelZh: '合计威力+', stacks: 2, tone: 'buff', iconKey: 'power' }),
      makeToken({ id: 'aura.euryale.siren_cost', labelZh: '攻击魔耗 +2', stacks: 2, tone: 'debuff', iconKey: 'mana' }),
      makeToken({ id: 'mana.gain.bonus', labelZh: '魔力获得', stacks: 2, tone: 'buff', iconKey: 'mana' }),
      makeToken({ id: 'mana.cost.up', labelZh: '魔力消耗', stacks: 1, tone: 'debuff', iconKey: 'mana' }),
      makeToken({ id: 'mana.cost.down', labelZh: '魔力消耗', stacks: 1, tone: 'buff', iconKey: 'mana' }),
    ])!;
    const negativePower = normalizeProjectedTokens([
      makeToken({ id: 'round.total_power_bonus', labelZh: '合计威力-', stacks: 3, tone: 'debuff', iconKey: 'power' }),
    ])!;
    expect(normalized[0]!.labelZh).toBe('合计威力+');
    expect(tokenValue(normalized[0]!)).toBe('2');
    expect(negativePower[0]!.labelZh).toBe('合计威力-');
    expect(tokenValue(negativePower[0]!)).toBe('3');
    expect(tokenValue(normalized[1]!)).toBe('');
    expect(tokenValue(normalized[2]!)).toBe('+2');
    expect(tokenValue(normalized[3]!)).toBe('+1');
    expect(tokenValue(normalized[4]!)).toBe('-1');
  });
});

it('shows the number of effective defeats even though the status is a single token',()=>{
  const token=normalizeProjectedTokens([{id:'status.effect_defeat',labelZh:'败北',tone:'debuff',
    cleanup:'expire_at_round_end',visibility:'public',stacks:1,defeatLayers:2}])![0]!;
  expect(tokenValue(token)).toBe('×2');
});
