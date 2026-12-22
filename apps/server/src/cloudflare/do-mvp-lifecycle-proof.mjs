// Local integration gate. Miniflare starts its own workerd, loopback port and ephemeral storage.
// Set FD_CF_TOOLCHAIN_ROOT to a directory containing the pinned Wrangler 4.175.0 installation.
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createRequire } from 'node:module';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { WebSocket } from 'ws';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const require = createRequire(import.meta.url);
const cf = createRequire(path.resolve(process.env.FD_CF_TOOLCHAIN_ROOT ?? root, 'package.json'));
const { Miniflare } = cf('miniflare');
const { build } = require('esbuild');
const scriptName = 'fd-local-room-lifecycle-proof';
const compiled = await build({
  absWorkingDir:root, write:false, bundle:true, format:'esm', platform:'neutral', target:'es2022', external:['node:*'],
  mainFields:['module','main'], conditions:['worker','import','default'], logLevel:'silent',
  alias:{'@fd/rules/match-room':'./packages/rules/src/match-room.ts','@fd/rules/match-session':'./packages/rules/src/match-session.ts',
    '@fd/content/rules':'./packages/content/src/rules-api.ts','@fd/content':'./packages/content/src/index.ts','@fd/game-contracts':'./packages/game-contracts/src/index.ts'},
  stdin:{resolveDir:root,contents:`
    export {default, FdMvpDirectory} from './apps/server/src/cloudflare/do-mvp-worker';
    import {FdMvpRoom as NativeRoom} from './apps/server/src/cloudflare/do-mvp-room';
    export class FdMvpRoom extends NativeRoom {
      marker=crypto.randomUUID();
      async fetch(req){
        // Only direct fixture-side DO stubs use this URL. None of these paths are exported in the production Worker.
        if (new URL(req.url).hostname!=='fixture.invalid') return super.fetch(req);
        const data=await req.json(), storage=this.ctx.storage;
        if(data.op==='tables')return Response.json([...storage.sql.exec("SELECT name FROM sqlite_master WHERE name LIKE 'fd_mvp_%'")]);
        await this.queue;
        const state=this.load(), c=state.control;
        if(data.op==='read')return Response.json({marker:this.marker,observedAt:Date.now(),alarm:await storage.getAlarm(),humanActivity:c.humanActivity,hostExpires:c.hostExpires,
          aiAt:c.aiAt,endedAt:c.endedAt,status:state.room.status,seats:state.room.seats.length});
        // Simulated wall clock for boundary cases: execute the real alarm handler, without modifying production timers.
        if(data.op==='alarmAt'){
          const now=Date.now; Date.now=()=>data.at;
          try { await super.alarm(); return new Response('ok'); } finally { Date.now=now; }
        }
        if(data.op==='fixtureSetEnded'){
          // Only inject the terminal transition; keep subsequent scheduling, expiry and deletion native.
          const at=Date.now(); state.room.status='ended'; this.put(state,{...c,endedAt:at,lastCommitAt:at,humanActivity:at,aiAt:null,hostExpires:null});
          await this.arm(state); return Response.json({at,alarm:await storage.getAlarm()});
        }
        if(data.op==='standaloneTerminalClock'){
          // Isolated policy fixture only; final match settlement is not simulated here.
          const clock=Date.now(), terminal={...state,room:{status:'ended'},control:{...c,endedAt:clock,aiAt:null,hostExpires:null,humanActivity:clock}};
          await this.arm(terminal);
          return Response.json({delta:(await storage.getAlarm())-clock,before:this.expired(terminal,clock+899999),at:this.expired(terminal,clock+900000)});
        }
        return new Response('Bad test fixture command',{status:400});
      }
    }`},
});
const mf = new Miniflare({host:'127.0.0.1',port:0,enableDevRegistry:false,cf:false,logRequests:false,telemetry:{enabled:false},
  unsafeInspectDurableObjects:true,workers:[{config:{
    name:scriptName,compatibilityDate:'2026-06-01',compatibilityFlags:['nodejs_compat'],
    manifest:{mainModule:'index.mjs',modules:{'index.mjs':{type:'esm',contents:compiled.outputFiles[0].text}}},
    exports:{FdMvpRoom:{type:'durable-object',storage:'sqlite'},FdMvpDirectory:{type:'durable-object',storage:'sqlite'}},
    env:{FD_MVP_SECRET:{type:'text',value:randomBytes(32).toString('hex')},FD_MVP_ROOMS:{type:'durable-object',worker:scriptName,exportName:'FdMvpRoom'},FD_MVP_DIRECTORY:{type:'durable-object',worker:scriptName,exportName:'FdMvpDirectory'}}
  }}]});
const sockets=[];
async function until(f, label,ms=12000) {
  const limit=performance.now()+ms;
  while(performance.now()<limit){const answer=await f();if(answer)return answer;await sleep(35);}
  throw Error('Timed out: '+label);
}
try{
 const url=await mf.ready;
 async function post(p,v){
   const r=await fetch(new URL(p,url),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(v)});
   assert(r.ok,'unexpected HTTP '+r.status+' on '+p); return r.json();
 }
 async function fixtureStub(id){
   const namespace=await mf.getDurableObjectNamespace('FD_MVP_ROOMS',scriptName);
   return namespace.get(namespace.idFromString(id));
 }
 async function probe(stub,op,more={}) {
   const r=await stub.fetch('https://fixture.invalid/',{method:'POST',body:JSON.stringify({op,...more})});
   assert(r.ok,op+' failed: '+r.status);return op==='alarmAt' ? r.text() : r.json();
 }
 async function create(label){
   const before=new Set(await mf.listDurableObjectIds('FdMvpRoom',scriptName));
   const who=await post('/rooms',{roomId:'fixture-'+label,hostClientId:'host-'+label,emptySeats:true,seed:20260907});
   const id=(await mf.listDurableObjectIds('FdMvpRoom',scriptName)).find(id=>!before.has(id));
   assert(id,'missing room DO');return {who,id,stub:await fixtureStub(id)};
 }
 function dial(who){
   const u=new URL('/rooms/'+who.roomId,url);u.protocol='ws:';
   u.search=new URLSearchParams({clientId:who.clientId,reconnectToken:who.reconnectToken});
   const ws=new WebSocket(u);sockets.push(ws);
   const frames=[];ws.on('message',v=>{frames.push(JSON.parse(String(v))); if(frames.length>200)frames.shift();});
   ws.on('error',()=>{});return {ws,frames,opened:()=>until(()=>frames.find(f=>f.type==='server:projection'),'initial projection')};
 }
 let seq=0;
 async function message(s,type,options={}){
   const requestId='proof-'+(++seq);
   s.ws.send(JSON.stringify({type,requestId,...options}));
   return until(()=>s.frames.find(f=>f.requestId===requestId),'reply '+type);
 }
 async function refusedSocket(who){
  const u=new URL('/rooms/'+who.roomId,url);u.protocol='ws:';u.search=new URLSearchParams({clientId:who.clientId,reconnectToken:who.reconnectToken});
  return new Promise((resolve,reject)=>{const ws=new WebSocket(u,{handshakeTimeout:5000});
    ws.on('unexpected-response',(req,res)=>{res.resume();const status=res.statusCode;req.destroy();resolve(status);});
    ws.on('error',()=>reject(new Error('handshake failed without an HTTP status')));
    ws.on('open',()=>{ws.terminate();reject(new Error('retired credential unexpectedly upgraded'));});});
 }
 async function closeSocket(s){if(s.ws.readyState>=2)return;s.ws.close();await until(()=>s.ws.readyState===3,'socket close');}
 async function listed(roomId){return (await (await fetch(new URL('/rooms',url))).json()).rooms.some(x=>x.roomId===roomId);}
 const game=await create('seven');
 const roomPath='/rooms/'+game.who.roomId;
 const seats=[dial(game.who)];await seats[0].opened();
 for(let n=2;n<=7;n++){
   const w=dial(await post(roomPath+'/join',{clientId:'player'+n,displayName:'P'+n,role:'player'}));
   await w.opened();assert.equal((await message(w,'client:select_seat',{seat:n})).type,'server:projection');seats.push(w);
 }
 const observer=dial(await post(roomPath+'/join',{clientId:'spectator',displayName:'observer',role:'spectator'}));await observer.opened();
 assert.equal((await message(seats[0],'client:start_match')).type,'server:projection');
 const views=async()=>{const frames=[];for(const c of [...seats,observer])frames.push(await message(c,'client:request_projection'));return frames;};
 const verifyRoles=frames=>{
   const ids=[],raw=frames.map(x=>JSON.stringify(x.projection));
   for(let i=0;i<7;i++){
     const p=frames[i].projection, owner='p'+(i+1); assert.equal(p.viewer.playerId,owner);assert.equal(p.seats.length,7);
     const rows=p.match.view.cards.filter(card=>card.ownerPlayerId===owner&&['deck','hand','skill'].includes(card.zone)&&!card.publiclyVisible&&card.definitionId&&card.instanceId);
     assert(rows.length>0,'private positive control');ids.push(rows.length);
     for(const card of rows)for(let other=0;other<8;other++)if(other!==i)assert(!raw[other].includes(JSON.stringify(card.instanceId)),'unauthorized private card in raw projection');
   }
   assert.equal(frames[7].projection.match.view.legalActions.length,0);return ids.reduce((a,b)=>a+b,0);
 };
 const liveBefore=await views(), count=verifyRoles(liveBefore), oldBoot=(await probe(game.stub,'read')).marker;
 await mf.unsafeEvictDurableObject(scriptName,'FdMvpRoom',{id:game.id,webSockets:'hibernate'});
 const liveAfter=await views();
 assert.notEqual(oldBoot,(await probe(game.stub,'read')).marker,'cold instance marker must change');
 assert.equal(verifyRoles(liveAfter),count);
 // Compare only actual authoritative match/role fields, not uptime or request IDs.
 for(let i=0;i<8;i++){assert.equal(liveAfter[i].version,liveBefore[i].version);assert.deepEqual(liveAfter[i].projection.match,liveBefore[i].projection.match);}
 assert.equal((await message(observer,'client:dissolve_room')).type,'server:error');
 seats[0].ws.send(JSON.stringify({type:'client:dissolve_room'}));await until(()=>observer.frames.some(f=>f.event==='ROOM_CLOSED'),'seven closure');
 console.log('PASS: real seven-seat running game + spectator, eight original sockets survived eviction; '+count+' positive private-ID controls and per-view matches verified before/after');
 const {who,id,stub}=await create('live');
 const spectator=await post('/rooms/'+who.roomId+'/join',{clientId:'watcher',displayName:'viewer',role:'spectator'});
 const owner=dial(who),watch=dial(spectator);
 await Promise.all([owner.opened(),watch.opened()]);
 let pre=await probe(stub,'read');
 assert(pre.alarm-pre.humanActivity>180_000 && pre.alarm-pre.humanActivity<=241_000,'connected lobby schedules low-frequency directory heartbeat (~4min)');
 const early=await message(owner,'client:request_projection');
 await mf.unsafeEvictDurableObject(scriptName,'FdMvpRoom',{id,webSockets:'hibernate'});
 // First wake is a message on the original WebSocket: no HTTP probe or reconnect in-between.
 const restored=await message(owner,'client:request_projection');
 const later=await probe(stub,'read');
 assert.notEqual(pre.marker,later.marker);
 assert.equal(restored.version,early.version);assert.deepEqual(restored.projection,early.projection);
 assert.equal((await message(watch,'client:dissolve_room')).type,'server:error');
 assert.equal((await message(watch,'client:request_projection')).type,'server:projection');
 console.log('PASS: actual workerd eviction, first wake on original host socket, instance marker changed; spectator authorization retained');
 const twin=dial(who);await twin.opened();await closeSocket(owner);await sleep(80);
 assert.equal((await probe(stub,'read')).hostExpires,null);
 const closeBaseline=(await probe(stub,'read')).observedAt;
 await closeSocket(twin);
 const grace=await until(async()=>{const c=await probe(stub,'read');return c.hostExpires&&c;},'host grace');
 assert.equal(grace.alarm,grace.hostExpires);
 assert(grace.hostExpires>=closeBaseline+60000 && grace.hostExpires<=grace.observedAt+60000,'60s grace must start inside the observed final-close interval');
 const back=dial(who);await back.opened();const resumed=await probe(stub,'read');
 const resumedWait=resumed.alarm-resumed.humanActivity;
 assert.equal(resumed.hostExpires,null);assert(resumedWait>180_000 && resumedWait<=241_000,`reconnect retains active lobby heartbeat, not AI pacing, got ${resumedWait}ms`);
 const terminal=await probe(stub,'standaloneTerminalClock');assert.deepEqual(terminal,{delta:900000,before:false,at:true});
 console.log('PASS: overlapping host sockets, last host close schedules 60s; reconnect retains low-frequency active heartbeat; terminal boundary (policy fixture) 15m');
 await closeSocket(back);
 const final=await until(async()=>{const c=await probe(stub,'read');return c.hostExpires&&c;},'second host grace');
 await probe(stub,'alarmAt',{at:final.hostExpires-1});assert(await listed(who.roomId));
 await probe(stub,'alarmAt',{at:final.hostExpires});
 await until(()=>watch.frames.some(f=>f.event==='ROOM_CLOSED'),'spectator closure');
 assert.equal(await listed(who.roomId),false);
 const missing=await fetch(new URL('/rooms/'+who.roomId+'/join',url),{method:'POST',body:JSON.stringify({clientId:'late',displayName:'late'})});
 assert.equal(missing.status,404);assert.equal(await refusedSocket(who),404,'retired URL must not create a replacement');
 await sleep(100);assert.deepEqual(await probe(stub,'tables'),[],'retired room data must remain deleted after socket close callbacks');
 const idle=await create('idle'), c=await probe(idle.stub,'read');
 assert.equal(c.alarm-c.humanActivity,60000,'never-connected room starts its empty-lobby grace immediately');
 await probe(idle.stub,'alarmAt',{at:c.humanActivity+60000-1});assert(await listed(idle.who.roomId));
 await probe(idle.stub,'alarmAt',{at:c.humanActivity+60000});assert.equal(await listed(idle.who.roomId),false);
 const reused=await create('live');assert.notEqual(reused.id,id,'recreation must use a new generation');
 assert.equal(await refusedSocket(who),401,'old token on an explicitly recreated room must be denied');
 const termHost=dial(reused.who);await termHost.opened();const seedTerminal=await probe(reused.stub,'fixtureSetEnded');
 assert.equal(seedTerminal.alarm-seedTerminal.at,900000);
 await probe(reused.stub,'alarmAt',{at:seedTerminal.at+899999});assert(await listed(reused.who.roomId));
 await probe(reused.stub,'alarmAt',{at:seedTerminal.at+900000});
 await until(()=>termHost.frames.some(f=>f.event==='ROOM_CLOSED'),'terminal expiry');assert.equal(await listed(reused.who.roomId),false);
 console.log('PASS: actual host-grace, idle and fixture-ended room alarm handlers at exact synthetic deadlines; old WS 404 after destruction, 401 after fresh same-ID creation');
}finally{for(const ws of sockets)ws.terminate();await mf.dispose();}
