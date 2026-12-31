import {expect,it} from 'vitest';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {listEventRuleCandidates,moveEventRuleCandidates} from '../../src/ability/event-rule';
import {buildAshwatthamaCurseDecision,validAshwatthamaCurseDecision,ASHWATTHAMA_S1,ASHWATTHAMA_CURSE_ABILITY,ASHWATTHAMA_CURSE_TARGET} from '../../src/ability/ashwatthama-abilities';
import {dispatch,finishOpening,humans,playPair,activate,choose} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'ashwatthama-history-authority-test',persistenceScope:'ashwatthama-history-authority-test'};
function table(){
 const m=createMatchSession({...auth,seed:20261230,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.shinji','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.waver'],
  startingServantIds:['servant.ashwatthama','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
 finishOpening(m);const s=m.state;
 for(const p of s.players){p.locationId=p.id==='p1'?'miyama_town':'recon';p.mana=16;p.vp=10;}
 s.eventPlacements=[];s.currentSituationModifiers=[];Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[]});
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
 const a=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===ASHWATTHAMA_S1)!;
 dispatch(m,'p1',{type:'skip_normal_move'});playPair(m,'p1',a.instanceId);
 expect(s.cards.find(c=>c.instanceId===a.instanceId)?.zone).toBe('attack_area');
 expect(s.abilityRuntime!.attackPlayFacts?.some(row=>row.instanceId===a.instanceId&&row.playerId==='p1')).toBe(true);
 return {m,s,a};
}
it('cannot create a mandatory victory charge for a genuinely played active S1 before any actual victory',()=>{
 const {m,s,a}=table();
 advanceAbilityPhase(s,'battle',s.round.roundNumber);
 expect(s.battleResults).toHaveLength(0);
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 const forged=buildAshwatthamaCurseDecision({sourceCardId:a.instanceId,abilityId:ASHWATTHAMA_CURSE_ABILITY,controllerId:'p1',variables:{},selections:{}},'forged-ashwatthama-curse');
 expect(validAshwatthamaCurseDecision(s,forged)).toBe(false);
 s.abilityRuntime!.pendingDecision=forged;
 // A wholly authenticated server save cannot turn an invented continuation
 // into real game history; this is deliberately not a real victory receipt.
 expect(()=>restoreMatchSession(m.serializeSession(),auth)).toThrow();
},15000);

it('real Alice + Ashwatthama wins two contested fields and pays exactly once per distinct result, including signed pending restore',()=>{
 let m=createMatchSession({...auth,seed:20261230,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
   startingMasterIds:['master.alice','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.waver'],
   startingServantIds:['servant.ashwatthama','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
 finishOpening(m);let s=m.state;
 s.round.activePhase='advance';
 for(const p of s.players){delete p.locationId;p.mana=16;p.vp=p.id==='p1'?20:10;}
 const old=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_battlefield']);
 if(old.length)moveEventRuleCandidates(s,s.abilityRuntime!.pack,old.map(e=>e.token),'event_discard');
 s.currentSituationModifiers=[];Object.assign(s.modeState!,{terrainAssignments:{},closedLocations:[],cardPlayForbids:[]});
 s.round.prioritySeat=s.players[0]!.seat;expect(m.dispatchPlayerCommand('p1',{type:'deploy_player',locationId:'miyama_town'}).ok).toBe(true);
 const alice=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.alice.skill.s1')!;
 s.round.prioritySeat=s.players[0]!.seat;activate(m,'p1',alice.instanceId,'alice.s1.deploy');choose(m,'p1',['shinto']);
 for(const [id,locationId] of [['p2','miyama_town'],['p3','shinto']] as const){
   s.round.prioritySeat=s.players.find(p=>p.id===id)!.seat;expect(m.dispatchPlayerCommand(id,{type:'deploy_player',locationId}).ok).toBe(true);
 }
 for(const p of s.players.slice(3))p.locationId='recon';
 advanceAbilityPhase(s,'action',s.round.roundNumber);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
 const a=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===ASHWATTHAMA_S1)!;
 dispatch(m,'p1',{type:'skip_normal_move'});playPair(m,'p1',a.instanceId);
 expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===a.instanceId&&f.playerId==='p1'&&!f.faceDown)).toBe(true);
 advanceAbilityPhase(s,'battle',s.round.roundNumber);
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 const paidResults:string[]=[];
 for(let i=0;i<25&&s.round.activePhase==='battle';i++){
   const r=s.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
   if(d){
     if(d.target.id===ASHWATTHAMA_CURSE_TARGET){
       const id=d.context.event?.resultId;expect(id).toBeDefined();expect(paidResults).not.toContain(id);
       const trusted=r.trustedBattleResultSnapshots?.[id!];expect(trusted?.winners).toContain('p1');
       expect(trusted?.battleParticipantIds.length).toBeGreaterThanOrEqual(2);
       // Resume the actual pending win and exact shared cursor from the real signed save.
       m=restoreMatchSession(m.serializeSession(),auth);s=m.state;
       const live=m.getPlayerView('p1').pendingDecision!;expect(live.candidates).toContain('pay_vp');
       choose(m,'p1',['pay_vp']);paidResults.push(id!);
       const receipts=s.abilityRuntime!.events.filter(e=>e.type==='victory_points_committed'&&e.abilityId===ASHWATTHAMA_CURSE_ABILITY&&e.resultId===id);
       expect(receipts).toHaveLength(1);expect(receipts[0]?.delta).toBe(-1);
     }else choose(m,d.controllerId,d.candidates.slice(0,d.min));
   }else if(w)dispatch(m,w.controllerId,{type:'decline_this_window',windowId:w.id});
   else m.advanceToNextDecision();
 }
 expect(paidResults,JSON.stringify({battleHistory:m.battleHistory,round:s.round,results:s.abilityRuntime!.trustedBattleResultSnapshots,remaining:s.abilityRuntime!.pendingPostBattleEvents,decision:s.abilityRuntime!.pendingDecision?.target})).toHaveLength(2);expect(new Set(paidResults).size).toBe(2);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='victory_points_committed'&&e.abilityId===ASHWATTHAMA_CURSE_ABILITY)).toHaveLength(2);
},20000);