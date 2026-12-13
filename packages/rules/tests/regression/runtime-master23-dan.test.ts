import {test,expect} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {terrainBonusAt} from '../../src/core/terrain-advantage';
test('actual selected Dan: workshop deployment grants 3/5 geographically scoped base terrain, no rival grant',async()=>{
 const masters=['master.dan','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'];
 const s=createMatchSession({seed:72,startingMasterIds:masters,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});const p=s.state.players.find(x=>x.masterCardId==='master.dan')!,other=s.state.players.find(x=>x.id!==p.id)!;
 for(let i=0;i<40;i++){const d=s.state.abilityRuntime!.pendingDecision,w=s.state.abilityRuntime!.responseWindows[0];if(!d&&!w)break;const r=d?s.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):s.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});expect(r.ok).toBe(true);}
 s.state.round.activePhase='advance';s.state.round.prioritySeat=p.seat;
 const totals=()=>[terrainBonusAt(s.state,'miyama_town',p.id,0),terrainBonusAt(s.state,'shinto',p.id,0),terrainBonusAt(s.state,'miyama_town',other.id,0)];
 const before=totals();const r=s.dispatchPlayerAction(p.id,{type:'deploy_player',locationId:'magic_workshop'});expect(r.ok,JSON.stringify(r.rejection)).toBe(true);expect(totals(),JSON.stringify({bonus:s.state.modeState?.terrainBonuses,source:s.state.cards.filter(c=>c.definitionId.includes("master.dan")),window:s.state.abilityRuntime?.responseWindows,events:s.state.abilityRuntime?.events.slice(-6)})).toEqual([before[0]!+3,before[1]!+5,before[2]]);expect(terrainBonusAt(restoreMatchSession(s.serializeSession()).state,'shinto',p.id,0)).toEqual(before[1]!+5);
 for(const [dest,delta] of [['miyama_town',3],['shinto',5]] as const){
  const branch=restoreMatchSession(s.serializeSession());
  for(let i=0;i<30;i++){const w=branch.state.abilityRuntime!.responseWindows[0];if(!w)break;expect(branch.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);}
  branch.state.round.activePhase='action';branch.state.round.prioritySeat=p.seat;
  branch.state.players.find(q=>q.id===p.id)!.mana=15;
  const opponents=branch.state.players.filter(q=>q.id!==p.id); opponents[0]!.locationId=dest; opponents[1]!.locationId=dest; for(const q of opponents.slice(2))q.locationId='magic_workshop';
  const command={type:'normal_move' as const,locationId:dest};
  expect(branch.getPlayerView(p.id).legalActions, dest).toContainEqual(expect.objectContaining(command));
  expect(branch.dispatchPlayerAction(p.id,command).ok).toBe(true);expect(branch.state.players.find(q=>q.id===p.id)!.locationId).toEqual(dest);
  expect(terrainBonusAt(branch.state,dest,p.id,-1)).toBe(delta);
  const {danHonorSuppresses}=await import('../../src/ability/movement-competition-suppression'); expect(danHonorSuppresses(branch.state,p.id,dest)).toBe(true); opponents[0]!.locationId='magic_workshop'; expect(danHonorSuppresses(restoreMatchSession(branch.serializeSession()).state,p.id,dest)).toBe(true);
  const {resolveBattlefield}=await import('../../src/core/combat-resolver');
  const combat=restoreMatchSession(branch.serializeSession()).state;
  combat.round.activePhase='battle';
  const rival=opponents[1]!.id;
  const beforeCombat=combat.players.find(q=>q.id===p.id)!.vp;
  const control=structuredClone(combat);
  delete control.abilityRuntime!.structuredPlayerFlagsByPlayer![p.id]!['dan.honor:'+dest];
  const input={battlefieldId:dest,participants:[{playerId:p.id,totalPower:30},{playerId:rival,totalPower:10}]};
  const settlement=resolveBattlefield(combat,input).nextState;
  const baseline=resolveBattlefield(control,input).nextState;
  const ordinary=baseline.battleResults.at(-1)!;
  const actual=settlement.battleResults.at(-1)!;
  const baselineCompetition=ordinary.vpAdjustments?.find(x=>x.playerId===p.id&&x.source==='competition_vp');
  expect(ordinary.winnerPlayerIds).toContain(p.id);
  expect(actual.winnerPlayerIds).toEqual(ordinary.winnerPlayerIds);
  expect(baselineCompetition?.delta).toBeGreaterThan(0);
  expect(actual.vpAdjustments??[]).toEqual((ordinary.vpAdjustments??[]).filter(x=>x!==baselineCompetition));
  expect(actual.vpReward).toBe(ordinary.vpReward);
  const {applyBattleScoring}=await import('../../src/core/scoring-resolver');
  const scored=applyBattleScoring(settlement).nextState;
  const baselineScored=applyBattleScoring(baseline).nextState;
  expect(scored.players.find(q=>q.id===p.id)!.vp-beforeCombat).toBe(baselineScored.players.find(q=>q.id===p.id)!.vp-beforeCombat-baselineCompetition!.delta);
  branch.state.round.roundNumber++;expect(terrainBonusAt(branch.state,dest,p.id,-1)).toBeUndefined();
 }
});
