import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { V3ArcaneTablePrototype } from './V3ArcaneTablePrototype';
import { resolveProjectedCardVisibility, type V3ProjectedCard } from './v3-contracts';

describe('V3ArcaneTablePrototype — F03 Dual-Card PlayCommitWorkspace (F03-01 ~ F03-16)', () => {
  it('F03-01 ~ F03-04: selects 0/2 -> 1/2 -> 2/2 normal cards with NO redundant 8-mana gate and handles duplicate/full clicks safely', () => {
    render(<V3ArcaneTablePrototype />);

    // F03-01: Default idle 0/2
    const tray = screen.getByLabelText('本次双牌出牌槽位');
    expect(tray.textContent).toContain('0/2');
    expect(screen.getByRole('button', { name: '确认打出' })).toBeDisabled();

    // F03-02: Select 1st card -> 1/2
    fireEvent.click(screen.getByRole('button', { name: /手牌 力量攻击 4/ }));
    expect(tray.textContent).toContain('1/2');
    expect(screen.getByRole('button', { name: '确认打出' })).toBeDisabled();

    // F03-03 & F03-04: Select 2nd normal card -> 2/2, no 8-mana gate required
    fireEvent.click(screen.getByRole('button', { name: /手牌 魔术攻击 5/ }));
    expect(tray.textContent).toContain('2/2');
    const gate = screen.getByLabelText('统一技能出牌门槛检查');
    expect(gate.getAttribute('data-gate-required')).toBe('false');
    expect(gate.textContent).toContain('无需技能出牌门槛');
    expect(screen.getByRole('button', { name: '确认打出' })).not.toBeDisabled();

    // Clicking a 3rd card when 2/2 is full refuses silent overwrite and shows explicit notice
    fireEvent.click(screen.getByRole('button', { name: /手牌 幸运/ }));
    expect(screen.getByRole('alert').textContent).toContain('不会静默覆盖');

    // Removing Slot A recovers cleanly to 1/2
    fireEvent.click(screen.getByRole('button', { name: '移除槽位 A 的 力量攻击 4' }));
    expect(tray.textContent).toContain('1/2');
  });

  it('F03-05 ~ F03-07: checks unified 8-mana gate ONCE for 1 or 2 skill cards and blocks commit when mana < 8', () => {
    render(<V3ArcaneTablePrototype />);

    // F03-05: 1 skill card + 1 normal card -> unified 8-mana gate satisfied at 8/12
    fireEvent.click(screen.getByRole('button', { name: /从者技能 黄金鹿与暴风夜/ }));
    fireEvent.click(screen.getByRole('button', { name: /手牌 力量攻击 4/ }));
    const gate = screen.getByLabelText('统一技能出牌门槛检查');
    expect(gate.getAttribute('data-gate-required')).toBe('true');
    expect(gate.getAttribute('data-gate-satisfied')).toBe('true');
    expect(gate.textContent).toContain('统一技能门槛（1张技能）：8 蓝');
    expect(screen.getByRole('button', { name: '确认打出' })).not.toBeDisabled();

    // F03-06: Replace normal card with 2nd skill card -> STILL checked ONCE (2张技能: 8蓝)
    fireEvent.click(screen.getByRole('button', { name: '移除槽位 B 的 力量攻击 4' }));
    fireEvent.click(screen.getByRole('button', { name: /从者技能 骑乘/ }));
    expect(gate.textContent).toContain('统一技能门槛（2张技能）：8 蓝');
    expect(gate.getAttribute('data-gate-satisfied')).toBe('true');

    // F03-07: Switch simulated mana to 6/12 -> blocks commit and explains reason
    fireEvent.click(screen.getByRole('button', { name: /切换模拟魔力/ }));
    expect(gate.getAttribute('data-gate-satisfied')).toBe('false');
    expect(gate.textContent).toContain('当前魔力不足');
    expect(screen.getByRole('button', { name: '确认打出' })).toBeDisabled();
  });

  it('F03-08 ~ F03-14: configures optional abilities independently, picks/cancels map targets, updates PowerPreview, and commits atomically', async () => {
    render(<V3ArcaneTablePrototype />);

    // F03-08: Both cards have optional abilities (default OFF, never blocks commit)
    fireEvent.click(screen.getByRole('button', { name: /从者技能 黄金鹿与暴风夜/ }));
    fireEvent.click(screen.getByRole('button', { name: /手牌 魔术攻击 5/ }));

    const preview = screen.getByLabelText('实时战力预估');
    expect(preview.textContent).toContain('PREVIEW · 非权威结算');
    expect(preview.textContent).toContain('基础 18'); // 13 + 5
    expect(preview.textContent).toContain('预计 18');

    // F03-10 & F03-13: Activate non-targeted optional ability on Slot B (魔术攻击 5 -> +2 威)
    fireEvent.click(screen.getByRole('button', { name: /Slot B 魔术攻击 5 阶段能力：不发动/ }));
    expect(preview.textContent).toContain('修正 +2');
    expect(preview.textContent).toContain('预计 20');

    // F03-11: Activate targeted optional ability on Slot A (黄金鹿与暴风夜 -> enters map target picker)
    fireEvent.click(screen.getByRole('button', { name: /Slot A 黄金鹿与暴风夜 阶段能力：不发动/ }));
    expect(screen.getByLabelText('地图能力目标选择器')).toBeTruthy();
    expect(screen.getByLabelText('合法目标地点：新都')).toBeTruthy();

    // F03-12: Cancel target selection returns cleanly with no stale target
    fireEvent.click(screen.getByRole('button', { name: '取消目标选择并返回能力配置' }));
    expect(screen.queryByLabelText('地图能力目标选择器')).toBeNull();
    expect(preview.textContent).toContain('预计 20');

    // Re-activate Slot A targeted ability and pick Shinto -> +2 more power (total 22)
    fireEvent.click(screen.getByRole('button', { name: /Slot A 黄金鹿与暴风夜 阶段能力：不发动/ }));
    fireEvent.click(screen.getByLabelText('合法目标地点：新都'));
    expect(preview.textContent).toContain('修正 +4');
    expect(preview.textContent).toContain('预计 22');

    // F03-14: Unified Commit -> transitions through SUBMITTING animation -> updates timeline & clears slots
    fireEvent.click(screen.getByRole('button', { name: '确认打出' }));
    expect(
      await screen.findByText(/\[原型模拟\] 一次性打出「黄金鹿与暴风夜」\+「魔术攻击 5」/),
    ).toBeTruthy();
    expect(screen.getByLabelText('本次双牌出牌槽位').textContent).toContain('0/2');
  });

  it('F03-09 & F03-16: shows single optional ability cleanly, opens 7-player CombatSpotlight, and enforces opponent face-down privacy', () => {
    render(<V3ArcaneTablePrototype />);

    // F03-09: Only one card has optional ability
    fireEvent.click(screen.getByRole('button', { name: /手牌 力量攻击 4/ }));
    fireEvent.click(screen.getByRole('button', { name: /手牌 魔术攻击 5/ }));
    const optOverview = screen.getByLabelText('可选阶段能力总览');
    expect(optOverview.textContent).toContain('可选阶段能力 (1)');

    // F03-16: 7-player CombatSpotlight & opponent face-down zero leak
    fireEvent.click(screen.getByRole('button', { name: '七人同地·新都' }));
    fireEvent.click(screen.getByRole('button', { name: '展开 新都 战斗聚焦层' }));
    const spotlight = screen.getByRole('dialog', { name: '新都 战斗聚焦层' });
    expect(spotlight.textContent).toContain('7 名参战者');
    expect(spotlight.textContent).toContain('合计威力 15');
    expect(spotlight.textContent).toContain('✕ 败北·无胜者资格');

    fireEvent.click(within(spotlight).getByRole('button', { name: '肯尼斯 的暗置牌（无查看权限）' }));
    const inspector = screen.getByRole('dialog', { name: '卡牌检视：暗置牌' });
    expect(inspector.textContent).toContain('隐藏信息受服务端投影保护');
    expect(inspector.textContent).not.toContain('力量攻击 3');

    const rawHidden: V3ProjectedCard = {
      instanceId: 'hidden-field-99',
      ownerPlayerId: 'p2',
      controllerPlayerId: 'p2',
      zone: 'attack_area',
      publiclyVisible: false,
      faceDown: true,
      dataSource: 'PROTOTYPE_FIXTURE',
    };
    expect(resolveProjectedCardVisibility(rawHidden, 'p1').canInspectFace).toBe(false);
  });
});
