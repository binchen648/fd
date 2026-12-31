import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,isDeferredAbilityRuntimeProvenanceValidForRestore,skillCurrentlyFaceUp} from '../../src/ability/interpreter';
import {ASHWATTHAMA,ASHWATTHAMA_S1,ASHWATTHAMA_S2,ASHWATTHAMA_S3,ASHWATTHAMA_ANGER_ABILITY,ASHWATTHAMA_TIME_ABILITY,ASHWATTHAMA_EXTRA_SITUATION_TARGET,hasAshwatthamaAngerDouble} from '../../src/ability/ashwatthama-abilities';
import {SAKURA_CORROSION,SAKURA_CORROSION_ABILITY} from '../../src/ability/sakura-master';
import {isHistoricalAmakusaCopiedSource} from '../../src/ability/amakusa-linked-copy';
import {exactBookReplacementEvents} from '../../src/ability/attack-entry-facts';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {projectCurrentPlayerPowerBreakdowns} from '../../src/core/combat-resolver';
import {finishOpening,humans,dispatch,playPair,activate,choose} from '../acceptance/seven-roster-test-helpers';
import {targetNativeLateServant} from '../acceptance/late-servant-seed';
import {clean,next} from './roche-draw-test-helpers';

const auth={persistenceSecret:'ashwatthama-real-source-history',persistenceScope:'ashwatthama-real-source-history'};
type Session=ReturnType<typeof createMatchSession>;
function action(room:Session,actor:string,round:number,preserveSituation=false){
 const s=room.state;
 advanceAbilityPhase(s,'action',round);s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
 s.eventPlacements=[];if(!preserveSituation){s.currentSituationModifiers=[];delete s.currentSituationCardId;delete s.currentSituationColorToken;}
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});delete s.modeState?.actionTurns;
 for(const p of s.players){p.locationId=p.id===actor?'shinto':'magic_workshop';p.mana=16;}
 refreshDerivedCardPlayForbids(s);initializeActionTurns(s);dispatch(room,actor,{type:'skip_normal_move'});
}
it('real revealed member provides Amakusa legal full-text copy of Ashwatthama S1 and a committed phase effect survives retirement',()=>{
 let room=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
   startingMasterIds:['master.amakusa','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
   startingServantIds:['servant.achilles','servant.ashwatthama','servant.artoriac','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(room);clean(room);let s=room.state;
 expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.p2?.['amakusa.memberSeat']).toBe(1);
 action(room,'p2',1);playPair(room,'p2','p2-'+ASHWATTHAMA_S2);clean(room);
 expect(s.abilityRuntime!.revealedServants).toContain('p2');
 const original=s.cards.find(c=>c.instanceId==='p2-'+ASHWATTHAMA_S1)!;
 expect(original.zone).toBe('skill');expect(skillCurrentlyFaceUp(s,original)).toBe(true);
 action(room,'p1',2);const leader='p1-master.amakusa.skill.s1a';
 activate(room,'p1',leader,'amakusa.s1a.copy');expect(s.abilityRuntime!.pendingDecision?.candidates).toContain(original.instanceId);choose(room,'p1',[original.instanceId]);
 const copy=s.cards.find(c=>c.definitionId===ASHWATTHAMA_S1&&c.generatedBy===leader)!;expect(copy).toBeDefined();
 playPair(room,'p1',copy.instanceId);clean(room);
 expect(isHistoricalAmakusaCopiedSource(s,'p1',copy.instanceId,ASHWATTHAMA_S1,2,s.abilityRuntime!.events.length)).toBe(true);
 activate(room,'p1',copy.instanceId,ASHWATTHAMA_ANGER_ABILITY);
 expect(hasAshwatthamaAngerDouble(s,'p1')).toBe(true);expect(hasAshwatthamaAngerDouble(s,'p2')).toBe(false);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;expect(hasAshwatthamaAngerDouble(s,'p1')).toBe(true);
 next(room);s=room.state;expect(s.cards.find(c=>c.instanceId===copy.instanceId)?.zone).toBe('removed_from_game');
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(true);
 const bad=structuredClone(s);const use=bad.abilityRuntime!.events.find(e=>e.type==='amakusa_public_skill_used'&&e.sourceCardId===copy.instanceId)!;
 use.cardInstanceId='p2-'+ASHWATTHAMA_S2;expect(isDeferredAbilityRuntimeProvenanceValidForRestore(bad)).toBe(false);
},60000);

function boundedBookAction(room:Session,round:number){
 const s=room.state;advanceAbilityPhase(s,'action',round);s.round.prioritySeat=1;s.round.startingSeat=1;
 s.eventPlacements=[];s.currentSituationModifiers=[];Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.vp=p.id==='p2'?35:13;p.locationId='magic_workshop';}
 s.players[0]!.locationId='miyama_town';s.players[0]!.mana=20;if(round===7)s.players[0]!.commandSpells=1;
 initializeActionTurns(s);
}
function settleBook(room:Session){
 const s=room.state;Object.assign(s.round,{activePhase:'battle',startingSeat:1,prioritySeat:7});
 for(const p of s.players)p.locationId='magic_workshop';expect(room.passPriority('p7').ok).toBe(true);expect(room.state.round.activePhase).toBe('round_end');
}
it('real last-seal Shinji Book replacement establishes exact Ashwatthama source for phase use',()=>{
 let room=targetNativeLateServant(ASHWATTHAMA,77,seed=>{
   const r=createMatchSession({...auth,seed,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.shinji','master.sakura','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
   finishOpening(r);boundedBookAction(r,7);dispatch(r,'p1',{type:'activate_ability',cardInstanceId:'p1-master.shinji.command-spell',abilityId:'command-spell.gain-mana'});return r;
 },settleBook);
 expect(room.state.players[0]!.servantCardId).toBe(ASHWATTHAMA);
 const source=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===ASHWATTHAMA_S1)!;
 expect(source.instanceId).toMatch(/^servant-replace-skill-[1-9][0-9]*$/);
 room=restoreMatchSession(room.serializeSession(),auth);boundedBookAction(room,8);dispatch(room,'p1',{type:'skip_normal_move'});
 playPair(room,'p1',source.instanceId);
 const proof=exactBookReplacementEvents(room.state,'p1');
 expect(proof.length,JSON.stringify({source:room.state.cards.find(c=>c.instanceId===source.instanceId),metadata:room.state.abilityRuntime!.events.filter(e=>e.type==='servant_replaced')})).toBeGreaterThan(0);
 const selectedProof=proof.find(e=>e.details?.servantDefinitionId===ASHWATTHAMA)!;
 const slots=JSON.parse(selectedProof.details!.skillInstances!);
 expect(slots,JSON.stringify({slots,cards:room.state.cards.filter(c=>c.generatedBy===source.generatedBy),source:room.state.cards.find(c=>c.instanceId===source.instanceId),active:room.state.abilityRuntime!.cardState[source.instanceId]})).toEqual(expect.arrayContaining([[source.instanceId,ASHWATTHAMA_S1]]));
 const result=room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:ASHWATTHAMA_ANGER_ABILITY});
 expect(result.ok,JSON.stringify({rejection:result.rejection,slots,cards:room.state.cards.filter(c=>c.generatedBy===source.generatedBy),source:room.state.cards.find(c=>c.instanceId===source.instanceId),active:room.state.abilityRuntime!.cardState[source.instanceId]})).toBe(true);
 expect(hasAshwatthamaAngerDouble(room.state,'p1')).toBe(true);
 room=restoreMatchSession(room.serializeSession(),auth);expect(hasAshwatthamaAngerDouble(room.state,'p1')).toBe(true);
 const bad=structuredClone(room.state);const receipt=bad.abilityRuntime!.events.find(e=>e.type==='servant_replaced'&&e.details?.servantDefinitionId===ASHWATTHAMA)!;
 const forgedSlots=JSON.parse(receipt.details!.skillInstances!);forgedSlots[0][0]='servant-replace-skill-999999';receipt.details!.skillInstances=JSON.stringify(forgedSlots);
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(bad)).toBe(false);
},60000);
it('real Sakura inheritance preserves old Ashwatthama use and lets new owner genuinely play and activate the same physical card',()=>{
 let room=createMatchSession({...auth,seed:72,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
   startingMasterIds:['master.sakura','master.kayneth','master.bazett','master.kiritsugu','master.shinji','master.gatou','master.irisviel'],
   startingServantIds:['servant.shakespeare','servant.ashwatthama','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
 finishOpening(room);clean(room);let s=room.state;
 s.round.activePhase='action';s.round.roundNumber=4;s.round.prioritySeat=1;
 for(const p of s.players)p.locationId=p.id==='p1'?'miyama_town':'magic_workshop';
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],actionTurns:{version:1,round:4,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}};
 const shakespeare=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 activate(room,'p1',shakespeare.instanceId,'sc-shakespeare-2.role-reversal');
 expect(s.cards.some(c=>c.ownerPlayerId==='p1'&&c.definitionId===SAKURA_CORROSION)).toBe(true);
 const source='p2-'+ASHWATTHAMA_S1;
 function playActivate(actor:string){
   s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;s.players.find(p=>p.id===actor)!.locationId='shinto';s.players.find(p=>p.id===actor)!.mana=16;
   initializeActionTurns(s);dispatch(room,actor,{type:'skip_normal_move'});dispatch(room,actor,{type:'stage_attack_card',cardInstanceId:source,faceDown:false});
   const dark=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
   expect(dark).toBeDefined();dispatch(room,actor,dark!);
   if(!room.getPlayerView(actor).legalActions.some(a=>a.type==='confirm_staged_attack')){
     const extra=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
     expect(extra).toBeDefined();dispatch(room,actor,extra!);
   }
   dispatch(room,actor,{type:'confirm_staged_attack'});activate(room,actor,source,ASHWATTHAMA_ANGER_ABILITY);clean(room);
   expect(hasAshwatthamaAngerDouble(s,actor)).toBe(true);
 }
 playActivate('p2');
 const vp:Record<string,number>={p1:20,p2:0,p3:30,p4:25,p5:22,p6:10,p7:5};for(const p of s.players){p.vp=vp[p.id]!;delete p.locationId;}
 s.round.activePhase='cleanup';delete s.modeState?.actionTurns;advanceAbilityPhase(s,'round_end',8);
 (room as unknown as {finalizeStandardRoundEnd():void}).finalizeStandardRoundEnd();
 expect(s.players.find(p=>p.id==='p2')?.status).toBe('eliminated');
 const w=s.abilityRuntime!.responseWindows.find(w=>w.event.playerId==='p2'&&w.choices.some(c=>c.abilityId===SAKURA_CORROSION_ABILITY))!;
 const choice=w.choices.find(c=>c.abilityId===SAKURA_CORROSION_ABILITY)!;
 dispatch(room,'p1',{type:'resolve_response',windowId:w.id,cardInstanceId:choice.cardInstanceId,abilityId:choice.abilityId});
 const d=s.abilityRuntime!.pendingDecision!,ordered=s.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone!=='removed_from_game'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='servant_skill');
 const index=ordered.findIndex(c=>c.instanceId===source);expect(index).toBeGreaterThanOrEqual(0);choose(room,'p1',[d.candidates[index]!]);clean(room);
 expect(s.cards.find(c=>c.instanceId===source)).toMatchObject({ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill'});
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;advanceAbilityPhase(s,'action',9);playActivate('p1');
 expect(s.abilityRuntime!.events.filter(e=>e.type==='ashwatthama_phase_committed'&&e.sourceCardId===source).map(e=>e.playerId)).toEqual(['p2','p1']);
 room=restoreMatchSession(room.serializeSession(),auth);expect(isDeferredAbilityRuntimeProvenanceValidForRestore(room.state)).toBe(true);
},60000);
it.each([false,true])('real Amakusa and Ushi copied Time Turn repeat, with genuine scarce discard=%s',(scarce)=>{
 let room=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
   startingMasterIds:['master.amakusa','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
   startingServantIds:['servant.ushiwakamaru','servant.ashwatthama','servant.artoriac','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(room);clean(room);let s=room.state;
 const roundOneSituation=s.currentSituationCardId!;
 (room as unknown as {discardRoundSituationAndEvents():void}).discardRoundSituationAndEvents();
 expect(s.situationDiscardPile).toContain(roundOneSituation);
 action(room,'p2',1);playPair(room,'p2','p2-'+ASHWATTHAMA_S3);clean(room);
 expect(s.abilityRuntime!.revealedServants).toContain('p2');
 delete s.modeState!.roundOpening;
 (room as unknown as {startRound(round:number,state:unknown,seat:number):void}).startRound(2,s,1);clean(room);
 const roundTwoSituation=s.currentSituationCardId!;expect(roundTwoSituation).toBeDefined();expect(roundTwoSituation).not.toBe(roundOneSituation);
 action(room,'p1',2);s.currentSituationCardId=roundTwoSituation;
 const leader='p1-master.amakusa.skill.s1a',original='p2-'+ASHWATTHAMA_S2;
 activate(room,'p1',leader,'amakusa.s1a.copy');expect(s.abilityRuntime!.pendingDecision?.candidates).toContain(original);choose(room,'p1',[original]);
 const copy=s.cards.find(c=>c.definitionId===ASHWATTHAMA_S2&&c.generatedBy===leader)!;
 const castle='p1-servant.ushiwakamaru.skill.sc-ushiwakamaru-2';
 dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:copy.instanceId,faceDown:false});
 dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:castle,faceDown:false});
 dispatch(room,'p1',{type:'confirm_staged_attack'});clean(room);
 expect(s.abilityRuntime!.attackPlayFacts?.filter(e=>[copy.instanceId,castle].includes(e.instanceId))).toHaveLength(2);
 activate(room,'p1',copy.instanceId,ASHWATTHAMA_TIME_ABILITY);
 if(scarce){
   action(room,'p2',2);s.currentSituationCardId=roundTwoSituation;
   playPair(room,'p2','p2-'+ASHWATTHAMA_S1);clean(room);
   activate(room,'p2','p2-'+ASHWATTHAMA_S1,ASHWATTHAMA_ANGER_ABILITY);
   expect(hasAshwatthamaAngerDouble(s,'p2')).toBe(true);
   s.players[0]!.locationId='shinto';
 }
 advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
 expect(room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:copy.instanceId,abilityId:ASHWATTHAMA_TIME_ABILITY}).ok).toBe(false);
 activate(room,'p1',castle,'sc-ushiwakamaru-2.castle');activate(room,'p1',castle,'sc-ushiwakamaru-2.replay');
 expect(s.abilityRuntime!.pendingDecision?.candidates).toContain(JSON.stringify([copy.instanceId,ASHWATTHAMA_TIME_ABILITY]));
 choose(room,'p1',[JSON.stringify([copy.instanceId,ASHWATTHAMA_TIME_ABILITY])]);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='ashwatthama_phase_committed'&&e.abilityId===ASHWATTHAMA_TIME_ABILITY)).toHaveLength(2);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(true);
 const repeated=s.abilityRuntime!.events.find(e=>e.type==='ashwatthama_phase_committed'&&e.details?.use?.startsWith('castle-invocation:'))!;
 expect(repeated).toBeDefined();expect(s.abilityRuntime!.processedEvents.filter(k=>k.startsWith('ashwatthama-castle-target:'))).toHaveLength(1);
 const erased=structuredClone(s),er=erased.abilityRuntime!;
 er.events=er.events.filter(e=>e.triggerEventId!==repeated.triggerEventId);
 er.processedEvents=er.processedEvents.filter(k=>!(k.startsWith('ashwatthama-phase-commit:')&&k.includes(repeated.triggerEventId!)));
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(erased)).toBe(false);
 (room as unknown as {discardRoundSituationAndEvents():void}).discardRoundSituationAndEvents();
 expect(s.situationDiscardPile).toContain(roundOneSituation);
 if(scarce){expect(s.burnedSituationCardIds).toContain(roundTwoSituation);expect(s.situationDiscardPile).not.toContain(roundTwoSituation);}else expect(s.situationDiscardPile).toContain(roundTwoSituation);
 delete s.modeState!.roundOpening;
 (room as unknown as {startRound(round:number,state:unknown,seat:number):void}).startRound(3,s,1);
 let first=s.abilityRuntime!.pendingDecision!;expect(first.target.id).toBe(ASHWATTHAMA_EXTRA_SITUATION_TARGET);expect(first.candidates).toContain(roundOneSituation);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;first=s.abilityRuntime!.pendingDecision!;
 choose(room,'p1',[roundOneSituation]);
 if(scarce){
   expect(s.abilityRuntime!.pendingDecision?.target.id).not.toBe(ASHWATTHAMA_EXTRA_SITUATION_TARGET);
   expect(s.extraActiveSituationCardIds).toEqual([roundOneSituation]);
   expect(s.abilityRuntime!.events.filter(e=>e.type==='ashwatthama_extra_situation_unavailable')).toHaveLength(1);
   expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:first.id,selectedIds:[roundOneSituation]}).ok).toBe(false);
   room=restoreMatchSession(room.serializeSession(),auth);expect(isDeferredAbilityRuntimeProvenanceValidForRestore(room.state)).toBe(true);
   return;
 }
 let second=s.abilityRuntime!.pendingDecision!;
 expect(second.target.id).toBe(ASHWATTHAMA_EXTRA_SITUATION_TARGET);expect(second.id).not.toBe(first.id);expect(second.candidates).toContain(roundTwoSituation);expect(second.candidates).not.toContain(roundOneSituation);
 expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:first.id,selectedIds:[roundOneSituation]}).ok).toBe(false);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;second=s.abilityRuntime!.pendingDecision!;
 choose(room,'p1',[roundTwoSituation]);expect(s.extraActiveSituationCardIds).toEqual([roundOneSituation,roundTwoSituation]);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='ashwatthama_extra_situation_chosen')).toHaveLength(2);
 room=restoreMatchSession(room.serializeSession(),auth);expect(isDeferredAbilityRuntimeProvenanceValidForRestore(room.state)).toBe(true);
},40000);
it('real Castle replay of copied Anger grants the same ×2 positive situation modifier, not ×4, and moves the actual active situation once',()=>{
 let room=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
   startingMasterIds:['master.amakusa','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
   startingServantIds:['servant.ushiwakamaru','servant.ashwatthama','servant.artoriac','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(room);clean(room);let s=room.state;
 action(room,'p2',1);playPair(room,'p2','p2-'+ASHWATTHAMA_S3);clean(room);expect(s.abilityRuntime!.revealedServants).toContain('p2');
 // Reorder one still-physical ordinary printed positive modifier to the top.
 const deck=s.situationDeck!,id=deck.find(x=>x==='situation.furious'||x==='situation.calm_before_storm')!;
 expect(id).toBeDefined();deck.splice(deck.indexOf(id),1);deck.unshift(id);
 next(room);s=room.state;expect(s.currentSituationCardId).toBe(id);
 action(room,'p1',2,true);const leader='p1-master.amakusa.skill.s1a',original='p2-'+ASHWATTHAMA_S1;
 activate(room,'p1',leader,'amakusa.s1a.copy');expect(s.abilityRuntime!.pendingDecision?.candidates).toContain(original);choose(room,'p1',[original]);
 const copy=s.cards.find(c=>c.definitionId===ASHWATTHAMA_S1&&c.generatedBy===leader)!;
 const castle='p1-servant.ushiwakamaru.skill.sc-ushiwakamaru-2';
 dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:copy.instanceId,faceDown:false});dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:castle,faceDown:false});dispatch(room,'p1',{type:'confirm_staged_attack'});clean(room);
 s.players[1]!.locationId='shinto';
 const powers=()=>projectCurrentPlayerPowerBreakdowns(room.state,['p1']).p1?.modifiers.filter(b=>b.source==='situation').map(b=>b.value)??[];
 expect(powers()).toContain(2);activate(room,'p1',copy.instanceId,ASHWATTHAMA_ANGER_ABILITY);expect(powers()).toContain(4);
 advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
 activate(room,'p1',castle,'sc-ushiwakamaru-2.castle');activate(room,'p1',castle,'sc-ushiwakamaru-2.replay');choose(room,'p1',[JSON.stringify([copy.instanceId,ASHWATTHAMA_ANGER_ABILITY])]);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='ashwatthama_phase_committed'&&e.abilityId===ASHWATTHAMA_ANGER_ABILITY&&e.controllerId==='p1')).toHaveLength(2);
 expect(powers()).toContain(4);expect(powers()).not.toContain(8);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;expect(powers()).toContain(4);expect(powers()).not.toContain(8);
 (room as unknown as {discardRoundSituationAndEvents():void}).discardRoundSituationAndEvents();
 expect(s.burnedSituationCardIds?.filter(x=>x===id)).toHaveLength(1);expect(s.situationDiscardPile).not.toContain(id);
},40000);