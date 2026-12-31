import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase,initializeActionTurns,skillCurrentlyFaceUp } from '../../src/ability/interpreter';
import { finishOpening,humans,dispatch,playPair } from '../acceptance/seven-roster-test-helpers';
import { clean,entry,guide,top,stock,next } from './roche-draw-test-helpers';
import {DRAW_BONUS_FACT} from '../../src/ability/master-deck-draw-bonus';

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
 const r=s.abilityRuntime!,events=r.events,keys=r.processedEvents;
 const proof=events.find(e=>e.type==='parvati_imaginary_draw_discard_committed')!;
 expect(proof.cardInstanceId).toBe(draw[0]!.cardInstanceId);
 const previous=proof.cardInstanceId;proof.cardInstanceId='not-the-actual-base';
 expect(()=>restoreMatchSession(m.serializeSession(),auth)).toThrow();proof.cardInstanceId=previous!;
 r.events=events.filter(e=>!e.type.startsWith('parvati_imaginary_draw_')&&e.type!=='parvati_imaginary_formal_play');
 r.processedEvents=keys.filter(k=>!k.startsWith('parvati-imaginary-draw:'));
 expect(()=>restoreMatchSession(m.serializeSession(),auth)).toThrow();
 r.events=events;r.processedEvents=keys;
 expect(restoreMatchSession(m.serializeSession(),auth).state.cards.find(c=>c.instanceId===draw[0]!.cardInstanceId)?.zone).toBe('discard');
 next(m);m=restoreMatchSession(m.serializeSession(),auth);
 expect(m.state.cards.find(c=>c.instanceId===copy.instanceId)?.zone).toBe('removed_from_game');
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='parvati_imaginary_draw_finished'&&e.sourceCardId===copy.instanceId)).toHaveLength(1);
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

it('the actual Roche bonus draw remains in hand when Parvati discards only the base-drawn entity',()=>{
 let m=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.roche','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.parvati','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(m);entry(m);guide(m);
 dispatch(m,'p1',{type:'skip_normal_move'});
 let s=m.state;
 const token=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck'&&c.definitionId==='master.roche.skill.s2')!;
 expect(token).toBeDefined();top(m,token.instanceId);
 const source='p1-'+S2,before=s.abilityRuntime!.events.length;
 playPair(m,'p1',source);
 const rows=s.abilityRuntime!.events.slice(before).filter(e=>e.type===DRAW_BONUS_FACT&&e.sourceCardId===source);
 expect(rows.map(e=>e.details?.kind)).toEqual(['base','bonus']);
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d.target.id).toBe('parvati-imaginary-discard');expect(d.context.selections['parvati-drawn-card']).toEqual([token.instanceId]);
 m=restoreMatchSession(m.serializeSession(),auth);s=m.state;
 dispatch(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['discard']});
 expect(s.cards.find(c=>c.instanceId===token.instanceId)?.zone).toBe('discard');
 expect(s.cards.find(c=>c.instanceId===rows[1]!.cardInstanceId)?.zone).toBe('hand');
 m=restoreMatchSession(m.serializeSession(),auth);
 expect(m.state.cards.find(c=>c.instanceId===token.instanceId)?.zone).toBe('discard');
},15000);
it('a real Roche three-copy dispute may return the base card before the Parvati optional discard, never substituting a bonus draw',()=>{
 let m=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.roche','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.parvati','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(m);entry(m);const copies=stock(m,3);next(m);
 const normal=m.state.cards.filter(c=>c.ownerPlayerId==='p1'&&['deck','discard'].includes(c.zone)&&c.definitionId!=='master.roche.skill.s2').slice(0,5);
 expect(normal).toHaveLength(5);for(const c of normal){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}top(m,...normal.map(c=>c.instanceId));
 entry(m);top(m,...copies.map(c=>c.instanceId));m.state.players[0]!.vp=10;
 dispatch(m,'p1',{type:'skip_normal_move'});const source='p1-'+S2;playPair(m,'p1',source);
 const d=m.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');expect(d.candidates).toContain('pay');
 const base=m.state.abilityRuntime!.events.find(e=>e.type===DRAW_BONUS_FACT&&e.sourceCardId===source&&e.details?.kind==='base')!;
 expect(base.cardInstanceId).toBe(copies[0]!.instanceId);
 m=restoreMatchSession(m.serializeSession(),auth);dispatch(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['pay']});
 const basePhysical=m.state.cards.find(c=>c.instanceId===base.cardInstanceId)!;
 expect(basePhysical.zone).not.toBe('hand');
 expect(m.state.abilityRuntime!.pendingDecision?.target.id).not.toBe('parvati-imaginary-discard');
 expect(restoreMatchSession(m.serializeSession(),auth).state.cards.find(c=>c.instanceId===base.cardInstanceId)?.zone).toBe(basePhysical.zone);
},30000);
it('a truly generated and consumed Amakusa copy of Parvati’s third skill can settle its own physical triple-Magic batch',()=>{
 let m=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
  startingMasterIds:['master.amakusa','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
  startingServantIds:['servant.medea','servant.parvati','servant.artoriac','servant.tomoe','servant.kintoki','servant.jeanne','servant.suzuka']});
 finishOpening(m);clean(m);let s=m.state;
 action(m,'p2',1);playPair(m,'p2','p2-'+S3);clean(m);
 expect(s.abilityRuntime!.revealedServants).toContain('p2');
 next(m);s=m.state;
 const original=s.cards.find(c=>c.instanceId==='p2-'+S3)!;
 expect(original.zone).toBe('skill');expect(skillCurrentlyFaceUp(s,original)).toBe(true);
 action(m,'p1',s.round.roundNumber);
 const leader='p1-master.amakusa.skill.s1a';dispatch(m,'p1',{type:'activate_ability',cardInstanceId:leader,abilityId:'amakusa.s1a.copy'});
 const decision=s.abilityRuntime!.pendingDecision!;expect(decision.candidates).toContain(original.instanceId);
 dispatch(m,'p1',{type:'choose_target',decisionId:decision.id,selectedIds:[original.instanceId]});
 const copy=s.cards.find(c=>c.generatedBy===leader&&c.definitionId===S3)!;expect(copy).toBeDefined();
 playPair(m,'p1',copy.instanceId);clean(m);
 const basics=s.cards.filter(c=>c.ownerPlayerId==='p1'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.attributes.includes('\u9b54\u672f')).slice(0,3);
 expect(basics).toHaveLength(3);for(const c of basics){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 s.players.find(p=>p.id==='p1')!.mana=20;
 dispatch(m,'p1',{type:'activate_ability',cardInstanceId:copy.instanceId,abilityId:'sc-parvati-3.trishula-play'});
 dispatch(m,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:basics.map(c=>c.instanceId)});
 expect(s.abilityRuntime!.events.filter(e=>e.type==='parvati_trishula_magic_batch'&&e.sourceCardId===copy.instanceId)).toHaveLength(1);
 m=restoreMatchSession(m.serializeSession(),auth);expect(m.state.abilityRuntime!.events.filter(e=>e.type==='parvati_trishula_magic_batch'&&e.sourceCardId===copy.instanceId)).toHaveLength(1);
 next(m);m=restoreMatchSession(m.serializeSession(),auth);
 expect(m.state.cards.find(c=>c.instanceId===copy.instanceId)?.zone).toBe('removed_from_game');
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='parvati_trishula_magic_batch'&&e.sourceCardId===copy.instanceId)).toHaveLength(1);
},30000);
it('a second real on-play draw of the same native physical card cannot borrow a previous round’s START after proof/key deletion',()=>{
 let m=table();const source='p2-'+S2;
 for(let round=1;round<=2;round++){
  action(m,'p2',round);playPair(m,'p2',source);
  const d=m.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('parvati-imaginary-discard');
  dispatch(m,'p2',{type:'choose_target',decisionId:d.id,selectedIds:['keep']});
  if(round===1)next(m);
 }
 m=restoreMatchSession(m.serializeSession(),auth);
 const r=m.state.abilityRuntime!,events=r.events,keys=r.processedEvents;
 const formal=events.filter(e=>e.type==='parvati_imaginary_formal_play'&&e.sourceCardId===source);
 expect(formal.map(e=>e.roundNumber)).toEqual([1,2]);
 const second=formal[1]!,gone=events.filter(e=>e.triggerEventId===second.triggerEventId&&['parvati_imaginary_draw_started','parvati_imaginary_draw_finished'].includes(e.type));
 expect(gone).toHaveLength(2);
 r.events=events.filter(e=>!gone.includes(e));
 r.processedEvents=keys.filter(k=>!gone.some(e=>k.startsWith('parvati-imaginary-draw:')&&k.includes(JSON.stringify(e.type))&&k.includes(JSON.stringify(e.triggerEventId))));
 // The old first play and its real START remain untouched, but cannot prove the later draw.
 expect(()=>restoreMatchSession(m.serializeSession(),auth)).toThrow();
 r.events=events;r.processedEvents=keys;
 expect(restoreMatchSession(m.serializeSession(),auth).state.round.roundNumber).toBe(2);
},30000);