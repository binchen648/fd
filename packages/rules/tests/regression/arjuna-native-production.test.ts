import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  ARJUNA,
  ARJUNA_BLESSED_HERO_ABILITY,
  ARJUNA_BLESSED_HERO_PLAY_TARGET,
  ARJUNA_BLESSED_HERO_TARGET,
  ARJUNA_JUDGMENT_ABILITY,
  ARJUNA_PROPHECY_ABILITY,
  ARJUNA_PROPHECY_DEFEAT_EVENT,
  ARJUNA_PROPHECY_DISCARD_TARGET,
  ARJUNA_PROPHECY_WINDOW,
  ARJUNA_S1,
  ARJUNA_S2,
  ARJUNA_S3,
  arjunaHandPrintedPowerSum,
  arjunaProphecyArmedKey,
  buildArjunaBlessedHeroPlayDecision,
  buildArjunaProphecyDiscardDecision,
  isArjunaProphecyArmed,
  validArjunaBlessedHeroPlayDecision,
  validArjunaProphecyDiscardDecision,
  validArjunaProphecyWindow,
} from '../../src/ability/arjuna-abilities';
import { hasEffectDefeat } from '../../src/ability/effect-defeat';
import { advanceAbilityPhase, dispatchAbilityCommand, getLegalActions, initializeActionTurns, isDeferredAbilityRuntimeProvenanceValidForRestore, processAbilityEvent, unmodifiedPrintedAttackRank } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { modeState } from '../../src/ability/round-ledgers';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, humans } from '../acceptance/seven-roster-test-helpers';

const AUTH = {
  persistenceSecret: 'arjuna-native-production-test',
  persistenceScope: 'arjuna-native-production-test',
};

function createArjunaSession(seed: number) {
  const session = createMatchSession({
    seed,
    preserveRosterOrder: true,
    startingMasterIds: ['master.shinji','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds: ['servant.arjuna','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
    humanPlayerIds: [...humans],
    persistenceSecret: AUTH.persistenceSecret,
    persistenceScope: AUTH.persistenceScope,
  });
  finishOpening(session);
  const s = session.state;
  const r = s.abilityRuntime!;
  r.responseWindows = [];
  r.hostRequests = [];
  delete r.pendingDecision;
  delete r.pendingBattleStart;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  delete s.currentSituationCardId;
  const mode = (s as unknown as { modeState?: Record<string, unknown> }).modeState;
  if (mode) {
    delete mode.roundOpening;
    delete mode.matchReveal;
    delete mode.preparationUpkeepRound;
    delete mode.actionTurns;
    mode.cardPlayForbids = [];
    mode.closedLocations = [];
  }
  return session;
}

describe('Arjuna (Archer) native production admission', () => {
  it('loads exact Arjuna authoring archive and compiled library attributes/deck', () => {
    const raw = JSON.parse(readFileSync('data/authoring/servants/servant.arjuna.playtest.json', 'utf8'));
    expect(raw.id).toBe(ARJUNA);
    expect(raw.class).toBe('Archer');
    expect(raw.deck).toHaveLength(12);
    const loaded = loadAuthoringJson(raw);
    expect(loaded.report).toEqual([]);
    expect(loaded.cards[ARJUNA_S1]?.playTiming).toEqual({ mode: 'ability_only' });
    expect(loaded.cards[ARJUNA_S2]?.cardFace).toMatchObject({ cost: 3, basePower: 7, attributes: ['敏捷', '宝具'] });
    expect(loaded.cards[ARJUNA_S3]?.cardFace).toMatchObject({ cost: 9, basePower: 15, attributes: ['宝具'] });

    const compiled = JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json', 'utf8'));
    const compiledS2 = compiled.cards.find((c: { id: string }) => c.id === ARJUNA_S2);
    expect(compiledS2).toMatchObject({ attribute: 'agility', attributes: ['agility', 'special'], printedCost: 3, printedValue: 7 });
    const compiledS3 = compiled.cards.find((c: { id: string }) => c.id === ARJUNA_S3);
    expect(compiledS3).toMatchObject({ attribute: 'special', attributes: ['special'], printedCost: 9, printedValue: 15 });
  });

  it('S1 Blessed Hero: pays 1 mana to fetch basic from deck/discard, offers optional +2 mana play with signed restore, and enforces native source gate', () => {
    const session = createArjunaSession(20261291);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';

    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARJUNA_S1)!;
    // Put card.cardb4 (力量攻击5, cost 1) in deck
    const b4 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.cardb4')!;
    b4.zone = 'deck';

    p1.mana = 6;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;

    // Activate S1: pays 1 mana (6 -> 5), picks b4 from deck -> opens optional play decision
    const act = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: ARJUNA_BLESSED_HERO_ABILITY,
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    expect(session.state.abilityRuntime!.pendingDecision?.target.id).toBe(ARJUNA_BLESSED_HERO_TARGET);
    const pick = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: session.state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [b4.instanceId],
    });
    expect(pick.ok, JSON.stringify(pick.rejection)).toBe(true);
    expect(session.state.players[0]!.mana).toBe(5);
    expect(session.state.cards.find(c => c.instanceId === b4.instanceId)?.zone).toBe('hand');
    expect(session.state.abilityRuntime!.pendingDecision?.target.id).toBe(ARJUNA_BLESSED_HERO_PLAY_TARGET);

    // Mid-decision signed restore preserves the optional play decision
    const restored = restoreMatchSession(session.serializeSession(), AUTH);
    const playDec = restored.state.abilityRuntime!.pendingDecision!;
    expect(playDec.target.id).toBe(ARJUNA_BLESSED_HERO_PLAY_TARGET);

    // Choose play: pays 2 extra mana + 1 card cost (5 -> 2) and plays b4 face-up into attack_area
    const playRes = restored.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: playDec.id,
      selectedIds: [`play:${b4.instanceId}`],
    });
    expect(playRes.ok, JSON.stringify(playRes.rejection)).toBe(true);
    expect(restored.state.players[0]!.mana).toBe(2);
    expect(restored.state.cards.find(c => c.instanceId === b4.instanceId)?.zone).toBe('attack_area');

    // Negative: non-native source injection must be rejected
    const fakeId = `${p2.id}-fake-arjuna-s1`;
    restored.state.cards.push({
      instanceId: fakeId,
      definitionId: ARJUNA_S1,
      ownerPlayerId: p2.id,
      controllerPlayerId: p2.id,
      zone: 'skill',
      visibility: { scope: 'public' },
      generatedBy: 'test_injection',
    });
    restored.state.players[1]!.mana = 5;
    const forged = restored.dispatchPlayerAction(p2.id, {
      type: 'activate_ability',
      cardInstanceId: fakeId,
      abilityId: ARJUNA_BLESSED_HERO_ABILITY,
    });
    expect(forged.ok).toBe(false);
  });

  it('S2 Agni Gandiva (Prophecy Shot): discards 0..3, computes hand printed-power sum at trigger instant (Q2), defeats matching opponent, and validates signed restore + tamper negative', () => {
    const session = createArjunaSession(20261292);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';

    const s2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARJUNA_S2)!;
    // Arrange p1 hand: b1 (2), a2 (3), luck (4), q1 (2) -> discard q1 + luck leaves b1 (2) + a2 (3) = sum 5
    for (const c of s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')) c.zone = 'deck';
    const b1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.cardb1')!;
    const a2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.carda2')!;
    const luck = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId.includes('luck'))!;
    const q1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.cardq1')!;
    for (const c of [b1, a2, luck, q1]) c.zone = 'hand';

    // Arrange p2 hand with a printed-power 5 attack (card.cardb4 or card.cardq4) + another card
    const p2Power5 = s.cards.find(c => c.ownerPlayerId === p2.id && (c.definitionId === 'card.cardb4' || c.definitionId === 'card.cardq4'))!;
    const p2Other = s.cards.find(c => c.ownerPlayerId === p2.id && c.instanceId !== p2Power5.instanceId && c.definitionId === 'card.cardb1')!;
    p2Power5.zone = 'hand';
    p2Other.zone = 'hand';

    p1.mana = 10;
    p2.mana = 10;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;

    // Play S2 face-up + q1? No, keep q1 in hand and play S2 + one dark deck card moved to hand
    const darkFiller = s.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'deck')!;
    darkFiller.zone = 'hand';
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s2.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: darkFiller.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const res = session.dispatchPlayerAction(p1.id, cmd);
      expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
    }
    expect(session.state.abilityRuntime!.revealedServants).toContain(p1.id);

    // Activate S2 Prophecy Shot -> discard q1 + luck (leaving b1=2, a2=3 => sum 5)
    const propAct = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: ARJUNA_PROPHECY_ABILITY,
    });
    expect(propAct.ok, JSON.stringify(propAct.rejection)).toBe(true);
    expect(session.state.abilityRuntime!.pendingDecision?.target.id).toBe(ARJUNA_PROPHECY_DISCARD_TARGET);
    const discRes = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: session.state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [q1.instanceId, luck.instanceId],
    });
    expect(discRes.ok, JSON.stringify(discRes.rejection)).toBe(true);
    expect(arjunaHandPrintedPowerSum(session.state, p1.id)).toEqual({ count: 2, sum: 5 });

    // End p1 action turn, p2 plays printed-power 5 face-up attack + dark p2Other -> queues Prophecy Shot in responseWindows!
    const passP1 = session.passPriority(p1.id);
    expect(passP1.ok, JSON.stringify(passP1.rejection)).toBe(true);
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: p2Power5.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: p2Other.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const res = session.dispatchPlayerAction(p2.id, cmd);
      expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
    }

    // Trigger window must be queued in responseWindows (shared serial queue) for p1 and survive signed restore
    const propWin = session.state.abilityRuntime!.responseWindows.find(w => w.opens === ARJUNA_PROPHECY_WINDOW)!;
    expect(propWin).toBeDefined();
    expect(propWin.controllerId).toBe(p1.id);

    // Re-signed semantic tamper negative: forged responseWindow with wrong event/card fails restore
    const badWinSession = restoreMatchSession(session.serializeSession(), AUTH);
    badWinSession.state.abilityRuntime!.responseWindows.push({
      ...structuredClone(propWin),
      id: `arjuna-prophecy-window:${s2.instanceId}:forged-event`,
      event: { ...propWin.event, id: 'forged-event' },
    });
    expect(() => restoreMatchSession(badWinSession.serializeSession(), AUTH)).toThrow();

    // Valid mid-window signed restore -> resolve_response discards all hand cards and defeats p2
    const restoredMid = restoreMatchSession(session.serializeSession(), AUTH);
    const liveWin = restoredMid.state.abilityRuntime!.responseWindows.find(w => w.opens === ARJUNA_PROPHECY_WINDOW)!;
    const commitDefeat = restoredMid.dispatchPlayerAction(p1.id, {
      type: 'resolve_response',
      windowId: liveWin.id,
      cardInstanceId: liveWin.choices[0]!.cardInstanceId,
      abilityId: ARJUNA_PROPHECY_ABILITY,
    });
    expect(commitDefeat.ok, JSON.stringify(commitDefeat.rejection)).toBe(true);
    expect(restoredMid.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')).toHaveLength(0);
    expect(hasEffectDefeat(restoredMid.state, p2.id)).toBe(true);

    // Post-defeat signed restore passes
    const restoredAfter = restoreMatchSession(restoredMid.serializeSession(), AUTH);
    expect(hasEffectDefeat(restoredAfter.state, p2.id)).toBe(true);

    // Re-signed semantic tamper negative: forged prophecy defeat without arjuna_prophecy_defeat event must fail restore
    restoredAfter.state.abilityRuntime!.events = restoredAfter.state.abilityRuntime!.events.filter(
      e => e.type !== 'arjuna_prophecy_defeat',
    );
    const tamperedSerialized = restoredAfter.serializeSession();
    expect(() => restoreMatchSession(tamperedSerialized, AUTH)).toThrow();
  });

  it('S2 Prophecy Shot queues behind an on-play ("打出时") window without dropping and supports decline_this_window', () => {
    const session = createArjunaSession(20261295);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!; // Billy: S2 Thunderer or basic.surveil (printed power 3, on_card_played draw/look)
    for (const p of s.players) p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';
    const s2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARJUNA_S2)!;
    for (const c of s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')) c.zone = 'deck';
    const a2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.carda2')!; // printed power 3
    const darkFiller = s.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'deck' && c.instanceId !== a2.instanceId)!;
    a2.zone = 'hand';
    darkFiller.zone = 'hand';

    // p2 plays basic.surveil (printed power 3, has on_card_played trigger) + dark card
    const p2Surveil = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'basic.surveil')!;
    const p2Other = s.cards.find(c => c.ownerPlayerId === p2.id && c.instanceId !== p2Surveil.instanceId && c.definitionId === 'card.cardb1')!;
    p2Surveil.zone = 'hand';
    p2Other.zone = 'hand';

    p1.mana = 10;
    p2.mana = 10;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s2.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: darkFiller.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(session.dispatchPlayerAction(p1.id, cmd).ok).toBe(true);
    }
    expect(session.dispatchPlayerAction(p1.id, { type: 'activate_ability', cardInstanceId: s2.instanceId, abilityId: ARJUNA_PROPHECY_ABILITY }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: session.state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [],
    }).ok).toBe(true);
    expect(arjunaHandPrintedPowerSum(session.state, p1.id)).toEqual({ count: 1, sum: 3 });
    expect(session.passPriority(p1.id).ok).toBe(true);

    // p2 plays basic.surveil (power 3, on_card_played opens a surveil pendingDecision FIRST!)
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: p2Surveil.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: p2Other.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(session.dispatchPlayerAction(p2.id, cmd).ok, JSON.stringify(cmd)).toBe(true);
    }
    // Even if surveil opened a pendingDecision ("打出时"), Prophecy Shot ("打出后") MUST be queued in responseWindows!
    const queuedWin = session.state.abilityRuntime!.responseWindows.find(w => w.opens === ARJUNA_PROPHECY_WINDOW);
    expect(queuedWin).toBeDefined();
    // If p2 has a pending surveil decision, resolve it first -> then p1's Prophecy Shot window surfaces!
    if (session.state.abilityRuntime!.pendingDecision) {
      const pd = session.state.abilityRuntime!.pendingDecision!;
      expect(session.dispatchPlayerAction(pd.controllerId, {
        type: 'choose_target',
        decisionId: pd.id,
        selectedIds: pd.candidates.slice(0, pd.min),
      }).ok).toBe(true);
    }
    const activeWin = session.state.abilityRuntime!.responseWindows[0]!;
    expect(activeWin.opens).toBe(ARJUNA_PROPHECY_WINDOW);
    expect(activeWin.controllerId).toBe(p1.id);
    // Declining cleanly closes the window without discarding hand or defeating p2
    const decRes = session.dispatchPlayerAction(p1.id, { type: 'decline_this_window', windowId: activeWin.id });
    expect(decRes.ok, JSON.stringify(decRes.rejection)).toBe(true);
    expect(session.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')).toHaveLength(1);
    expect(hasEffectDefeat(session.state, p2.id)).toBe(false);
  });

  it('S3 Pashupata (Judgment): closes own active Luck, defeats non-NP opponents even with 0 Luck (Q2), spares Hokusai-dyed NP opponent, and enforces per_game limit', () => {
    const session = createArjunaSession(20261293);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!; // no NP -> defeated
    const p3 = s.players[2]!; // dyed NP -> spared
    for (const p of s.players) {
      p.locationId = [p1.id, p2.id, p3.id].includes(p.id) ? 'miyama_town' : 'recon';
    }
    const s3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARJUNA_S3)!;
    const p1Luck = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId.includes('luck'));
    expect(p1Luck, JSON.stringify(s.cards.filter(c => c.ownerPlayerId === p1.id).map(c => c.definitionId))).toBeDefined();
    p1Luck!.zone = 'hand';

    p1.mana = 12;
    p2.mana = 10;
    p3.mana = 10;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s3.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: p1Luck!.instanceId, faceDown: false },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const res = session.dispatchPlayerAction(p1.id, cmd);
      expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
    }
    expect(session.state.abilityRuntime!.revealedServants).toContain(p1.id);

    // End action turns for all 7 players so the session naturally enters battle phase (coherent replay envelope)
    const p2Hand = s.cards.filter(c => c.ownerPlayerId === p2.id && c.zone === 'hand');
    const p3Hand = s.cards.filter(c => c.ownerPlayerId === p3.id && c.zone === 'hand');
    const p2Atk = p2Hand[0]!;
    const p2Dark = p2Hand[1]!;
    const p3Atk = p3Hand[0]!;
    const p3Dark = p3Hand[1]!;
    expect(session.passPriority(p1.id).ok).toBe(true);
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: p2Atk.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: p2Dark.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(session.dispatchPlayerAction(p2.id, cmd).ok, JSON.stringify(cmd)).toBe(true);
    }
    expect(session.passPriority(p2.id).ok).toBe(true);
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: p3Atk.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: p3Dark.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(session.dispatchPlayerAction(p3.id, cmd).ok, JSON.stringify(cmd)).toBe(true);
    }
    expect(session.passPriority(p3.id).ok).toBe(true);
    // Dye p3Atk with Hokusai 【宝具】 color token to verify color-token-aware NP protection
    session.state.abilityRuntime!.cardState[p3Atk.instanceId]!.colorTokenAttribute = '宝具';
    for (const pl of session.state.players.slice(3)) {
      const h = session.state.cards.filter(c => c.ownerPlayerId === pl.id && c.zone === 'hand');
      expect(session.dispatchPlayerAction(pl.id, { type: 'skip_normal_move' }).ok).toBe(true);
      if (h.length >= 2) {
        expect(session.dispatchPlayerAction(pl.id, { type: 'stage_attack_card', cardInstanceId: h[0]!.instanceId, faceDown: false }).ok).toBe(true);
        expect(session.dispatchPlayerAction(pl.id, { type: 'stage_attack_card', cardInstanceId: h[1]!.instanceId, faceDown: true }).ok).toBe(true);
        expect(session.dispatchPlayerAction(pl.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
      }
      const pp = session.passPriority(pl.id);
      expect(pp.ok, JSON.stringify({ pl: pl.id, rejection: pp.rejection })).toBe(true);
    }
    expect(session.state.round.activePhase).toBe('battle');
    const judg = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s3.instanceId,
      abilityId: ARJUNA_JUDGMENT_ABILITY,
    });
    expect(judg.ok, JSON.stringify(judg.rejection)).toBe(true);
    // Own active Luck is closed; p2 (no NP) is defeated; p3 (color-token dyed NP) is spared!
    expect(session.state.abilityRuntime!.cardState[p1Luck!.instanceId]?.active).toBe(false);
    expect(hasEffectDefeat(session.state, p2.id)).toBe(true);
    expect(hasEffectDefeat(session.state, p3.id)).toBe(false);

    // Signed restore passes cleanly
    const restored = restoreMatchSession(session.serializeSession(), AUTH);
    expect(hasEffectDefeat(restored.state, p2.id)).toBe(true);
    expect(hasEffectDefeat(restored.state, p3.id)).toBe(false);

    // Re-signed semantic tamper negative for S3 Judgment
    restored.state.abilityRuntime!.events = restored.state.abilityRuntime!.events.filter(
      e => e.type !== 'arjuna_judgment_defeat',
    );
    expect(() => restoreMatchSession(restored.serializeSession(), AUTH)).toThrow();

    // Case B: 0 active Luck still defeats engaged non-NP opponents (Q2)
    const zeroLuck = createArjunaSession(20261294);
    const zs = zeroLuck.state;
    const zp1 = zs.players[0]!;
    const zp2 = zs.players[1]!;
    for (const p of zs.players) p.locationId = [zp1.id, zp2.id].includes(p.id) ? 'miyama_town' : 'recon';
    const zs3 = zs.cards.find(c => c.ownerPlayerId === zp1.id && c.definitionId === ARJUNA_S3)!;
    const zHand = zs.cards.find(c => c.ownerPlayerId === zp1.id && c.zone === 'hand' && !c.definitionId.includes('luck'))!;
    zp1.mana = 12;
    advanceAbilityPhase(zs, 'action', 1);
    initializeActionTurns(zs);
    zs.round.prioritySeat = zp1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: zs3.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: zHand.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(zeroLuck.dispatchPlayerAction(zp1.id, cmd).ok).toBe(true);
    }
    advanceAbilityPhase(zeroLuck.state, 'battle', 1);
    zeroLuck.state.round.prioritySeat = zp1.seat;
    expect(zeroLuck.dispatchPlayerAction(zp1.id, {
      type: 'activate_ability',
      cardInstanceId: zs3.instanceId,
      abilityId: ARJUNA_JUDGMENT_ABILITY,
    }).ok).toBe(true);
    expect(hasEffectDefeat(zeroLuck.state, zp2.id)).toBe(true);

    // Negative (per_game limit): after playing S3 once, attempting to stage S3 again in Round 2 must be rejected
    (zeroLuck as unknown as { discardRoundAttackAreaCards(): void }).discardRoundAttackAreaCards();
    expect(zeroLuck.state.cards.find(c => c.instanceId === zs3.instanceId)?.zone).toBe('removed_from_game');
  });

  it('closes audit findings B1 (preventEffects), B2 (close protection), B3 (alicePhantom), B4 (restore provenance), F1 (single trigger), F2 (off-battlefield S3)', () => {
    // B1 & F1: S2 Prophecy Shot blocked by preventEffects (no window, no discard, no fake defeat) & single-trigger disarm
    const s1 = createArjunaSession(20261295);
    const st1 = s1.state;
    const p1 = st1.players[0]!;
    const p2 = st1.players[1]!;
    for (const p of st1.players) p.locationId = [p1.id, p2.id].includes(p.id) ? 'miyama_town' : 'recon';
    p1.mana = 12;
    p2.mana = 10;
    const s2Card = st1.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARJUNA_S2)!;
    const p1Hand = st1.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand');
    const p2Power2 = st1.cards.find(c => c.ownerPlayerId === p2.id && st1.abilityRuntime!.pack.cards[c.definitionId]?.cardFace?.basePower === 2)!;
    p2Power2.zone = 'hand';
    const p2Dark = st1.cards.find(c => c.ownerPlayerId === p2.id && c.instanceId !== p2Power2.instanceId && c.zone === 'hand')!;
    // Keep exactly 1 card with basePower 2 in p1's hand after staging
    const p1Keep2 = st1.cards.find(c => c.ownerPlayerId === p1.id && st1.abilityRuntime!.pack.cards[c.definitionId]?.cardFace?.basePower === 2)!;
    p1Keep2.zone = 'hand';
    const p1StageDark = p1Hand.find(c => c.instanceId !== p1Keep2.instanceId)!;
    for (const extra of st1.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand' && c.instanceId !== p1Keep2.instanceId && c.instanceId !== p1StageDark.instanceId)) {
      extra.zone = 'discard';
    }
    advanceAbilityPhase(st1, 'action', 1);
    initializeActionTurns(st1);
    st1.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s2Card.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: p1StageDark.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(s1.dispatchPlayerAction(p1.id, cmd).ok).toBe(true);
    }
    // Arm S2 with 0 discards (hand sum === 2)
    expect(s1.dispatchPlayerAction(p1.id, { type: 'activate_ability', cardInstanceId: s2Card.instanceId, abilityId: ARJUNA_PROPHECY_ABILITY }).ok).toBe(true);
    const discDec = s1.state.abilityRuntime!.pendingDecision!;
    expect(s1.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: discDec.id, selectedIds: [] }).ok).toBe(true);
    expect(isArjunaProphecyArmed(s1.state, s2Card.instanceId, p1.id)).toBe(true);
    expect(s1.passPriority(p1.id).ok).toBe(true);

    // B1a: When preventEffects === true, opponent playing power-2 attack must NOT open Prophecy window
    s1.state.abilityRuntime!.preventEffects = true;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: p2Power2.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: p2Dark.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(s1.dispatchPlayerAction(p2.id, cmd).ok).toBe(true);
    }
    expect(s1.state.abilityRuntime!.responseWindows.some(w => w.opens === ARJUNA_PROPHECY_WINDOW)).toBe(false);

    // B1b: Even if a Prophecy window is already queued and preventEffects becomes true before resolve_response,
    // getLegalActions hides resolve_response and submitting it is rejected without discarding hand or writing defeat event!
    s1.state.abilityRuntime!.preventEffects = false;
    const p3 = s1.state.players[2]!;
    p3.locationId = 'miyama_town';
    p3.mana = 10;
    const p3Power2 = s1.state.cards.find(c => c.ownerPlayerId === p3.id && s1.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace?.basePower === 2)!;
    p3Power2.zone = 'hand';
    const p3Dark = s1.state.cards.find(c => c.ownerPlayerId === p3.id && c.instanceId !== p3Power2.instanceId && c.zone === 'hand')!;
    expect(s1.passPriority(p2.id).ok).toBe(true);
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: p3Power2.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: p3Dark.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(s1.dispatchPlayerAction(p3.id, cmd).ok).toBe(true);
    }
    const propWin = s1.state.abilityRuntime!.responseWindows.find(w => w.opens === ARJUNA_PROPHECY_WINDOW)!;
    expect(propWin).toBeDefined();
    s1.state.abilityRuntime!.preventEffects = true;
    expect(getLegalActions(s1.state, p1.id).some(a => a.type === 'resolve_response' && a.windowId === propWin.id)).toBe(false);
    const blockedRes = s1.dispatchPlayerAction(p1.id, {
      type: 'resolve_response',
      windowId: propWin.id,
      cardInstanceId: s2Card.instanceId,
      abilityId: ARJUNA_PROPHECY_ABILITY,
    });
    expect(blockedRes.ok).toBe(false);
    expect(s1.state.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')).toHaveLength(1);
    expect(s1.state.abilityRuntime!.events.some(e => e.type === ARJUNA_PROPHECY_DEFEAT_EVENT)).toBe(false);

    // Clear preventEffects and resolve -> F1: armed flag is cleared after single trigger
    s1.state.abilityRuntime!.preventEffects = false;
    expect(s1.dispatchPlayerAction(p1.id, {
      type: 'resolve_response',
      windowId: propWin.id,
      cardInstanceId: s2Card.instanceId,
      abilityId: ARJUNA_PROPHECY_ABILITY,
    }).ok).toBe(true);
    expect(hasEffectDefeat(s1.state, p3.id)).toBe(true);
    expect(isArjunaProphecyArmed(s1.state, s2Card.instanceId, p1.id)).toBe(false);

    // B2, B3, F2: S3 Judgment close-protection, alicePhantom engagement, and off-battlefield gate
    const s3Sess = createMatchSession({
      seed: 20261296,
      preserveRosterOrder: true,
      startingMasterIds: ['master.shinji','master.alice','master.kayneth','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds: ['servant.arjuna','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      humanPlayerIds: [...humans],
      persistenceSecret: AUTH.persistenceSecret,
      persistenceScope: AUTH.persistenceScope,
    });
    finishOpening(s3Sess);
    s3Sess.state.abilityRuntime!.responseWindows = [];
    const st3 = s3Sess.state;
    const ap1 = st3.players[0]!;
    const ap2 = st3.players[1]!;
    const aliceS1 = st3.cards.find(c => c.ownerPlayerId === ap2.id && c.definitionId === 'master.alice.skill.s1')!;
    for (const p of st3.players) p.locationId = 'recon';
    ap1.mana = 12;
    const s3Card = st3.cards.find(c => c.ownerPlayerId === ap1.id && c.definitionId === ARJUNA_S3)!;
    const luckCard = st3.cards.find(c => c.ownerPlayerId === ap1.id && c.definitionId === 'basic.luck')!;
    luckCard.zone = 'hand';
    advanceAbilityPhase(st3, 'action', 1);
    initializeActionTurns(st3);
    st3.round.prioritySeat = ap1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s3Card.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: luckCard.instanceId, faceDown: false },
      { type: 'confirm_staged_attack' as const },
    ]) {
      expect(s3Sess.dispatchPlayerAction(ap1.id, cmd).ok).toBe(true);
    }
    advanceAbilityPhase(s3Sess.state, 'battle', 1);
    s3Sess.state.round.prioritySeat = ap1.seat;
    // F2: While at recon (off-battlefield), getLegalActions must NOT expose ARJUNA_JUDGMENT_ABILITY
    expect(getLegalActions(s3Sess.state, ap1.id).some(a => a.type === 'activate_ability' && a.abilityId === ARJUNA_JUDGMENT_ABILITY)).toBe(false);

    // Move ap1 to miyama_town; ap2 stays at recon physically, but has alicePhantom at miyama_town (B3)
    s3Sess.state.players[0]!.locationId = 'miyama_town';
    advanceAbilityPhase(s3Sess.state, 'battle', 1);
    s3Sess.state.round.prioritySeat = ap1.seat;
    ((s3Sess.state as unknown as { modeState?: Record<string, unknown> }).modeState ??= {}).alicePhantoms = {
      [ap2.id]: { location: 'miyama_town', source: aliceS1.instanceId, round: 1 },
    };
    // Protect luckCard with card_close forbid (B2)
    s3Sess.state.abilityRuntime!.ongoingEffects.push({
      id: 'test-close-forbid',
      sourceCardId: luckCard.instanceId,
      abilityId: 'test.forbid-close',
      controllerId: ap1.id,
      duration: 'this_round',
      startRound: 1,
      expiresAtRound: 2,
      publicZones: [],
      ruleModifiers: [{
        definition: {
          operation: 'forbid',
          rule: 'card_close',
          scope: { controller: 'self', constraints: [{ type: 'has_card_id', cardId: 'basic.luck' }] },
          lifecycle: { duration: 'this_round' },
        },
      }],
    } as never);
    expect(getLegalActions(s3Sess.state, ap1.id).some(a => a.type === 'activate_ability' && a.abilityId === ARJUNA_JUDGMENT_ABILITY)).toBe(true);
    expect(s3Sess.dispatchPlayerAction(ap1.id, {
      type: 'activate_ability',
      cardInstanceId: s3Card.instanceId,
      abilityId: ARJUNA_JUDGMENT_ABILITY,
    }).ok).toBe(true);
    // B2: Protected Luck must stay active!
    expect(s3Sess.state.abilityRuntime!.cardState[luckCard.instanceId]?.active).toBe(true);
    // B3: ap2 engaged via alicePhantom is defeated!
    expect(hasEffectDefeat(s3Sess.state, ap2.id)).toBe(true);

    // B4: Restore provenance rejects non-basic_attack and non-action phase
    const s1Card = s3Sess.state.cards.find(c => c.ownerPlayerId === ap1.id && c.definitionId === ARJUNA_S1)!;
    const s2ForDec = s3Sess.state.cards.find(c => c.ownerPlayerId === ap1.id && c.definitionId === ARJUNA_S2)!;
    const fakeNonBasic = s3Sess.state.cards.find(c => c.ownerPlayerId === ap1.id && c.definitionId === ARJUNA_S2)!;
    fakeNonBasic.zone = 'hand';
    const ctxS1 = { sourceCardId: s1Card.instanceId, abilityId: ARJUNA_BLESSED_HERO_ABILITY, controllerId: ap1.id, selections: {} };
    const badCardDec = buildArjunaBlessedHeroPlayDecision(ctxS1, 'bad-s1-dec', fakeNonBasic.instanceId);
    s3Sess.state.round.activePhase = 'action';
    expect(validArjunaBlessedHeroPlayDecision(s3Sess.state, badCardDec)).toBe(false);
    const realBasic = s3Sess.state.cards.find(c => c.ownerPlayerId === ap1.id && s3Sess.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
    realBasic.zone = 'hand';
    const phaseDec = buildArjunaBlessedHeroPlayDecision(ctxS1, 'phase-s1-dec', realBasic.instanceId);
    expect(validArjunaBlessedHeroPlayDecision(s3Sess.state, phaseDec)).toBe(true);
    s3Sess.state.round.activePhase = 'battle';
    expect(validArjunaBlessedHeroPlayDecision(s3Sess.state, phaseDec)).toBe(false);

    s2ForDec.zone = 'attack_area';
    s3Sess.state.abilityRuntime!.cardState[s2ForDec.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    const ctxS2 = { sourceCardId: s2ForDec.instanceId, abilityId: ARJUNA_PROPHECY_ABILITY, controllerId: ap1.id, selections: {} };
    const propDiscDec = buildArjunaProphecyDiscardDecision(s3Sess.state, ctxS2, 'phase-s2-dec');
    expect(validArjunaProphecyDiscardDecision(s3Sess.state, propDiscDec)).toBe(false); // battle phase rejected
    s3Sess.state.round.activePhase = 'action';
    expect(validArjunaProphecyDiscardDecision(s3Sess.state, propDiscDec)).toBe(true);
  });

  it('S2 Prophecy Shot reads unified X printed power (never triggers prematurely on uninitialized X) and S3 Judgment closes ALL battle participants Luck (A5)', () => {
    const session = createArjunaSession(20261341);
    const s = session.state;
    const p1 = s.players[0]!; // Arjuna
    const p2 = s.players[1]!; // same-battlefield opponent
    const p3 = s.players[2]!; // off-battlefield opponent
    for (const p of s.players) p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';
    p3.locationId = 'shinto';

    // Arm Arjuna S2 with hand printed power sum = 4 (single card with basePower 4)
    const s2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARJUNA_S2)!;
    s2.zone = 'attack_area';
    s.abilityRuntime!.cardState[s2.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    s.abilityRuntime!.abilityUsage[arjunaProphecyArmedKey(s2.instanceId, p1.id)] = 1;
    for (const c of s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand')) c.zone = 'deck';
    const hand4 = s.cards.find(c => c.ownerPlayerId === p1.id && s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower === 4)!;
    hand4.zone = 'hand';

    // Inject a variable-X attack definition using card.storedValue ('test_x')
    const xDefId = 'test.variable-x-attack';
    s.abilityRuntime!.pack.cards[xDefId] = {
      id: xDefId,
      name: 'Test X Attack',
      cardType: 'servant_skill',
      ownerId: 'servant.billy',
      cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: { formulaRef: 'card.storedValue', id: 'test_x' } },
      playTiming: { phase: 'action', window: 'controller_play_card_window' },
      playRequirements: [],
      abilities: [{ id: 'init_x', kind: 'triggered', execution: { mode: 'automatic' }, lifecycle: { duration: 'instant' }, activation: { kind: 'triggered', trigger: 'on_play' }, conditions: [], cost: [], targets: [], effects: [{ type: 'store_card_value', id: 'test_x', value: 4 }], creates: [], ruleModifiers: [] }],
      playKind: 'attack',
      destinationZone: 'attack_area',
      initialZone: 'skill',
      mode: 'automatic',
    } as never;
    const xCardId = `${p2.id}-${xDefId}`;
    s.cards.push({ instanceId: xCardId, definitionId: xDefId, ownerPlayerId: p2.id, controllerPlayerId: p2.id, zone: 'attack_area', visibility: { scope: 'public' } });
    s.abilityRuntime!.cardState[xCardId] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 99 };
    (s.abilityRuntime!.attackPlayFacts ??= []).push({ instanceId: xCardId, definitionId: xDefId, playerId: p2.id, round: 1, faceDown: false });

    // 1) Uninitialized X while an on-play pendingDecision is active -> Prophecy Shot MUST NOT open prematurely,
    //    defers into modeState.arjunaDeferredProphecyEvents, passes restore provenance, rejects tampered entries,
    //    and drains into ARJUNA_PROPHECY_WINDOW once X settles and pendingDecision clears!
    const playedEntry = [{ instanceId: xCardId, controllerId: p2.id, cardType: 'servant_skill', faceDown: false }];
    s.round.activePhase = 'action';
    s.abilityRuntime!.pendingDecision = {
      id: 'x-init-dec',
      controllerId: p2.id,
      target: { id: 'x_pick', type: 'choice', selection: 'choose', count: { min: 1, max: 1 }, options: [{ id: '4' }] },
      candidates: ['4'],
      min: 1,
      max: 1,
      context: { sourceCardId: xCardId, abilityId: 'init_x', controllerId: p2.id, selections: {} },
      remainingEffects: [{ type: 'store_card_value', id: 'test_x', value: 4 }],
    };
    processAbilityEvent(s, { id: 'x-play-uninit', type: 'on_card_played', playerId: p2.id, sourceCardId: xCardId, playedCards: playedEntry });
    expect(s.abilityRuntime!.responseWindows.some(w => w.opens === ARJUNA_PROPHECY_WINDOW)).toBe(false);
    const deferredList = modeState(s).arjunaDeferredProphecyEvents as unknown[];
    expect(Array.isArray(deferredList) && deferredList.length === 1).toBe(true);
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(true);
    // Tamper negative: forged deferred event not in processedEvents must fail restore provenance!
    modeState(s).arjunaDeferredProphecyEvents = [
      { id: 'forged-unprocessed-event', type: 'on_card_played', playerId: p2.id, sourceCardId: xCardId, playedCards: playedEntry },
    ];
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(false);
    // Restore valid deferred entry, then resolve real choose_target to settle X = 4 and clear pendingDecision:
    modeState(s).arjunaDeferredProphecyEvents = deferredList;
    const drainedRes = dispatchAbilityCommand(s, p2.id, { type: 'choose_target', decisionId: 'x-init-dec', selectedIds: ['4'] });
    expect(drainedRes.ok, JSON.stringify(drainedRes.rejection)).toBe(true);
    const xWin = s.abilityRuntime!.responseWindows.find(w => w.opens === ARJUNA_PROPHECY_WINDOW);
    expect(xWin).toBeDefined();
    expect(validArjunaProphecyWindow(s, xWin!, true, undefined, unmodifiedPrintedAttackRank)).toBe(true);
    expect((modeState(s).arjunaDeferredProphecyEvents as unknown[] | undefined)?.length ?? 0).toBe(0);
    // Lingering deferred entry after X settled and pendingDecision cleared must also fail restore provenance:
    modeState(s).arjunaDeferredProphecyEvents = deferredList;
    expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(false);
    delete modeState(s).arjunaDeferredProphecyEvents;
    s.abilityRuntime!.responseWindows = [];

    // 3) Owner Ruling A5: S3 Judgment closes BOTH Arjuna's Luck AND same-battlefield p2's Luck, while leaving off-battlefield p3's Luck active
    const s3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARJUNA_S3)!;
    s3.zone = 'attack_area';
    s.abilityRuntime!.cardState[s3.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    const p1Luck = `${p1.id}-test-luck`;
    const p2Luck = `${p2.id}-test-luck`;
    const p3Luck = `${p3.id}-test-luck`;
    for (const [id, ownerId] of [[p1Luck, p1.id], [p2Luck, p2.id], [p3Luck, p3.id]] as const) {
      s.cards.push({ instanceId: id, definitionId: 'basic.luck', ownerPlayerId: ownerId, controllerPlayerId: ownerId, zone: 'attack_area', visibility: { scope: 'public' } });
      s.abilityRuntime!.cardState[id] = { active: true, faceDown: false, playedRound: 1 };
    }
    advanceAbilityPhase(s, 'battle', 1);
    s.round.prioritySeat = p1.seat;
    const jRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s3.instanceId,
      abilityId: ARJUNA_JUDGMENT_ABILITY,
    });
    expect(jRes.ok, JSON.stringify(jRes.rejection)).toBe(true);
    expect(session.state.abilityRuntime!.cardState[p1Luck]?.active).toBe(false);
    expect(session.state.abilityRuntime!.cardState[p2Luck]?.active).toBe(false);
    expect(session.state.abilityRuntime!.cardState[p3Luck]?.active).toBe(true);
    expect(hasEffectDefeat(session.state, p2.id)).toBe(true);
  });

  it('S1 Blessed Hero AI flow projects legal play/keep candidates without stalling, and skips play offer when card is play-forbidden', () => {
    const aiSession = createMatchSession({
      seed: 20261292,
      preserveRosterOrder: true,
      startingMasterIds: ['master.shinji','master.kiritsugu','master.kayneth','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds: ['servant.arjuna','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo'],
      humanPlayerIds: ['p2','p3','p4','p5','p6','p7'],
      persistenceSecret: AUTH.persistenceSecret,
      persistenceScope: AUTH.persistenceScope,
    });
    finishOpening(aiSession);
    const s = aiSession.state;
    const p1 = s.players[0]!;
    for (const p of s.players) p.locationId = p.id === p1.id ? 'miyama_town' : 'recon';
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    delete s.currentSituationCardId;
    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARJUNA_S1)!;
    const b4 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.cardb4')!;
    b4.zone = 'deck';
    p1.mana = 6;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;

    const act = aiSession.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: ARJUNA_BLESSED_HERO_ABILITY,
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const warnSpy = vi.spyOn(console, 'warn');
    try {
      const pickStep = aiSession.stepAiOnce();
      expect(pickStep).toMatchObject({ acted: true, playerId: p1.id, actionType: 'choose_target' });

      const playPending = aiSession.state.abilityRuntime!.pendingDecision;
      expect(playPending?.target.id).toBe(ARJUNA_BLESSED_HERO_PLAY_TARGET);
      const pickedId = playPending!.context.selections.arjunaPickedCard![0]!;
      const legal = getLegalActions(aiSession.state, p1.id);
      expect(legal).toEqual([
        { type: 'choose_target', decisionId: playPending!.id, candidates: [`play:${pickedId}`, 'keep'], min: 1, max: 1 },
      ]);
      expect(aiSession.projectToClientState(p1.id).view.pendingDecision?.candidates).toEqual([`play:${pickedId}`, 'keep']);

      const playOrKeepStep = aiSession.stepAiOnce();
      expect(playOrKeepStep).toMatchObject({ acted: true, playerId: p1.id, actionType: 'choose_target' });
      expect(aiSession.state.abilityRuntime!.pendingDecision).toBeUndefined();
      expect(warnSpy.mock.calls.some(args => String(args[0]).includes('[AI] using fallback'))).toBe(false);
    } finally {
      warnSpy.mockRestore();
    }

    // Kitsy Land negative control: 0-mana basic attack is play-forbidden at shinto, so S1 must NOT open arjuna-blessed-hero-play.
    const humanSession = createArjunaSession(20261293);
    const hs = humanSession.state;
    const hp1 = hs.players[0]!;
    for (const p of hs.players) p.locationId = p.id === hp1.id ? 'shinto' : 'recon';
    const hs1 = hs.cards.find(c => c.ownerPlayerId === hp1.id && c.definitionId === ARJUNA_S1)!;
    const freeBasic = hs.cards.find(c => c.ownerPlayerId === hp1.id && hs.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack' && hs.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost === 0)!;
    freeBasic.zone = 'deck';
    hs.eventPlacements.push({
      id: 'kitsy-shinto',
      eventCardId: 'event.witch_on_the_holy_night.kitsy_land',
      locationId: 'shinto',
      visibility: { scope: 'public' },
      placedRound: 1,
    });
    refreshDerivedCardPlayForbids(hs);
    hp1.mana = 6;
    advanceAbilityPhase(hs, 'action', 1);
    initializeActionTurns(hs);
    hs.round.prioritySeat = hp1.seat;

    expect(humanSession.dispatchPlayerAction(hp1.id, {
      type: 'activate_ability',
      cardInstanceId: hs1.instanceId,
      abilityId: ARJUNA_BLESSED_HERO_ABILITY,
    }).ok).toBe(true);
    const pickForbidden = humanSession.dispatchPlayerAction(hp1.id, {
      type: 'choose_target',
      decisionId: humanSession.state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [freeBasic.instanceId],
    });
    expect(pickForbidden.ok, JSON.stringify(pickForbidden.rejection)).toBe(true);
    expect(humanSession.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(humanSession.state.cards.find(c => c.instanceId === freeBasic.instanceId)?.zone).toBe('hand');
  });
});
