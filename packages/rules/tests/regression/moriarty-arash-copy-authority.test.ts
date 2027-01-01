import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {ARASH_DEVOTION,ARASH_DEVOTION_ABILITY,ARASH_CLAIRVOYANCE,ARASH_CLAIRVOYANCE_TERRAIN_ABILITY,ARASH_CLAIRVOYANCE_COMBAT_ABILITY} from '../../src/ability/arash-stella';
import {MORIARTY_S1,MORIARTY_S3,MORIARTY_AMPLIFY_CARD_TARGET,MORIARTY_AMPLIFY_SKILL_TARGET,MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET} from '../../src/ability/moriarty-abilities';
import {finishOpening} from '../acceptance/seven-roster-test-helpers';

it.each([true,false])('copied Clairvoyance uses actual basic target, common printed rank and settled power obligation (match=%s)',match=>{
 const auth={persistenceSecret:'moriarty-arash-copy',persistenceScope:'moriarty-arash-copy'};
 let room=createMatchSession({...auth,seed:202718,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
   startingServantIds:['servant.moriarty','servant.arash','servant.chloe','servant.arjuna','servant.tomoe','servant.kintoki','servant.jeanne']});
 finishOpening(room);let s=room.state;
 advanceAbilityPhase(s,'preparation',2);s.round.prioritySeat=2;
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.locationId='miyama_town';p.mana=14;p.vp=8;}
 const source=(owner:string,definition:string)=>s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===definition)!.instanceId;
 const send=(id:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
   const result=room.dispatchPlayerAction(id,cmd);expect(result.ok,JSON.stringify({cmd,rejection:result.rejection})).toBe(true);
 };
 const choose=(id:string,pick:string)=>{
   const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(pick);send(id,{type:'choose_target',decisionId:d.id,selectedIds:[pick]});
 };
 const amplify=(target:string)=>{
   const a=s.abilityRuntime!.pendingDecision!;expect(a.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
   choose('p1',a.candidates.find(id=>s.cards.find(c=>c.instanceId===id)!.definitionId!=='card.carda2')??a.candidates[0]!);
   const b=s.abilityRuntime!.pendingDecision!;expect(b.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);choose('p1',target);
 };
 const pen=source('p1',MORIARTY_S3),donor=source('p2',ARASH_CLAIRVOYANCE);
 send('p2',{type:'activate_ability',cardInstanceId:source('p2',ARASH_DEVOTION),abilityId:ARASH_DEVOTION_ABILITY});amplify(donor);
 advanceAbilityPhase(s,'action',2);s.round.startingSeat=1;s.round.prioritySeat=1;initializeActionTurns(s);
 const selected=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone!=='attached'&&c.definitionId==='card.carda2')!;
 selected.zone='hand';selected.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 send('p1',{type:'skip_normal_move'});send('p1',{type:'stage_attack_card',cardInstanceId:pen,faceDown:false});
 send('p1',{type:'stage_attack_card',cardInstanceId:selected.instanceId,faceDown:false});send('p1',{type:'confirm_staged_attack'});
 if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p1',MORIARTY_S1));
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:MORIARTY_PEN_ABILITY});
 expect(s.abilityRuntime!.pendingDecision!.target.id).toBe(MORIARTY_PEN_TARGET);choose('p1',donor);
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:ARASH_CLAIRVOYANCE_TERRAIN_ABILITY});
 expect((s.modeState!.terrainMultipliers as Array<{playerId:string;multiplier:number}>).some(m=>m.playerId==='p1'&&m.multiplier===2)).toBe(true);
 // A real Kiritsugu Time Alter gives the actual dark Origin Bullet needed for later physical closing.
 const bullet=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.kiritsugu.deck.origin-bullet')!;
 bullet.zone='hand';bullet.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 send('p1',{type:'activate_ability',cardInstanceId:source('p1','master.kiritsugu.skill.time-alter'),abilityId:'time-alter.action'});choose('p1',bullet.instanceId);
 // Set the real deck empty with one owned discard; actual Clairvoyance runs the ordinary recycle path.
 for(const c of s.cards.filter(c=>c.ownerPlayerId==='p1'&&['deck','discard'].includes(c.zone)))c.zone='hand';
 const top=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&c.instanceId!==selected.instanceId&&
   c.definitionId===(match?'card.carda2':'card.cardb1'))!;
 expect(top).toBeDefined();top.zone='discard';top.visibility={scope:'public'};
 advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=1;
 send('p1',{type:'activate_ability',cardInstanceId:pen,abilityId:ARASH_CLAIRVOYANCE_COMBAT_ABILITY});choose('p1',selected.instanceId);
 const result=s.abilityRuntime!.events.find(e=>e.type==='arash_clairvoyance_discarded'&&e.sourceCardId===pen)!;
 expect(result.cardInstanceId).toBe(top.instanceId);expect(result.details?.matched).toBe(String(match));expect(result.details?.selectedRank).toBe('3');
 const settled=()=>s.abilityRuntime!.ongoingEffects.filter(o=>o.sourceCardId===pen&&o.abilityId===ARASH_CLAIRVOYANCE_COMBAT_ABILITY);
 expect(settled()).toHaveLength(match?1:0);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
 send('p1',{type:'activate_ability',cardInstanceId:source('p1','master.kiritsugu.skill.square-accel'),abilityId:'square-accel.combat'});
 choose('p1',pen);choose('p1',bullet.instanceId);expect(s.abilityRuntime!.cardState[pen]?.active).toBe(false);
 expect(settled()).toHaveLength(match?1:0);
 if(match)expect(settled()[0]?.ruleModifiers[0]?.definition.value).toBe(3);
 room=restoreMatchSession(room.serializeSession(),auth);s=room.state;expect(settled()).toHaveLength(match?1:0);
 if(match){
   const actual=settled()[0]!;
   expect(s.abilityRuntime!.events.find(e=>e.type==='arash_clairvoyance_discarded'&&e.sourceCardId===pen)?.details?.grantId).toBe(actual.id);
   s.abilityRuntime!.ongoingEffects.push({...structuredClone(actual),id:'arash-clairvoyance-power-999999'});
   expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
 }
},30000);
