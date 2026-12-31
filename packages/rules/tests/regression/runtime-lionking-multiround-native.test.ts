import {expect,it} from 'vitest';
import {createPostOpeningSession,dispatch,humans,playPair} from '../acceptance/seven-roster-test-helpers';
import {initializeActionTurns} from '../../src/ability/interpreter';
import {getEventPrintedReward} from '../../src/ability/event-printed-reward';
import {readPhysicalEventDeck,writePhysicalEventDeck} from '../../src/ability/borrowed-event-identity';
import {situationById} from '../../src/core/match-situations';
import {restoreMatchSession} from '../../src/match-session';
const auth={persistenceSecret:'lionking-multiround-real',persistenceScope:'lionking-multiround-real'};
function create(){return createPostOpeningSession({...auth,seed:303,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
 startingMasterIds:['master.shinji','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
 startingServantIds:['servant.lionking','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});}
type Room=ReturnType<typeof create>;
function clear(r:Room){for(let i=0;i<24;i++){
 const rt=r.state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];
 if(d){dispatch(r,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});continue;}
 if(w){dispatch(r,w.controllerId,{type:'decline_this_window',windowId:w.id});continue;}
 return;
 }throw Error('pending interactions');}
function fixedFieldValue(r:Room){const s=r.state,pack=s.abilityRuntime!.pack;
 const fields=s.eventPlacements.filter(e=>e.locationId==='miyama_town'&&!pack.eventCatalog?.[e.eventCardId]?.returnsToEventDeck);expect(fields.length).toBeGreaterThan(0);
 return fields.reduce((n,e)=>{const v=getEventPrintedReward(pack,e.eventCardId);expect(v.kind).toBe('fixed');return n+(v.kind==='fixed'?v.value:0);},0);
}
function settleWin(r:Room){const s=r.state,[p1,p2]=s.players,round=s.round.roundNumber,expected=fixedFieldValue(r);
 // A bounded later phase uses actual events drawn by startRound, existing native physical cards, and real paid commands.
 s.round.activePhase='action';s.round.prioritySeat=p1!.seat;for(const p of s.players)p.locationId=p.id===p1!.id||p.id===p2!.id?'miyama_town':'magic_workshop';
 p1!.mana=20;initializeActionTurns(s);dispatch(r,p1!.id,{type:'skip_normal_move'});
 const np=s.cards.find(c=>c.ownerPlayerId===p1!.id&&c.definitionId==='servant.lionking.skill.sc-lionking-3')!;
 expect(np.zone).toBe('skill');playPair(r,p1!.id,np.instanceId);clear(r);
 expect(s.abilityRuntime!.cardState[np.instanceId]).toMatchObject({active:true,faceDown:false,playedRound:round});
 s.round.activePhase='battle';(r as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 for(let i=0;i<24&&!r.projectToClientState(p1!.id).outcome&&s.round.activePhase!=='round_end';i++){
  clear(r);r.advanceToNextDecision();
 }
 const rec=s.abilityRuntime!.events.find(e=>e.type==='lionking_removed_event_vp_updated'&&e.playerId===p1!.id&&e.roundNumber===round);
 expect(rec).toBeDefined();expect(Number(rec!.details!.added)).toBe(expected);
 return Number(rec!.details!.after);
}
function next(r:Room,need:number,exact=true){const s=r.state,pack=s.abilityRuntime!.pack;
 expect(s.round.activePhase).toBe('round_end');
 // Reorder only actual remaining ordinary cards; don't create/alter any event or printed value.
 const events=readPhysicalEventDeck(s),choices=events.map((e,index)=>({e,index,reward:getEventPrintedReward(pack,e.eventCardId)})).filter(x=>x.reward.kind==='fixed'&&x.reward.value>0&&x.reward.value<=need&&!pack.eventCatalog?.[x.e.eventCardId]?.returnsToEventDeck&&!pack.eventCatalog?.[x.e.eventCardId]?.forbiddenAttributes?.includes('宝具')).sort((a,b)=>(b.reward.kind==='fixed'?b.reward.value:0)-(a.reward.kind==='fixed'?a.reward.value:0));
 expect(choices.length,`actual remaining event deck for ${need}`).toBeGreaterThan(0);const pick=choices[0]!;writePhysicalEventDeck(s,[pick.e,...events.filter((_,i)=>i!==pick.index)]);
 const sits=s.situationDeck!,at=sits.findIndex(id=>{const d=situationById.get(id);return d&&!d.isClimax&&(!exact||!d.extraEvents?.some(e=>e.locationId==='miyama_town'))&&!d.closedLocations?.includes('miyama_town')&&!d.forbidAttributes?.includes('宝具');});
 expect(at).toBeGreaterThanOrEqual(0);s.situationDeck=[sits[at]!,...sits.filter((_,i)=>i!==at)];
 expect((r as unknown as {startNextRound():boolean}).startNextRound()).toBe(true);
 for(let i=0;i<16&&s.round.activePhase==='round_start';i++){clear(r);r.advanceToNextDecision();}clear(r);
 expect(s.round.activePhase).toBe('preparation');
 expect(s.eventPlacements.some(e=>e.eventCardId===pick.e.eventCardId&&e.locationId==='miyama_town')).toBe(true);
}
it('real native repeated Rhongomyniad wins total exactly 12 without victory, then the next actual removal establishes immediate unstoppable terminal',()=>{
 let r=create(),total=settleWin(r);expect(total).toBeGreaterThan(0);expect(total).toBeLessThan(12);
 for(let i=0;i<6&&total<12;i++){next(r,12-total);total=settleWin(r);expect(total).toBeLessThanOrEqual(12);expect(r.projectToClientState('p1').outcome).toBeUndefined();}
 expect(total).toBe(12);
 for(const view of [r.getPlayerView('p1'),r.getPlayerView('p2'),r.getPlayerView(undefined)]) expect(view.players.find(p=>p.id==='p1')?.tokens?.find(t=>t.id==='lionking_removed_event_vp')?.stacks).toBe(12);
 r=restoreMatchSession(r.serializeSession(),auth);expect(r.projectToClientState('p1').outcome).toBeUndefined();
 next(r,4,false);total=settleWin(r);expect(total).toBeGreaterThan(12);
 expect(r.projectToClientState('p1').outcome).toMatchObject({kind:'winner',winnerPlayerId:'p1',reason:'lionking_rhongomyniad'});
 expect(r.projectToClientState('p1').stopReason).toBe('match_complete');
 for(const view of [r.getPlayerView('p1'),r.getPlayerView('p2'),r.getPlayerView(undefined)]) expect(view.players.find(p=>p.id==='p1')?.tokens?.find(t=>t.id==='lionking_removed_event_vp')?.stacks).toBe(total);
 const events=r.state.abilityRuntime!.events.length;r.advanceToNextDecision();expect(r.state.abilityRuntime!.events).toHaveLength(events);
 const restored=restoreMatchSession(r.serializeSession(),auth);expect(restored.projectToClientState('p1').outcome).toMatchObject({reason:'lionking_rhongomyniad',winnerPlayerId:'p1'});
 const terminal=restored.state.modeState!.lionkingRhongomyniadVictory as {resultId:string};terminal.resultId='battle-phase:1:battle:miyama_town:999:result';expect(()=>restoreMatchSession(restored.serializeSession(),auth)).toThrow();
});