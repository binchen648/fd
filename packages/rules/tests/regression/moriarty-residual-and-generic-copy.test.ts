import { expect,it } from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {hasActiveEmiyaUbw,EMIYA_UBW_BUILD_ABILITY} from '../../src/ability/emiya-ubw';
import {MORIARTY_S1,MORIARTY_S3,MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET,
 MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET,getActiveMoriartyPenCopy} from '../../src/ability/moriarty-abilities';
import {finishOpening,playPair} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'moriarty-residual-generic',persistenceScope:'moriarty-residual-generic'};
function setup(role:'emiya'|'atalanta',emptyAtCopy=false){
 const room=createMatchSession({...auth,seed:202715,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.emiya','servant.atalanta','servant.arjuna','servant.tomoe','servant.kintoki','servant.jeanne']});
 finishOpening(room);const s=room.state;
 advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;s.round.prioritySeat=1;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId='miyama_town';p.mana=14;p.vp=8;}initializeActionTurns(s);
 const actor=role==='emiya'?'p2':'p3',donorDef=role==='emiya'?'servant.emiya.skill.sc-emiya-1':'servant.atalanta.skill.sc-atalanta-3';
 const source=(owner:string,definition:string)=>s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===definition)!.instanceId;
 const send=(id:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>expect(room.dispatchPlayerAction(id,cmd).ok,JSON.stringify(cmd)).toBe(true);
 const amplify=(target:string)=>{
   const a=s.abilityRuntime!.pendingDecision!;expect(a.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
   send('p1',{type:'choose_target',decisionId:a.id,selectedIds:[a.candidates[0]!]});
   const b=s.abilityRuntime!.pendingDecision!;expect(b.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);expect(b.candidates).toContain(target);
   send('p1',{type:'choose_target',decisionId:b.id,selectedIds:[target]});
 };
 const pen=source('p1',MORIARTY_S3),donor=source(actor,donorDef);
 s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;send(actor,{type:'skip_normal_move'});
 playPair(room,actor,source(actor,role==='emiya'?'servant.emiya.skill.sc-emiya-2':'servant.atalanta.skill.sc-atalanta-2'));
 amplify(donor);
 if(emptyAtCopy){const hands=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand');expect(hands.length).toBeGreaterThanOrEqual(1);
   for(const c of hands.slice(1))c.zone='deck';}
 s.round.prioritySeat=1;send('p1',{type:'skip_normal_move'});playPair(room,'p1',pen);
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p1',MORIARTY_S1));
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:MORIARTY_PEN_ABILITY});
 const d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(MORIARTY_PEN_TARGET);expect(d.candidates).toContain(donor);
 const handBefore=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId).sort();
 send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[donor]});
 expect(getActiveMoriartyPenCopy(s,pen)?.originalSkillId).toBe(donor);
 return {room,s,pen,source,send,amplify,handBefore};
}
it('copied UBW starts only its current residual, changes ordinary allowance and blocks a real Time Alter draw without replaying its prior construction',()=>{
 const {room,s,pen,source,send,handBefore}=setup('emiya');
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId).sort()).toEqual(handBefore);
 expect(s.abilityRuntime!.events.some(e=>e.sourceCardId===pen&&e.abilityId===EMIYA_UBW_BUILD_ABILITY)).toBe(false);
 expect(hasActiveEmiyaUbw(s,'p1')).toBe(true);
 expect(room.getPlayerView('p1').playSummary?.attackAllowance).toBe(4);
 // Arrange two actual owned hands; actual Time Alter then spends one and attempts the normal draw.
 const keep=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck').slice(0,2);
 for(const c of s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'))c.zone='deck';
 for(const c of keep){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 const time=source('p1','master.kiritsugu.skill.time-alter');
 send('p1',{type:'activate_ability',cardInstanceId:time,abilityId:'time-alter.action'});
 const d=s.abilityRuntime!.pendingDecision!;expect(d).toBeDefined();
 send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[d.candidates[0]!]});
 expect(s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')).toHaveLength(1);
 expect(s.abilityRuntime!.events.some(e=>e.type==='visual_deck_draw_committed'&&e.sourceCardId===time)).toBe(false);
 expect(hasActiveEmiyaUbw(s,'p1')).toBe(true);
 expect(hasActiveEmiyaUbw(restoreMatchSession(room.serializeSession(),auth).state,'p1')).toBe(true);
},30000);

it('copied UBW closes immediately after an actual legal empty-hand copy, without a forged build receipt',()=>{
 const {room,s,pen,handBefore}=setup('emiya',true);
 expect(handBefore).toHaveLength(0);
 expect(s.abilityRuntime!.cardState[pen]?.active).toBe(false);
 expect(hasActiveEmiyaUbw(s,'p1')).toBe(false);
 expect(s.abilityRuntime!.events.some(e=>e.type==='attack_closed'&&e.sourceCardId===pen&&e.abilityId==='sc-emiya-1.ubw-residual')).toBe(true);
 expect(s.abilityRuntime!.events.some(e=>e.sourceCardId===pen&&e.abilityId===EMIYA_UBW_BUILD_ABILITY)).toBe(false);
 expect(hasActiveEmiyaUbw(restoreMatchSession(room.serializeSession(),auth).state,'p1')).toBe(false);
},30000);

it('copied Atalanta generic phase VP and distinct future defeat penalty use actual original clauses without native role spoofing',()=>{
 const {room,s,pen,source,send,amplify}=setup('atalanta');
 const ability='servant.atalanta.skill.sc-atalanta-3.gain-vp';
 const before=s.players[0]!.vp;
 expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining({type:'activate_ability',cardInstanceId:pen,abilityId:ability}));
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:ability});
 expect(s.players[0]!.vp).toBe(before+3);
 for(const p of s.players)p.locationId=p.id==='p1'||p.id==='p4'?'miyama_town':'recon';
 expect(room.passPriority('p1').ok).toBe(true);
 s.round.prioritySeat=4;send('p4',{type:'skip_normal_move'});playPair(room,'p4',source('p4','servant.arjuna.skill.sc-arjuna-3'));
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p4','servant.arjuna.skill.sc-arjuna-2'));
 expect(room.passPriority('p4').ok).toBe(true);
 advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=1;
 for(let i=0;i<25&&s.round.activePhase==='battle';i++){
   const d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
   if(d)send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
   else if(w)send(w.controllerId,{type:'decline_this_window',windowId:w.id});
   else expect(room.passPriority(s.players.find(p=>p.seat===s.round.prioritySeat)!.id).ok).toBe(true);
 }
 const penalty=s.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.sourceCardId===pen&&e.abilityId==='servant.atalanta.skill.sc-atalanta-3.loss-penalty');
 expect(penalty).toHaveLength(1);expect(penalty[0]?.delta).toBe(-5);
 restoreMatchSession(room.serializeSession(),auth);
},30000);
