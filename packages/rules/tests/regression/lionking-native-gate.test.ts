import {expect,it} from 'vitest';
import {createPostOpeningSession,dispatch,playPair,humans} from '../acceptance/seven-roster-test-helpers';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {getLegalActions,calculateCardPower} from '../../src/ability/interpreter';
import {initializeActionTurns} from '../../src/ability/interpreter';
import {listEventRuleCandidates} from '../../src/ability/event-rule';
import {validLionKingRemovalHistory} from '../../src/ability/lionking-removal-history';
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
 const e=rt.events.find(x=>x.type==='lionking_removed_event_vp_updated')!,old=e.resultId;
 e.resultId='not-a-real-win';expect(validLionKingRemovalHistory(restored.state)).toBe(false);e.resultId=old;
 expect(validLionKingRemovalHistory(restored.state)).toBe(true);
});