import { expect,it } from 'vitest';
import { createPostOpeningSession,humans } from '../acceptance/seven-roster-test-helpers';
import { restoreMatchSession } from '../../src/match-session';
import { initializeActionTurns } from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import type {AbilityCommand,LegalAction } from '../../src/ability/types';
const CIEL='master.ciel',CREMATION=CIEL+'.skill.s2',actor='p1';
const auth={persistenceSecret:'ciel-mode-regression',persistenceScope:'ciel-mode-regression'};
function room(mana=8,unlock=true){
 const s=createPostOpeningSession({...auth,seed:73,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
   startingMasterIds:['master.ciel','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],startingServantIds:['servant.shakespeare','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
 const st=s.state;st.round.activePhase='action';st.round.prioritySeat=1;st.round.startingSeat=1;st.eventPlacements=[];st.currentSituationModifiers=[];delete st.currentSituationCardId;
 for(const p of st.players){p.locationId=p.id===actor?'miyama_town':'shinto';if(p.id===actor)p.mana=mana;}
 refreshDerivedCardPlayForbids(st);initializeActionTurns(st);
 if(unlock){const provider=st.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;expect(provider).toBeDefined();
   const grant=st.abilityRuntime!.pack.cards[provider.definitionId]!.abilities.find(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension'))!;
   expect(s.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:provider.instanceId,abilityId:grant.id}).ok).toBe(true);}
 const cremation=st.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===CREMATION)!;expect(cremation).toBeDefined();expect(cremation.zone).toBe('skill');
 expect(s.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);return {s,cremation};
}
const action=(id:string,extra=false)=>({type:'stage_attack_card',cardInstanceId:id,...(extra?{cremationMode:'additional'}:{})}) as AbilityCommand;
const extra=(a:LegalAction)=>a.type==='stage_attack_card'&&(a as LegalAction&{cremationMode?:string}).cremationMode==='additional';
it('at eight current mana, actual native Ciel source provides two different same-entity ordinary/additional offers',()=>{
 const {s,cremation}=room(8);
 const choices=s.getPlayerView(actor).legalActions.filter(a=>a.type==='stage_attack_card'&&a.cardInstanceId===cremation.instanceId);
 expect(choices,JSON.stringify({diag:s.getPlayerView(actor).playDiagnostics?.filter(d=>d.cardInstanceId===cremation.instanceId),def:s.state.abilityRuntime!.pack.cards[CREMATION],turn:s.state.round})).toContainEqual(action(cremation.instanceId));expect(choices.some(extra)).toBe(true);
});

function submit(s:ReturnType<typeof room>['s'],command:AbilityCommand){const r=s.dispatchPlayerAction(actor,command);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);}
const mana=(s:ReturnType<typeof room>['s'])=>s.state.players.find(p=>p.id===actor)!.mana;
it.each([7,8])('ordinary Cremation costs exactly one and occupies a normal slot at %s mana',(balance)=>{
 const {s,cremation}=room(balance);submit(s,action(cremation.instanceId));
 const offer=s.getPlayerView(actor).stagedAttacks!.find(x=>x.playerId===actor)!.cards[0]!;expect(offer.slotKind).toBe('ordinary');expect(offer.cremationMode).toBeUndefined();
 const dark=s.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&!extra(a))!;expect(dark).toBeDefined();submit(s,dark);submit(s,{type:'confirm_staged_attack'});
 expect(mana(s)).toBe(balance-1);expect(s.state.abilityRuntime!.playCounters!.attacksDeclaredByPlayer[actor]).toBe(2);
 expect(s.state.abilityRuntime!.cardState[cremation.instanceId]?.paidManaOnPlay).toBe(1);
});
it.each([[7,true],[8,false]])('rejects unqualified extra at mana=%s unlocked=%s atomically',(balance,unlocked)=>{
 const {s,cremation}=room(balance as number,unlocked as boolean);expect(s.getPlayerView(actor).legalActions.some(extra)).toBe(false);
 const before=s.getState();expect(s.dispatchPlayerAction(actor,action(cremation.instanceId,true)).ok).toBe(false);expect(s.getState()).toEqual(before);
});
it('same native entity extra slot costs 3, leaves two regular slots, signed stage resumes and cannot duplicate',()=>{
 let {s,cremation}=room(8);const id=cremation.instanceId;
 submit(s,action(id,true));const staged=s.getPlayerView(actor).stagedAttacks!.find(x=>x.playerId===actor)!.cards[0]!;
 expect(staged.slotKind).toBe('additional');expect(staged.cremationMode).toBe('additional');expect(mana(s)).toBe(8);
 expect(s.getPlayerView(actor).legalActions.some(a=>a.type==='confirm_staged_attack')).toBe(false);
 const before=s.getState();expect(s.dispatchPlayerAction(actor,action(id)).ok).toBe(false);expect(s.getState()).toEqual(before);
 s=restoreMatchSession(s.serializeSession(),auth);expect(s.getPlayerView(actor).stagedAttacks!.find(x=>x.playerId===actor)!.cards[0]!.cremationMode).toBe('additional');
 const regular=s.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&!extra(a))!;expect(regular).toBeDefined();
 const regularCost=s.getPlayerView(actor).cards.find(c=>c.instanceId===(regular as any).cardInstanceId)!.currentManaCost!;submit(s,regular);
 const dark=s.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&!extra(a))!;expect(dark).toBeDefined();submit(s,dark);
 submit(s,{type:'confirm_staged_attack'});expect(mana(s)).toBe(5-regularCost);expect(s.state.abilityRuntime!.playCounters!.attacksDeclaredByPlayer[actor]).toBe(2);
 expect(s.state.abilityRuntime!.cardState[id]?.paidManaOnPlay).toBe(3);expect(s.state.cards.filter(c=>c.definitionId===CREMATION)).toHaveLength(1);
},15000);

function place(s:ReturnType<typeof room>['s'],id:string){s.state.eventPlacements.push({ruleInstanceId:'event-rule-4000',locationId:'miyama_town',eventCardId:id,visibility:{scope:'public'},battleModifiers:[],victoryPoints:2});refreshDerivedCardPlayForbids(s.state);}
it.each([false,true])('actual Inspiration pricing runs after selected base, ordinary 0 vs extra 1 (%s)',extraMode=>{
 const {s,cremation}=room(8);place(s,'event.moon_holy_grail.inspiration');
 const seen=s.getPlayerView(actor).cards.find(c=>c.instanceId===cremation.instanceId)!;expect(seen.currentManaCost).toBe(0);expect(seen.cremationAdditionalManaCost).toBe(1);
 expect(s.getPlayerView('p2').cards.find(c=>c.instanceId===cremation.instanceId)?.cremationAdditionalManaCost).toBeUndefined();
 submit(s,action(cremation.instanceId,extraMode));
 const num=extraMode?2:1;for(let i=0;i<num;i++){const ordinary=s.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&!extra(a)&&s.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand')&&(extraMode&&i===0?!a.faceDown:!!a.faceDown))!;expect(ordinary).toBeDefined();submit(s,ordinary);}
 submit(s,{type:'confirm_staged_attack'});expect(s.state.abilityRuntime!.cardState[cremation.instanceId]?.paidManaOnPlay).toBe(extraMode?1:0);
});
it('shared event prohibition blocks both modes, and a newly imposed prohibition rejects an already staged selection atomically',()=>{
 const {s,cremation}=room(8);place(s,'event.moon_holy_grail.intimidation');
 expect(s.getPlayerView(actor).legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===cremation.instanceId)).toBe(false);
 const snap=s.getState();expect(s.dispatchPlayerAction(actor,action(cremation.instanceId,true)).ok).toBe(false);expect(s.getState()).toEqual(snap);
 s.state.eventPlacements=[];refreshDerivedCardPlayForbids(s.state);submit(s,action(cremation.instanceId,true));
 for(let i=0;i<2;i++){const ordinary=s.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&!extra(a)&&(i>0||!a.faceDown))!;submit(s,ordinary);}
 place(s,'event.moon_holy_grail.intimidation');const staged=s.getState();expect(s.getPlayerView(actor).legalActions.some(a=>a.type==='confirm_staged_attack')).toBe(false);expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(false);expect(s.getState()).toEqual(staged);submit(s,{type:'cancel_staged_attack'});
});
it('signed stale after mana falls below threshold cannot be confirmed; original mode remains available after cancel',()=>{
 let {s,cremation}=room(8);submit(s,action(cremation.instanceId,true));s.state.players[0]!.mana=7;
 s=restoreMatchSession(s.serializeSession(),auth);expect(s.getPlayerView(actor).legalActions.some(a=>a.type==='confirm_staged_attack')).toBe(false);
 const before=s.getState();expect(s.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok).toBe(false);expect(s.getState()).toEqual(before);
 submit(s,{type:'cancel_staged_attack'});expect(s.getPlayerView(actor).legalActions).toContainEqual(action(cremation.instanceId));
});
import {HeuristicPolicy,createAiPublicMemory,type AiOwnCardFact} from '../../src/ai';
import type {AbilityPlayerView} from '../../src/ability/types';
it('stock AI completes the selected native extra batch using two legal ordinary actions and real quote',()=>{
 const {s,cremation}=room(8);s.state.players.find(p=>p.id==='p2')!.locationId='miyama_town';submit(s,action(cremation.instanceId,true));
 const ai=new HeuristicPolicy();let committed=false;
 for(let i=0;i<7&&!committed;i++){
   const m=s.projectToClientState(actor);const cmd=ai.decide({playerId:actor,seat:1,seed:73,view:m.view,matchView:m,
    ownCardFacts:(s as unknown as {projectAiOwnCardFacts(v:AbilityPlayerView,p:string):Record<string,AiOwnCardFact>}).projectAiOwnCardFacts(m.view,actor),config:{difficulty:'standard'},memory:createAiPublicMemory(m)}).command;
   expect(cmd.type).not.toBe('pass_turn');if(cmd.type==='pass_turn')throw Error('AI halted with mandatory staged attack');submit(s,cmd);committed=cmd.type==='confirm_staged_attack';
 }
 expect(committed).toBe(true);expect(s.state.abilityRuntime!.cardState[cremation.instanceId]?.paidManaOnPlay).toBe(3);expect(s.state.abilityRuntime!.playCounters!.attacksDeclaredByPlayer[actor]).toBe(2);
});

it('stock AI retains the legal ordinary two-attack batch when Cremation extra is unavailable',()=>{
 const {s,cremation}=room(7,false);s.state.players.find(p=>p.id==='p2')!.locationId='miyama_town';
 expect(s.getPlayerView(actor).legalActions.some(extra)).toBe(false);
 submit(s,action(cremation.instanceId));
 const ai=new HeuristicPolicy();let committed=false;
 for(let i=0;i<7&&!committed;i++){
   const m=s.projectToClientState(actor);const cmd=ai.decide({playerId:actor,seat:1,seed:73,view:m.view,matchView:m,
    ownCardFacts:(s as unknown as {projectAiOwnCardFacts(v:AbilityPlayerView,p:string):Record<string,AiOwnCardFact>}).projectAiOwnCardFacts(m.view,actor),config:{difficulty:'standard'},memory:createAiPublicMemory(m)}).command;
   expect(cmd.type).not.toBe('pass_turn');expect('cremationMode' in cmd).toBe(false);
   if(cmd.type==='pass_turn')throw Error('AI halted with an ordinary staged attack');submit(s,cmd);committed=cmd.type==='confirm_staged_attack';
 }
 expect(committed).toBe(true);expect(s.state.abilityRuntime!.cardState[cremation.instanceId]?.paidManaOnPlay).toBe(1);
 expect(s.state.abilityRuntime!.playCounters!.attacksDeclaredByPlayer[actor]).toBe(2);
});
