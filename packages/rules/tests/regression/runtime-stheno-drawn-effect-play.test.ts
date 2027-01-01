import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,cardManaCost,initializeActionTurns} from '../../src/ability/interpreter';
import {INTIMIDATION} from '../../src/ability/event-movement-effects';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {jinakoConversionGrant,jinakoConversionForPlay} from '../../src/ability/jinako-basic-conversion';
import {basicAttackConversionTarget} from '../../src/ability/basic-attack-conversion';
import {finishOpeningSession} from '../../../../e2e/support/fixed-roster-fixture';
const auth={persistenceSecret:'stheno-drawn-native-conversion',persistenceScope:'stheno-drawn-native-conversion'};
type Room=ReturnType<typeof createMatchSession>;
const pending=(room:Room)=>room.state.abilityRuntime!.pendingDecision!;
const choose=(room:Room,pid:string,selectedIds:string[])=>room.dispatchPlayerAction(pid,{type:'choose_target',decisionId:pending(room).id,selectedIds});
function setup(blockOriginal:boolean){
 const room=createMatchSession({persistenceSecret:'stheno-drawn-native-conversion',persistenceScope:'stheno-drawn-native-conversion',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
  humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
  startingMasterIds:['master.jinako','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.sieg'],
  startingServantIds:['servant.suzuka','servant.stheno','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
 finishOpeningSession(room);const s=room.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
 for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';p.mana=12;}
 // Bound only inventory ordering/placement using genuine physical production cards; no forged play or draw evidence.
 const own=(pid:string,def:string)=>s.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId===def)!;
 const top=own('p1','card.cardb1'),close=own('p1','card.cardq2'),dark=own('p1','card.cardq3');
 const rival=own('p2','servant.stheno.skill.sc-stheno-3'),luck=own('p2','basic.luck'),rivalDark=own('p2','card.cardq1');
 const put=(c:typeof top,zone:'hand'|'deck')=>{c.zone=zone;c.visibility={scope:'owner_only',ownerPlayerId:c.ownerPlayerId};};
 put(top,'deck');put(close,'hand');put(dark,'hand');put(luck,'hand');put(rivalDark,'hand');
 s.cards=[top,...s.cards.filter(c=>c.instanceId!==top.instanceId)];
 const attr=s.abilityRuntime!.pack.cards[top.definitionId]!.cardFace.attributes![0]!;
 expect(basicAttackConversionTarget(s.abilityRuntime!.pack.cards[top.definitionId])).toBe('basic.preparation');
 if(blockOriginal){s.eventPlacements=[{eventCardId:INTIMIDATION,ruleInstanceId:'event:stheno-native-drawn-ban',locationId:'miyama_town',visibility:{scope:'public'},colorTokenAttribute:attr}];refreshDerivedCardPlayForbids(s);}
 const send=(pid:string,cmd:Parameters<Room['dispatchPlayerAction']>[1])=>{const out=room.dispatchPlayerAction(pid,cmd);expect(out.ok,JSON.stringify([pid,cmd,out.rejection])).toBe(true);};
 advanceAbilityPhase(s,'action',1);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
 send('p1',{type:'skip_normal_move'});
 send('p1',{type:'activate_ability',cardInstanceId:own('p1','master.jinako.skill.s2').instanceId,abilityId:'jinako.basic-conversion'});
 expect(jinakoConversionGrant(s,'p1')).toBeDefined();
 send('p1',{type:'stage_attack_card',cardInstanceId:close.instanceId});send('p1',{type:'stage_attack_card',cardInstanceId:dark.instanceId,faceDown:true});send('p1',{type:'confirm_staged_attack'});
 s.round.prioritySeat=s.players[1]!.seat;
 send('p2',{type:'skip_normal_move'});send('p2',{type:'stage_attack_card',cardInstanceId:rival.instanceId});send('p2',{type:'stage_attack_card',cardInstanceId:rivalDark.instanceId,faceDown:true});send('p2',{type:'confirm_staged_attack'});
 advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=s.players[1]!.seat;
 send('p2',{type:'activate_ability',cardInstanceId:rival.instanceId,abilityId:'sc-stheno-3.goddess-conceit'});
 if(pending(room).candidates.includes(luck.instanceId))expect(choose(room,'p2',[luck.instanceId]).ok).toBe(true);
 expect(pending(room).candidates).toContain(close.instanceId);
 expect(choose(room,'p2',[close.instanceId]).ok).toBe(true);
 expect(s.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('hand');
 expect(s.abilityRuntime!.cardState[close.instanceId]?.active).toBe(false);
 expect(jinakoConversionForPlay(s,'p1',{type:'play_card',cardInstanceId:top.instanceId,basicAttackConversion:'basic.preparation'})).toBeDefined();
 return {room,top:top.instanceId,close:close.instanceId};
}
it.each([false,true])('offers the actual drawn physical card when Jinako has a legal conversion (original color blocked=%s)',blocked=>{
 const {room,top}=setup(blocked);
 const d=room.getPlayerView('p1').pendingDecision;
 expect(d?.candidates??[]).toContain(top);
 expect(choose(room,'p1',[top]).ok).toBe(true);
 expect(pending(room).target.id).toBe('effect-play-basic-conversion');
 expect(pending(room).candidates).toContain('basic.preparation');
 if(blocked)expect(pending(room).candidates).not.toContain('original');
},20000);
