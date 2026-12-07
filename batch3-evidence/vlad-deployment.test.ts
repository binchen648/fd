import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {advanceAbilityPhase, processAbilityEvent, validVladDeploymentsForRestore} from '../packages/rules/src/ability/interpreter';
const id='servant.vlad';
it.each(['same-field-win','same-field-loss','other-field-win'] as const)('Vlad spends 1, limits -4 to movers and only deploys next round on a same-field win (%s)',async scenario=>{
 const win=scenario==='same-field-win', site=scenario==='other-field-win'?'miyama_town':'shinto';
 const library=JSON.parse(readFileSync('batch3-evidence/preflight/out-medusa-with-seventeen-pilot/fd-playtest-v1.content-library.json','utf8'));
 vi.doMock('../data/generated/fd-playtest-v1.content-library.json',()=>({default:library}));
 const {createMatchSession,restoreMatchSession}=await import('../packages/rules/src/match-session');
 const m=createMatchSession({seed:20261205,startingServantIds:[id,'servant.iskandar','servant.tristan','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt'],humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state, me=s.players.find(p=>p.servantCardId===id)!;
 const [moved,stayed]=s.players.filter(p=>p.id!==me.id);
 expect(moved).toBeDefined();expect(stayed).toBeDefined();
 expect(s.cards.filter(c=>c.zone==='skill'&&c.ownerPlayerId===me.id&&c.definitionId.startsWith(id+'.'))).toHaveLength(3);
 for(let i=0;i<10&&s.abilityRuntime!.responseWindows.length;i++){
  const w=s.abilityRuntime!.responseWindows[0]!;
  expect(m.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
 }
 advanceAbilityPhase(s,'battle');
 for(const p of s.players){p.locationId=[me.id,moved!.id,stayed!.id].includes(p.id)?'shinto':'miyama_town';p.mana=10;}
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.prioritySeat=me.seat;
 s.abilityRuntime!.playersMovedThisRound=[{playerId:moved!.id,locationId:'shinto'}];
 const source=s.cards.find(c=>c.ownerPlayerId===me.id&&c.definitionId==='servant.vlad.skill.sc-vlad-1')!;
 const a=m.dispatchPlayerAction(me.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-vlad-1.defend'});
 expect(a.ok,JSON.stringify(a.rejection)).toBe(true);
 expect(m.state.players.find(p=>p.id===me.id)!.mana).toBe(9);
 expect(m.state.abilityRuntime!.roundTotalPowerAdjustments.byPlayer).toEqual({[moved!.id]:-4});
 const pre=restoreMatchSession(m.serializeSession());
 const winner=scenario==='same-field-loss'?moved!.id:me.id;
 const r=pre.state.round.roundNumber;
 const battleId='battle-phase:'+r+':battle:'+site+':1', resultId=battleId+':result';
 pre.state.battleResults=[{battlefieldId:site,winnerPlayerIds:[winner],winnerPlayerId:winner,tied:false,margin:4,vpReward:1,participantBreakdowns:[]}];
 processAbilityEvent(pre.state,{type:'after_battle_result_determined',id:resultId,resultId,battleId,battlePhaseResolutionId:'battle-phase:'+r,battlefieldId:site,locationId:site,battleParticipantIds:[me.id,moved!.id],battleResult:{winners:[winner],loserIds:[winner===me.id?moved!.id:me.id]}});
 expect(validVladDeploymentsForRestore(pre.state)).toBe(true);
 const restored=restoreMatchSession(pre.serializeSession());
 (restored as unknown as {startRound:(round:number)=>void}).startRound(r+1);
 for(let i=0;i<14&&restored.state.round.activePhase==='round_start';i++) { const w=restored.state.abilityRuntime!.responseWindows[0]; if(!w) break; const result=restored.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}); expect(result.ok,JSON.stringify(result.rejection)).toBe(true); }
 const movedTo=restored.state.players.find(p=>p.id===me.id)?.locationId;
 expect(movedTo,JSON.stringify({round:restored.state.round, mode:(restored.state as any).modeState, windows:restored.state.abilityRuntime!.responseWindows.map(w=>w.id)})).toBe(win?'shinto':undefined);
 expect(restored.state.abilityRuntime!.processedEvents.filter(e=>e==='vlad-deploy:'+(r+1)+':'+source.instanceId)).toHaveLength(win?1:0);
});
