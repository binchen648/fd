import { afterKiritsuguSetup } from '../../../../../packages/rules/src/__tests__/kiritsugu-fixture-opening';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { createMatchSession } from '@fd/rules/match-session';
import { projectSevenAuthoringSessionFixture } from '../../state/seven-authoring-smoke-fixture';
import { resolveBasicAttackFace } from '../../state/fd-asset-registry';
import { V3OwnDiscard } from './own-discard';

function completeFormalOpening(session: ReturnType<typeof createMatchSession>) {
  afterKiritsuguSetup(session);
  for (let n=0; n<8; n++) {
    const d=session.state.abilityRuntime?.pendingDecision;
    if (d?.context.abilityId!=='sion.s1.training') return session;
    expect(d.controllerId).toBe('p2');
    const a=session.getPlayerView(d.controllerId).legalActions.find(a=>a.type==='choose_target' && a.decisionId===d.id);
    if(a?.type!=='choose_target'||a.candidates.length<a.min||a.max<a.min) throw new Error('No legal opening choice');
    expect(session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:a.candidates.slice(0,a.min)}).ok).toBe(true);
  }
  throw new Error('Opening did not complete');
}

describe('self discard and basic attack printed cost', () => {
  it.each(['strength','agility','magecraft'])('shows one mana on printed %s five and retains canonical basic costs', family=>{
    const legacyPrefix = ({strength:'b',agility:'q',magecraft:'a'} as const)[family as 'strength'|'agility'|'magecraft'];
    expect(resolveBasicAttackFace(`card.card${legacyPrefix}4`)).toMatchObject({ power: 5, cost: 1 });
    expect(resolveBasicAttackFace(`card.card${legacyPrefix}5`)).toMatchObject({ power: 7, cost: 3 });
    expect(resolveBasicAttackFace(`basic.${family}.4`)?.cost).toBe(0);
    expect(resolveBasicAttackFace(`basic.${family}.5`)?.cost).toBe(1);
    const code = ({strength:'b',agility:'q',magecraft:'a'} as const)[family as 'strength'|'agility'|'magecraft'];
    expect(resolveBasicAttackFace(`card.card${code}4`)?.cost).toBe(1);
    expect(resolveBasicAttackFace(`card.card${code}5`)?.cost).toBe(3);
  });
  it('opens an empty discard and closes with Escape', () => {
    render(<V3OwnDiscard cardIds={[]} cardsById={new Map()} onInspect={vi.fn()} />);
    fireEvent.click(screen.getByRole('button',{name:'弃牌堆 0'}));
    expect(screen.getByText('当前弃牌堆为空')).toBeInTheDocument();
    fireEvent.keyDown(window,{key:'Escape'});
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('button',{name:'弃牌堆 0'})).toHaveFocus();
  });
  it('shows only the supplied self discard from a real Session, with inspectable cards', () => {
    const session=completeFormalOpening(createMatchSession());
    const own=session.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')!;
    const other=session.state.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='hand')!;
    own.zone='discard';other.zone='discard';
    const fixture=projectSevenAuthoringSessionFixture(session,'p1');
    const cardsById=new Map(fixture.cards.map(c=>[c.instanceId,c]));
    const inspect=vi.fn();
    render(<V3OwnDiscard cardIds={fixture.self.discard ?? []} cardsById={cardsById} onInspect={inspect} />);
    fireEvent.click(screen.getByRole('button',{name:'弃牌堆 1'}));
    const dialog=screen.getByRole('dialog',{name:'本人弃牌堆'});
    expect(dialog.querySelectorAll('[data-card-instance]')).toHaveLength(1);
    expect(dialog.querySelector('[data-card-instance]')?.getAttribute('data-card-instance')).toBe(own.instanceId);
    expect(screen.getByRole('button',{name:'关闭弃牌堆'})).toHaveFocus();
    fireEvent.keyDown(window,{key:'Tab',shiftKey:true});
    expect(screen.getByRole('button',{name:`查看弃牌 ${cardsById.get(own.instanceId)!.name}`})).toHaveFocus();
    fireEvent.keyDown(window,{key:'Tab'});
    expect(screen.getByRole('button',{name:'关闭弃牌堆'})).toHaveFocus();
    fireEvent.click(screen.getByRole('button',{name:`查看弃牌 ${cardsById.get(own.instanceId)!.name}`}));
    expect(inspect).toHaveBeenCalledWith(cardsById.get(own.instanceId));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
