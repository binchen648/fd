import { expect,it } from 'vitest';
import { createPostOpeningSession, humans } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase, calculateCardPower, cardManaCost, initializeActionTurns, unmodifiedPrintedAttackRank } from '../../src/ability/interpreter';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { restoreMatchSession } from '../../src/match-session';
import type { AbilityCommand } from '../../src/ability/types';

const HOST='servant.enkidu.skill.sc-enkidu-1', STACK='sc-enkidu-1.stack', PREFIX='sc-enkidu-1.discard-top';
const CHIRON='servant.chiron.skill.sc-chiron-2';
const HOWL='event.witch_on_the_holy_night.howl_at_moon';
const auth={persistenceSecret:'native-enkidu-additive',persistenceScope:'native-enkidu-additive'};
type Session=ReturnType<typeof createPostOpeningSession>;
function setup(eventPoolId='event-set.witch_on_the_holy_night'){
 return createPostOpeningSession({...auth,seed:20261230,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
 startingMasterIds:['master.kayneth','master.maiya','master.kiritsugu','master.shinji','master.gatou','master.irisviel','master.olga-marie'],
 startingServantIds:['servant.enkidu','servant.chiron','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
 eventPoolId});
}
function send(m:Session,actor:string,cmd:AbilityCommand){const result=m.dispatchPlayerAction(actor,cmd);expect(result.ok,JSON.stringify({cmd,rejection:result.rejection})).toBe(true);}
function drain(m:Session,targets:string[]=[]){
 for(let i=0;i<30;i++){
  const r=m.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
  if(d){const chosen=targets[0]&&d.candidates.includes(targets[0])?[targets.shift()!]:d.candidates.slice(0,d.min);send(m,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:chosen});}
  else if(w)send(m,w.controllerId,{type:'decline_this_window',windowId:w.id});
  else {expect(targets).toEqual([]);return;}
 }
 throw Error('native interaction did not settle');
}
function board(m:Session,round:number,actor:string){
 const s=m.state;advanceAbilityPhase(s,'action',round);s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
 s.eventPlacements=[];s.currentSituationModifiers=[];Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{}});
 for(const p of s.players)Object.assign(p,{mana:25,locationId:['p1','p2'].includes(p.id)?'shinto':'magic_workshop'});
 initializeActionTurns(s);drain(m);
}
function physical(m:Session,actor:string,def:string){const c=m.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===def&&['hand','deck','skill'].includes(c.zone));expect(c,def).toBeDefined();return c!;}
function draw(m:Session,actor:string,def:string){const c=physical(m,actor,def);expect(['hand','deck']).toContain(c.zone);c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:actor};return c.instanceId;}
function play(m:Session,actor:string,source:string,hold:string[]=[],skipMove=true){
 const s=m.state;s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
 const dark=s.cards.find(c=>c.ownerPlayerId===actor&&c.instanceId!==source&&!hold.includes(c.instanceId)&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost===0)!;
 expect(dark).toBeDefined();dark.zone='hand';dark.visibility={scope:'owner_only',ownerPlayerId:actor};
 if(skipMove)send(m,actor,{type:'skip_normal_move'});send(m,actor,{type:'stage_attack_card',cardInstanceId:source,faceDown:false});
 send(m,actor,{type:'stage_attack_card',cardInstanceId:dark.instanceId,faceDown:true});send(m,actor,{type:'confirm_staged_attack'});drain(m);
 expect(s.abilityRuntime!.attackPlayFacts?.filter(f=>f.playerId===actor&&f.instanceId===source&&f.round===s.round.roundNumber&&!f.faceDown)).toHaveLength(1);
}
function stack(m:Session,host:string,top:string){
 send(m,'p1',{type:'activate_ability',cardInstanceId:host,abilityId:STACK});
 const d=m.state.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(top);
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 send(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[top]});drain(m);
 expect(m.state.cards.find(c=>c.instanceId===top)?.zone).toBe('enkidu-stack:'+host);
 expect(m.getPlayerView('p2').cards.some(c=>c.instanceId===top)).toBe(false);
}
function values(m:Session,host:string){return [cardManaCost(m.state,host),calculateCardPower(m.state,host).value];}
function next(m:Session,round:number){
 const s=m.state;const internal=m as unknown as {discardRoundAttackAreaCards():void;startRound(round:number):void};
 s.round.activePhase='round_end';internal.discardRoundAttackAreaCards();internal.startRound(round);drain(m);board(m,round,'p1');
}
it('native stack of printed zero-cost two-power adds the host printed values and keeps its actual paid amount',()=>{
 const m=setup(),s=m.state;board(m,1,'p1');
 const host=physical(m,'p1',HOST).instanceId,low=draw(m,'p1','card.cardb1');
 expect(values(m,host)).toEqual([1,2]);play(m,'p1',host,[low]);
 expect(s.abilityRuntime!.cardState[host]?.paidManaOnPlay).toBe(1);
 stack(m,host,low);
 expect(values(m,host)).toEqual([1,4]);
 expect(s.abilityRuntime!.cardState[host]?.paidManaOnPlay).toBe(1);
 expect(unmodifiedPrintedAttackRank(s,s.cards.find(c=>c.instanceId===host)!)).toBe(2);
 expect(getEffectiveCardAttributes(s,host)).toEqual(getEffectiveCardAttributes(s,low));
 const saved=JSON.parse(JSON.stringify(m.serializeSession()));
 const restored=restoreMatchSession(saved,auth,true,'parsed_http_json');
 expect(values(restored,host)).toEqual([1,4]);
 expect(restored.state.cards.find(c=>c.instanceId===low)?.zone).toBe('enkidu-stack:'+host);
 const forged=structuredClone(saved) as ReturnType<Session['serializeSession']>;
 forged.state.cards.find(c=>c.instanceId===low)!.zone='hand';
 expect(()=>restoreMatchSession(forged,auth)).toThrow();
 // The original printed rank is still 2, separate from the acquired base power.
 if(!s.eventDeck.includes(HOWL))s.eventDeck.unshift(HOWL);
 const token=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']).find(r=>r.eventCardId===HOWL)!;
 moveEventRuleCandidates(s,s.abilityRuntime!.pack,[token.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 expect(calculateCardPower(s,host,0,'shinto').value).toBe(8);
 const rival=draw(m,'p2','card.cardq2');play(m,'p2',rival);
 expect([calculateCardPower(s,host,0,'shinto').value,calculateCardPower(s,rival,0,'shinto').value]).toEqual([4,6]);
});
it('native Chiron exchange brings a real one-cost five-power card into Enkidu hand before stacking',()=>{
 const m=setup(),s=m.state;board(m,1,'p1');
 const low=draw(m,'p1','card.cardb1'),high=draw(m,'p2','card.cardb4');
 play(m,'p1',low);play(m,'p2',high);
 const chiron=physical(m,'p2',CHIRON).instanceId;
 s.round.activePhase='battle';s.round.prioritySeat=s.players.find(p=>p.id==='p2')!.seat;
 send(m,'p2',{type:'activate_ability',cardInstanceId:chiron,abilityId:'sc-chiron-2.exchange'});
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 drain(m,[high,low]);
 expect(s.cards.find(c=>c.instanceId===high)).toMatchObject({ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand'});
 next(m,2);
 const host=physical(m,'p1',HOST).instanceId;
 expect(s.cards.find(c=>c.instanceId===high)?.zone).toBe('hand');
 play(m,'p1',host,[high]);stack(m,host,high);
 expect(values(m,host)).toEqual([2,7]);
 expect(s.abilityRuntime!.cardState[host]?.paidManaOnPlay).toBe(1);
 // Complete the actual round and replay the still-stacked physical host.
 s.round.activePhase='battle'; (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();drain(m);
 next(m,3);
 expect(s.cards.find(c=>c.instanceId===host)?.zone).toBe('skill');
 expect(values(m,host)).toEqual([2,7]);
 const otherLow=draw(m,'p1','card.carda1'),before=s.players.find(p=>p.id==='p1')!.mana;
 play(m,'p1',host,[otherLow]);
 expect(s.abilityRuntime!.cardState[host]?.paidManaOnPlay).toBe(2);
 expect(s.players.find(p=>p.id==='p1')!.mana).toBe(before-2);
 stack(m,host,otherLow);
 expect(values(m,host)).toEqual([1,4]);
 const ordered=(state:Session['state'])=>state.cards.filter(c=>c.zone==='enkidu-stack:'+host).map(c=>c.instanceId);
 expect(ordered(s)).toEqual([high,otherLow]);
 send(m,'p1',{type:'activate_ability',cardInstanceId:host,abilityId:PREFIX});
 const d=s.abilityRuntime!.pendingDecision!;
 expect(d.candidates).toEqual([otherLow,high]);
 send(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[otherLow]});drain(m);
 expect(ordered(s)).toEqual([high]);
 expect(values(m,host)).toEqual([2,7]);
});
it('Kitsy forbids ordinary play of zero-cost basic but not the separate native stack command',()=>{
 const m=setup(),s=m.state;board(m,1,'p1');
 const host=physical(m,'p1',HOST).instanceId,zero=draw(m,'p1','card.cardb1');
 const eventId='event.witch_on_the_holy_night.kitsy_land';
 if(!s.eventDeck.includes(eventId))s.eventDeck.unshift(eventId);
 const token=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']).find(r=>r.eventCardId===eventId)!;
 moveEventRuleCandidates(s,s.abilityRuntime!.pack,[token.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 send(m,'p1',{type:'skip_normal_move'});
 expect(m.getPlayerView('p1').legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===zero&&!a.faceDown)).toBe(false);
 expect(m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:zero,faceDown:false}).ok).toBe(false);
 play(m,'p1',host,[zero],false);stack(m,host,zero);
 expect(values(m,host)).toEqual([1,4]);
 // The original skill's physical face-down gate stays closed on the next replay.
 s.round.activePhase='battle'; (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();drain(m);
 next(m,2);
 send(m,'p1',{type:'skip_normal_move'});
 const rejected=m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:host,faceDown:true});
 expect(rejected.ok).toBe(false);
 expect(rejected.rejection?.code).toBe('illegal_face_down');
 expect(s.cards.find(c=>c.instanceId===host)?.zone).toBe('skill');
 expect(m.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===host&&a.abilityId===STACK)).toBe(false);
 expect(m.getPlayerView('p2').cards.some(c=>c.instanceId===zero)).toBe(false);
});
it('the native Inspiration event reduces the combined replay cost through the ordinary payment gate',()=>{
 const m=setup('event-set.moon_holy_grail'),s=m.state;board(m,1,'p1');
 const host=physical(m,'p1',HOST).instanceId,paid=draw(m,'p1','basic.surveil');
 play(m,'p1',host,[paid]);stack(m,host,paid);
 expect(values(m,host)).toEqual([2,5]);
 s.round.activePhase='battle'; (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();drain(m);
 next(m,2);
 expect(cardManaCost(s,host)).toBe(2);
 const id='event.moon_holy_grail.inspiration';
 if(!s.eventDeck.includes(id))s.eventDeck.unshift(id);
 const token=listEventRuleCandidates(s,s.abilityRuntime!.pack,['event_deck']).find(r=>r.eventCardId===id)!;
 moveEventRuleCandidates(s,s.abilityRuntime!.pack,[token.token],'event_battlefield',{locationId:'shinto',visibility:'public'});
 expect(cardManaCost(s,host)).toBe(0);
 const before=s.players.find(p=>p.id==='p1')!.mana;
 play(m,'p1',host);
 expect(s.abilityRuntime!.cardState[host]?.paidManaOnPlay).toBe(0);
 expect(s.players.find(p=>p.id==='p1')!.mana).toBe(before);
});
