import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { createMatchSession } from '@fd/rules/match-session';
import { finishOpening } from '../../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import { referenceOpeningMasterIds } from '../../test/reference-opening-masters';
import MatchTable from '../../pages/MatchTable';
import { projectSevenAuthoringSessionFixture } from '../../state/seven-authoring-smoke-fixture';
import { projectRemoteRoomFixture } from '../../state/remote-room-fixture';
import { V3PhaseAbilityPanel } from './V3PhaseAbilityPanel';

it('opens the server option window for the seal holder without an operation card; other viewers get no action', () => {
  const session = createMatchSession({
    startingMasterIds: referenceOpeningMasterIds,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    seed:20261210, startingServantIds:['servant.kagetora','servant.achilles','servant.ibaraki','servant.billy','servant.hokusai','servant.ozymandias','servant.suzuka'],
  });
  finishOpening(session);
  const s=session.state, card=s.cards.find(c=>c.definitionId==='servant.kagetora.skill.sc-kagetora-1')!;
  const target=card.ownerPlayerId, holder=s.players.find(p=>p.id!==target)!, other=s.players.find(p=>p.id!==target && p.id!==holder.id)!;
  // Start from an idle action-phase fixture rather than the opening event reveal window.
  s.abilityRuntime!.responseWindows=[];
  s.round.activePhase='action'; s.round.prioritySeat=holder.seat;
  // Kagetora records the recipient as the seal controller (issuerPlayerId), unlike ordinary grants.
  s.abilityRuntime!.rulerSealBindings.push({id:'binding-test-1',issuerPlayerId:holder.id,boundPlayerId:target,sourceCardId:card.instanceId,abilityId:'sc-kagetora-1.grant-ruler-seal',grantedRound:1,spent:false});
  const remote=(id:string)=>projectRemoteRoomFixture({
    roomId:'r',status:'running',hostClientId:'c1',clients:[],viewer:{clientId:'c1',role:'player',playerId:id,isHost:false},
    seats:s.players.map(p=>({seat:p.seat,playerId:p.id,controller:'human',clientId:'c'+p.seat,displayName:p.id,connected:true,ready:true})),
    match:session.projectToClientState(id),
  })!;
  const forOther=render(<MatchTable fixture={remote(other.id)}/>);
  expect(screen.queryByRole('button',{name:'使用裁决者令咒'})).toBeNull();
  forOther.unmount();
  const local=projectSevenAuthoringSessionFixture(session,holder.id);
  expect(local.availableActions.map(a=>a.backendCommand?.type),JSON.stringify({source:card.definitionId,status:holder.status,phase:s.round.activePhase,pending:s.abilityRuntime?.pendingDecision?.id,actions:session.projectToClientState(holder.id).view.legalActions.map(a=>a.type),windows:s.abilityRuntime?.responseWindows.length})).toContain('use_ruler_seal_binding');
  const localSpy=vi.fn();
  const panel=render(<V3PhaseAbilityPanel availableActions={local.availableActions} phaseLabel="行动阶段" interactionWindows={local.interactionWindows??[]} cardsById={new Map()} cardZoneLabelById={new Map()} onDispatchAction={localSpy} onInspectCard={()=>{}}/>);
  fireEvent.click(screen.getByRole('button',{name:/使用裁决者令咒/}));
  expect(localSpy.mock.calls[0]?.[0]?.backendCommand).toEqual({type:'use_ruler_seal_binding',bindingId:'binding-test-1'});
  panel.unmount();
  const live=render(<MatchTable fixture={remote(holder.id)} onAction={a=>{
    expect(a.backendCommand).toEqual(localSpy.mock.calls[0]![0].backendCommand);
    expect(session.dispatchPlayerAction(holder.id,a.backendCommand!).ok).toBe(true);
  }}/>);
  fireEvent.click(screen.getByRole('button',{name:'使用裁决者令咒'}));
  const next=remote(holder.id);
  expect(next.availableActions.some(a=>a.backendCommand?.type==='choose_target')).toBe(true);
  expect(remote(other.id).availableActions.some(a=>a.backendCommand?.type==='choose_target')).toBe(false);
  live.rerender(<MatchTable fixture={next}/>);
  expect(screen.queryByRole('button',{name:'使用裁决者令咒'})).toBeNull();
});
