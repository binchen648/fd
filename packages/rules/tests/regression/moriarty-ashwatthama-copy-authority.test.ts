import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns,calculateCardPower} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {ASHWATTHAMA_S1,ASHWATTHAMA_S2,ASHWATTHAMA_S3,ASHWATTHAMA_ANGER_ABILITY,
  ASHWATTHAMA_CURSE_ABILITY,ASHWATTHAMA_CURSE_TARGET,ASHWATTHAMA_TIME_ABILITY,
  ASHWATTHAMA_EXTRA_SITUATION_TARGET,ASHWATTHAMA_DUST_ABILITY,ASHWATTHAMA_DUST_TARGET,
  ashwatthamaDustBonus,hasAshwatthamaAngerDouble,hasAshwatthamaBurnAllSituations,
  hasAshwatthamaExtraSituationDue} from '../../src/ability/ashwatthama-abilities';
import {MORIARTY_S1,MORIARTY_S3,MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET,
  MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET,getActiveMoriartyPenCopy} from '../../src/ability/moriarty-abilities';
import {finishOpening,playPair,rejectAtomically} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'moriarty-ash-copy',persistenceScope:'moriarty-ash-copy'};
function setup(donorDef:string){
 let room=createMatchSession({...auth,seed:202706,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.ashwatthama','servant.chloe','servant.drake','servant.tomoe','servant.kintoki','servant.jeanne']});
 finishOpening(room);let s=room.state;
 advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;s.round.prioritySeat=1;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId='miyama_town';p.mana=20;p.vp=8;}initializeActionTurns(s);
 const id=(owner:string,def:string)=>s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===def)!.instanceId;
 const send=(actor:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
   const result=room.dispatchPlayerAction(actor,cmd);expect(result.ok,JSON.stringify({actor,cmd,rejection:result.rejection})).toBe(true);s=room.state;
 };
 const amplify=(target:string)=>{
   const a=s.abilityRuntime!.pendingDecision!;expect(a.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
   send('p1',{type:'choose_target',decisionId:a.id,selectedIds:[a.candidates[0]!]});
   const b=s.abilityRuntime!.pendingDecision!;expect(b.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);expect(b.candidates).toContain(target);
   send('p1',{type:'choose_target',decisionId:b.id,selectedIds:[target]});
 };
 const donor=id('p2',donorDef),pen=id('p1',MORIARTY_S3),reveal=id('p2',donorDef===ASHWATTHAMA_S2?ASHWATTHAMA_S3:ASHWATTHAMA_S2);
 s.round.prioritySeat=2;send('p2',{type:'skip_normal_move'});playPair(room,'p2',reveal);amplify(donor);
 expect(s.cards.find(c=>c.instanceId===donor)?.zone).toBe('skill');
 s.round.prioritySeat=1;send('p1',{type:'skip_normal_move'});playPair(room,'p1',pen);
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(id('p1',MORIARTY_S1));
 const paid=s.abilityRuntime!.cardState[pen]!.paidManaOnPlay;
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:MORIARTY_PEN_ABILITY});
 const d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(MORIARTY_PEN_TARGET);expect(d.candidates).toContain(donor);
 send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[donor]});
 const copy=getActiveMoriartyPenCopy(s,pen)!;expect(copy.originalSkillId).toBe(donor);
 expect(s.cards.find(c=>c.instanceId===pen)?.definitionId).toBe(MORIARTY_S3);
 expect(s.abilityRuntime!.cardState[pen]!.paidManaOnPlay).toBe(paid);
 const restore=()=>{room=restoreMatchSession(room.serializeSession(),auth);s=room.state;};
 const activate=(abilityId:string)=>{
   expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining({type:'activate_ability',cardInstanceId:pen,abilityId}));
   send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId});
 };
 const declaration=(abilityId:string)=>{
   const rows=s.abilityRuntime!.events.filter(e=>e.type==='ashwatthama_phase_committed'&&e.sourceCardId===pen&&e.abilityId===abilityId);
   expect(rows).toHaveLength(1);expect(rows[0]?.details?.copyReceiptId).toBe(copy.receiptId);return rows[0]!;
 };
 const boundary=()=>room as unknown as {discardRoundAttackAreaCards():void;discardRoundSituationAndEvents():void;startRound(round:number,state:typeof s,startingSeat:number):void};
 return {get room(){return room;},get s(){return s;},pen,donor,copy,send,restore,activate,declaration,boundary};
}

it('copied Anger is the actual Ash declaration, not donor identity, and survives restore',()=>{
 const f=setup(ASHWATTHAMA_S1);f.activate(ASHWATTHAMA_ANGER_ABILITY);f.declaration(ASHWATTHAMA_ANGER_ABILITY);
 expect(hasAshwatthamaAngerDouble(f.s,'p1')).toBe(true);expect(hasAshwatthamaAngerDouble(f.s,'p2')).toBe(false);
 expect(hasAshwatthamaBurnAllSituations(f.s)).toBe(true);f.restore();expect(hasAshwatthamaAngerDouble(f.s,'p1')).toBe(true);
 const sit=f.s.currentSituationCardId!;
 advanceAbilityPhase(f.s,'round_end',2);f.boundary().discardRoundSituationAndEvents();
 expect(f.s.burnedSituationCardIds).toContain(sit);expect(f.s.situationDiscardPile).not.toContain(sit);
 expect(getActiveMoriartyPenCopy(f.s,f.pen)).toBeUndefined();
},30000);

it.each(['pay_vp','close'] as const)('copied Krishna Curse real win continues from the serial cursor: %s',choice=>{
 const f=setup(ASHWATTHAMA_S1),s=f.s;
 for(const p of s.players)p.locationId=p.id==='p1'||p.id==='p4'?'miyama_town':'recon';
 expect(f.room.passPriority('p1').ok).toBe(true);s.round.prioritySeat=4;
 f.send('p4',{type:'skip_normal_move'});
 const weak=s.cards.find(c=>c.ownerPlayerId==='p4'&&c.definitionId==='card.cardb1')!;
 weak.zone='hand';weak.visibility={scope:'owner_only',ownerPlayerId:'p4'};
 playPair(f.room,'p4',weak.instanceId);
 expect(calculateCardPower(s,f.pen).value).toBeGreaterThan(calculateCardPower(s,weak.instanceId).value);
 expect(f.room.passPriority('p4').ok).toBe(true);
 advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
 for(let i=0;i<30&&s.round.activePhase==='battle'&&!s.abilityRuntime!.pendingDecision;i++){
   const w=s.abilityRuntime!.responseWindows[0];
   if(w)f.send(w.controllerId,{type:'decline_this_window',windowId:w.id});
   else expect(f.room.passPriority(s.players.find(p=>p.seat===s.round.prioritySeat)!.id).ok).toBe(true);
 }
 const d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(ASHWATTHAMA_CURSE_TARGET);expect(d.context.sourceCardId).toBe(f.pen);
 expect(d.candidates).toEqual(['pay_vp','close']);f.restore();
 const before=f.s.players[0]!.vp;
 f.send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[choice]});
 if(choice==='pay_vp'){
   expect(f.s.players[0]!.vp).toBe(before-1);
   expect(f.s.abilityRuntime!.events.filter(e=>e.type==='victory_points_committed'&&e.sourceCardId===f.pen&&e.abilityId===ASHWATTHAMA_CURSE_ABILITY&&e.delta===-1)).toHaveLength(1);
 }else expect(f.s.abilityRuntime!.cardState[f.pen]?.active).toBe(false);
 f.restore();
},30000);

it('copied Time Turn keeps its actual existing next-round situation claim after Pen cleanup',()=>{
 const f=setup(ASHWATTHAMA_S2);f.activate(ASHWATTHAMA_TIME_ABILITY);f.declaration(ASHWATTHAMA_TIME_ABILITY);f.restore();
 const old=f.s.currentSituationCardId!;
 // The controlled fixture's current Turning Point must be physically removed from the deck.
 expect(f.s.situationDeck).toContain(old);f.s.situationDeck!.splice(f.s.situationDeck!.indexOf(old),1);
 advanceAbilityPhase(f.s,'round_end',2);f.boundary().discardRoundSituationAndEvents();f.boundary().discardRoundAttackAreaCards();
 expect(getActiveMoriartyPenCopy(f.s,f.pen)).toBeUndefined();expect(f.s.situationDiscardPile).toContain(old);
 delete (f.s.modeState as Record<string,unknown>).roundOpening;
 f.boundary().startRound(3,f.s,1);
 const reveal=f.s.abilityRuntime!.responseWindows[0]!;expect(reveal.event?.type).toBe('before_situation_or_event_resolves');
 expect(hasAshwatthamaExtraSituationDue(f.s,'p1')).toBe(true);f.send(reveal.controllerId,{type:'decline_this_window',windowId:reveal.id});
 const d=f.room.state.abilityRuntime!.pendingDecision!;expect(d?.target.id).toBe(ASHWATTHAMA_EXTRA_SITUATION_TARGET);expect(d.context.sourceCardId).toBe(f.pen);
 expect(hasAshwatthamaExtraSituationDue(f.s,'p1')).toBe(true);expect(d.candidates).toContain(old);f.restore();
 f.send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[old]});
 expect(f.s.extraActiveSituationCardIds).toContain(old);expect(f.s.situationDiscardPile).not.toContain(old);
 expect(hasAshwatthamaExtraSituationDue(f.s,'p1')).toBe(false);f.restore();
 f.boundary().discardRoundSituationAndEvents();expect(f.s.burnedSituationCardIds).toContain(old);
},30000);

it.each([0,1,3])('copied Dust burns only the chosen real discard situations and powers the physical Pen: %s',count=>{
 const f=setup(ASHWATTHAMA_S3);
 const active=f.s.currentSituationCardId!;
 // Fixture bounds existing inventory only, like the original native Dust regression.
 const picked=(f.s.situationDeck??[]).splice(0,3);expect(picked).toHaveLength(3);
 f.s.situationDiscardPile=[...picked,active];
 const before=calculateCardPower(f.s,f.pen).value;
 f.activate(ASHWATTHAMA_DUST_ABILITY);f.declaration(ASHWATTHAMA_DUST_ABILITY);
 const d=f.s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(ASHWATTHAMA_DUST_TARGET);expect(d.candidates).not.toContain(active);
 expect(d.candidates).toEqual(expect.arrayContaining(picked));f.restore();
 rejectAtomically(f.room,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[active]});
 const chosen=picked.slice(0,count);f.send('p1',{type:'choose_target',decisionId:d.id,selectedIds:chosen});
 for(const id of chosen){expect(f.s.burnedSituationCardIds).toContain(id);expect(f.s.situationDiscardPile).not.toContain(id);}
 expect(ashwatthamaDustBonus(f.s,f.pen)).toBe(count*2);expect(calculateCardPower(f.s,f.pen).value).toBe(before+count*2);
 f.restore();expect(ashwatthamaDustBonus(f.s,f.pen)).toBe(count*2);
 // A present-but-wrong copy receipt may not authenticate a previously signed Ash declaration.
 f.declaration(ASHWATTHAMA_DUST_ABILITY).details!.copyReceiptId='forged-copy';
 expect(()=>restoreMatchSession(f.room.serializeSession(),auth)).toThrow();
},30000);
