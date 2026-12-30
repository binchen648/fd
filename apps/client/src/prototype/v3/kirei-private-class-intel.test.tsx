import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { createMatchRoom } from '@fd/rules/match-room';
import { RemoteMatchRoomClient } from '../../state/match-room-client';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';

it.each([true,false])('renders only authorized historical class (%s), never promotes it to revealed name',authorized=>{
  const room=createMatchRoom({roomId:'ROOM-KIREI-PRIVATE-INTEL',hostClientId:'host',hostName:'房主',seed:20261230,preserveRosterOrder:true,
    startingMasterIds:['master.waver','master.shirou-emiya','master.sieg','master.celenike','master.amakusa','master.maiya','master.peperoncino'],
    startingServantIds:['servant.sitonai','servant.saber','servant.drake','servant.diarmuid','servant.amakusa','servant.shuten','servant.kagetora']});
  room.selectSeat('host',1);room.manageBotSeat('host','fill_all');room.startMatch('host');
  const view=structuredClone(room.getProjection('host'));
  const self=view.viewer.playerId!;
  const opponent=view.match!.view.players.find(p=>p.id!==self)!;
  // Bounded projection fixture: authorization is authoritative server data.
  // Real source Kirei signed three-view authorization is covered in rules.
  delete opponent.servantPackage;
  if(authorized)view.match!.view.knownServantClassByPlayer={[opponent.id]:{className:'Archer',firstKnownRound:1}};
  const client=new RemoteMatchRoomClient({clientId:'host',reconnectToken:'',roomId:view.roomId,httpBaseUrl:'',wsBaseUrl:''});
  client.connected=true;client.projection=view;
  vi.spyOn(client,'send').mockImplementation(()=>{});
  vi.spyOn(client,'subscribe').mockImplementation(()=>()=>{});
  const {container,unmount}=render(<V3LiveRuntimeTable remoteProjection={view} remoteClient={client}/>);
  const capsule=container.querySelector<HTMLElement>(`.v3-opp-capsule[data-intel-trigger="${opponent.id}"]`)!;
  expect(capsule).toBeTruthy();fireEvent.click(capsule);
  const dialog=screen.getByRole('dialog',{name:'当期公开情报档案'});
  expect(dialog.textContent).toContain('从者真名未公开');
  if(authorized){
    expect(dialog.textContent).toContain('管理者私有情报：Archer');
    expect(dialog.textContent).toContain('首次获知于第1回合，非当前职阶');
  }else expect(dialog.textContent).not.toContain('管理者私有情报');
  unmount();
});