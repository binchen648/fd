import assert from 'node:assert/strict';
import { createServer } from 'vite';
import { chromium } from 'playwright';

// Open the production table dialog from a transient menu (its trigger disappears
// as the sheet mounts). Exercise native inert/focus and hit testing in Chromium.
process.chdir('apps/client');
const server = await createServer({server:{host:'127.0.0.1',port:0},logLevel:'error',
  plugins:[{name:'inspector-input-fixture',enforce:'pre',transform(_,id){
    if(!id.endsWith('/src/main.tsx')) return;
    return `
import React,{StrictMode,useState} from 'react';
import {createRoot} from 'react-dom/client';
import {TableDialog} from './prototype/v3/TableAccess';
import './prototype/v3/v3-table.css';
function App(){
  const [menu,m]=useState(false),[detail,d]=useState(false),[intel,i]=useState(false);
  return <><button id="board" onClick={()=>m(true)}>card</button>
    {menu&&<button id="inspect" onClick={()=>{m(false);d(true)}}>inspect</button>}
    <button id="intel" onClick={()=>i(true)}>intel</button>
    {intel&&<TableDialog label="intel" close={()=>i(false)}><div className="v3-inspector-card" onClick={e=>e.stopPropagation()}>
      <button className="v3-inspector-card__close" onClick={()=>i(false)}>close</button>
      <button id="nested" onClick={()=>d(true)}>view card</button></div></TableDialog>}
    {detail&&<TableDialog label="detail" close={()=>d(false)}><div className="v3-inspector-card" onClick={e=>e.stopPropagation()}>
      <button className="v3-inspector-card__close" onClick={()=>d(false)}>close</button></div></TableDialog>}</>;
}createRoot(document.getElementById('root')).render(<StrictMode><App/></StrictMode>);
    `;
  }}]});
await server.listen();
let browser;
try {
  browser=await chromium.launch();
  const p=await browser.newPage({viewport:{width:1600,height:900}});
  p.setDefaultTimeout(6000);
  await p.goto(server.resolvedUrls.local[0]);
  const detail=p.locator('[aria-label="detail"]'),close=detail.locator('button');
  for(const exit of ['escape','button','backdrop']){
    await p.locator('#board').click();
    await p.locator('#inspect').click();
    const result=await close.evaluate(button=>{
      const dialog=button.closest('[role=dialog]'),r=button.getBoundingClientRect();
      return {inert:dialog.inert,focused:button===document.activeElement,
        clickable:button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),
        shieldsBoard:dialog.contains(document.elementFromPoint(10,10))};
    });
    assert.deepEqual(result,{inert:false,focused:true,clickable:true,shieldsBoard:true});
    if(exit==='escape') await p.keyboard.press('Escape');
    else if(exit==='button') await close.click();
    else await p.mouse.click(10,10);
    await detail.waitFor({state:'detached'});
    assert.equal(await p.locator('#inspect').count(),0,'dismiss must not click the board');
  }
  await p.locator('#intel').click();
  await p.locator('#nested').click();
  assert.equal(await p.locator('[aria-label="intel"]').evaluate(e=>e.inert),true);
  await p.keyboard.press('Escape');
  await detail.waitFor({state:'detached'});
  assert.equal(await p.locator('#nested').evaluate(e=>e===document.activeElement),true);
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('#intel').evaluate(e=>e===document.activeElement),true);
  console.log('PASS Chromium: 3 dismiss paths, hit testing and nested focus restoration');
} finally {await browser?.close();await server.close();}
