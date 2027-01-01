import {processedKeysWithPrefix} from '../../src/do-incremental-capture';
import { expect, it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns,calculateCardPower } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { finishOpening, playPair } from '../acceptance/seven-roster-test-helpers';
import { ARJUNA_PROPHECY_ABILITY, ARJUNA_PROPHECY_DISCARD_TARGET, ARJUNA_PROPHECY_WINDOW, arjunaProphecyWindowId, isArjunaProphecyArmed,validArjunaProphecyWindow } from '../../src/ability/arjuna-abilities';
import { CHLOE_PROJECTION_ABILITY, hasChloeProjectionMagicActive } from '../../src/ability/chloe-abilities';
import { MORIARTY_PEN_ABILITY, MORIARTY_S1, MORIARTY_S3, MORIARTY_AMPLIFY_CARD_TARGET, MORIARTY_AMPLIFY_SKILL_TARGET, MORIARTY_PEN_TARGET, getActiveMoriartyPenCopy } from '../../src/ability/moriarty-abilities';

it.each(['arjuna','chloe','chloeClosed'] as const)('a genuinely amplified copied %s phase ability remains usable via the native source route',role=>{
 const auth={persistenceSecret:'moriarty-copy-authority',persistenceScope:'moriarty-copy-authority'};
 let room=createMatchSession({...auth,seed:202706,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.arjuna','servant.chloe','servant.drake','servant.tomoe','servant.kintoki','servant.jeanne'],
 });
 finishOpening(room);let s=room.state;
 advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;s.round.prioritySeat=1;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';
 delete s.currentSituationColorToken;Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId='miyama_town';p.mana=14;p.vp=5;}
 initializeActionTurns(s);
 const actor=role==='arjuna'?'p2':'p3';
 const revealDef=role==='arjuna'?'servant.arjuna.skill.sc-arjuna-3':'servant.chloe.skill.sc-chloe-1';
 const donorDef=role==='arjuna'?'servant.arjuna.skill.sc-arjuna-2':'servant.chloe.skill.sc-chloe-2';
 const source=(owner:string,definition:string)=>s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===definition)!.instanceId;
 const pen=source('p1',MORIARTY_S3),donor=source(actor,donorDef);
 const send=(id:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
   const result=room.dispatchPlayerAction(id,cmd);expect(result.ok,JSON.stringify({id,cmd,rejection:result.rejection})).toBe(true);
 };
 const amplify=(target:string)=>{
   const a=s.abilityRuntime!.pendingDecision!;expect(a.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
   send('p1',{type:'choose_target',decisionId:a.id,selectedIds:[a.candidates[0]!]});
   const b=s.abilityRuntime!.pendingDecision!;expect(b.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);
   expect(b.candidates).toContain(target);send('p1',{type:'choose_target',decisionId:b.id,selectedIds:[target]});
 };
 s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
 send(actor,{type:'skip_normal_move'});playPair(room,actor,source(actor,revealDef));
 amplify(donor);
 const actualEarlierPlayId=processedKeysWithPrefix(s.abilityRuntime!.processedEvents,'play-').at(-1)!;
 expect(actualEarlierPlayId).toBeDefined();
 s.round.prioritySeat=s.players.find(p=>p.id==='p1')!.seat;
 send('p1',{type:'skip_normal_move'});
 const special=role==='chloeClosed'?s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.kiritsugu.deck.origin-bullet'):
   role==='chloe'?s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.cardb1'):undefined;
 if(role==='arjuna')playPair(room,'p1',pen);
 else{
   expect(special).toBeDefined();special!.zone='hand';special!.visibility={scope:'owner_only',ownerPlayerId:'p1'};
   send('p1',{type:'stage_attack_card',cardInstanceId:pen,faceDown:false});
   send('p1',{type:'stage_attack_card',cardInstanceId:special!.instanceId,faceDown:role==='chloeClosed'});
   send('p1',{type:'confirm_staged_attack'});
 }
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p1',MORIARTY_S1));
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:MORIARTY_PEN_ABILITY});
 const pending=s.abilityRuntime!.pendingDecision!;expect(pending.target.id).toBe(MORIARTY_PEN_TARGET);
 expect(pending.candidates).toContain(donor);send('p1',{type:'choose_target',decisionId:pending.id,selectedIds:[donor]});
 expect(getActiveMoriartyPenCopy(s,pen)?.originalSkillId).toBe(donor);
 const abilityId=role==='arjuna'?ARJUNA_PROPHECY_ABILITY:CHLOE_PROJECTION_ABILITY;
 const legal=room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===pen&&a.abilityId===abilityId);
 expect(legal).toBe(true);
 // The declaration must use the original physical Pen, not a donor alias.
 expect(s.cards.find(c=>c.instanceId===pen)?.definitionId).toBe(MORIARTY_S3);
 if(role==='arjuna'){
   // Use two owned basic attacks with known sum 5, without changing declaration or play evidence.
   for(const c of s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')) c.zone='deck';
   const two=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck'&&c.definitionId==='card.cardb1')!;
   const three=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck'&&c.definitionId==='card.carda2')!;
   for(const c of [two,three]){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 }
 const priorPower=role==='chloe'?calculateCardPower(s,special!.instanceId).value:undefined;
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId});
 if(role==='arjuna'){
   const d=s.abilityRuntime!.pendingDecision;
   if(d){expect(d.target.id).toBe(ARJUNA_PROPHECY_DISCARD_TARGET);
     room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
     send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[]});}
   expect(isArjunaProphecyArmed(s,pen,'p1')).toBe(true);
   room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
   expect(isArjunaProphecyArmed(s,pen,'p1')).toBe(true);
   const p4=s.players.find(p=>p.id==='p4')!;
   const five=s.cards.find(c=>c.ownerPlayerId==='p4'&&['card.cardb4','card.cardq4'].includes(c.definitionId))!;
   five.zone='hand';five.visibility={scope:'owner_only',ownerPlayerId:'p4'};
   expect(room.passPriority('p1').ok).toBe(true);
   s.round.prioritySeat=p4.seat;send('p4',{type:'skip_normal_move'});playPair(room,'p4',five.instanceId);
   const window=s.abilityRuntime!.responseWindows.find(w=>w.opens===ARJUNA_PROPHECY_WINDOW&&w.controllerId==='p1')!;
   expect(window).toBeDefined();
   // A real processed attack which occurred before the copy declaration cannot be replayed as a later response.
   const oldAttack=source(actor,revealDef);
   const stale={...structuredClone(window),id:arjunaProphecyWindowId(pen,actualEarlierPlayId),
     event:{...window.event,id:actualEarlierPlayId,playerId:actor,sourceCardId:oldAttack,
       playedCards:[{instanceId:oldAttack,controllerId:actor,cardType:'servant_skill',faceDown:false}]}};
   expect(validArjunaProphecyWindow(s,stale,false)).toBe(false);
   // Even if the physical target has a later valid play fact, a different genuinely processed earlier event cannot borrow it.
   const borrowed={...structuredClone(window),id:arjunaProphecyWindowId(pen,actualEarlierPlayId),
     event:{...window.event,id:actualEarlierPlayId}};
   expect(validArjunaProphecyWindow(s,borrowed,false)).toBe(false);
   s.abilityRuntime!.responseWindows.push(borrowed);
   try{expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();}finally{s.abilityRuntime!.responseWindows.pop();}
   const offer=s.abilityRuntime!.events.find(e=>e.type==='moriarty_pen_prophecy_offered'&&e.triggerEventId===window.event.id)!;
   expect(offer).toBeDefined();
   const exactIndex=offer.details!.attackFactIndex;offer.details!.attackFactIndex='0';
   try{expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();}finally{offer.details!.attackFactIndex=exactIndex;}
   room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
   send('p1',{type:'resolve_response',windowId:window.id,cardInstanceId:pen,abilityId});
   expect(s.abilityRuntime!.effectDefeats?.find(f=>f.sourceCardId===pen)).toMatchObject({sourceDefinitionId:MORIARTY_S3,abilityId,targetPlayerIds:['p4']});
   expect(isArjunaProphecyArmed(s,pen,'p1')).toBe(false);
   room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
   expect(isArjunaProphecyArmed(s,pen,'p1')).toBe(false);
 }else{
   expect(hasChloeProjectionMagicActive(s,'p1')).toBe(true);
   room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
   expect(hasChloeProjectionMagicActive(s,'p1')).toBe(true);
   if(role==='chloe'){
     const raw=calculateCardPower(s,special!.instanceId);
     expect(raw.value).toBeGreaterThan(priorPower!);
     s.abilityRuntime!.preventEffects=true;
     // The already-declared buff is not erased when prevention suppresses the copied card.
     expect(hasChloeProjectionMagicActive(s,'p1')).toBe(true);
     expect(calculateCardPower(s,special!.instanceId).lines.some(l=>l.label===CHLOE_PROJECTION_ABILITY)).toBe(true);
     s.abilityRuntime!.preventEffects=false;
   }

   // Isolate a real battle against one weak opponent, and pass normal battle priority.
   for(const p of s.players)p.locationId=p.id==='p1'||p.id==='p4'?'miyama_town':'recon';
   expect(room.passPriority('p1').ok).toBe(true);
   const p4=s.players.find(p=>p.id==='p4')!;
   s.round.prioritySeat=p4.seat;send('p4',{type:'skip_normal_move'});
   const weak=s.cards.find(c=>c.ownerPlayerId==='p4'&&c.definitionId==='card.cardb1')!;
   weak.zone='hand';weak.visibility={scope:'owner_only',ownerPlayerId:'p4'};
   playPair(room,'p4',weak.instanceId);
   expect(calculateCardPower(s,pen).value).toBeGreaterThan(calculateCardPower(s,weak.instanceId).value);
   expect(room.passPriority('p4').ok).toBe(true);
   advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=1;
   if(role==='chloeClosed'){
     const accel=source('p1','master.kiritsugu.skill.square-accel');
     send('p1',{type:'activate_ability',cardInstanceId:accel,abilityId:'square-accel.combat'});
     let d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(pen);
     send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[pen]});
     d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(special!.instanceId);
     send('p1',{type:'choose_target',decisionId:d.id,selectedIds:[special!.instanceId]});
     expect(s.abilityRuntime!.cardState[pen]!.active).toBe(false);
     expect(hasChloeProjectionMagicActive(s,'p1')).toBe(true);
     for(const viewer of ['p1','p4','spectator:closed-pen']){
       const projected=room.projectToClientState(viewer).view.cards.find(c=>c.instanceId===pen);
       expect(projected?.copiedSkillArtDefinitionId).toBeUndefined();
     }
     room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
   }
   const vpBefore=s.players.find(p=>p.id==='p1')!.vp;
   for(let i=0;i<25&&s.round.activePhase==='battle';i++){
     const d=s.abilityRuntime!.pendingDecision,w=s.abilityRuntime!.responseWindows[0];
     if(d)send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
     else if(w)send(w.controllerId,{type:'decline_this_window',windowId:w.id});
     else{
       const priority=s.players.find(p=>p.seat===s.round.prioritySeat)!;
       expect(room.passPriority(priority.id).ok).toBe(true);
     }
   }
   const bonuses=s.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.playerId==='p1'&&
     e.sourceCardId===pen&&e.abilityId==='sc-chloe-2.projection-win-vp');
   if(role==='chloeClosed'){
     expect(bonuses).toHaveLength(0);
     // Verify the negative is not merely a lost battle: Origin Bullet still wins.
     expect(s.players.find(p=>p.id==='p1')!.vp).toBeGreaterThan(vpBefore);
   }else{
     expect(bonuses).toHaveLength(1);expect(bonuses[0]?.delta).toBe(2);
     expect(s.players.find(p=>p.id==='p1')!.vp).toBeGreaterThanOrEqual(vpBefore+2);
   }
   room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 }
 const receipt=s.abilityRuntime!.events.find(e=>e.type==='moriarty_pen_native_declared'&&e.sourceCardId===pen&&e.abilityId===abilityId)!;
 expect(receipt).toBeDefined();
 receipt.triggerEventId='forged-copy';
 expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
},30000);
