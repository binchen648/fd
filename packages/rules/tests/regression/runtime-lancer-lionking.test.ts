import { describe, expect, it } from 'vitest';
import {
  createMatchSession,
  restoreMatchSession,
  getLegalActions,
  calculateCardPower,
  projectCurrentPlayerPowers,
} from '../../src/index';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { commitVictoryPoints } from '../../src/core/victory-point-transaction';
import { initializeActionTurns,advanceAbilityPhase } from '../../src/ability/interpreter';
import {getEventPrintedReward} from '../../src/ability/event-printed-reward';
import {protectedOpposingBattlefieldEvent} from '../../src/ability/opponent-card-zone-protection';
import { finishOpening, referenceSevenMasters, createPostOpeningSession, humans, dispatch,playPair } from '../acceptance/seven-roster-test-helpers';

function createLionKingSession(seed = 20261229) {
  const session = createMatchSession({
    seed,
    startingMasterIds: [
      'master.shinji',
      'master.kayneth',
      'master.kiritsugu',
      'master.maiya',
      'master.gatou',
      'master.irisviel',
      'master.olga-marie',
    ],
    startingServantIds: [
      'servant.lionking',
      'servant.artoriac',
      'servant.drake',
      'servant.achilles',
      'servant.artoria-alt',
      'servant.ereshkigal',
      'servant.tomoe',
    ],
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2', 'p3'],
    preserveRosterOrder: true,
  });
  finishOpening(session);
  return session;
}

const playerOf = (session: ReturnType<typeof createMatchSession>, id: string) =>
  session.state.players.find(pl => pl.id === id)!;

const cardOf = (session: ReturnType<typeof createMatchSession>, id: string) =>
  session.state.cards.find(c => c.instanceId === id)!;

function setActionTurn(session: ReturnType<typeof createMatchSession>, playerId: string, round = 1) {
  const s = session.state;
  const p = playerOf(session, playerId);
  s.round = { roundNumber: round, activePhase: 'action', prioritySeat: p.seat };
  (s as { modeState?: Record<string, unknown> }).modeState = {
    actionTurns: { version: 1, round, byPlayer: { [p.id]: { movement: 'skipped', regularPlay: 'pending' } } },
  };
}

function finishCombatToNextRound(session: ReturnType<typeof createMatchSession>, targetRound: number) {
  (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  for (let guard = 0; guard < 60 && session.state.round.roundNumber < targetRound; guard++) {
    const s = session.state;
    const responseWindow = s.abilityRuntime?.responseWindows?.[0];
    const actor = responseWindow
      ? playerOf(session, responseWindow.controllerId)
      : s.players.find(pl => pl.seat === s.round.prioritySeat)!;
    const legal = getLegalActions(s, actor.id);
    const next =
      legal.find(a => a.type === 'decline_this_window') ??
      legal.find(a => a.type === 'pass_priority') ??
      legal.find(a => a.type === 'advance_phase');
    if (next) {
      const res = session.dispatchPlayerAction(actor.id, next as Parameters<typeof session.dispatchPlayerAction>[1]);
      if (res.ok) continue;
    }
    session.advanceToNextDecision();
    if (session.state.round.activePhase === 'round_end') {
      const started = (session as unknown as { startNextRound(): boolean }).startNextRound();
      if (started) continue;
    }
    if (session.state.round.roundNumber === s.round.roundNumber && session.state.round.activePhase === s.round.activePhase) break;
  }
}

describe('Lancer Batch 2: Lion King (伦戈米尼亚德)', () => {
  it('sc-lionking-1 grants Luck all attributes & unreducible power, and Blessing of World End gives +1 mana, +3 total power, and blocks VP gain this round', () => {
    const session = createLionKingSession(101);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.lionking')!.id;
    const p2Id = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;

    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'miyama_town';
    playerOf(session, p1Id).mana = 5;
    playerOf(session, p1Id).vp = 2;

    // A real settled Luck attack obtains all five attributes only during the combat phase.
    const luckCard = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'basic.luck')!;
    if(luckCard.zone!=='hand'){
      const prior=session.state.cards.find(c=>c.ownerPlayerId===p1Id&&c.zone==='hand')!;
      expect(luckCard.zone).toBe('deck');prior.zone='deck';luckCard.zone='hand';luckCard.visibility={scope:'owner_only',ownerPlayerId:p1Id};
    }
    session.state.round.activePhase='action';session.state.round.prioritySeat=playerOf(session,p1Id).seat;
    initializeActionTurns(session.state);dispatch(session,p1Id,{type:'skip_normal_move'});playPair(session,p1Id,luckCard.instanceId);
    session.state.round.activePhase='battle';

    const attrs = getEffectiveCardAttributes(session.state, luckCard.instanceId);
    expect(attrs).toEqual(expect.arrayContaining(['力量', '迅捷', '魔术', '特殊', '宝具']));

    const baseLuckPower = calculateCardPower(session.state, luckCard.instanceId, 0).value;
    // Negative environmental power cannot reduce Luck
    expect(calculateCardPower(session.state, luckCard.instanceId, -3).value).toBe(baseLuckPower);
    // Opponent power reduction modifier cannot reduce Luck
    session.state.abilityRuntime!.ongoingEffects.push({
      id: 'test-reduce-luck',
      sourceCardId: luckCard.instanceId,
      abilityId: 'test',
      controllerId: p2Id,
      starts: 'immediate',
      startRound: 1,
      duration: 'this_round',
      expiresAtRound: 2,
      cleanup: 'expire_after_duration',
      publicZones: ['attack_area'],
      sourceMustRemainActive: false,
      ruleModifiers: [{
        sourceCardId: luckCard.instanceId,
        controllerId: p2Id,
        definition: { id: 'test-opp-reduce', rule: 'attack.currentPower', operation: 'add', value: -5, scope: { object: 'attack_card', controller: 'engaged_opponents_same_battlefield' } },
      }],
    });
    expect(calculateCardPower(session.state, luckCard.instanceId, 0).value).toBe(baseLuckPower);

    // Activate Blessing of World End in advance phase
    const s1Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.lionking.skill.sc-lionking-1')!.instanceId;
    session.state.round = { roundNumber: 1, activePhase: 'advance', prioritySeat: playerOf(session, p1Id).seat };
    const totalBefore = projectCurrentPlayerPowers(session.state, [p1Id])[p1Id] ?? 0;

    const bless = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s1Id,
      abilityId: 'sc-lionking-1.blessing-of-world-end',
    });
    expect(bless.ok, JSON.stringify(bless.rejection)).toBe(true);
    expect(playerOf(session, p1Id).mana).toBe(6);
    expect((projectCurrentPlayerPowers(session.state, [p1Id])[p1Id] ?? 0) - totalBefore).toBe(3);

    // In Round 1: VP gain is blocked, but VP cost payment is still allowed
    const blockedGain = commitVictoryPoints(session.state, { playerId: p1Id, after: playerOf(session, p1Id).vp + 3, semantic: 'ability' });
    expect(blockedGain.delta).toBe(0);
    expect(playerOf(session, p1Id).vp).toBe(2);

    // Win the battle in Round 1 -> battle VP gain is also blocked (stays 2)
    session.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    finishCombatToNextRound(session, 2);
    expect(session.state.round.roundNumber).toBe(2);
    expect(playerOf(session, p1Id).vp).toBe(2);

    // Round 2: VP block expired -> gaining VP works normally again
    const r2Gain = commitVictoryPoints(session.state, { playerId: p1Id, after: playerOf(session, p1Id).vp + 2, semantic: 'ability' });
    expect(r2Gain.delta).toBe(2);
    expect(playerOf(session, p1Id).vp).toBe(4);

    // B3: moving sc-lionking-1 out of skill zone to discard stops granting Luck all attributes
    const s1CardB3 = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.lionking.skill.sc-lionking-1')!;
    const luckCardB3 = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'basic.luck')!;
    luckCardB3.zone = 'attack_area';
    session.state.abilityRuntime!.cardState[luckCardB3.instanceId] = { active: true, faceDown: false, playedRound: 2, playedAtSequence: 1 };
    session.state.round.activePhase='battle';
    expect(getEffectiveCardAttributes(session.state, luckCardB3.instanceId)).toContain('宝具');
    s1CardB3.zone = 'discard';
    expect(getEffectiveCardAttributes(session.state, luckCardB3.instanceId)).not.toContain('宝具');
  });

  it('sc-lionking-2 keeps >=8 mana gate, supports alternative 2-VP play cost, Battle Continuation move, and Riding (basePower <= 3)', () => {
    const session = createLionKingSession(202);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.lionking')!.id;
    playerOf(session, p1Id).locationId = 'magic_workshop';
    playerOf(session, p1Id).vp = 5;

    const s2Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.lionking.skill.sc-lionking-2')!.instanceId;

    // With 6 mana (below 8 even with +1 mana loan), cannot stage sc-lionking-2 even though VP=5
    playerOf(session, p1Id).mana = 6;
    setActionTurn(session, p1Id, 1);
    const blocked = session.dispatchPlayerAction(p1Id, { type: 'stage_attack_card', cardInstanceId: s2Id, faceDown: false });
    expect(blocked.ok).toBe(false);

    // With 8 mana, staging sc-lionking-2 opens payment choice ('mana' | 'vp' | 'cancel')
    playerOf(session, p1Id).mana = 8;
    const stageOpen = session.dispatchPlayerAction(p1Id, { type: 'stage_attack_card', cardInstanceId: s2Id, faceDown: false });
    expect(stageOpen.ok, JSON.stringify(stageOpen.rejection)).toBe(true);
    const payDecision = session.state.abilityRuntime!.pendingDecision!;
    expect(payDecision.candidates).toEqual(['mana', 'vp', 'cancel']);

    // Save/restore while lionking-stallion-payment is pending preserves the exact decision
    const restoredPending = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'production_executable',
    });
    expect(restoredPending.state.abilityRuntime?.pendingDecision?.candidates).toEqual(['mana', 'vp', 'cancel']);

    // Cancel leaves zero side effects
    expect(restoredPending.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: payDecision.id, selectedIds: ['cancel'] }).ok).toBe(true);
    expect(playerOf(restoredPending, p1Id).vp).toBe(5);
    expect(playerOf(restoredPending, p1Id).mana).toBe(8);

    // B1 regression: cross-card mana cost increase (> 8 mana) still allows staging via 2-VP payment at 8 mana!
    const taxSource = restoredPending.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'basic.luck')!;
    taxSource.zone = 'attack_area';
    restoredPending.state.abilityRuntime!.cardState[taxSource.instanceId] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 1, boardLocationId: 'magic_workshop' };
    restoredPending.state.abilityRuntime!.ongoingEffects.push({
      id: 'test-cost-increase',
      sourceCardId: taxSource.instanceId,
      abilityId: 'test',
      controllerId: p1Id,
      starts: 'immediate',
      startRound: 1,
      duration: 'this_round',
      expiresAtRound: 2,
      cleanup: 'expire_after_duration',
      publicZones: ['attack_area'],
      sourceMustRemainActive: true,
      ruleModifiers: [{
        sourceCardId: taxSource.instanceId,
        controllerId: p1Id,
        definition: { id: 'test-tax', rule: 'card.manaCost', operation: 'add', value: 6, scope: { subject: 'controller', location: 'source_location', zone: ['skill'] } },
      }],
    });
    const stageUnderTax = restoredPending.dispatchPlayerAction(p1Id, { type: 'stage_attack_card', cardInstanceId: s2Id, faceDown: false });
    expect(stageUnderTax.ok, JSON.stringify(stageUnderTax.rejection)).toBe(true);
    expect(restoredPending.state.abilityRuntime?.pendingDecision?.candidates).toEqual(['vp', 'cancel']);

    // B2 regression: fabricated lionking_removed_event_vp / lionking_no_vp_round on non-Lion-King player is rejected on restore
    const nonLkId = session.state.players.find(p => p.id !== p1Id)!.id;
    const tamperedFlags = JSON.parse(JSON.stringify(session.serializeSession()));
    tamperedFlags.state.abilityRuntime.structuredPlayerFlagsByPlayer = {
      ...(tamperedFlags.state.abilityRuntime.structuredPlayerFlagsByPlayer ?? {}),
      [nonLkId]: { lionking_removed_event_vp: 12 },
    };
    expect(() => restoreMatchSession(tamperedFlags, { restorePackKind: 'production_executable' })).toThrow();
    const tamperedRound = JSON.parse(JSON.stringify(session.serializeSession()));
    tamperedRound.state.abilityRuntime.structuredPlayerFlagsByPlayer = {
      ...(tamperedRound.state.abilityRuntime.structuredPlayerFlagsByPlayer ?? {}),
      [p1Id]: { lionking_no_vp_round: 99 },
    };
    expect(() => restoreMatchSession(tamperedRound, { restorePackKind: 'production_executable' })).toThrow();

    // Choose 'vp' (2 VP instead of 4 mana) on the live session
    const pickVp = session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: payDecision.id, selectedIds: ['vp'] });
    expect(pickVp.ok, JSON.stringify(pickVp.rejection)).toBe(true);

    // Stage a second face-down card if needed to satisfy 2-card regular action play
    if (!getLegalActions(session.state, p1Id).some(a => a.type === 'confirm_staged_attack')) {
      const second = getLegalActions(session.state, p1Id).find(a => a.type === 'stage_attack_card' && a.faceDown === true && a.cardInstanceId !== s2Id);
      if (second && second.type === 'stage_attack_card') {
        expect(session.dispatchPlayerAction(p1Id, { type: 'stage_attack_card', cardInstanceId: second.cardInstanceId, faceDown: true }).ok).toBe(true);
      }
    }
    const confirm = session.dispatchPlayerAction(p1Id, { type: 'confirm_staged_attack' });
    expect(confirm.ok, JSON.stringify(confirm.rejection)).toBe(true);

    // Paid 2 VP (5 -> 3) and 0 mana (still 8)!
    expect(playerOf(session, p1Id).vp).toBe(3);
    expect(playerOf(session, p1Id).mana).toBe(8);
    expect(cardOf(session, s2Id).zone).toBe('attack_area');

    // Battle Continuation: move to a battlefield (miyama_town)
    const bc = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s2Id,
      abilityId: 'sc-lionking-2.battle-continuation',
    });
    expect(bc.ok, JSON.stringify(bc.rejection)).toBe(true);
    const bcDec = session.state.abilityRuntime!.pendingDecision!;
    expect(bcDec.candidates).toContain('miyama_town');
    expect(session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: bcDec.id, selectedIds: ['miyama_town'] }).ok).toBe(true);
    expect(playerOf(session, p1Id).locationId).toBe('miyama_town');

    // Riding: put one <=3 power card and one 4-power card into hand; only <=3 is offered
    const lowCard = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'card.cardb1' && c.zone !== 'attack_area')!;
    const highCard = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'card.cardb4' && c.zone !== 'attack_area')!;
    lowCard.zone = 'hand';
    highCard.zone = 'hand';
    const riding = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s2Id,
      abilityId: 'sc-lionking-2.riding',
    });
    expect(riding.ok, JSON.stringify(riding.rejection)).toBe(true);
    const rideDec = session.state.abilityRuntime!.pendingDecision!;
    expect(rideDec.candidates).toContain(lowCard.instanceId);
    expect(rideDec.candidates).not.toContain(highCard.instanceId);
    expect(session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: rideDec.id, selectedIds: [lowCard.instanceId] }).ok).toBe(true);
    expect(cardOf(session, lowCard.instanceId).zone).toBe('attack_area');
  });

  it('sc-lionking-3 actually retires drawn events, displays the physical cumulative amount publicly and rejects forged history', () => {
    const session=createPostOpeningSession({seed:303,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
      startingMasterIds:['master.shinji','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:['servant.lionking','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    const s=session.state,pack=s.abilityRuntime!.pack;
    const original=s.eventPlacements.filter(e=>e.locationId==='miyama_town'&&!pack.eventCatalog?.[e.eventCardId]?.returnsToEventDeck);
    expect(original.length).toBeGreaterThan(0);
    const total=original.reduce((sum,e)=>{const reward=getEventPrintedReward(pack,e.eventCardId);expect(reward.kind).toBe('fixed');return sum+(reward.kind==='fixed'?reward.value:0)},0);
    for(const p of s.players)p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':'magic_workshop';
    s.round.activePhase='action';s.round.prioritySeat=s.players[0]!.seat;s.players[0]!.mana=20;initializeActionTurns(s);
    dispatch(session,'p1',{type:'skip_normal_move'});playPair(session,'p1','p1-servant.lionking.skill.sc-lionking-3');
    s.round.activePhase='battle';(session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    for(const ev of original){expect(s.eventOutsideGame).toContain(ev.eventCardId);expect(s.eventDiscardPile?.some(e=>e.eventCardId===ev.eventCardId)).not.toBe(true)}
    for(const view of [session.getPlayerView('p1'),session.getPlayerView('p2'),session.getPlayerView(undefined)])
      expect(view.players.find(p=>p.id==='p1')?.tokens?.find(t=>t.id==='lionking_removed_event_vp')?.stacks).toBe(total);
    expect(session.projectToClientState('p1').outcome).toBeUndefined();
    const restored=restoreMatchSession(session.serializeSession(),{restorePackKind:'production_executable'});
    expect(restored.state.eventOutsideGame).toEqual(s.eventOutsideGame);
    restored.state.abilityRuntime!.structuredPlayerFlagsByPlayer!.p1!.lionking_removed_event_vp=total+1;
    expect(()=>restoreMatchSession(restored.serializeSession(),{restorePackKind:'production_executable'})).toThrow();
    // Exact threshold and terminal-result tampering are checked by the separate
    // multi-round native test using real wins and actual draws, not seeded totals.
  });

  it('sc-lionking-3 requires a current committed play and respects actual Bedivere event protection', () => {
    const old=createPostOpeningSession({seed:303,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
      startingMasterIds:['master.shinji','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:['servant.lionking','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    const st=old.state;
    st.round.activePhase='action';st.round.prioritySeat=st.players[0]!.seat;st.players[0]!.mana=20;
    for(const p of st.players)p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':'magic_workshop';
    initializeActionTurns(st);dispatch(old,'p1',{type:'skip_normal_move'});playPair(old,'p1','p1-servant.lionking.skill.sc-lionking-3');
    // This bounded retention probe leaves a genuinely played attack in place
    // but crosses the epoch without a new play: no new removal is authorized.
    expect(st.abilityRuntime!.cardState['p1-servant.lionking.skill.sc-lionking-3']?.playedRound).toBe(1);
    st.round.roundNumber=2;st.round.activePhase='battle';
    (old as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    expect(st.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.lionking_removed_event_vp??0).toBe(0);
    expect(st.abilityRuntime!.events.some(e=>e.type==='lionking_removed_event_vp_updated')).toBe(false);

    const protectedRoom=createPostOpeningSession({seed:303,humanPlayerIds:humans,preserveRosterOrder:true,randomizeInitialSeats:false,
      startingMasterIds:['master.shinji','master.kayneth','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:['servant.lionking','servant.bedivere','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    const s=protectedRoom.state;
    for(const p of s.players)p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':'magic_workshop';
    s.round.activePhase='advance';s.round.prioritySeat=s.players[1]!.seat;
    const oath='p2-servant.bedivere.skill.sc-bedivere-2';
    dispatch(protectedRoom,'p2',{type:'activate_ability',cardInstanceId:oath,abilityId:'sc-bedivere-2.guardian-oath'});
    const payment=s.abilityRuntime!.pendingDecision!;dispatch(protectedRoom,'p2',{type:'choose_target',decisionId:payment.id,selectedIds:[payment.candidates[0]!]});
    expect(s.cards.find(c=>c.instanceId===payment.candidates[0])?.zone).toBe('discard');
    expect(protectedOpposingBattlefieldEvent(s,'miyama_town','p1')).toBe(true);
    advanceAbilityPhase(s,'action');s.round.prioritySeat=s.players[0]!.seat;s.players[0]!.mana=20;initializeActionTurns(s);
    const before=s.eventPlacements.filter(e=>e.locationId==='miyama_town').map(e=>e.eventCardId);expect(before.length).toBeGreaterThan(0);
    dispatch(protectedRoom,'p1',{type:'skip_normal_move'});playPair(protectedRoom,'p1','p1-servant.lionking.skill.sc-lionking-3');
    s.round.activePhase='battle';(protectedRoom as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    expect(Object.values(s.abilityRuntime!.trustedBattleResultSnapshots??{}).some(b=>b.winners.includes('p1'))).toBe(true);
    expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.p1?.lionking_removed_event_vp??0).toBe(0);
    expect(s.abilityRuntime!.events.some(e=>e.type==='lionking_removed_event_vp_updated')).toBe(false);
    for(const id of before)expect(s.eventOutsideGame??[]).not.toContain(id);
  });
});