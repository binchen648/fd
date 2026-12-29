import { it, expect } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { initializeActionTurns } from '../../src/ability/interpreter';
import { finishOpening, humans } from '../acceptance/seven-roster-test-helpers';
const auth={persistenceSecret:'roche-guidance-test-secret',persistenceScope:'roche-guidance-contract'};
const sourceId='p1-master.roche.skill.s1a',targetId='master.roche.skill.s2';
const cmd={type:'activate_ability' as const,cardInstanceId:sourceId,abilityId:'roche.giant-guidance'};
function room(firstServant='servant.artoriac'){
 const r=(firstServant==='servant.suzuka'?createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.roche','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.suzuka','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']}):createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.roche','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']}));
 finishOpening(r);
 const s=r.state; s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;
 Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});
 for(const p of s.players){p.locationId=p.id==='p1'?'miyama_town':'shinto';p.mana=4;}
 r.advanceToNextDecision();
 return r;
}
it('native source actually draws then generates one private physical copy; repeats rejected and signed restore intact',()=>{
 let r=room();
 const p=r.state.players.find(p=>p.id==='p1')!,s=r.state;
 const oldMana=p.mana,oldVp=p.vp;
 const top=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck')!;
 expect(top).toBeDefined();
 expect(s.cards.filter(c=>c.definitionId===targetId)).toHaveLength(0);
 expect(r.getPlayerView('p1').legalActions).toContainEqual(cmd);
 const result=r.dispatchPlayerAction('p1',cmd);
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(r.state.players[0]?.mana).toBe(oldMana+1);
 expect(r.state.players[0]?.vp).toBe(oldVp+1);
 expect(r.state.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('hand');
 const created=r.state.cards.filter(c=>c.definitionId===targetId);
 expect(created).toHaveLength(1);
 expect(r.state.abilityRuntime!.ongoingEffects.filter(e=>e.sourceCardId===sourceId&&e.abilityId===cmd.abilityId).flatMap(e=>e.ruleModifiers).map(m=>m.definition)).toContainEqual({id:'battle_total_power',operation:'add',rule:'battle.totalPower',scope:{subject:'controller'},value:2});
 expect(created[0]).toMatchObject({ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'deck',visibility:{scope:'owner_only',ownerPlayerId:'p1'},generatedBy:sourceId});
 expect(JSON.stringify(r.getPlayerView('p2'))).not.toContain(created[0]!.instanceId);
 expect(JSON.stringify(r.getPlayerView('spectator:roche'))).not.toContain(created[0]!.instanceId);
 expect(r.dispatchPlayerAction('p2',cmd).ok).toBe(false);
 expect(r.dispatchPlayerAction('p1',cmd).ok).toBe(false);
 r=restoreMatchSession(JSON.parse(JSON.stringify(r.serializeSession())),auth);
 expect(r.state.cards.filter(c=>c.definitionId===targetId)).toHaveLength(1);
 expect(r.dispatchPlayerAction('p1',cmd).ok).toBe(false);
},30000);

import { applyTimedGlobalResourceSuppression } from '../../src/core/rule-overrides';
import { acceptedOwnerDeckGrant,registeredOwnerDeckGrantTarget } from '../../src/ability/owner-deck-grant';
import type { ExecutableCardDefinition, AuthoringAbility } from '../../src/ability/types';

it('actual accepted shape rejects altered owner/count/target/destination or extra shuffle; no exception for legacy setup shapes',()=>{
 const r=room(), pack=r.state.abilityRuntime!.pack;
 const source=pack.cards['master.roche.skill.s1a'] as ExecutableCardDefinition;
 const cards=pack.cards as Record<string,ExecutableCardDefinition>;
 const a=source.abilities[0]!;
 expect(acceptedOwnerDeckGrant(a,source,cards)).toBe(true);
 expect(registeredOwnerDeckGrantTarget(targetId,cards,pack.characters)).toBe(true);
 expect(registeredOwnerDeckGrantTarget('master.goredolf.deck.fist',cards,pack.characters)).toBe(false);
 expect(acceptedOwnerDeckGrant(a,{...source,playTiming:{phase:'action'}},cards)).toBe(false);
 expect(acceptedOwnerDeckGrant({...a,responseWindow:{order:'bad'}},source,cards)).toBe(false);
 expect(acceptedOwnerDeckGrant(a,{...source,cardType:'command_spell'},cards)).toBe(false);
 expect(acceptedOwnerDeckGrant(a,{...source,cardType:'servant_skill'},cards)).toBe(false);
 expect(acceptedOwnerDeckGrant(a,{...source,playKind:'attack'},cards)).toBe(false);
 expect(acceptedOwnerDeckGrant(a,{...source,initialZone:undefined},cards)).toBe(false);
 for(const edit of [
   (x:AuthoringAbility)=>{x.effects[4]!.count=2;},
   (x:AuthoringAbility)=>{x.effects[4]!.to={zone:'hand'};},
   (x:AuthoringAbility)=>{x.effects[4]!.to={zone:'deck',owner:'other'};},
   (x:AuthoringAbility)=>{x.effects[4]!.cardId='card.luck';},
   (x:AuthoringAbility)=>{x.effects[4]!.then=[{type:'shuffle_deck',owner:'controller'},{type:'shuffle_deck',owner:'controller'}];},
   (x:AuthoringAbility)=>{x.effects.push({type:'adjust_mana',amount:9});}
 ]){const clone=structuredClone(a);edit(clone);expect(acceptedOwnerDeckGrant(clone,source,cards)).toBe(false);}
 expect(acceptedOwnerDeckGrant(a,source,{...cards,[targetId]:{...cards[targetId]!,ownerId:'master.waver'}})).toBe(false);
});
it('generated pseudo-native and closed source are neither offered nor executable',()=>{
 for(const changed of ['generated','closed']){
 const r=room(),s=r.state,c=s.cards.find(c=>c.instanceId===sourceId)!;
 if(changed==='generated')c.generatedBy='some-source'; else c.zone='removed_from_game';
 expect(r.getPlayerView('p1').legalActions).not.toContainEqual(cmd);
 expect(r.dispatchPlayerAction('p1',cmd).ok).toBe(false);
 expect(r.state.cards.filter(c=>c.definitionId===targetId)).toHaveLength(0);
 }
});
it('independent generation persists when the actual normal draw is blocked; no fabricated draw fact',()=>{
 const r=room();
 // Real Sitonai-type resource gate, installed by the common committed suppression writer.
 // No card draws are simulated; the gate is the actual shared one.
 applyTimedGlobalResourceSuppression(r.state,'normal_card_draw','source-test-suppression','test.freeze','p2');
 const before=r.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId);
 const eventBefore=r.state.abilityRuntime!.events.filter(e=>e.type==='visual_deck_draw_committed').length;
 const result=r.dispatchPlayerAction('p1',cmd);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(r.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').map(c=>c.instanceId)).toEqual(before);
 expect(r.state.abilityRuntime!.events.filter(e=>e.type==='visual_deck_draw_committed')).toHaveLength(eventBefore);
 expect(r.state.cards.filter(c=>c.definitionId===targetId&&c.zone==='deck')).toHaveLength(1);
});
it('Suzuka recycle choice suspends only the unfinished draw/creation and signed restore resumes each once',()=>{
 let r=room('servant.suzuka');const s=r.state;
 const p=s.players[0]!,oldMana=p.mana,oldVp=p.vp;
 // Later phase bounded fixture uses only actual opening deck entities: emulate an exhausted deck.
 for(const c of s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='deck')){
   c.zone='discard';c.visibility={scope:'public'};
 }
 const result=r.dispatchPlayerAction('p1',cmd);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 const d=r.state.abilityRuntime!.pendingDecision!;
 expect(d.interaction?.kind).toBe('automatic_recycle_keep_v1');
 expect(r.state.cards.filter(c=>c.definitionId===targetId)).toHaveLength(0);
 expect(r.state.players[0]?.mana).toBe(oldMana+1);expect(r.state.players[0]?.vp).toBe(oldVp+1);
 const good=r.serializeSession();
 r=restoreMatchSession(JSON.parse(JSON.stringify(good)),auth);
 const restored=r.state.abilityRuntime!.pendingDecision!;
 expect(restored).toEqual(d);

 // Use a video-less, signed fixture clone of real state from an actually generated continuation.
 const corrupt=restoreMatchSession(JSON.parse(JSON.stringify(good)),auth);
 corrupt.state.abilityRuntime!.pendingDecision!.remainingEffects[0]!.count=2;
 expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(corrupt.serializeSession())),auth)).toThrow();
 const choose={type:'choose_target' as const,decisionId:restored.id,selectedIds:[]};
 expect(corrupt.dispatchPlayerAction('p1',choose).ok).toBe(false);
 expect(corrupt.state.cards.filter(c=>c.definitionId===targetId)).toHaveLength(0);
 for(const mutation of [
    (d:typeof restored)=>{d.remainingEffects=[];},
    (d:typeof restored)=>{d.remainingEffects=structuredClone(r.state.abilityRuntime!.pack.cards['master.roche.skill.s1a']!.abilities[0]!.effects);},
    (d:typeof restored)=>{d.context.controllerId='p2';}
 ]){
   const bad=restoreMatchSession(JSON.parse(JSON.stringify(good)),auth);mutation(bad.state.abilityRuntime!.pendingDecision!);
   expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(bad.serializeSession())),auth)).toThrow();
   expect(bad.dispatchPlayerAction('p1',choose).ok).toBe(false);
   expect(bad.state.cards.filter(c=>c.definitionId===targetId)).toHaveLength(0);
 }
 // An already committed draw/creation survives source removal. This is a bounded signed state fixture.
 r.state.cards.find(c=>c.instanceId===sourceId)!.zone='removed_from_game';
 r=restoreMatchSession(JSON.parse(JSON.stringify(r.serializeSession())),auth);
 const beforeHand=r.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand').length;
 expect(r.dispatchPlayerAction('p1',choose).ok).toBe(true);
 expect(r.state.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')).toHaveLength(beforeHand+1);
 expect(r.state.cards.filter(c=>c.definitionId===targetId&&c.zone==='deck')).toHaveLength(1);
 expect(r.state.players[0]?.mana).toBe(oldMana+1);expect(r.state.players[0]?.vp).toBe(oldVp+1);
 expect(r.dispatchPlayerAction('p1',choose).ok).toBe(false);
 r=restoreMatchSession(JSON.parse(JSON.stringify(r.serializeSession())),auth);
 expect(r.state.cards.filter(c=>c.definitionId===targetId)).toHaveLength(1);
},30000);

it('an exhausted deck and discard still grant the independent copy without a draw receipt',()=>{
 const r=room();for(const c of r.state.cards.filter(c=>c.ownerPlayerId==='p1'&&['deck','discard'].includes(c.zone))) c.zone='removed_from_game';
 const count=r.state.abilityRuntime!.events.filter(e=>e.type==='visual_deck_draw_committed').length;
 expect(r.dispatchPlayerAction('p1',cmd).ok).toBe(true);
 expect(r.state.cards.filter(c=>c.definitionId===targetId&&c.zone==='deck')).toHaveLength(1);
 expect(r.state.abilityRuntime!.events.filter(e=>e.type==='visual_deck_draw_committed')).toHaveLength(count);
});
