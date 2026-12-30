import { expect, it } from 'vitest';
import { WebSocket } from 'ws';
import { createMatchServer } from './match-server';
const servant='servant.darius';
function inbox(url:string){
 return new Promise<{ws:WebSocket; next:(predicate:(x:any)=>boolean)=>Promise<any>}>((resolve,reject)=>{
  const ws=new WebSocket(url), queue:any[]=[];
  ws.on('message',data=>queue.push(JSON.parse(data.toString())));
  ws.once('error',reject);
  ws.once('open',()=>resolve({ws,next:async pred=>{
   for(let i=0;i<200;i++){const j=queue.findIndex(pred);if(j>=0)return queue.splice(j,1)[0];await new Promise(r=>setTimeout(r,10));}
   throw new Error('No expected websocket message: '+JSON.stringify(queue.map(x=>[x.type,x.code,x.message,x.requestId])));
  }}));
 });
}
it('Darius candidate roster starts a seven-seat room and summons five via an authenticated command',async()=>{
 const server=createMatchServer();
 const sockets:WebSocket[]=[];
 try{
  const port=await server.listen(0), hub=server.hub;
  const roomId='candidate-darius';
  hub.createRoom({roomId,hostClientId:'host',seed:20261204,preserveRosterOrder:true,randomizeInitialSeats:false,startingMasterIds:['master.fiore','master.ciel','master.caules-yggdmillennia','master.ryuunosuke','master.kiritsugu','master.caules','master.kuzuki'],startingServantIds:['servant.ereshkigal','servant.tomoe','servant.artoria-alt','servant.darius','servant.artoriac','servant.drake','servant.achilles']});
  for(let n=1;n<=7;n++){
    const id=n===1?'host':'p'+n+'-client';
    if(n!==1)hub.joinRoom(roomId,{clientId:id,displayName:id,role:'player'});
    hub.selectSeat(roomId,id,n);
  }
  hub.startMatch(roomId,'host');
  const room=hub.getRoom(roomId);
  hub.joinRoom(roomId,{clientId:'observer',displayName:'Observer',role:'spectator'});
  const session=room.session!,s=session.state;
  for(let k=0;k<12&&s.round.activePhase==='round_start';k++){
   const p=room.getProjection('host');
   const client=p.seats.find(seat=>seat.playerId===p.match!.priorityPlayerId)!.clientId!;
   const actions=room.getProjection(client).match!.view.legalActions;
   const choose=actions.find(x=>x.type==='choose_target');
   const response=choose?.type==='choose_target' ? {type:'choose_target' as const, decisionId:choose.decisionId,selectedIds:choose.candidates.slice(0,choose.min)}
     : actions.find(x=>x.type==='decline_this_window');
   expect(response).toBeDefined();expect(room.dispatchClientCommand(client,response!).ok).toBe(true);
  }
  expect(s.players).toHaveLength(7);
  const actor=s.players.find(x=>x.servantCardId===servant)!;
  expect(actor).toMatchObject({id:'p4',seat:4,masterCardId:'master.ryuunosuke'});
  const client=room.getProjection('host').seats.find(x=>x.playerId===actor.id)!.clientId!;
  expect(s.cards.filter(x=>x.ownerPlayerId===actor.id&&x.zone==='hand')).toHaveLength(3);
  const summon=s.cards.find(x=>x.controllerPlayerId===actor.id&&x.definitionId===servant+'.skill.sc-darius-3')!;
  // Bounded T3: place an authentic, already deployed source before exercising real WS.
  s.round.activePhase='action';s.round.prioritySeat=actor.seat;
  Object.assign(s, { modeState: {} });
  actor.locationId='miyama_town';actor.mana=12;
  summon.zone='attack_area';summon.visibility={scope:'public'};
  s.abilityRuntime!.cardState[summon.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  const open=async (id:string)=>{const a=await inbox('ws://127.0.0.1:'+port+'/rooms/'+roomId+'?clientId='+id+'&reconnectToken='+room.getIssuedCredential(id));sockets.push(a.ws);return a;};
  const owner=await open(client), spectator=await open('observer');
  const before=await owner.next(x=>x.type==='server:projection');await spectator.next(x=>x.type==='server:projection');
  const command={type:'client:dispatch_command',requestId:'candidate-summon',expectedRevision:before.projection.match.view.revision,command:{type:'activate_ability',cardInstanceId:summon.instanceId,abilityId:'sc-darius-3.summon-immortals'}};
  owner.ws.send(JSON.stringify(command));
  const projection=await owner.next(x=>x.type==='server:projection'&&x.projection.match.view.revision!==command.expectedRevision);
  const observed=await spectator.next(x=>x.type==='server:projection'&&x.projection.match.view.revision===projection.projection.match.view.revision);
  const spawned=s.cards.filter(x=>x.generatedBy===summon.instanceId&&x.zone==='attack_area');
  expect(spawned).toHaveLength(5);
  for (const c of spawned) expect(JSON.stringify(observed)).toContain(c.instanceId);
  expect(observed.projection.match.view.legalActions).toEqual([]);
  owner.ws.send(JSON.stringify(command));
  await owner.next(x=>x.type==='server:error'&&x.requestId===command.requestId);
  expect(s.cards.filter(x=>x.generatedBy===summon.instanceId)).toHaveLength(5);
  const resumed=await open(client);
  const restored=await resumed.next(x=>x.type==='server:projection');
  for (const c of spawned) expect(JSON.stringify(restored)).toContain(c.instanceId);
 }finally{for(const ws of sockets)ws.terminate();await server.close();}
});
