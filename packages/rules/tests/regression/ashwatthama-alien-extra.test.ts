import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,isDeferredAbilityRuntimeProvenanceValidForRestore} from '../../src/ability/interpreter';
import {ALIEN_CLIMAX_IDS} from '../../src/core/alien-climax-ids';
import {ASHWATTHAMA_S2,ASHWATTHAMA_TIME_ABILITY,ASHWATTHAMA_EXTRA_SITUATION_TARGET,ashwatthamaDiscardSituationCandidates} from '../../src/ability/ashwatthama-abilities';
import {WHITEOUT_RESPONSE,eventAffectsPlayer} from '../../src/ability/alien-blank-earth';
import {isLostbeltEventId,LOSTBELT_EVENT_IDS} from '../../src/core/alien-lostbelt-event-pile';
import {PRE_DRAW_EXPANSION} from '../../src/ability/lostbelt-predraw-expansion';
import {finishOpening,humans,dispatch,playPair,activate,choose} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'ashwatthama-alien-additional',persistenceScope:'ashwatthama-alien-additional'};
type Session=ReturnType<typeof createMatchSession>;
function finishRoundStart(room:Session){
 for(let i=0;i<80;i++){
  const r=room.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
  if(d){expect(d.target.id).not.toBe(ASHWATTHAMA_EXTRA_SITUATION_TARGET);choose(room,d.controllerId,d.target.id===PRE_DRAW_EXPANSION?['skip']:d.candidates.slice(0,d.min));}
  else if(w)dispatch(room,w.controllerId,{type:'decline_this_window',windowId:w.id});
  else return;
 }
 throw new Error('round opening did not finish');
}
function begin(room:Session,round:number){
 const s=room.state;delete s.modeState!.roundOpening;
 (room as unknown as {startRound(round:number,state:unknown,seat:number):void}).startRound(round,s,1);
}
function cleanup(room:Session){(room as unknown as {discardRoundSituationAndEvents():void}).discardRoundSituationAndEvents();}
function settleActualCutoffAndAdvance(room:Session,round:number,remaining:number){
 const s=room.state;
 // Bound scoring inputs, never manufacture elimination statuses or receipts.
 for(const [index,player] of s.players.entries())if(player.status==='active')player.vp=40-index*5;
 s.round.activePhase='battle';
 const native=room as unknown as {finishBattleRound():void;finalizeStandardRoundEnd():void;startNextRound():boolean};
 for(let i=0;i<12&&room.state.round.activePhase!=='round_end';i++){native.finishBattleRound();finishRoundStart(room);}
 expect(room.state.round.activePhase).toBe('round_end');native.finalizeStandardRoundEnd();
 const rt=room.state.abilityRuntime!;
 expect(room.state.players.filter(p=>p.status==='active').map(p=>p.id),JSON.stringify({pending:rt.pendingDecision?.target.id,windows:rt.responseWindows.length,host:rt.hostRequests.length,post:rt.pendingPostBattleEvents?.length,round:room.state.round.roundNumber,vps:room.state.players.map(p=>p.vp)})).toEqual(['p1','p2','p3','p4'].slice(0,remaining));
 expect(native.startNextRound()).toBe(true);
}
function actualAlienClimaxRoom():Session{
 const room=createMatchSession({...auth,seed:31,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.olga-marie','master.peperoncino','master.waver','master.kayneth','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.shakespeare','servant.ashwatthama','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(room);finishRoundStart(room);cleanup(room);begin(room,8);finishRoundStart(room);
 const s=room.state;advanceAbilityPhase(s,'action',8);s.round.prioritySeat=1;s.players[0]!.locationId='miyama_town';
 const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 activate(room,'p1',source.instanceId,'sc-shakespeare-2.role-reversal');finishRoundStart(room);
 settleActualCutoffAndAdvance(room,8,4);finishRoundStart(room);
 expect(room.state.players[0]!.masterCardId).toBe('master.u-olga-marie');
 expect(room.state.currentSituationCardId).toBe(ALIEN_CLIMAX_IDS[0]);
 expect(room.state.situationDeck?.slice(-3)).toEqual([...ALIEN_CLIMAX_IDS]);
 expect(room.state.lostbeltEventPile?.drawn).toEqual([]);
 const physical=room.state.lostbeltEventPile!.remaining;expect(new Set(physical)).toEqual(new Set(LOSTBELT_EVENT_IDS));
 physical.sort((a,b)=>LOSTBELT_EVENT_IDS.indexOf(a as typeof LOSTBELT_EVENT_IDS[number])-LOSTBELT_EVENT_IDS.indexOf(b as typeof LOSTBELT_EVENT_IDS[number]));
 return room;
}
function nativeTimeTurn(room:Session,round:number){
 const s=room.state;advanceAbilityPhase(s,'action',round);s.round.prioritySeat=s.players[1]!.seat;
 for(const p of s.players){p.mana=p.id==='p2'?12:2;p.locationId=p.id==='p2'?'miyama_town':'magic_workshop';}
 initializeActionTurns(s);dispatch(room,'p2',{type:'skip_normal_move'});
 const source='p2-'+ASHWATTHAMA_S2;playPair(room,'p2',source);finishRoundStart(room);
 activate(room,'p2',source,ASHWATTHAMA_TIME_ABILITY);finishRoundStart(room);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='ashwatthama_phase_committed'&&e.roundNumber===round&&e.sourceCardId===source)).toHaveLength(1);
}
function signed(room:Session){return restoreMatchSession(room.serializeSession(),auth);}

it('native R9→R10 extra Whiteout and R10→R11 extra Lostbelt share the baseline while preserving independent slots and signed opening',()=>{
 let room=actualAlienClimaxRoom();
 nativeTimeTurn(room,9);settleActualCutoffAndAdvance(room,9,3);
 let s=room.state,d=s.abilityRuntime!.pendingDecision!;
 expect(d.target.id).toBe(ASHWATTHAMA_EXTRA_SITUATION_TARGET);expect(d.candidates).toContain(ALIEN_CLIMAX_IDS[0]);expect(d.candidates).not.toContain(ALIEN_CLIMAX_IDS[1]);expect(d.candidates).not.toContain(ALIEN_CLIMAX_IDS[2]);
 room=signed(room);s=room.state;choose(room,'p2',[ALIEN_CLIMAX_IDS[0]]);
 if(s.abilityRuntime!.pendingDecision?.target.id===PRE_DRAW_EXPANSION)choose(room,s.abilityRuntime!.pendingDecision!.controllerId,['skip']);
 const w=s.abilityRuntime!.responseWindows.find(x=>x.opens===WHITEOUT_RESPONSE)!;
 expect(w).toBeDefined();expect(w.controllerId).toBe('p1');
 room=signed(room);s=room.state;const retained=s.abilityRuntime!.responseWindows.find(x=>x.id===w.id)!;
 expect(retained).toBeDefined();const placement=s.eventPlacements.find(e=>e.ruleInstanceId===retained.event.sourceCardId)!;
 expect(eventAffectsPlayer(s,placement,'p2')).toBe(false);expect(eventAffectsPlayer(s,placement,'p1')).toBe(true);
 dispatch(room,'p1',{type:'resolve_response',windowId:retained.id,cardInstanceId:retained.choices[0]!.cardInstanceId,abilityId:retained.choices[0]!.abilityId});
 expect(eventAffectsPlayer(s,placement,'p1')).toBe(false);finishRoundStart(room);
 expect(s.eventPlacements.filter(e=>isLostbeltEventId(e.eventCardId))).toHaveLength(3);
 expect(s.eventPlacements.filter(e=>!isLostbeltEventId(e.eventCardId))).toHaveLength(1);
 expect(s.extraActiveSituationCardIds).toEqual([ALIEN_CLIMAX_IDS[0]]);
 room=signed(room);nativeTimeTurn(room,10);settleActualCutoffAndAdvance(room,10,2);s=room.state;d=s.abilityRuntime!.pendingDecision!;
 expect(d.target.id).toBe(ASHWATTHAMA_EXTRA_SITUATION_TARGET);expect(d.candidates).toContain(ALIEN_CLIMAX_IDS[1]);expect(d.candidates).not.toContain(ALIEN_CLIMAX_IDS[0]);expect(d.candidates).not.toContain(ALIEN_CLIMAX_IDS[2]);
 expect(s.lostbeltEventPile?.drawn.length).toBe(3);
 room=signed(room);choose(room,'p2',[ALIEN_CLIMAX_IDS[1]]);s=room.state;
 const expansion=s.abilityRuntime!.pendingDecision!;expect(expansion.target.id).toBe(PRE_DRAW_EXPANSION);expect(expansion.controllerId).toBe('p2');
 room=signed(room);choose(room,'p2',['skip']);finishRoundStart(room);s=room.state;
 expect(s.lostbeltEventPile?.drawn.length).toBe(7);expect(s.eventPlacements.filter(e=>isLostbeltEventId(e.eventCardId))).toHaveLength(4);
 expect(s.extraActiveSituationCardIds).toEqual([ALIEN_CLIMAX_IDS[1]]);
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(true);room=signed(room);expect(room.state.extraActiveSituationCardIds).toEqual([ALIEN_CLIMAX_IDS[1]]);
},60000);

it('retained climax schedule references never make a future or burned card a discard candidate',()=>{
 const room=actualAlienClimaxRoom();cleanup(room);begin(room,10);finishRoundStart(room);
 const s=room.state;expect(ashwatthamaDiscardSituationCandidates(s)).toContain(ALIEN_CLIMAX_IDS[0]);
 const forged=structuredClone(s);forged.situationDiscardPile!.push(ALIEN_CLIMAX_IDS[1],ALIEN_CLIMAX_IDS[2]);
 expect(ashwatthamaDiscardSituationCandidates(forged)).not.toContain(ALIEN_CLIMAX_IDS[1]);expect(ashwatthamaDiscardSituationCandidates(forged)).not.toContain(ALIEN_CLIMAX_IDS[2]);
 forged.burnedSituationCardIds!.push(ALIEN_CLIMAX_IDS[0]);expect(ashwatthamaDiscardSituationCandidates(forged)).not.toContain(ALIEN_CLIMAX_IDS[0]);
},40000);
it('ordinary past climax uses the same schedule-reference rule without changing the actual ordinary deck',()=>{
 const room=createMatchSession({...auth,seed:31,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.shinji','master.peperoncino','master.waver','master.kayneth','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.shakespeare','servant.ashwatthama','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(room);finishRoundStart(room);cleanup(room);begin(room,9);finishRoundStart(room);
 const past=room.state.currentSituationCardId!;expect(past).toBe('situation.fate_night');cleanup(room);begin(room,10);finishRoundStart(room);
 const s=room.state;expect(s.situationDeck?.slice(-3)).toEqual(['situation.fate_night','situation.gate_of_hell','situation.heavens_cup']);
 expect(ashwatthamaDiscardSituationCandidates(s)).toContain(past);
 const forged=structuredClone(s);forged.situationDiscardPile!.push('situation.gate_of_hell','situation.heavens_cup');
 expect(ashwatthamaDiscardSituationCandidates(forged)).not.toContain('situation.gate_of_hell');
 expect(ashwatthamaDiscardSituationCandidates(forged)).not.toContain('situation.heavens_cup');
},40000);