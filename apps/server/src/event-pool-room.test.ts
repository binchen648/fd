import {expect,it,vi} from 'vitest';
import {WebSocket} from 'ws';
import {createMatchServer} from './match-server';
import {getEffectiveCardAttributes} from '../../../packages/rules/src/ability/card-instance-state';
import {effectiveEventPlacementVp} from '../../../packages/rules/src/ability/event-challenge';
import type {RoomHttpResponse,ServerRoomMessage} from '@fd/rules/match-room-protocol';

const moon='event-set.moon_holy_grail';
const witch='event-set.witch_on_the_holy_night';
const summer='event-set.midsummer';

it('restores the selected event pool with Gawain’s public-event response pending', async()=>{
 const server=createMatchServer(),port=await server.listen(0),base='http://127.0.0.1:'+port;
 const sockets: WebSocket[]=[];
 const post=(path:string,data:unknown)=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
 async function connect(c:RoomHttpResponse){
  const socket=new WebSocket('ws://127.0.0.1:'+port+'/rooms/'+c.roomId+'?'+new URLSearchParams({clientId:c.clientId,reconnectToken:c.reconnectToken}));sockets.push(socket);
  const events:ServerRoomMessage[]=[];
  socket.on('message',m=>events.push(JSON.parse(String(m))));
  const wait=async (fn:(m:ServerRoomMessage)=>boolean)=>{let hit:ServerRoomMessage|undefined;await expect.poll(()=>Boolean(hit=events.find(fn)),{timeout:5000}).toBe(true);return hit!;};
  await wait(m=>m.type==='server:projection');return {socket,wait};
 }
 try{
  // Preserve the original seven-character pairing while exercising the real HTTP/WS transport.
  const createRoom=server.hub.createRoom.bind(server.hub);
  vi.spyOn(server.hub,'createRoom').mockImplementationOnce(config=>createRoom({
    ...config,preserveRosterOrder:true,
    startingMasterIds:['master.bazett','master.sion','master.amakusa','master.alice','master.fou','master.maiya','master.darnic'],
    startingServantIds:['servant.gawain','servant.boudica','servant.ereshkigal','servant.napoleon','servant.tomoe','servant.medusa','servant.atalanta'],
  }));
  const host=await (await post('/rooms',{roomId:'event-selected',hostClientId:'peer-host',eventPoolId:witch,seed:683129967,emptySeats:true})).json() as RoomHttpResponse;
  const guest=await (await post('/rooms/event-selected/join',{clientId:'peer-guest',displayName:'Guest',role:'spectator'})).json() as RoomHttpResponse;
  const h=await connect(host),g=await connect(guest);
  g.socket.send(JSON.stringify({type:'client:select_event_pool',requestId:'guest-pick',eventPoolId:summer}));
  expect((await g.wait(m=>m.type==='server:error'&&m.requestId==='guest-pick')).type).toBe('server:error');
  h.socket.send(JSON.stringify({type:'client:select_event_pool',requestId:'host-pick',eventPoolId:moon}));
  await g.wait(m=>m.type==='server:projection'&&m.projection.eventPool?.selectedId===moon);
  h.socket.send(JSON.stringify({type:'client:start_match'}));
  await g.wait(m=>m.type==='server:projection'&&m.projection.status==='running');
  const room=server.hub.getRoom(host.roomId),session=room.session!;
  expect(session.eventPoolId).toBe(moon);
  const physicalPool=[...(session.state.eventDeck??[]),...session.state.eventPlacements.map(p=>p.eventCardId),...(session.state.eventDiscardPile??[]).map(p=>p.eventCardId),...(session.state.eventOutsideGame??[])];
  const idSet=new Set(physicalPool);
  expect(physicalPool).toHaveLength(20);
  expect(idSet.size).toBe(15);expect([...idSet].every(id=>id.startsWith('event.moon_holy_grail.'))).toBe(true);
  h.socket.send(JSON.stringify({type:'client:select_event_pool',requestId:'late-pick',eventPoolId:summer}));
  await h.wait(m=>m.type==='server:error'&&m.requestId==='late-pick');
  expect(room.getProjection(host.clientId).match!.view.legalActions.some(a=>a.type==='resolve_response'&&a.abilityId==='sc-gawain-1.challenge')).toBe(true);
  const snapshot=room.serializeRoom(),restore=(s:unknown)=>post('/rooms/event-selected/restore',{clientId:host.clientId,reconnectToken:host.reconnectToken,snapshot:s});
  const rejected=await restore({...snapshot,eventPoolId:summer});
  expect(rejected.status).toBe(400);
  expect(await rejected.json()).toMatchObject({message:'Restored event pool does not match the authenticated match selection'});
  const restored=await restore(snapshot);
  expect(restored.status,await restored.text()).toBe(200);
  const resumed=server.hub.getRoom(host.roomId), resumedSession=resumed.session!;
  expect(resumedSession.state.eventDeck).toEqual(session.state.eventDeck);
  const original=resumedSession.state.eventPlacements.find(p=>p.eventCardId==='event.moon_holy_grail.showdown')!;
  expect(original.visibility.scope).toBe('public');
  const before=effectiveEventPlacementVp(original);
  const view=()=>resumed.getProjection(host.clientId).match!.view;
  const challenge=view().legalActions.find(a=>a.type==='resolve_response'&&a.abilityId==='sc-gawain-1.challenge');
  if(!challenge || challenge.type!=='resolve_response')throw new Error('Missing the restored Challenge response');
  expect(resumed.getProjection(guest.clientId).match!.view.legalActions).toEqual([]);
  expect(resumed.dispatchClientCommand(host.clientId,challenge).ok).toBe(true);
  const choice=view().legalActions.find(a=>a.type==='choose_target');
  if(!choice || choice.type!=='choose_target')throw new Error('Challenge did not offer a payment');
  expect(choice.min).toBe(1);
  expect(choice.max).toBe(1);
  const state=resumedSession.state;
  const mentioned=state.abilityRuntime!.pack.eventCatalog?.[original.eventCardId]?.mentionedAttackAttributes??[];
  expect(mentioned.length).toBeGreaterThan(0);
  const hand=state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.controllerPlayerId==='p1'&&c.zone==='hand');
  const matches=hand.filter(c=>getEffectiveCardAttributes(state,c.instanceId).some(a=>mentioned.includes(a)));
  expect([...choice.candidates].sort()).toEqual(matches.map(c=>c.instanceId).sort());
  const invalid=hand.find(c=>!choice.candidates.includes(c.instanceId))!;
  expect(invalid).toBeDefined();
  const revision=view().revision;
  expect(resumed.dispatchClientCommand(host.clientId,{type:'choose_target',decisionId:choice.decisionId,selectedIds:[invalid.instanceId]}).ok).toBe(false);
  expect(view().revision).toBe(revision);
  expect(resumedSession.state.cards.find(c=>c.instanceId===invalid.instanceId)?.zone).toBe('hand');
  const candidate=choice.candidates[0]!;
  expect(resumedSession.state.cards.find(c=>c.instanceId===candidate)).toMatchObject({ownerPlayerId:'p1',zone:'hand'});
  expect(resumed.dispatchClientCommand(host.clientId,{type:'choose_target',decisionId:choice.decisionId,selectedIds:[candidate]}).ok).toBe(true);
  expect(resumedSession.state.cards.find(c=>c.instanceId===candidate)?.zone).toBe('discard');
  const placed=resumedSession.state.eventPlacements.find(p=>p.publicRevealId===original.publicRevealId)!;
  expect(placed.challengedByPlayerIds).toEqual(['p1']);
  expect(effectiveEventPlacementVp(placed)).toBe(before+3);
  const after=await restore(resumed.serializeRoom());
  expect(after.status,await after.text()).toBe(200);
 }finally{for(const socket of sockets)socket.close();await server.close();}
},30000);
