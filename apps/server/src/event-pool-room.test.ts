import {expect,it} from 'vitest';
import {WebSocket} from 'ws';
import {createMatchServer} from './match-server';
import type {EventPoolsHttpResponse,RoomHttpResponse,ServerRoomMessage} from '@fd/rules/match-room-protocol';

const legacy='event-set.waxing_moon_ritual';
const moon='event-set.moon_holy_grail';
const witch='event-set.witch_on_the_holy_night';
const summer='event-set.midsummer';

it('offers official event pools and lets only the host change the room selection before play', async()=>{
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
  const response=await fetch(base+'/event-pools');expect(response.ok).toBe(true);
  const {defaultEventPoolId,eventPools}=await response.json() as EventPoolsHttpResponse;
  expect(defaultEventPoolId).toBe(legacy);
  expect(eventPools.map((e:{id:string;cardCount:number})=>[e.id,e.cardCount])).toEqual([[legacy,20],[moon,20],[witch,20],[summer,20]]);
  expect(eventPools.every(e=>!('cardIds' in e))).toBe(true);
  expect((await post('/rooms',{roomId:'event-invalid',eventPoolId:'no-such-pool'})).status).toBe(400);
  const old=await (await post('/rooms',{roomId:'event-default'})).json() as RoomHttpResponse;
  expect(old.projection.eventPool).toMatchObject({selectedId:legacy});
  const host=await (await post('/rooms',{roomId:'event-selected',hostClientId:'peer-host',eventPoolId:witch})).json() as RoomHttpResponse;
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
  const snapshot=room.serializeRoom(),restore=(s:unknown)=>post('/rooms/event-selected/restore',{clientId:host.clientId,reconnectToken:host.reconnectToken,snapshot:s});
  expect((await restore({...snapshot,eventPoolId:summer})).status).toBe(400);
  expect((await restore(snapshot)).status).toBe(200);
  expect(server.hub.getRoom(host.roomId).session!.state.eventDeck).toEqual(session.state.eventDeck);
 }finally{for(const socket of sockets)socket.close();await server.close();}
},30000);
