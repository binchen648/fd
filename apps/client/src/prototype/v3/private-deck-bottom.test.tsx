import { fireEvent, render, screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';
import { createMatchRoom } from '@fd/rules/match-room';
import { advanceAbilityPhase } from '../../../../../packages/rules/src/ability/interpreter';
import { finishOpening, referenceSevenServants } from '../../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import { projectPrivateDeckBottomInspection, projectRemoteRoomFixture } from '../../state/remote-room-fixture';
import { projectSevenAuthoringSessionFixture } from '../../state/seven-authoring-smoke-fixture';
import { V3PrivateDeckBottom } from './private-deck-bottom';
import { V3CardInspector } from './V3SessionTable';

const master='master.shiki-ryougi';
function fixture(protection=false, hostSeat=1) {
  const room=createMatchRoom({roomId:'void-private-bottom',hostClientId:'seat-'+hostSeat,seed:73,preserveRosterOrder:true,
    startingMasterIds:[master,'master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds: protection?[referenceSevenServants[0],'servant.bedivere',...referenceSevenServants.slice(2)]:referenceSevenServants});
  for(let i=1;i<=7;i++){
    const client='seat-'+i;
    if(i!==hostSeat)room.joinRoom({clientId:client,displayName:'测试席位'+i,role:'player'});
    room.selectSeat(client,i);
  }
  room.joinRoom({clientId:'watcher',displayName:'观战',role:'spectator'});
  room.startMatch('seat-'+hostSeat);
  const session=room.session!;
  finishOpening(session);
  const s=session.state;
  // Same bounded phase setup as the native Void runtime regression.
  s.eventPlacements=[];s.currentSituationModifiers=[];
  const mode=s as typeof s & {modeState?:Record<string,unknown>};
  Object.assign(mode.modeState??={}, {closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  advanceAbilityPhase(s,'advance',2);
  for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':p.id==='p3'?'shinto':'magic_workshop';p.mana=12;}
  if(protection){
    s.round.prioritySeat=2;
    const source=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.bedivere.skill.sc-bedivere-2')!;
    expect(session.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-bedivere-2.guardian-oath'}).ok).toBe(true);
    const pending=session.getPlayerView('p2').pendingDecision!;
    expect(session.dispatchPlayerAction('p2',{type:'choose_target',decisionId:pending.id,selectedIds:[pending.candidates[0]!]}).ok).toBe(true);
  }
  advanceAbilityPhase(s,'action');s.round.prioritySeat=1;s.round.startingSeat=1;
  expect(session.getPlayerView('p1').privateDeckBottoms?.length).toBe(protection?6:7);
  return {room,session,s};
}
const renderInspector=(card:Parameters<NonNullable<React.ComponentProps<typeof V3PrivateDeckBottom>['renderInspector']>>[0],close:()=>void)=>
  <V3CardInspector previewCard={card} cardsById={new Map()} onClose={close}/>;
const trigger=()=>screen.getByRole('button',{name:/私阅牌库底牌/});
function view(projection:ReturnType<ReturnType<typeof fixture>['room']['getProjection']>,scope='same'){
  return <V3PrivateDeckBottom projection={projection} scope={scope} renderInspector={renderInspector}/>;
}
function projected(room:ReturnType<typeof fixture>['room'],client:string){
  const p=room.getProjection(client);
  const viewer=p.viewer.playerId??'spectator:void-ui';
  return {...p,match:room.session!.projectToClientState(viewer)};
}
function openPeer(room:ReturnType<typeof fixture>['room']) {
  const owner=projected(room,'seat-1');
  const rows=projectPrivateDeckBottomInspection(owner);
  const peer=rows.find(row=>row.playerId==='p2')!;
  expect(peer).toBeDefined();
  fireEvent.click(trigger());
  const dialog=screen.getByRole('dialog',{name:'私阅牌库底牌'});
  fireEvent.click(within(dialog).getByRole('button',{name:'检视 '+peer.label+' 的底牌 '+peer.card.name}));
  expect(screen.getByRole('dialog',{name:'检视卡牌：'+peer.card.name})).toBeInTheDocument();
  return peer;
}

it('renders the exact authorized current face for the owner, with a real card detail and no ordinary card map entry',()=>{
  const {room}=fixture();const owner=projected(room,'seat-1');
  const rows=projectPrivateDeckBottomInspection(owner);
  expect(rows).toHaveLength(7);
  const peer=rows.find(row=>row.playerId==='p2')!;
  expect(owner.match!.view.privateDeckBottoms).toContainEqual({playerId:'p2',cardInstanceId:peer.card.instanceId});
  expect(owner.match!.view.cards.find(c=>c.instanceId===peer.card.instanceId)?.definitionId).toBe(peer.card.definitionId);
  expect(peer.card.visibility).toBe('获准查看');
  const ordinary=projectRemoteRoomFixture(owner)!;
  expect(ordinary.cards.some(c=>c.instanceId===peer.card.instanceId)).toBe(false);
  expect(projectSevenAuthoringSessionFixture(room.session!,'p1').cards.some(c=>c.instanceId===peer.card.instanceId)).toBe(false);
  render(view(owner));openPeer(room);
  expect(screen.getByRole('region',{name:'卡牌说明'})).toHaveTextContent(peer.card.rulesSummaryZh);
});

it('clears an open detail during same-component owner-to-opponent or spectator switches',()=>{
  const {room}=fixture();const owner=projected(room,'seat-1');
  const {rerender}=render(view(owner));openPeer(room);
  for(const id of ['seat-2','watcher']){
    const other=projected(room,id);
    // The normal server projection itself contains no such grants.
    expect(other.match!.view.privateDeckBottoms).toBeUndefined();
    rerender(view(other));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:/私阅牌库底牌/})).not.toBeInTheDocument();
    rerender(view(owner));expect(screen.queryByRole('dialog')).not.toBeInTheDocument();openPeer(room);
  }
});

it('closes a stale detail on a real physical bottom change, and removes the entire panel on source revocation',()=>{
  const {room,s}=fixture();const {rerender}=render(view(projected(room,'seat-1')));
  const peer=openPeer(room);
  const old=s.cards.find(c=>c.instanceId===peer.card.instanceId)!;
  old.zone='discard';
  const changed=projected(room,'seat-1');
  const next=projectPrivateDeckBottomInspection(changed).find(row=>row.playerId==='p2')!;
  expect(next.card.instanceId).not.toBe(peer.card.instanceId);
  rerender(view(changed));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  openPeer(room);
  s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===master+'.skill.s1b')!.zone='removed_from_game';
  rerender(view(projected(room,'seat-1')));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(screen.queryByRole('button',{name:/私阅牌库底牌/})).not.toBeInTheDocument();
});

it('omits protected and empty decks and rejects a list entry lacking a real same-view face',()=>{
  const {room,s}=fixture(true);
  for(const card of s.cards.filter(c=>c.ownerPlayerId==='p3'&&c.zone==='deck'))card.zone='discard';
  const projection=projected(room,'seat-1');
  const rows=projectPrivateDeckBottomInspection(projection);
  expect(rows.some(r=>r.playerId==='p2'||r.playerId==='p3')).toBe(false);
  expect(rows).toHaveLength(5);
  const first=rows[0]!;
  // An explicit row without its matching card must not reconstruct a face from the catalog.
  projection.match!.view.cards=projection.match!.view.cards.filter(c=>c.instanceId!==first.card.instanceId);
  expect(projectPrivateDeckBottomInspection(projection)).toHaveLength(4);
  const {rerender}=render(view(projection));
  fireEvent.click(trigger());
  const dialog=screen.getByRole('dialog',{name:'私阅牌库底牌'});
  expect(within(dialog).queryByRole('button',{name:new RegExp('检视 '+first.label+' 的底牌')})).not.toBeInTheDocument();
  for(const card of s.cards.filter(c=>c.zone==='deck'))card.zone='discard';
  rerender(view(projected(room,'seat-1')));
  expect(screen.queryByRole('button',{name:/私阅牌库底牌/})).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('fails closed on a stale or mismatched viewer identity, while permitting an actual non-host seat',()=>{
  const {room}=fixture(false,7);
  const owner=projected(room,'seat-1');
  expect(owner.viewer.role).toBe('player');
  expect(projectPrivateDeckBottomInspection(owner)).toHaveLength(7);
  const {rerender}=render(view(owner));
  openPeer(room);
  const stale=[
    {...owner,viewer:{...owner.viewer,playerId:'p-missing'}},
    {...owner,viewer:{...owner.viewer,playerId:'p2'}},
    {...owner,viewer:{...owner.viewer,clientId:'seat-2'}},
    {...owner,seats:owner.seats.map(seat=>seat.playerId==='p1'?{...seat,controller:'ai' as const}:seat)},
    {...owner,match:{...owner.match!,view:{...owner.match!.view,players:owner.match!.view.players.filter(player=>player.id!=='p1')}}},
  ];
  for(const projection of stale){
    expect(projectPrivateDeckBottomInspection(projection)).toEqual([]);
    rerender(view(projection));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.queryByRole('button',{name:/私阅牌库底牌/})).not.toBeInTheDocument();
    rerender(view(owner));openPeer(room);
  }
});