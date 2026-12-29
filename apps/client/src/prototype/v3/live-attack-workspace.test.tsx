import { afterKiritsuguSetup } from '../../../../../packages/rules/src/__tests__/kiritsugu-fixture-opening';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMatchSession } from '@fd/rules/match-session';
import { projectSevenAuthoringSessionFixture } from '../../state/seven-authoring-smoke-fixture';
import { resolveCardStageActions, V3MasterAttackCards, V3StagedAttackCards } from './live-attack-workspace';
import type { ClientAvailableAction } from '../../state/playtest-fixture-loader';
import { referenceOpeningMasterIds } from '../../test/reference-opening-masters';

function maiyaCards() {
  const session = afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceOpeningMasterIds }));
  const source = session.state.cards.find(card => card.definitionId === 'master.maiya.deck.support-shot')!;
  const fixture = projectSevenAuthoringSessionFixture(session, source.ownerPlayerId);
  return { fixture, support: fixture.cards.find(card => card.instanceId === source.instanceId)! };
}

describe('live attack workspace production metadata', () => {
  it('identifies the real Maiya support-shot instance as an additional master attack', () => {
    const session = afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceOpeningMasterIds }));
    const source = session.state.cards.find(card => card.definitionId === 'master.maiya.deck.support-shot')!;
    const fixture = projectSevenAuthoringSessionFixture(session, source.ownerPlayerId);
    const card = fixture.cards.find(card => card.instanceId === source.instanceId);
    expect(source.zone).toBe('skill');
    expect(fixture.self.masterSkills).toContain(source.instanceId);
    expect(card).toMatchObject({ playKind: 'attack', requiredAdditionalPlay: true });
  });
  it('does not classify ordinary master abilities as playable attacks', () => {
    const session = afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceOpeningMasterIds }));
    const ordinaryMaster = session.pairings.find(pairing => pairing.master.id === 'master.olga-marie');
    expect(ordinaryMaster).toBeDefined();
    const fixture = projectSevenAuthoringSessionFixture(session, ordinaryMaster!.playerId);
    const cards = fixture.cards.filter(card => fixture.self.masterSkills?.includes(card.instanceId));
    expect(cards.map(card => card.definitionId).sort()).toEqual([
      'master.olga-marie.skill.astronomical-science',
      'master.olga-marie.skill.chaldeas',
      'master.olga-marie.skill.trismegistus-grief',
    ]);
    for (const card of cards) {
      expect(card, card.definitionId).toMatchObject({ playKind: 'ability_only', requiredAdditionalPlay: false });
    }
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
  it('stages the selected face before direct play and keeps direct-only faces available', () => {
    const { support } = maiyaCards();
    const dispatch = vi.fn();
    const make = (type: 'play_card' | 'stage_attack_card', faceDown: boolean): ClientAvailableAction => ({
      actionId: type + '-' + faceDown,
      kind: 'play_card',
      ownerPlayerId: 'p3',
      label: type,
      sourceCardInstanceId: support.instanceId,
      backendCommand: { type, cardInstanceId: support.instanceId, ...(faceDown ? { faceDown } : {}) },
    });
    const directUp = make('play_card', false);
    const directDown = make('play_card', true);
    const stageUp = make('stage_attack_card', false);
    const stageDown = make('stage_attack_card', true);
    const { rerender } = render(<V3MasterAttackCards cards={[support]} actions={[directUp, directDown, stageUp, stageDown]}
      onDispatch={dispatch} onInspect={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: '明置 援护射击' }));
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(stageUp);
    dispatch.mockClear();
    fireEvent.click(screen.getByRole('button', { name: '暗置 援护射击' }));
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(stageDown);

    rerender(<V3MasterAttackCards cards={[support]} actions={[directUp, directDown, stageUp]} onDispatch={dispatch} onInspect={vi.fn()} />);
    dispatch.mockClear();
    fireEvent.click(screen.getByRole('button', { name: '暗置 援护射击' }));
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(directDown);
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

  it('renders authoritative face-up / face-down pills from stagedEntries without inventing flip commands', () => {
    const { fixture } = maiyaCards();
    const ordinary = fixture.cards.filter(c => fixture.self.hand.includes(c.instanceId)).slice(0, 2);
    render(
      <V3StagedAttackCards
        cards={ordinary}
        stagedEntries={[
          { cardInstanceId: ordinary[0]!.instanceId, faceDown: false },
          { cardInstanceId: ordinary[1]!.instanceId, faceDown: true },
        ]}
      />,
    );
    const normalZone = screen.getByLabelText('普通攻击暂存');
    expect(within(normalZone).getByText('明置')).toBeInTheDocument();
    expect(within(normalZone).getByText('暗置')).toBeInTheDocument();
  });

  it('resolves per-card dual/single/empty stage actions strictly from authoritative availableActions', () => {
    const actions: ClientAvailableAction[] = [
      { actionId: 'a1', kind: 'play_card', ownerPlayerId: 'p1', label: '明置', sourceCardInstanceId: 'c1', backendCommand: { type: 'stage_attack_card', cardInstanceId: 'c1', faceDown: false } },
      { actionId: 'a2', kind: 'play_card', ownerPlayerId: 'p1', label: '暗置', sourceCardInstanceId: 'c1', backendCommand: { type: 'stage_attack_card', cardInstanceId: 'c1', faceDown: true } },
      { actionId: 'a3', kind: 'play_card', ownerPlayerId: 'p1', label: '仅明置', sourceCardInstanceId: 'c2', backendCommand: { type: 'stage_attack_card', cardInstanceId: 'c2', faceDown: false } },
    ];
    const dual = resolveCardStageActions(actions, 'c1');
    expect(dual.hasDualMode).toBe(true);
    expect(dual.faceUp?.actionId).toBe('a1');
    expect(dual.faceDown?.actionId).toBe('a2');

    const single = resolveCardStageActions(actions, 'c2');
    expect(single.hasDualMode).toBe(false);
    expect(single.faceUp?.actionId).toBe('a3');
    expect(single.faceDown).toBeUndefined();

    const none = resolveCardStageActions(actions, 'c3');
    expect(none.hasDualMode).toBe(false);
    expect(none.faceUp).toBeUndefined();
    expect(none.faceDown).toBeUndefined();
  });
});

it('same native master attack offers explicit ordinary and additional controls with authoritative cost and command',()=>{
 const {support}=maiyaCards();const card={...support,instanceId:'cremation',name:'\u706b\u846c\u5f0f\u5178',currentManaCost:0,cremationAdditionalManaCost:1};
 const normal:ClientAvailableAction={actionId:'normal',kind:'play_card',ownerPlayerId:'p1',label:'normal',sourceCardInstanceId:card.instanceId,backendCommand:{type:'stage_attack_card',cardInstanceId:card.instanceId}};
 const addition:ClientAvailableAction={...normal,actionId:'addition',backendCommand:{type:'stage_attack_card',cardInstanceId:card.instanceId,cremationMode:'additional'}};
 expect(resolveCardStageActions([addition,normal],card.instanceId).faceUp).toEqual(normal);
 const dispatch=vi.fn();render(<V3MasterAttackCards cards={[card]} actions={[addition,normal]} onDispatch={dispatch} onInspect={vi.fn()} />);
 fireEvent.click(screen.getByRole('button',{name:'\u666e\u901a \u706b\u846c\u5f0f\u5178 (0 \u9b54)'}));
 fireEvent.click(screen.getByRole('button',{name:'\u8ffd\u52a0 \u706b\u846c\u5f0f\u5178 (1 \u9b54)'}));
 expect(dispatch.mock.calls).toEqual([[normal],[addition]]);
});

import { playChoiceLabel } from './table-action-owners';
it('keeps two same-card play modes distinct and leaves the ordinary face shortcut unchanged',()=>{
 const normal: ClientAvailableAction={actionId:'normal',kind:'play_card',ownerPlayerId:'p1',label:'normal',sourceCardInstanceId:'same-card',backendCommand:{type:'stage_attack_card',cardInstanceId:'same-card'}};
 const converted: ClientAvailableAction={...normal,actionId:'convert',backendCommand:{type:'stage_attack_card',cardInstanceId:'same-card',basicAttackConversion:'basic.luck'}};
 const decision=resolveCardStageActions([converted,normal],'same-card');
 expect(decision.choices).toEqual([converted,normal]);expect(decision.faceUp).toEqual(normal);
 expect(playChoiceLabel(converted)).toContain('\u8f6c\u6362\u4e3a\u5e78\u8fd0');
 expect(resolveCardStageActions([converted],'same-card').faceUp).toEqual(converted);
});
