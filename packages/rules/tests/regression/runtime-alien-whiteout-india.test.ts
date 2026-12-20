import {it,expect} from 'vitest';
import {MatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase} from '../../src/ability/interpreter';
import {currentIndiaCycle} from '../../src/ability/peperoncino-era-cycle';
import {climaxSituations,situationById} from '../../src/core/match-situations';
import {ALIEN_CLIMAX_IDS,settleOlgaRoundEightReplacement} from '../../src/ability/olga-olive-branch';
import {indiaTownLocked,indiaTownTerrain,prepareEraCycle} from '../../src/ability/peperoncino-era-cycle';
import {eventAffectsPlayer,WHITEOUT_RESPONSE} from '../../src/ability/alien-blank-earth';
import {finishOpening,humans,referenceSevenServants} from '../acceptance/seven-roster-test-helpers';

function deployIndianTown() {
  const session=new MatchSession({seed:17,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.olga-marie','master.peperoncino','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)]});
  finishOpening(session);
  const state=session.state;
  advanceAbilityPhase(state,'action',8);state.round.prioritySeat=state.players[0]!.seat;
  state.players[0]!.locationId='miyama_town';
  const card=state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  expect(session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:card.instanceId,abilityId:'sc-shakespeare-2.role-reversal'}).ok).toBe(true);
  state.round.activePhase='round_end';const normal=climaxSituations.map(row=>row.id);
  state.situationDeck=[...normal];expect(settleOlgaRoundEightReplacement(state,situationById,normal)?.newCardId).toBe('master.u-olga-marie');
  state.currentSituationCardId=ALIEN_CLIMAX_IDS[0];
  advanceAbilityPhase(state,'advance',9);
  state.round.prioritySeat=state.players[1]!.seat;
  state.players[1]!.locationId=undefined;
  const cycle=currentIndiaCycle(state)!;
  prepareEraCycle(cycle,9);
  // Isolate the genuine R9 Town in the eligible pool, without inserting any event placement.
  for (const card of cycle.cards) if (card.zone==='cycle' && card.kind!=='town') card.zone='reserve';
  const deployed=session.dispatchPlayerAction('p2',{type:'deploy_player',locationId:'miyama_town'});
  expect(deployed.ok,JSON.stringify(deployed.rejection)).toBe(true);
  expect(deployed.events.some(e=>e.type==='whiteout_event_offered')).toBe(false);
  expect(currentIndiaCycle(session.state)?.entryRound).toBe(9);
  return session;
}

it.each([false,true])('Indian R9 Town uses a private Whiteout decision, avoid=%s',avoid=>{
  const session=deployIndianTown();
  const town=session.state.eventPlacements.find(p=>p.eventCardId==='event.india.town.1')!;
  expect(town?.victoryPoints).toBe(2);
  const action=session.getPlayerView('p1').legalActions.find(a=>a.type==='resolve_response'&&a.abilityId===WHITEOUT_RESPONSE);
  if(action?.type!=='resolve_response')throw new Error('Public expansion failed to open the private Whiteout response');
  const projected=session.getClientProjection('p1').interactionWindows.find(w=>w.id===action.windowId);
  expect(projected?.title).toContain('衰败的城镇');
  expect(projected?.candidates?.[0]?.label).toBe('本回合不受此事件影响');
  for(const viewer of ['p2','spectator:india']) {
    expect(session.getPlayerView(viewer).responseWindow).toBeUndefined();
    expect(session.getClientProjection(viewer).interactionWindows.some(w=>w.id===action.windowId)).toBe(false);
  }
  expect(session.dispatchPlayerAction('p2',action).ok).toBe(false);
  const restored=restoreMatchSession(session.serializeSession());
  for(const game of [session,restored]){
    const choice=avoid?action:{type:'decline_this_window' as const,windowId:action.windowId};
    expect(game.dispatchPlayerAction('p1',choice).ok).toBe(true);
    expect(game.state.round.prioritySeat).not.toBe(game.state.players[1]!.seat);
    expect(game.dispatchPlayerAction('p1',choice).ok).toBe(false);
    const placements=game.state.eventPlacements.filter(p=>p.eventCardId===town.eventCardId);
    expect(placements).toEqual([expect.objectContaining({ruleInstanceId:town.ruleInstanceId,publicRevealId:town.publicRevealId,victoryPoints:2})]);
    expect(eventAffectsPlayer(game.state,placements[0]!,'p1')).toBe(!avoid);
    expect(eventAffectsPlayer(game.state,placements[0]!,'p2')).toBe(false);
    expect(indiaTownLocked(game.state,'p2','miyama_town')).toBe(false);
    expect(indiaTownTerrain(game.state,'p2','miyama_town')).toBe(0);
    expect(currentIndiaCycle(game.state)?.entryRound).toBe(9);
  }
});
