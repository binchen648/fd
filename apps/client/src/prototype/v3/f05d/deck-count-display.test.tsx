import {render,screen} from '@testing-library/react';
import {expect,it,vi} from 'vitest';
import type {MatchRoomProjection} from '@fd/rules/match-room';
import {ServantDeckSummary} from '../../../components/ServantDeckSummary';
import {projectRemoteRoomFixture} from '../../../state/remote-room-fixture';
import {V3MasterCoreColumn} from './V3MasterCoreColumn';

function snapshot(deckCount:number, playerId?:string) {
  return {viewer:{playerId},seats:[{playerId:'p1',displayName:'测试',ready:true}],match:{
    round:3,phase:'action',priorityPlayerId:'p1',
    view:{players:[{id:'p1',seat:1,vp:0,mana:8,masterCardId:'master.test',handCount:3,deckCount}],cards:[],legalActions:[],stagedAttacks:[]},
    interactionWindows:[],directives:[],zones:[],logs:[],replay:[],
  }} as unknown as MatchRoomProjection;
}
const noop=vi.fn();
const column=(remaining?:number,size?:number) => <V3MasterCoreColumn masterName="御主" mana={8} commandSpells={3} vp={0}
  discardCardIds={[]} cardsById={new Map()} deckRemaining={remaining} deckSize={size}
  onOpenMasterModal={noop} onOpenDeckModal={noop} onInspectCard={noop} />;

it('does not synthesize 9/9 on a remote room, and preserves a real empty pile',()=>{
  const {self}=projectRemoteRoomFixture(snapshot(9,'p1'))!;
  expect(self.deck.size).toBeUndefined();
  expect(self.deck.remaining).toBe(9);
  const {rerender}=render(column(self.deck.remaining,self.deck.size));
  expect(screen.getByRole('button',{name:'查看牌库 9'})).toBeInTheDocument();
  expect(screen.queryByText('牌库 9/9')).not.toBeInTheDocument();
  rerender(column(projectRemoteRoomFixture(snapshot(0,'p1'))!.self.deck.remaining));
  expect(screen.getByRole('button',{name:'查看牌库 0'})).toBeInTheDocument();
});

it('preserves the known authored denominator, but does not show a spectator an invented pile',()=>{
  const {rerender}=render(column(9,12));
  expect(screen.getByRole('button',{name:'查看牌库 9/12'})).toBeInTheDocument();
  const {self}=projectRemoteRoomFixture(snapshot(9))!;
  expect(self.deck.size).toBeUndefined();
  expect(self.deck.remaining).toBeUndefined();
  rerender(column(self.deck.remaining,self.deck.size));
  expect(screen.queryByRole('button',{name:/查看牌库/})).not.toBeInTheDocument();
});

it('does not display invented zero-valued deck composition in a count-only view',()=>{
  const {self}=projectRemoteRoomFixture(snapshot(9,'p1'))!;
  render(<ServantDeckSummary servantName="从者" deck={self.deck} />);
  expect(screen.getByText('牌库余量 9')).toBeInTheDocument();
  expect(screen.queryByText('力量 0')).not.toBeInTheDocument();
  expect(screen.queryByText('初始牌库构成')).not.toBeInTheDocument();
});
