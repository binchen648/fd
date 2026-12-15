import {expect,it}from'vitest';
import {WebSocket}from'ws';
import {createMatchServer}from'./match-server';
import type {MatchRoomProjection,RoomHttpResponse,ServerRoomMessage,AbilityCommand,LegalAction}from'@fd/rules';
/** Independent server-side test policy over projections only. */
function chooseFullMatchDecision(projections: MatchRoomProjection[]): {projection:MatchRoomProjection;command?:AbilityCommand} {
  const first=projections.find(p=>p.match)!.match!;
  if(first.directives.some(d=>d.status==='pending')) throw new Error('Unresolved host directive: '+JSON.stringify(first.directives.filter(d=>d.status==='pending')));
  const projection=projections.find(p=>p.match?.view.legalActions.some(a=>['choose_target','decline_this_window','resolve_response'].includes(a.type)))
    ??projections.find(p=>p.viewer.playerId===first.priorityPlayerId);
  if(!projection?.match)throw new Error('No projected decision owner');
  const m=projection.match,actions=m.view.legalActions,seat=Number(projection.viewer.playerId!.slice(1));
  let action:LegalAction|undefined=actions.find(a=>a.type==='choose_target')??actions.find(a=>a.type==='decline_this_window')??actions.find(a=>a.type==='resolve_response');
  if(!action&&m.phase==='advance')action=actions.find(a=>a.type==='deploy_player'&&a.locationId===(seat<=2?'magic_workshop':seat%2?'miyama_town':'shinto'))??actions.find(a=>a.type==='deploy_player');
  if(!action&&m.phase==='action')action=actions.find(a=>a.type==='normal_move'&&a.locationId==='recon')??actions.find(a=>a.type==='skip_normal_move')??actions.find(a=>a.type==='confirm_staged_attack')??actions.find(a=>a.type==='complete_empty_regular_play')??actions.find(a=>a.type==='stage_attack_card'&&!a.faceDown)??actions.find(a=>a.type==='stage_attack_card');
  if(action?.type==='choose_target')return {projection,command:{type:'choose_target',decisionId:action.decisionId,selectedIds:action.candidates.slice(0,action.min)}};
  return {projection,...(action?{command:action as AbilityCommand}:{})};
}


class SeatSocket {
 socket:WebSocket;latest?:Extract<ServerRoomMessage,{type:'server:projection'}>;errors:Extract<ServerRoomMessage,{type:'server:error'}>[]=[];
 private listeners=new Set<()=>void>();
 constructor(url:string){this.socket=new WebSocket(url);this.socket.on('message',raw=>{const message=JSON.parse(raw.toString())as ServerRoomMessage;if(message.type==='server:projection')this.latest=message;if(message.type==='server:error')this.errors.push(message);for(const listener of this.listeners)listener();});}
 async wait(predicate:()=>boolean){if(predicate())return;await new Promise<void>((resolve,reject)=>{const timer=setTimeout(()=>{this.listeners.delete(check);reject(new Error('Expected websocket state did not arrive: '+JSON.stringify({viewer:this.latest?.projection.viewer,status:this.latest?.projection.status,seats:this.latest?.projection.seats.map(s=>({seat:s.seat,clientId:s.clientId})),round:this.latest?.projection.match?.round,phase:this.latest?.projection.match?.phase,errors:this.errors})));},12000);const check=()=>{if(predicate()){clearTimeout(timer);this.listeners.delete(check);resolve();}};this.listeners.add(check);});}
 async close(){if(this.socket.readyState===WebSocket.CLOSED)return;await new Promise<void>(resolve=>{this.socket.once('close',()=>resolve());this.socket.close();});}
}

// Seven real clients synchronously receive projections for every action through round 11.
// Keep a test-specific CI margin as the production roster and its projections grow.
it.runIf(process.env.FD_EVENT_POOL_FULL_MATCH === '1')('plays the official Midsummer pool with seven real seats over HTTP/WS through save/restore and final outcome',async()=>{
 const server=createMatchServer();const port=await server.listen(0),base=`http://127.0.0.1:${port}`;const roomId='full-wire-match';let sockets:SeatSocket[]=[];
 const credentials:RoomHttpResponse[]=[];
 async function post(path:string,data:unknown){return fetch(base+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});}
 const connectAll=async()=>{sockets=credentials.map(c=>new SeatSocket(`ws://127.0.0.1:${port}/rooms/${roomId}?clientId=${c.clientId}&reconnectToken=${c.reconnectToken}`));await Promise.all(sockets.map(s=>s.wait(()=>!!s.latest)));};
 try{
  for(let seat=1;seat<=7;seat++){
   const response=await post(seat===1?'/rooms':`/rooms/${roomId}/join`,seat===1?{roomId,seed:20260905,hostClientId:'seat-1',eventPoolId:'event-set.midsummer'}:{clientId:`seat-${seat}`,displayName:`Seat ${seat}`,role:'player'});
   expect(response.ok).toBe(true);credentials.push(await response.json()as RoomHttpResponse);
  }
  await connectAll();
  for(let i=0;i<7;i++){sockets[i]!.socket.send(JSON.stringify({type:'client:select_seat',seat:i+1}));await sockets[i]!.wait(()=>sockets[i]!.latest!.projection.seats[i]!.clientId===`seat-${i+1}`);}
  sockets[0]!.socket.send(JSON.stringify({type:'client:start_match'}));await Promise.all(sockets.map(s=>s.wait(()=>s.latest?.projection.status==='running')));
  let restored=false,duplicate=false,commands=0;const events=new Set<string>();const battles=new Set<string>();const candidateActions=new Set<string>();const seenRounds=new Set<number>();
  for(;commands<1200;commands++){
   const projections=sockets.map(s=>s.latest!.projection);const m=projections[0]!.match!;seenRounds.add(m.round);
   for(const card of (server.hub.getRoom(roomId).session!.state.eventPlacements??[]))events.add(card.eventCardId); for(const record of m.logs.filter(x=>x.type==='battle_resolved'))battles.add(record.message);if(m.outcome)break;
   const {projection,command}=chooseFullMatchDecision(projections);const index=Number(projection.viewer.playerId!.slice(1))-1,actor=sockets[index]!,revision=projection.match!.view.revision;
   if(command && JSON.stringify(command).includes('event.'))candidateActions.add(JSON.stringify(command));
   if(command?.type==='resolve_response'&&command.abilityId==='event.midsummer.angel_heart.bind_defeated_player'){
    expect(projections.filter(row=>row.match?.view.legalActions.some(a=>a.type==='resolve_response'&&a.abilityId===command.abilityId)).map(row=>row.viewer.playerId)).toEqual([projection.viewer.playerId]);
    expect(command.cardInstanceId).not.toBe(projection.viewer.playerId);
   }
   const message=command?{type:'client:dispatch_command',requestId:`step-${commands}`,expectedRevision:revision,command}:{type:'client:end_turn',requestId:`step-${commands}`,expectedRevision:revision};
   actor.socket.send(JSON.stringify(message));
   try {
    await actor.wait(()=>!!actor.latest?.projection.match&&actor.latest.projection.match.view.revision>revision||actor.errors.some(e=>e.requestId===`step-${commands}`));
    expect(actor.errors.filter(e=>e.requestId===`step-${commands}`)).toEqual([]);
    await Promise.all(sockets.map(s=>s.wait(()=>!!s.latest?.projection.match&&s.latest.projection.match.view.revision>revision)));
   } catch(error) {
    const latest=server.hub.getRoom(roomId).session!;
    console.error('Selected-pool audit step', {commands,round:m.round,phase:m.phase,actor:projection.viewer.playerId,command,pending:latest.state.abilityRuntime?.pendingDecision?.target.id,response:latest.state.abilityRuntime?.responseWindows[0]?.opens, errors:actor.errors.slice(-1)});
    throw error;
   }
   expect(actor.errors.filter(e=>e.requestId===`step-${commands}`)).toEqual([]);
   if(!duplicate&&command?.type==='stage_attack_card'){
    duplicate=true;const room=server.hub.getRoom(roomId),before=JSON.stringify(room.session!.state),version=server.hub.version(roomId);
    actor.socket.send(JSON.stringify({...message,requestId:'duplicate'}));await actor.wait(()=>actor.errors.some(e=>e.requestId==='duplicate'));
    expect(actor.errors.find(e=>e.requestId==='duplicate')!.message).toContain('Stale');expect(JSON.stringify(room.session!.state)).toBe(before);expect(server.hub.version(roomId)).toBe(version);
   }
   if(!restored&&m.round===4&&command?.type==='stage_attack_card'){
    restored=true;const room=server.hub.getRoom(roomId);const saved=room.serializeRoom();const before=JSON.stringify(room.session!.state);
    const forged=structuredClone(saved);forged.session!.state.round.roundNumber++;
    const bad=await post(`/rooms/${roomId}/restore`,{clientId:'seat-1',reconnectToken:credentials[0]!.reconnectToken,snapshot:forged});
    expect(bad.status).toBe(400);expect(server.hub.getRoom(roomId)).toBe(room);expect(JSON.stringify(room.session!.state)).toBe(before);
    const valid=await post(`/rooms/${roomId}/restore`,{clientId:'seat-1',reconnectToken:credentials[0]!.reconnectToken,snapshot:saved});expect(valid.ok).toBe(true);
    await Promise.all(sockets.map(s=>s.close()));await connectAll();expect(JSON.stringify(server.hub.getRoom(roomId).session!.state)).toBe(before);
   }
   if(commands===20){
    const owner=sockets[0]!.latest!.projection.match!.view.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId);
    expect(owner.length).toBeGreaterThan(0);expect(sockets[1]!.latest!.projection.match!.view.cards.some(c=>owner.includes(c.instanceId))).toBe(false);
    expect(JSON.stringify(sockets[1]!.latest!.projection)).not.toContain(credentials[0]!.reconnectToken);
   }
  }
  const final=sockets[0]!.latest!.projection;expect(commands).toBeLessThan(1200);expect(restored&&duplicate).toBe(true);expect(final.status).toBe('ended');
  expect([...seenRounds]).toEqual([1,2,3,4,5,6,7,8,9,10,11]);expect(final.match!.outcome).toBeDefined();expect(final.match!.stopReason).toBe('match_complete');
  const s=server.hub.getRoom(roomId).session!;expect(s.logs.filter(l=>l.type==='standard_round_end_resolved').map(l=>l.round)).toEqual([1,2,3,4,5,6,7,8,9,10,11]);
  expect(events.size).toBeGreaterThan(4);
  expect([...events].every(id=>id.startsWith('event.midsummer.'))).toBe(true);
  for(const record of s.logs.filter(x=>x.type==='battle_resolved'))battles.add(record.message);
  expect(battles.size).toBeGreaterThan(1);
  const finalOutcome=final.match!.outcome;
  expect(sockets.every(seat=>seat.latest?.projection.status==='ended')).toBe(true);
  for(const seat of sockets) {
    expect(seat.latest?.projection.match?.outcome).toEqual(finalOutcome);
    expect(seat.latest?.projection.eventPool?.selectedId).toBe('event-set.midsummer');
  }
  await sockets[0]!.close();
  sockets[0]=new SeatSocket('ws://127.0.0.1:'+port+'/rooms/'+roomId+'?clientId=seat-1&reconnectToken='+credentials[0]!.reconnectToken);
  await sockets[0]!.wait(()=>!!sockets[0]!.latest);
  expect(sockets[0]!.latest!.projection.match!.outcome).toEqual(finalOutcome);
  console.log('Official Midsummer wire run:', {commands,uniqueEvents:events.size,battlefields:[...battles],activatedEventActions:candidateActions.size});
 }finally{await Promise.all(sockets.map(s=>s.close()));await server.close();}
},360_000);
