// Integration only. Real loopback workerd + native SQLite, no public test routes or external deployment.
// FD_CF_TOOLCHAIN_ROOT must point to a package with the pinned local Miniflare/Workers toolchain.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const root=fileURLToPath(new URL('../../../../',import.meta.url)),require=createRequire(import.meta.url);
const {Miniflare}=createRequire(path.resolve(process.env.FD_CF_TOOLCHAIN_ROOT??root,'package.json'))('miniflare');
const {build}=require('esbuild');
const worker='mvp-wire-proof';
const bundle=await build({absWorkingDir:root,write:false,bundle:true,format:'esm',platform:'neutral',
  target:'es2022',external:['node:*'],mainFields:['module','main'],conditions:['worker','import','default'],logLevel:'silent',
  alias:{'@fd/rules/match-room':'./packages/rules/src/match-room.ts','@fd/rules/match-session':'./packages/rules/src/match-session.ts',
    '@fd/content/rules':'./packages/content/src/rules-api.ts','@fd/content':'./packages/content/src/index.ts','@fd/game-contracts':'./packages/game-contracts/src/index.ts'},
  stdin:{resolveDir:root,contents:`
    export {default,FdMvpDirectory} from './apps/server/src/cloudflare/do-mvp-worker';
    import {FdMvpRoom as ProductionRoom} from './apps/server/src/cloudflare/do-mvp-room';
    export class FdMvpRoom extends ProductionRoom {
      // Fixture sets up two native host requests before genesis; every wire request,
      // permission evaluation, commit, broadcast and restore uses production code.
      preMatch(state,mutate,time){
        return super.preMatch(state,candidate=>{
          mutate(candidate);
          if(candidate.session)candidate.session.state.abilityRuntime.hostRequests=[
            {controllerId:'p1',sourceCardId:'proof-a',abilityId:'pending-a',allowedOperations:[]},
            {controllerId:'p1',sourceCardId:'proof-b',abilityId:'pending-b',allowedOperations:[]}
          ];
        },time);
      }
    }`},
});
const mf=new Miniflare({host:'127.0.0.1',port:0,enableDevRegistry:false,cf:false,logRequests:false,telemetry:{enabled:false},
  unsafeInspectDurableObjects:true,workers:[{config:{name:worker,compatibilityDate:'2026-06-01',compatibilityFlags:['nodejs_compat'],
  manifest:{mainModule:'index.mjs',modules:{'index.mjs':{type:'esm',contents:bundle.outputFiles[0].text}}},
  exports:{FdMvpRoom:{type:'durable-object',storage:'sqlite'},FdMvpDirectory:{type:'durable-object',storage:'sqlite'}},
  env:{FD_MVP_SECRET:{type:'text',value:randomBytes(32).toString('hex')},FD_MVP_ROOMS:{type:'durable-object',worker,exportName:'FdMvpRoom'},
    FD_MVP_DIRECTORY:{type:'durable-object',worker,exportName:'FdMvpDirectory'}}}}]});
const sockets=[];let serial=0;
try {
  const origin=await mf.ready;
  const post=async(route,body)=>{const r=await fetch(new URL(route,origin),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
    assert(r.ok,route+' HTTP '+r.status);return r.json();};
  const host=await post('/rooms',{roomId:'seven-directive',hostClientId:'host',emptySeats:true,seed:20260907});
  async function open(auth){
    const url=new URL('/rooms/'+auth.roomId,origin);url.protocol='ws:';
    url.search=new URLSearchParams({clientId:auth.clientId,reconnectToken:auth.reconnectToken});
    const ws=new WebSocket(url);sockets.push(ws);
    const awaiting=new Map();let first;
    const deadline=(resolve,reject,tag)=>{const timer=setTimeout(()=>reject(new Error('No correlated frame: '+tag)),10000);
      return m=>{clearTimeout(timer);resolve(m);};};
    const ready=new Promise((ok,no)=>{first=deadline(ok,no,'open');ws.once('error',no);});
    ws.on('message',bytes=>{const f=JSON.parse(String(bytes));if(f.type==='server:projection'&&first){first(f);first=null;}
      const pending=awaiting.get(f.requestId);if(pending){awaiting.delete(f.requestId);pending(f);}});
    await ready;
    return (type,data={},requestId='cmd-'+(++serial))=>new Promise((ok,no)=>{
      awaiting.set(requestId,deadline(ok,no,type));ws.send(JSON.stringify({type,...data,requestId}));
    });
  }
  const seats=[await open(host)];
  for(let i=2;i<=7;i++){
    const c=await post('/rooms/'+host.roomId+'/join',{clientId:'seat-'+i,displayName:'Seat '+i,role:'player'});
    const send=await open(c);seats.push(send);
    assert.equal((await send('client:select_seat',{seat:i})).type,'server:projection');
    assert.equal((await send('client:set_ready',{ready:true})).type,'server:projection');
  }
  const obs=await open(await post('/rooms/'+host.roomId+'/join',{clientId:'viewer',displayName:'Viewer',role:'spectator'}));
  const started=await seats[0]('client:start_match');assert.equal(started.type,'server:projection',started.message);
  const raw=await Promise.all([...seats,obs].map(send=>send('client:request_projection')));
  const privateCounts=[];
  for(let i=0;i<7;i++){
    const view=raw[i].projection,player=view.viewer.playerId;assert.equal(player,'p'+(i+1));
    const privateIds=view.match.view.cards.filter(c=>c.ownerPlayerId===player&&!c.publiclyVisible&&c.definitionId
      && ['deck','hand','skill'].includes(c.zone)).map(c=>c.instanceId).filter(Boolean);
    assert(privateIds.length>0,'missing owner-only positive control at seat '+(i+1));privateCounts.push(privateIds.length);
    for(let j=0;j<8;j++)if(j!==i)for(const id of privateIds)assert(!JSON.stringify(raw[j]).includes('"'+id+'"'),'foreign private instance in projection');
  }
  const first=raw[0].projection.match.directives.filter(d=>d.status==='pending');
  assert.equal(first.length,2);
  for(let i=1;i<8;i++)assert(!JSON.stringify(raw[i]).includes(first[0].id),'host-only directive handle in non-host view');
  const command={directiveId:first[0].id};
  assert.equal((await obs('client:consume_directive',command)).type,'server:error');
  assert.equal((await seats[1]('client:consume_directive',command)).type,'server:error');
  const owner=seats[0],consume='client:consume_directive';
  const accepted=await owner(consume,command,'first-click');
  assert.equal(accepted.type,'server:projection',accepted.message);
  const remaining=accepted.projection.match.directives.filter(d=>d.status==='pending');
  assert.equal(remaining.length,1);assert.equal(remaining[0].label,first[1].label);assert.notEqual(remaining[0].id,first[0].id);
  assert.equal((await owner(consume,command,'second-stale-click')).type,'server:error');
  const [id]=await mf.listDurableObjectIds('FdMvpRoom',worker);
  await mf.unsafeEvictDurableObject(worker,'FdMvpRoom',{id,webSockets:'hibernate'});
  const replay=await owner(consume,command,'first-click');
  assert.equal(replay.type,'server:projection',replay.message);assert.equal(replay.version,accepted.version);
  const final=await owner(consume,{directiveId:remaining[0].id},'fresh-click');
  assert.equal(final.type,'server:projection',final.message);assert.equal(final.projection.match.directives.filter(d=>d.status==='pending').length,0);
  console.log(JSON.stringify({result:'PASS',sevenHumanSeats:7,spectators:1,privateCounts,unauthorizedViewsChecked:49,
    nonhostDenied:2,exactlyOnceAcrossRealEviction:true,staleShiftedSlotRejected:true,finalPending:0}));
} finally {
  for(const ws of sockets)ws.terminate();
  await mf.dispose();
}
