import { restoreMatchSession } from '../../src/match-session';
import { expect,it } from 'vitest';
import { fantasyTreeWinnerEvidence } from '../../src/ability/alien-climax-evidence';
import { ALIEN_CLIMAX_IDS } from '../../src/ability/olga-olive-branch';
import { resolveBattlefield } from '../../src/core/combat-resolver';
import { createPostOpeningSession,humans,referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import type { AbilityEvent } from '../../src/ability/types';
import { advanceAbilityPhase, processAbilityEvent } from '../../src/ability/interpreter';
import { climaxSituations } from '../../src/core/match-situations';

function fixture(){
  return createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:['master.peperoncino',...referenceSevenMasters.slice(0,6)]});
}

it.each(['sole','co-winner','solo','lost','wrong-round'] as const)('reads current committed Fantasy Tree winner evidence (%s)', branch=>{
  const state=fixture().state;
  const actor=state.players[0]!,other=state.players[1]!;
  actor.masterCardId='master.u-olga-marie';
  actor.vp=0;other.vp=99;
  actor.locationId='miyama_town';
  other.locationId=branch==='solo'?'shinto':'miyama_town';
  state.round={...state.round,roundNumber:11,activePhase:'battle'};
  state.currentSituationCardId=ALIEN_CLIMAX_IDS[2];
  state.eventPlacements=[];
  const input=[{playerId:actor.id,totalPower:branch==='lost'?5:20},...(branch==='solo'?[]:[
    {playerId:other.id,totalPower:branch==='co-winner'?20:10}])];
  const actual=resolveBattlefield(state,{battlefieldId:'miyama_town',participants:input}).nextState;
  actual.round.activePhase='round_end';
  expect(fantasyTreeWinnerEvidence(actual)).toBeUndefined();
  const battle=actual.battleResults.at(-1)!;
  const phase='battle-phase:'+ (branch==='wrong-round'?10:11), battleId=phase+':battle:miyama_town:1';
  const event:AbilityEvent={id:battleId+':result',resultId:battleId+':result',type:'after_battle_result_determined',
    battlePhaseResolutionId:phase,battleId,battlefieldId:'miyama_town',
    battleParticipantIds:input.map(row=>row.playerId),battleResult:{winners:battle.winnerPlayerIds,
      loserIds:input.map(row=>row.playerId).filter(id=>!battle.winnerPlayerIds.includes(id))}};
  // Bounded test uses the real scoring result and the same trusted runtime consumer
  // the Session queue uses. It does not enable the unreleased Lostbelt mode.
  processAbilityEvent(actual,event);
  expect(fantasyTreeWinnerEvidence(actual)?.winnerPlayerId).toBe(['sole','co-winner','solo'].includes(branch)?actor.id:undefined);
});
it('publishes the committed Fantasy Tree winner ahead of VP and restores the outcome without a second score',()=>{
  const session=createPostOpeningSession({seed:17,humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:['master.olga-marie',...referenceSevenMasters.slice(0,6)],
    startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt',
      'servant.ereshkigal','servant.tomoe','servant.kintoki']});
  advanceAbilityPhase(session.state,'action',8);
  const olga=session.state.players[0]!;
  olga.locationId='miyama_town';
  session.state.round.prioritySeat=olga.seat;
  const unlock=session.state.cards.find(card=>card.ownerPlayerId===olga.id &&
    card.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  expect(session.dispatchPlayerAction(olga.id,{type:'activate_ability',cardInstanceId:unlock.instanceId,
    abilityId:'sc-shakespeare-2.role-reversal'}).ok).toBe(true);
  session.state.situationDeck=climaxSituations.map(card=>card.id);
  session.state.round.activePhase='round_end';
  expect(session.stepAiOnce()).toEqual({acted:true,actionType:'settle_round'});
  const state=session.state, [alien,leader]=state.players;
  expect(alien!.masterCardId).toBe('master.u-olga-marie');alien!.locationId='miyama_town';alien!.vp=3;
  leader!.locationId='miyama_town';leader!.vp=90;
  state.round={...state.round,roundNumber:11,activePhase:'battle'};
  state.currentSituationCardId=ALIEN_CLIMAX_IDS[2];
  expect(state.lostbeltEventPile?.remaining).toHaveLength(8);
  state.eventPlacements=[];
  const result=resolveBattlefield(state,{battlefieldId:'miyama_town',participants:[
    {playerId:alien!.id,totalPower:20},{playerId:leader!.id,totalPower:20}]}).nextState.battleResults.at(-1)!;
  expect(result.winnerPlayerIds).toEqual([alien!.id,leader!.id]);
  const battleId='battle-phase:11:battle:miyama_town:1', resultId=battleId+':result';
  processAbilityEvent(state,{id:resultId,resultId,type:'after_battle_result_determined',battleId,
    battlePhaseResolutionId:'battle-phase:11',battlefieldId:'miyama_town',
    battleParticipantIds:result.winnerPlayerIds,battleResult:{winners:result.winnerPlayerIds,loserIds:[]}});
  // These participants decline the ordinary aftermath prompts before round settlement.
  state.abilityRuntime!.responseWindows=[];
  state.round.activePhase='round_end';
  expect(fantasyTreeWinnerEvidence(state)).toEqual({winnerPlayerId:alien!.id,resultId});
  expect(state.abilityRuntime?.pendingDecision).toBeUndefined();
  expect(state.abilityRuntime?.responseWindows).toHaveLength(0);
  expect(state.abilityRuntime?.hostRequests).toHaveLength(0);
  expect(state.abilityRuntime?.pendingPostBattleEvents ?? []).toHaveLength(0);
  state.round.activePhase='cleanup';
  expect(session.stepAiOnce()).toEqual({acted:true,actionType:'finish_battle'});
  expect(session.state.currentSituationCardId).toBeUndefined();
  expect(session.state.situationDiscardPile?.at(-1)).toBe(ALIEN_CLIMAX_IDS[2]);
  expect(session.stepAiOnce()).toMatchObject({acted:false,pauseReason:'match_complete'});
  const expected={kind:'winner',winnerPlayerId:alien!.id,reason:'alien_fantasy_tree',round:11};
  const publicView=session.projectToClientState(leader!.id);
  expect(publicView.outcome).toMatchObject(expected);
  expect(publicView.finalRanking[0]).toMatchObject({playerId:alien!.id,rank:1});
  expect(session.logs.filter(log=>log.type==='final_scoring')).toHaveLength(1);
  const restored=restoreMatchSession(session.serializeSession());
  expect(restored.state.situationDiscardPile?.at(-1)).toBe(ALIEN_CLIMAX_IDS[2]);
  expect(restored.state.lostbeltEventPile).toEqual(state.lostbeltEventPile);
  expect(restored.projectToClientState(leader!.id).outcome).toMatchObject(expected);
  expect(restored.logs.filter(log=>log.type==='final_scoring')).toHaveLength(1);
  // A retained nonblocking host directive is read-only after this special ending.
  restored.state.modeState={...restored.state.modeState,masterDirectives:[{
    id:'historical-r11-directive',directive:'spend_command_spell',controllerId:alien!.id,round:11,
  }]};
  expect(restored.consumeDirective('historical-r11-directive')).toBe(false);
  expect(restored.logs.some(log=>log.type==='directive_consumed' && log.message==='historical-r11-directive')).toBe(false);
});