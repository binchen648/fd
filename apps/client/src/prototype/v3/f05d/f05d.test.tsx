import type { ProjectedPlayDiagnostic } from './f05d-card-actions';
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
    fireEvent.click(screen.getByRole('button', { name: '作出选择' }));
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

    // 12 hand cards at 1280x720 (~470px): degrades to Tier 4 scroll while preserving >= 46px clickable strip
    const hand12 = computeDynamicHandLayout(470, 12, 98);
    expect(hand12.cardWidth - hand12.overlapPx).toBeGreaterThanOrEqual(46);
    expect(hand12.isScrollDegraded).toBe(true);
    for (const count of [10, 11, 12, 25]) {
      const { cardWidth, overlapPx, isScrollDegraded } = computeDynamicHandLayout(610, count, 112);
      expect(cardWidth - overlapPx).toBeGreaterThanOrEqual(46);
      if (!isScrollDegraded) expect(cardWidth + (count - 1) * (cardWidth - overlapPx)).toBeLessThanOrEqual(610);
    }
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

    expect(screen.getByRole('menuitem', { name: /明置加入攻击区/ })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, {key:'ArrowDown'});
    expect(screen.getByRole('menuitem', { name: /前哨抽牌洗回/ })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, {key:'End'});
    expect(screen.getByRole('menuitem', { name: /检视完整卡面/ })).toHaveFocus();
    fireEvent.keyDown(document.activeElement!, {key:'Escape'});
    const opener = screen.getByRole('button', { name: /操作\(3\)/ });
    expect(opener).toHaveFocus();
    expect(onDispatch).not.toHaveBeenCalled();
    fireEvent.click(opener);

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

it('shows only projected ordinary-play restrictions without blocking a legal other face or independent ability', () => {
  const skill = makeCard('diagnostic-skill', '测试技能', { visibility: '公开', playKind: 'attack' });
  const hidden = makeCard('hidden-diagnostic', '不该透露', { visibility: '暗置', playKind: 'attack' });
  const standing = makeCard('standing', '常驻能力', { playKind: 'ability_only' });
  const actions: ClientAvailableAction[] = [
    { actionId: 'face', ownerPlayerId: 'p1', kind: 'play_card', label: '暗置暂存',
      backendCommand: { type: 'stage_attack_card', cardInstanceId: skill.instanceId, faceDown: true } },
    { actionId: 'act', ownerPlayerId: 'p1', kind: 'play_card', label: '独立发动',
      backendCommand: { type: 'activate_ability', cardInstanceId: skill.instanceId, abilityId: 'phase-skill' } },
  ];
  const diagnostics: ProjectedPlayDiagnostic[] = [
    { cardInstanceId: skill.instanceId, faceDown: false, playKind: 'attack', destinationZone: 'attack_area', reasonCode: 'skill_zone_mana_at_least' },
    { cardInstanceId: skill.instanceId, faceDown: true, playKind: 'attack', destinationZone: 'attack_area', reasonCode: 'illegal_face_down' },
    { cardInstanceId: hidden.instanceId, faceDown: false, playKind: 'attack', destinationZone: 'attack_area', reasonCode: 'insufficient_mana' },
    { cardInstanceId: standing.instanceId, faceDown: false, playKind: 'ability_only', destinationZone: 'field', reasonCode: 'activation_only' },
  ];
  const grid = (spectator = false, rows = diagnostics, legal = actions) =>
    <V3UnifiedSkillGrid servantSkills={[skill, hidden, standing]} masterSkills={[]} masterAttackCards={[]}
      availableActions={legal} projectedPlayDiagnostics={rows} isSpectator={spectator} onDispatch={vi.fn()} onInspectCard={vi.fn()} />;
  const { container, rerender } = render(grid());
  const name = () => screen.getByRole('button', { name: '真实技能 测试技能' });
  expect(name()).toHaveAccessibleDescription('通常明置打出（攻击区）：尚未达到技能区的出牌魔力门槛');
  expect(container.querySelector('[data-f05d-skill-card="diagnostic-skill"]')).toHaveAttribute('data-f05d-action-count', '2');
  expect(screen.getByRole('button', { name: '真实技能 常驻能力' })).not.toHaveAttribute('aria-description');
  expect(screen.getByRole('button', { name: '暗置卡牌' })).not.toHaveAttribute('aria-description');
  fireEvent.focus(name());
  expect(screen.getByText(/当前有 2 项合法操作/)).toHaveTextContent('通常明置打出（攻击区）');
  expect(document.body.innerHTML).not.toContain('skill_zone_mana_at_least');

  rerender(grid(true));
  expect(document.body.textContent).not.toContain('尚未达到技能区的出牌魔力门槛');
  expect(name()).not.toHaveAttribute('aria-description');
  rerender(grid(false, [{
    cardInstanceId: skill.instanceId, faceDown: false, playKind: 'support', destinationZone: 'field',
    reasonCode: 'future_reason_v999',
  }], []));
  expect(name()).toHaveAccessibleDescription('通常明置打出（场上）：当前不可用');
  expect(document.body.innerHTML).not.toContain('future_reason_v999');
  rerender(grid(false, [], []));
  expect(name()).not.toHaveAttribute('aria-description');
});


it('describes a phase-owned skill in the tactical page without adding a duplicate skill button', () => {
  const variable = makeCard('variable-payment-skill', '可变支付', { visibility: '公开', effectTiming: '行动阶段' });
  const hidden = makeCard('hidden-tactic', '不公开', { visibility: '暗置' });
  const props = {
    servantSkills: [variable, hidden], masterSkills: [], masterAttackCards: [], availableActions: [],
    tacticalActivationCardIds: new Set([variable.instanceId, hidden.instanceId]),
    onDispatch: vi.fn(), onInspectCard: vi.fn(),
  };
  const { container, rerender } = render(<V3UnifiedSkillGrid {...props} isSpectator={false} />);
  const name = screen.getByRole('button', { name: '真实技能 可变支付' });
  expect(name).toHaveAccessibleDescription('可在操作栏发动');
  expect(screen.getByRole('button', { name: '暗置卡牌' })).not.toHaveAttribute('aria-description');
  expect(container.querySelector('[data-f05d-skill-card="variable-payment-skill"]')).toHaveAttribute('data-f05d-action-count', '0');
  expect(container.querySelector('[data-table-submit]')).toBeNull();
  fireEvent.focus(name);
  expect(screen.getByText('状态：可在操作栏发动')).toBeInTheDocument();
  expect(screen.queryByText(/进入对应阶段后可选择发动/)).not.toBeInTheDocument();
  rerender(<V3UnifiedSkillGrid {...props} isSpectator />);
  expect(name).not.toHaveAttribute('aria-description');
  expect(screen.queryByText(/可在操作栏发动/)).not.toBeInTheDocument();
});

describe('技能区来源权限', () => {
  it('strips hidden skill IDs, title, image, VFX and sealed metadata from DOM, tooltip and inspector', () => {
    const onInspectCard = vi.fn();
    const hidden = makeCard('private-skill-id', '保密技能', { visibility:'背面暗置', imageUrl:'/private-art.png',
      exhaustedReasonZh:'保密封印', abilityUsageStates:[{abilityId:'private-ability',state:'exhausted_for_match'}] });
    render(<V3UnifiedSkillGrid servantCard={hidden} masterCard={hidden} servantName="保密别名" masterName="保密御主"
      servantSkills={[hidden]} masterSkills={[]} masterAttackCards={[]} availableActions={[]} isSpectator={false}
      onDispatch={vi.fn()} onInspectCard={onInspectCard} />);
    const name = screen.getByRole('button',{name:'暗置卡牌'});
    fireEvent.focus(name);
    fireEvent.click(name);
    expect(onInspectCard).not.toHaveBeenCalled();
    expect(document.body.innerHTML).not.toMatch(/private-|保密|sealed-badge|已封印/);
  });

  it('retains legal target actions in an anonymous menu, without exposing details to the DOM or portal', () => {
    const onToggleTarget = vi.fn();
    const hidden = makeCard('private-skill-id','保密技能',{visibility:'暗置'});
    const a: ClientAvailableAction = { actionId:'private-action',ownerPlayerId:'p1',label:'保密操作',kind:'play_card',
      backendCommand:{type:'stage_attack_card',cardInstanceId:hidden.instanceId,faceDown:true} };
    render(<V3UnifiedSkillGrid servantSkills={[hidden]} masterSkills={[]} masterAttackCards={[]}
      legalDecisionTargetSet={new Set([hidden.instanceId])} onToggleTarget={onToggleTarget}
      availableActions={[a]} isSpectator={false} onDispatch={vi.fn()} onInspectCard={vi.fn()} />);
    fireEvent.click(screen.getByRole('button',{ name:/操作\(2\)/ }));
    expect(screen.getByRole('menu',{name:'暗置卡牌 可用操作'})).toBeInTheDocument();
    expect(document.body.innerHTML).not.toMatch(/private-|保密|data-table-submit-card|data-f05d-ability-id|检视完整卡面/);
    fireEvent.click(screen.getByRole('menuitemcheckbox',{name:/选为目标/}));
    expect(onToggleTarget).toHaveBeenCalledTimes(1);
    expect(onToggleTarget).toHaveBeenCalledWith(hidden.instanceId);
  });

  it('drops private previews immediately on spectator switch even if the same card object remains', () => {
    const face = makeCard('private-card-id','保密名称',{imageUrl:'/private-art.png'});
    const props = {servantCard:face,servantSkills:[face],masterSkills:[],masterAttackCards:[],availableActions:[],
      onInspectCard:vi.fn(),onDispatch:vi.fn()};
    const {rerender} = render(<V3UnifiedSkillGrid {...props} isSpectator={false} />);
    fireEvent.focus(screen.getByRole('button',{name:'检视从者主卡 保密名称'}));
    expect(screen.getByRole('tooltip')).toHaveTextContent('保密名称');
    rerender(<V3UnifiedSkillGrid {...props} isSpectator />);
    expect(document.body.innerHTML).not.toMatch(/private-|保密/);
  });
});

it('事件 Buff 栏从现行公开牌位及实际数值行读取来源，不把旧回执或暗牌挂到本轮',()=>{
 const source={definitionId:'event.demo',placementLocationId:'shinto',battlefieldId:'shinto',publicRevealId:'face-1',name:'魔弹'};
 const card={instanceId:'attack1',definitionId:'basic.a',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',publiclyVisible:true,powerBreakdown:[{stage:'event',labelZh:'事件：《魔弹》',eventSource:source,before:6,after:9}]};
 const fields={players:[{id:'p1',locationId:'shinto'}],cards:[card],boardLocations:{shinto:{closed:false,effects:[],eventSources:[source]}}};
 const rail=(view:unknown)=><V3PlayerStatusRail rawTokens={[]} ownerPlayerId="p1" eventView={view as never} locationLabels={new Map([['shinto','新都']])}/>;
 const ui=render(rail(fields));const badge=screen.getByText('《魔弹》');fireEvent.click(badge);
 expect(screen.getByRole('region',{name:'本家状态与标记轨'})).toHaveTextContent('新都');
 expect(screen.getByRole('region',{name:'本家状态与标记轨'})).toHaveTextContent('6 → 9');
 ui.rerender(rail({...fields,cards:[{...card,faceDown:true}]}));expect(screen.queryByText('《魔弹》')).toBeNull();
 ui.rerender(rail({...fields,boardLocations:{shinto:{closed:false,effects:[],eventSources:[{...source,publicRevealId:'next-face'}]}}}));expect(screen.queryByText('《魔弹》')).toBeNull();
});

it('layers an authorized training cover onto its exact original card and keeps each face inspectable',()=>{
  const original=makeCard('servant-training','原从者技',{visibility:'公开',imageUrl:'/servant.png'});
  const sibling=makeCard('other-servant','其他技能',{visibility:'公开'});
  const school={...makeCard('sion-library','图书馆',{visibility:'仅自己',imageUrl:'/library.png'}),
    trainingCover:{coveredInstanceId:original.instanceId,experience:2,trainingRewardCount:1,preparationAbilityId:'sion.s1.train-library'}};
  const gym={...makeCard('sion-gym','体育馆',{visibility:'仅自己'}),
    trainingCover:{coveredInstanceId:sibling.instanceId,experience:0}};
  const props={servantSkills:[original,sibling],masterSkills:[school,gym],masterAttackCards:[],availableActions:[],
    isSpectator:false,onDispatch:vi.fn(),onInspectCard:vi.fn()};
  const {container,rerender}=render(<V3UnifiedSkillGrid {...props}/>);
  const originalSlot=container.querySelector('[data-f05d-skill-card="servant-training"]')!;
  const face=screen.getByRole('button',{name:'检视覆盖牌 图书馆'});
  expect(originalSlot).toContainElement(face);
  expect(face).toHaveClass('is-training-ready');
  expect(face).toHaveTextContent('可训练');
  expect(originalSlot).toHaveTextContent('经验 ×2');
  expect(container.querySelector('[data-f05d-skill-card="other-servant"]')).toHaveTextContent('经验 ×0');
  expect(container.querySelectorAll('article[data-f05d-skill-card]')).toHaveLength(2);
  fireEvent.click(face);
  fireEvent.click(screen.getByRole('button',{name:'真实技能 原从者技'}));
  expect(props.onInspectCard.mock.calls).toEqual([[school],[original]]);
  rerender(<V3UnifiedSkillGrid {...props} masterSkills={[{...school,trainingCover:{...school.trainingCover,experience:3}},gym]}/>);
  expect(originalSlot).toHaveTextContent('经验 ×3');
  rerender(<V3UnifiedSkillGrid {...props} masterSkills={[]}/>);
  expect(originalSlot).not.toHaveTextContent('图书馆');
  expect(originalSlot).toHaveTextContent('原从者技');
  rerender(<V3UnifiedSkillGrid {...props} isSpectator/>);
  expect(screen.queryByRole('button',{name:'检视覆盖牌 图书馆'})).toBeNull();
  expect(screen.queryByText('经验 ×2')).toBeNull();
});


it('opens and closes the current school preview without submitting a choice',async()=>{
  const {SionOpeningTrainingPreview}=await import('../SionOpeningTrainingPreview');
  const {container}=render(<SionOpeningTrainingPreview preview={{name:'迦勒底·食堂',rulesZh:'训练：替换为职阶 EX 技能'}}/>);
  const button=screen.getByRole('button',{name:'查看《迦勒底·食堂》效果'});
  button.focus();
  fireEvent.click(button);
  expect(screen.getByRole('dialog',{name:'检视卡牌：迦勒底·食堂'})).toHaveTextContent('训练：替换为职阶 EX 技能');
  expect(container.querySelector('form')).toBeNull();
  const close=screen.getByRole('button',{name:'关闭卡牌检视'});
  expect(close).toHaveFocus();
  fireEvent.click(close);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(button).toHaveFocus();
});

it('keeps derived reference cards (e.g. Oberon unentered Avenger) inspect-only and non-targetable/non-actionable in V3UnifiedSkillGrid', () => {
  const realSkill = makeCard('p1-servant.oberon.skill.sc-oberon-1', '与彼方同坠的梦之瞳眸', { visibility: '仅自己' });
  const derivedAvenger = {
    ...makeCard('derived-ref-p1-card.x-avenger', '复仇者职阶卡（Avenger Class）', {
      cardType: '衍生说明',
      visibility: '仅本人',
      playKind: 'ability_only',
    }),
    definitionId: 'card.x-avenger',
  };
  const onInspectCard = vi.fn();
  const onDispatch = vi.fn();
  const { container } = render(
    <V3UnifiedSkillGrid
      servantSkills={[realSkill, derivedAvenger]}
      masterSkills={[]}
      masterAttackCards={[]}
      availableActions={[
        {
          actionId: 'bogus-derived-action',
          ownerPlayerId: 'p1',
          label: '不应出现的动作',
          abilityId: 'bogus',
          abilityLabel: '不应出现的动作',
          kind: 'play_card',
          sourceCardInstanceId: derivedAvenger.instanceId,
          backendCommand: { type: 'activate_ability', cardInstanceId: derivedAvenger.instanceId, abilityId: 'bogus' },
        },
      ]}
      legalDecisionTargetSet={new Set([derivedAvenger.instanceId])}
      isSpectator={false}
      onDispatch={onDispatch}
      onInspectCard={onInspectCard}
    />,
  );
  const derivedEl = container.querySelector('[data-f05d-skill-card="derived-ref-p1-card.x-avenger"]') as HTMLElement;
  expect(derivedEl).not.toBeNull();
  expect(derivedEl.getAttribute('data-derived-reference')).toBe('true');
  expect(derivedEl.getAttribute('data-f05d-action-count')).toBe('0');
  expect(derivedEl.getAttribute('data-choice')).toBeNull();
  // No action buttons may render on a derived reference card — only the inspect name button
  expect(derivedEl.querySelector('.v3-f05d-vcard__actions')).toBeNull();
  fireEvent.click(derivedEl);
  expect(onInspectCard).toHaveBeenCalledWith(derivedAvenger);
  expect(onDispatch).not.toHaveBeenCalled();

  const inspectBtn = screen.getByRole('button', { name: '检视派生参考卡 复仇者职阶卡（Avenger Class）' });
  fireEvent.click(inspectBtn);
  expect(onInspectCard).toHaveBeenCalledTimes(2);
  expect(onDispatch).not.toHaveBeenCalled();
});
