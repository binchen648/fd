import { performance } from 'node:perf_hooks';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const { createMatchRoomHub } = await import(pathToFileURL(resolve('packages/rules/src/match-room-hub.ts')));
const { chooseFullMatchDecision } = await import(pathToFileURL(resolve('e2e/support/full-seven-player-driver.ts')));
const hub = createMatchRoomHub();
const roomId = 'bounded-profile';
const startingServantIds = ['servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'];
hub.createRoom({roomId, startingServantIds, seed:20260904, hostClientId:'seat-1'});
for(let seat=1;seat<=7;seat++) {
  const clientId=`seat-${seat}`;
  if(seat>1) hub.joinRoom(roomId,{clientId,displayName:clientId,role:'player'});
  hub.selectSeat(roomId,clientId,seat);
}
hub.startMatch(roomId,'seat-1');
const start = performance.now();
let projectionsMs=0, commandsMs=0, steps=0;
for(; steps<100; steps++) {
  if(hub.getRoom(roomId).session.state.round.roundNumber>1) break;
  const before=performance.now();
  const projections=Array.from({length:7},(_,i)=>hub.project(roomId,`seat-${i+1}`));
  projectionsMs+=performance.now()-before;
  const {projection,command}=chooseFullMatchDecision(projections);
  const time=performance.now();
  const result=command
    ? hub.dispatchCommand(roomId,projection.viewer.clientId,command,projection.match.view.revision)
    : hub.endTurn(roomId,projection.viewer.clientId,projection.match.view.revision);
  commandsMs+=performance.now()-time;
  if(!result.result.ok) throw new Error(JSON.stringify(result.result.rejection));
}
console.log(JSON.stringify({steps,projectionsMs,commandsMs,totalMs:performance.now()-start,round:hub.getRoom(roomId).session.state.round.roundNumber,scope:'at most one round; hard cap 100 decisions; no eleven-round test'}));
