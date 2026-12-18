// node --import tsx e2e/solo-remote-paced.mjs  (one action phase, two real WebSockets)
import { strict as assert } from 'node:assert';
import { setTimeout as sleep } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { createMatchServer } from '../apps/server/src/match-server.ts';

const server = createMatchServer({});
const port = await server.listen(0);
const roomId = 'solo-paced';
const post = async (path, body) => {
  const response = await fetch('http://127.0.0.1:' + port + '/rooms' + path, {
    method:'POST', headers:{'content-type':'application/json'}, body:JSON.stringify(body),
  });
  assert.equal(response.status < 300, true);
  return response.json();
};
async function wait(predicate, ms = 6000) {
  const deadline = Date.now() + ms;
  while (!predicate()) {
    if (Date.now() > deadline) throw Error('Timed out: '+predicate);
    await sleep(20);
  }
}
async function connect({clientId,reconnectToken}) {
  const ws = new WebSocket('ws://127.0.0.1:'+port+'/rooms/'+roomId+'?clientId='+clientId+'&reconnectToken='+encodeURIComponent(reconnectToken));
  const client = {ws, commits:[], revisions:[], errors:[], version:-1};
  let cursor;
  ws.on('message',raw => {
    const msg = JSON.parse(raw);
    if (msg.type === 'server:error') { client.errors.push(msg.code);return; }
    if (msg.type !== 'server:projection') return;
    assert.equal(msg.projection.viewer.clientId,clientId);
    client.projection = msg.projection;
    client.version = msg.version;
    const match = msg.projection.match;
    if (!match) return;
    assert.ok(!(match.interactionWindows??[]).some(w=>w.visibility==='owner_only'&&w.controllerId!==msg.projection.viewer.playerId),'foreign private window');
    if (clientId==='watch') {
      assert.equal(match.view.legalActions.length,0);
      assert.ok(!match.view.pendingDecision && !match.view.responseWindow);
    }
    const plays = match.recentVisualEvents.filter(e=>e.seq>cursor && e.kind==='card_played' && e.actorPlayerId!=='p1');
    assert.ok(new Set(plays.map(e=>e.actorPlayerId)).size<=1,'two AI actors collapsed');
    if(plays.length) client.commits.push([msg.version, plays[0].actorPlayerId]);
    client.revisions.push(match.view.revision);
    cursor = match.latestVisualEventSeq;
  });
  await wait(()=>client.version>=0);
  return client;
}
try {
  const settings = {roomId,seed:382742,emptySeats:true,hostClientId:'host',eventPoolId:'event-set.midsummer'};
  const owner=await post('',settings);
  const watch=await connect(await post('/'+roomId+'/join',{clientId:'watch',displayName:'旁观',role:'spectator'}));
  let host=await connect(owner);
  const send=async (type,fields={})=>{
    const version=host.version;
    host.ws.send(JSON.stringify({type:'client:'+type,expectedRevision:host.projection.match?.view.revision,...fields}));
    await wait(()=>host.version>version || host.errors.length>0);
    assert.deepEqual(host.errors,[]);
  };
  await send('manage_bot',{action:'fill_all'});
  await send('start_draft');
  await send('draft_pick_master',{masterId:host.projection.draft.myDraft.masterChoices[0]});
  await send('draft_pick_servant',{servantId:host.projection.draft.myDraft.servantChoices[0]});
  const room=server.hub.getRoom(roomId);
  assert.ok(room.manualAiSteps && room.session.manualAiSteps);
  const match=()=>host.projection.match;
  const dispatch=type=> {
    const command=match().view.legalActions.find(a=>a.type===type);
    assert.ok(command,type);
    return send('dispatch_command',{command});
  };
  const startRevision=match().view.revision;
  const opening=match().replay.at(-1).id;
  const firstVersion=host.version;
  watch.ws.send(JSON.stringify({type:'client:step_ai'}));
  await wait(()=>watch.errors.length===1);
  assert.equal(host.version,firstVersion);
  assert.equal(match().view.revision,startRevision);
  await send('end_turn');
  await send('restore_replay',{checkpointId:opening});
  const restoredVersion=host.version;
  await sleep(700);
  assert.equal(host.version,restoredVersion,'old beat survived replay');
  assert.equal(match().view.revision,startRevision);
  assert.equal(match().priorityPlayerId,'p1');
  assert.equal(match().recentVisualEvents.length,0);
  await send('end_turn');
  host.ws.close();
  await wait(()=>!room.clients.find(c=>c.id==='host').connected);
  await wait(()=>watch.version===server.hub.version(roomId));
  const idle=watch.version;
  await sleep(700);
  assert.equal(watch.version,idle,'continued without human');
  host=await connect(owner);
  await wait(()=>match().phase==='advance' && match().priorityPlayerId==='p1');
  await dispatch('deploy_player');
  await wait(()=>match().phase==='action' && match().priorityPlayerId==='p1');
  await dispatch('skip_normal_move');
  await dispatch('stage_attack_card');
  await dispatch('stage_attack_card');
  await dispatch('confirm_staged_attack');
  await send('end_turn');
  assert.equal(match().phase,'action');
  await wait(()=>match().phase==='battle' && match().priorityPlayerId==='p1',45000);
  await wait(()=>watch.version===host.version);
  assert.deepEqual(host.commits.map(pair=>pair[1]),['p2','p2','p3','p4','p4','p5','p5','p6','p7']);
  assert.deepEqual(watch.commits,host.commits);
  assert.equal(new Set(host.commits.map(c=>c[0])).size,host.commits.length);
  const idleVersion=host.version;
  await sleep(700);
  assert.equal(host.version,idleVersion);
  assert.equal(match().view.revision,88);
  console.log('1+6',JSON.stringify(host.commits),'observer agrees; P1 battle, revision',match().view.revision);
  const another=await post('',{...settings,roomId:'two-humans'});
  const duo=server.hub.getRoom(another.roomId);
  duo.joinRoom({clientId:'second',displayName:'P2'});
  duo.selectSeat('second',2);
  duo.manageBotSeat('host','fill_all');
  duo.startMatch('host');
  assert.equal(duo.manualAiSteps,false);
  console.log('two-human mode unchanged');
} finally { await server.close(); }
