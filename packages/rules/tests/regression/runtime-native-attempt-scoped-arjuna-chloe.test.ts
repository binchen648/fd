import { describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import type { AbilityCommand } from '../../src/ability/types';
import { ARJUNA_PROPHECY_ABILITY, ARJUNA_PROPHECY_DEFEAT_EVENT, ARJUNA_PROPHECY_WINDOW, arjunaProphecyArmedKey, isArjunaProphecyArmed, validArjunaAttemptMarkersForRestore } from '../../src/ability/arjuna-abilities';
import { CHLOE_CRANE_WING_ABILITY, CHLOE_CRANE_WING_SCHEDULED_EVENT, chloeCraneWingPlayedAtBattlefieldKey, chloeCraneWingDueKey, validChloeAttemptMarkersForRestore } from '../../src/ability/chloe-abilities';
import { nativeRoundAttempt, nativeRoundAttemptMarker } from '../../src/ability/round-attempt-event';
import { hasEffectDefeat } from '../../src/ability/effect-defeat';
import { unmodifiedPrintedAttackRank } from '../../src/ability/interpreter';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';

const auth={persistenceSecret:'attempt-scoped-role-markers',persistenceScope:'attempt-scoped-role-markers'};
type Role='arjuna'|'chloe';
type Variant='closed'|'replay'|'redeclare'|'workshop'|'battlefield'|'scheduled';
const ARJUNA_S2='servant.arjuna.skill.sc-arjuna-2',CHLOE_S3='servant.chloe.skill.sc-chloe-3';
const NURSERY='servant.nursery.skill.sc-nursery-1',P3='servant.artoria-alt.skill.sc-artoria-alt-1';
type Room=ReturnType<typeof createMatchSession>;

function setup(role:Role,moon=false):Room{
 return role==='arjuna'
  ? createMatchSession({...auth,seed:73,preserveRosterOrder:true,randomizeInitialSeats:false,
      humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],startingBonusManaByPlayerId:{p1:18,p2:14,p3:14},
      startingMasterIds:['master.kirei','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:['servant.arjuna','servant.nursery','servant.artoria-alt','servant.drake','servant.ereshkigal','servant.tomoe','servant.kintoki']})
  : moon?createMatchSession({...auth,seed:73,preserveRosterOrder:true,randomizeInitialSeats:false,
      humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],startingBonusManaByPlayerId:{p1:18,p2:14,p3:14,p7:14},
      startingMasterIds:['master.kirei','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:['servant.chloe','servant.nursery','servant.artoria-alt','servant.drake','servant.ereshkigal','servant.tomoe','servant.bb']})
    : createMatchSession({...auth,seed:73,preserveRosterOrder:true,randomizeInitialSeats:false,
      humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],startingBonusManaByPlayerId:{p1:18,p2:14,p3:14},
      startingMasterIds:['master.kirei','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:['servant.chloe','servant.nursery','servant.artoria-alt','servant.drake','servant.ereshkigal','servant.tomoe','servant.kintoki']});
}

function rejectForgedAttemptMarker(room:Room,base:string,wrongActor=false){
 const r=room.state.abilityRuntime!,key=nativeRoundAttemptMarker(room.state,base);
 expect(r.abilityUsage[key]).toBe(1);
 expect(validArjunaAttemptMarkersForRestore(room.state)&&validChloeAttemptMarkersForRestore(room.state)).toBe(true);
 // Authentic state with exactly one marker changed; restore must reject even
 // though the signature is valid and the real physical play is unchanged.
 delete r.abilityUsage[key];
 const bad=wrongActor?key.replace(/:p1:nursery-attempt:/,':p2:nursery-attempt:'):key.replace(/:1$/,':2');
 expect(bad).not.toBe(key);
 r.abilityUsage[bad]=1;
 try{expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();}
 finally{delete r.abilityUsage[bad];r.abilityUsage[key]=1;}
}

function run(role:Role,variant:Variant,forge:false|true|'actor'|'group'=false){
 let room=setup(role,forge==='group');finishOpeningSession(room);
 const preferred:Record<string,string>={p1:role==='arjuna'?ARJUNA_S2:CHLOE_S3,p2:NURSERY,p3:P3};
 if(forge==='group')preferred.p7='servant.bb.skill.sc-bb-3';
 const source=(id:string)=>room.state.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===preferred[id])?.instanceId;
 const srcId=source('p1')!;
 const base=role==='arjuna'?arjunaProphecyArmedKey(srcId,'p1'):chloeCraneWingPlayedAtBattlefieldKey(srcId,'p1');
 const send=(id:string,command:AbilityCommand)=>{
   const result=room.dispatchPlayerAction(id,command);
   expect(result.ok,JSON.stringify({id,command,rejection:result.rejection,phase:room.state.round})).toBe(true);return result;
 };
 const attempted=new Set<string>();
 let firstPlayed=false,declaredFirst=false,firstScheduled=false,restarted=false,secondPlayed=false,declaredAgain=false,done=false;
 let postMatchId:string|undefined;
 const oldWindowVariant=variant==='closed'||variant==='workshop';
 for(let step=0;step<260&&!done;step++){
   const s=room.state,r=s.abilityRuntime!,player=s.players.find(p=>p.id==='p1')!;
   const src=s.cards.find(c=>c.instanceId===srcId)!;
   if(!restarted&&!firstPlayed&&r.attackPlayFacts?.some(f=>f.instanceId===srcId&&!f.faceDown)){
     firstPlayed=true;expect(player.locationId).toBe('shinto');
   }
   if(!restarted&&r.events.some(e=>e.type==='round_restarted_from_preparation')){
     restarted=true;attempted.clear();expect(firstPlayed).toBe(true);
     expect(r.events.filter(e=>e.type==='round_restarted_from_preparation')).toEqual([
       expect.objectContaining({playerId:'p2',roundNumber:1,sourceCardId:source('p2')})]);
     expect(s.round).toMatchObject({roundNumber:1,activePhase:'preparation'});
     expect(r.attackPlayFacts).toEqual([]);expect(nativeRoundAttempt(s)).toBe(1);
     expect(src.zone).toBe('skill');expect(r.cardState[srcId]?.active).toBe(false);
     if(role==='arjuna')expect(declaredFirst).toBe(true);
     if(variant==='scheduled'){
       expect(firstScheduled).toBe(true);expect(r.abilityUsage[chloeCraneWingDueKey(srcId,'p1')]).toBe(2);
       expect(restoreMatchSession(room.serializeSession(),auth).state.abilityRuntime!.abilityUsage[chloeCraneWingDueKey(srcId,'p1')]).toBe(2);done=true;break;
     }
     // These two variants also exercise exact legacy signed state from the old
     // runtime: only the unsuffixed marker survives a real restart.
     if(oldWindowVariant)r.abilityUsage[base]=1;
     else expect(r.abilityUsage[base]).toBeUndefined();
     if(oldWindowVariant&&!forge)room=restoreMatchSession(room.serializeSession(),auth);
     if(role==='arjuna')expect(isArjunaProphecyArmed(room.state,srcId,'p1')).toBe(false);
     continue;
   }
   if(restarted&&!secondPlayed&&r.attackPlayFacts?.some(f=>f.instanceId===srcId&&!f.faceDown)){
     secondPlayed=true;
     if(role==='chloe')expect(player.locationId).toBe(variant==='workshop'?'magic_workshop':'shinto');
   }

   if(role==='arjuna'&&restarted&&postMatchId&&r.attackPlayFacts?.some(f=>f.instanceId===postMatchId&&!f.faceDown)){
     const w=r.responseWindows.find(w=>w.opens===ARJUNA_PROPHECY_WINDOW);
     expect(secondPlayed).toBe(variant!=='closed');
     if(variant==='redeclare'){
       expect(declaredAgain).toBe(true);expect(isArjunaProphecyArmed(s,srcId,'p1')).toBe(true);
       expect(w?.event.sourceCardId).toBe(postMatchId);expect(w?.controllerId).toBe('p1');
       const live=room.state.abilityRuntime!.responseWindows.find(w=>w.opens===ARJUNA_PROPHECY_WINDOW)!;
       send('p1',{type:'resolve_response',windowId:live.id,cardInstanceId:srcId,abilityId:ARJUNA_PROPHECY_ABILITY});
       expect(hasEffectDefeat(room.state,'p2')).toBe(true);
       expect(room.state.abilityRuntime!.events.filter(e=>e.type===ARJUNA_PROPHECY_DEFEAT_EVENT)).toHaveLength(1);
       expect(isArjunaProphecyArmed(room.state,srcId,'p1')).toBe(false);
     }else{
       expect(declaredAgain).toBe(false);expect(w).toBeUndefined();expect(hasEffectDefeat(s,'p2')).toBe(false);
       expect(isArjunaProphecyArmed(s,srcId,'p1')).toBe(false);
       if(variant==='closed')expect(src.zone).toBe('skill');
     }
     done=true;break;
   }

   const d=r.pendingDecision,w=r.responseWindows[0];
   if(d){send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});continue;}
   if(w){send(w.controllerId,{type:'decline_this_window',windowId:w.id});continue;}
   const id=s.players.find(p=>p.seat===s.round.prioritySeat)!.id;
   const actions=room.getPlayerView(id).legalActions;
   let command:AbilityCommand|undefined;
   if(s.round.activePhase==='advance'){
     const target=role==='chloe'&&restarted&&variant==='workshop'&&id==='p1'?'magic_workshop':id==='p4'||forge==='group'&&id==='p7'?'miyama_town':['p1','p2','p3'].includes(id)?'shinto':'recon';
     command=actions.find(a=>a.type==='deploy_player'&&a.locationId===target)??actions.find(a=>a.type==='deploy_player');
   }else if(s.round.activePhase==='action'){
     if(role==='arjuna'&&id==='p1'&&r.cardState[srcId]?.active&& ((!restarted&&!declaredFirst)||(restarted&&variant==='redeclare'&&!declaredAgain))){
       const use=actions.find(a=>a.type==='activate_ability'&&a.abilityId===ARJUNA_PROPHECY_ABILITY);
       if(use){send(id,use);if(restarted)declaredAgain=true;else declaredFirst=true;continue;}
     }
     if(role==='arjuna'&&restarted&&id==='p2'&&!postMatchId&&actions.some(a=>a.type==='skip_normal_move')){
       // Bound only current hand/deck order after authentic redeployment. The
       // matching face-up attack, declaration and defeat are real commands.
       const rank2=s.cards.find(c=>c.ownerPlayerId==='p1'&&['hand','deck','discard'].includes(c.zone)&&unmodifiedPrintedAttackRank(s,c)===2)!;
       const opposing=s.cards.find(c=>c.ownerPlayerId==='p2'&&['hand','deck','discard'].includes(c.zone)&&unmodifiedPrintedAttackRank(s,c)===2)!;
       expect(rank2).toBeDefined();expect(opposing).toBeDefined();
       for(const c of s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'))c.zone='deck';
       rank2.zone='hand';rank2.visibility={scope:'owner_only',ownerPlayerId:'p1'};
       opposing.zone='hand';opposing.visibility={scope:'owner_only',ownerPlayerId:'p2'};
       postMatchId=opposing.instanceId;
       if(variant==='redeclare'){
         expect(declaredAgain).toBe(true);expect(r.abilityUsage[nativeRoundAttemptMarker(s,base)]).toBe(1);
         if(forge){rejectForgedAttemptMarker(room,base,forge==='actor');done=true;break;}
         // Legitimate post-restart old saved marker: current attempt declaration
         // counters are real, so legacy base is not merely the stale prior use.
         delete r.abilityUsage[nativeRoundAttemptMarker(s,base)];r.abilityUsage[base]=1;
         room=restoreMatchSession(room.serializeSession(),auth);
         expect(isArjunaProphecyArmed(room.state,srcId,'p1')).toBe(true);
         continue;
       }
     }
     command=actions.find(a=>a.type==='skip_normal_move');
     if(!command&&!attempted.has(id)&&(!restarted||id==='p1'&&variant!=='closed')){
       const preferredPlay=actions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===source(id)&&!a.faceDown);
       if(preferredPlay){command=preferredPlay;attempted.add(id);}
     }
     if(!command&&role==='arjuna'&&restarted&&id==='p2'&&postMatchId&&!attempted.has('p2post')){
       const matching=actions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===postMatchId&&!a.faceDown);
       if(matching){command=matching;attempted.add('p2post');}
     }
     if(!command){
       const permittedHand=(a:typeof actions[number])=>a.type==='stage_attack_card'&&(!restarted||id!=='p1'||variant!=='closed'||s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
       command=actions.find(a=>a.type==='confirm_staged_attack')??actions.find(a=>a.type==='complete_empty_regular_play')??actions.find(a=>permittedHand(a)&&a.type==='stage_attack_card'&&a.faceDown)??actions.find(permittedHand);
     }
   }else if(role==='chloe'&&s.round.activePhase==='battle'&&id==='p1'){
     if(!restarted&&variant==='scheduled'&&!firstScheduled){
       send(id,{type:'activate_ability',cardInstanceId:srcId,abilityId:CHLOE_CRANE_WING_ABILITY});firstScheduled=true;continue;
     }
     if(restarted&&secondPlayed){
       const currentMarker=nativeRoundAttemptMarker(s,base);
       const offered=actions.some(a=>a.type==='activate_ability'&&a.abilityId===CHLOE_CRANE_WING_ABILITY);
       const use={type:'activate_ability' as const,cardInstanceId:srcId,abilityId:CHLOE_CRANE_WING_ABILITY};
       if(variant==='workshop'){
         expect(offered).toBe(false);expect(r.abilityUsage[currentMarker]).toBeUndefined();
         if(forge){
           r.abilityUsage[currentMarker]=1;
           try{
             expect(validChloeAttemptMarkersForRestore(s)).toBe(false);
             expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
           }finally{delete r.abilityUsage[currentMarker];}
           done=true;break;
         }
         const before=structuredClone(s);
         expect(room.dispatchPlayerAction(id,use).ok).toBe(false);expect(room.state).toEqual(before);
         expect(r.events.some(e=>e.type===CHLOE_CRANE_WING_SCHEDULED_EVENT)).toBe(false);
       }else{
         expect(offered,JSON.stringify({marker:r.abilityUsage[currentMarker],proofs:r.processedEvents.filter(k=>k.startsWith('chloe-crane-wing-attempt-play:')),attempt:nativeRoundAttempt(s),valid:validChloeAttemptMarkersForRestore(s),facts:r.attackPlayFacts?.filter(f=>f.instanceId===srcId),loc:player.locationId,config:s.locationConfig})).toBe(true);expect(r.abilityUsage[currentMarker]).toBe(1);
         if(forge===true){rejectForgedAttemptMarker(room,base);done=true;break;}
         const proofPrefix='chloe-crane-wing-attempt-play:';
         const proof=r.processedEvents.find(k=>k.startsWith(proofPrefix))!;
         expect(proof).toBeDefined();
         const row=JSON.parse(proof.slice(proofPrefix.length));
         const i=r.processedEvents.indexOf(proof);
         if(forge==='group'){
           expect(s.locationConfig.enabledLocationIds).toContain('moon_holy_grail');
           expect(row[6]).toBe('shinto');expect(row[7]).toBe('shinto');
           const bad=[...row];bad[7]='moon_holy_grail';
           r.processedEvents[i]=proofPrefix+JSON.stringify(bad);
           try{expect(validChloeAttemptMarkersForRestore(s)).toBe(false);expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();}
           finally{r.processedEvents[i]=proof;}
           done=true;break;
         }
         try{
           // Exact current marker with a deliberately wrong historical site,
           // or a duplicate/absent corresponding proof, fails validation.
           const bad=[...row];bad[7]='recon';
           r.processedEvents[i]=proofPrefix+JSON.stringify(bad);
           expect(validChloeAttemptMarkersForRestore(s)).toBe(false);
           r.processedEvents.splice(i,1);
           expect(validChloeAttemptMarkersForRestore(s)).toBe(false);
           r.processedEvents.splice(i,0,proof,proof);
           expect(validChloeAttemptMarkersForRestore(s)).toBe(false);
           r.processedEvents.splice(i,1);
         }finally{if(r.processedEvents[i]!==proof)r.processedEvents.splice(i,0,proof);}
         room=restoreMatchSession(room.serializeSession(),auth);send(id,use);
         expect(room.state.abilityRuntime!.events.filter(e=>e.type===CHLOE_CRANE_WING_SCHEDULED_EVENT)).toHaveLength(1);
         expect(room.state.abilityRuntime!.abilityUsage[chloeCraneWingDueKey(srcId,'p1')]).toBe(2);
       }
       done=true;break;
     }
   }
   if(command)send(id,command);else expect(room.passPriority(id).ok).toBe(true);
   expect(room.state.round.roundNumber).toBe(1);
 }
 expect(done).toBe(true);
}

describe('Native attempt-scoped role commitments after actual Nursery restart',()=>{
 it.each(['closed','replay','redeclare'] as const)('Arjuna old prophecy cannot arm a new attempt; %s',variant=>run('arjuna',variant),30000);
 it('Arjuna signed future attempt marker is rejected',()=>run('arjuna','redeclare',true),30000);
 it('Arjuna signed marker for the wrong physical source actor is rejected',()=>run('arjuna','redeclare','actor'),30000);
 it('Chloe signed future attempt marker is rejected',()=>run('chloe','battlefield',true),30000);
 it('Chloe signed noncanonical battlefield to Moon group is rejected',()=>run('chloe','battlefield','group'),30000);
 it('Chloe signed current marker cannot invent a workshop play location',()=>run('chloe','workshop',true),30000);
 it.each(['workshop','battlefield','scheduled'] as const)('Chloe actual battlefield play qualification is attempt-local; %s',variant=>run('chloe',variant),30000);
});
