import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase,initializeActionTurns,skillCurrentlyFaceUp } from '../../src/ability/interpreter';
import { finishOpening,humans,dispatch,playPair } from '../acceptance/seven-roster-test-helpers';
import { clean } from './roche-draw-test-helpers';

const auth={persistenceSecret:'parvati-draw-authority',persistenceScope:'parvati-draw-authority'};
const S2='servant.parvati.skill.sc-parvati-2',S3='servant.parvati.skill.sc-parvati-3';
function table(){
 const m=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.amakusa','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.suzuka','servant.parvati','servant.artoriac','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(m);clean(m);return m;
}
function action(m:ReturnType<typeof table>,actor:string,round:number){
 const s=m.state;
 advanceAbilityPhase(s,'action',round);s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});delete s.modeState?.actionTurns;
 for(const p of s.players){p.locationId=p.id===actor?'shinto':'magic_workshop';p.mana=12;}
 initializeActionTurns(s);dispatch(m,actor,{type:'skip_normal_move'});
}
it('actual Amakusa-copied Parvati S2 on a Suzuka exhausted deck resumes the native keep-recycle and then the exact newly drawn card option',()=>{
 let m=table(),s=m.state;
 expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.p2?.['amakusa.memberSeat']).toBe(1);
 action(m,'p2',1);playPair(m,'p2','p2-'+S3);clean(m);
 expect(s.abilityRuntime!.revealedServants).toContain('p2');
 const original=s.cards.find(c=>c.instanceId==='p2-'+S2)!;
 expect(skillCurrentlyFaceUp(s,original)).toBe(true);
 action(m,'p1',2);
 const leader='p1-master.amakusa.skill.s1a';
 dispatch(m,'p1',{type:'activate_ability',cardInstanceId:leader,abilityId:'amakusa.s1a.copy'});
 const choice=s.abilityRuntime!.pendingDecision!;expect(choice.candidates).toContain(original.instanceId);
 dispatch(m,'p1',{type:'choose_target',decisionId:choice.id,selectedIds:[original.instanceId]});
 const copy=s.cards.find(c=>c.generatedBy===leader&&c.definitionId===S2)!;expect(copy).toBeDefined();
 // Bounded exhausted-deck preparation with the real physical production deck; no fake draw, target or source receipt.
 const emptied=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck');
 expect(emptied.length).toBeGreaterThan(1);
 for(const c of emptied){c.zone='discard';c.visibility={scope:'public'};}
 const before=s.abilityRuntime!.events.length;
 playPair(m,'p1',copy.instanceId);
 const keep=s.abilityRuntime!.pendingDecision!;
 expect(keep.interaction?.kind).toBe('automatic_recycle_keep_v1');
 expect(keep.context.sourceCardId).toBe(copy.instanceId);
 m=restoreMatchSession(m.serializeSession(),auth);s=m.state;
 dispatch(m,'p1',{type:'choose_target',decisionId:keep.id,selectedIds:[]});
 const decision=s.abilityRuntime!.pendingDecision;
 expect(decision?.target.id).toBe('parvati-imaginary-discard');
 const draw=s.abilityRuntime!.events.slice(before).filter(e=>e.type==='visual_deck_draw_committed'&&e.sourceCardId===copy.instanceId&&e.playerId==='p1');
 expect(draw).toHaveLength(1);
 expect(decision!.context.selections['parvati-drawn-card']).toEqual([draw[0]!.cardInstanceId]);
 m=restoreMatchSession(m.serializeSession(),auth);s=m.state;
 dispatch(m,'p1',{type:'choose_target',decisionId:decision!.id,selectedIds:['discard']});
 expect(s.cards.find(c=>c.instanceId===draw[0]!.cardInstanceId)?.zone).toBe('discard');
},20000);
it('a signed optional discard cannot substitute an older ordinary hand card for the real newly drawn entity',()=>{
 const m=table(),s=m.state;
 action(m,'p2',1);
 const source='p2-'+S2, before=s.abilityRuntime!.events.length;
 playPair(m,'p2',source);
 const d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('parvati-imaginary-discard');
 const draw=s.abilityRuntime!.events.slice(before).find(e=>e.type==='visual_deck_draw_committed'&&e.sourceCardId===source)!;
 expect(d.context.selections['parvati-drawn-card']).toEqual([draw.cardInstanceId]);
 const old=s.cards.find(c=>c.controllerPlayerId==='p2'&&c.zone==='hand'&&c.instanceId!==draw.cardInstanceId);
 expect(old).toBeDefined();
 d.context.selections['parvati-drawn-card']=[old!.instanceId];
 expect(()=>restoreMatchSession(m.serializeSession(),auth)).toThrow();
},15000);
