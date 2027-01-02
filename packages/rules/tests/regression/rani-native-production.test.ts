import {expect,it} from 'vitest';
import {execFileSync} from 'node:child_process';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {finishOpeningSession} from '../../../../e2e/support/fixed-roster-fixture';
import { RANI_SURVIVAL,RANI_FIRST,RANI_RESEARCH,RANI_SITUATION_TARGET,RANI_PREDICTION_TARGET,RANI_EVENT_TARGET,raniSituationPool,validRaniHistoryForRestore,validRaniSessionHistory} from '../../src/ability/rani-native';
import type {AbilityCommand} from '../../src/ability/types';
const auth={persistenceSecret:'rani-native-production',persistenceScope:'rani-native-production'};
function room(){
 return createMatchSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,
   seed:20270102,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.rani','master.kiritsugu','master.sieg','master.maiya','master.gatou','master.irisviel','master.amakusa'],
   startingServantIds:['servant.shakespeare','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
}
type Room=ReturnType<typeof room>;
function send(m:Room,actor:string,command:AbilityCommand){
 const result=m.dispatchPlayerAction(actor,command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
}
function pauseAt(m:Room,target:string){
 for(let i=0;i<40;i++){
  const r=m.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
  if(d?.target.id===target)return d;
  if(d){send(m,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});continue;}
  if(w){send(m,w.controllerId,{type:'decline_this_window',windowId:w.id});continue;}
  break;
 }
 throw Error('No actual pending '+target);
}
function choose(m:Room,target:string,id:string){
 const d=pauseAt(m,target);expect(d.candidates).toContain(id);
 send(m,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:[id]});return d;
}
function finishRound(m:Room,round:number){
 m.state.round.roundNumber=round;m.state.round.activePhase='round_end';
 (m as unknown as {finalizeStandardRoundEnd():void}).finalizeStandardRoundEnd();
}
function nextOpening(m:Room,round:number){
 (m as unknown as {discardRoundSituationAndEvents():void}).discardRoundSituationAndEvents();
 (m as unknown as {startRound(round:number):void}).startRound(round);
}
it('actual opening burns two immutable starting identities and cycles only the previous two at every ordinary slot',()=>{
 let m=room();let d=pauseAt(m,RANI_SITUATION_TARGET);
 const initial=raniSituationPool(m.state)!;
 expect(initial).toHaveLength(2);expect(d.candidates).toEqual(initial);
 const original=m.state.abilityRuntime!.events.find(e=>e.type==='rani_astrology_offer')!.details!.original!;
 expect(d.candidates).not.toContain(original);
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 expect(m.getPlayerView('p1').pendingDecision?.candidates).toEqual(initial);
 const ownerProjection=m.projectToClientState('p1');
 expect(ownerProjection.interactionWindows.find(w=>w.id===d.id)?.title).toContain('烧毁');
 expect(ownerProjection.zones.find(z=>z.id==='situation_discard')?.cardIds).toEqual(expect.arrayContaining(initial));
 expect(m.projectToClientState('p2').zones.find(z=>z.id==='situation_discard')?.cardIds).not.toEqual(expect.arrayContaining(initial));
 for(const viewer of ['p2','spectator'])expect(JSON.stringify(m.projectToClientState(viewer))).not.toContain(d.id);
 m=restoreMatchSession(m.serializeSession(),auth);
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[original]}).ok).toBe(false);
 send(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[initial[0]!]});
 expect(m.state.currentSituationCardId).toBe(initial[0]);
 expect(raniSituationPool(m.state)).toEqual([initial[1],original]);
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[initial[0]!]}).ok).toBe(false);
 expect(validRaniHistoryForRestore(m.state)).toBe(true);
 nextOpening(m,2);d=pauseAt(m,RANI_SITUATION_TARGET);
 expect(d.candidates).toEqual([initial[1],original]);
 choose(m,RANI_SITUATION_TARGET,original);
 expect(m.state.currentSituationCardId).toBe(original);
 expect(raniSituationPool(m.state)).toHaveLength(2);
 expect(validRaniHistoryForRestore(m.state)).toBe(true);
});
it('round-four actual settlement grants exactly two private physical predictions; repeated confirmation cannot duplicate',()=>{
 let m=room();finishOpeningSession(m);
 expect(m.state.cards.some(c=>[RANI_SURVIVAL,RANI_FIRST].includes(c.definitionId))).toBe(false);
 finishRound(m,4);const first=pauseAt(m,RANI_PREDICTION_TARGET);
 expect(first.context.abilityId).toBe('rani.survival');expect(first.candidates).not.toContain('p1');
 expect(m.state.cards.filter(c=>[RANI_SURVIVAL,RANI_FIRST].includes(c.definitionId))).toHaveLength(2);
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 m=restoreMatchSession(m.serializeSession(),auth);
 choose(m,RANI_PREDICTION_TARGET,'p3');
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:first.id,selectedIds:['p3']}).ok).toBe(false);
 choose(m,RANI_PREDICTION_TARGET,'p3');
 expect(validRaniHistoryForRestore(m.state)).toBe(true);
 const choices=m.state.abilityRuntime!.events.filter(e=>e.type==='rani_prediction_choice');
 expect(choices.map(e=>[e.abilityId,e.details?.target])).toEqual([['rani.survival','p3'],['rani.first-elimination','p3']]);
 expect(m.state.cards.filter(c=>[RANI_SURVIVAL,RANI_FIRST].includes(c.definitionId))).toHaveLength(2);
 const missing=structuredClone(m.state);missing.abilityRuntime!.events=missing.abilityRuntime!.events.filter(e=>e.type!=='rani_prediction_cycle'&&e.type!=='rani_prediction_choice');
 expect(validRaniHistoryForRestore(missing)).toBe(false);
 expect(validRaniSessionHistory(missing,m.serializeSession().logs)).toBe(false);
});
it('real Shakespeare ascension before round four obtains and reselects the same two predictions',()=>{
 let m=room();finishOpeningSession(m);
 const s=m.state,actor=s.players[0]!;
 actor.mana=12;actor.locationId='miyama_town';
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='action';s.round.prioritySeat=actor.seat;
 s.modeState={...s.modeState,closedLocations:[],cardPlayForbids:[],actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{[actor.id]:{movement:'skipped',regularPlay:'pending'}}}};
 const source=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 send(m,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 expect(s.cards.find(c=>c.definitionId===RANI_RESEARCH)?.generatedBy).toBe(source.instanceId);
 choose(m,RANI_PREDICTION_TARGET,'p2');choose(m,RANI_PREDICTION_TARGET,'p2');
 const ids=s.cards.filter(c=>[RANI_SURVIVAL,RANI_FIRST].includes(c.definitionId)).map(c=>c.instanceId);
 expect(ids).toHaveLength(2);
 finishRound(m,4);
 choose(m,RANI_PREDICTION_TARGET,'p3');choose(m,RANI_PREDICTION_TARGET,'p4');
 expect(s.cards.filter(c=>[RANI_SURVIVAL,RANI_FIRST].includes(c.definitionId)).map(c=>c.instanceId)).toEqual(ids);
 expect(validRaniHistoryForRestore(s)).toBe(true);
});


it('native elimination resolution awards only actual planned nonempty batches and first actual eliminated opponent, once',()=>{
 let m=room();finishOpeningSession(m);finishRound(m,4);
 choose(m,RANI_PREDICTION_TARGET,'p3');choose(m,RANI_PREDICTION_TARGET,'p2');
 const state=m.state;
 state.players.forEach((p,i)=>p.vp=[30,1,25,17,18,19,20][i]!);
 const before=state.players[0]!.vp;
 finishRound(m,5);
 expect(state.players[0]!.vp).toBe(before);
 finishRound(m,8);
 expect(state.players[1]!.status).toBe('eliminated');
 expect(state.players[2]!.status).toBe('active');
 expect(state.players[0]!.vp).toBe(before+8);
 const awards=()=>m.state.abilityRuntime!.events.filter(e=>e.type==='rani_prediction_awarded');
 expect(awards().map(e=>[e.abilityId,e.details?.amount])).toEqual([['rani.survival','2'],['rani.first-elimination','6']]);
 const missingAward=structuredClone(m.state);
 const removedAward=missingAward.abilityRuntime!.events.find(e=>e.type==='rani_prediction_awarded')!;
 missingAward.abilityRuntime!.events=missingAward.abilityRuntime!.events.filter(e=>e!==removedAward);
 expect(missingAward.abilityRuntime!.events.some(e=>e.resource==='victory_points'&&e.sourceCardId===removedAward.sourceCardId&&e.triggerEventId===removedAward.triggerEventId)).toBe(true);
 expect(validRaniHistoryForRestore(missingAward)).toBe(false);

 finishRound(m,8);expect(awards()).toHaveLength(2);
 m=restoreMatchSession(m.serializeSession(),auth);
 finishRound(m,9);
 expect(awards().map(e=>e.details?.amount)).toEqual(['2','6','2']);
 expect(validRaniHistoryForRestore(m.state)).toBe(true);
});
it('real ascension climax chooses a remaining actual physical event before the scheduled slot, including restore and failed repeats',()=>{
 let m=room();finishOpeningSession(m);
 const s=m.state,actor=s.players[0]!;
 actor.mana=12;actor.locationId='miyama_town';
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=actor.seat;
 s.modeState={...s.modeState,closedLocations:[],cardPlayForbids:[],actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{[actor.id]:{movement:'skipped',regularPlay:'pending'}}}};
 const source=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 send(m,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 choose(m,RANI_PREDICTION_TARGET,'p2');choose(m,RANI_PREDICTION_TARGET,'p3');
 nextOpening(m,9);
 const d=pauseAt(m,RANI_EVENT_TARGET),count=m.state.eventDeck!.length,placements=m.state.eventPlacements.length;
 const selected=d.candidates.at(-1)!;const selectedCard=selected.split(':')[3]!;
 expect(d.candidates.length).toBe(count);expect(m.state.eventDeck!.at(-1)).toBe(selectedCard);
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 const window=m.projectToClientState('p1').interactionWindows.find(w=>w.id===d.id);
 expect(window?.title).toContain('阿特拉斯院科研');
 expect(window?.candidates?.find(c=>c.id===selected)?.label).toBe(m.state.abilityRuntime!.pack.eventCatalog?.[selectedCard]?.name);
 for(const v of ['p2','spectator'])expect(JSON.stringify(m.projectToClientState(v))).not.toContain(selected);
 m=restoreMatchSession(m.serializeSession(),auth);
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['event_deck:0:999:fake:']}).ok).toBe(false);
 send(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[selected]});
 expect(m.state.eventDeck!.length).toBe(count-1);
 expect(m.state.eventPlacements.length).toBe(placements+1);
 expect(m.state.eventPlacements.at(-1)?.eventCardId).toBe(selectedCard);
 const swappedChoice=structuredClone(m.state);
 const chosenFact=swappedChoice.abilityRuntime!.events.find(e=>e.type==='rani_research_event_choice'&&e.triggerEventId===d.id)!;
 const offeredFact=swappedChoice.abilityRuntime!.events.find(e=>e.type==='rani_research_event_offer'&&e.triggerEventId===d.id)!;
 const alternatives=JSON.parse(offeredFact.details!.candidates!) as Array<{token:string;eventCardId:string;ruleInstanceId?:string}>;
 const other=alternatives.find(c=>c.eventCardId!==chosenFact.details!.eventCardId)!;
 expect(other).toBeDefined();
 chosenFact.details={token:other.token,eventCardId:other.eventCardId,ruleInstanceId:other.ruleInstanceId};
 expect(validRaniHistoryForRestore(swappedChoice)&&validRaniSessionHistory(swappedChoice,m.serializeSession().logs)).toBe(false);

 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[selected]}).ok).toBe(false);
 expect(validRaniHistoryForRestore(m.state)).toBe(true);
});
it('history validation rejects a replaced native pool offer rather than accepting a fabricated current menu',()=>{
 const m=room(),d=pauseAt(m,RANI_SITUATION_TARGET),state=m.state;
 const offer=state.abilityRuntime!.events.find(e=>e.type==='rani_astrology_offer')!;
 const original=offer.details!.original;
 offer.details!.original=d.candidates[0];
 expect(validRaniHistoryForRestore(state)).toBe(false);
 offer.details!.original=original;
 expect(validRaniHistoryForRestore(state)).toBe(true);
});


it('an actual Fou rescue of the only planned elimination is still survival, not first actual elimination',()=>{
 const m=createMatchSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,
   seed:20270103,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.rani','master.fou','master.sieg','master.maiya','master.gatou','master.irisviel','master.amakusa'],
   startingServantIds:['servant.billy','servant.shakespeare','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
 finishOpeningSession(m);const s=m.state,fou=s.players[1]!;
 fou.mana=12;fou.locationId='miyama_town';
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=fou.seat;
 s.modeState={...s.modeState,closedLocations:[],cardPlayForbids:[],actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{[fou.id]:{movement:'skipped',regularPlay:'pending'}}}};
 const shakespeare=s.cards.find(c=>c.ownerPlayerId===fou.id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 send(m,'p2',{type:'activate_ability',cardInstanceId:shakespeare.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 finishRound(m,4);choose(m,RANI_PREDICTION_TARGET,'p3');choose(m,RANI_PREDICTION_TARGET,'p3');
 s.players.forEach((p,i)=>p.vp=i===2?1:20);
 finishRound(m,8);
 const rescue=pauseAt(m,'fou-elimination-rescue-target');expect(rescue.candidates).toContain('p3');
 send(m,'p2',{type:'choose_target',decisionId:rescue.id,selectedIds:['p3']});
 expect(m.state.players.every(p=>p.status==='active')).toBe(true);
 expect(m.state.players[0]!.vp,JSON.stringify(m.state.abilityRuntime!.events.filter(e=>e.type.startsWith('rani_')||e.type.startsWith('fou_elimination')))).toBe(22);
 const batch=m.state.abilityRuntime!.events.find(e=>e.type==='rani_elimination_batch')!;
 expect(JSON.parse(batch.details!.planned!)).toEqual(['p3']);expect(JSON.parse(batch.details!.eliminated!)).toEqual([]);
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='rani_prediction_awarded').map(e=>e.abilityId)).toEqual(['rani.survival']);
 m.state.players.forEach((p,i)=>p.vp=i===2?1:i===0?30:20);
 finishRound(m,9);
 expect(m.state.players[2]!.status).toBe('eliminated');expect(m.state.players[0]!.vp).toBe(36);
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='rani_prediction_awarded').map(e=>e.abilityId)).toEqual(['rani.survival','rani.first-elimination']);
 expect(validRaniHistoryForRestore(m.state)).toBe(true);
});


it('standard CommonJS tsx loader can import the actual public MatchSession entry',()=>{
 const output=execFileSync(process.execPath,['--import','tsx','--input-type=commonjs','-e',
   "const {createMatchSession}=require('./packages/rules/src/match-session.ts'); console.log(typeof createMatchSession);"],{encoding:'utf8'});
 expect(output.trim()).toBe('function');
},20000);

it('a real Chaldeas event swap after the native Rani draw preserves both actual choice and actual placement evidence',()=>{
 let m=createMatchSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,
   seed:20270104,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.rani','master.olga-marie','master.sieg','master.maiya','master.gatou','master.irisviel','master.amakusa'],
   startingServantIds:['servant.shakespeare','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
 finishOpeningSession(m);
 const s=m.state,actor=s.players[0]!;
 actor.mana=12;actor.locationId='miyama_town';
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=actor.seat;
 s.modeState={...s.modeState,closedLocations:[],cardPlayForbids:[],actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{[actor.id]:{movement:'skipped',regularPlay:'pending'}}}};
 const source=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 send(m,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 choose(m,RANI_PREDICTION_TARGET,'p2');choose(m,RANI_PREDICTION_TARGET,'p3');
 nextOpening(m,9);
 const d=pauseAt(m,RANI_EVENT_TARGET);
 const bottom=m.state.eventDeck!.at(-1)!;
 const selected=d.candidates.find(id=>id.split(':')[3]!==bottom)!;
 const selectedCard=selected.split(':')[3]!;
 send(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[selected]});
 const pending=m.projectToClientState('p2').pendingReveal;
 expect(pending).toMatchObject({kind:'event',id:selectedCard});
 m=restoreMatchSession(m.serializeSession(),auth);
 const swap=m.getPlayerView('p2').legalActions.find(a=>a.type==='resolve_response'&&a.abilityId==='chaldeas.swap-before-resolve');
 expect(swap).toBeDefined();send(m,'p2',swap as AbilityCommand);
 expect(m.state.eventPlacements.some(e=>e.eventCardId===bottom)).toBe(true);
 expect(m.state.eventDeck).toContain(selectedCard);
 expect(validRaniHistoryForRestore(m.state)).toBe(true);
 expect(validRaniSessionHistory(m.state,m.serializeSession().logs)).toBe(true);
 m=restoreMatchSession(m.serializeSession(),auth);
 expect(m.state.eventPlacements.some(e=>e.eventCardId===bottom)).toBe(true);
});
