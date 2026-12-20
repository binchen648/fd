import {expect,it} from 'vitest';
import {MatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import type {AbilityCommand} from '../../src/ability/types';

const seats=['p1','p2','p3','p4','p5','p6','p7'];
const auth={persistenceSecret:'batch5-optional-post-battle-signed',persistenceScope:'batch5-optional-post-battle'};
function send(room:MatchSession,playerId:string,cmd:AbilityCommand) {
 const result=room.dispatchPlayerAction(playerId,cmd);
 expect(result.ok,JSON.stringify({cmd,rejection:result.rejection})).toBe(true);
}
function ready(servant:string,skill:string) {
 const room=new MatchSession({...auth,seed:17,humanPlayerIds:seats,
   startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:[servant,'servant.artoriac','servant.artoria-alt','servant.achilles','servant.drake','servant.euryale','servant.tomoe']});
 for(let n=0;n<30;n++){
   const r=room.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
   if(!d&&!w)break;
   if(d)send(room,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
   else send(room,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
 }
 expect(room.state.players).toHaveLength(7);
 const owner=room.state.players.find(p=>p.servantCardId===servant)!, others=room.state.players.filter(p=>p.id!==owner.id);
 const opponent=others[0]!;
 room.state.eventPlacements=[];room.state.currentSituationModifiers=[];
 for(const p of room.state.players){p.locationId=p.id===owner.id?'miyama_town':'magic_workshop';p.vp=10;p.mana=26;}
 const source=room.state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId===servant+'.skill.'+skill)!;
 expect(source).toBeDefined();
 const pack=room.state.abilityRuntime!.pack;
 const stage=(id:string,sourceId?:string)=>{
   const state=room.state;
   state.round.prioritySeat=state.players.find(p=>p.id===id)!.seat;
   const basics=state.cards.filter(c=>c.ownerPlayerId===id&&['deck','hand'].includes(c.zone)&&pack.cards[c.definitionId]?.cardType==='basic_attack'&&c.definitionId!=='basic.preparation')
     .sort((a,b)=>Number(pack.cards[b.definitionId]!.cardFace.basePower)-Number(pack.cards[a.definitionId]!.cardFace.basePower));
   const picked=basics.slice(0,sourceId?1:2);for(const c of picked)c.zone='hand';
   send(room,id,{type:'skip_normal_move'});
   for(const cardInstanceId of [...(sourceId?[sourceId]:[]),...picked.map(c=>c.instanceId)])send(room,id,{type:'stage_attack_card',cardInstanceId,faceDown:false});
   send(room,id,{type:'confirm_staged_attack'});
 };
 advanceAbilityPhase(room.state,'action',room.state.round.roundNumber);
 room.state.players.find(p=>p.id===opponent.id)!.locationId='miyama_town';
 initializeActionTurns(room.state);stage(owner.id,source.instanceId);
 stage(opponent.id);
 expect(room.state.abilityRuntime!.cardState[source.instanceId]).toMatchObject({active:true,faceDown:false});
 advanceAbilityPhase(room.state,'battle',room.state.round.roundNumber);
 room.state.round.startingSeat=owner.seat;room.state.round.prioritySeat=owner.seat;
 for(let n=0;n<7;n++){
   const p=room.state.players.find(p=>p.seat===room.state.round.prioritySeat)!;
   const result=room.passPriority(p.id);expect(result.ok,JSON.stringify(result.rejection)).toBe(true); if(room.state.abilityRuntime!.responseWindows.length||room.state.abilityRuntime!.pendingDecision)break;
 }
 return {room,owner:owner.id,opponent:opponent.id};
}
const vp=(room:MatchSession,id:string)=>room.state.players.find(p=>p.id===id)!.vp;


it('R07 anchors the optional Spear response to that exact frozen battlefield result, not the global terminal',()=>{
 const {room,owner,opponent}=ready('servant.cu','sc-cu-3');
 const ability='sc-cu-3.gouging-soaring-spear';
 const source=room.state.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId==='servant.cu.skill.sc-cu-3')!;
 const w=room.state.abilityRuntime!.responseWindows.find(w=>w.choices.some(c=>c.cardInstanceId===source.instanceId&&c.abilityId===ability))!;
 expect(w?.event).toMatchObject({type:'after_battle_result_determined',battlefieldId:'miyama_town',
   battleParticipantIds:expect.arrayContaining([owner,opponent])});
 expect(w.event.id).toBe(w.event.resultId);
 expect(room.state.abilityRuntime!.processedEvents).not.toContain(`battle-phase:${room.state.round.roundNumber}:after_battle_ended`);
 const reopened=restoreMatchSession(room.serializeSession(),auth);
 const before=[vp(reopened,owner),vp(reopened,opponent)];
 const cmd=reopened.getPlayerView(owner).legalActions.find(a=>a.type==='resolve_response'&&a.windowId===w.id&&a.abilityId===ability)!;
 send(reopened,owner,cmd);
 const after=restoreMatchSession(reopened.serializeSession(),auth);
 expect([vp(after,owner),vp(after,opponent)]).toEqual([before[0]+1,before[1]-1]);
 expect(after.dispatchPlayerAction(owner,cmd).ok).toBe(false);
});

it('R07 Alice with two real battlefield results chooses only one for the shared Spear',()=>{
 const room=new MatchSession({...auth,seed:17,preserveRosterOrder:true,humanPlayerIds:seats,
   startingMasterIds:['master.alice','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:['servant.cu','servant.artoriac','servant.artoria-alt','servant.achilles','servant.drake','servant.euryale','servant.tomoe']});
 for(let n=0;n<30;n++){
   const r=room.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
   if(!d&&!w)break;
   if(d)send(room,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
   else send(room,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
 }
 const s=room.state,player=s.players.find(p=>p.id==='p1')!;
 s.round={...s.round,roundNumber:2,activePhase:'advance',prioritySeat:player.seat};
 for(const p of s.players){p.locationId=p.id==='p1'?'miyama_town':'magic_workshop';p.vp=10;}
 const origin=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.alice.skill.s1')!;
 send(room,'p1',{type:'activate_ability',cardInstanceId:origin.instanceId,abilityId:'alice.s1.deploy'});
 const deploy=s.abilityRuntime!.pendingDecision!;
 send(room,'p1',{type:'choose_target',decisionId:deploy.id,selectedIds:['shinto']});
 s.round.activePhase='battle';s.round.startingSeat=1;s.round.prioritySeat=7;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.players.find(p=>p.id==='p2')!.locationId='miyama_town';
 s.players.find(p=>p.id==='p3')!.locationId='shinto';
 const r=s.abilityRuntime!;
 r.roundTotalPowerAdjustments={round:2,byPlayer:{p1:50,p2:1,p3:1}};
 const spear=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.cu.skill.sc-cu-3')!;
 spear.zone='attack_area';spear.visibility={scope:'public'};
 r.cardState[spear.instanceId]={active:true,faceDown:false,playedRound:2};
 expect(room.passPriority('p7').ok).toBe(true);
 const primary=room.state.abilityRuntime!.pendingDecision;
 expect(primary).toMatchObject({controllerId:'p1',target:{id:'alice_primary_battlefield'},min:1,max:1,
   candidates:['miyama_town','shinto']});
 send(room,'p1',{type:'choose_target',decisionId:primary!.id,selectedIds:['miyama_town']});
 const choose=room.state.abilityRuntime!.pendingDecision;
 expect(choose?.target.id).toBe('alice_outcome_battlefield');
 expect(choose).toMatchObject({controllerId:'p1',min:0,max:1,candidates:['miyama_town','shinto']});
 const saved=restoreMatchSession(room.serializeSession(),auth);
 const before=['p1','p2','p3'].map(id=>vp(saved,id));
 send(saved,'p1',{type:'choose_target',decisionId:choose!.id,selectedIds:['shinto']});
 expect(['p1','p2','p3'].map(id=>vp(saved,id))).toEqual([before[0]!+1,before[1],before[2]!-1]);
 expect(saved.state.abilityRuntime!.responseWindows.some(x=>x.choices.some(c=>c.abilityId==='sc-cu-3.gouging-soaring-spear'))).toBe(false);
});
