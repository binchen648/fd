import { expect, it } from 'vitest';
import WebSocket from 'ws';
import { createMatchServer } from './match-server';
import type { RoomHttpResponse,ServerRoomMessage } from '@fd/rules/match-room-protocol';
import type { MatchRoomProjection } from '@fd/rules/match-room';

async function dial(url:string) {
  const socket=new WebSocket(url);
  const queue:ServerRoomMessage[]=[];
  socket.on('message', raw=>queue.push(JSON.parse(String(raw))));
  await new Promise<void>((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject);});
  async function next(predicate:(p:MatchRoomProjection)=>boolean):Promise<MatchRoomProjection> {
    const deadline=Date.now()+10000;
    while(Date.now()<deadline) {
      const i=queue.findIndex(m=>m.type==='server:projection'&&predicate(m.projection));
      if(i>=0) {
        const message=queue.splice(i,1)[0]!;
        if(message.type==='server:projection')return message.projection;
      }
      const error=queue.find(m=>m.type==='server:error');
      if(error?.type==='server:error')throw Error(error.message);
      await new Promise(resolve=>setTimeout(resolve,10));
    }
    throw Error('Timed out waiting for randomized room projection');
  }
  return {socket,next};
}

it('enables actual randomized seats for a new HTTP/WebSocket room and keeps host identity across reconnect',async()=>{
  const server=createMatchServer();
  const sockets:WebSocket[]=[];
  try {
    const port=await server.listen(0),base='http://127.0.0.1:'+port,ws='ws://127.0.0.1:'+port;
    const created=await fetch(base+'/rooms',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
      roomId:'random-seat-ws',hostClientId:'host',hostName:'Human',seed:4,emptySeats:true
    })});
    expect(created.status).toBe(201);
    const auth=await created.json() as RoomHttpResponse;
    const hostUrl=ws+'/rooms/random-seat-ws?clientId='+auth.clientId+'&reconnectToken='+auth.reconnectToken;
    let host=await dial(hostUrl);sockets.push(host.socket);
    expect((await host.next(p=>p.status==='lobby')).viewer.playerId).toBe('p1');
    host.socket.send(JSON.stringify({type:'client:manage_bot',action:'fill_all'}));
    await host.next(p=>p.seats.filter(s=>s.controller==='ai').length===6);
    host.socket.send(JSON.stringify({type:'client:start_match'}));
    const running=await host.next(p=>p.status==='running');
    const map=Object.fromEntries(running.match!.view.players.map(p=>[p.id,p.seat]));
    expect(map.p1).toBe(6);
    expect(running.viewer.playerId).toBe('p1');
    expect(Object.fromEntries(running.seats.map(s=>[s.playerId,s.seat]))).toEqual(map);
    expect(running.seats.find(s=>s.playerId==='p1')).toMatchObject({clientId:'host',controller:'human',seat:6});
    host.socket.close();
    await new Promise<void>(resolve=>host.socket.once('close',()=>resolve()));
    host=await dial(hostUrl);sockets.push(host.socket);
    const reconnected=await host.next(p=>p.status==='running');
    expect(reconnected.viewer.playerId).toBe('p1');
    expect(Object.fromEntries(reconnected.match!.view.players.map(p=>[p.id,p.seat]))).toEqual(map);
    expect(JSON.stringify(reconnected)).not.toContain(auth.reconnectToken);
  } finally {
    for(const s of sockets) if(s.readyState!==WebSocket.CLOSED)s.close();
    await server.close();
  }
},20000);

it('cannot disable server-owned random seating through an unsigned lobby restore',async()=>{
  const server=createMatchServer();
  try {
    const port=await server.listen(0),base='http://127.0.0.1:'+port;
    const created=await fetch(base+'/rooms',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({
      roomId:'random-seat-restore',hostClientId:'host',seed:4,emptySeats:true
    })});
    const auth=await created.json() as RoomHttpResponse;
    expect(created.status).toBe(201);
    const room=server.hub.getRoom('random-seat-restore');
    const snapshot=room.serializeRoom();
    expect(snapshot.randomizeInitialSeats).toBe(true);
    const submit=(candidate:unknown)=>fetch(base+'/rooms/random-seat-restore/restore',{
      method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({clientId:auth.clientId,reconnectToken:auth.reconnectToken,snapshot:candidate})
    });
    for(const candidate of [{...snapshot,randomizeInitialSeats:undefined},{...snapshot,randomizeInitialSeats:false}]){
      expect((await submit(candidate)).status).toBe(400);
      expect(server.hub.getRoom('random-seat-restore')).toBe(room);
      expect(room.serializeRoom()).toEqual(snapshot);
    }
    expect((await submit(snapshot)).status).toBe(200);
    const restored=server.hub.getRoom('random-seat-restore');
    restored.manageBotSeat('host','fill_all');
    restored.startMatch('host');
    expect(restored.session!.state.players.find(p=>p.id==='p1')?.seat).toBe(6);
  } finally {await server.close();}
});