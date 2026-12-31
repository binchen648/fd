import { expect, it } from 'vitest';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { finishOpeningSession } from '../../../../e2e/support/fixed-roster-fixture';
const auth={persistenceSecret:'audit-izou-balmung',persistenceScope:'audit-izou-balmung'};
type Room=ReturnType<typeof createMatchSession>;
function send(m:Room,actor:string,c:Parameters<Room['dispatchPlayerAction']>[1]){const r=m.dispatchPlayerAction(actor,c);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);return r;}
function setup(mana:number, nobleBan=false){
 const m=createMatchSession({...auth,seed:20261231,preserveRosterOrder:true,randomizeInitialSeats:false,startingMasterIds:['master.sieg','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.izou','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 finishOpeningSession(m);const s=m.state;s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{}});
 for(const p of s.players){p.locationId=p.seat<=3?'shinto':'magic_workshop';p.mana=12;p.vp=10;}
 advanceAbilityPhase(s,'action',1);s.round.prioritySeat=1;s.round.startingSeat=1;initializeActionTurns(s);
 const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.izou.skill.sc-izou-2')!;
 const hand=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')!;
 const dragon=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.sieg.skill.s1a')!;
 send(m,'p1',{type:'skip_normal_move'});
 send(m,'p1',{type:'activate_ability',cardInstanceId:dragon.instanceId,abilityId:'master.sieg.skill.s1a.dragon-command'});
 const sword=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.sieg.skill.s2')!;
 expect(sword.generatedBy).toBe(dragon.instanceId);
 send(m,'p1',{type:'stage_attack_card',cardInstanceId:source.instanceId});
 send(m,'p1',{type:'stage_attack_card',cardInstanceId:hand.instanceId,faceDown:true});
 send(m,'p1',{type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.cardState[source.instanceId]).toMatchObject({active:true,faceDown:false});
 // Bound starting resource after a real successful batch, then trigger actual opponent movement.
 s.players[0]!.mana=mana;s.round.prioritySeat=2;
 if(nobleBan){s.currentSituationCardId='situation.angra_mainyu_shadow';refreshDerivedCardPlayForbids(s);}
 const move=m.getPlayerView('p2').legalActions.find(a=>a.type==='activate_ability'&&a.abilityId==='command-spell.free-move')!;
 expect(move).toBeDefined();send(m,'p2',move);
 const decision=m.getPlayerView('p2').pendingDecision!;send(m,'p2',{type:'choose_target',decisionId:decision.id,selectedIds:['miyama_town']});
 expect(s.players[1]!.locationId).toBe('miyama_town');
 return {m,sword:sword.instanceId,source:source.instanceId,dragon:dragon.instanceId};
}
const restore=(m:Room)=>restoreMatchSession(m.serializeSession(),auth);
const current=(m:Room)=>m.getPlayerView('p1').pendingDecision!;
const manaOf=(m:Room)=>m.state.players[0]!.mana;
const cardZone=(m:Room,id:string)=>m.state.cards.find(c=>c.instanceId===id)?.zone;
const counterOwners=(m:Room)=>m.state.cards.filter(c=>c.definitionId==='master.sieg.skill.s2.counter').map(c=>c.ownerPlayerId);
function choose(m:Room,ids:string[]){return send(m,'p1',{type:'choose_target',decisionId:current(m).id,selectedIds:ids});}
it.each([{mana:8,mode:'paid',paid:4},{mana:0,mode:'free',paid:0}] as const)('native Izou + Sieg: $mode at $mana mana, atomic signed continuation',({mana,mode,paid})=>{
 const f=setup(mana);let room=restore(f.m);const d=current(room);
 expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe('izou-leave-choice');
 expect(d.candidates).toContain(f.sword);expect(d.candidates).not.toContain(f.dragon);expect(d.candidates).not.toContain(f.source);
 expect(room.getPlayerView('p1').legalActions.find(a=>a.type==='choose_target')).toMatchObject({candidates:d.candidates,min:0,max:1});
 expect(room.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:[f.sword]}).ok).toBe(false);
 expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[f.dragon]}).ok).toBe(false);
 choose(room,[f.sword]);
 expect(room.state.abilityRuntime!.pendingDecision?.target.id).toBe('effect-balmung-payment');
 expect(current(room).candidates).toEqual(mana?['paid','free','cancel-effect-play']:['free','cancel-effect-play']);
 expect(room.getPlayerView('p2').pendingDecision).toBeUndefined();
 expect(room.projectToClientState('spectator:izou').view.pendingDecision).toBeUndefined();
 expect(room.state.abilityRuntime!.pendingDecision?.sharedAttackPayment?.previousDecision?.id).toBe(d.id);
 expect(manaOf(room)).toBe(mana);expect(cardZone(room,f.sword)).toBe('skill');expect(counterOwners(room)).toEqual([]);
 room=restore(room);
 const forged=restore(room);
 forged.state.abilityRuntime!.pendingDecision!.sharedAttackPayment!.command={type:'choose_target',decisionId:d.id,selectedIds:[f.dragon]};
 expect(()=>restore(forged)).toThrow();
 choose(room,['cancel-effect-play']);expect(current(room).id).toBe(d.id);
 expect(manaOf(room)).toBe(mana);expect(cardZone(room,f.sword)).toBe('skill');expect(counterOwners(room)).toEqual([]);
 room=restore(room);choose(room,[f.sword]);const paymentId=current(room).id;
 if(!mana)expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:paymentId,selectedIds:['paid']}).ok).toBe(false);
 choose(room,[mode]);
 expect(manaOf(room)).toBe(mana-paid);expect(cardZone(room,f.sword)).toBe('attack_area');
 expect(room.state.abilityRuntime!.cardState[f.sword]).toMatchObject({active:true,faceDown:false,paidManaOnPlay:paid});
 expect(counterOwners(room)).toEqual(mode==='free'?['p3']:[]);
 expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:paymentId,selectedIds:[mode]}).ok).toBe(false);
 room=restore(room);expect(room.state.abilityRuntime!.attackPlayFacts!.filter(fact=>fact.instanceId===f.sword)).toHaveLength(1);
},25000);
it('keeps the exact older signed ordinary candidate menu without widening; forged omission is rejected',()=>{
 const f=setup(8),d=f.m.state.abilityRuntime!.pendingDecision!;
 d.candidates=d.candidates.filter(id=>id!==f.sword);
 const room=restore(f.m);expect(current(room).candidates).toEqual(d.candidates);
 expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[f.sword]}).ok).toBe(false);
 const ordinary=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&d.candidates.includes(c.instanceId))!;
 expect(ordinary).toBeDefined();choose(room,[ordinary.instanceId]);expect(cardZone(room,ordinary.instanceId)).toBe('attack_area');
 d.candidates=[];expect(()=>restore(f.m)).toThrow();
},20000);
it('leaves the printed optional defeat alternative after cancelling the payment and declining the attack',()=>{
 const f=setup(0);let room=restore(f.m);choose(room,[f.sword]);choose(room,['cancel-effect-play']);
 choose(room,[]);expect(current(room).candidates).toEqual(['defeat','decline']);
 room=restore(room);const alternative=restore(room);
 choose(alternative,['decline']);expect(alternative.getPlayerView('p1').pendingDecision).toBeUndefined();expect(alternative.state.players[1]!.vp).toBe(10);
 choose(room,['defeat']);expect(room.getPlayerView('p1').pendingDecision).toBeUndefined();
 expect(room.state.players[1]!.vp).toBe(7);
 expect(room.state.abilityRuntime!.events.filter(e=>e.type==='effect_defeat_applied'&&e.playerId==='p2'&&e.sourceCardId===f.source)).toHaveLength(1);
 expect(cardZone(room,f.sword)).toBe('skill');expect(manaOf(room)).toBe(0);expect(counterOwners(room)).toEqual([]);
},20000);
it('printed Noble ban hides even native free Balmung; no ability-only or already played attack can be submitted',()=>{
 const f=setup(8,true),room=restore(f.m),d=current(room);
 expect(d.candidates).not.toContain(f.sword);expect(d.candidates).not.toContain(f.dragon);expect(d.candidates).not.toContain(f.source);
 expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[f.sword]}).ok).toBe(false);
 expect(cardZone(room,f.sword)).toBe('skill');expect(manaOf(room)).toBe(8);
},20000);
