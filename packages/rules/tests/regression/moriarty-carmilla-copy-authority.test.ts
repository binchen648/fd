import { expect,it } from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,calculateCardPower} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
const TORTURE_CARD='servant.carmilla.skill.sc-carmilla-2',TORTURE=TORTURE_CARD+'.activate-opponent-dark-attack';
import {MORIARTY_S1,MORIARTY_S3,MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET,
 MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET,getActiveMoriartyPenCopy} from '../../src/ability/moriarty-abilities';
import {finishOpening,playPair} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'moriarty-carmilla-copy',persistenceScope:'moriarty-carmilla-copy'};
function setup(){
 const room=createMatchSession({...auth,seed:202724,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.carmilla','servant.atalanta','servant.arjuna','servant.tomoe','servant.kintoki','servant.jeanne']});
 finishOpening(room);const s=room.state;
 advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;s.round.prioritySeat=1;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId='miyama_town';p.mana=14;p.vp=8;}initializeActionTurns(s);
 const actor='p2',donorDef=TORTURE_CARD;
 const source=(owner:string,definition:string)=>s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===definition)!.instanceId;
 const send=(id:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{const res=room.dispatchPlayerAction(id,cmd);expect(res.ok,JSON.stringify({cmd,rejection:res.rejection})).toBe(true)};
 const amplify=(target:string)=>{
   const a=s.abilityRuntime!.pendingDecision!;expect(a.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
   send('p1',{type:'choose_target',decisionId:a.id,selectedIds:[a.candidates[0]!]});
   const b=s.abilityRuntime!.pendingDecision!;expect(b.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);expect(b.candidates).toContain(target);
   send('p1',{type:'choose_target',decisionId:b.id,selectedIds:[target]});
 };
 const pen=source('p1',MORIARTY_S3),donor=source(actor,donorDef);
 s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;send(actor,{type:'skip_normal_move'});
 playPair(room,actor,source(actor,'servant.carmilla.skill.sc-carmilla-3'));
 amplify(donor);
 s.round.prioritySeat=1;send('p1',{type:'skip_normal_move'});playPair(room,'p1',pen);
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p1',MORIARTY_S1));
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:MORIARTY_PEN_ABILITY});
 const d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(MORIARTY_PEN_TARGET);expect(d.candidates).toContain(donor);
 const handBefore=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId).sort();
 send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[donor]});
 expect(getActiveMoriartyPenCopy(s,pen)?.originalSkillId).toBe(donor);
 return {room,s,pen,source,send,amplify,handBefore};
}
it('copied Torture commits only an actual blind choice, preserves private slot, and returns actual ownership once',()=>{
 let {room,s,pen,source,send}=setup();
 let dark=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='card.cardq1'&&['deck','hand'].includes(c.zone))!;
 const shown=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.definitionId==='card.cardb1'&&['deck','hand'].includes(c.zone))!;
 expect(dark).toBeDefined();expect(shown).toBeDefined();
 for(const p of s.players)p.locationId=['p1','p3'].includes(p.id)?'miyama_town':'recon';
 expect(room.passPriority('p1').ok).toBe(true);s.round.prioritySeat=3;
 for(const c of [dark,shown]){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p3'};}
 send('p3',{type:'skip_normal_move'});send('p3',{type:'stage_attack_card',cardInstanceId:shown.instanceId,faceDown:false});
 const darkOptions=room.getPlayerView('p3').legalActions.filter(a=>a.type==='stage_attack_card'&&a.faceDown);
 const candidate=darkOptions.find(a=>a.type==='stage_attack_card'&&s.abilityRuntime!.pack.cards[s.cards.find(c=>c.instanceId===a.cardInstanceId)!.definitionId]?.cardType==='basic_attack');
 expect(candidate,darkOptions.map(a=>JSON.stringify(a)).join(';')).toBeDefined();
 dark=s.cards.find(c=>candidate?.type==='stage_attack_card'&&c.instanceId===candidate.cardInstanceId)!;send('p3',candidate! as Parameters<typeof room.dispatchPlayerAction>[1]);
 send('p3',{type:'confirm_staged_attack'});
 expect(room.passPriority('p3').ok).toBe(true);advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
 const cmd={type:'activate_ability' as const,cardInstanceId:pen,abilityId:TORTURE};
 expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(cmd));send('p1',cmd);
 let d=s.abilityRuntime!.pendingDecision!;expect(d.candidates.every(c=>c.startsWith('hidden-field-'))).toBe(true);
 const slot='hidden-field-'+s.cards.findIndex(c=>c.instanceId===dark.instanceId);expect(d.candidates).toEqual([slot]);
 for(const viewer of ['p1','p2','spectator:torture']){
   expect(room.projectToClientState(viewer).view.cards.some(c=>c.instanceId===dark.instanceId)).toBe(false);
 }
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 expect(room.dispatchPlayerAction('p3',{type:'choose_target',decisionId:d.id,selectedIds:[slot]}).ok).toBe(false);
 expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[dark.instanceId]}).ok).toBe(false);
 expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[]}).ok).toBe(true);
 expect(s.abilityRuntime!.events.some(e=>e.type==='moriarty_pen_native_declared'&&e.abilityId===TORTURE)).toBe(false);
 expect(room.dispatchPlayerAction('p1',cmd).ok).toBe(true);d=s.abilityRuntime!.pendingDecision!;
 expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[slot]}).ok).toBe(true);
 expect(s.cards.find(c=>c.instanceId===dark.instanceId)).toMatchObject({ownerPlayerId:'p3',controllerPlayerId:'p1',visibility:{scope:'public'}});
 expect(s.abilityRuntime!.cardState[dark.instanceId]).toMatchObject({faceDown:false,active:true});
 const facts=s.abilityRuntime!.attackPlayFacts!.filter(f=>f.instanceId===dark.instanceId);
 expect(facts).toHaveLength(1);expect(facts[0]).toMatchObject({faceDown:true,playerId:'p3'});
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 expect(s.cards.find(c=>c.instanceId===dark.instanceId)?.controllerPlayerId).toBe('p1');
 advanceAbilityPhase(s,'round_end',2);expect(s.cards.find(c=>c.instanceId===dark.instanceId)?.controllerPlayerId).toBe('p3');
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 const receipt=s.abilityRuntime!.events.find(e=>e.type==='carmilla_torture_combat_resolved'&&e.sourceCardId===pen)!;
 expect(receipt.details?.affectedControllerId).toBe('p3');receipt.details!.affectedControllerId='p4';
 expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
},30000);
