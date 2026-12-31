import {expect,it} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import {ARJUNA,ARJUNA_S1,ARJUNA_BLESSED_HERO_ABILITY,ARJUNA_BLESSED_HERO_TARGET} from '../../src/ability/arjuna-abilities';
import {finishOpening,humans,dispatch,choose} from '../acceptance/seven-roster-test-helpers';
import {targetNativeLateServant} from '../acceptance/late-servant-seed';
const auth={persistenceSecret:'arjuna-book-native-history',persistenceScope:'arjuna-book-native-history'};
function action(room:ReturnType<typeof createMatchSession>,round:number){
 const s=room.state;advanceAbilityPhase(s,'action',round);s.round.prioritySeat=1;s.round.startingSeat=1;
 s.eventPlacements=[];s.currentSituationModifiers=[];Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.vp=p.id==='p2'?35:13;p.locationId='magic_workshop';}
 s.players[0]!.locationId='miyama_town';s.players[0]!.mana=20;if(round===7)s.players[0]!.commandSpells=1;
 initializeActionTurns(s);
}
function settle(room:ReturnType<typeof createMatchSession>){
 const s=room.state;Object.assign(s.round,{activePhase:'battle',startingSeat:1,prioritySeat:7});
 for(const p of s.players)p.locationId='magic_workshop';expect(room.passPriority('p7').ok).toBe(true);expect(room.state.round.activePhase).toBe('round_end');
}
it('the real last-seal Book replacement permits the new Arjuna passive phase ability, and restores its actual paid decision',()=>{
 let r=targetNativeLateServant(ARJUNA,77,seed=>{
   const room=createMatchSession({...auth,seed,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.shinji','master.sakura','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
   finishOpening(room);action(room,7);dispatch(room,'p1',{type:'activate_ability',cardInstanceId:'p1-master.shinji.command-spell',abilityId:'command-spell.gain-mana'});return room;
 },settle);
 expect(r.state.players[0]!.servantCardId).toBe(ARJUNA);
 const source=r.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===ARJUNA_S1)!;
 expect(source.instanceId).toMatch(/^servant-replace-skill-[1-9][0-9]*$/);expect(source.zone).toBe('skill');
 r=restoreMatchSession(r.serializeSession(),auth);action(r,8);dispatch(r,'p1',{type:'skip_normal_move'});
 const before=r.state.players[0]!.mana;
 const result=r.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:ARJUNA_BLESSED_HERO_ABILITY});
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(r.state.abilityRuntime!.pendingDecision?.target.id).toBe(ARJUNA_BLESSED_HERO_TARGET);
 r=restoreMatchSession(r.serializeSession(),auth);const c=r.state.abilityRuntime!.pendingDecision!.candidates[0]!;choose(r,'p1',[c]);
 expect(r.state.players[0]!.mana).toBe(before-1);expect(r.state.cards.find(card=>card.instanceId===c)?.zone).toBe('hand');
});
