import {it,expect} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {finishOpening,humans,dispatch} from '../acceptance/seven-roster-test-helpers';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {calculateCardPower} from '../../src/ability/interpreter';
const auth={persistenceSecret:'roche-ascension-real-secret',persistenceScope:'roche-ascension-real-provider'};
it('native Shakespeare unlock permanently loses both native skills and actual seals, then upgrades the genuine Betrayal entity',()=>{
 const owner='p1',guide='p1-master.roche.skill.s1a',def='master.roche.skill.s2';
 let r=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,startingMasterIds:['master.roche','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});finishOpening(r);
 const s=r.state;s.currentSituationModifiers=[];s.eventPlacements=[];delete s.currentSituationCardId;Object.assign(s.round,{activePhase:'advance',startingSeat:1,prioritySeat:7});for(const p of s.players){p.locationId=p.id===owner?'miyama_town':'shinto';p.mana=12;}r.advanceToNextDecision();
 dispatch(r,owner,{type:'activate_ability',cardInstanceId:guide,abilityId:'roche.giant-guidance'});const betrayal=r.state.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===def)!;expect(betrayal.generatedBy).toBe(guide);
 expect(r.state.players[0]!.commandSpells).toBe(3);
 dispatch(r,owner,{type:'activate_ability',cardInstanceId:'p1-servant.shakespeare.skill.sc-shakespeare-2',abilityId:'sc-shakespeare-2.role-reversal'});
 expect(r.state.players[0]!.commandSpells).toBe(0);expect(r.state.cards.find(c=>c.instanceId===guide)?.zone).toBe('removed_from_game');expect(r.state.cards.find(c=>c.instanceId==='p1-master.roche.skill.s1')?.zone).toBe('removed_from_game');expect(getEffectiveCardAttributes(r.state,betrayal.instanceId)).toContain('魔术');expect(calculateCardPower(r.state,betrayal.instanceId,0).value).toBe(9);
 r=restoreMatchSession(JSON.parse(JSON.stringify(r.serializeSession())),auth);expect(getEffectiveCardAttributes(r.state,betrayal.instanceId)).toContain('魔术');expect(calculateCardPower(r.state,betrayal.instanceId,0).value).toBe(9);expect(r.state.players[0]!.commandSpells).toBe(0);
},30000);