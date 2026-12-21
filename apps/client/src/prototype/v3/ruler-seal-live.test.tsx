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
  const targetPlayer = s.players.find(p => p.id === target)!;
  expect(screen.getByRole('button', { name: new RegExp(`使用裁决者令咒（${targetPlayer.seat}号位`) })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:/使用裁决者令咒/}));
  const next=remote(holder.id);
  expect(next.availableActions.some(a=>a.backendCommand?.type==='choose_target')).toBe(true);
  expect(remote(other.id).availableActions.some(a=>a.backendCommand?.type==='choose_target')).toBe(false);
  live.rerender(<MatchTable fixture={next}/>);
  expect(screen.queryByRole('button',{name:/使用裁决者令咒/})).toBeNull();
});

it('presents the authorized generic seal, not its legacy Oberon archive face',()=>{
 const game=createMatchSession({startingMasterIds:referenceOpeningMasterIds,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   seed:20261210,startingServantIds:['servant.kagetora','servant.achilles','servant.ibaraki','servant.billy','servant.hokusai','servant.ozymandias','servant.suzuka']});
 finishOpening(game);
 const owner='p1', instanceId='ruler-seal-card-19427';
 game.state.cards.push({instanceId,definitionId:'servant.oberon.skill.sc-oberon-4',ownerPlayerId:owner,controllerPlayerId:owner,
   zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:owner}});
 const remote=(id:string)=>projectRemoteRoomFixture({roomId:'r',status:'running',hostClientId:'c1',clients:[],
   viewer:{clientId:'c1',role:'player',playerId:id,isHost:false},
   seats:game.state.players.map(p=>({seat:p.seat,playerId:p.id,controller:'human',clientId:'c'+p.seat,displayName:p.id,connected:true,ready:true})),
   match:game.projectToClientState(id)})!;
 for(const fixture of [remote(owner),projectSevenAuthoringSessionFixture(game,owner)]){
   const seal=fixture.cards.find(c=>c.instanceId===instanceId);
   expect(seal).toMatchObject({definitionId:'rule.ruler-seal',name:'裁决者令咒',cardType:'裁决者令咒',imageUrl:'/assets/fd/placeholders/command-spell.svg'});
   expect(seal?.rulesSummaryZh).toContain('仅有使用权的玩家');
   expect(seal?.rulesSummaryZh).toContain('2 点战果');
 }
 for(const fixture of [remote('p2'),projectSevenAuthoringSessionFixture(game,'p2')]){
   expect(fixture.cards.some(c=>c.instanceId===instanceId && c.name==='裁决者令咒')).toBe(false);
 }
});

it('exposes Kiritsugu own deck replacement candidates with real card names to the controller only', async () => {
  const { targetChoiceLabel } = await import('./target-choice-display');
  const session = createMatchSession({
    startingMasterIds: referenceOpeningMasterIds,
    humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
    seed: 20261221,
  });
  const s = session.state;
  const kiritsugu = s.players.find(p => p.masterCardId === 'master.kiritsugu')!;
  expect(kiritsugu).toBeDefined();
  const other = s.players.find(p => p.id !== kiritsugu.id)!;
  const pd = s.abilityRuntime?.pendingDecision;
  expect(pd?.controllerId).toBe(kiritsugu.id);
  expect(pd?.candidates.length).toBeGreaterThan(0);

  const remoteCtrl = projectRemoteRoomFixture({
    roomId: 'r', status: 'running', hostClientId: 'c1', clients: [],
    viewer: { clientId: 'c1', role: 'player', playerId: kiritsugu.id, isHost: false },
    seats: s.players.map(p => ({ seat: p.seat, playerId: p.id, controller: 'human', clientId: 'c' + p.seat, displayName: p.id, connected: true, ready: true })),
    match: session.projectToClientState(kiritsugu.id),
  })!;
  const cardsById = new Map(remoteCtrl.cards.map(c => [c.instanceId, c]));
  const win = remoteCtrl.interactionWindows!.find(w => w.id === pd!.id)!;
  expect(win.candidates?.length).toBe(pd!.candidates.length);
  const labels = win.candidates!.map((cand, idx) => targetChoiceLabel(cand, idx, cardsById, kiritsugu.id, win));
  expect(labels.some(l => /^暗置牌 \d+$/.test(l))).toBe(false);
  expect(labels.every(l => l.trim().length > 0)).toBe(true);

  const otherMatch = session.projectToClientState(other.id);
  for (const candId of pd!.candidates) {
    expect(otherMatch.view.cards.some(c => c.instanceId === candId)).toBe(false);
  }
});
