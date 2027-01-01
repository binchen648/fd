import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,cardManaCost,drawOpeningCardsWithRecycleChoice,initializeActionTurns} from '../../src/ability/interpreter';
import {AMAKUSA_MANA_CANCEL,AMAKUSA_MANA_SELF,AMAKUSA_MANA_TARGET,quoteAmakusaMana} from '../../src/ability/amakusa-mana-payment';
import {finishOpeningSession} from '../../../../e2e/support/fixed-roster-fixture';
import {createAiPublicMemory,HeuristicPolicy} from '../../src/ai';
import {rejectAtomically} from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'boudica-suzuka-budget',persistenceScope:'boudica-suzuka-budget'};
const mount='sc-boudica-3.summon-mount',replay='sc-suzuka-2.tenkiame-replay';
const mountCard='servant.boudica.skill.sc-boudica-3', replayCard='servant.suzuka.skill.sc-suzuka-2';
type Room=ReturnType<typeof createMatchSession>;
function make(role:'boudica'|'suzuka') {
 let room=role==='boudica'?createMatchSession({persistenceSecret:'boudica-suzuka-budget',persistenceScope:'boudica-suzuka-budget',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.sieg','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
   startingServantIds:['servant.boudica','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']}):
   createMatchSession({persistenceSecret:'boudica-suzuka-budget',persistenceScope:'boudica-suzuka-budget',seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,
   humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
   startingMasterIds:['master.sieg','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.amakusa'],
   startingServantIds:['servant.suzuka','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
 finishOpeningSession(room);let s=room.state;
 const phase=(round:number)=>{
   s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
   Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
   for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'miyama_town':'recon';p.mana=10;}
   s.players[6]!.locationId='shinto';s.players[6]!.mana=4;
   expect(quoteAmakusaMana(s,'p1')?.leaderId).toBe('p7');
   advanceAbilityPhase(s,'action',round);initializeActionTurns(s);s.round.prioritySeat=s.players[0]!.seat;
 };
 const id=(def:string)=>s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===def)!.instanceId;
 const send=(cmd:Parameters<Room['dispatchPlayerAction']>[1])=>{const r=room.dispatchPlayerAction('p1',cmd);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);};
 const choose=(ids:string[])=>send({type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:ids});
 const putInHand=(cid:string)=>{const c=s.cards.find(c=>c.instanceId===cid)!;expect(c.ownerPlayerId).toBe('p1');c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};};
 const selfPayment=()=>{
   while(s.abilityRuntime!.pendingDecision?.target.id===AMAKUSA_MANA_TARGET)choose([AMAKUSA_MANA_SELF]);
 };
 const play=(ids:string[],darkLast=false)=>{
   send({type:'skip_normal_move'});
   ids.forEach((cid,i)=>send({type:'stage_attack_card',cardInstanceId:cid,faceDown:darkLast&&i===ids.length-1}));
   send({type:'confirm_staged_attack'});selfPayment();
 };
 const restore=()=>{room=restoreMatchSession(room.serializeSession(),auth);s=room.state;};
 phase(1);return {get room(){return room;},get s(){return s;},phase,id,send,choose,putInHand,play,restore};
}
function ownerBudget(room:Room,candidates:string[],mana:number,expectedCosts:number[],max:number){
 const view=room.getPlayerView('p1'),d=view.pendingDecision!;
 expect(d.candidates).toEqual(expect.arrayContaining(candidates));expect(d.max).toBe(max);
 expect(d.playBudget?.mana).toBe(mana);
 candidates.forEach((id,i)=>expect(d.playBudget?.costs[id]).toBe(expectedCosts[i]));
 expect(view.legalActions).toContainEqual(expect.objectContaining({type:'choose_target',decisionId:d.id,candidates:d.candidates,min:d.min,max:d.max}));
 const client=room.projectToClientState('p1');
 // MatchClientState carries the quote in view.pendingDecision; remote-room-fixture
 // maps it onto the V3 interaction window by the same decision ID.
 expect(client.view.pendingDecision?.id).toBe(d.id);
 expect(client.view.pendingDecision?.playBudget).toEqual(d.playBudget);
 expect(client.interactionWindows.some(w=>w.id===d.id)).toBe(true);
 for(const other of ['p2','spectator:shared-budget']){
   expect(room.getPlayerView(other).pendingDecision).toBeUndefined();
   expect(room.projectToClientState(other).interactionWindows.some(w=>w.id===d.id)).toBe(false);
 }
 const decision=new HeuristicPolicy().decide({playerId:'p1',seed:20261231,seat:1,matchView:client,view:client.view,
   memory:createAiPublicMemory(),config:{difficulty:'advanced',archetype:'balanced'}}).command;
 expect(decision?.type).toBe('choose_target');
 if(decision?.type==='choose_target'){
   expect(decision.selectedIds.every(id=>d.candidates.includes(id))).toBe(true);
   expect(decision.selectedIds.length).toBeLessThanOrEqual(d.max);
   expect(decision.selectedIds.reduce((n,id)=>n+(d.playBudget?.costs[id]??Infinity),0)).toBeLessThanOrEqual(mana);
 }
 return d.id;
}
const resources=(room:Room,ids:string[])=>({own:room.state.players[0]!.mana,lender:room.state.players[6]!.mana,
 zones:ids.map(id=>room.state.cards.find(c=>c.instanceId===id)?.zone),
 facts:ids.map(id=>room.state.abilityRuntime!.attackPlayFacts?.filter(f=>f.instanceId===id).length??0)});

it('Boudica lawful 1-mana Surveil in a zero-own balance, one shared credit, signed owner budget/cancel/retry',()=>{
 const f=make('boudica'),source=f.id(mountCard),surveil=f.id('basic.surveil'),comp=f.id('card.cardb1');
 f.putInHand(comp);f.putInHand(surveil);f.play([source,comp],true);
 expect(f.s.abilityRuntime!.cardState[source]?.active).toBe(true);
 // Retain one actual physical eligible hand card; this is inventory bounding, never a generated play fact or adjusted card definition.
 for(const c of f.s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&c.instanceId!==surveil)){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 f.s.players[0]!.mana=0;expect(cardManaCost(f.s,surveil)).toBe(1);expect(quoteAmakusaMana(f.s,'p1')?.leaderId).toBe('p7');
 f.send({type:'activate_ability',cardInstanceId:source,abilityId:mount});
 expect(f.s.abilityRuntime!.pendingDecision!.interaction?.kind).toBe('private_optional_hand_play_v1');
 const id=ownerBudget(f.room,[surveil],1,[1],1),before=resources(f.room,[surveil]);
 f.restore();ownerBudget(f.room,[surveil],1,[1],1);f.choose([surveil]);
 expect(f.s.abilityRuntime!.pendingDecision!.target.id).toBe(AMAKUSA_MANA_TARGET);expect(resources(f.room,[surveil])).toEqual(before);
 f.restore();f.choose([AMAKUSA_MANA_CANCEL]);expect(f.s.abilityRuntime!.pendingDecision!.id).toBe(id);expect(resources(f.room,[surveil])).toEqual(before);
 f.choose([surveil]);const payment=f.s.abilityRuntime!.pendingDecision!.id;f.choose(['p7']);rejectAtomically(f.room,'p1',{type:'choose_target',decisionId:payment,selectedIds:['p7']});expect(resources(f.room,[surveil])).toMatchObject({own:0,lender:3,zones:['attack_area'],facts:[1]});
 expect(f.s.abilityRuntime!.cardState[surveil]?.paidManaOnPlay).toBe(0);
 expect(f.s.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);f.restore();
},20000);

it.each([0,1])('Suzuka actual two formerly played and discarded one-cost basics share one credit, own mana %s',own=>{
 const f=make('suzuka'),source=f.id(replayCard),surveil=f.id('basic.surveil'),prep=f.id('basic.preparation');
 f.putInHand(surveil);f.putInHand(prep);
 f.play([surveil,prep]);
 expect(f.s.abilityRuntime!.attackPlayFacts?.filter(e=>[surveil,prep].includes(e.instanceId))).toHaveLength(2);
 advanceAbilityPhase(f.s,'round_end',1);
 (f.room as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
 for(const id of [surveil,prep])expect(f.s.cards.find(c=>c.instanceId===id)?.zone).toBe('discard');
 f.phase(2);const comp=f.id('card.cardb1');f.putInHand(comp);f.play([source,comp],true);
 expect(f.s.abilityRuntime!.cardState[source]?.active).toBe(true);
 f.s.players[0]!.mana=own;expect(cardManaCost(f.s,surveil)).toBe(1);expect(cardManaCost(f.s,prep)).toBe(1);
 expect(quoteAmakusaMana(f.s,'p1')?.leaderId).toBe('p7');
 f.send({type:'activate_ability',cardInstanceId:source,abilityId:replay});f.choose(['counter:0']);
 const raw=f.s.abilityRuntime!.pendingDecision!;expect(raw.interaction?.kind).toBe('discard_basic_replay_choice_v1');
 const id=ownerBudget(f.room,[surveil,prep],own+1,[1,1],own+1);
 f.restore();ownerBudget(f.room,[surveil,prep],own+1,[1,1],own+1);const before=resources(f.room,[surveil,prep]);
 if(own===0){rejectAtomically(f.room,'p1',{type:'choose_target',decisionId:id,selectedIds:[surveil,prep]});expect(resources(f.room,[surveil,prep])).toEqual(before);}
 const selected=own===0?[surveil]:[surveil,prep];f.choose(selected);
 expect(f.s.abilityRuntime!.pendingDecision!.target.id).toBe(AMAKUSA_MANA_TARGET);expect(resources(f.room,[surveil,prep])).toEqual(before);
 f.restore();f.choose([AMAKUSA_MANA_CANCEL]);expect(f.s.abilityRuntime!.pendingDecision!.id).toBe(id);expect(resources(f.room,[surveil,prep])).toEqual(before);
 f.choose(selected);const payment=f.s.abilityRuntime!.pendingDecision!.id;f.choose(['p7']);rejectAtomically(f.room,'p1',{type:'choose_target',decisionId:payment,selectedIds:['p7']});expect(f.s.players[0]!.mana).toBe(0);expect(f.s.players[6]!.mana).toBe(3);
 expect(f.s.abilityRuntime!.events.filter(e=>e.type==='amakusa_mana_contributed')).toHaveLength(1);
 for(const cid of selected){expect(f.s.cards.find(c=>c.instanceId===cid)?.zone).toBe('attack_area');expect(f.s.abilityRuntime!.cardState[cid]?.returnToDeckAfterBattle).toMatchObject({round:2,controllerId:'p1',sourceCardId:source,abilityId:replay});}
 f.restore();
 // Invoke the actual room terminal resolver, not a fabricated after-battle event.
 (f.room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(f.s.abilityRuntime!.pendingDecision).toBeUndefined();
 for(const cid of selected){
   expect(f.s.cards.find(c=>c.instanceId===cid)?.zone).toBe('deck');
   expect(f.s.abilityRuntime!.cardState[cid]?.returnToDeckAfterBattle).toBeUndefined();
 }
 for(const cid of [surveil,prep].filter(cid=>!selected.includes(cid)))
   expect(f.s.cards.find(c=>c.instanceId===cid)?.zone).toBe('discard');
 f.restore();
},30000);
it('spends real Wisdom on a confirmed empty re-play without reversing the counter or producing a play fact',()=>{
 const f=make('suzuka'),source=f.id(replayCard),surveil=f.id('basic.surveil'),prep=f.id('basic.preparation');
 f.putInHand(surveil);f.putInHand(prep);f.play([surveil,prep]);
 advanceAbilityPhase(f.s,'round_end',1);
 (f.room as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
 expect(f.s.cards.find(c=>c.instanceId===surveil)?.zone).toBe('discard');
 expect(f.s.cards.find(c=>c.instanceId===prep)?.zone).toBe('discard');
 // Bounded exhausted-deck premise using only owned, original physical cards.
 // The actual native draw/recycle API performs the real Wisdom grant.
 for(const c of f.s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck'))f.putInHand(c.instanceId);
 f.phase(2);
 expect(drawOpeningCardsWithRecycleChoice(f.s,'p1',1)).toBe(true);
 expect(f.s.abilityRuntime!.pendingDecision?.interaction?.kind).toBe('automatic_recycle_keep_v1');
 f.choose([surveil]);
 expect(f.s.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.['servant.suzuka:wisdom']).toBe(1);
 expect(f.s.cards.find(c=>c.instanceId===surveil)?.zone).toBe('discard');
 const comp=f.id('card.cardb1');f.putInHand(comp);f.play([source,comp],true);
 f.s.players[0]!.mana=0;
 f.send({type:'activate_ability',cardInstanceId:source,abilityId:replay});
 f.choose(['counter:1']);
 const initial=resources(f.room,[surveil]);
 const id=f.s.abilityRuntime!.pendingDecision!.id;
 f.restore();
 f.choose([]);
 expect(resources(f.room,[surveil])).toEqual(initial);
 expect(f.s.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.['servant.suzuka:wisdom']).toBe(0);
 rejectAtomically(f.room,'p1',{type:'choose_target',decisionId:id,selectedIds:[]});
 f.restore();
 expect(resources(f.room,[surveil])).toEqual(initial);
 expect(f.s.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.['servant.suzuka:wisdom']).toBe(0);
},30000);

it('revalidates Boudica shared credit before commitment, and a valid empty choice still consumes no mana',()=>{
 const f=make('boudica'),source=f.id(mountCard),surveil=f.id('basic.surveil'),comp=f.id('card.cardb1');
 f.putInHand(comp);f.putInHand(surveil);f.play([source,comp],true);
 for(const c of f.s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&c.instanceId!==surveil)){
   c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 }
 f.s.players[0]!.mana=0;f.send({type:'activate_ability',cardInstanceId:source,abilityId:mount});
 const id=f.s.abilityRuntime!.pendingDecision!.id;
 // Bounded live-credit change while the window is open, not a claim of a
 // naturally concurrent decision or fabricated fee receipt.
 f.s.players[6]!.mana=0;
 expect(f.room.getPlayerView('p1').pendingDecision?.candidates).not.toContain(surveil);
 const before=resources(f.room,[surveil]);
 rejectAtomically(f.room,'p1',{type:'choose_target',decisionId:id,selectedIds:[surveil]});
 expect(resources(f.room,[surveil])).toEqual(before);
 f.choose([]);
 expect(resources(f.room,[surveil])).toEqual(before);
},20000);

it.each(['empty','free-survivor'] as const)('Suzuka confirms a still-legal %s after its shared credit becomes unavailable, without reopening its signed menu',mode=>{
 const f=make('suzuka'),source=f.id(replayCard),surveil=f.id('basic.surveil');
 const second=f.id(mode==='empty'?'basic.preparation':'card.cardb1');
 f.putInHand(surveil);f.putInHand(second);f.play([surveil,second]);
 advanceAbilityPhase(f.s,'round_end',1);
 (f.room as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
 for(const id of [surveil,second])expect(f.s.cards.find(c=>c.instanceId===id)?.zone).toBe('discard');
 f.phase(2);
 const comp=f.s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.cardb1'&&c.instanceId!==second)!.instanceId;
 f.putInHand(comp);f.play([source,comp],true);
 f.s.players[0]!.mana=0;
 expect(cardManaCost(f.s,surveil)).toBe(1);
 expect(cardManaCost(f.s,second)).toBe(mode==='empty'?1:0);
 f.send({type:'activate_ability',cardInstanceId:source,abilityId:replay});f.choose(['counter:0']);
 const pending=f.s.abilityRuntime!.pendingDecision!;
 expect(pending.candidates).toEqual(expect.arrayContaining([surveil,second]));
 const raw=[...pending.candidates],id=pending.id;
 // Bounded resource change only, not a fabricated historical payment or
 // a claim of simultaneous actions in the server's serialized window.
 f.s.players[6]!.mana=0;
 expect(quoteAmakusaMana(f.s,'p1')).toBeUndefined();
 const live=f.room.getPlayerView('p1').pendingDecision!;
 expect(live.candidates).toEqual(mode==='empty'?[]:[second]);
 expect(live.max).toBe(mode==='empty'?0:1);
 expect(f.s.abilityRuntime!.pendingDecision!.candidates).toEqual(raw);
 const before=resources(f.room,[surveil,second]);
 rejectAtomically(f.room,'p1',{type:'choose_target',decisionId:id,selectedIds:[surveil]});
 expect(resources(f.room,[surveil,second])).toEqual(before);
 f.choose(mode==='empty'?[]:[second]);
 expect(f.s.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(f.s.players[0]!.mana).toBe(0);expect(f.s.players[6]!.mana).toBe(0);
 expect(f.s.cards.find(c=>c.instanceId===surveil)?.zone).toBe('discard');
 expect(f.s.cards.find(c=>c.instanceId===second)?.zone).toBe(mode==='empty'?'discard':'attack_area');
 f.restore();
},20000);
