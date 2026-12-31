import {expect,it} from 'vitest';
import {createPostOpeningSession,dispatch,humans} from '../acceptance/seven-roster-test-helpers';
import {advanceAbilityPhase,isDeferredAbilityRuntimeProvenanceValidForRestore} from '../../src/ability/interpreter';
import {commitVictoryPoints} from '../../src/core/victory-point-transaction';
import {restoreMatchSession} from '../../src/match-session';
const auth={persistenceSecret:'lionking-blessing-native',persistenceScope:'lionking-blessing-native'};
function room(){return createPostOpeningSession({...auth,seed:303,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
 startingMasterIds:['master.shinji','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
 startingServantIds:['servant.lionking','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});}
it('native Blessing commits actual mana/power and no VP gains, allows costs, expires after the round and restores',()=>{
 let r=room(),s=r.state;advanceAbilityPhase(s,'advance',1);s.round.prioritySeat=s.players[0]!.seat;
 s.players[0]!.mana=8;s.players[0]!.vp=5;
 const source='p1-servant.lionking.skill.sc-lionking-1';
 dispatch(r,'p1',{type:'activate_ability',cardInstanceId:source,abilityId:'sc-lionking-1.blessing-of-world-end'});
 expect(s.players[0]!.mana).toBe(9);
 expect(s.abilityRuntime!.ongoingEffects.some(o=>o.sourceCardId===source&&o.startRound===1&&o.ruleModifiers.some(m=>m.definition.id==='lionking_blessing_total_power'&&m.definition.value===3))).toBe(true);
 expect(commitVictoryPoints(s,{playerId:'p1',after:7,semantic:'rule'}).delta).toBe(0);
 expect(commitVictoryPoints(s,{playerId:'p1',after:3,semantic:'cost'}).delta).toBe(-2);
 r=restoreMatchSession(r.serializeSession(),auth);s=r.state;
 expect(commitVictoryPoints(s,{playerId:'p1',after:4,semantic:'rule'}).delta).toBe(0);
 const proof=s.abilityRuntime!.events.find(e=>e.type==='lionking_blessing_committed')!;expect(proof).toBeDefined();
 const saved=proof.sourceCardId;proof.sourceCardId='p1-servant.lionking.skill.sc-lionking-2';expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(false);proof.sourceCardId=saved;
 const forged=structuredClone(s),fr=forged.abilityRuntime!;
 delete fr.structuredPlayerFlagsByPlayer!.p1!.lionking_no_vp_round;
 fr.events=fr.events.filter(e=>e.type!=='lionking_blessing_committed');
 fr.processedEvents=fr.processedEvents.filter(k=>!k.startsWith('lionking-blessing-committed:'));
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(forged)).toBe(false);
 fr.events=fr.events.filter(e=>!(e.type==='effect_resolved'&&e.abilityId==='sc-lionking-1.blessing-of-world-end'));
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(forged)).toBe(false);
 delete fr.usedAbilities[source+':sc-lionking-1.blessing-of-world-end'];
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(forged)).toBe(false);
 advanceAbilityPhase(s,'advance',2);
 expect(commitVictoryPoints(s,{playerId:'p1',after:4,semantic:'rule'}).delta).toBe(1);
 r=restoreMatchSession(r.serializeSession(),auth);expect(isDeferredAbilityRuntimeProvenanceValidForRestore(r.state)).toBe(true);
});
it('a naked same-round no-VP counter without a committed Blessing must not restore',()=>{
 const r=room(),s=r.state;const rt=s.abilityRuntime!;
 rt.structuredPlayerFlagsByPlayer??={};rt.structuredPlayerFlagsByPlayer.p1??={};
 rt.structuredPlayerFlagsByPlayer.p1.lionking_no_vp_round=s.round.roundNumber;
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(false);
});
