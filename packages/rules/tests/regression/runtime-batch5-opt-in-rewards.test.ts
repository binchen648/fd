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
function ready(servant:string,declare=true,opponents=1) {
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
 const opponentIds=others.slice(0,opponents).map(p=>p.id);
 room.state.eventPlacements=[];room.state.currentSituationModifiers=[];
 for(const p of room.state.players){p.locationId=p.id===owner.id||(servant==='servant.spartacus'&&opponentIds.includes(p.id))?'miyama_town':'magic_workshop';p.vp=10;p.mana=26;}
 const source=room.state.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId===servant+'.skill.sc-'+servant.slice(8)+'-2')!;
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
 initializeActionTurns(room.state);stage(owner.id,source.instanceId);
 if(servant==='servant.spartacus')for(const opponentId of opponentIds)stage(opponentId);
 expect(room.state.abilityRuntime!.cardState[source.instanceId]).toMatchObject({active:true,faceDown:false});
 advanceAbilityPhase(room.state,'battle',room.state.round.roundNumber);
 room.state.round.startingSeat=owner.seat;room.state.round.prioritySeat=owner.seat;
 const abilityId=servant==='servant.mechaeli'?'sc-mechaeli-2.uncontested-win':servant==='servant.spartacus'?'wounded-beast-roar-reward':undefined;
 if(declare&&abilityId)send(room,owner.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId});
 for(let n=0;n<7;n++){
   const p=room.state.players.find(p=>p.seat===room.state.round.prioritySeat)!;
   expect(room.passPriority(p.id).ok).toBe(true);
 }
 return {room,owner:owner.id,opponent:opponent.id,opponentIds};
}
const vp=(room:MatchSession,id:string)=>room.state.players.find(p=>p.id===id)!.vp;

it('Spartacus one real opponent auto-settles after declaration across signed restore',()=>{
 const {room,owner,opponent}=ready('servant.spartacus');
 expect(room.getPlayerView(owner).pendingDecision).toBeUndefined();
 expect(room.state.abilityRuntime!.responseWindows.some(w=>w.choices.some(c=>c.abilityId==='wounded-beast-roar-reward'))).toBe(false);
 const snapshot=Object.values(room.state.abilityRuntime!.trustedBattleResultSnapshots??{})
   .find(r=>r.battleParticipantIds?.includes(owner)&&r.battleParticipantIds.includes(opponent))!;
 expect(snapshot).toBeDefined();
 const power=(snapshot.battleParticipantPowers as Record<string,number>)[opponent]!;
 const amount=Math.floor(power/5);expect(amount).toBeGreaterThan(0);
 const award=room.state.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.abilityId==='wounded-beast-roar-reward.settle');
 expect(award).toHaveLength(1);
 expect(award[0]?.delta).toBe(amount);
 const resumed=restoreMatchSession(room.serializeSession(),auth);
 expect(resumed.getPlayerView(owner).pendingDecision).toBeUndefined();
 expect(vp(resumed,owner)).toBe(vp(room,owner));
});

it('Spartacus multiple real opponents requires choosing one and rejects an empty skip',()=>{
 const {room,owner,opponentIds}=ready('servant.spartacus',true,2);
 expect(opponentIds).toHaveLength(2);
 const decision=room.getPlayerView(owner).pendingDecision!;
 expect(decision).toMatchObject({min:1,max:1});
 expect([...decision.candidates].sort()).toEqual([...opponentIds].sort());
 const empty=room.dispatchPlayerAction(owner,{type:'choose_target',decisionId:decision.id,selectedIds:[]});
 expect(empty.ok).toBe(false);
 expect(room.getPlayerView(owner).pendingDecision?.id).toBe(decision.id);
 const restored=restoreMatchSession(room.serializeSession(),auth);
 expect(restored.getPlayerView(owner).pendingDecision).toMatchObject({
   id:decision.id,min:1,max:1,candidates:decision.candidates,
 });
 const snapshot=Object.values(restored.state.abilityRuntime!.trustedBattleResultSnapshots??{})
   .find(r=>r.battleParticipantIds?.includes(owner)&&opponentIds.every(id=>r.battleParticipantIds?.includes(id)))!;
 expect(snapshot).toBeDefined();
 const powers=snapshot.battleParticipantPowers as Record<string,number>;
 const chosen=decision.candidates.find(id=>Math.floor((powers[id]??0)/5)>0)!;
 expect(chosen).toBeDefined();
 const amount=Math.floor(powers[chosen]!/5);
 const before=vp(restored,owner);
 const result=restored.dispatchPlayerAction(owner,{type:'choose_target',decisionId:decision.id,selectedIds:[chosen]});
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(vp(restored,owner)).toBe(before+amount);
 expect(restored.getPlayerView(owner).pendingDecision).toBeUndefined();
});

it.each([false,true])('Mecha Eli solo win auto-settles only after combat declaration (%s)',declared=>{
 const {room,owner,opponent}=ready('servant.mechaeli',declared);
 const restored=restoreMatchSession(room.serializeSession(),auth);
 expect(restored.state.abilityRuntime!.responseWindows.some(w=>w.choices.some(c=>c.abilityId==='sc-mechaeli-2.uncontested-win'))).toBe(false);
 expect(restored.getPlayerView(opponent).legalActions.some(a=>a.type==='resolve_response')).toBe(false);
 const award=restored.state.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.abilityId==='sc-mechaeli-2.uncontested-win.settle');
 expect(award).toHaveLength(declared?1:0);
 if(declared)expect(award[0]?.delta).toBe(4);
 const again=restoreMatchSession(restored.serializeSession(),auth);
 expect(again.state.players.find(p=>p.id===owner)!.vp).toBe(restored.state.players.find(p=>p.id===owner)!.vp);
});
