import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createMatchRoom } from '@fd/rules/match-room';
import type { MatchRoomProjection } from '@fd/rules/match-room';
import type { RoomSession } from '../../session/room-session';
import { V3SessionTable } from './V3SessionTable';

const art = '/assets/fd/real/production-servants/servant.artoriac.png';
const overview = '[data-f05d-servant-overview]';
function productionRoom() {
  const room = createMatchRoom({roomId:'overview-test',hostClientId:'host',seed:20270101,preserveRosterOrder:true,manualAiSteps:true,
    startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.astolfo','servant.ereshkigal','servant.tomoe','servant.artoria-alt']});
  room.selectSeat('host',1);
  room.joinRoom({clientId:'guest',displayName:'Guest'});room.selectSeat('guest',2);
  room.joinRoom({clientId:'observer',displayName:'Observer',role:'spectator'});
  room.startMatch('host');
  return room;
}
function props(projection:MatchRoomProjection, dispatch=vi.fn(), generation=1) {
  const roomSession:RoomSession={mode:'remote',roomId:projection.roomId,clientId:projection.viewer.clientId,
    connectionState:'connected',connectionGeneration:generation,projection,connect:async()=>{},
    dispatch,subscribe:()=>()=>{},destroy:()=>{}};
  return {roomSession,sessionProjection:projection};
}
function grid(container:HTMLElement) {return container.querySelector<HTMLElement>('[data-f05d-col="skill-grid"]')!;}

describe('live self servant initial overview, inspect only',()=>{
  it('shows exactly one current authorized Castoria in all/servant, preserves skill counts and does not dispatch',()=>{
    const room=productionRoom(), projection=room.getProjection('host'), send=vi.fn();
    expect(room.session!.state.players.find(p=>p.id===projection.viewer.playerId)?.servantCardId).toBe('servant.artoriac');
    expect(projection.match!.view.players.find(p=>p.id===projection.viewer.playerId)?.servantPackage).toBeUndefined();
    expect(projection.match!.ownServantOverview).toMatchObject({playerId:projection.viewer.playerId,servantId:'servant.artoriac'});
    const {container,rerender}=render(<V3SessionTable {...props(projection,send)}/>);
    const panel=grid(container);
    const all=within(panel).getByRole('tab',{name:/^全部\(/}), servant=within(panel).getByRole('tab',{name:/^从者\(/}), master=within(panel).getByRole('tab',{name:/^御主\(/});
    const physicalCount=panel.querySelectorAll('[data-f05d-skill-card]').length;
    expect(panel.querySelectorAll(overview)).toHaveLength(1);
    const initial=panel.querySelector<HTMLElement>(overview)!;
    expect(initial.querySelector('img')).toHaveAttribute('src',art);
    expect(initial).not.toHaveAttribute('data-f05d-skill-card');
    expect(initial.querySelector('[data-table-submit], [data-f05d-menu-trigger]')).toBeNull();
    expect(all).toHaveTextContent(`全部(${physicalCount})`);
    expect(initial).toHaveAttribute('draggable','false');
    initial.focus(); expect(initial).toHaveFocus();
    fireEvent.click(initial);
    expect(screen.getByRole('dialog',{name:/检视卡牌/}).querySelector('img')).toHaveAttribute('src',art);
    expect(send).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('dialog',{name:/检视卡牌/}).querySelector('button.v3-inspector-card__close')!);
    fireEvent.click(servant);expect(panel.querySelectorAll(overview)).toHaveLength(1);
    fireEvent.click(master);expect(panel.querySelectorAll(overview)).toHaveLength(0);
    fireEvent.click(all);expect(panel.querySelectorAll(overview)).toHaveLength(1);
    rerender(<V3SessionTable {...props(room.getProjection('host'),send,2)}/>);
    expect(grid(container).querySelectorAll(overview)).toHaveLength(1);
    expect(send).not.toHaveBeenCalled();
  });
  it('does not borrow seat one or the former servant for observers, absent self, mismatch or retirement',()=>{
    const room=productionRoom(), own=room.getProjection('host'), send=vi.fn();
    const {container,rerender}=render(<V3SessionTable {...props(own,send)}/>);
    expect(grid(container).querySelectorAll(overview)).toHaveLength(1);
    fireEvent.click(grid(container).querySelector(overview)!);
    expect(screen.getByRole('dialog',{name:/检视卡牌/})).toBeVisible();
    const dead=structuredClone(own);dead.match!.view.players.find(p=>p.id===dead.viewer.playerId)!.servantDead=true;
    rerender(<V3SessionTable {...props(dead,send)}/>);
    expect(container.querySelectorAll(overview)).toHaveLength(0);
    expect(screen.queryByRole('dialog',{name:/检视卡牌/})).toBeNull();
    const guest=room.getProjection('guest');
    rerender(<V3SessionTable {...props(guest,send)}/>);
    const guestOverview=grid(container).querySelector<HTMLElement>(overview)!;
    expect(guestOverview.querySelector('img')).toHaveAttribute('src','/assets/fd/real/production-servants/servant.drake.png');
    const absent=structuredClone(own);delete absent.viewer.playerId;
    const mismatch=structuredClone(own);mismatch.seats.find(s=>s.playerId===mismatch.viewer.playerId)!.clientId='not-host';
    const opaque=structuredClone(own);delete opaque.match!.ownServantOverview;
    const foreign=structuredClone(own);foreign.match!.ownServantOverview=guest.match!.ownServantOverview;
    const unknown=structuredClone(own);unknown.match!.ownServantOverview!.servantId='servant.unregistered';
    for(const p of [room.getProjection('observer'),absent,mismatch,opaque,foreign,unknown]) {
      rerender(<V3SessionTable {...props(p,send)}/>);
      expect(container.querySelectorAll(overview)).toHaveLength(0);
    }
    expect(send).not.toHaveBeenCalled();
  });
});
