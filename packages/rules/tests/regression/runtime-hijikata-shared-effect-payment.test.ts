import { describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, cardManaCost, initializeActionTurns } from '../../src/ability/interpreter';
import { quoteAmakusaMana, AMAKUSA_MANA_CANCEL, AMAKUSA_MANA_SELF, AMAKUSA_MANA_TARGET } from '../../src/ability/amakusa-mana-payment';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';

const auth = { persistenceScope:'hijikata-shared-play', persistenceSecret:'hijikata-shared-play' };
const FLAG='servant.hijikata.skill.sc-hijikata-2';
const HARMONY='servant.hijikata.skill.sc-hijikata-3';
const MARCH='sc-hijikata-2.fierce-march';
type Room=ReturnType<typeof createMatchSession>;
type Action=Parameters<Room['dispatchPlayerAction']>[1];
const send=(room:Room,command:Action)=>{const result=room.dispatchPlayerAction('p1',command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);return result;};
const choose=(room:Room,selectedIds:string[])=>send(room,{type:'choose_target',decisionId:room.getPlayerView('p1').pendingDecision!.id,selectedIds});
const restore=(room:Room)=>restoreMatchSession(room.serializeSession(),auth);
const byDef=(room:Room,definitionId:string)=>room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===definitionId)!;
function setup(master:'master.sieg'|'master.jinako'='master.sieg'){
 const room=master==='master.jinako'
   ? createMatchSession({...auth,seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
       humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
       startingMasterIds:['master.jinako','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
       startingServantIds:['servant.hijikata','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']})
   : createMatchSession({...auth,seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
       humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
       startingMasterIds:['master.sieg','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
       startingServantIds:['servant.hijikata','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
 finishOpeningSession(room);
 const s=room.state;
 s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
 Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
 for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';p.mana=10;}
 s.players[6]!.locationId='shinto';s.players[6]!.mana=4;
 advanceAbilityPhase(s,'action',1);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
 return room;
}
function commitFlag(room:Room,companion:string){
 const flag=byDef(room,FLAG), basic=byDef(room,companion);
 basic.zone='hand';basic.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 send(room,{type:'skip_normal_move'});
 for(const c of [flag,basic])send(room,{type:'stage_attack_card',cardInstanceId:c.instanceId});
 send(room,{type:'confirm_staged_attack'});
 expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe(AMAKUSA_MANA_TARGET);
 choose(room,[AMAKUSA_MANA_SELF]);
 expect(room.state.abilityRuntime!.cardState[flag.instanceId]).toMatchObject({active:true,paidManaOnPlay:3});
}
function openMarch(room:Room){
 send(room,{type:'activate_ability',cardInstanceId:byDef(room,FLAG).instanceId,abilityId:MARCH});
 expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe('play-cards');
}
function rejectionUnchanged(room:Room,selectedIds:string[]){
 const d=room.getPlayerView('p1').pendingDecision!, before=structuredClone(room.state);
 expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds}).ok).toBe(false);
 expect(room.state).toEqual(before);
}
function ordinaryPair(loan=true){
 const room=setup();commitFlag(room,'card.cardb1');const s=room.state;
 const pair=s.cards.filter(c=>c.ownerPlayerId==='p1'&&['deck','hand'].includes(c.zone)&&c.definitionId==='card.cardb4').slice(0,2);
 // Set just the resource/hand/deck boundary; draw and payment are native commands.
 for(const c of s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'))c.zone='deck';
 pair[0]!.zone='hand';pair[1]!.zone='deck';
 s.cards.splice(s.cards.indexOf(pair[1]!),1);s.cards.unshift(pair[1]!);
 s.players[0]!.mana=1;if(!loan)s.players[6]!.mana=0;
 expect(pair.map(c=>cardManaCost(s,c.instanceId))).toEqual([1,1]);
 expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe(loan?'p7':undefined);
 openMarch(room);
 return {room,ids:pair.map(c=>c.instanceId)};
}
function generatedBerserker(){
 const room=setup();const s=room.state;
 const pair=['card.cardb1','card.cardq1'].map(def=>byDef(room,def));
 for(const c of pair){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 send(room,{type:'skip_normal_move'});
 for(const c of pair)send(room,{type:'stage_attack_card',cardInstanceId:c.instanceId});
 send(room,{type:'confirm_staged_attack'});
 if(byDef(room,HARMONY).zone==='skill')expect(room.passPriority('p1').ok).toBe(true);
 const tokens=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.x-berserker'&&c.zone==='hand');
 expect(tokens).toHaveLength(2);expect(tokens.every(c=>c.generatedBy===byDef(room,HARMONY).instanceId)).toBe(true);
 expect(byDef(room,HARMONY).zone).toBe('removed_from_game');
 const old=s.round.roundNumber;
 advanceAbilityPhase(s,'round_end',old);advanceAbilityPhase(s,'action',old+1);
 initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
 s.players[0]!.mana=10;s.players[0]!.locationId='miyama_town';s.players[6]!.locationId='shinto';s.players[6]!.mana=4;
 commitFlag(room,'card.cardb2');
 s.players[0]!.mana=1;
 expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe('p7');
 expect(tokens.map(c=>cardManaCost(s,c.instanceId))).toEqual([3,3]);
 openMarch(room);
 const luck=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&c.definitionId==='basic.luck')!;
 expect(luck).toBeDefined();expect(cardManaCost(s,luck.instanceId)).toBe(0);
 return {room,ids:tokens.map(c=>c.instanceId),luck:luck.instanceId};
}
describe('Native Fierce March shared payment uses the same offer and execution',()=>{
 it('requires two payable ordinary cards, survives signing and cancellation, then actually pays exactly once',()=>{
   let {room,ids}=ordinaryPair();let d=room.getPlayerView('p1').pendingDecision!;
   expect(d.min).toBe(2);expect(d.playBudget).toEqual({mana:2,costs:Object.fromEntries(ids.map(id=>[id,1]))});
   expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining({type:'choose_target',decisionId:d.id,min:2}));
   expect(room.getPlayerView('p2').pendingDecision).toBeUndefined();
   // Also validate the old genuine two-candidate menu with its original min=0.
   const raw=room.state.abilityRuntime!.pendingDecision!;
   raw.min=0;
   const oldSnapshot=room.serializeSession();
   const reversed=restoreMatchSession(oldSnapshot,auth);
   reversed.state.abilityRuntime!.pendingDecision!.candidates.reverse();
   expect(()=>restore(reversed)).toThrow();
   room=restoreMatchSession(oldSnapshot,auth);expect(room.getPlayerView('p1').pendingDecision!.min).toBe(2);
   rejectionUnchanged(room,[]);rejectionUnchanged(room,[ids[0]!]);
   const before=structuredClone(room.state);
   choose(room,ids);expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe(AMAKUSA_MANA_TARGET);
   expect(room.state.players[0]!.mana).toBe(1);expect(room.state.players[6]!.mana).toBe(4);
   room=restore(room);choose(room,[AMAKUSA_MANA_CANCEL]);
   d=room.getPlayerView('p1').pendingDecision!;
   expect(d.id).toBe(before.abilityRuntime!.pendingDecision!.id);expect(d.min).toBe(2);
   expect(room.state.players[0]!.mana).toBe(1);expect(room.state.players[6]!.mana).toBe(4);
   choose(room,ids);room=restore(room);
   const payId=room.getPlayerView('p1').pendingDecision!.id;
   choose(room,['p7']);
   expect(room.state.players[0]!.mana).toBe(0);expect(room.state.players[6]!.mana).toBe(3);
   expect(ids.every(id=>room.state.cards.find(c=>c.instanceId===id)?.zone==='attack_area')).toBe(true);
   expect(ids.reduce((sum,id)=>sum+(room.state.abilityRuntime!.cardState[id]!.paidManaOnPlay??0),0)).toBe(1);
   expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
   expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:payId,selectedIds:['p7']}).ok).toBe(false);
   room=restore(room);expect(room.state.players[6]!.mana).toBe(3);
 },20000);
 it('hides self for an unaffordable aggregate even when each card alone costs only one mana',()=>{
   const {room,ids}=ordinaryPair();
   choose(room,ids);
   const first=room.getPlayerView('p1').pendingDecision!;
   expect(first.candidates).toEqual(['p7',AMAKUSA_MANA_CANCEL]);
   rejectionUnchanged(room,[AMAKUSA_MANA_SELF]);
   expect(room.state.players[0]!.mana).toBe(1);expect(room.state.players[6]!.mana).toBe(4);
   choose(room,['p7']);
   expect(room.state.players[0]!.mana).toBe(0);expect(room.state.players[6]!.mana).toBe(3);
   expect(ids.every(id=>room.state.cards.find(c=>c.instanceId===id)?.zone==='attack_area')).toBe(true);
   expect(room.state.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
 },20000);
 it('does not require an unaffordable pair without a lender',()=>{
   const {room,ids}=ordinaryPair(false),d=room.getPlayerView('p1').pendingDecision!;
   expect(d.min).toBe(0);expect(d.playBudget?.mana).toBe(1);
   rejectionUnchanged(room,ids);choose(room,[ids[0]!]);expect(room.state.players[0]!.mana).toBe(0);
 });
 it('admits real Harmony-generated discounted attacks and rejects an unaffordable batch',()=>{
   let {room,ids,luck}=generatedBerserker();const d=room.getPlayerView('p1').pendingDecision!;
   expect(d.candidates).toEqual(expect.arrayContaining([...ids,luck]));expect(d.min).toBe(2);
   expect(d.playBudget).toEqual({mana:2,costs:{[ids[0]!]:2,[ids[1]!]:2,[luck]:0}});
   room=restore(room);rejectionUnchanged(room,[]);rejectionUnchanged(room,ids);
   choose(room,[ids[0]!,luck]);expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe(AMAKUSA_MANA_TARGET);
   choose(room,['p7']);expect(room.state.players[0]!.mana).toBe(0);expect(room.state.players[6]!.mana).toBe(3);
   expect(room.state.abilityRuntime!.cardState[ids[0]!]).toMatchObject({active:true,paidManaOnPlay:1});
   expect(room.state.cards.find(c=>c.instanceId===ids[1]!)?.zone).toBe('hand');
 },20000);
 it('authenticates only the exact historical own-only menu, then exposes and enforces the current native selection',()=>{
   let {room,ids,luck}=generatedBerserker();
   // The exact shape emitted by 6787f2bd: only zero-cost luck; min 0.
   const raw=room.state.abilityRuntime!.pendingDecision!;raw.candidates=[luck];raw.min=0;
   const oldSnapshot=room.serializeSession();
   room=restoreMatchSession(oldSnapshot,auth);
   const original=structuredClone(room.state.abilityRuntime!.pendingDecision!);
   // Each signed negative starts from the identical authenticated old offer.
   // A separate full restore before every rejection is redundant.
   for(const tamper of [
     (d:typeof raw)=>{d.candidates=[luck,'wrong-id'];},
     (d:typeof raw)=>{d.min=1;},
     (d:typeof raw)=>{d.context.sourceCardId=luck;},
   ]){
     const corrupted=structuredClone(original);
     tamper(corrupted);
     room.state.abilityRuntime!.pendingDecision=corrupted;
     expect(()=>restore(room)).toThrow();
   }
   room.state.abilityRuntime!.pendingDecision=original;
   expect(room.getPlayerView('p1').pendingDecision).toMatchObject({min:2,candidates:expect.arrayContaining(ids)});
   rejectionUnchanged(room,[]);
   choose(room,[ids[0]!,luck]);room=restore(room);choose(room,['p7']);
   expect(room.state.players[0]!.mana).toBe(0);expect(room.state.players[6]!.mana).toBe(3);
 },20000);
  it('keeps both native Jinako conversion choices and real shared payment for the selected pair',()=>{
    const room=setup('master.jinako'),s=room.state;
    send(room,{type:'skip_normal_move'});
    send(room,{type:'activate_ability',cardInstanceId:byDef(room,'master.jinako.skill.s2').instanceId,abilityId:'jinako.basic-conversion'});
    const companion=byDef(room,'card.cardb1');companion.zone='hand';companion.visibility={scope:'owner_only',ownerPlayerId:'p1'};
    for(const c of [byDef(room,FLAG),companion])send(room,{type:'stage_attack_card',cardInstanceId:c.instanceId});
    send(room,{type:'confirm_staged_attack'});choose(room,[AMAKUSA_MANA_SELF]);
    const pair=['card.cardb2','card.cardq1'].map(id=>byDef(room,id));
    for(const c of s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'))c.zone='deck';
    pair[0]!.zone='hand';pair[1]!.zone='deck';s.cards.splice(s.cards.indexOf(pair[1]!),1);s.cards.unshift(pair[1]!);
    s.players[0]!.mana=1;
    openMarch(room);
    const d=room.getPlayerView('p1').pendingDecision!;expect(d.min).toBe(2);
    choose(room,pair.map(c=>c.instanceId));
    const first=s.abilityRuntime!.pendingDecision!;
    expect(first.target.id).toBe('effect-play-basic-conversion');
    choose(room,['basic.surveil']);
    expect(s.abilityRuntime!.pendingDecision?.target.id).toBe('effect-play-basic-conversion');
    choose(room,['basic.preparation']);
    expect(s.abilityRuntime!.pendingDecision?.target.id).toBe(AMAKUSA_MANA_TARGET);
    choose(room,['p7']);
    expect(s.players[0]!.mana).toBe(0);expect(s.players[6]!.mana).toBe(3);
    expect(pair.map(c=>s.abilityRuntime!.cardState[c.instanceId]!.basicAttackConversion?.target)).toEqual(['basic.surveil','basic.preparation']);
  },20000);

});
