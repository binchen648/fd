import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { computeDynamicHandLayout } from './V3DynamicHandFan';
import { V3PlayerStatusRail } from './V3PlayerStatusRail';
import { V3Zone2CollapsiblePanel } from './V3Zone2CollapsiblePanel';
import { computeSkillFanLayout, V3UnifiedSkillGrid } from './V3UnifiedSkillGrid';
import { isHiddenSecretCard, resolveF05DSkillDisplayMeta } from './f05d-card-meta';
import { V3HoverCardPreview } from './V3HoverCardPreview';
import { V3StagingActionColumn } from './V3StagingActionColumn';
import { F05DFixtureShowcase } from './F05DFixtureShowcase';
import { MicroVfxController } from '../vfx/MicroVfxController';
import type { ClientAvailableAction, InspectableCard } from '../../../state/playtest-fixture-loader';

function makeCard(id: string, name: string, extra: Partial<InspectableCard> = {}): InspectableCard {
  return {
    instanceId: id,
    definitionId: `def:${id}`,
    name,
    cardType: '从者技能',
    ownerLabel: '你',
    visibility: '仅本人',
    rulesSummaryZh: `${name} 规则说明`,
    ...extra,
  };
}

describe('FD F05-D Four-Column Bottom Player Workbench', () => {
  it('computes spacious, tight, and crowded dynamic hand layout without dropping below 46px clickable strip', () => {
    const spacious = computeDynamicHandLayout(700, 4, 98);
    expect(spacious.overlapPx).toBe(0);
    expect(spacious.gapPx).toBe(10);

    const tight = computeDynamicHandLayout(420, 4, 98);
    expect(tight.overlapPx).toBe(0);
    expect(tight.gapPx).toBeGreaterThanOrEqual(2);

    const crowded = computeDynamicHandLayout(520, 10, 98);
    expect(crowded.overlapPx).toBeGreaterThan(0);
    expect(crowded.cardWidth - crowded.overlapPx).toBeGreaterThanOrEqual(46);
  });

  it('renders V3PlayerStatusRail with fixed empty state, Buff/Debuff/Neutral tones, click inspect, and +N overflow', () => {
    const { container, rerender } = render(<V3PlayerStatusRail rawTokens={[]} ownerPlayerId="p1" />);
    expect(container.querySelector('[data-f05d-status-rail="true"]')?.classList.contains('is-empty')).toBe(true);
    expect(container.querySelector('.v3-f05d-status-rail__hairline')).toBeTruthy();

    const tokens = [
      { id: 't1', labelZh: '合计威力+', stacks: 5, tone: 'buff', visibility: 'public', cleanup: 'expire_at_round_end', expiresAtRound: 2, summaryZh: '本回合合计威力 +5' },
      { id: 't2', labelZh: '神殿加费', stacks: 2, tone: 'debuff', visibility: 'public', cleanup: 'expire_at_round_end', summaryZh: '技能耗魔 +2' },
      { id: 't3', labelZh: '裁决者令咒', stacks: 1, tone: 'neutral', visibility: 'public', cleanup: 'permanent' },
    ];
    rerender(<V3PlayerStatusRail rawTokens={tokens} ownerPlayerId="p1" maxVisible={2} />);

    expect(container.querySelector('[data-token-id="t1"]')?.getAttribute('data-token-tone')).toBe('buff');
    expect(container.querySelector('[data-token-id="t2"]')?.getAttribute('data-token-tone')).toBe('debuff');
    expect(screen.getByRole('button', { name: '展开其余 1 枚状态标记' })).toBeInTheDocument();

    fireEvent.click(container.querySelector('[data-token-id="t1"]')!);
    expect(screen.getByRole('dialog', { name: '状态详情：合计威力+' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: '展开其余 1 枚状态标记' }));
    expect(screen.getByRole('dialog', { name: '全部本家状态标记' })).toBeInTheDocument();
  });

  it('collapses V3Zone2CollapsiblePanel when empty and expands with inspect + legal action when populated', () => {
    const onInspect = vi.fn();
    const onExecute = vi.fn();
    const { container, rerender } = render(
      <V3Zone2CollapsiblePanel cards={[]} availableActions={[]} onInspect={onInspect} onExecuteAction={onExecute} />,
    );
    expect(container.querySelector('[data-f05d-zone2="collapsed"]')).toBeTruthy();

    const resCard = makeCard('res-1', '冥界佑护', {
      residual: {
        isResidual: true,
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        bindingTarget: { kind: 'player', playerId: 'p1' },
        cleanupPolicy: 'remain_active',
        hasActivePhaseAbility: true,
      },
    });
    const legalAct: ClientAvailableAction = {
      actionId: 'act-res-1',
      ownerPlayerId: 'p1',
      label: '发动冥界佑护',
      abilityId: 'ab-1',
      abilityLabel: '发动冥界',
      kind: 'play_card',
      sourceCardInstanceId: 'res-1',
      backendCommand: { type: 'activate_ability', cardInstanceId: 'res-1', abilityId: 'ab-1' },
    };

    rerender(
      <V3Zone2CollapsiblePanel cards={[resCard]} availableActions={[legalAct]} onInspect={onInspect} onExecuteAction={onExecute} />,
    );
    expect(container.querySelector('[data-f05d-zone2="expanded"]')).toBeTruthy();
    expect(container.querySelector('[data-residual-card-id="res-1"]')).toBeTruthy();

    fireEvent.click(screen.getByText('冥界佑护'));
    expect(onInspect).toHaveBeenCalledWith(resCard);
    fireEvent.click(screen.getByRole('button', { name: '发动冥界' }));
    expect(onExecute).toHaveBeenCalledWith(legalAct);
  });

  it('filters V3UnifiedSkillGrid, preserves sealed inspection without action button, and shows dimmed <8 mana state', () => {
    const onInspect = vi.fn();
    const onDispatch = vi.fn();
    const s1 = makeCard('s1', '黄金鹿与暴风夜', { cost: 4, power: 7, keywords: ['宝具'] });
    const s2 = makeCard('s2', '誓约胜利之剑', { cost: 6, power: 9, playLifecycle: 'exhausted_for_match' });
    const m1 = makeCard('m1', '援护射击', { cardType: '御主技能', cost: 2, power: 0, requiredAdditionalPlay: true });
    const mAct: ClientAvailableAction = {
      actionId: 'stage-m1',
      ownerPlayerId: 'p1',
      label: '追加 援护射击',
      kind: 'play_card',
      sourceCardInstanceId: 'm1',
      backendCommand: { type: 'stage_attack_card', cardInstanceId: 'm1', faceDown: false },
    };

    render(
      <V3UnifiedSkillGrid
        servantSkills={[s1, s2]}
        masterSkills={[]}
        masterAttackCards={[m1]}
        availableActions={[mAct]}
        selfMana={4}
        inActionPhase
        isSpectator={false}
        onInspectCard={onInspect}
        onDispatch={onDispatch}
      />,
    );

    // Filter tabs (compact single-row format)
    expect(screen.getByRole('tab', { name: '全部(3)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '从者(2)' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '御主(1)' })).toBeInTheDocument();

    // Unavailable servant skill stays quiet (no disabled button clutter) and remains inspectable
    expect(screen.queryByText('需8蓝')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '真实技能 黄金鹿与暴风夜' }));
    expect(onInspect).toHaveBeenCalledWith(s1);

    // Sealed skill has 已封印 badge, no action button, still inspectable
    expect(screen.getByTestId('sealed-badge-s2')).toHaveTextContent('已封印');
    fireEvent.click(screen.getByRole('button', { name: '真实技能 誓约胜利之剑' }));
    expect(onInspect).toHaveBeenCalledWith(s2);

    // Filter to Master only
    fireEvent.click(screen.getByRole('tab', { name: '御主(1)' }));
    expect(screen.queryByText('黄金鹿与暴风夜')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '+追加' }));
    expect(onDispatch).toHaveBeenCalledWith(mAct);
  });

  it('switches V3StagingActionColumn primary button strictly by Runtime state (confirm / pending / end)', () => {
    const onFocus = vi.fn();
    const onEnd = vi.fn();
    const { rerender } = render(
      <V3StagingActionColumn
        stagedCards={[]}
        ordinaryCount={0}
        additionalCount={0}
        dropTargetState={null}
        onSlotDropClick={vi.fn()}
        onInspectCard={vi.fn()}
        isSpectator={false}
        decisionTitle="行动阶段"
        hasPendingDecisionOrResponse
        endTurnDisabled={false}
        endDecisionLabel="结束行动"
        onDispatch={vi.fn()}
        onEndTurn={onEnd}
        onFocusPhasePanel={onFocus}
      />,
    );

    expect(screen.getByTestId('f05d-staging-summary')).toHaveTextContent('普通 0/2 · 追加 0');
    // Must NOT show 结束行动 when pending decision is active
    expect(screen.queryByRole('button', { name: '结束行动' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: '处理待决选择' }));
    expect(onFocus).toHaveBeenCalledTimes(1);

    rerender(
      <V3StagingActionColumn
        stagedCards={[]}
        ordinaryCount={0}
        additionalCount={0}
        dropTargetState={null}
        onSlotDropClick={vi.fn()}
        onInspectCard={vi.fn()}
        isSpectator={false}
        decisionTitle="行动阶段"
        hasPendingDecisionOrResponse={false}
        endTurnDisabled={false}
        endDecisionLabel="结束行动"
        onDispatch={vi.fn()}
        onEndTurn={onEnd}
        onFocusPhasePanel={onFocus}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: '结束行动' }));
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('renders F05DFixtureShowcase across all 5 scenarios A-E', () => {
    const { container } = render(<F05DFixtureShowcase />);
    expect(container.querySelector('[data-f05d-layout="four-column"]')).toBeTruthy();
    for (const key of ['B', 'C', 'D', 'E', 'A'] as const) {
      fireEvent.click(screen.getByRole('button', { name: `场景 ${key}` }));
      expect(container.querySelector(`[data-f05d-showcase="${key}"]`)).toBeTruthy();
    }
  });

  it('D2: hides meaningless 0 cost/power on passive and master ability-only cards while keeping real attack stats', () => {
    const passiveMaster: InspectableCard = {
      instanceId: 'm-passive',
      definitionId: 'master.passive',
      name: '天体科学',
      cardType: '御主技能',
      cardRole: 'skill_effect',
      ownerLabel: '你',
      visibility: '公开',
      rulesSummaryZh: '被动：你的魔术攻击获得额外修正。',
      cost: 0,
      power: 0,
      playKind: 'ability_only',
      masterSkillKind: 'native',
    };
    const npAttack: InspectableCard = {
      instanceId: 's-np',
      definitionId: 'servant.np',
      name: '无明三段突',
      cardType: '从者技能',
      cardRole: 'skill_effect',
      ownerLabel: '你',
      visibility: '仅本人',
      rulesSummaryZh: '强力三段突刺。',
      cost: 8,
      power: 4,
      keywords: ['敏捷', '宝具'],
      playKind: 'attack',
    };

    const mMeta = resolveF05DSkillDisplayMeta(passiveMaster, [], {
      group: 'master',
      isSpectator: false,
    });
    expect(mMeta.manaCostLabel).toBeNull();
    expect(mMeta.powerLabel).toBeNull();
    expect(mMeta.isPassive).toBe(true);
    expect(mMeta.isMasterNative).toBe(true);

    const sMeta = resolveF05DSkillDisplayMeta(npAttack, [], {
      group: 'servant',
      isSpectator: false,
    });
    expect(sMeta.manaCostLabel).toBe('费 8');
    expect(sMeta.powerLabel).toBe('威 4');
    expect(sMeta.isNoblePhantasm).toBe(true);
  });

  it('D1: renders single-row identity pills + single-row vertical card fan with spacious/overlap math', () => {
    const onDispatch = vi.fn();
    const onInspect = vi.fn();
    const nativePassive: InspectableCard = {
      instanceId: 'm-nat-passive',
      definitionId: 'm.nat.p',
      name: '魔术师杀手',
      cardType: '御主技能',
      ownerLabel: '你',
      visibility: '公开',
      rulesSummaryZh: '被动：对魔术攻击额外生效。',
      masterSkillKind: 'native',
      playKind: 'ability_only',
      effectTiming: '被动',
    };
    const nativeActive: InspectableCard = {
      instanceId: 'm-nat-active',
      definitionId: 'm.nat.a',
      name: '固有时制御',
      cardType: '御主技能',
      ownerLabel: '你',
      visibility: '公开',
      rulesSummaryZh: '行动阶段：移动费用 -1。',
      masterSkillKind: 'native',
      playKind: 'ability_only',
      effectTiming: '行动阶段',
    };
    const standaloneMasterCard: InspectableCard = {
      instanceId: 'm-standalone',
      definitionId: 'm.atk',
      name: '援护射击',
      cardType: '御主攻击牌',
      ownerLabel: '你',
      visibility: '公开',
      rulesSummaryZh: '追加打出。',
      cost: 2,
      requiredAdditionalPlay: true,
      playKind: 'attack',
    };

    const actions: ClientAvailableAction[] = [
      {
        actionId: 'act:native',
        ownerPlayerId: 'p1',
        label: '发动固有时制御',
        kind: 'play_card',
        sourceCardInstanceId: 'm-nat-active',
        abilityId: 'nat.a',
        backendCommand: { type: 'activate_ability', cardInstanceId: 'm-nat-active', abilityId: 'nat.a' },
      },
    ];

    const { container } = render(
      <V3UnifiedSkillGrid
        servantName="冲田总司"
        masterName="奥尔加玛丽·阿尼姆斯菲亚"
        servantSkills={[]}
        masterSkills={[nativePassive, nativeActive]}
        masterAttackCards={[standaloneMasterCard]}
        availableActions={actions}
        selfMana={8}
        inActionPhase
        isSpectator={false}
        onInspectCard={onInspect}
        onDispatch={onDispatch}
      />,
    );

    // Merged single-row topbar with identity pills
    expect(container.querySelector('[data-f05d-skills-topbar="true"]')).toBeTruthy();
    expect(container.querySelector('[data-f05d-role-card="servant"]')?.textContent).toContain('从者·冲田总司');
    expect(container.querySelector('[data-f05d-role-card="master"]')?.textContent).toContain('御主·奥尔加玛丽');

    // Vertical portrait cards rendered in single-row fan
    expect(container.querySelector('[data-f05d-skill-card="m-nat-active"]')).toBeTruthy();
    expect(container.querySelector('[data-f05d-skill-card="m-standalone"]')).toBeTruthy();

    // Clicking legal activate button dispatches directly without opening inspector
    fireEvent.click(screen.getByRole('button', { name: '发动' }));
    expect(onDispatch).toHaveBeenCalledTimes(1);
    expect(onInspect).not.toHaveBeenCalled();

    // Fan layout math: 3 cards @ 480px spacious (8px gap, 0 overlap); 6 cards @ 480px overlaps cleanly
    const spacious = computeSkillFanLayout(480, 3, false);
    expect(spacious).toEqual({ cardWidth: 108, cardHeight: 158, gapPx: 8, overlapPx: 0, isScrollDegraded: false });
    const crowded1920 = computeSkillFanLayout(480, 6, false);
    expect(crowded1920.overlapPx).toBeGreaterThan(0);
    expect(crowded1920.gapPx).toBe(0);
    const crowded1280 = computeSkillFanLayout(344, 6, true);
    expect(crowded1280.cardWidth).toBe(92);
    expect(crowded1280.cardHeight).toBe(120);
    expect(crowded1280.overlapPx).toBeGreaterThan(0);

    // 12 hand cards at 1280x720 (~470px): degrades to Tier 4 scroll while preserving >= 36px clickable strip
    const hand12 = computeDynamicHandLayout(470, 12, 98);
    expect(hand12.cardWidth - hand12.overlapPx).toBeGreaterThanOrEqual(36);
    expect(hand12.isScrollDegraded).toBe(true);
  });

  it('F05-D.1 D1-01/02: opens anchored multi-action menu for 2+ distinct abilityIds + simultaneous play, and live-revalidates on Runtime update', () => {
    const onDispatch = vi.fn();
    const onInspect = vi.fn();
    const compositeCard = makeCard('sk-comp', '大神的睿智', {
      cost: 'X',
      power: 0,
      playKind: 'attack',
      effectTiming: '行动阶段',
    });

    const actPlay: ClientAvailableAction = {
      actionId: 'stage:sk-comp',
      ownerPlayerId: 'p1',
      label: '明置加入攻击区',
      kind: 'play_card',
      sourceCardInstanceId: 'sk-comp',
      backendCommand: { type: 'stage_attack_card', cardInstanceId: 'sk-comp', faceDown: false },
    };
    const actAb1: ClientAvailableAction = {
      actionId: 'ab1:sk-comp',
      ownerPlayerId: 'p1',
      label: '前哨抽牌洗回',
      abilityId: 'sk.draw-shuffle',
      abilityLabel: '前哨抽牌洗回',
      kind: 'play_card',
      sourceCardInstanceId: 'sk-comp',
      backendCommand: { type: 'activate_ability', cardInstanceId: 'sk-comp', abilityId: 'sk.draw-shuffle' },
    };
    const actAb2: ClientAvailableAction = {
      actionId: 'ab2:sk-comp',
      ownerPlayerId: 'p1',
      label: '原初之卢恩组合',
      abilityId: 'sk.rune-choice',
      abilityLabel: '原初之卢恩组合',
      kind: 'play_card',
      sourceCardInstanceId: 'sk-comp',
      backendCommand: { type: 'activate_ability', cardInstanceId: 'sk-comp', abilityId: 'sk.rune-choice' },
    };

    const { rerender } = render(
      <V3UnifiedSkillGrid
        servantSkills={[compositeCard]}
        masterSkills={[]}
        masterAttackCards={[]}
        availableActions={[actPlay, actAb1, actAb2]}
        isSpectator={false}
        onInspectCard={onInspect}
        onDispatch={onDispatch}
      />,
    );

    // Multi-action trigger shows exact count 3
    fireEvent.click(screen.getByRole('button', { name: /操作\(3\)/ }));
    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /明置加入攻击区/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /前哨抽牌洗回/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /原初之卢恩组合/ })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /检视完整卡面/ })).toBeInTheDocument();

    // Live revalidation: when Runtime removes actAb1, menu updates immediately without stale entry
    rerender(
      <V3UnifiedSkillGrid
        servantSkills={[compositeCard]}
        masterSkills={[]}
        masterAttackCards={[]}
        availableActions={[actPlay, actAb2]}
        isSpectator={false}
        onInspectCard={onInspect}
        onDispatch={onDispatch}
      />,
    );
    expect(screen.queryByRole('menuitem', { name: /前哨抽牌洗回/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', { name: /原初之卢恩组合/ }));
    expect(onDispatch).toHaveBeenCalledWith(actAb2);
  });

  it('F05-D.1 D1-03/04/05: preserves X formula & real 0, consumes playDiagnostics, degrades 9+ skills cleanly, and protects hidden cards', () => {
    const formulaCard = makeCard('sk-x', '未知之力', {
      cost: 'X',
      power: '2X',
      playKind: 'attack',
      effectTiming: '行动阶段',
    });
    const diagMap = new Map([
      ['sk-x', { cardInstanceId: 'sk-x', playable: false, reasonCode: 'mana_below_8', reasonZh: '需要 8 蓝解锁技能区' }],
    ]);
    const xMeta = resolveF05DSkillDisplayMeta(formulaCard, [], {
      group: 'servant',
      isSpectator: false,
      diagnostic: diagMap.get('sk-x') ?? null,
    });
    expect(xMeta.manaCostLabel).toBe('费 X');
    expect(xMeta.powerLabel).toBe('威 2X');
    expect(xMeta.isPassive).toBe(false);
    expect(xMeta.availabilityStatusZh).toBe('需要 8 蓝解锁技能区');

    // 9 skill cards at 1280px (344px container) degrade to Tier 4 scroll preserving >= 36px step
    const nineSkills1280 = computeSkillFanLayout(344, 9, true);
    expect(nineSkills1280.isScrollDegraded).toBe(true);
    expect(nineSkills1280.cardWidth - nineSkills1280.overlapPx).toBeGreaterThanOrEqual(36);

    // Hidden card never leaks name, rules, or image URL in hover preview
    const secretCard: InspectableCard = {
      instanceId: 'sec-1',
      definitionId: 'hidden-event',
      name: '机密暗置真名',
      cardType: '事件牌',
      ownerLabel: '对手',
      visibility: '暗置',
      rulesSummaryZh: '不该被看到的机密文本',
      imageUrl: '/assets/fd/secret-card.png',
    };
    expect(isHiddenSecretCard(secretCard)).toBe(true);
    render(
      <V3HoverCardPreview
        preview={{
          card: secretCard,
          anchorRect: { left: 900, top: 700, right: 1000, bottom: 840 },
        }}
      />,
    );
    expect(document.body.textContent).not.toContain('机密暗置真名');
    expect(document.body.textContent).not.toContain('不该被看到的机密文本');
    expect(document.querySelector('img[src*="secret-card"]')).toBeNull();
  });

  it('D3: emits distinct Phase Ability (with target arc) and Command Spell crimson burst VFX, deduplicates, and respects reduced-motion', () => {
    const ctrl = new MicroVfxController();
    const src = { left: 100, top: 600, width: 120, height: 150 };
    const dst = { left: 500, top: 200, width: 60, height: 60 };

    // Phase ability with target
    expect(
      ctrl.emitSkillActivate({
        eventId: 'phase-1',
        targetRect: src,
        destinationRect: dst,
        cardId: 'c1',
        tone: 'cyan_gold',
      }),
    ).toBe(true);
    // Duplicate eventId (e.g. reconnect replay) is strictly suppressed
    expect(
      ctrl.emitSkillActivate({
        eventId: 'phase-1',
        targetRect: src,
        destinationRect: dst,
        cardId: 'c1',
      }),
    ).toBe(false);

    // Command Spell crimson burst
    expect(
      ctrl.emitCommandSpellBurst({
        eventId: 'cs-1',
        sourceRect: src,
        destinationRect: dst,
        sealIndex: 2,
      }),
    ).toBe(true);

    const snap = ctrl.getSnapshot();
    expect(snap.items.some((i) => i.kind === 'skill_burst' && Boolean(i.destinationRect))).toBe(true);
    expect(snap.items.some((i) => i.kind === 'command_spell_burst' && i.sealIndex === 2)).toBe(true);

    // Reduced motion suppresses new bursts
    ctrl.setReducedMotion(true);
    expect(
      ctrl.emitCommandSpellBurst({
        eventId: 'cs-2',
        sourceRect: src,
        sealIndex: 1,
      }),
    ).toBe(false);

    ctrl.flushAll();
  });
});

it('reveals the exact Fujino token print only inside the existing private status inspection', () => {
  const token = {
    id: 'fujino.injury.wrist', labelZh: '创伤·腕部', stacks: 1,
    tone: 'debuff', visibility: 'owner_only', cleanup: 'manual',
  };
  const { container, rerender } = render(<V3PlayerStatusRail rawTokens={[token]} ownerPlayerId="p1" />);
  expect(screen.queryByRole('img', { name: token.labelZh })).not.toBeInTheDocument();
  fireEvent.click(container.querySelector('[data-token-id="fujino.injury.wrist"]')!);
  expect(screen.getByRole('img', { name: token.labelZh })).toHaveAttribute('src',
    '/assets/fd/real/chm-used/masters/master-fujino/06.png');

  rerender(<V3PlayerStatusRail rawTokens={[{ ...token, visibility: 'public' }]} ownerPlayerId="p1" />);
  expect(screen.queryByRole('img', { name: token.labelZh })).not.toBeInTheDocument();
});