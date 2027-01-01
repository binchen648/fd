import { expect, it, vi } from 'vitest';
import { WebSocket } from 'ws';
import { createMatchServer } from './match-server';
import type { RoomHttpResponse, ServerRoomMessage } from '@fd/rules/match-room-protocol';
import type { MatchRoomProjection } from '@fd/rules/match-room';

it('keeps pre-reveal servant overviews private on real authenticated room sockets, including reconnect and signed restore', async () => {
  const server=createMatchServer(), port=await server.listen(0), roomId='owner-overview-wire';
  const base=`http://127.0.0.1:${port}`;
  const sockets:WebSocket[]=[];
  const post=(path:string,body:unknown)=>fetch(base+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  async function credentials(path:string,data:unknown):Promise<RoomHttpResponse>{
    const response=await post(path,data);expect(response.ok).toBe(true);return response.json() as Promise<RoomHttpResponse>;
  }
  async function connect(c:RoomHttpResponse){
    const ws=new WebSocket(`ws://127.0.0.1:${port}/rooms/${roomId}?`+new URLSearchParams({clientId:c.clientId,reconnectToken:c.reconnectToken}));
    sockets.push(ws);const messages:ServerRoomMessage[]=[];
    ws.on('message',m=>messages.push(JSON.parse(String(m))));
    const waitProjection=async(predicate:(p:MatchRoomProjection)=>boolean)=>{
      let projection:MatchRoomProjection|undefined;
      await expect.poll(()=>{projection=messages.find((m):m is Extract<ServerRoomMessage,{type:'server:projection'}>=>m.type==='server:projection'&&predicate(m.projection))?.projection;return Boolean(projection);},{timeout:5000}).toBe(true);
      return projection!;
    };
    await waitProjection(()=>true);
    return {ws,waitProjection};
  }
  const close=async(ws:WebSocket)=>{if(ws.readyState===WebSocket.CLOSED)return;await new Promise<void>(resolve=>{ws.once('close',()=>resolve());ws.close();});};
  const verify=(p:MatchRoomProjection, expected?:{playerId:string;servantId:string})=>{
    expect(p.match!.view.players.find(row=>row.id==='p1')?.servantPackage).toBeUndefined();
    expect(p.match!.view.players.find(row=>row.id==='p2')?.servantPackage).toBeUndefined();
    if(expected)expect(p.match!.ownServantOverview).toEqual({...expected,name:expect.any(String)});
    else expect(p.match!.ownServantOverview).toBeUndefined();
  };
  try {
    const create=server.hub.createRoom.bind(server.hub);
    vi.spyOn(server.hub,'createRoom').mockImplementationOnce(config=>create({...config,preserveRosterOrder:true,randomizeInitialSeats:false,manualAiSteps:true,
      startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.astolfo','servant.ereshkigal','servant.tomoe','servant.artoria-alt']}));
    const host=await credentials('/rooms',{roomId,hostClientId:'host',seed:20270101,emptySeats:true});
    const guest=await credentials('/rooms/'+roomId+'/join',{clientId:'guest',displayName:'guest',role:'player'});
    const watcher=await credentials('/rooms/'+roomId+'/join',{clientId:'observer',displayName:'observer',role:'spectator'});
    const h=await connect(host),g=await connect(guest),w=await connect(watcher);
    g.ws.send(JSON.stringify({type:'client:select_seat',seat:2}));
    await g.waitProjection(p=>p.viewer.playerId==='p2');
    h.ws.send(JSON.stringify({type:'client:start_match'}));
    const running=(p:MatchRoomProjection)=>p.status==='running';
    verify(await h.waitProjection(running),{playerId:'p1',servantId:'servant.artoriac'});
    verify(await g.waitProjection(running),{playerId:'p2',servantId:'servant.drake'});
    verify(await w.waitProjection(running));
    await close(h.ws);
    const reconnect=await connect(host);
    const resumed=await reconnect.waitProjection(running);
    expect(resumed.viewer.clientId).toBe(host.clientId);expect(resumed.viewer.isHost).toBe(true);
    verify(resumed,{playerId:'p1',servantId:'servant.artoriac'});
    // The owner field is computed per current viewer; it is never stored inside the save.
    const signed=server.hub.getRoom(roomId).serializeRoom();
    expect(JSON.stringify(signed)).not.toContain('ownServantOverview');
    const restored=await post('/rooms/'+roomId+'/restore',{clientId:host.clientId,reconnectToken:host.reconnectToken,snapshot:signed});
    expect(restored.ok).toBe(true);
    for(const socket of [reconnect.ws,g.ws,w.ws])await close(socket);
    const restoredHost=await connect(host),restoredGuest=await connect(guest),restoredWatcher=await connect(watcher);
    verify(await restoredHost.waitProjection(running),{playerId:'p1',servantId:'servant.artoriac'});
    verify(await restoredGuest.waitProjection(running),{playerId:'p2',servantId:'servant.drake'});
    verify(await restoredWatcher.waitProjection(running));
  }finally{
    await Promise.all(sockets.map(close));await server.close();
    vi.restoreAllMocks();
  }
},15000);
