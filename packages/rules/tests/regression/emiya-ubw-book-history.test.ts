import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase,initializeActionTurns,isDeferredAbilityRuntimeProvenanceValidForRestore } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { EMIYA,EMIYA_UBW,EMIYA_UBW_HAND_TARGET,hasActiveEmiyaUbw } from '../../src/ability/emiya-ubw';
import { finishOpening,humans,dispatch,playPair } from '../acceptance/seven-roster-test-helpers';
import { targetNativeLateServant } from '../acceptance/late-servant-seed';
import { clean } from './roche-draw-test-helpers';

const auth={persistenceSecret:'emiya-book-history',persistenceScope:'emiya-book-history'};
function boundedAction(r:ReturnType<typeof createMatchSession>,round:number){
 const s=r.state;advanceAbilityPhase(s,'action',round);s.round.prioritySeat=1;s.round.startingSeat=1;
 s.eventPlacements=[];s.currentSituationModifiers=[];
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
 for(const p of s.players){p.vp=p.id==='p2'?35:13;p.locationId='magic_workshop';}
 s.players[0]!.locationId='miyama_town';s.players[0]!.mana=20;if(round===7)s.players[0]!.commandSpells=1;
 initializeActionTurns(s);
}
function settle(r:ReturnType<typeof createMatchSession>){
 const s=r.state;Object.assign(s.round,{activePhase:'battle',startingSeat:1,prioritySeat:7});
 for(const p of s.players)p.locationId='magic_workshop';
 expect(r.passPriority('p7').ok).toBe(true);expect(r.state.round.activePhase).toBe('round_end');
}
it('real Shinji Book random Emiya replacement binds each enrolled skill slot, allows UBW and rejects forged history',()=>{
 let r=targetNativeLateServant(EMIYA,77,seed=>{
  const room=createMatchSession({...auth,seed,preserveRosterOrder:true,humanPlayerIds:humans,randomizeInitialSeats:false,
   startingMasterIds:['master.shinji','master.sakura','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
  finishOpening(room);boundedAction(room,7);dispatch(room,'p1',{type:'activate_ability',cardInstanceId:'p1-master.shinji.command-spell',abilityId:'command-spell.gain-mana'});return room;
 },settle);
 expect(r.state.players[0]!.servantCardId).toBe(EMIYA);
 const source=r.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===EMIYA_UBW)!;expect(source.instanceId).toMatch(/^servant-replace-skill-[1-9][0-9]*$/);
 r=restoreMatchSession(r.serializeSession(),auth);boundedAction(r,8);dispatch(r,'p1',{type:'skip_normal_move'});
 playPair(r,'p1',source.instanceId);const build=r.state.abilityRuntime!.pendingDecision!;expect(build.target.id).toBe(EMIYA_UBW_HAND_TARGET);
 dispatch(r,'p1',{type:'choose_target',decisionId:build.id,selectedIds:build.candidates.slice(0,2)});clean(r);
 expect(hasActiveEmiyaUbw(r.state,'p1')).toBe(true);r=restoreMatchSession(r.serializeSession(),auth);
 const receipt=r.state.abilityRuntime!.events.find(e=>e.type==='servant_replaced'&&e.details?.servantDefinitionId===EMIYA)!;
 expect(receipt.roundNumber).toBe(7);expect(JSON.parse(receipt.details!.skillInstances!)[0]).toEqual([source.instanceId,EMIYA_UBW]);
 expect(r.state.abilityRuntime!.events.filter(e=>e.type==='emiya_ubw_hand_built'&&e.sourceCardId===source.instanceId)).toHaveLength(1);
 const forged=structuredClone(r.state);const replaced=forged.abilityRuntime!.events.find(e=>e.type==='servant_replaced'&&e.details?.servantDefinitionId===EMIYA)!;
 const slots=JSON.parse(replaced.details!.skillInstances!);slots[0][0]='servant-replace-skill-999999';replaced.details!.skillInstances=JSON.stringify(slots);
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(forged)).toBe(false);
},60000);
