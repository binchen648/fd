import {it,expect} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {finishOpening,humans,dispatch} from '../acceptance/seven-roster-test-helpers';
import {hasEffectDefeat} from '../../src/ability/effect-defeat';
const auth={persistenceSecret:'real-roche-dispute',persistenceScope:'real-roche-dispute'};
const owner='p1',def='master.roche.skill.s2',guide={type:'activate_ability' as const,cardInstanceId:'p1-master.roche.skill.s1a',abilityId:'roche.giant-guidance'};
function room(){const r=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.roche','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});finishOpening(r);entry(r);return r;}
type Room=ReturnType<typeof room>;
const owned=(r:Room,zone:string)=>r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone===zone);
function clean(r:Room){for(let i=0;i<30;i++){const a=r.state.abilityRuntime!,d=a.pendingDecision,w=a.responseWindows[0];if(!d&&!w)return;const x=d?r.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):r.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});expect(x.ok,JSON.stringify(x.rejection)).toBe(true);}throw Error('pending fixture');}
function entry(r:Room){const s=r.state;s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});for(const p of s.players){p.locationId=p.id===owner?'miyama_town':'shinto';p.mana=8;}r.advanceToNextDecision();clean(r);}
function top(r:Room,ids:string[]){const set=new Set(ids);const deck=ids.map(id=>r.state.cards.find(c=>c.instanceId===id)!);r.state.cards=[...deck,...r.state.cards.filter(c=>!set.has(c.instanceId))];}
function fixture(seals=3,vp=10,chosen:'third'|'other'|'none'='third',immune=false){const r=room();for(let i=0;i<3;i++){
 if(i){for(const c of owned(r,'hand')){c.zone='discard';c.visibility={scope:'public'};}r.state.round.activePhase='battle';r['finishBattleRound']();clean(r);expect(r['startNextRound']()).toBe(true);clean(r);const normal=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==def).slice(0,4);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}top(r,normal.map(c=>c.instanceId));entry(r);}
 expect(r.dispatchPlayerAction(owner,guide).ok).toBe(true);
 }
 const copies=owned(r,'deck').filter(c=>c.definitionId===def);expect(copies).toHaveLength(3);
 // Existing two physically generated copies in ordinary hand, bounded fixture; third enters through actual Caster search.
 for(const c of copies.slice(0,2)){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:owner};}
 const other=r.state.cards.find(c=>c.ownerPlayerId===owner&&c.zone==='deck'&&c.definitionId!==def)??r.state.cards.find(c=>c.ownerPlayerId===owner&&c.zone==='discard'&&c.definitionId!==def)!;other.zone='deck';other.visibility={scope:'owner_only',ownerPlayerId:owner};top(r,[copies[2]!.instanceId,other.instanceId]);
 const p=r.state.players.find(p=>p.id===owner)!;p.vp=vp;p.commandSpells=seals;p.mana=12;
 dispatch(r,owner,{type:'skip_normal_move'});const sourceId='p1-servant.artoriac.skill.sc-artoriac-2';dispatch(r,owner,{type:'stage_attack_card',cardInstanceId:sourceId});
 const supplement=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&owned(r,'hand').some(c=>c.instanceId===a.cardInstanceId&&c.definitionId!==def));expect(supplement).toBeDefined();dispatch(r,owner,supplement!);dispatch(r,owner,{type:'confirm_staged_attack'});
 dispatch(r,owner,{type:'activate_ability',cardInstanceId:sourceId,abilityId:'sc-artoriac-2.pay-x-look-x-plus-two',variables:{X:0}});
 const d=r.state.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(copies[2]!.instanceId);
 if(immune)r.state.abilityRuntime!.effectDefeatImmunityRoundByPlayer={p1:r.state.round.roundNumber};
 const res=r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:chosen==='none'?[]:chosen==='other'?[other.instanceId]:[copies[2]!.instanceId]});expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
 return {r,copies,other};}
const signed=(r:Room)=>restoreMatchSession(JSON.parse(JSON.stringify(r.serializeSession())),auth);
it('actual Caster third non-draw entry debits six immediately then waits for forced owner choice, before parent looked suffix',()=>{
 const {r,copies,other}=fixture();expect(r.state.players[0]!.vp).toBe(4);
 const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(d.candidates).toEqual(['pay','decline']);
 expect(owned(r,'hand').filter(c=>c.definitionId===def)).toHaveLength(3);expect(r.state.cards.find(c=>c.instanceId===other.instanceId)?.zone).toBe('looked_cards');
 const back=signed(r);expect(back.state.abilityRuntime!.pendingDecision?.id).toBe(d.id);expect(back.state.players[0]!.vp).toBe(4);
 const ok=back.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:['pay']});expect(ok.ok,JSON.stringify(ok.rejection)).toBe(true);
 expect(back.state.players[0]!.commandSpells).toBe(2);for(const c of copies)expect(back.state.cards.find(x=>x.instanceId===c.instanceId)?.zone).toBe('deck');expect(back.state.cards.find(c=>c.instanceId===other.instanceId)?.zone).toBe('discard');expect(hasEffectDefeat(back.state,owner)).toBe(false);
},30000);
import {DISPUTE_OPEN,DISPUTE_DONE,DISPUTE_PARENT_MOVE,validParticipantDisputeState,DISPUTE_HISTORY_PREFIX} from '../../src/ability/participant-dispute';
import {validatedParticipantDefeatAssignmentHistory,PARTICIPANT_DEFEAT_ASSIGNED,PARTICIPANT_DEFEAT_AUTHORIZED} from '../../src/ability/effect-defeat';
const kinds=[DISPUTE_OPEN,DISPUTE_DONE,DISPUTE_PARENT_MOVE,PARTICIPANT_DEFEAT_AUTHORIZED,PARTICIPANT_DEFEAT_ASSIGNED];
it('real declined choice survives pending signed restore and assigns participant defeat before all hand copies discard; parent suffix once',()=>{
 let {r,copies,other}=fixture();const pending=r.state.abilityRuntime!.pendingDecision!;r=signed(r);
 const out=r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:pending.id,selectedIds:['decline']});expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
 expect(r.state.players[0]!.vp).toBe(4);expect(r.state.players[0]!.commandSpells).toBe(3);expect(hasEffectDefeat(r.state,owner)).toBe(true);
 expect(r.state.abilityRuntime!.effectDefeats).toBeUndefined();expect(r.state.abilityRuntime!.participantEffectDefeats).toHaveLength(1);
 for(const c of copies)expect(r.state.cards.find(x=>x.instanceId===c.instanceId)?.zone).toBe('discard');expect(r.state.cards.find(c=>c.instanceId===other.instanceId)?.zone).toBe('discard');
 expect(r.state.abilityRuntime!.events.filter(e=>e.type===PARTICIPANT_DEFEAT_ASSIGNED)).toHaveLength(1);
 expect(r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:pending.id,selectedIds:['decline']}).ok).toBe(false);r=signed(r);expect(hasEffectDefeat(r.state,owner)).toBe(true);expect(r.state.players[0]!.vp).toBe(4);
},30000);
it('zero ordinary seals auto decline without a dead pending, VP floors at zero, assignment remains even immune',()=>{
 let {r,copies,other}=fixture(0,3);expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(r.state.players[0]!.vp).toBe(0);expect(r.state.players[0]!.commandSpells).toBe(0);
 expect(hasEffectDefeat(r.state,owner)).toBe(true);for(const c of copies)expect(r.state.cards.find(x=>x.instanceId===c.instanceId)?.zone).toBe('discard');expect(r.state.cards.find(c=>c.instanceId===other.instanceId)?.zone).toBe('discard');
 r.state.abilityRuntime!.effectDefeatImmunityRoundByPlayer={p1:r.state.round.roundNumber};expect(hasEffectDefeat(r.state,owner)).toBe(false);expect(r.state.abilityRuntime!.events.filter(e=>e.type===PARTICIPANT_DEFEAT_ASSIGNED)).toHaveLength(1);
 // All-round immunity structure tested by A2a; the actual assignment was committed before its application here.
 expect(validParticipantDisputeState(r.state)).toBe(true);
});
it('pending cannot be cancelled or undone, wrong owner and malformed selection cannot consume paid VP',()=>{
 let {r}=fixture();r=signed(r);const d=r.state.abilityRuntime!.pendingDecision!;const before=structuredClone(r.state);
 for(const c of [{type:'choose_target',decisionId:d.id,selectedIds:[]},{type:'choose_target',decisionId:d.id,selectedIds:['pay','decline']},{type:'choose_target',decisionId:d.id,selectedIds:['p2']},{type:'cancel_decision',decisionId:d.id},{type:'undo_step'}] as const)expect(r.dispatchPlayerAction(owner,c as any).ok).toBe(false);
 expect(r.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:['pay']}).ok).toBe(false);expect(r.state).toEqual(before);
});
it.each(['all-deleted','open-deleted','vp-deleted','pending-deleted','wrong-suffix','wrong-source','wrong-cohort','wrong-candidates'] as const)('true signed pending rejects %s tampering',variant=>{
 const {r}=fixture(),d=r.state.abilityRuntime!.pendingDecision!,a=r.state.abilityRuntime!,m=d.interaction!;
 if(variant==='all-deleted'){a.events=a.events.filter(e=>e.type!==DISPUTE_OPEN&&e.triggerEventId!==(m as any).episodeId);delete a.pendingDecision;}
 else if(variant==='open-deleted')a.events=a.events.filter(e=>e.type!==DISPUTE_OPEN);
 else if(variant==='vp-deleted')a.events=a.events.filter(e=>e.triggerEventId!==(m as any).episodeId);
 else if(variant==='pending-deleted')delete a.pendingDecision;
 else if(variant==='wrong-suffix')d.remainingEffects=[];
 else if(variant==='wrong-source')m.sourceCardInstanceId=guide.cardInstanceId;
 else if(variant==='wrong-cohort')(m as any).cohort.pop();
 else d.candidates=['decline'];
 expect(()=>signed(r)).toThrow();if(a.pendingDecision){const before=structuredClone(r.state);expect(r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:['pay']}).ok).toBe(false);expect(r.state).toEqual(before);}
},30000);
it('actual owner and three audience views do not expose private dispute receipts or looked selection in raw response/log',()=>{
 const {r,other}=fixture(),d=r.state.abilityRuntime!.pendingDecision!,selected=d.context.selections.chosen_card![0]!;
 const episode=(d.interaction as any).episodeId;const privateVp=r.state.abilityRuntime!.events.find(e=>e.type==='victory_points_committed'&&e.triggerEventId===episode);expect(privateVp?.sourceCardId).toBe(selected);expect(privateVp?.visibility).toBe(owner);
 expect(r.getPlayerView('p2').cards.some(c=>c.instanceId===other.instanceId)).toBe(false);
 for(const log of r.logs.filter(l=>l.type==='dispatch_ok'&&(l.payload?.command as any)?.type==='choose_target'))expect(JSON.stringify(log.payload?.command)).not.toContain(selected);
 for(const viewer of [owner,'p2','spectator']){const v=r.getPlayerView(viewer);for(const k of kinds)expect(JSON.stringify(v)).not.toContain(k);if(viewer!==owner)expect(v.pendingDecision).toBeUndefined();}
 const out=r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:['pay']});expect(out.ok,JSON.stringify(out.rejection)).toBe(true);for(const k of kinds)expect(JSON.stringify(out.events)).not.toContain(k);
 for(const k of kinds)expect(JSON.stringify(r.logs)).not.toContain(k);
 const a=signed(r);a.state.round.activePhase='preparation';a.state.round.prioritySeat=2;const pass=a.passPriority('p2');expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);for(const k of [...kinds,selected,episode])expect(JSON.stringify(pass.events)).not.toContain(k);
 for(const k of [selected,episode])expect(JSON.stringify(out.events)).not.toContain(k);
 for(const viewer of [owner,'p2','spectator']){const v=a.getPlayerView(viewer);expect(JSON.stringify(v)).not.toContain(episode);if(viewer!==owner)expect(JSON.stringify(v)).not.toContain(selected);}
 const b=signed(r);b.state.round.activePhase='advance';b.state.round.prioritySeat=2;delete b.state.players.find(p=>p.id==='p2')!.locationId;
 const deploy=b['legalDeploymentActions']('p2').find(c=>c.type==='deploy_player');expect(deploy).toBeDefined();
 const reply=b.dispatchPlayerAction('p2',deploy!);expect(reply.ok,JSON.stringify(reply.rejection)).toBe(true);for(const k of [...kinds,selected,episode])expect(JSON.stringify(reply.events)).not.toContain(k);
},30000);

import {actualSealUsedThisRound} from '../../src/ability/actual-seal-use';
import {pruneProcessedRound} from '../../src/do-incremental-capture';
it('last seal payment is a real fee not an ordinary use, signed completion stays once and independent witness survives old round prune',()=>{
 let {r}=fixture(1);const d=r.state.abilityRuntime!.pendingDecision!;const round=r.state.round.roundNumber;
 expect(r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:['pay']}).ok).toBe(true);
 expect(r.state.players[0]!.commandSpells).toBe(0);expect(actualSealUsedThisRound(r.state,owner)).toBe(false);
 const keys=r.state.abilityRuntime!.processedEvents.filter(e=>e.startsWith(DISPUTE_HISTORY_PREFIX));expect(keys).toHaveLength(1);
 expect(pruneProcessedRound(r.state.abilityRuntime!.processedEvents,round)).toContain(keys[0]);r=signed(r);
 expect(r.state.abilityRuntime!.events.filter(e=>e.type===DISPUTE_DONE)).toHaveLength(1);expect(r.state.players[0]!.commandSpells).toBe(0);
},30000);
it.each(['event-chain','independent-key','duplicate-key'] as const)('completed paid episode strict signed witness rejects deletion/tamper of %s',variant=>{
 const {r}=fixture();const d=r.state.abilityRuntime!.pendingDecision!,episode=(d.interaction as any).episodeId;
 expect(r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:['pay']}).ok).toBe(true);expect(validParticipantDisputeState(r.state)).toBe(true);
 const a=r.state.abilityRuntime!,key=a.processedEvents.find(e=>e.startsWith(DISPUTE_HISTORY_PREFIX))!;
 if(variant==='event-chain')a.events=a.events.filter(e=>e.resultId!==episode&&e.triggerEventId!==episode);
 else if(variant==='independent-key')a.processedEvents=a.processedEvents.filter(e=>e!==key);
 else a.processedEvents.push(key);
 expect(()=>signed(r)).toThrow();
},30000);
it('actual AI controller resolves a committed forced dispute via existing owner options, no private command payload',()=>{
 const {r}=fixture(),pending=r.state.abilityRuntime!.pendingDecision!,privateIds=[(pending.interaction as any).episodeId,pending.context.selections.chosen_card![0]!];r.humanPlayerIds.splice(r.humanPlayerIds.indexOf(owner),1);const before=r.logs.length;
 for(let i=0;i<5&&r.state.abilityRuntime!.pendingDecision;i++)r.stepAiOnce();expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(owned(r,'hand').filter(c=>c.definitionId===def)).toHaveLength(0);
 for(const log of r.logs.slice(before).filter(l=>l.type==='ai_decision'))for(const id of ['selectedIds',...privateIds])expect(JSON.stringify(log.payload)).not.toContain(id);
});
it.each(['none','other'] as const)('actual Caster %s choice never crosses the third-card threshold or charges VP',chosen=>{
 const {r}=fixture(3,10,chosen);expect(owned(r,'hand').filter(c=>c.definitionId===def)).toHaveLength(2);expect(r.state.players[0]!.vp).toBe(10);expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(r.state.abilityRuntime!.events.filter(e=>e.type===DISPUTE_OPEN)).toHaveLength(0);
});
it('validated assignment history distinguishes paid, assigned with immunity, and wrong owner',()=>{
 let r=fixture().r;const d=r.state.abilityRuntime!.pendingDecision!;expect(validatedParticipantDefeatAssignmentHistory(r.state,owner,def,'roche.betrayal.dispute')).toBe(false);
 expect(r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:['pay']}).ok).toBe(true);r=signed(r);expect(validatedParticipantDefeatAssignmentHistory(r.state,owner,def,'roche.betrayal.dispute')).toBe(false);
 r=fixture(0,3,'third',true).r;expect(hasEffectDefeat(r.state,owner)).toBe(false);expect(validatedParticipantDefeatAssignmentHistory(r.state,owner,def,'roche.betrayal.dispute')).toBe(true);expect(validatedParticipantDefeatAssignmentHistory(r.state,'p2',def,'roche.betrayal.dispute')).toBe(false);
});
it('actual forced decline while bounded all-round immunity already holds records assignment history without effective defeat',()=>{
 const {r}=fixture(0,3,'third',true);expect(r.state.players[0]!.vp).toBe(0);expect(hasEffectDefeat(r.state,owner)).toBe(false);
 expect(r.state.abilityRuntime!.participantEffectDefeats).toHaveLength(1);expect(r.state.abilityRuntime!.events.filter(e=>e.type===PARTICIPANT_DEFEAT_ASSIGNED)).toHaveLength(1);
 expect(validParticipantDisputeState(r.state)).toBe(true);
});
it('completed actual Caster episode is historical after bounded later changes to an old looked leftover and native controller',()=>{
 const {r,other}=fixture();const d=r.state.abilityRuntime!.pendingDecision!;
 expect(r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:['pay']}).ok).toBe(true);
 // Bounded later ownership fixture, not a simulated Chiron command.
 const old=r.state.cards.find(c=>c.instanceId===other.instanceId)!;old.ownerPlayerId='p2';old.controllerPlayerId='p2';old.visibility={scope:'owner_only',ownerPlayerId:'p2'};
 expect(validParticipantDisputeState(r.state)).toBe(true);const restored=signed(r);expect(restored.state.cards.find(c=>c.instanceId===other.instanceId)?.ownerPlayerId).toBe('p2');
});
it.each(['missing','wrong','reordered','paid-move-deleted'] as const)('signed completed episode rejects %s parent or paid movement proof',variant=>{
 const {r}=fixture();const d=r.state.abilityRuntime!.pendingDecision!,m=d.interaction as any;
 expect(r.dispatchPlayerAction(owner,{type:'choose_target',decisionId:d.id,selectedIds:['pay']}).ok).toBe(true);
 const a=r.state.abilityRuntime!,i=a.events.findIndex(e=>e.type===DISPUTE_PARENT_MOVE);
 expect(i).toBeGreaterThan(0);
 if(variant==='missing')a.events.splice(i,1);
 else if(variant==='wrong')a.events[i]!.details!.original='[]';
 else if(variant==='reordered'){const [row]=a.events.splice(i,1);a.events.splice(i+1,0,row!);}
 else {const j=a.events.findIndex(e=>e.type==='visual_card_transition_committed'&&e.sourceCardId===m.sourceCardInstanceId&&e.fromZone==='hand'&&e.toZone==='deck');expect(j).toBeGreaterThan(i);a.events.splice(j,1);}
 expect(()=>signed(r)).toThrow();
},30000);