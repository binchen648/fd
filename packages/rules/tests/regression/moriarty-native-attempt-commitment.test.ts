import { beforeAll, describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import type { AbilityCommand } from '../../src/ability/types';
import {
  MORIARTY_AMPLIFY_CARD_TARGET, MORIARTY_AMPLIFY_SKILL_TARGET,
  MORIARTY_PEN_ABILITY, MORIARTY_PEN_TARGET, MORIARTY_S2, MORIARTY_S3,
  MORIARTY_PEN_COMMITTED, MORIARTY_PEN_ROUND_CLEANUP,
  getActiveMoriartyPenCopy, getMoriartyAmplifyForSkill, isSkillLockedByMoriartyPen,
} from '../../src/ability/moriarty-abilities';
import { calculateCardPower } from '../../src/ability/interpreter';
import { nativeRoundAttempt } from '../../src/ability/round-attempt-event';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';

const auth={persistenceSecret:'moriarty-actual-nursery-restart',persistenceScope:'moriarty-actual-nursery-restart'};

describe('Moriarty exact Pen commitment and Nursery attempt',()=>{
 let finalSnapshot:ReturnType<ReturnType<typeof createMatchSession>['serializeSession']>;
 let fixtureMs=0;
 beforeAll(()=>{
   const fixtureStart=performance.now();
   let room=createMatchSession({...auth,seed:73,preserveRosterOrder:true,randomizeInitialSeats:false,
      humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],startingBonusManaByPlayerId:{p1:18,p2:14,p3:14},
      startingMasterIds:['master.kirei','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:['servant.moriarty','servant.nursery','servant.artoria-alt','servant.drake','servant.ereshkigal','servant.tomoe','servant.kintoki']});
   finishOpeningSession(room);
   const source=(actor:string,definition:string)=>room.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===definition)!.instanceId;
   const pen=source('p1',MORIARTY_S3),original=source('p1',MORIARTY_S2);
   const nursery=source('p2','servant.nursery.skill.sc-nursery-1');
   const preferred:Record<string,string>={p1:pen,p2:nursery,p3:source('p3','servant.artoria-alt.skill.sc-artoria-alt-1')};
   const attempted=new Set<string>();
   let committed=false,restarted=false,secondPlayed=false,finished=false;
   let attachmentId:string|undefined;
   const attachments=new Map<string,string>();
   const send=(actor:string,command:AbilityCommand)=>{
     const result=room.dispatchPlayerAction(actor,command);
     expect(result.ok,JSON.stringify({actor,command,rejection:result.rejection,phase:room.state.round})).toBe(true);
   };
   for(let step=0;step<330&&!finished;step++){
     const s=room.state,r=s.abilityRuntime!;
     if(!restarted&&r.events.some(e=>e.type==='round_restarted_from_preparation')){
       restarted=true;attempted.clear();
       expect(committed).toBe(true);expect(nativeRoundAttempt(s)).toBe(1);
       expect(r.events.filter(e=>e.type==='round_restarted_from_preparation')).toEqual([
         expect.objectContaining({playerId:'p2',sourceCardId:nursery,roundNumber:1})]);
       expect(s.round).toMatchObject({roundNumber:1,activePhase:'preparation'});
       expect(s.cards.find(c=>c.instanceId===pen)?.zone).toBe('skill');
       expect(getActiveMoriartyPenCopy(s,pen)).toBeUndefined();
       expect(isSkillLockedByMoriartyPen(s,original)).toBe(true);
       expect(getMoriartyAmplifyForSkill(s,original)?.amplifyCardId).toBe(attachmentId);
       room=restoreMatchSession(room.serializeSession(),auth);
       // Bounded resources only: actual restart retains the first 7-mana cost.
       // Supply a legal 12-mana balance after authentic restore to exercise a
       // genuine second ordinary play, not an insufficient-mana rejection.
       room.state.players.find(p=>p.id==='p1')!.mana=12;
       continue;
     }
     if(restarted&&!secondPlayed&&r.attackPlayFacts?.some(f=>f.instanceId===pen&&!f.faceDown)){
       secondPlayed=true;
       expect(getActiveMoriartyPenCopy(s,pen)).toBeUndefined();
       expect(calculateCardPower(s,pen,0).value).toBe(11);
       expect(isSkillLockedByMoriartyPen(s,original)).toBe(true);
       expect(r.events.filter(e=>e.type===MORIARTY_PEN_COMMITTED)).toHaveLength(1);
     }
     if(s.round.roundNumber===2){
       expect(restarted&&secondPlayed).toBe(true);
       expect(r.events.filter(e=>e.type===MORIARTY_PEN_ROUND_CLEANUP&&e.roundNumber===1)).toHaveLength(1);
       expect(getMoriartyAmplifyForSkill(s,original)).toBeUndefined();
       expect(isSkillLockedByMoriartyPen(s,original)).toBe(false);
       expect(s.cards.find(c=>c.instanceId===attachmentId)?.zone).toBe('discard');
       // Preserve all real accepted targets and their original attachment ids.
       // Round cleanup must detach whichever physical skill actually leaves.
       const retired=[...attachments].filter(([id])=>s.cards.find(c=>c.instanceId===id)?.zone==='removed_from_game');
       expect(retired.map(([id])=>id)).toEqual(['p7-servant.kintoki.skill.sc-kintoki-1']);
       expect(room.logs.some(x=>(x.type==='attack_area_card_removed'||x.type==='spent_skill_removed_at_round_end')&&JSON.stringify(x).includes('p7-servant.kintoki.skill.sc-kintoki-1'))).toBe(true);
       for(const [id,amp] of retired){
         expect(getMoriartyAmplifyForSkill(s,id),id).toBeUndefined();
         expect(s.cards.find(c=>c.instanceId===amp)?.zone,id).toBe('discard');
       }
       finalSnapshot=room.serializeSession();
       finished=true;break;
     }
     if(s.round.activePhase==='round_end'){room.runUntilHumanInputOrStop();continue;}
     const d=r.pendingDecision,w=r.responseWindows[0];
     if(d){
       let picks=d.candidates.slice(0,d.min);
       if(d.target.id===MORIARTY_AMPLIFY_SKILL_TARGET){
         const target=d.context.selections.revealedPlayerId?.[0];
         if(target==='p1'){expect(d.candidates).toContain(original);picks=[original];}
         else {const inactive=d.candidates.find(id=>id!==preferred[target??'']);if(inactive)picks=[inactive];}
       }
       if(d.target.id===MORIARTY_PEN_TARGET){
         expect(d.candidates).toContain(original);picks=[original];
         send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:picks});
         committed=true;attachmentId=getMoriartyAmplifyForSkill(s,original)!.amplifyCardId;
         expect(getActiveMoriartyPenCopy(s,pen)?.attempt).toBe(0);
         expect(room.state.abilityRuntime!.events.filter(e=>e.type===MORIARTY_PEN_COMMITTED)).toHaveLength(1);
         // Removing both live ledgers from an otherwise authentic signed save
         // must no longer bypass the independent committed receipt.
         const mode=s.modeState!,copies=mode.moriartyPenCopies,locks=mode.moriartyPenLockedSkills;
         mode.moriartyPenCopies={};mode.moriartyPenLockedSkills={};
         try{expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();}
         finally{mode.moriartyPenCopies=copies;mode.moriartyPenLockedSkills=locks;}
         continue;
       }
       send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:picks});
       if(d.target.id===MORIARTY_AMPLIFY_SKILL_TARGET&&picks[0]){
         const att=getMoriartyAmplifyForSkill(room.state,picks[0]);
         expect(att).toBeDefined();attachments.set(picks[0],att!.amplifyCardId);
       }
       continue;
     }
     if(w){send(w.controllerId,{type:'decline_this_window',windowId:w.id});continue;}
     const actor=s.players.find(p=>p.seat===s.round.prioritySeat)!.id;
     const actions=room.getPlayerView(actor).legalActions;
     let command:AbilityCommand|undefined;
     if(s.round.activePhase==='advance'){
       const target=actor==='p4'?'miyama_town':['p1','p2','p3'].includes(actor)?'shinto':'recon';
       command=actions.find(a=>a.type==='deploy_player'&&a.locationId===target)??actions.find(a=>a.type==='deploy_player');
     }else if(s.round.activePhase==='action'){
       if(!restarted&&!committed&&actor==='p1'){
         const use=actions.find(a=>a.type==='activate_ability'&&a.cardInstanceId===pen&&a.abilityId===MORIARTY_PEN_ABILITY);
         if(use){send(actor,use);continue;}
       }
       command=actions.find(a=>a.type==='skip_normal_move');
       if(!command&&!attempted.has(actor)&&(!restarted||actor==='p1')){
         const play=actions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===preferred[actor]&&!a.faceDown);
         if(play){command=play;attempted.add(actor);}
       }
       if(!command)command=actions.find(a=>a.type==='confirm_staged_attack')??actions.find(a=>a.type==='complete_empty_regular_play')??
         actions.find(a=>a.type==='stage_attack_card'&&a.faceDown)??actions.find(a=>a.type==='stage_attack_card');
     }
     if(command)send(actor,command);else {
       const pass=room.passPriority(actor);
       expect(pass.ok,JSON.stringify({step,actor,phase:s.round,restarted,secondPlayed,committed,
         actions:actions.map(a=>a.type),pending:s.abilityRuntime!.pendingDecision?.target.id,
         windows:s.abilityRuntime!.responseWindows.map(w=>w.opens),hosts:s.abilityRuntime!.hostRequests,
         rejection:pass.rejection})).toBe(true);
     }
   }
   expect(finished).toBe(true);
   fixtureMs=performance.now()-fixtureStart;
 },30000);
 it('restores the complete real second-play and round-end signed history without reviving old commitments',()=>{
   const restoreStart=performance.now();
   expect(restoreMatchSession(finalSnapshot,auth).state.round.roundNumber).toBe(2);
   const restoreMs=performance.now()-restoreStart;
   console.info(`Moriarty fixture=${Math.round(fixtureMs)}ms restore=${Math.round(restoreMs)}ms total=${Math.round(fixtureMs+restoreMs)}ms`);
 },30000);
});

