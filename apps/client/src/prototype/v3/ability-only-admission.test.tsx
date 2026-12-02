import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMatchSession } from '@fd/rules/match-session';
import { projectSevenAuthoringSessionFixture } from '../../state/seven-authoring-smoke-fixture';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';
import { V3PhaseAbilityPanel } from './V3PhaseAbilityPanel';

const id='servant.achilles.skill.sc-achilles-1';
const lineup=['servant.achilles','servant.ibaraki','servant.billy','servant.hokusai','servant.ozymandias','servant.suzuka','servant.xiangyu'] as const;
function sourceFixture(){
  const session=createMatchSession({
    seed:20260905,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingServantIds:[...lineup],
  });
  const source=session.state.cards.find(c=>c.definitionId===id)!;
  return {session,source,pid:source.controllerPlayerId};
}
describe('ability-only production projection and UI',()=>{
  it('preserves missing printed numbers and the explicit identity in the owner projection',()=>{
    const {session,source,pid}=sourceFixture();
    const fixture=projectSevenAuthoringSessionFixture(session,pid);
    expect(fixture.self.skills).toContain(source.instanceId);
    const card=fixture.cards.find(c=>c.instanceId===source.instanceId)!;
    expect(card.playKind).toBe('ability_only');
    expect(card.cost).toBeUndefined();expect(card.power).toBeUndefined();
  });
  it('does not leak a hidden source, and preserves absent numbers when it becomes public',()=>{
    const {session,source,pid}=sourceFixture();
    const other=session.state.players.find(p=>p.id!==pid)!.id;
    expect(projectSevenAuthoringSessionFixture(session,other).cards.some(c=>c.instanceId===source.instanceId)).toBe(false);
    source.visibility={scope:'public'};
    const card=projectSevenAuthoringSessionFixture(session,other).cards.find(c=>c.instanceId===source.instanceId)!;
    expect(card.playKind).toBe('ability_only');
    expect(card.cost).toBeUndefined();expect(card.power).toBeUndefined();
  });
  it('renders the live skill without fake zero pips and clicking still opens inspection',()=>{
    const {session,pid}=sourceFixture(),seat=session.state.players.find(p=>p.id===pid)!.seat;
    render(<V3LiveRuntimeTable sandboxMode initialStartingServantIds={lineup} />);
    fireEvent.change(screen.getByRole('combobox',{name:'切换视角客户端'}),{target:{value:seat===1?'host':`client-${seat}`}});
    const button=screen.getByRole('button',{name:'真实技能 勇者的不凋花'});
    expect(within(button).queryByText(/^费 /)).not.toBeInTheDocument();
    expect(within(button).queryByText(/^威 /)).not.toBeInTheDocument();
    fireEvent.click(button);
    fireEvent.click(screen.getByRole('menuitem', { name: '检视卡牌' }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });
  it('keeps the real inactive-source combat ability available and dispatchable from the phase panel',()=>{
    const {session,source,pid}=sourceFixture(),s=session.state;
    s.round.activePhase='battle';s.round.prioritySeat=s.players.find(p=>p.id===pid)!.seat;
    s.eventPlacements=[];s.currentSituationModifiers=[];
    for(const p of s.players)p.locationId='miyama_town';
    s.abilityRuntime!.hostRequests=[];s.abilityRuntime!.responseWindows=[];delete s.abilityRuntime!.pendingDecision;
    s.abilityRuntime!.revealedServants=s.abilityRuntime!.revealedServants.filter(p=>p!==pid);
    const fixture=projectSevenAuthoringSessionFixture(session,pid);
    const action=fixture.availableActions.find(a=>a.backendCommand?.type==='activate_ability'&&a.backendCommand.abilityId==='sc-achilles-1.gale-advance');
    expect(action).toBeDefined();
    const dispatch=vi.fn((a:any)=>{expect(session.dispatchPlayerAction(pid,a.backendCommand).ok).toBe(true);});
    render(<V3PhaseAbilityPanel phaseLabel="战斗阶段" availableActions={[action!]} interactionWindows={[]}
      cardsById={new Map(fixture.cards.map(c=>[c.instanceId,c]))} cardZoneLabelById={new Map([[source.instanceId,'技能区']])}
      onDispatchAction={dispatch} onInspectCard={vi.fn()} />);
    const button=screen.getAllByRole('button').find(b=>b.textContent?.includes('发动'))!;
    expect(button).toBeDefined();fireEvent.click(button);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(source.zone).toBe('skill');
  });
});
