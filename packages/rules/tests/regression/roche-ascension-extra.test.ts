import {it,expect} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {finishOpening,humans,dispatch} from '../acceptance/seven-roster-test-helpers';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {calculateCardPower} from '../../src/ability/interpreter';
import {validatedParticipantDefeatAssignmentHistory,hasEffectDefeat} from '../../src/ability/effect-defeat';
import {ROCHE_ASCENSION_COMMITTED} from '../../src/ability/roche-ascension';
const auth={persistenceSecret:'roche-ascension-extra-secret',persistenceScope:'roche-ascension-extra-real'};
const owner='p1',def='master.roche.skill.s2',guide={type:'activate_ability' as const,cardInstanceId:'p1-master.roche.skill.s1a',abilityId:'roche.giant-guidance'},ascend={type:'activate_ability' as const,cardInstanceId:'p1-servant.shakespeare.skill.sc-shakespeare-2',abilityId:'sc-shakespeare-2.role-reversal'};
function room(){const r=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.roche','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});finishOpening(r);entry(r);return r;}
type Room=ReturnType<typeof room>;
function clean(r:Room){for(let i=0;i<30;i++){const a=r.state.abilityRuntime!,d=a.pendingDecision,w=a.responseWindows[0];if(!d&&!w)return;const out=d?r.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):r.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});expect(out.ok,JSON.stringify(out.rejection)).toBe(true);}throw Error('pending fixture');}
function entry(r:Room){const s=r.state;s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});for(const p of s.players){p.locationId=p.id===owner?'miyama_town':'shinto';p.mana=20;}r.advanceToNextDecision();}
function prepareNext(r:Room){for(const c of r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand')){c.zone='discard';c.visibility={scope:'public'};}r.state.round.activePhase='battle';r['finishBattleRound']();clean(r);}
function startNext(r:Room){expect(r['startNextRound']()).toBe(true);clean(r);}
function ordinary(r:Room,n:number){const cs=r.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','discard'].includes(c.zone)&&c.definitionId!==def).slice(0,n);expect(cs).toHaveLength(n);for(const c of cs){c.zone='deck';c.visibility={scope:'owner_only',ownerPlayerId:owner};}return cs.map(c=>c.instanceId);}
function top(r:Room,ids:string[]){const old=r.state.cards.slice(),picked=ids.map(id=>old.find(c=>c.instanceId===id)!);expect(picked.every(c=>c.zone==='deck'&&c.ownerPlayerId===owner)).toBe(true);r.state.cards=[...picked,...old.filter(c=>!ids.includes(c.instanceId))];}
const signed=(r:Room)=>restoreMatchSession(JSON.parse(JSON.stringify(r.serializeSession())),auth);
it.each([0,1,2] as const)('real ordinary seal uses leave %i seals to lose at ascension; power uses actual loss not printed total',remaining=>{
 let r=room();dispatch(r,owner,guide);const betrayal=r.state.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===def)!;
 for(let n=0;n<3-remaining;n++){dispatch(r,owner,{type:'activate_ability',cardInstanceId:'p1-master.roche.command-spell',abilityId:'command-spell.gain-mana'});}
 expect(r.state.players[0]!.commandSpells).toBe(remaining);dispatch(r,owner,ascend);expect(r.state.players[0]!.commandSpells).toBe(0);expect(calculateCardPower(r.state,betrayal.instanceId,0).value).toBe(remaining*3);expect(getEffectiveCardAttributes(r.state,betrayal.instanceId)).toContain('魔术');r=signed(r);expect(calculateCardPower(r.state,betrayal.instanceId,0).value).toBe(remaining*3);
});
it('bad permanent loss receipt refuses signed restore after a real ascension',()=>{
 const r=room();dispatch(r,owner,guide);dispatch(r,owner,ascend);const restored=signed(r),receipt=restored.state.abilityRuntime!.events.find(e=>e.type===ROCHE_ASCENSION_COMMITTED)!;receipt.details!.lostSeals='2';expect(()=>signed(restored)).toThrow();
});
it('true assigned Betrayal defeat forbids Shakespeare unlock even after a new round clears active defeat',()=>{
 let r=room();dispatch(r,owner,guide);for(let i=1;i<3;i++){prepareNext(r);startNext(r);top(r,ordinary(r,4));entry(r);clean(r);dispatch(r,owner,guide);}
 prepareNext(r);startNext(r);const copies=r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='deck'&&c.definitionId===def);expect(copies).toHaveLength(3);top(r,[...copies.map(c=>c.instanceId),...ordinary(r,3)]);r.state.players[0]!.vp=10;entry(r);const d=r.state.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe('participant-dispute');dispatch(r,owner,{type:'choose_target',decisionId:d.id,selectedIds:['decline']});expect(hasEffectDefeat(r.state,owner)).toBe(true);expect(validatedParticipantDefeatAssignmentHistory(r.state,owner,def,'roche.betrayal.dispute')).toBe(true);
 prepareNext(r);startNext(r);top(r,ordinary(r,3));entry(r);clean(r);r=signed(r);expect(hasEffectDefeat(r.state,owner)).toBe(false);expect(validatedParticipantDefeatAssignmentHistory(r.state,owner,def,'roche.betrayal.dispute')).toBe(true);
 const before=structuredClone(r.state);expect(r.dispatchPlayerAction(owner,ascend).ok).toBe(false);expect(r.state).toEqual(before);
});
it('upgraded Betrayal still grants one true draw in preparation but is legal only as an additional attack',()=>{
 let r=room();dispatch(r,owner,guide);const betrayal=r.state.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===def)!;dispatch(r,owner,ascend);
 prepareNext(r);top(r,[betrayal.instanceId,...ordinary(r,3)]);startNext(r);expect(r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand')).toHaveLength(4);entry(r);clean(r);dispatch(r,owner,{type:'skip_normal_move'});
 const add={type:'stage_attack_card' as const,cardInstanceId:betrayal.instanceId};expect(r.dispatchPlayerAction(owner,add).ok).toBe(false);
 for(let n=0;n<2;n++){const a=r.getPlayerView(owner).legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&r.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'&&c.definitionId!==def));expect(a).toBeDefined();dispatch(r,owner,a!);}
 dispatch(r,owner,add);dispatch(r,owner,{type:'confirm_staged_attack'});expect(r.state.cards.find(c=>c.instanceId===betrayal.instanceId)?.zone).toBe('attack_area');expect(calculateCardPower(r.state,betrayal.instanceId,0).value).toBe(9);r=signed(r);expect(r.state.cards.find(c=>c.instanceId===betrayal.instanceId)?.zone).toBe('attack_area');
},30000);
it('real upgraded Betrayal ordinary preparation refill honors automatic discard recycling for the earned draw',()=>{
 let r=room();dispatch(r,owner,guide);const betrayal=r.state.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===def)!;dispatch(r,owner,ascend);prepareNext(r);
 for(const c of r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='deck'&&c.instanceId!==betrayal.instanceId)){c.zone='discard';c.visibility={scope:'public'};}
 top(r,[betrayal.instanceId]);startNext(r);expect(r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand')).toHaveLength(4);expect(r.state.cards.find(c=>c.instanceId===betrayal.instanceId)?.zone).toBe('hand');expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();r=signed(r);expect(r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand')).toHaveLength(4);
},30000);
it('real ascension with three upgraded Betrayal draws never reopens dispute and still recycles for each earned extra',()=>{
 let r=room();dispatch(r,owner,guide);for(let i=1;i<3;i++){prepareNext(r);startNext(r);top(r,ordinary(r,4));entry(r);clean(r);dispatch(r,owner,guide);}dispatch(r,owner,ascend);prepareNext(r);
 const generated=r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.definitionId===def&&c.zone==='deck');expect(generated).toHaveLength(3);
 for(const c of r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='deck'&&c.definitionId!==def)){c.zone='discard';c.visibility={scope:'public'};}
 top(r,generated.map(c=>c.instanceId));const vp=r.state.players[0]!.vp;startNext(r);expect(r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand')).toHaveLength(6);expect(r.state.abilityRuntime!.pendingDecision).toBeUndefined();expect(r.state.players[0]!.vp).toBe(vp);expect(hasEffectDefeat(r.state,owner)).toBe(false);r=signed(r);expect(r.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='hand')).toHaveLength(6);
},30000);