import {createServer} from 'vite';
import {chromium} from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
const out=resolve(process.env.FD_TABLE_DENSITY_OUT || 'artifacts/table-density')+'/';
mkdirSync(out,{recursive:true});
process.chdir('apps/client');
const s=await createServer({server:{host:'127.0.0.1', port:5298, strictPort:true},plugins:[{name:'sample',enforce:'pre',transform(code,id){
if(id.endsWith('/seven-authoring-smoke-fixture.ts'))return code.replace('export function projectSevenAuthoringSessionFixture(',`export function projectSevenAuthoringSessionFixture(...args) {
 const f=original(...args),n=Number(location.hash.slice(1))||1; f.locations.find(l=>l.id===(n===7?'recon':'magic_workshop')).occupants=f.players.slice(0,n).map(p=>p.id); for(const p of f.players.slice(0,n)){p.totalPower=28;
 p.attackAreaCardIds=Array.from({length:12},(_,i)=>{const instanceId=p.id+'fan-'+i;f.cards.push({...f.cards[0],instanceId,power:5,currentPower:[12,3,5,6,5,0][i%6],visibility:i===3?'暗置':'公开'});return instanceId});}return f
}
function original(`)
}}]});
await s.listen();
const b=await chromium.launch();
try{const p=await b.newPage();const errors=[];p.on('pageerror',e=>errors.push(e.message.slice(0,150)));
await p.goto(s.resolvedUrls.local[0]+'?prototype=f04-live',{waitUntil:'domcontentloaded'});
const fan=p.locator('.v3-public-cards').first();await fan.waitFor({timeout:22000});
for(const n of [1,7]){
if(n===7){await p.evaluate(()=>location.hash='7');await p.reload({waitUntil:'domcontentloaded'});await fan.waitFor()}
for(const width of [1440,1280,1920]){
await p.setViewportSize({width,height:Math.round(width*9/16)});await p.waitForTimeout(450);
await fan.locator('.v3-mini-pub-card').nth(2).hover();
await p.waitForTimeout(200);
console.log(n,width,await fan.evaluate(el=>{
const cs=[...el.children],rects=cs.map(c=>c.getBoundingClientRect());
cs[3].classList.add('is-response-source-pulse');
const r=rects[3],hit=cs[3].contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
cs[3].classList.remove('is-response-source-pulse');
const stage=el.closest('.v3-residents-stage'),seat=el.closest('.v3-medallion-unit');
for(const unit of stage.querySelectorAll('.v3-medallion-unit')){
if(unit.scrollWidth>unit.clientWidth+1||stage.scrollWidth>stage.clientWidth+1) throw Error('horizontal overflow');
const ps=[...unit.querySelectorAll('.v3-attack-power')].map(c=>c.getBoundingClientRect());
if(ps.some((r,i)=>ps.slice(i+1).some(q=>r.y===q.y&&q.x<r.right))) throw Error('pip overlap '+JSON.stringify(ps.map(p=>[p.left,p.right,p.y])));
}
if(stage.scrollHeight>stage.clientHeight+1) throw Error('vertical overflow '+stage.scrollHeight+'/'+stage.clientHeight);if(!hit) throw Error('response occluded');
for(const c of stage.querySelectorAll('.v3-mini-pub-card')){
 c.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
 const box=c.getBoundingClientRect();
 if(!c.contains(document.elementFromPoint(box.x+6,box.y+8)))throw Error('card covered '+c.dataset.cardId);
}
stage.scrollTop=0;
return [stage.clientWidth,stage.scrollWidth,stage.clientHeight,stage.scrollHeight,seat.clientWidth,seat.scrollWidth,cs.length,new Set(rects.map(r=>r.y)).size,rects[1].x-rects[0].x,hit]}));
await p.mouse.move(1,1);
await p.locator('.v3-residents-stage:has(.v3-public-cards)').first().screenshot({path:out+'compact-'+n+'-'+width+'.png',timeout:3000})
{
await fan.locator('.v3-mini-pub-card').first().focus();
if(!await fan.locator('.v3-mini-pub-card').first().evaluate(el=>el === document.activeElement))throw Error('No keyboard focus');
await p.locator('.v3-medallion-unit:has(.v3-public-cards) .v3-medallion-core-btn').first().click({timeout:2500});
const panel=p.locator('.table-inspect-fan');
if(await panel.locator('.table-inspect-back').count()!==1)throw Error('hidden back');
await panel.screenshot({path:out+'inspect-'+n+'-'+width+'.png',timeout:3000});
await p.keyboard.press('Escape');
await panel.waitFor({state:'hidden',timeout:2500});
if(errors.length)throw Error(errors.join(';'));
await p.getByRole('slider').first().focus();
await p.keyboard.press('ArrowRight');
}
}}}finally{await b.close();await s.close()}
