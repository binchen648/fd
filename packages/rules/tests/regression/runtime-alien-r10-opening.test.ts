import {it,expect} from 'vitest';
import {MatchSession,restoreMatchSession} from '../../src/match-session';
import {advanceAbilityPhase} from '../../src/ability/interpreter';
import {currentIndiaCycle} from '../../src/ability/peperoncino-era-cycle';
import {climaxSituations,situationById} from '../../src/core/match-situations';
import {ALIEN_CLIMAX_IDS,settleOlgaRoundEightReplacement} from '../../src/ability/olga-olive-branch';
import {createLostbeltEventPile} from '../../src/core/alien-lostbelt-event-pile';
import {finishOpening,humans,referenceSevenServants} from '../acceptance/seven-roster-test-helpers';

function beforeFirstDedicatedDraw() {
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
  state.lostbeltEventPile=createLostbeltEventPile();
  state.lostbeltEventPile.remaining.sort();
  const fixed=['event.alien_god.divine_ocean','event.alien_god.unified_human_wisdom'];
  state.lostbeltEventPile.remaining=[...fixed,...state.lostbeltEventPile.remaining.filter(x=>!fixed.includes(x))];
  // A controlled seven-seat R10 opening, not a naturally reached R1–R11 match.
  state.round.roundNumber=9;
  (session as unknown as {startRound(round:number):void}).startRound(10);
  return session;
}

it.each(['expand','skip'] as const)('before the R10 dedicated draw: owner chooses %s once; restore and native later entry agree',branch=>{
  const session=beforeFirstDedicatedDraw();
  const d=session.state.abilityRuntime?.pendingDecision;
  expect(d?.target.id).toBe('alien_crypter_predraw_expansion');
  expect(session.state.currentSituationCardId).toBe(ALIEN_CLIMAX_IDS[1]);
  expect(session.state.lostbeltEventPile?.drawn).toHaveLength(0);
  expect(session.getPlayerView('p1').pendingDecision).toBeUndefined();
  const window=session.getClientProjection('p2').interactionWindows.find(w=>w.id===d!.id);
  expect(window?.candidates?.map(c=>c.label)).toEqual(['在深山町扩张（使用本回合扩张）','放弃开场扩张（保留本回合入场扩张）']);
  expect(session.getClientProjection('p1').interactionWindows.some(w=>w.id===d!.id)).toBe(false);
  const cmd={type:'choose_target' as const,decisionId:d!.id,selectedIds:[branch]};
  expect(session.dispatchPlayerAction('p1',cmd).ok).toBe(false);
  const restored=restoreMatchSession(session.serializeSession());
  expect(restored.state.abilityRuntime?.pendingDecision).toEqual(d);
  const originalOrder=[...session.state.lostbeltEventPile!.remaining];
  for(const game of [session,restored]){
    expect(game.dispatchPlayerAction('p2',cmd).ok).toBe(true);
    const s=game.state,cycle=currentIndiaCycle(s)!;
    expect(s.lostbeltEventPile!.drawn).toEqual(originalOrder.slice(0,2));
    expect(cycle.entryRound===10).toBe(branch==='expand');
    expect(game.dispatchPlayerAction('p2',cmd).ok).toBe(false);
    expect(s.players[1]!.locationId).toBeUndefined();
    const publicExpansions=()=>game.state.abilityRuntime!.events.filter(e=>e.type==='india_expansion_placed'&&e.playerId==='p2');
    const first=publicExpansions().length;
    expect(first).toBe(branch==='expand'?1:0);
    if(first)expect(publicExpansions()[0]?.details?.locationId).toBe('miyama_town');
    // Advance only the fixture's phase/seat; entry itself must traverse the public deployment command.
    s.round.activePhase='advance';s.round.prioritySeat=s.players[1]!.seat;
    const deployed=game.dispatchPlayerAction('p2',{type:'deploy_player',locationId:'miyama_town'});
    expect(deployed.ok,JSON.stringify(deployed.rejection)).toBe(true);
    expect(currentIndiaCycle(game.state)?.entryRound).toBe(10);
    expect(publicExpansions()).toHaveLength(1);
  }
});

it('real R10 Ocean two-stage decision is signed and resumable without extra legacy',()=>{
  let session=beforeFirstDedicatedDraw();
  const opening=session.state.abilityRuntime!.pendingDecision!;
  expect(session.dispatchPlayerAction('p2',{type:'choose_target',decisionId:opening.id,selectedIds:['skip']}).ok).toBe(true);
  const s=session.state, actor=s.players[1]!;
  const placement=s.eventPlacements.find(row=>row.eventCardId==='event.alien_god.divine_ocean')!;
  expect(placement).toBeDefined();
  s.round.activePhase='advance';s.round.prioritySeat=actor.seat;
  expect(session.dispatchPlayerAction(actor.id,{type:'deploy_player',locationId:placement.locationId}).ok).toBe(true);
  // Native event source/instance now exists in the original signed R10 flow.
  placement.visibility={scope:'public'};
  advanceAbilityPhase(s,'action',10);s.round.prioritySeat=actor.seat;
  const command={type:'activate_ability' as const,cardInstanceId:placement.ruleInstanceId!,abilityId:'event.alien_god.divine_ocean.exchange-legacy'};
  expect(session.dispatchPlayerAction(actor.id,command).ok).toBe(true);
  for(const selectedId of ['power:1','mana:1']){
    const prior=session.getPlayerView(actor.id).pendingDecision!;
    session=restoreMatchSession(session.serializeSession());
    expect(session.getPlayerView(actor.id).pendingDecision).toEqual(prior);
    expect(session.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:prior.id,selectedIds:[selectedId]}).ok).toBe(true);
  }
  expect(session.getPlayerView(actor.id).pendingDecision).toBeUndefined();
  const balance=()=>session.state.abilityRuntime!.structuredPlayerFlagsByPlayer![actor.id]!['lostbelt.divine-ocean.legacy'];
  expect(balance()).toBe(2);
  session=restoreMatchSession(session.serializeSession());
  expect(balance()).toBe(2);
  expect(session.dispatchPlayerAction(actor.id,command).ok).toBe(false);
});
