import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMatchSession } from '@fd/rules/match-session';
import { projectSevenAuthoringSessionFixture } from '../../state/seven-authoring-smoke-fixture';
import { V3MasterAttackCards, V3StagedAttackCards } from './live-attack-workspace';
import type { ClientAvailableAction } from '../../state/playtest-fixture-loader';

function maiyaCards() {
  const session = createMatchSession();
  const source = session.state.cards.find(card => card.definitionId === 'master.maiya.deck.support-shot')!;
  const fixture = projectSevenAuthoringSessionFixture(session, source.ownerPlayerId);
  return { fixture, support: fixture.cards.find(card => card.instanceId === source.instanceId)! };
}

describe('live attack workspace production metadata', () => {
  it('identifies the real Maiya support-shot instance as an additional master attack', () => {
    const session = createMatchSession();
    const source = session.state.cards.find(card => card.definitionId === 'master.maiya.deck.support-shot')!;
    const fixture = projectSevenAuthoringSessionFixture(session, source.ownerPlayerId);
    const card = fixture.cards.find(card => card.instanceId === source.instanceId);
    expect(source.zone).toBe('skill');
    expect(fixture.self.masterSkills).toContain(source.instanceId);
    expect(card).toMatchObject({ playKind: 'attack', requiredAdditionalPlay: true });
  });
  it('does not classify ordinary master abilities as playable attacks', () => {
    const session = createMatchSession();
    const fixture = projectSevenAuthoringSessionFixture(session, 'p1');
    const cards = fixture.cards.filter(card => fixture.self.masterSkills?.includes(card.instanceId));
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every(card => card.playKind === 'support' && card.requiredAdditionalPlay === false)).toBe(true);
  });
});

describe('master attack cards and complete staged display', () => {
  it('shows support shot and allows inspection while authoritative staging is unavailable', () => {
    const { support } = maiyaCards();
    const inspect = vi.fn(), dispatch = vi.fn();
    render(<V3MasterAttackCards cards={[support]} actions={[]} onDispatch={dispatch} onInspect={inspect} />);
    expect(screen.getByRole('button', { name: '追加 援护射击' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: '追加 援护射击' }));
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: '查看御主技能 援护射击' }));
    expect(inspect).toHaveBeenCalledWith(support);
  });
  it('dispatches only the provided authoritative stage command', () => {
    const { support } = maiyaCards();
    const dispatch = vi.fn();
    const action: ClientAvailableAction = { actionId:'stage-support', kind:'play_card', ownerPlayerId:'p3', label:'追加援护射击', sourceCardInstanceId:support.instanceId, backendCommand:{type:'stage_attack_card',cardInstanceId:support.instanceId} };
    const { rerender } = render(<V3MasterAttackCards cards={[support]} actions={[action]} onDispatch={dispatch} onInspect={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '追加 援护射击' }));
    expect(dispatch).toHaveBeenCalledWith(action);
    rerender(<V3MasterAttackCards cards={[support]} actions={[]} onDispatch={dispatch} onInspect={vi.fn()} />);
    expect(screen.getByRole('button', { name: '追加 援护射击' })).toBeDisabled();
  });
  it('shows two ordinary cards and every additional card in separate lists', () => {
    const { fixture, support } = maiyaCards();
    const ordinary = fixture.cards.filter(c=>fixture.self.hand.includes(c.instanceId)).slice(0,2);
    render(<V3StagedAttackCards cards={[...ordinary,support,{...support,instanceId:'ui-only-extra-copy',name:'第二张追加牌'}]} />);
    const normalZone = screen.getByLabelText('普通攻击暂存');
    for(const card of ordinary) expect(within(normalZone).getByText(card.name)).toBeInTheDocument();
    const additionalZone = screen.getByLabelText('追加攻击暂存');
    expect(within(additionalZone).getByText('援护射击')).toBeInTheDocument();
    expect(within(additionalZone).getByText('第二张追加牌')).toBeInTheDocument();
    expect(screen.getByText('普通攻击 2 张 · 追加 2 张（不占普通额度）')).toBeInTheDocument();
  });
  it('renders all ordinary cards if the server grants an allowance above two', () => {
    const { fixture } = maiyaCards();
    const ordinary = fixture.cards.filter(c=>fixture.self.hand.includes(c.instanceId)).slice(0,3);
    render(<V3StagedAttackCards cards={ordinary} />);
    expect(screen.getByText('普通攻击 3 张 · 追加 0 张（不占普通额度）')).toBeInTheDocument();
    expect(screen.getByLabelText('普通攻击暂存').children).toHaveLength(3);
  });
});
