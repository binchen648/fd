import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { computeDynamicHandLayout } from './V3DynamicHandFan';
import { V3PlayerStatusRail } from './V3PlayerStatusRail';
import { V3Zone2CollapsiblePanel } from './V3Zone2CollapsiblePanel';
import { computeSkillFanLayout, V3UnifiedSkillGrid } from './V3UnifiedSkillGrid';
import { resolveF05DSkillDisplayMeta } from './f05d-card-meta';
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
      selfMana: 4,
      inActionPhase: true,
      isSpectator: false,
    });
    expect(mMeta.manaCostLabel).toBeNull();
    expect(mMeta.powerLabel).toBeNull();
    expect(mMeta.isPassive).toBe(true);
    expect(mMeta.isMasterNative).toBe(true);

    const sMeta = resolveF05DSkillDisplayMeta(npAttack, [], {
      group: 'servant',
      selfMana: 8,
      inActionPhase: true,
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
    expect(spacious).toEqual({ cardWidth: 108, cardHeight: 158, gapPx: 8, overlapPx: 0 });
    const crowded1920 = computeSkillFanLayout(480, 6, false);
    expect(crowded1920.overlapPx).toBeGreaterThan(0);
    expect(crowded1920.gapPx).toBe(0);
    const crowded1280 = computeSkillFanLayout(344, 6, true);
    expect(crowded1280.cardWidth).toBe(92);
    expect(crowded1280.cardHeight).toBe(120);
    expect(crowded1280.overlapPx).toBeGreaterThan(0);

    // 12 hand cards at 1280x720 (~470px) fit without overflow
    const hand12 = computeDynamicHandLayout(470, 12, 98);
    const total12W = hand12.cardWidth + 11 * (hand12.cardWidth - hand12.overlapPx);
    expect(total12W).toBeLessThanOrEqual(470);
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
