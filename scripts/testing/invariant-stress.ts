import { appendFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { setImmediate } from 'node:timers/promises';
import { it } from 'vitest';
import { createMatchRoomHub } from '../../packages/rules/src/match-room-hub';
import { canViewFaceDownEvents } from '../../packages/rules/src/core/rule-overrides';
import type { AbilityCommand, LegalAction } from '../../packages/rules/src/ability/types';
import type { GameState } from '../../packages/rules/src/schema/game';
import type { MatchRoomProjection } from '../../packages/rules/src/match-room';
import { referenceSevenServants, referenceSevenMasters } from '../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import { authoritativeFacts, authorizedHistoricalVisualPaths, createInvariantValidator } from './invariant-validator.mjs';

const seat=(id:string)=>'seat-'+id.slice(1);
const players=Array.from({length:7},(_,i)=>'p'+(i+1));
const spectator='invariant-spectator';
const firstSeed=Number(process.env.FD_INVARIANT_FROM);
const count=Number(process.env.FD_INVARIANT_COUNT);
const maxSteps=Number(process.env.FD_INVARIANT_STEPS);
const report=process.env.FD_INVARIANT_BATCH_REPORT;
type View=MatchRoomProjection;
const visualEmissions=(session:unknown)=>(session as {visualEvents?:unknown[]}).visualEvents??[];
type Forbidden={value:string;kind:string;paths?:string[]};
type Context={step:number;round:number;phase:string;actor?:string;command?:string;abilityId?:string;revision?:number;logId?:string;selectionCount?:number};

function rng(seed:number) {
 let a=seed>>>0;
 return ()=>{ a=(a+0x6D2B79F5)>>>0; let t=Math.imul(a^(a>>>15),1|a); t^=t+Math.imul(t^(t>>>7),61|t); return ((t^(t>>>14))>>>0)/4294967296; };
}
function pick<T>(values:readonly T[],random:()=>number):T|undefined {return values[Math.floor(random()*values.length)];}
function distinctSample(values:readonly string[],count:number,random:()=>number) {
 const choices=[...new Set(values)], selected:string[]=[];
 while(choices.length&&selected.length<count) selected.push(...choices.splice(Math.floor(random()*choices.length),1));
 return selected;
}
function simpleState(s:GameState) {
 return structuredClone({players:s.players,cards:s.cards,round:s.round,
   abilityRuntime:{effectDefeats:s.abilityRuntime?.effectDefeats??[]}});
}
function digest(value:unknown) {return createHash('sha256').update(JSON.stringify(value)).digest('hex');}
function actorWindow(a:LegalAction) {return ['choose_target','decline_this_window','resolve_response'].includes(a.type);}
function isWindowPrivate(state:GameState,actor:string,id:string) {
 const step=state.abilityRuntime?.pendingDecision;
 return Boolean(step?.controllerId===actor&&step.id===id&&(
   step.interaction?.visibility==='owner_only'||['owner_only','private_to_controller'].includes(String(step.target.visibility))));
}
function authorizedCard(state:GameState,id:string,v:GameState['cards'][number],viewer:string) {
 if (v.ownerPlayerId===viewer||v.visibility.ownerPlayerId===viewer||v.visibility.revealedToPlayerIds?.includes(viewer)) return true;
 if (v.visibility.scope==='battlefield_only' && viewer.startsWith('p')) {
  const field=state.players.find(p=>p.id===viewer)?.locationId;
  if (field && state.players.find(p=>p.id===v.controllerPlayerId)?.locationId===field) return true;
 }
 return v.visibility.scope==='public'&&state.abilityRuntime?.cardState[id]?.faceDown!==true;
}
function viewChecks(view:View,state:GameState,
 history:Map<string,{value:string;kind:string;owner?:string}[]>,
 outstanding?:{owner:string;values:Forbidden[]}, emissions:unknown[] = []) {
 const viewerId=view.viewer.playerId??'spectator:'+view.viewer.clientId;
 const forbidden:Forbidden[]=[];
 const allowedHistoricalPaths=authorizedHistoricalVisualPaths(view,emissions);
 const unprovedHistoricalRows:string[]=[];
 for(const card of state.cards) {
  const faceDown=state.abilityRuntime?.cardState[card.instanceId]?.faceDown===true;
  // Do not turn known-after-play identity into a global no-knowledge claim. The old
  // log check below separately enforces the authorization captured when it was written.
  if(faceDown&&!authorizedCard(state,card.instanceId,card,viewerId))
   forbidden.push({value:card.instanceId,kind:'dark_physical_card',paths:['$.match.view','$.match.recentVisualEvents','$.match.currentEventPlacements']});
 }
 const publicEvents=new Set(state.eventPlacements.filter(x=>x.visibility.scope==='public').map(x=>x.eventCardId));
 for(const e of state.eventPlacements) {
  if(e.visibility.scope==='public'||publicEvents.has(e.eventCardId)||e.visibility.ownerPlayerId===viewerId||
     e.visibility.revealedToPlayerIds?.includes(viewerId)||canViewFaceDownEvents(state,viewerId))continue;
  forbidden.push({value:e.eventCardId,kind:'dark_event_definition',paths:['$.match.currentEventPlacements','$.match.view']});
  if(e.ruleInstanceId) forbidden.push({value:e.ruleInstanceId,kind:'dark_event_instance',paths:['$.match.currentEventPlacements','$.match.view']});
 }
 if(outstanding&&outstanding.owner!==viewerId)forbidden.push(...outstanding.values);
 for (const [index,log] of (view.match?.logs??[]).entries()){
  for(const q of history.get(log.id)??[])if(q.owner!==viewerId)
   forbidden.push({value:q.value,kind:q.kind,paths:['$.match.logs['+index+']']});
 }
 const ledger=state.abilityRuntime?.cardExposureLedger??[];
 const seated=state.players.some(p=>p.id===viewerId);
 for(const [owner,rows] of Object.entries(view.match?.view.exposedIntelByPlayer??{})){
  for(const [index,row] of rows.entries()){
   const path='$.match.view.exposedIntelByPlayer.'+owner+'['+index+']';
   const past=ledger.find(e=>e.ownerPlayerId===owner&&e.ownerPlayerId===row.ownerPlayerId&&
     e.instanceId===row.instanceId&&e.definitionId===row.definitionId&&
     e.scope===row.scope&&e.firstExposedRound===row.firstExposedRound);
   if(!past||!(past.scope==='public'||(seated&&(viewerId===owner?past.ownerNotified:past.viewerIds.includes(viewerId))))){
    unprovedHistoricalRows.push(path);
   }else{
    allowedHistoricalPaths.set(path+'.instanceId',row.instanceId);
    allowedHistoricalPaths.set(path+'.definitionId',row.definitionId);
   }
  }
 }
 return {viewerId,projection:view,forbidden,allowedHistoricalPaths,unprovedHistoricalRows};
}
function buildCommand(a:LegalAction,random:()=>number):AbilityCommand {
 if(a.type==='choose_target')return {type:'choose_target',decisionId:a.decisionId,
   selectedIds:distinctSample(a.candidates,a.min,random)};
 if(a.type==='activate_ability')return {type:a.type,cardInstanceId:a.cardInstanceId,abilityId:a.abilityId,
   ...(a.eventSource?{eventSource:a.eventSource}:{}),
   ...(a.variableCosts?.length?{variables:Object.fromEntries(a.variableCosts.map(v=>[v.name,v.min]))}:{})};
 return a as AbilityCommand;
}
function selectAction(view:View,random:()=>number,blocked:Set<string>,used:Set<string>,step:number):AbilityCommand|undefined {
 const m=view.match!, actions=m.view.legalActions;
 const allowed=actions.filter(a=>!blocked.has(JSON.stringify(a)));
 const mandatory=allowed.filter(actorWindow);
 if(mandatory.length) {
  const response=mandatory.filter(a=>a.type==='resolve_response');
  const decision=pick(mandatory.filter(a=>a.type==='choose_target'),random)
    ??(response.length&&random()<0.55?pick(response,random):undefined)
    ??mandatory.find(a=>a.type==='decline_this_window')??mandatory[0]!;
  return buildCommand(decision,random);
 }
 const priorities=['confirm_staged_attack','complete_empty_regular_play'];
 if(m.phase==='preparation'||m.phase==='action'||m.phase==='battle') {
  const optionals=allowed.filter(a=>
    a.type==='activate_ability'&&!a.abilityId.startsWith('command-spell.')&&
    !used.has(m.round+':'+m.phase+':'+view.viewer.playerId+':'+a.abilityId));
  if(optionals.length&&random()<0.32) {
    const a=pick(optionals,random)!;
    if(a.type==='activate_ability')used.add(m.round+':'+m.phase+':'+view.viewer.playerId+':'+a.abilityId);
    return buildCommand(a,random);
  }
 }
 if(m.phase==='advance') {
  const a=pick(allowed.filter(a=>a.type==='deploy_player'),random);
  if(a)return buildCommand(a,random);
 }
 if(m.phase==='action') {
  const movement=allowed.filter(a=>a.type==='normal_move'||a.type==='skip_normal_move');
  if(movement.length) {
   const a=random()<0.55 ? movement.find(a=>a.type==='skip_normal_move')??pick(movement,random) : pick(movement,random);
   if(a)return buildCommand(a,random);
  }
  if(step%11===0) {
   const cancel=allowed.find(a=>a.type==='cancel_staged_attack');
   if(cancel)return buildCommand(cancel,random);
  }
  for(const p of priorities){const a=allowed.find(a=>a.type===p);if(a)return buildCommand(a,random);}
  const play=pick(allowed.filter(a=>a.type==='stage_attack_card'),random);
  if(play)return buildCommand(play,random);
 }
 return undefined;
}
function replayContext(view:View,step:number,command?:AbilityCommand):Context {
 const m=view.match!;
 return {step,round:m.round,phase:m.phase,actor:view.viewer.playerId,command:command?.type??'end_turn',
   revision:m.view.revision,...(command&&'abilityId' in command&&typeof command.abilityId==='string'?{abilityId:command.abilityId}:{}),
   ...(command?.type==='choose_target'?{selectionCount:command.selectedIds.length}:{})};
}

async function runGame(seed:number) {
 const started=Date.now(), random=rng(seed), validator=createInvariantValidator(seed);
 const hub=createMatchRoomHub(), roomId='invariants-'+seed, history=new Map<string,{value:string;kind:string;owner?:string}[]>();
 const faults:{type:string;seed:number;context:Context;detail:Record<string,unknown>}[]=[];
 const blocked=new Set<string>(), used=new Set<string>();
 let complete=false, status='not_started', restores=0, steps=0, stuck=0, revision=-1, live:Context={step:0,round:0,phase:'setup'};
 const restoreRound=2+Math.floor(random()*7);
 const fault=(type:string,detail:Record<string,unknown>={})=>faults.push({type,seed,context:live,detail});
 function project(id:string) { return hub.project(roomId,id===spectator?spectator:seat(id)); }
 try {
  hub.createRoom({roomId,seed,hostClientId:seat('p1'),persistenceSecret:'fd-invariants-fixture-only',
    startingMasterIds:referenceSevenMasters,startingServantIds:referenceSevenServants});
  for(const [index,id] of players.entries()){
   if(index)hub.joinRoom(roomId,{clientId:seat(id),displayName:id,role:'player'});
   hub.selectSeat(roomId,seat(id),index+1);
  }
  hub.joinRoom(roomId,{clientId:spectator,displayName:'Fixture spectator',role:'spectator'});
  hub.startMatch(roomId,seat('p1'));
  let room=hub.getRoom(roomId);
  const pre=room.session!;
  for(const row of pre.logs) track(row);
  function track(row:typeof pre.logs[number]){
   const p=row.payload?.placement as GameState['eventPlacements'][number]|undefined;
   if((row.type==='event_placed'||row.type==='event_revealed')&&p?.visibility.scope!=='public'&&p?.eventCardId){
    history.set(row.id,[{value:p.eventCardId,kind:'historically_hidden_event'}]);
   }
  }
  const startup=[project('p1'),project('p2'),project(spectator)];
  validator.step({context:live,rawViews:startup.map(v=>viewChecks(v,pre.state,history,undefined,visualEmissions(pre))),facts:authoritativeFacts(pre.logs)});
  for(;steps<maxSteps;steps++){
   if(steps%8===0)await setImmediate();
   if(Date.now()-started>165_000){fault('match_wall_budget');break;}
   const session=room.session!, state=session.state, runtime=state.abilityRuntime!;
   const hinted=runtime.pendingDecision?.controllerId??runtime.responseWindows[0]?.controllerId??
     state.players.find(p=>p.seat===state.round.prioritySeat&&p.status==='active')?.id??'p1';
   let view=project(hinted);
   const current=view.match!;
   live=replayContext(view,steps);
   if(current.outcome){complete=true;status=current.stopReason;break;}
   if(current.directives.some(d=>d.status==='pending')){fault('unresolved_host_directive',{round:current.round});break;}
   const authoritativePriority=current.priorityPlayerId;
   if(!view.match!.view.legalActions.some(actorWindow)&&authoritativePriority!==view.viewer.playerId) view=project(authoritativePriority);
   if(!view.match!.view.legalActions.some(actorWindow)&&current.interactionWindows.length){
    for(const option of current.interactionWindows){
     if(!players.includes(option.controllerId)||option.controllerId===view.viewer.playerId)continue;
     const candidate=project(option.controllerId);
     if(candidate.match!.view.legalActions.some(actorWindow)){view=candidate;break;}
    }
   }
   if(view.match!.view.revision!==revision){revision=view.match!.view.revision;blocked.clear();stuck=0;}
   const command=selectAction(view,random,blocked,used,steps);
   live=replayContext(view,steps,command);
   const actor=view.viewer.playerId!, opponent=players[(players.indexOf(actor)+1+steps%6)%7]!;
   const before=simpleState(state), eventStart=runtime.events.length, logStart=session.logs.length, coreStart=state.log.length;
   const privateChoice=command?.type==='choose_target'&&isWindowPrivate(state,actor,command.decisionId)?command:undefined;
   const outstanding=privateChoice?{owner:actor,values:[{value:privateChoice.decisionId,kind:'private_decision_id'}]}:undefined;
   const ret=command?hub.dispatchCommand(roomId,view.viewer.clientId,command,revision):hub.endTurn(roomId,view.viewer.clientId,revision);
   const next=room.session!, logs=next.logs.slice(logStart);
   for(const log of logs)track(log);
   const newest=logs.find(l=>l.type==='dispatch_ok');
   if(newest)live.logId=newest.id;
   if(privateChoice&&newest)history.set(newest.id,[
    {value:privateChoice.decisionId,kind:'private_decision_id',owner:actor},
    ...privateChoice.selectedIds.filter(id=>id.length>=12).map(value=>({value,kind:'private_selected_token',owner:actor})),
   ]);
   const views=[ret.projection,project(opponent),project(spectator)];
   validator.step({context:live,before,after:simpleState(next.state),events:next.state.abilityRuntime!.events.slice(eventStart),
     coreLogs:next.state.log.slice(coreStart),facts:authoritativeFacts(logs),rawViews:views.map(v=>viewChecks(v,next.state,history,outstanding,visualEmissions(next))),
     cancelled:!ret.result.ok||command?.type==='cancel_staged_attack'});
   if(!ret.result.ok) {
    fault('offered_command_rejected',{code:ret.result.rejection?.code,reason:ret.result.rejection?.message});
    // A target list constrains cardinality, not every combination. Retry another
    // sampled subset before calling an unresolved window a deadlock.
    if(command&&command.type!=='choose_target')for(const a of view.match!.view.legalActions){
     if(a.type!==command.type)continue;
     const semantic=['abilityId','cardInstanceId','locationId','bindingId','faceDown'] as const;
     if(semantic.every(k=>(a as unknown as Record<string,unknown>)[k]===(command as unknown as Record<string,unknown>)[k]))
      blocked.add(JSON.stringify(a));
    }
   }
   if(next.state.abilityRuntime!.revision===revision&&++stuck>=12){fault('no_progress',{attempts:stuck});break;}
   if(!restores&&next.state.round.roundNumber>=restoreRound&&steps%7===seed%7){
    const readViews=()=>[project(actor),project(opponent),project(spectator)].map(v=>viewChecks(v,room.session!.state,history,undefined,visualEmissions(room.session)));
    const rawBefore=readViews(), stateHash=digest(next.state), logHash=digest(next.logs), snapshot=room.serializeRoom(false);
    hub.restoreRoom(roomId,snapshot);
    room=hub.getRoom(roomId);
    const immediately=room.session!;
    validator.restore({context:live,before:stateHash,after:digest(immediately.state),rawBefore,rawAfter:readViews(),boundary:'restore'});
    for(const id of [actor,opponent]){
     const token=room.getIssuedCredential(seat(id));hub.disconnect(roomId,seat(id));hub.reconnect(roomId,token);
    }
    const restored=room.session!;
    validator.restore({context:live,before:stateHash,after:digest(restored.state),rawBefore,rawAfter:readViews(),boundary:'reconnect',count:false});
    if(digest(restored.logs)!==logHash)fault('signed_restore_internal_log_mismatch');
    restores++;
   }
  }
  if(steps>=maxSteps)fault('command_budget_exhausted',{maxSteps});
  if(complete&&!restores)fault('restore_coverage_not_reached',{restoreRound});
 }catch(error){fault('uncaught_runtime_exception',{name:error instanceof Error?error.name:'Error',
   message:error instanceof Error?error.message.slice(0,350):String(error).slice(0,350)});}
 validator.finish({context:live,complete});
 const result=validator.summary();
 const all=[...result.issues,...faults];
 const byType:Record<string,number>={...(result as {counts?:Record<string,number>}).counts};
 if(!Object.keys(byType).length)for(const issue of result.issues)byType[issue.type]=(byType[issue.type]??0)+1;
 for(const issue of faults)byType[issue.type]=(byType[issue.type]??0)+1;
 return {seed,complete,status,steps,restores,round:live.round,durationMs:Date.now()-started,coverage:result.coverage,
  violationCount:Object.values(byType).reduce((a,b)=>a+b,0),byType,firstByType:{...(result as {firstByType?:Record<string,unknown>}).firstByType,...Object.fromEntries(faults.map(x=>[x.type,x]))},violations:all.slice(0,40)};
}

it('observes seeded real seven-seat games without injecting rule state',async()=>{
 if(!report||!Number.isSafeInteger(firstSeed)||!Number.isSafeInteger(count)||!Number.isSafeInteger(maxSteps))throw new Error('Use npm run test:invariants');
 for(let i=0;i<count;i++){
  const row=await runGame(firstSeed+i);
  appendFileSync(report,JSON.stringify(row)+'\n');
  console.log('[invariant-game] '+JSON.stringify({seed:row.seed,complete:row.complete,round:row.round,steps:row.steps,
   restores:row.restores,violations:row.violationCount,ms:row.durationMs}));
 }
});
