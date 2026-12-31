import {expect,it} from 'vitest';
import {createPostOpeningSession,dispatch,playPair,humans} from '../acceptance/seven-roster-test-helpers';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {getLegalActions,calculateCardPower} from '../../src/ability/interpreter';
import {initializeActionTurns} from '../../src/ability/interpreter';
import {listEventRuleCandidates} from '../../src/ability/event-rule';
import {validLionKingRemovalHistory} from '../../src/ability/lionking-removal-history';
import {buildTacticalProfile} from '../../src/ai/tactical-profile';
import {restoreMatchSession} from '../../src/match-session';
import type {LocationId} from '../../src/schema/location';
const auth={persistenceSecret:'native-lionking-gate',persistenceScope:'native-lionking-gate'};
const source=(n:number)=>`servant.lionking.skill.sc-lionking-${n}`;
function room(seed:number){
 return createPostOpeningSession({...auth,seed,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
 startingMasterIds:['master.shinji','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
 startingServantIds:['servant.lionking','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
}
type Session=ReturnType<typeof room>;
function action(r:Session,location:LocationId){const s=r.state,[owner,other]=s.players;
 s.round.activePhase='action';s.round.prioritySeat=owner!.seat;for(const p of s.players)p.locationId=p.id===owner!.id||p.id===other!.id?location:'magic_workshop';
 owner!.mana=20;initializeActionTurns(s);
 dispatch(r,owner!.id,{type:'skip_normal_move'});return owner!.id;
}
it('Round Table does not grant Luck all combat attributes during a real action play',()=>{
 const r=room(101),s=r.state,actor=action(r,'miyama_town');
 // Bound only the starting hand; the actual attack is accepted through the canonical two-card commit.
 const luck=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='basic.luck')!;
 if(luck.zone!=='hand'){
  const prior=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand')!;
  expect(luck.zone).toBe('deck');prior.zone='deck';luck.zone='hand';luck.visibility={scope:'owner_only',ownerPlayerId:actor};
 }
 playPair(r,actor,luck.instanceId);
 expect(s.abilityRuntime!.cardState[luck.instanceId]).toMatchObject({active:true,faceDown:false});
 expect(getEffectiveCardAttributes(s,luck.instanceId)).not.toEqual(expect.arrayContaining(['力量','迅捷','魔术','特殊','宝具']));
 // With the same real committed Luck and native slot, only combat power settlement sees the grant.
 s.round.activePhase='battle';
 expect(getEffectiveCardAttributes(s,luck.instanceId,'miyama_town')).toEqual(expect.arrayContaining(['力量','迅捷','魔术','特殊','宝具']));
 const basePower=calculateCardPower(s,luck.instanceId,0,'miyama_town').value;
 expect(calculateCardPower(s,luck.instanceId,-3,'miyama_town').value).toBe(basePower);
});
it('real paid Rhongomyniad battle win removes the physical drawn event to the canonical outside-game inventory',()=>{
 const r=room(303),s=r.state,pack=s.abilityRuntime!.pack;
 const field=s.eventPlacements.find(e=>e.locationId==='miyama_town'&&e.victoryPoints!==undefined);
 expect(field).toBeDefined();const loc=field!.locationId,actor=action(r,loc);
 const original=listEventRuleCandidates(s,pack,['event_battlefield']).filter(e=>e.locationId===loc);
 expect(original.length).toBeGreaterThan(0);
 const s3=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===source(3))!;
 expect(getLegalActions(s,actor)).toContainEqual(expect.objectContaining({type:'stage_attack_card',cardInstanceId:s3.instanceId}));
 playPair(r,actor,s3.instanceId);expect(s.abilityRuntime!.cardState[s3.instanceId]).toMatchObject({active:true,faceDown:false,playedRound:1});
 s.round.activePhase='battle';
 (r as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 const removed=s.abilityRuntime!.events.find(e=>e.type==='lionking_removed_event_vp_updated'&&e.playerId===actor);
 expect(removed).toBeDefined();
 for(const row of original){expect(s.eventOutsideGame??[]).toContain(row.eventCardId);}
 const restored=restoreMatchSession(r.serializeSession(),auth);
 expect(restored.state.eventOutsideGame).toEqual(s.eventOutsideGame);
 const counters=restored.state.abilityRuntime!.structuredPlayerFlagsByPlayer![actor]!;
 const originalCount=counters.lionking_removed_event_vp as number;
 expect(originalCount).toBeGreaterThan(0);
 counters.lionking_removed_event_vp=originalCount+1;
 expect(()=>restoreMatchSession(restored.serializeSession(),auth)).toThrow();
 counters.lionking_removed_event_vp=originalCount;
 expect(validLionKingRemovalHistory(restored.state)).toBe(true);
 const rt=restored.state.abilityRuntime!,before=[...rt.processedEvents];
 const key=before.find(k=>k.startsWith('lionking-event-removal:'))!;
 expect(key).toBeDefined();
 rt.processedEvents=before.filter(k=>k!==key);expect(validLionKingRemovalHistory(restored.state)).toBe(false);
 rt.processedEvents=[...before,key];expect(validLionKingRemovalHistory(restored.state)).toBe(false);
 rt.processedEvents=before;
 const writer=before.find(k=>k.startsWith('lionking-event-writer:'))!;expect(writer).toBeDefined();
 rt.processedEvents=before.filter(k=>k!==writer);expect(validLionKingRemovalHistory(restored.state)).toBe(false);rt.processedEvents=before;
 const proof=rt.events.find(x=>x.type==='lionking_formal_play_committed')!;expect(proof).toBeDefined();const def=proof.details!.definitionId;
 proof.details!.definitionId='servant.artoriac.skill.sc-artoriac-1';expect(validLionKingRemovalHistory(restored.state)).toBe(false);proof.details!.definitionId=def;
 const e=rt.events.find(x=>x.type==='lionking_removed_event_vp_updated')!,old=e.resultId;
 e.resultId='not-a-real-win';expect(validLionKingRemovalHistory(restored.state)).toBe(false);e.resultId=old;
 expect(validLionKingRemovalHistory(restored.state)).toBe(true);
});it('Stallion VP substitute retains 8-mana eligibility and commits only chosen extra low printed-power attacks',()=>{
 const r=room(101),s=r.state,actor=action(r,'miyama_town'),p=s.players.find(p=>p.id===actor)!,pack=s.abilityRuntime!.pack;
 const stallion=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===source(2))!;p.vp=4;p.mana=7;
 expect(getLegalActions(s,actor).some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===stallion.instanceId&&!a.faceDown)).toBe(false);
 p.mana=8;dispatch(r,actor,{type:'stage_attack_card',cardInstanceId:stallion.instanceId});
 const payment=s.abilityRuntime!.pendingDecision!;expect(payment.candidates).toContain('vp');
 dispatch(r,actor,{type:'choose_target',decisionId:payment.id,selectedIds:['vp']});
 const supplement=r.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown)!;dispatch(r,actor,supplement);
 dispatch(r,actor,{type:'confirm_staged_attack'});expect(s.players.find(p=>p.id===actor)!.mana).toBe(8);expect(s.players.find(p=>p.id===actor)!.vp).toBe(2);
 expect(s.abilityRuntime!.cardState[stallion.instanceId]).toMatchObject({active:true,faceDown:false});
 // Actual physical ordinary hand fixture. Extra attacks use the normal selected-play entry.
 const low=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='deck'&&(pack.cards[c.definitionId]?.cardFace.basePower??99)<=3)!;
 const high=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='deck'&&(pack.cards[c.definitionId]?.cardFace.basePower??0)>3)!;
 for(const c of [low,high]){expect(c).toBeDefined();c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:actor};}
 dispatch(r,actor,{type:'activate_ability',cardInstanceId:stallion.instanceId,abilityId:'sc-lionking-2.riding'});
 const riding=s.abilityRuntime!.pendingDecision!;expect(riding.max).toBe(3);expect(riding.candidates).toContain(low.instanceId);expect(riding.candidates).not.toContain(high.instanceId);
 dispatch(r,actor,{type:'choose_target',decisionId:riding.id,selectedIds:[low.instanceId]});
 expect(s.cards.find(c=>c.instanceId===low.instanceId)?.zone).toBe('attack_area');expect(s.cards.find(c=>c.instanceId===high.instanceId)?.zone).toBe('hand');
});

it('Lion King tactical profile advertises only the true authored native mana, riding and scoring mechanics',()=>{
 const pack=room(303).state.abilityRuntime!.pack,hero=pack.characters!['servant.lionking']!;
 const profile=buildTacticalProfile(hero,pack.cards);
 expect(profile.sources.mana).toContain('sc-lionking-1.blessing-of-world-end');
 expect(profile.sources.power).toContain('sc-lionking-1.blessing-of-world-end');
 expect(profile.sources.extraAttack).toContain('sc-lionking-2.riding');
 expect(profile.sources.mobility).toContain('sc-lionking-2.battle-continuation');
 expect(profile.sources.scoring).toContain('sc-lionking-3.rhongomyniad-victory');
 expect(profile.sources.burst).toContain(source(3));
 const altered=structuredClone(pack.cards[source(3)]!);
 altered.abilities.find(a=>a.id==='sc-lionking-3.rhongomyniad-victory')!.effects=[];
 expect(buildTacticalProfile(hero,{...pack.cards,[source(3)]:altered}).sources.scoring).toBeUndefined();
});