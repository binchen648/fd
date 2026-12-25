import { addPhaseSeal } from './phase-gate-fixture';
import * as A from 'node:assert/strict';
import { it } from 'vitest';
import lib from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { projectAbilityState, advanceAbilityPhase, calculateCardPower, getLegalActions, dispatchAbilityCommand } from '../../src/ability/interpreter';
import { spendMana, notifyManaAdjusted } from '../../src/core/rule-overrides';
const SWORD='master.sieg.skill.s2', TOKEN=SWORD+'.counter', C=TOKEN+'.activate';
const MASTER='master.sieg', ASC=MASTER+'.skill.ascension', DRAGON=MASTER+'.skill.s1a';
const SH='servant.shakespeare', UNLOCK=SH+'.skill.sc-shakespeare-2', AB='sc-shakespeare-2.role-reversal';
const auth={persistenceSecret:'sieg-ascension-isolated',persistenceScope:'sieg-ascension'};
const chars=Object.values(lib.rules.characters);
const mids=[MASTER,...chars.filter(c=>c.kind==='master'&&c.id!==MASTER).slice(0,6).map(c=>c.id)];
const sids=[SH,...chars.filter(c=>c.kind==='servant'&&c.id!==SH&&lib.rules.decks[c.id]?.length===12).slice(0,6).map(c=>c.id)];
function create(){
 let session;for(let i=0;i<7;i++){
   const q=createMatchSession({...auth,seed:72,startingMasterIds:mids,startingServantIds:[...sids.slice(i),...sids.slice(0,i)],
        humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
   if(q.state.players.some(p=>p.masterCardId===MASTER&&p.servantCardId===SH)){session=q;break;}
 }
 A.ok(session);
 for(let i=0;i<24;i++){
   const r=session.state.abilityRuntime,d=r.pendingDecision,w=r.responseWindows[0]; if(!d&&!w)break;
   const x=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
   session.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id});A.equal(x.ok,true,JSON.stringify(x.rejection));
 }
 const s=session.state, owner=s.players.find(p=>p.masterCardId===MASTER),opponents=s.players.filter(p=>p.id!==owner.id);
 for(const p of s.players){delete p.locationId;p.mana=18;p.commandSpells=3;}
 owner.locationId='miyama_town';Object.assign(s.round,{activePhase:'action',prioritySeat:owner.seat});
 s.currentSituationModifiers=[];s.eventPlacements=[];
 s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],actionTurns:{version:1,round:s.round.roundNumber,
   byPlayer:{[owner.id]:{movement:'skipped',regularPlay:'pending'}}}};
 return {session,owner:owner.id,opponents:opponents.map(p=>p.id)};
}
const cmd=(session,id,c)=>{const q=session.dispatchPlayerAction(id,c);A.equal(q.ok,true,JSON.stringify(q.rejection));};
const player=(session,id)=>session.state.players.find(p=>p.id===id);
const source=(session,owner,id)=>session.state.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===id);
const rewardEvents=(session)=>session.state.abilityRuntime.events.filter(e=>e.abilityId===ASC+'.galvanism'&&e.type==='command_seals_adjusted');
const unlock=(session,owner)=>cmd(session,owner,{type:'activate_ability',cardInstanceId:source(session,owner,UNLOCK).instanceId,abilityId:AB});
const dragon=(session,owner)=>cmd(session,owner,{type:'activate_ability',cardInstanceId:source(session,owner,DRAGON).instanceId,abilityId:DRAGON+'.dragon-command'});

it('settles real matching-location mana against each opposing player once', () => {
 let {session,owner,opponents:[p2,p3,p4]}=create();
 unlock(session,owner);A.equal(source(session,owner,ASC).visibility.scope,'public');
 player(session,owner).locationId='magic_workshop';
 for(const id of [p2,p3])player(session,id).locationId='magic_workshop';
 player(session,p4).locationId='shinto';
 const spend=(id,x)=>spendMana(session.state,id,x);
 spend(p2,2);spend(p3,2);spend(p4,5);A.equal(rewardEvents(session).length,0);
 const p=player(session,p2),before=p.mana;p.mana-=2;notifyManaAdjusted(session.state,p2,before,p.mana,{requestedDelta:-2});
 spend(p2,0);A.equal(rewardEvents(session).length,0);
 player(session,p2).locationId='shinto';spend(p2,2);A.equal(rewardEvents(session).length,0);
 player(session,p2).locationId='magic_workshop';
 spend(p2,1);A.equal(rewardEvents(session).length,0);
 const saved=session.serializeSession();A.ok(saved.deferredRuntimeStateSeal.mac);session=restoreMatchSession(saved,auth);
 const st=session.state;st.round.prioritySeat=player(session,p2).seat;
 st.modeState={...st.modeState,actionTurns:{version:1,round:st.round.roundNumber,byPlayer:{[p2]:{movement:'pending',regularPlay:'pending'}}},
   terrainStateVersion:1,terrainAssignments:{}};
 const move=getLegalActions(session.state,p2).find(a=>a.type==='normal_move'&&a.manaCost===1);A.ok(move,JSON.stringify(getLegalActions(session.state,p2)));
 const oldMana=player(session,p2).mana;
 cmd(session,p2,move);
 A.equal(oldMana-player(session,p2).mana,1);
 A.equal(player(session,p2).locationId,move.locationId);
 A.equal(player(session,owner).commandSpells,4);A.equal(rewardEvents(session).length,1);
 A.equal(source(session,owner,ASC).visibility.scope,'public');
 const events=session.state.abilityRuntime.events;
 const grantIndex=events.findIndex(x=>x.type==='card_created'&&x.cardInstanceId===source(session,owner,ASC).instanceId&&x.playerId===owner);
 const rewardIndex=events.findIndex(x=>x.abilityId===ASC+'.galvanism'&&x.type==='command_seals_adjusted'&&x.sourceCardId===source(session,owner,ASC).instanceId);
 A.ok(grantIndex>=0&&rewardIndex>grantIndex);
 session=restoreMatchSession(session.serializeSession(),auth);
 A.equal(player(session,owner).commandSpells,4);
 player(session,p2).locationId='magic_workshop';spend(p2,4);A.equal(player(session,owner).commandSpells,4);
 spend(p3,2);A.equal(player(session,owner).commandSpells,5);
 const curr=session.state.round.roundNumber;advanceAbilityPhase(session.state,'action',curr+1,curr);
 spend(p2,5);A.equal(player(session,owner).commandSpells,6);
 const src=source(session,owner,ASC);src.zone='removed_from_game';
 spend(p3,4);A.equal(player(session,owner).commandSpells,6);
});
it.each([false,true])('applies Dragon Command synchronization in either unlock order (%s)', (dragonFirst)=>{
 let {session,owner}=create();
 let s=session.state;
 const find=(isBasic,attr)=>s.cards.find(c=>c.ownerPlayerId===owner&&s.abilityRuntime.pack.cards[c.definitionId]?.cardFace.attributes?.includes(attr)&&
    (s.abilityRuntime.pack.cards[c.definitionId]?.cardType==='basic_attack')===isBasic);
 const str='\u529b\u91cf', agi='\u8fc5\u6377', mag='\u9b54\u672f';
 const basic=find(true,str), other=find(true,agi)||find(true,mag);
 A.ok(basic);A.ok(other);
 const base=calculateCardPower(s,basic.instanceId).value, notStrength=calculateCardPower(s,other.instanceId).value;
 if(dragonFirst){dragon(session,owner);A.equal(calculateCardPower(s,basic.instanceId).value,base);unlock(session,owner);}
 else{
   unlock(session,owner);A.equal(calculateCardPower(s,basic.instanceId).value,base);
   player(session,owner).commandSpells=0;
   A.equal(session.dispatchPlayerAction(owner,{type:'activate_ability',cardInstanceId:source(session,owner,DRAGON).instanceId,abilityId:DRAGON+'.dragon-command'}).ok,false);
   A.equal(calculateCardPower(s,basic.instanceId).value,base);
   player(session,owner).commandSpells=3;dragon(session,owner);
 }
 A.equal(source(session,owner,ASC).visibility.scope,'public');
 A.equal(calculateCardPower(s,basic.instanceId).value,base+3);A.equal(calculateCardPower(s,other.instanceId).value,notStrength);
 session=restoreMatchSession(session.serializeSession(),auth);s=session.state;
 A.equal(calculateCardPower(s,basic.instanceId).value,base+3);
 const curr=s.round.roundNumber;advanceAbilityPhase(s,'action',curr+1,curr);
 A.equal(calculateCardPower(s,basic.instanceId).value,base);
});

it.each([[4,'paid',0],[3,'free',3],[9,'free',9],[0,'free',0]])('uses the real attack allowance for Balmung (%s mana, %s)', (mana,payment,after) => {
 let session=createMatchSession({...auth,seed:52,startingMasterIds:mids,startingServantIds:sids,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 for(let i=0;i<24;i++){
   const r=session.state.abilityRuntime,d=r.pendingDecision,w=r.responseWindows[0]; if(!d&&!w)break;
   const x=d?session.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
   session.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id});A.equal(x.ok,true,JSON.stringify(x.rejection));
 }
 let st=session.state,r=st.abilityRuntime;const actor=st.players.find(p=>p.masterCardId===MASTER).id, peer=st.players.find(p=>p.id!==actor).id;
 for(const p of st.players)delete p.locationId;
 Object.assign(st.players.find(p=>p.id===actor),{locationId:'shinto',mana});
 st.players.find(p=>p.id===peer).locationId='shinto';
 Object.assign(st.round,{activePhase:'action',prioritySeat:st.players.find(p=>p.id===actor).seat});
 st.eventPlacements=[];st.currentSituationModifiers=[];
 st.modeState={...st.modeState, actionTurns:{version:1,round:st.round.roundNumber,byPlayer:{[actor]:{movement:'skipped',regularPlay:'pending'}}}};
 for(const card of st.cards.filter(c=>c.controllerPlayerId===actor&&c.zone==='hand'))card.zone='deck';
 A.equal(st.cards.some(c=>c.definitionId===SWORD),false);
 const dragonInstance=st.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===DRAGON);A.ok(dragonInstance);
 st.players.find(p=>p.id===actor).mana=0;
 st.players.find(p=>p.id===actor).commandSpells=0;
 session.logs=[];session.replay=[];session.replaySnapshots=[];session.battleHistory=[];
 const send=(who,cmd)=>{const z=session.dispatchPlayerAction(who,cmd);A.equal(z.ok,true,JSON.stringify(z.rejection));};
 const act={type:'activate_ability',cardInstanceId:dragonInstance.instanceId,abilityId:DRAGON+'.dragon-command'};
 A.equal(session.dispatchPlayerAction(actor,act).ok,false);
 A.equal(st.cards.some(c=>c.definitionId===SWORD),false);
 st.players.find(p=>p.id===actor).commandSpells=3;
 send(actor,act);
 st=session.state;A.equal(st.players.find(p=>p.id===actor).mana,2);A.equal(st.players.find(p=>p.id===actor).commandSpells,2);
 const originals=st.cards.filter(c=>c.definitionId===SWORD);A.equal(originals.length,1);A.equal(originals[0].zone,'skill');
 const sword=originals[0].instanceId;
 A.equal(session.dispatchPlayerAction(actor,act).ok,false);
 session=restoreMatchSession(session.serializeSession(),auth);
 st=session.state;A.equal(st.cards.find(c=>c.instanceId===sword).zone,'skill');
 if(payment==='paid'){
   for(const [label,zone,foreign] of [['closed','skill',false],['stolen','attack_area',true],['discarded','discard',false]]){
     const edge=structuredClone(st), swordRow=edge.cards.find(c=>c.instanceId===sword);
     swordRow.zone=zone;
     if(foreign)swordRow.controllerPlayerId=peer;
     edge.abilityRuntime.cardState[sword]={active:zone==='attack_area',faceDown:false,playedRound:edge.round.roundNumber};
     advanceAbilityPhase(edge,'round_end');
     A.equal(edge.cards.find(c=>c.instanceId===sword).zone,'removed_from_game',label);
   }
   const clone=structuredClone(st);
   advanceAbilityPhase(clone,'round_end');
   A.equal(clone.cards.find(c=>c.instanceId===sword).zone,'removed_from_game');
   const previous=clone.round.roundNumber;advanceAbilityPhase(clone,'action',previous+1,previous);clone.round.prioritySeat=clone.players.find(p=>p.id===actor).seat;
   const next=dispatchAbilityCommand(clone,actor,act);A.equal(next.ok,true,JSON.stringify(next.rejection));
   A.equal(clone.cards.filter(c=>c.definitionId===SWORD).length,1);A.equal(clone.cards.find(c=>c.instanceId===sword).zone,'skill');
 }
 st.players.find(p=>p.id===actor).mana=mana;
 send(actor,{type:'stage_attack_card',cardInstanceId:sword});
 const original=session.state.abilityRuntime.pendingDecision;
 if(mana<4)A.equal(original.candidates.includes('paid'),false);
 A.equal(projectAbilityState(session.state,peer).pendingDecision,undefined);
 const save=session.serializeSession();A.ok(save.deferredRuntimeStateSeal?.mac);
 session=restoreMatchSession(save,auth);A.deepEqual(session.state.abilityRuntime.pendingDecision.candidates,original.candidates);
 A.equal(session.dispatchPlayerAction(peer,{type:'choose_target',decisionId:original.id,selectedIds:['free']}).ok,false);
 send(actor,{type:'choose_target',decisionId:original.id,selectedIds:[payment]});
 session=restoreMatchSession(session.serializeSession(),auth);
 send(actor,{type:'confirm_staged_attack'});
 st=session.state;r=st.abilityRuntime;
 A.equal(st.players.find(p=>p.id===actor).mana,after);
 A.equal(r.playCounters.attacksDeclaredByPlayer[actor],1);
 const granted=st.cards.filter(x=>x.definitionId===TOKEN);A.equal(granted.length,payment==='free'?1:0);
 A.ok(st.cards.find(c=>c.instanceId===sword).visibility.scope==='public');
 session=restoreMatchSession(session.serializeSession(),auth);
 A.equal(session.dispatchPlayerAction(actor,{type:'confirm_staged_attack'}).ok,false);
 if(payment==='paid') { const clone=structuredClone(session.state);advanceAbilityPhase(clone,'round_end');A.equal(clone.cards.find(c=>c.instanceId===sword).zone,'removed_from_game'); }
 if(payment==='free'){
   st=session.state;
   const isB='servant.billy.skill.sc-billy-2';
   A.ok(st.abilityRuntime.pack.cards[isB]);
   st.cards.push({instanceId:'sieg-counter-test-agility',definitionId:isB,ownerPlayerId:peer,controllerPlayerId:peer,zone:'attack_area',visibility:{scope:'public'}});
   st.abilityRuntime.cardState['sieg-counter-test-agility']={active:true,faceDown:false,playedRound:st.round.roundNumber};
   st.round.prioritySeat=st.players.find(p=>p.id===peer).seat;
   const token=st.cards.find(c=>c.definitionId===TOKEN&&c.ownerPlayerId===peer);
   const counter={type:'activate_ability' as const,cardInstanceId:token.instanceId,abilityId:C};
   if (mana===3) {
     const blocked=restoreMatchSession(session.serializeSession(),auth);
     addPhaseSeal(blocked.state,peer);
     const before=structuredClone(blocked.state);
     A.ok(!blocked.getPlayerView(peer).legalActions.some(a=>a.type==='activate_ability'&&a.abilityId===C));
     A.equal(blocked.dispatchPlayerAction(peer,counter).ok,false);
     A.deepEqual(blocked.state,before);
   }
   send(peer,counter);
   const decision=session.state.abilityRuntime.pendingDecision;
   A.deepEqual(decision.candidates,['sieg-counter-test-agility']);
   session=restoreMatchSession(session.serializeSession(),auth);
   if (mana===9) {
     const blocked=restoreMatchSession(session.serializeSession(),auth);
     addPhaseSeal(blocked.state,peer);
     const before=structuredClone(blocked.state);
     const stale={type:'choose_target' as const,decisionId:decision.id,selectedIds:['sieg-counter-test-agility']};
     A.equal(blocked.dispatchPlayerAction(peer,stale).ok,false);
     A.deepEqual(blocked.state,before);
     const cancelView=blocked.getPlayerView(peer);
     A.deepEqual(cancelView.pendingDecision!.candidates,[]);
     A.ok(cancelView.legalActions.some(a=>a.type==='choose_target' && a.decisionId===decision.id &&
       a.min===0 && a.max===0 && a.candidates.length===0));
     A.equal(blocked.dispatchPlayerAction(peer,{...stale,selectedIds:[]}).ok,true);
     A.equal(blocked.state.abilityRuntime!.pendingDecision,undefined);
     A.equal(blocked.state.abilityRuntime!.cardState['sieg-counter-test-agility']!.active,true);
     A.equal(blocked.dispatchPlayerAction(peer,stale).ok,false);
   }
   send(peer,{type:'choose_target',decisionId:decision.id,selectedIds:['sieg-counter-test-agility']});
   session=restoreMatchSession(session.serializeSession(),auth);
   A.equal(session.state.abilityRuntime.cardState['sieg-counter-test-agility'].active,false);
   A.equal(session.state.abilityRuntime.effectDefeats.filter(f=>f.sourceCardId===token.instanceId&&f.targetPlayerIds.includes(actor)).length,1);
   A.equal(session.dispatchPlayerAction(peer,{type:'choose_target',decisionId:decision.id,selectedIds:['sieg-counter-test-agility']}).ok,false);
 }
});
