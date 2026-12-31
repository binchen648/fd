import { expect,it } from 'vitest';
import { advanceAbilityPhase } from '../../src/index';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { listEventRuleCandidates,moveEventRuleCandidates } from '../../src/ability/event-rule';
import { MERGED_VORTEX,VORTEX_ENTRY_POWER } from '../../src/ability/event-movement-effects';
import { roundTotalPowerAdjustment } from '../../src/ability/outer-god-life';
import { automaticReceipt,projectAutomaticFacts,projectHistoricalPublicAutomaticFacts } from '../../src/projection/automatic-settlement';
import { finishOpening,dispatch } from '../acceptance/seven-roster-test-helpers';
const auth={persistenceSecret:'journal-history-audit',persistenceScope:'journal-history-audit'};
const viewers=['p1','p2','spectator:history-audit'];
type Room=ReturnType<typeof createMatchSession>;
function read(room:Room,viewer:string){
 return room.projectToClientState(viewer).logs.flatMap(l=>Array.isArray(l.payload?.automaticFacts)?l.payload.automaticFacts:[])
  .filter(f=>f.source?.abilityId===VORTEX_ENTRY_POWER);
}
it('retains the exact public Vortex +1 receipt after 84 genuine UI actions and signed reconnect, without a second source or private command',()=>{
 // Exact previous reference-roster shuffle at seed 20260907, frozen in its resulting seat order.
 const m=createMatchSession({...auth,seed:20260907,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
  startingMasterIds:['master.irisviel','master.olga-marie','master.gatou','master.shinji','master.maiya','master.kiritsugu','master.kayneth'],
  startingServantIds:['servant.artoriac','servant.achilles','servant.ereshkigal','servant.drake','servant.tomoe','servant.kintoki','servant.artoria-alt']});
 finishOpening(m);
 const s=m.state;advanceAbilityPhase(s,'action');s.round.prioritySeat=1;s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const p of s.players){p.locationId=p.id==='p1'?'miyama_town':p.id==='p2'?'shinto':'magic_workshop';p.mana=12;}
 const pack=s.abilityRuntime!.pack;s.eventDeck.unshift(MERGED_VORTEX);
 const entry=listEventRuleCandidates(s,pack,['event_deck']).find(e=>e.eventCardId===MERGED_VORTEX)!;
 moveEventRuleCandidates(s,pack,[entry.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 // Real safe undo produces its own server cancellation, never an invented history id.
 dispatch(m,'p1',{type:'skip_normal_move'});dispatch(m,'p1',{type:'undo_last_action'});
 const cancelled=m.logs.findLast(l=>l.type==='action_undone')!.payload!.cancelledLogIds as string[];
 expect(cancelled.length).toBeGreaterThan(0);
 dispatch(m,'p1',{type:'normal_move',locationId:'shinto'});expect(roundTotalPowerAdjustment(m.state,'p1')).toBe(1);
 const native=m.logs.find(l=>Array.isArray(l.payload?.automaticReceipts)&&l.payload.automaticReceipts.some(f=>f.source?.abilityId===VORTEX_ENTRY_POWER))!;
 expect(native.type).toBe('dispatch_ok');expect(native.round).toBe(m.state.round.roundNumber);
 const original=read(m,'p1')[0]!;expect(original).toMatchObject({id:native.id+':auto:0',audience:'public',playerId:'p1',change:{kind:'resource',resource:'power',before:0,after:1,delta:1}});
 for(const viewer of viewers)expect(read(m,viewer)).toEqual([original]);
 expect(native.payload?.tableJournal).toEqual([{kind:'move',actor:'p1',locations:['shinto']}]);
 const stage=m.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown===true)!;
 expect(stage).toBeDefined();const before=m.logs.length;
 for(let i=0;i<42;i++){
  dispatch(m,'p1',stage);dispatch(m,'p1',{type:'cancel_staged_attack'});
 }
 expect(m.logs.length-before).toBeGreaterThanOrEqual(84);expect(m.state.round.roundNumber).toBe(native.round);expect(roundTotalPowerAdjustment(m.state,'p1')).toBe(1);
 expect(m.logs.find(l=>l.id===native.id)).toEqual(native);
 const restored=restoreMatchSession(m.serializeSession(),auth);
 for(const room of [m,restored])for(const viewer of viewers){
  const projection=room.projectToClientState(viewer),historical=projection.logs.find(l=>l.id===native.id);
  expect(historical?.payload).toEqual({tableJournal:native.payload?.tableJournal,automaticFacts:[original]});
  expect(read(room,viewer)).toEqual([original]);expect(projection.logs.filter(l=>l.id===native.id)).toHaveLength(1);
  expect(projection.logs.some(l=>cancelled.includes(l.id))).toBe(false);
  if(stage.type==='stage_attack_card'){
   expect(JSON.stringify(historical)).not.toContain(stage.cardInstanceId);
   if(viewer!=='p1')expect(JSON.stringify(projection.logs)).not.toContain(stage.cardInstanceId);
  }
  if(room===restored)expect(projection.recentVisualEvents).toEqual([]);
 }
 // Isolate the existing two-round history cutoff via the normal shared phase
 // transition (no generated receipts or fabricated log indices).
 advanceAbilityPhase(restored.state,'action',native.round+2);
 for(const viewer of viewers)expect(read(restored,viewer)).toEqual([original]);
 advanceAbilityPhase(restored.state,'action',native.round+3);
 for(const viewer of viewers)expect(read(restored,viewer)).toEqual([]);
},60000);
it('history read admits only existing authorized public facts and keeps their original indexes, never private or malformed receipts',()=>{
 const privateReceipt=automaticReceipt('action',{kind:'ability',id:'private-source'},'p1',{kind:'resource',resource:'mana',before:1,after:2,delta:1},'p1');
 const a=automaticReceipt('action',{kind:'rule',id:'public-a'},'p1',{kind:'resource',resource:'power',before:0,after:1,delta:1});
 const bad=automaticReceipt('action',{kind:'rule',id:'invalid'},'p2',{kind:'resource',resource:'vp',before:3,after:3,delta:1});
 const b=automaticReceipt('battle',{kind:'rule',id:'public-b'},'p2',{kind:'cleanup',count:1});
 const entries=[privateReceipt,a,bad,b];const own=projectAutomaticFacts(entries,'p1','log:7')!;expect(own.map(f=>f.id)).toEqual(['log:7:auto:0','log:7:auto:1','log:7:auto:3']);
 for(const viewer of viewers){
  const rows=projectHistoricalPublicAutomaticFacts(entries,viewer,'log:7');
  expect(rows).toEqual(own.filter(f=>f.audience==='public'));expect(rows.map(f=>f.id)).toEqual(['log:7:auto:1','log:7:auto:3']);
  expect(JSON.stringify(rows)).not.toContain('private-source');
  expect(projectHistoricalPublicAutomaticFacts([privateReceipt,bad],viewer,'log:8')).toEqual([]);
 }
});
