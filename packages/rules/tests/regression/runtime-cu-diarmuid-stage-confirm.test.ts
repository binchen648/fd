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


const clauses = [
 ['servant.cu','sc-cu-3','sc-cu-3.gouging-soaring-spear'],
 ['servant.diarmuid','sc-diarmuid-1','sc-diarmuid-1.set-aside'],
] as const;
it.each(clauses.flatMap(row=>[false,true].map(accept=>[...row,accept] as const)))('%s asks before applying %s (%s), confirmed=%s', (servant,skill,ability,accept)=>{
 const {room,owner,opponent}=ready(servant,skill);
 const source=room.state.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId.endsWith(skill))!;
 const response=room.getPlayerView(owner).legalActions.find(a=>a.type==='resolve_response'&&a.cardInstanceId===source.instanceId&&a.abilityId===ability);
 expect(response?.type).toBe('resolve_response');
 if(response?.type!=='resolve_response') throw new Error('Missing optional response');
 const resumed=restoreMatchSession(room.serializeSession(),auth), before=[vp(resumed,owner),vp(resumed,opponent)];
 const r=resumed.state.abilityRuntime!;
 const initialRemoved=r.battleLoserSetAsideSkills?.length??0;
 const rng=r.randomState;
 expect(initialRemoved).toBe(0);
 expect(resumed.getPlayerView(opponent).legalActions.some(a=>a.type==='resolve_response'&&a.windowId===response.windowId)).toBe(false);
 const action=accept?response:{type:'decline_this_window' as const,windowId:response.windowId};
 expect(resumed.dispatchPlayerAction(opponent,action).ok).toBe(false);
 send(resumed,owner,action);
 const again=restoreMatchSession(resumed.serializeSession(),auth);
 expect(again.dispatchPlayerAction(owner,response).ok).toBe(false);
 if(servant==='servant.cu')expect([vp(again,owner),vp(again,opponent)]).toEqual([before[0]+(accept?1:0),before[1]-(accept?1:0)]);
 else expect(again.state.abilityRuntime!.battleLoserSetAsideSkills?.length??0).toBe(accept?1:0);
 if(!accept)expect(again.state.abilityRuntime!.randomState).toEqual(rng);
});

it.each([false, true])('keeps the actual pre-removal audience for a randomly sealed skill (public=%s)', wasPublic => {
 const {room,owner,opponent}=ready('servant.diarmuid','sc-diarmuid-1');
 const source=room.state.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId.endsWith('sc-diarmuid-1'))!;
 const skills=room.state.cards.filter(c=>c.ownerPlayerId===opponent&&c.zone==='skill'&&room.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='servant_skill');
 expect(skills.length).toBeGreaterThan(0);
 for(const c of skills){
   c.visibility=wasPublic ? {scope:'public'} : {scope:'owner_only',ownerPlayerId:opponent};
   const cs=room.state.abilityRuntime!.cardState[c.instanceId];
   if(cs) cs.faceDown=!wasPublic;
 }
 const response=room.getPlayerView(owner).legalActions.find(a=>a.type==='resolve_response'&&a.cardInstanceId===source.instanceId&&a.abilityId==='sc-diarmuid-1.set-aside');
 if(response?.type!=='resolve_response') throw new Error('Missing optional response');
 const resumed=restoreMatchSession(room.serializeSession(),auth);
 send(resumed,owner,response);
 const target=resumed.state.abilityRuntime!.battleLoserSetAsideSkills?.[0]?.targetCardId;
 expect(target).toBeDefined();
 if(!target) return;
 expect(resumed.state.cards.find(c=>c.instanceId===target)).toMatchObject({ownerPlayerId:opponent,zone:'removed_from_game'});
 const again=restoreMatchSession(resumed.serializeSession(),auth);
 for(const live of [resumed,again]) for(const viewer of [owner,opponent,'spectator:diarmuid']){
   const raw=JSON.stringify(live.projectToClientState(viewer));
   expect.soft(raw.includes(target),viewer).toBe(wasPublic||viewer===opponent);
 }
});
