import {historicalFixtureRoster,finishOpeningMatchRoom} from './support/fixed-roster-fixture.ts';
import assert from 'node:assert/strict';
import {createMatchServer} from '../apps/server/src/match-server.ts';
import {createServer} from 'vite';
import {chromium} from 'playwright';

// Only a bounded fixture: real MatchRoom projection, two independent sockets, real V3 UI.
const server = createMatchServer();
const port = await server.listen(0);
const id = 'p1-deck-audit';
server.hub.createRoom(historicalFixtureRoster({roomId:id,hostClientId:'owner',seed:20260904}));
const room = server.hub.getRoom(id);
room.joinRoom({clientId:'peer',displayName:'Peer',role:'player'});
room.selectSeat('owner',1);
room.selectSeat('peer',2);
room.startMatch('owner');
finishOpeningMatchRoom(room);
const vite = await createServer({root:'apps/client', server:{host:'127.0.0.1',port:5297,strictPort:true},
  plugins:[{name:'p1-deck-audit',enforce:'pre',transform(_src,path){
    if(path.endsWith('/src/main.tsx')) return `
import React,{useEffect,useState} from 'react'
import {createRoot} from 'react-dom/client'
import {RemoteMatchRoomClient} from './state/match-room-client'
import {V3LiveRuntimeTable} from './prototype/v3/V3LiveRuntimeTable'
import './App'
const client = new RemoteMatchRoomClient(window.connection);
function Screen(){
  const [p,set]=useState(null);
  useEffect(()=>{const off=client.subscribe(m=>{if(m.type==='server:projection'){window.snap=m.projection;set(m.projection);}});client.connect();return off;},[]);
  const projection=p && window.legacyDeck && p.match ? {...p,match:{...p.match,view:{...p.match.view,
    players:p.match.view.players.map(({initialDeckSize,...player})=>player)}}} : p;
  return projection?<V3LiveRuntimeTable remoteClient={client} remoteProjection={projection}/>:null;
}
createRoot(document.getElementById('root')).render(<Screen/>);
`;
  }}]});
let browser;
try {
  await vite.listen();
  browser=await chromium.launch();
  const failures=[];
  for(const clientId of ['owner','peer']){
    const page=await browser.newPage({viewport:{width:1440,height:900},reducedMotion:'reduce'});
    page.on('pageerror',e=>failures.push(e.message));
    const legacyDeck=clientId==='peer';
    await page.addInitScript(({legacyDeck,...c})=>{window.connection=c;window.legacyDeck=legacyDeck},
      {wsBaseUrl:'ws://127.0.0.1:'+port,roomId:id,clientId,reconnectToken:room.getIssuedCredential(clientId),legacyDeck});
    await page.goto(vite.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
    await page.waitForSelector('.v3-table-root',{timeout:30000});
    const {deckCount:count,initialDeckSize:size}=await page.evaluate(()=>
      window.snap.match.view.players.find(p=>p.id===window.snap.viewer.playerId));
    assert(Number.isInteger(size) && size>count,'the current room must project a genuine starting denominator');
    const display=legacyDeck?String(count):count+'/'+size;
    const deck=page.getByRole('button',{name:'查看牌库 '+display,exact:true});
    await deck.click();
    assert.equal(await page.getByText('牌库余量 '+count,{exact:true}).count(),1);
    if(legacyDeck)assert.equal(await page.getByText(/初始总计/).count(),0);
    else assert.equal(await page.getByText('初始总计 '+size+' 张',{exact:true}).count(),1);
    console.log(clientId,legacyDeck?'legacy fallback':'authoritative denominator',display);
    await page.close();
  }
  assert.deepEqual(failures,[]);
} finally {
  await browser?.close();
  await vite.close();
  await server.close();
}
