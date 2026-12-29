import { describe, expect, it } from 'vitest';
import { createReplayLog } from '../../src/tools/replay';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { applyBattleScoring } from '../../src/core/scoring-resolver';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import { resolveStandardRoundEnd } from '../../src/core/elimination-resolver';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { initializeAbilityRuntime, advanceAbilityPhase } from '../../src/ability/interpreter';
function sessionFixture(){
 const session=createMatchSession({seed:20260907,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']}),s=session.state,pack=s.abilityRuntime!.pack;
 s.cards=[];s.modeState={};delete s.abilityRuntime;initializeAbilityRuntime(s,pack);s.round.activePhase='action';s.round.prioritySeat=1;s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'shinto':undefined;p.vp=0;}
 for(const [id,owner,definitionId] of [['strong','p1','basic.strength.5'],['weak','p2','basic.strength.1']]){
  s.cards.push({instanceId:id!,definitionId:definitionId!,ownerPlayerId:owner!,controllerPlayerId:owner!,zone:'attack_area',visibility:{scope:'public'}});s.abilityRuntime!.cardState[id!]={active:true,faceDown:false,playedRound:1};
 }
 advanceAbilityPhase(s,'battle');return session;
}
describe('user ruling: cumulative military is removed',()=>{
 it('does not initialize or project military on the real Session and restores new snapshots without requiring it',()=>{
  const session=createMatchSession({seed:20260907});expect(createSeededGameState().players.every(p=>!('militaryResult' in p))).toBe(true);expect(session.state.players.every(p=>!('militaryResult' in p))).toBe(true);
  expect(session.getPlayerView('p1').players.every(p=>!('militaryResult' in p))).toBe(true);const restored=restoreMatchSession(session.serializeSession());expect(restored.getState()).toEqual(session.getState());
 });
 it('default scoring ignores retired military adjustments and never eliminates by the old -8 threshold',()=>{
  const state=createSeededGameState();Object.assign(state.players[1]!,{militaryResult:-7});state.battleResults=[{battlefieldId:'shinto',winnerPlayerIds:['p1'],winnerPlayerId:'p1',tied:false,margin:4,vpReward:2,militaryAdjustments:[{playerId:'p1',delta:4},{playerId:'p2',delta:-4}],participantBreakdowns:[]} as any];
  const before=structuredClone(state);const scored=applyBattleScoring(state).nextState;expect(state).toEqual(before);expect(scored.players[0]!.vp).toBe(2);expect(scored.players[1]!.status).toBe('active');expect((scored.players[1] as any).militaryResult).toBe(-7);
  expect(scored.scoringBreakdown?.flatMap(b=>b.reasons).some(r=>r.source==='military_result'||r.label==='military_threshold')).toBe(false);expect(scored.scoringBreakdown?.every(b=>!('militaryDelta' in b))).toBe(true);expect(applyBattleScoring(scored).nextState.players.map(p=>p.vp)).toEqual(scored.players.map(p=>p.vp));
 });
 it('generates only actual battle participants and winner facts, with no military adjustment output',()=>{
  const session=sessionFixture(),s=session.state;const before=session.getState();const result=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState.battleResults.at(-1)!;expect(result.winnerPlayerIds).toEqual(['p1']);expect(result.participantBreakdowns.map(p=>p.playerId).sort()).toEqual(['p1','p2']);expect(result).not.toHaveProperty('militaryAdjustments');expect(session.getState()).toEqual(before);
 });
 it('settles an actual Session battle and keeps its lower-power loser active until the formal VP round-end rule',()=>{
  const session=sessionFixture();for(let i=0;i<10&&session.state.round.activePhase==='battle';i++){const id=session.state.players.find(p=>p.seat===session.state.round.prioritySeat)!.id;expect(session.passPriority(id).ok).toBe(true);}
  expect(session.state.round.activePhase).toBe('round_end');expect(session.state.players.find(p=>p.id==='p2')!.status).toBe('active');expect(session.battleHistory.at(-1)).not.toHaveProperty('militaryAdjustments');expect(session.state.players.every(p=>!('militaryResult' in p))).toBe(true);
  const restored=restoreMatchSession(session.serializeSession());expect(restored.battleHistory).toEqual(session.battleHistory);expect(restored.state.players).toEqual(session.state.players);
 });
 it('keeps VP cutoff ties at rounds 8/9/10 and final VP resolution, independent of retired extras',()=>{
  const players=[9,8,7,6,6,1].map((vp,i)=>({id:'p'+(i+1),vp,status:'active' as const,militaryResult:i===0?-999:999}));
  expect(resolveStandardRoundEnd(players,8).eliminatedPlayerIds).toEqual(['p6']);expect(resolveStandardRoundEnd(players,9).eliminatedPlayerIds).toEqual(['p4','p5','p6']);expect(resolveStandardRoundEnd(players,10).eliminatedPlayerIds).toEqual(['p3','p4','p5','p6']);expect(resolveStandardRoundEnd(players,11).outcome).toMatchObject({kind:'winner',winnerPlayerId:'p1'});
 });
});

function expectRestoredMilitaryExtrasAreNotProjected(session: ReturnType<typeof sessionFixture>) {
  Object.assign(session.battleHistory.at(-1)!,{militaryAdjustments:[{playerId:'p2',delta:-4}]});
  session.state.scoringBreakdown=[{
    playerId:'p2',vpDelta:0,eliminated:false,
    ...{militaryDelta:-4,reasons:[{source:'military_result',value:-4,label:'shinto.margin'}]},
  }] as unknown as typeof session.state.scoringBreakdown;
  Object.assign(session.state.players[1]!,{militaryResult:-9});
  const restored=restoreMatchSession(session.serializeSession());
  expect(restored.getPlayerView('p1').players[1]).not.toHaveProperty('militaryResult');
  expect(restored.projectToClientState('p1').battleBreakdowns.at(-1)).not.toHaveProperty('militaryAdjustments');
  expect(restored.state.players[1]!.status).toBe('active');
  const replay=createReplayLog({matchId:'old-military-log',seed:'1',initialState:restored.state,steps:[]});
  expect(replay.finalSnapshot.lastScoring?.players[0]).toEqual({playerId:'p2',vpDelta:0,eliminated:false,reasons:[]});
}

it('restores server-authenticated older scoring extras without projecting military adjustments', () => {
  const session=sessionFixture();
  const battle=resolveBattlefield(session.state,{battlefieldId:'shinto'}).nextState.battleResults.at(-1)!;
  // This older receipt shape predates the effective event pool field and its scored receipt.
  delete battle.battleEventEffectiveVp;
  expect(battle).not.toHaveProperty('battleEventEffectiveVp');
  expect(session.state.log.some(entry=>entry.type==='battle_scored')).toBe(false);
  session.battleHistory.push(battle);
  expectRestoredMilitaryExtrasAreNotProjected(session);
});

it('restores retired scoring extras on a native scored battle with an effective event pool receipt', () => {
  const session=sessionFixture();
  for(let i=0;i<10&&session.state.round.activePhase==='battle';i++){
    const id=session.state.players.find(p=>p.seat===session.state.round.prioritySeat)!.id;
    expect(session.passPriority(id).ok).toBe(true);
  }
  expect(session.state.round.activePhase).toBe('round_end');
  expect(session.battleHistory.at(-1)).toMatchObject({battlefieldId:'shinto',battleEventEffectiveVp:0});
  expect(session.state.log.filter(entry=>entry.type==='battle_scored'&&entry.payload?.battlefieldId==='shinto')).toMatchObject([
    {payload:{battleEventEffectiveVp:0,eventPoolRound:1}},
  ]);
  expectRestoredMilitaryExtrasAreNotProjected(session);
});
