import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import type { AbilityCommand } from '../../src/ability/types';
import { ishtarClaim,validIshtarClaims } from '../../src/ability/ishtar-claim';
import { nativeRoundAttemptEventId } from '../../src/ability/round-attempt-event';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';

const auth={persistenceSecret:'ishtar-native-restart',persistenceScope:'ishtar-native-restart'};
const humans=['p1','p2','p3','p4','p5','p6','p7'];
const preferred:Record<string,string>={p1:'servant.ishtar.skill.sc-ishtar-2',p2:'servant.nursery.skill.sc-nursery-1',p3:'servant.artoria-alt.skill.sc-artoria-alt-1'};
it('a real Nursery restart cancels the unfinished Ishtar claim and permits signed redeployment and new action',()=>{
 let room=createMatchSession({...auth,seed:73,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingBonusManaByPlayerId:{p1:18,p2:14,p3:14},
    startingMasterIds:['master.kirei','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.ishtar','servant.nursery','servant.artoria-alt','servant.drake','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 finishOpeningSession(room);
 const player=(id:string)=>room.state.players.find(p=>p.id===id)!;
 const source=(id:string)=>room.state.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===preferred[id])?.instanceId;
 const send=(id:string,command:AbilityCommand)=>{
   const result=room.dispatchPlayerAction(id,command);
   expect(result.ok,JSON.stringify({id,command,rejection:result.rejection,phase:room.state.round})).toBe(true);
 };
 const attempted=new Set<string>();
 const initialRound=room.state.round.roundNumber;
 let sawDeparture=false,restarted=false,restored=false,secondAction=false;
 for(let step=0;step<220&&!secondAction;step++){
  const state=room.state,rt=state.abilityRuntime!;
  if(!restarted&&!sawDeparture&&ishtarClaim(state,'p1')){
   sawDeparture=true;
   expect(player('p1').locationId).toBeUndefined();
   expect(ishtarClaim(state,'p1')).toMatchObject({round:initialRound,sourceId:source('p1'),origin:'shinto'});
   expect(rt.attackPlayFacts).toContainEqual(expect.objectContaining({instanceId:source('p1'),faceDown:false,round:initialRound}));
   expect(validIshtarClaims(state)).toBe(true);
   expect(room.getPlayerView('p1').legalActions.filter(a=>a.type==='stage_attack_card')).toEqual([]);
  }
  if(!restarted&&rt.events.some(e=>e.type==='round_restarted_from_preparation')){
   restarted=true;attempted.clear();
   expect(sawDeparture).toBe(true);
   expect(state.round).toMatchObject({activePhase:'preparation',roundNumber:initialRound});
   expect(rt.events.filter(e=>e.type==='round_restarted_from_preparation')).toEqual([
     expect.objectContaining({playerId:'p2',roundNumber:initialRound,sourceCardId:source('p2')}),
   ]);
   expect(rt.attackPlayFacts).toEqual([]);
  }
  if(restarted&&!restored&&player('p1').locationId){
   expect(player('p1').locationId).toBe('shinto');
   expect(rt.deploymentHistoryThisRound?.byPlayer.p1).toEqual(['shinto']);
   expect(nativeRoundAttemptEventId(state,'deploy-location','p1')).toBe('deploy-location:1:p1:nursery-attempt:1');
   expect(rt.processedEvents).toContain('deploy-location:1:p1:nursery-attempt:1');
   // A genuine new deployment must not inherit the aborted battle's offboard claim.
   expect(validIshtarClaims(state)).toBe(true);
   expect(ishtarClaim(state,'p1')).toBeUndefined();
   room=restoreMatchSession(room.serializeSession(),auth);restored=true;
   expect(player('p1').locationId).toBe('shinto');
   continue;
  }
  const d=rt.pendingDecision,w=rt.responseWindows[0];
  if(d){send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});continue;}
  if(w){send(w.controllerId,{type:'decline_this_window',windowId:w.id});continue;}
  const id=state.players.find(p=>p.seat===state.round.prioritySeat)!.id;
  const actions=room.getPlayerView(id).legalActions;
  let command:AbilityCommand|undefined;
  if(state.round.activePhase==='advance'){
   const target=id==='p4'?'miyama_town':['p1','p2','p3'].includes(id)?'shinto':'recon';
   command=(actions.find(a=>a.type==='deploy_player'&&a.locationId===target)??actions.find(a=>a.type==='deploy_player')) as AbilityCommand|undefined;
  }else if(state.round.activePhase==='action'){
   if(restarted&&id==='p1'&&restored){
    if(actions.some(a=>a.type==='skip_normal_move'))send(id,{type:'skip_normal_move'});
    const available=room.getPlayerView(id).legalActions;
    const hand=available.find(a=>a.type==='stage_attack_card'&&a.faceDown&&room.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
    expect(hand).toBeDefined();
    send(id,hand as AbilityCommand);
    const next=room.getPlayerView(id).legalActions;
    const legalHand=(a: typeof next[number])=>a.type==='stage_attack_card'&&room.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand');
    const supplement=next.find(a=>legalHand(a)&&a.type==='stage_attack_card'&&!a.faceDown)??next.find(legalHand);
    if(!next.some(a=>a.type==='confirm_staged_attack')&&supplement)send(id,supplement as AbilityCommand);
    const ready=room.getPlayerView(id).legalActions;
    expect(ready.some(a=>a.type==='confirm_staged_attack'),JSON.stringify({ready,playSummary:room.getPlayerView(id).playSummary,mana:player(id).mana,phase:room.state.round})).toBe(true);
    send(id,{type:'confirm_staged_attack'});
    expect(player(id).locationId).toBe('shinto');
    expect(ishtarClaim(room.state,id)).toBeUndefined();
    expect(validIshtarClaims(room.state)).toBe(true);
    secondAction=true;break;
   }
   command=actions.find(a=>a.type==='skip_normal_move') as AbilityCommand|undefined;
   if(!command&&!attempted.has(id)){
    const chosen=actions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===source(id)&&!a.faceDown);
    if(chosen){command=chosen as AbilityCommand;attempted.add(id);}
   }
   if(!command)command=(actions.find(a=>a.type==='confirm_staged_attack')??actions.find(a=>a.type==='complete_empty_regular_play')??actions.find(a=>a.type==='stage_attack_card'&&a.faceDown)??actions.find(a=>a.type==='stage_attack_card')) as AbilityCommand|undefined;
  }
  if(command)send(id,command);
  else expect(room.passPriority(id).ok).toBe(true);
  expect(room.state.round.roundNumber).toBe(initialRound);
 }
 expect({sawDeparture,restarted,restored,secondAction}).toEqual({sawDeparture:true,restarted:true,restored:true,secondAction:true});
 expect(()=>restoreMatchSession(room.serializeSession(),auth)).not.toThrow();
},30000);
