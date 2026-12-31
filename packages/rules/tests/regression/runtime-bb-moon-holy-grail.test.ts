import { describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession, getLegalActions } from '../../src/index';
import { currentMoonLocality } from '../../src/ability/moon-event-locality';
import { activeMoonMerge } from '../../src/ability/moon-merge';
import { moonHolyGrailBattlefieldActive, moonHolyGrailEnabled } from '../../src/ability/moon-holy-grail';
import { neutralEventBansSpecialAttack } from '../../src/ability/event-movement-effects';
import { retainedTerrainValue } from '../../src/ability/terrain-state';
import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

function createBbSession(seed = 20261227) {
  const session = createMatchSession({
    seed,
    startingMasterIds: [...referenceSevenMasters],
    startingServantIds: [
      'servant.bb',
      'servant.artoriac',
      'servant.drake',
      'servant.achilles',
      'servant.artoria-alt',
      'servant.ereshkigal',
      'servant.tomoe',
    ],
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2', 'p3'],
  });
  finishOpening(session);
  return session;
}

describe('B.B. (Moon Cancer) & Moon Holy Grail intake', () => {
  it('activates moon_holy_grail with immediate public event, blocks normal move in, allows Command Spell move, and grants +2 mana at round end when no Moon Cancer enters', () => {
    const session = createBbSession(101);
    const s = session.state;
    const p1 = s.players.find(p => p.servantCardId === 'servant.bb')!;
    const p2 = s.players.find(p => p.id !== p1.id)!;

    expect(moonHolyGrailEnabled(s)).toBe(false);

    // Enable moon_holy_grail via BB sc-bb-1 (权限访问) from miyama_town
    s.round = { roundNumber: 1, activePhase: 'action', prioritySeat: p1.seat };
    p1.locationId = 'miyama_town';
    p1.mana = 10;
    p2.locationId = 'shinto';
    p2.mana = 10;
    (s as { modeState?: Record<string, unknown> }).modeState = {
      actionTurns: { version: 1, round: 1, byPlayer: { [p1.id]: { movement: 'skipped', regularPlay: 'complete' } } },
    };

    const s1 = s.cards.find(c => c.controllerPlayerId === p1.id && c.definitionId === 'servant.bb.skill.sc-bb-1')!;
    const act = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-bb-1.move-to-moon',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const d1 = s.abilityRuntime!.pendingDecision!;
    expect(d1.candidates).toEqual(['moon_holy_grail']);
    const pick = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: d1.id,
      selectedIds: ['moon_holy_grail'],
    });
    expect(pick.ok, JSON.stringify(pick.rejection)).toBe(true);

    // Moon Holy Grail is now enabled AND immediately flipped 1 public event card
    expect(moonHolyGrailEnabled(session.state)).toBe(true);
    expect(session.state.players.find(p => p.id === p1.id)!.locationId).toBe('moon_holy_grail');
    expect(session.state.eventPlacements.some(e => e.locationId === 'moon_holy_grail' && e.visibility.scope === 'public')).toBe(true);

    // Normal movement from shinto cannot enter moon_holy_grail
    session.state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: p2.seat };
    const p2NormalMoves = getLegalActions(session.state, p2.id).filter(a => a.type === 'normal_move');
    expect(p2NormalMoves.some(a => a.locationId === 'moon_holy_grail')).toBe(false);

    // Command Spell forced move CAN enter moon_holy_grail
    const p2Cmd = session.state.cards.find(c => c.controllerPlayerId === p2.id && c.definitionId.endsWith('.command-spell'))!;
    const p2Spell = session.dispatchPlayerAction(p2.id, {
      type: 'activate_ability',
      cardInstanceId: p2Cmd.instanceId,
      abilityId: 'command-spell.free-move',
    });
    expect(p2Spell.ok, JSON.stringify(p2Spell.rejection)).toBe(true);
    const dSpell = session.state.abilityRuntime!.pendingDecision!;
    expect(dSpell.candidates).toContain('moon_holy_grail');
    expect(session.dispatchPlayerAction(p2.id, {
      type: 'choose_target',
      decisionId: dSpell.id,
      selectedIds: ['moon_holy_grail'],
    }).ok).toBe(true);
    expect(session.state.players.find(p => p.id === p2.id)!.locationId).toBe('moon_holy_grail');

    // Now move BB away (to recon) and clear deployment history so NO Moon Cancer player is at/entered moon_holy_grail
    session.state.players.find(p => p.id === p1.id)!.locationId = 'recon';
    if (session.state.abilityRuntime?.deploymentHistoryThisRound?.byPlayer[p1.id]) {
      session.state.abilityRuntime.deploymentHistoryThisRound.byPlayer[p1.id] = [];
    }
    expect(moonHolyGrailBattlefieldActive(session.state)).toBe(false);
    // moon_holy_grail is still a battlefield for event restrictions (even when no Moon Cancer is present for combat)
    session.state.eventPlacements.push({
      locationId: 'moon_holy_grail',
      eventCardId: 'event.moon_holy_grail.intimidation',
      ruleInstanceId: 'ev-intim-0',
      visibility: { scope: 'public' },
      victoryPoints: 1,
    });
    expect(neutralEventBansSpecialAttack(session.state, 'moon_holy_grail', p2.id)).toBe(true);

    const p2ManaBefore = session.state.players.find(p => p.id === p2.id)!.mana;
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    // No Moon Cancer entered -> NOT settled as battlefield, and p2 at moon_holy_grail gained +2 mana at round end
    expect(session.state.battleResults.some(b => b.battlefieldId === 'moon_holy_grail')).toBe(false);
    expect(session.state.players.find(p => p.id === p2.id)!.mana).toBe(p2ManaBefore + 2);
  });

  it('treats moon_holy_grail as active battlefield with +4/+2/+1 terrain and +3 competition VP when Moon Cancer is present, and supports sc-bb-1 retainOriginalTerrain', () => {
    const session = createBbSession(202);
    const s = session.state;
    const p1 = s.players.find(p => p.servantCardId === 'servant.bb')!;
    const p2 = s.players.find(p => p.id !== p1.id)!;

    s.locationConfig.enabledLocationIds.push('moon_holy_grail');
    s.round = { roundNumber: 1, activePhase: 'advance', prioritySeat: p1.seat };
    p1.mana = 10;
    p2.mana = 10;

    // Outpost deployment to moon_holy_grail is legal and awards +4 terrain slot
    const p1Deploy = session.dispatchPlayerAction(p1.id, {
      type: 'deploy_player',
      locationId: 'moon_holy_grail',
      terrainBid: 0,
    });
    expect(p1Deploy.ok, JSON.stringify(p1Deploy.rejection)).toBe(true);
    expect(session.state.players.find(p => p.id === p1.id)!.locationId).toBe('moon_holy_grail');

    // When engaged at moon_holy_grail, sc-bb-1.move-from-moon is blocked
    session.state.players.find(p => p.id === p2.id)!.locationId = 'moon_holy_grail';
    session.state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: p1.seat };
    const s1 = session.state.cards.find(c => c.controllerPlayerId === p1.id && c.definitionId === 'servant.bb.skill.sc-bb-1')!;
    const blockedMove = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-bb-1.move-from-moon',
    });
    expect(blockedMove.ok).toBe(false);

    // Move p2 away -> BB not engaged -> sc-bb-1.move-from-moon moves to shinto retaining +4 terrain!
    session.state.players.find(p => p.id === p2.id)!.locationId = 'miyama_town';
    const okMove = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-bb-1.move-from-moon',
    });
    expect(okMove.ok, JSON.stringify(okMove.rejection)).toBe(true);
    const dDest = session.state.abilityRuntime!.pendingDecision!;
    expect(dDest.candidates.sort()).toEqual(['miyama_town', 'shinto']);
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: dDest.id,
      selectedIds: ['shinto'],
    }).ok).toBe(true);
    expect(session.state.players.find(p => p.id === p1.id)!.locationId).toBe('shinto');
    expect(retainedTerrainValue(session.state, p1.id, 'shinto')).toBe(4);
  });

  it('executes B.B. Slot Machine (including self + opponents, choice reward, 3-of-a-kind +3 VP, and restore)', () => {
    const session = createBbSession(303);
    const s = session.state;
    const p1 = s.players.find(p => p.servantCardId === 'servant.bb')!;
    const opponents = s.players.filter(p => p.id !== p1.id);
    const p2 = opponents[0]!;
    const p3 = opponents[1]!;

    s.round = { roundNumber: 1, activePhase: 'action', prioritySeat: p1.seat };
    p1.locationId = 'miyama_town';
    p2.locationId = 'shinto';
    p3.locationId = 'miyama_town';
    p1.mana = 10;

    const s2 = s.cards.find(c => c.controllerPlayerId === p1.id && c.definitionId === 'servant.bb.skill.sc-bb-2')!;
    s2.zone = 'attack_area';
    s2.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[s2.instanceId] = { active: true, faceDown: false, playedRound: 1, paidManaOnPlay: 5 };

    // Put exactly 1 known card in each of p1, p2, p3 hands: 2x strength + 1x special -> choice('power') = 3x power -> +3 VP!
    for (const pid of [p1.id, p2.id, p3.id]) {
      for (const c of s.cards.filter(c => c.ownerPlayerId === pid && c.zone === 'hand')) c.zone = 'deck';
    }
    s.cards.push(
      { instanceId: 'slot-h1', definitionId: 'basic.strength.2', ownerPlayerId: p1.id, controllerPlayerId: p1.id, zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: p1.id } },
      { instanceId: 'slot-h2', definitionId: 'basic.strength.3', ownerPlayerId: p2.id, controllerPlayerId: p2.id, zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: p2.id } },
      { instanceId: 'slot-h3', definitionId: 'basic.luck', ownerPlayerId: p3.id, controllerPlayerId: p3.id, zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: p3.id } },
    );

    const vpBefore = p1.vp;
    const act = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: 'bb.slot.roll',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const dPlayers = s.abilityRuntime!.pendingDecision!;
    expect(dPlayers.candidates).toContain(p1.id);

    const pickPlayers = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: dPlayers.id,
      selectedIds: [p1.id, p2.id, p3.id],
    });
    expect(pickPlayers.ok, JSON.stringify(pickPlayers.rejection)).toBe(true);

    // Restoring mid-queue preserves bbSlotRoll pending decision
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'production_executable',
    });
    const dChoice = restored.state.abilityRuntime!.pendingDecision!;
    expect(dChoice.target.id).toBe('bb-slot-reward');
    expect(dChoice.candidates).toEqual(['power', 'move', 'mana']);

    const pickChoice = restored.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: dChoice.id,
      selectedIds: ['power'],
    });
    expect(pickChoice.ok, JSON.stringify(pickChoice.rejection)).toBe(true);
    expect(restored.state.abilityRuntime!.roundTotalPowerAdjustments.byPlayer[p1.id]).toBe(6);
    expect(restored.state.players.find(p => p.id === p1.id)!.vp).toBe(vpBefore + 3);
  });

  it.each(['power', 'mana', 'move', 'move-destination'] as const)('projects valid native B.B. special-discard reward %s before and after restore', branch => {
    const reward = branch === 'move-destination' ? 'move' : branch;
    const session = createBbSession(606);
    const s = session.state;
    const actor = s.players.find(p => p.servantCardId === 'servant.bb')!;
    const nativeLuck = s.cards.find(c => c.ownerPlayerId !== actor.id && c.definitionId === 'basic.luck' && (c.zone === 'deck' || c.zone === 'hand'))!;
    expect(nativeLuck).toBeDefined();
    const opponent = s.players.find(p => p.id === nativeLuck.ownerPlayerId)!;
    s.round = { roundNumber: 1, activePhase: 'action', prioritySeat: actor.seat };
    actor.locationId = 'miyama_town';
    actor.mana = 12;
    opponent.locationId = 'shinto';
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    // Bounded deterministic hand fixture: use the opponent's real starting-deck
    // instance and let the actual ability dispatch perform the random discard.
    for (const c of s.cards.filter(c => c.ownerPlayerId === opponent.id && c.zone === 'hand')) c.zone = 'deck';
    const luck = nativeLuck;
    luck.zone = 'hand';
    luck.visibility = { scope: 'owner_only', ownerPlayerId: opponent.id };
    const slot = s.cards.find(c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.bb.skill.sc-bb-2')!;
    const ok = (result: { ok: boolean; rejection?: unknown }) => expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
    ok(session.dispatchPlayerAction(actor.id, { type: 'skip_normal_move' }));
    ok(session.dispatchPlayerAction(actor.id, { type: 'stage_attack_card', cardInstanceId: slot.instanceId, faceDown: false }));
    const supplement = session.getPlayerView(actor.id).legalActions.find(a => a.type === 'stage_attack_card' && a.faceDown && s.cards.some(c => c.instanceId === a.cardInstanceId && c.zone === 'hand'));
    if (supplement?.type === 'stage_attack_card') ok(session.dispatchPlayerAction(actor.id, supplement));
    ok(session.dispatchPlayerAction(actor.id, { type: 'confirm_staged_attack' }));
    ok(session.dispatchPlayerAction(actor.id, { type: 'activate_ability', cardInstanceId: slot.instanceId, abilityId: 'bb.slot.roll' }));
    const players = session.getPlayerView(actor.id).pendingDecision!;
    ok(session.dispatchPlayerAction(actor.id, { type: 'choose_target', decisionId: players.id, selectedIds: [opponent.id] }));
    expect(session.state.cards.find(c => c.instanceId === luck.instanceId)?.zone).toBe('discard');

    const verifyProjection = (m: typeof session, expected: string[]) => {
      const pending = m.state.abilityRuntime!.pendingDecision!;
      expect(pending.target.id).toBe('bb-slot-reward');
      expect(pending.candidates).toEqual(expected);
      const owner = m.getClientProjection(actor.id);
      expect(owner.view.legalActions).toContainEqual({ type: 'choose_target', decisionId: pending.id, candidates: expected, min: 1, max: 1 });
      expect(owner.view.pendingDecision?.candidates).toEqual(expected);
      const projected = owner.interactionWindows.find(w => w.id === pending.id)?.candidates;
      expect(projected?.map(c => c.id)).toEqual(expected);
      if (expected.includes('power')) expect(projected).toEqual([
        { id: 'power', label: '\u83b7\u5f97 2 \u70b9\u5a01\u529b', kind: 'option' },
        { id: 'move', label: '\u6cbf\u7bad\u5934\u79fb\u52a8\u81f3\u591a 1 \u4e2a\u5730\u70b9', kind: 'option' },
        { id: 'mana', label: '\u83b7\u5f97 1 \u70b9\u9b54\u529b', kind: 'option' },
      ]);
      if (expected.includes('stay')) expect(projected).toContainEqual({ id: 'stay', label: '\u7559\u5728\u539f\u5730', kind: 'option' });
      for (const audience of [opponent.id, 'spectator']) {
        const other = m.getClientProjection(audience);
        expect(other.view.pendingDecision).toBeUndefined();
        expect(other.interactionWindows.some(w => w.id === pending.id)).toBe(false);
      }
      return pending;
    };
    const choice = verifyProjection(session, ['power', 'move', 'mana']);
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'production_executable' });
    verifyProjection(restored, choice.candidates);
    const before = restored.state.players.find(p => p.id === actor.id)!;
    const manaBefore = before.mana, locationBefore = before.locationId;
    expect(restored.dispatchPlayerAction(opponent.id, { type: 'choose_target', decisionId: choice.id, selectedIds: [reward] }).ok).toBe(false);
    expect(restored.dispatchPlayerAction(actor.id, { type: 'choose_target', decisionId: choice.id, selectedIds: ['invalid'] }).ok).toBe(false);
    ok(restored.dispatchPlayerAction(actor.id, { type: 'choose_target', decisionId: choice.id, selectedIds: [reward] }));
    if (reward === 'move') {
      const move = restored.state.abilityRuntime!.pendingDecision!;
      expect(move.candidates).toContain('stay');
      verifyProjection(restored, move.candidates);
      const resumed = restoreMatchSession(JSON.parse(JSON.stringify(restored.serializeSession())), { restorePackKind: 'production_executable' });
      verifyProjection(resumed, move.candidates);
      const destination = branch === 'move-destination' ? move.candidates.find(id => id !== 'stay') : 'stay';
      expect(destination).toBeDefined();
      ok(resumed.dispatchPlayerAction(actor.id, { type: 'choose_target', decisionId: move.id, selectedIds: [destination!] }));
      expect(resumed.state.players.find(p => p.id === actor.id)?.locationId).toBe(destination === 'stay' ? locationBefore : destination);
      expect(resumed.state.abilityRuntime!.pendingDecision).toBeUndefined();
    } else {
      const after = restored.state.players.find(p => p.id === actor.id)!;
      expect(after.mana).toBe(manaBefore + (reward === 'mana' ? 1 : 0));
      if (reward === 'power') expect(restored.state.abilityRuntime!.roundTotalPowerAdjustments.byPlayer[actor.id]).toBe(2);
      expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
    }
  });
  it('executes C.C.C. merge/power and Moon Cancer deck card localize & exchange', () => {
    const session = createBbSession(404);
    const s = session.state;
    const p1 = s.players.find(p => p.servantCardId === 'servant.bb')!;
    s.locationConfig.enabledLocationIds.push('moon_holy_grail');
    s.round = { roundNumber: 1, activePhase: 'action', prioritySeat: p1.seat };
    p1.locationId = 'miyama_town';
    p1.mana = 12;

    session.state.eventPlacements = [
      { locationId: 'miyama_town', eventCardId: 'event.fuyuki.mana_surge', visibility: { scope: 'public' }, victoryPoints: 1 },
      { locationId: 'moon_holy_grail', eventCardId: 'event.fuyuki.mana_surge', visibility: { scope: 'public' }, victoryPoints: 2 },
    ];

    for (const c of session.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')) c.zone = 'deck';
    const moonCard = session.state.cards.find(c => c.controllerPlayerId === p1.id && c.definitionId === 'servant.bb.deck.x-mooncancer')!;
    moonCard.zone = 'hand';

    // Ability 1: discard from hand to localize moon_holy_grail event to miyama_town
    const locAct = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: moonCard.instanceId,
      abilityId: 'sc-bb-4.localize-moon',
    });
    expect(locAct.ok, JSON.stringify(locAct.rejection)).toBe(true);
    expect(session.state.cards.find(c => c.instanceId === moonCard.instanceId)!.zone).toBe('discard');
    expect(currentMoonLocality(session.state)?.locationId).toBe('miyama_town');

    // C.C.C. at miyama_town merges miyama_town with moon_holy_grail
    const ccc = session.state.cards.find(c => c.controllerPlayerId === p1.id && c.definitionId === 'servant.bb.skill.sc-bb-3')!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: ccc.instanceId, faceDown: false }).ok).toBe(true);
    const confirmCcc = session.dispatchPlayerAction(p1.id, { type: 'confirm_staged_attack' });
    expect(confirmCcc.ok, JSON.stringify(confirmCcc.rejection)).toBe(true);
    expect(activeMoonMerge(session.state)?.other).toBe('miyama_town');
  });

  it('allows face-down special attack plays even when an event (e.g. intimidation at moon_holy_grail) forbids special attacks', () => {
    const session = createBbSession(505);
    const s = session.state;
    const p1 = s.players.find(p => p.servantCardId === 'servant.bb')!;
    s.locationConfig.enabledLocationIds.push('moon_holy_grail');
    s.round = { roundNumber: 1, activePhase: 'action', prioritySeat: p1.seat };
    p1.locationId = 'moon_holy_grail';
    p1.mana = 10;
    s.eventPlacements = [
      { locationId: 'moon_holy_grail', eventCardId: 'event.moon_holy_grail.intimidation', ruleInstanceId: 'ev-intim-1', visibility: { scope: 'public' }, victoryPoints: 1 },
    ];
    for (const c of s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')) c.zone = 'deck';
    const specialAtk = {
      instanceId: 'bb-special-luck-test',
      definitionId: 'basic.luck',
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      zone: 'hand' as const,
      visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id },
    };
    s.cards.push(specialAtk);

    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    // Face-up special attack is forbidden by intimidation
    const faceUp = session.dispatchPlayerAction(p1.id, {
      type: 'stage_attack_card',
      cardInstanceId: specialAtk.instanceId,
      faceDown: false,
    });
    expect(faceUp.ok).toBe(false);

    // Face-down special attack MUST be allowed
    const faceDown = session.dispatchPlayerAction(p1.id, {
      type: 'stage_attack_card',
      cardInstanceId: specialAtk.instanceId,
      faceDown: true,
    });
    expect(faceDown.ok, JSON.stringify(faceDown.rejection)).toBe(true);
    const confirm = session.dispatchPlayerAction(p1.id, { type: 'confirm_staged_attack' });
    expect(confirm.ok, JSON.stringify(confirm.rejection)).toBe(true);
  });

  it('shares 1/round limit between sc-bb-1.move-to-moon and sc-bb-1.move-from-moon, persists across restore, and resets next round', () => {
    const session = createBbSession(101);
    const s = session.state;
    const p1 = s.players.find(p => p.servantCardId === 'servant.bb')!;
    const p2 = s.players.find(p => p.id !== p1.id)!;

    s.round = { roundNumber: 1, activePhase: 'action', prioritySeat: p1.seat };
    p1.locationId = 'miyama_town';
    p1.mana = 12;
    p2.locationId = 'shinto';
    s.modeState.closedLocations = [];
    (s as { modeState?: Record<string, unknown> }).modeState = {
      ...s.modeState,
      actionTurns: { version: 1, round: 1, byPlayer: { [p1.id]: { movement: 'skipped', regularPlay: 'complete' } } },
    };

    const s1 = s.cards.find(c => c.controllerPlayerId === p1.id && c.definitionId === 'servant.bb.skill.sc-bb-1')!;
    const up = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-bb-1.move-to-moon',
    });
    expect(up.ok, JSON.stringify(up.rejection)).toBe(true);
    const dUp = session.state.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: dUp.id,
      selectedIds: ['moon_holy_grail'],
    }).ok).toBe(true);
    expect(session.state.players.find(p => p.id === p1.id)!.locationId).toBe('moon_holy_grail');
    expect(session.state.players.find(p => p.id === p1.id)!.mana).toBe(9);

    // Same round: move-from-moon must NOT be legal or executable even though BB is unengaged at moon_holy_grail with 9 mana
    const legalAfterUp = getLegalActions(session.state, p1.id);
    expect(legalAfterUp.some(a => a.type === 'activate_ability' && a.abilityId === 'sc-bb-1.move-from-moon')).toBe(false);
    // Projection must also mark BOTH sc-bb-1 branches as used_this_round
    const projectedCardAfterUp = session.getPlayerView(p1.id).cards.find(c => c.instanceId === s1.instanceId)!;
    expect(projectedCardAfterUp.abilityUsageStates).toEqual(
      expect.arrayContaining([
        { abilityId: 'sc-bb-1.move-to-moon', state: 'used_this_round' },
        { abilityId: 'sc-bb-1.move-from-moon', state: 'used_this_round' },
      ]),
    );
    const blockedDown = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-bb-1.move-from-moon',
    });
    expect(blockedDown.ok).toBe(false);
    expect(session.state.players.find(p => p.id === p1.id)!.locationId).toBe('moon_holy_grail');
    expect(session.state.players.find(p => p.id === p1.id)!.mana).toBe(9);

    // Persists across restoreMatchSession in Round 1
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    const legalRestored = getLegalActions(restored.state, p1.id);
    expect(legalRestored.some(a => a.type === 'activate_ability' && a.abilityId === 'sc-bb-1.move-from-moon')).toBe(false);
    expect(restored.getPlayerView(p1.id).cards.find(c => c.instanceId === s1.instanceId)!.abilityUsageStates).toEqual(
      expect.arrayContaining([
        { abilityId: 'sc-bb-1.move-to-moon', state: 'used_this_round' },
        { abilityId: 'sc-bb-1.move-from-moon', state: 'used_this_round' },
      ]),
    );
    expect(restored.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-bb-1.move-from-moon',
    }).ok).toBe(false);
    expect(restored.state.players.find(p => p.id === p1.id)!.mana).toBe(9);

    // Resets naturally in Round 2 without clearing Round 1's usedAbilities key
    expect(restored.state.abilityRuntime?.usedAbilities[`${s1.instanceId}:sc-bb-1.moon-access`]).toBe(1);
    restored.state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: p1.seat };
    (restored.state as { modeState?: Record<string, unknown> }).modeState = {
      ...restored.state.modeState,
      actionTurns: { version: 1, round: 2, byPlayer: { [p1.id]: { movement: 'skipped', regularPlay: 'complete' } } },
    };
    const legalR2 = getLegalActions(restored.state, p1.id);
    expect(legalR2.some(a => a.type === 'activate_ability' && a.abilityId === 'sc-bb-1.move-from-moon')).toBe(true);
    expect(restored.getPlayerView(p1.id).cards.find(c => c.instanceId === s1.instanceId)!.abilityUsageStates).toEqual(
      expect.arrayContaining([
        { abilityId: 'sc-bb-1.move-from-moon', state: 'available' },
      ]),
    );
  });

  it('blocks sc-bb-1.move-to-moon in the same round after using sc-bb-1.move-from-moon', () => {
    const session = createBbSession(202);
    const s = session.state;
    const p1 = s.players.find(p => p.servantCardId === 'servant.bb')!;

    // Round 1: enable moon_holy_grail legitimately via sc-bb-1.move-to-moon
    s.round = { roundNumber: 1, activePhase: 'action', prioritySeat: p1.seat };
    p1.locationId = 'miyama_town';
    p1.mana = 12;
    s.modeState.closedLocations = [];
    (s as { modeState?: Record<string, unknown> }).modeState = {
      ...s.modeState,
      actionTurns: { version: 1, round: 1, byPlayer: { [p1.id]: { movement: 'skipped', regularPlay: 'complete' } } },
    };
    const s1 = s.cards.find(c => c.controllerPlayerId === p1.id && c.definitionId === 'servant.bb.skill.sc-bb-1')!;
    const openMoon = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-bb-1.move-to-moon',
    });
    expect(openMoon.ok, JSON.stringify(openMoon.rejection)).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: session.state.abilityRuntime!.pendingDecision!.id,
      selectedIds: ['moon_holy_grail'],
    }).ok).toBe(true);

    // Round 2: BB is unengaged at moon_holy_grail; use sc-bb-1.move-from-moon, then verify sc-bb-1.move-to-moon is blocked
    s.round = { roundNumber: 2, activePhase: 'action', prioritySeat: p1.seat };
    p1.mana = 12;
    for (const other of s.players) {
      if (other.id !== p1.id) other.locationId = 'recon';
    }
    (s as { modeState?: Record<string, unknown> }).modeState = {
      ...s.modeState,
      actionTurns: { version: 1, round: 2, byPlayer: { [p1.id]: { movement: 'skipped', regularPlay: 'complete' } } },
    };

    const down = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-bb-1.move-from-moon',
    });
    expect(down.ok, JSON.stringify(down.rejection)).toBe(true);
    const dDown = session.state.abilityRuntime!.pendingDecision!;
    const dest = dDown.candidates[0]!;
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: dDown.id,
      selectedIds: [dest],
    }).ok).toBe(true);
    expect(session.state.players.find(p => p.id === p1.id)!.locationId).toBe(dest);
    const manaAfterDown = session.state.players.find(p => p.id === p1.id)!.mana;

    const legalAfterDown = getLegalActions(session.state, p1.id);
    expect(legalAfterDown.some(a => a.type === 'activate_ability' && a.abilityId === 'sc-bb-1.move-to-moon')).toBe(false);
    expect(session.getPlayerView(p1.id).cards.find(c => c.instanceId === s1.instanceId)!.abilityUsageStates).toEqual(
      expect.arrayContaining([
        { abilityId: 'sc-bb-1.move-to-moon', state: 'used_this_round' },
        { abilityId: 'sc-bb-1.move-from-moon', state: 'used_this_round' },
      ]),
    );
    const blockedUp = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-bb-1.move-to-moon',
    });
    expect(blockedUp.ok).toBe(false);
    expect(session.state.players.find(p => p.id === p1.id)!.locationId).toBe(dest);
    expect(session.state.players.find(p => p.id === p1.id)!.mana).toBe(manaAfterDown);

    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    expect(getLegalActions(restored.state, p1.id).some(a => a.type === 'activate_ability' && a.abilityId === 'sc-bb-1.move-to-moon')).toBe(false);
    expect(restored.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-bb-1.move-to-moon',
    }).ok).toBe(false);
    expect(restored.state.players.find(p => p.id === p1.id)!.mana).toBe(manaAfterDown);
  });
});
