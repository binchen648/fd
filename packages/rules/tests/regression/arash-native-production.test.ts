import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { amakusaLinkedCandidates } from '../../src/ability/amakusa-linked-copy';
import {
  ARASH,
  ARASH_CLAIRVOYANCE,
  ARASH_CLAIRVOYANCE_COMBAT_ABILITY,
  ARASH_CLAIRVOYANCE_EFFECT,
  ARASH_CLAIRVOYANCE_TERRAIN_ABILITY,
  ARASH_DEATH_RECEIPT,
  ARASH_DEVOTION,
  ARASH_DEVOTION_ABILITY,
  ARASH_DEVOTION_EFFECT,
  ARASH_STELLA,
  isArashServantDead,
  isNativeArashClairvoyanceSource,
  isNativeArashDevotionSource,
} from '../../src/ability/arash-stella';
import { brynCandidates, brynMultiplier } from '../../src/ability/brynhildr-bond';
import { isCardCloseForbidden } from '../../src/ability/card-close-forbid';
import {
  advanceAbilityPhase,
  currentEffectiveServantClass,
  currentEffectiveServantId,
  initializeActionTurns,
} from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { isCopyableSkill } from '../../src/ability/skill-copy-stance';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, humans } from '../acceptance/seven-roster-test-helpers';

const AUTH = {
  persistenceSecret: 'arash-native-production-test',
  persistenceScope: 'arash-native-production-test',
};

function createArashSession(seed: number) {
  const session = createMatchSession({
    seed,
    preserveRosterOrder: true,
    startingMasterIds: ['master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
    startingServantIds: ['servant.arash', 'servant.billy', 'servant.medusa', 'servant.tomoe', 'servant.gilles', 'servant.brynhildr', 'servant.astolfo'],
    humanPlayerIds: humans,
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

function playStellaInActionPhase(session: ReturnType<typeof createArashSession>, playerId: string, stellaInstanceId: string) {
  const s = session.state;
  const p = s.players.find(pl => pl.id === playerId)!;
  p.mana = Math.max(p.mana, 10);
  const handCard = s.cards.find(c => c.ownerPlayerId === playerId && c.zone === 'hand')!;
  expect(handCard).toBeDefined();
  advanceAbilityPhase(s, 'action', s.round.roundNumber);
  initializeActionTurns(s);
  s.round.prioritySeat = p.seat;
  for (const cmd of [
    { type: 'skip_normal_move' as const },
    { type: 'stage_attack_card' as const, cardInstanceId: stellaInstanceId, faceDown: false },
    { type: 'stage_attack_card' as const, cardInstanceId: handCard.instanceId, faceDown: true },
    { type: 'confirm_staged_attack' as const },
  ]) {
    const res = session.dispatchPlayerAction(playerId, cmd);
    expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
  }
  // Drain any immediate response windows from play
  for (let i = 0; i < 12; i++) {
    const rt = session.state.abilityRuntime!;
    if (!rt.pendingDecision && rt.responseWindows.length === 0) break;
    const res = rt.pendingDecision
      ? session.dispatchPlayerAction(rt.pendingDecision.controllerId, {
          type: 'choose_target',
          decisionId: rt.pendingDecision.id,
          selectedIds: rt.pendingDecision.candidates.slice(0, rt.pendingDecision.min),
        })
      : session.dispatchPlayerAction(rt.responseWindows[0]!.controllerId, {
          type: 'decline_this_window',
          windowId: rt.responseWindows[0]!.id,
        });
    expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
  }
}

describe('Arash (Archer) native production admission', () => {
  it('loads exact Arash authoring archive with 12-card deck and canonical 8-mana skill gates', () => {
    const raw = JSON.parse(readFileSync('data/authoring/servants/servant.arash.playtest.json', 'utf8'));
    expect(raw.id).toBe(ARASH);
    expect(raw.class).toBe('Archer');
    expect(raw.deck).toHaveLength(12);
    const loaded = loadAuthoringJson(raw);
    expect(loaded.report).toEqual([]);
    expect(loaded.cards[ARASH_DEVOTION]?.playTiming.mode).toBe('ability_only');
    expect(loaded.cards[ARASH_CLAIRVOYANCE]?.cardFace).toMatchObject({ cost: 3, basePower: 6, attributes: ['特殊'] });
    expect(loaded.cards[ARASH_STELLA]?.cardFace).toMatchObject({ cost: 9, basePower: 15, attributes: ['力量', '宝具'] });
    expect(loaded.cards[ARASH_CLAIRVOYANCE]?.playRequirements).toEqual([{ type: 'skill_zone_mana_at_least', value: 8 }]);
    expect(loaded.cards[ARASH_STELLA]?.playRequirements).toEqual([{ type: 'skill_zone_mana_at_least', value: 8 }]);
    expect(isCopyableSkill(loaded.cards[ARASH_STELLA])).toBe(false);
  });

  it('S1 Sacred Devotion: rejects when another active player leads, grants +1 VP normally and +3 VP in Climax', () => {
    const session = createArashSession(20261251);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARASH_DEVOTION)!;
    s.round.activePhase = 'preparation';
    s.round.prioritySeat = p1.seat;

    // Negative: opponent has strictly more VP -> rejected
    p1.vp = 2;
    p2.vp = 3;
    const denied = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: ARASH_DEVOTION_ABILITY,
    });
    expect(denied.ok).toBe(false);
    expect(p1.vp).toBe(2);

    // Positive (normal round, tied for lead): +1 VP and reveals Arash true name to all 3 views
    p2.vp = 2;
    const okNormal = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: ARASH_DEVOTION_ABILITY,
    });
    expect(okNormal.ok, JSON.stringify(okNormal.rejection)).toBe(true);
    expect(session.state.players[0]!.vp).toBe(3);
    expect(session.state.abilityRuntime!.revealedServants).toContain(p1.id);
    for (const viewer of [p1.id, p2.id, 'spectator:arash']) {
      const clientState = session.getClientProjection(viewer);
      const arashRow = clientState.view.players.find(pl => pl.id === p1.id);
      expect(arashRow?.servantPackage?.id).toBe(ARASH);
    }

    // Positive (Climax round 9): +3 VP
    session.state.round.roundNumber = 9;
    session.state.round.activePhase = 'preparation';
    session.state.round.prioritySeat = p1.seat;
    session.state.currentSituationCardId = 'situation.fate_night';
    const beforeClimax = session.state.players[0]!.vp;
    const okClimax = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: ARASH_DEVOTION_ABILITY,
    });
    expect(okClimax.ok, JSON.stringify(okClimax.rejection)).toBe(true);
    expect(session.state.players[0]!.vp).toBe(beforeClimax + 3);
  });

  it('S2 Clairvoyance: doubles terrain in action phase, and in battle discards top deck (recycling if empty) for +3 power on printed basePower match', () => {
    const session = createArashSession(20261252);
    const s = session.state;
    const r = s.abilityRuntime!;
    const p1 = s.players[0]!;
    p1.locationId = 'miyama_town';
    s.players[1]!.locationId = 'miyama_town';

    const s2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARASH_CLAIRVOYANCE)!;
    s2.zone = 'attack_area';
    s2.visibility = { scope: 'public' };
    r.cardState[s2.instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };

    // Action phase: 2x terrain multiplier
    s.round.activePhase = 'action';
    s.round.prioritySeat = p1.seat;
    const terrainRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: ARASH_CLAIRVOYANCE_TERRAIN_ABILITY,
    });
    expect(terrainRes.ok, JSON.stringify(terrainRes.rejection)).toBe(true);
    expect(session.state.abilityRuntime!.revealedServants).not.toContain(p1.id);
    // 3-view redaction: S2 does not reveal Arash true name or hidden S1 to opponent or spectator, while self still sees own skills
    for (const viewer of [s.players[1]!.id, 'spectator:arash']) {
      const clientState = session.getClientProjection(viewer);
      const arashRow = clientState.view.players.find(pl => pl.id === p1.id);
      expect(arashRow?.servantPackage).toBeUndefined();
      expect(clientState.view.cards.some(c => c.ownerPlayerId === p1.id && c.definitionId === ARASH_DEVOTION)).toBe(false);
    }
    const selfView = session.getClientProjection(p1.id);
    expect(selfView.view.cards.some(c => c.ownerPlayerId === p1.id && c.definitionId === ARASH_DEVOTION)).toBe(true);
    const multipliers = ((session.state as unknown as { modeState?: { terrainMultipliers?: Array<{ playerId?: string; multiplier?: number }> } }).modeState?.terrainMultipliers ?? []);
    expect(multipliers.some(m => m.playerId === p1.id && m.multiplier === 2)).toBe(true);

    // Combat phase: negative when no active face-up basic attack
    advanceAbilityPhase(session.state, 'battle', session.state.round.roundNumber);
    session.state.round.prioritySeat = p1.seat;
    const noBasic = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: ARASH_CLAIRVOYANCE_COMBAT_ABILITY,
    });
    expect(noBasic.ok).toBe(false);

    // Place a printed basePower=3 basic attack active in attack_area, empty deck, put a single printed basePower=3 card in discard so recycle + match is deterministic
    const basicPow3 = session.state.cards.filter(c =>
      c.ownerPlayerId === p1.id && Number(session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower) === 3 &&
      session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack',
    );
    expect(basicPow3.length).toBeGreaterThanOrEqual(2);
    const [selectedBasic, matchingDiscard] = basicPow3;
    for (const c of session.state.cards) {
      if (c.ownerPlayerId === p1.id && (c.zone === 'deck' || c.zone === 'discard')) c.zone = 'hand';
    }
    selectedBasic!.zone = 'attack_area';
    selectedBasic!.visibility = { scope: 'public' };
    session.state.abilityRuntime!.cardState[selectedBasic!.instanceId] = { active: true, faceDown: false, playedRound: session.state.round.roundNumber };
    matchingDiscard!.zone = 'discard';
    matchingDiscard!.visibility = { scope: 'public' };

    const combatRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: ARASH_CLAIRVOYANCE_COMBAT_ABILITY,
    });
    expect(combatRes.ok, JSON.stringify(combatRes.rejection)).toBe(true);
    const dec = session.state.abilityRuntime!.pendingDecision!;
    expect(dec.candidates).toContain(selectedBasic!.instanceId);
    const pickRes = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: dec.id,
      selectedIds: [selectedBasic!.instanceId],
    });
    expect(pickRes.ok, JSON.stringify(pickRes.rejection)).toBe(true);
    expect(matchingDiscard!.zone).toBe('discard');
    expect(session.state.abilityRuntime!.ongoingEffects.some(o =>
      o.sourceCardId === s2.instanceId && o.abilityId === ARASH_CLAIRVOYANCE_COMBAT_ABILITY &&
      o.ruleModifiers.some(m => m.definition.rule === 'battle.totalPower' && m.definition.value === 3),
    )).toBe(true);
  });

  it('S3 Stella: cannot be closed/copied, awards +6 VP on win, kills Arash & exiles non-S1 skills after battle while keeping S1 usable, and validates restore provenance', () => {
    const session = createArashSession(20261253);
    const s = session.state;
    const r = s.abilityRuntime!;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) {
      p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';
    }

    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARASH_DEVOTION)!;
    const s2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARASH_CLAIRVOYANCE)!;
    const s3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARASH_STELLA)!;
    // S3 Stella played via real play_cards (checks 8-mana skill gate, 9-mana cost, attackPlayFacts & round-skill-use ledger)
    expect(currentEffectiveServantId(s, p1.id)).toBe(ARASH);
    expect(currentEffectiveServantClass(s, p1.id)).toBe('Archer');
    playStellaInActionPhase(session, p1.id, s3.instanceId);

    // Close & copy protection while face-up in attack_area
    expect(isCardCloseForbidden(session.state, s3.instanceId, p2.id)).toBe(true);
    expect(isCardCloseForbidden(session.state, s3.instanceId, p1.id)).toBe(true);

    // Battle settlement: p1 wins with Stella (15 vs 0) -> +6 Stella VP (+ battle VP), then Arash dies & exiles s2/s3
    const vpBefore = session.state.players[0]!.vp;
    session.state.round.activePhase = 'battle';
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    for (let i = 0; i < 20; i++) {
      const rt = session.state.abilityRuntime!;
      if (!rt.pendingDecision && rt.responseWindows.length === 0) break;
      const res = rt.pendingDecision
        ? session.dispatchPlayerAction(rt.pendingDecision.controllerId, {
            type: 'choose_target',
            decisionId: rt.pendingDecision.id,
            selectedIds: rt.pendingDecision.candidates.slice(0, rt.pendingDecision.min),
          })
        : session.dispatchPlayerAction(rt.responseWindows[0]!.controllerId, {
            type: 'decline_this_window',
            windowId: rt.responseWindows[0]!.id,
          });
      expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
    }

    const after = session.state;
    expect(after.players[0]!.status).toBe('active');
    expect(after.players[0]!.servantCardId).toBe(ARASH); // historical entity kept for S1 & restore
    expect(after.players[0]!.vp).toBeGreaterThanOrEqual(vpBefore + 6);
    expect(isArashServantDead(after, p1.id)).toBe(true);
    expect(currentEffectiveServantId(after, p1.id)).toBeUndefined();
    expect(currentEffectiveServantClass(after, p1.id)).toBeUndefined();
    expect(after.cards.find(c => c.instanceId === s1.instanceId)!.zone).toBe('skill');
    expect(after.cards.find(c => c.instanceId === s2.instanceId)!.zone).toBe('removed_from_game');
    expect(after.cards.find(c => c.instanceId === s3.instanceId)!.zone).toBe('removed_from_game');
    // Unified moveCard removal emits visual_card_transition_committed for both exiled skills
    const removedTransitions = after.abilityRuntime!.events.filter(
      e => e.type === 'visual_card_transition_committed' && e.details?.transitionKind === 'remove_from_game',
    );
    expect(removedTransitions.some(e => e.cardInstanceId === s2.instanceId)).toBe(true);
    expect(removedTransitions.some(e => e.cardInstanceId === s3.instanceId)).toBe(true);

    // Death receipt binds real battle terminal, participants, and actual play sequence
    const deathReceipt = after.abilityRuntime!.events.find(e => e.type === ARASH_DEATH_RECEIPT && e.playerId === p1.id);
    expect(deathReceipt).toBeDefined();
    expect(deathReceipt!.details?.battleTerminalEventId).toBe('battle-phase:1:after_battle_ended');
    expect(JSON.parse(deathReceipt!.details?.battleParticipants ?? '[]')).toEqual([p1.id, p2.id].sort());
    expect(Number(deathReceipt!.details?.playedAtSequence)).toBeGreaterThanOrEqual(1);

    // Unified post-death projection across self / opponent / spectator: no active servantPackage, servantDead=true
    for (const viewer of [p1.id, p2.id, 'spectator:arash']) {
      const projected = session.getClientProjection(viewer).view.players.find(pl => pl.id === p1.id);
      expect(projected?.servantPackage).toBeUndefined();
      expect(projected?.servantDead).toBe(true);
    }

    // Signed restore preserves Arash death, unified servant query, & remaining S1
    const baselineSnapshot = session.serializeSession();
    const restored = restoreMatchSession(baselineSnapshot, AUTH);
    expect(isArashServantDead(restored.state, p1.id)).toBe(true);
    expect(currentEffectiveServantId(restored.state, p1.id)).toBeUndefined();
    expect(currentEffectiveServantClass(restored.state, p1.id)).toBeUndefined();
    expect(restored.getClientProjection(p2.id).view.players.find(pl => pl.id === p1.id)?.servantDead).toBe(true);
    expect(restored.getClientProjection(p2.id).view.players.find(pl => pl.id === p1.id)?.servantPackage).toBeUndefined();

    // S1 Sacred Devotion remains usable in a later preparation phase after Arash died
    restored.state.round.roundNumber = 2;
    restored.state.round.activePhase = 'preparation';
    restored.state.round.prioritySeat = p1.seat;
    const vpBeforeDevotion = restored.state.players[0]!.vp;
    const postDeathDevotion = restored.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: ARASH_DEVOTION_ABILITY,
    });
    expect(postDeathDevotion.ok, JSON.stringify(postDeathDevotion.rejection)).toBe(true);
    expect(restored.state.players[0]!.vp).toBe(vpBeforeDevotion + 1);

    // TRUE validly-signed semantic negative restore tests:
    // Mutate live state BEFORE serializeSession() so HMAC signature is 100% valid and validArashDeathForRestore rejects semantically.
    const assertSignedSemanticReject = (mutate: (sess: ReturnType<typeof restoreMatchSession>) => void) => {
      const cloned = restoreMatchSession(baselineSnapshot, AUTH);
      mutate(cloned);
      const validlySigned = cloned.serializeSession();
      expect(() => restoreMatchSession(validlySigned, AUTH)).toThrow(/invalid|corrupt|provenance|restore|rejected|state/i);
    };
    // (a) Forged battle terminal event id
    assertSignedSemanticReject(sess => {
      const ev = sess.state.abilityRuntime!.events.find(e => e.type === ARASH_DEATH_RECEIPT)!;
      ev.details = { ...ev.details, battleTerminalEventId: 'battle-phase:99:after_battle_ended' };
    });
    // (b) Forged battleParticipants (solo, no engaged opponent)
    assertSignedSemanticReject(sess => {
      const ev = sess.state.abilityRuntime!.events.find(e => e.type === ARASH_DEATH_RECEIPT)!;
      ev.details = { ...ev.details, battleParticipants: JSON.stringify([p1.id]) };
    });
    // (c) Forged play record (missing round-skill-use ledger)
    assertSignedSemanticReject(sess => {
      delete sess.state.abilityRuntime!.abilityUsage[`round-skill-use:${JSON.stringify(p1.id)}:${JSON.stringify(s3.instanceId)}`];
    });
    // (d) Leaked non-S1 skill moved back out of removed_from_game
    assertSignedSemanticReject(sess => {
      sess.state.cards.find(c => c.instanceId === s2.instanceId)!.zone = 'skill';
    });
  });

  it('S3 Stella: Amakusa cannot copy Stella (B1), uncontested play does not kill Arash (B2), and battle loss still kills Arash without +6 VP (F2)', () => {
    // B1: Amakusa red-faction copy excludes Stella while allowing face-up Clairvoyance
    const amakusaSession = createMatchSession({
      seed: 20261254,
      preserveRosterOrder: true,
      startingMasterIds: ['master.kayneth', 'master.amakusa', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
      startingServantIds: ['servant.arash', 'servant.billy', 'servant.medusa', 'servant.tomoe', 'servant.gilles', 'servant.brynhildr', 'servant.astolfo'],
      humanPlayerIds: humans,
      persistenceSecret: AUTH.persistenceSecret,
      persistenceScope: AUTH.persistenceScope,
    });
    finishOpening(amakusaSession);
    const as = amakusaSession.state;
    const ar = as.abilityRuntime!;
    const arashPlayer = as.players[0]!;
    const amakusaPlayer = as.players[1]!;
    const amakusaSkill = as.cards.find(c => c.ownerPlayerId === amakusaPlayer.id && c.definitionId === 'master.amakusa.skill.s1a')!;
    const amakusaDef = ar.pack.cards[amakusaSkill.definitionId]!;
    const copyAbility = amakusaDef.abilities.find(ab => ab.id === 'amakusa.s1a.copy')!;
    ar.structuredPlayerFlagsByPlayer ??= {};
    ar.structuredPlayerFlagsByPlayer[amakusaPlayer.id] = { ...(ar.structuredPlayerFlagsByPlayer[amakusaPlayer.id] ?? {}), 'amakusa.leaderSeat': amakusaPlayer.seat };
    ar.structuredPlayerFlagsByPlayer[arashPlayer.id] = { ...(ar.structuredPlayerFlagsByPlayer[arashPlayer.id] ?? {}), 'amakusa.memberSeat': amakusaPlayer.seat };
    const arashS2 = as.cards.find(c => c.ownerPlayerId === arashPlayer.id && c.definitionId === ARASH_CLAIRVOYANCE)!;
    const arashS3 = as.cards.find(c => c.ownerPlayerId === arashPlayer.id && c.definitionId === ARASH_STELLA)!;
    const candidates = amakusaLinkedCandidates(
      as,
      { sourceCardId: amakusaSkill.instanceId, abilityId: copyAbility.id, controllerId: amakusaPlayer.id, selections: {} },
      copyAbility,
      () => true,
    );
    expect(candidates).toContain(arashS2.instanceId);
    expect(candidates).not.toContain(arashS3.instanceId);

    // B2: Playing Stella at an uncontested battlefield does NOT kill Arash when another battlefield resolves
    const uncontested = createArashSession(20261255);
    const us = uncontested.state;
    const up1 = us.players[0]!;
    const up2 = us.players[1]!;
    const up3 = us.players[2]!;
    for (const p of us.players) {
      p.locationId = p.id === up1.id ? 'shinto' : (p.id === up2.id || p.id === up3.id ? 'miyama_town' : 'recon');
    }
    const uS3 = us.cards.find(c => c.ownerPlayerId === up1.id && c.definitionId === ARASH_STELLA)!;
    playStellaInActionPhase(uncontested, up1.id, uS3.instanceId);
    uncontested.state.round.activePhase = 'battle';
    (uncontested as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    for (let i = 0; i < 20; i++) {
      const rt = uncontested.state.abilityRuntime!;
      if (!rt.pendingDecision && rt.responseWindows.length === 0) break;
      const res = rt.pendingDecision
        ? uncontested.dispatchPlayerAction(rt.pendingDecision.controllerId, {
            type: 'choose_target',
            decisionId: rt.pendingDecision.id,
            selectedIds: rt.pendingDecision.candidates.slice(0, rt.pendingDecision.min),
          })
        : uncontested.dispatchPlayerAction(rt.responseWindows[0]!.controllerId, {
            type: 'decline_this_window',
            windowId: rt.responseWindows[0]!.id,
          });
      expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
    }
    expect(isArashServantDead(uncontested.state, up1.id)).toBe(false);
    expect(currentEffectiveServantClass(uncontested.state, up1.id)).toBe('Archer');

    // F2: Stella battle loss grants 0 Stella VP but still kills Arash & exiles non-S1 skills
    const lossSession = createArashSession(20261256);
    const ls = lossSession.state;
    const lp1 = ls.players[0]!;
    const lp2 = ls.players[1]!;
    for (const p of ls.players) {
      p.locationId = p.id === lp1.id || p.id === lp2.id ? 'miyama_town' : 'recon';
    }
    const lS1 = ls.cards.find(c => c.ownerPlayerId === lp1.id && c.definitionId === ARASH_DEVOTION)!;
    const lS2 = ls.cards.find(c => c.ownerPlayerId === lp1.id && c.definitionId === ARASH_CLAIRVOYANCE)!;
    const lS3 = ls.cards.find(c => c.ownerPlayerId === lp1.id && c.definitionId === ARASH_STELLA)!;
    playStellaInActionPhase(lossSession, lp1.id, lS3.instanceId);
    // Give lp2 +20 totalPower so lp1 loses despite Stella's 15 power
    lossSession.state.abilityRuntime!.ongoingEffects.push({
      id: 'test-stella-loss-opp-power',
      sourceCardId: lS3.instanceId,
      abilityId: 'test',
      controllerId: lp2.id,
      starts: 'immediate',
      duration: 'this_round',
      startRound: ls.round.roundNumber,
      expiresAtRound: ls.round.roundNumber + 1,
      cleanup: 'expire_after_duration',
      sourceMustRemainActive: false,
      ruleModifiers: [{
        sourceCardId: lS3.instanceId,
        controllerId: lp2.id,
        definition: { id: 'test_opp_boost', operation: 'add', rule: 'battle.totalPower', scope: { subject: 'controller' }, value: 20 },
      }],
      publicZones: [],
    });
    const lp1VpBefore = lp1.vp;
    ls.round.activePhase = 'battle';
    (lossSession as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    for (let i = 0; i < 20; i++) {
      const rt = lossSession.state.abilityRuntime!;
      if (!rt.pendingDecision && rt.responseWindows.length === 0) break;
      const res = rt.pendingDecision
        ? lossSession.dispatchPlayerAction(rt.pendingDecision.controllerId, {
            type: 'choose_target',
            decisionId: rt.pendingDecision.id,
            selectedIds: rt.pendingDecision.candidates.slice(0, rt.pendingDecision.min),
          })
        : lossSession.dispatchPlayerAction(rt.responseWindows[0]!.controllerId, {
            type: 'decline_this_window',
            windowId: rt.responseWindows[0]!.id,
          });
      expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
    }
    expect(lossSession.state.players[0]!.vp).toBe(lp1VpBefore);
    expect(isArashServantDead(lossSession.state, lp1.id)).toBe(true);
    expect(lossSession.state.cards.find(c => c.instanceId === lS1.instanceId)!.zone).toBe('skill');
    expect(lossSession.state.cards.find(c => c.instanceId === lS2.instanceId)!.zone).toBe('removed_from_game');
    expect(lossSession.state.cards.find(c => c.instanceId === lS3.instanceId)!.zone).toBe('removed_from_game');
  });

  it('S2 Clairvoyance edge cases: mismatched basePower, special card (no basePower), and empty deck+discard all yield 0 bonus', () => {
    for (const mode of ['mismatch', 'special', 'empty'] as const) {
      const session = createArashSession(mode === 'mismatch' ? 20261257 : mode === 'special' ? 20261258 : 20261259);
      const s = session.state;
      const p1 = s.players[0]!;
      p1.locationId = 'miyama_town';
      s.players[1]!.locationId = 'miyama_town';
      const s2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARASH_CLAIRVOYANCE)!;
      s2.zone = 'attack_area';
      s2.visibility = { scope: 'public' };
      s.abilityRuntime!.cardState[s2.instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };

      for (const c of s.cards) {
        if (c.ownerPlayerId === p1.id && (c.zone === 'deck' || c.zone === 'discard')) c.zone = 'hand';
      }
      const basicPow3 = s.cards.find(c =>
        c.ownerPlayerId === p1.id &&
        s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack' &&
        Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower) === 3,
      )!;
      basicPow3.zone = 'attack_area';
      basicPow3.visibility = { scope: 'public' };
      s.abilityRuntime!.cardState[basicPow3.instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };

      if (mode === 'mismatch') {
        const pow2 = s.cards.find(c =>
          c.ownerPlayerId === p1.id &&
          s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack' &&
          Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower) === 2,
        )!;
        pow2.zone = 'deck';
      } else if (mode === 'special') {
        const special = s.cards.find(c =>
          c.ownerPlayerId === p1.id && c.zone === 'hand' &&
          (s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes ?? []).includes('特殊'),
        )!;
        expect(special).toBeDefined();
        special.zone = 'deck';
      }

      advanceAbilityPhase(s, 'battle', s.round.roundNumber);
      s.round.prioritySeat = p1.seat;
      const act = session.dispatchPlayerAction(p1.id, {
        type: 'activate_ability',
        cardInstanceId: s2.instanceId,
        abilityId: ARASH_CLAIRVOYANCE_COMBAT_ABILITY,
      });
      expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
      const dec = session.state.abilityRuntime!.pendingDecision!;
      const pick = session.dispatchPlayerAction(p1.id, {
        type: 'choose_target',
        decisionId: dec.id,
        selectedIds: [basicPow3.instanceId],
      });
      expect(pick.ok, JSON.stringify(pick.rejection)).toBe(true);
      expect(session.state.abilityRuntime!.ongoingEffects.some(o =>
        o.sourceCardId === s2.instanceId && o.abilityId === ARASH_CLAIRVOYANCE_COMBAT_ABILITY,
      )).toBe(false);
    }
  });

  it('S1/S2 native source gates reject non-native definitions, generated copies, and wrong phases', () => {
    const session = createArashSession(20261260);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARASH_DEVOTION)!;
    const s2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === ARASH_CLAIRVOYANCE)!;
    const foreignSkill = s.cards.find(c => c.ownerPlayerId === p2.id && c.zone === 'skill')!;

    // Unit-level source gate checks
    expect(isNativeArashDevotionSource(s, s1.instanceId, p1.id, ARASH_DEVOTION_ABILITY)).toBe(true);
    expect(isNativeArashDevotionSource(s, foreignSkill.instanceId, p2.id, ARASH_DEVOTION_ABILITY)).toBe(false);
    expect(isNativeArashDevotionSource(s, s1.instanceId, p1.id, 'other.ability')).toBe(false);
    expect(isNativeArashClairvoyanceSource(s, s2.instanceId, p1.id, ARASH_CLAIRVOYANCE_COMBAT_ABILITY)).toBe(false); // still in skill zone

    // Runtime gate (B1): injecting ARASH_DEVOTION_EFFECT (from ARASH_DEVOTION_ABILITY, not true-name-release) onto a non-Arash skill card must be rejected with invalid_source
    const foreignDef = s.abilityRuntime!.pack.cards[foreignSkill.definitionId]!;
    const s1Template = structuredClone(
      s.abilityRuntime!.pack.cards[ARASH_DEVOTION]!.abilities.find(ab => ab.id === ARASH_DEVOTION_ABILITY)!,
    );
    expect(s1Template.effects.some(e => e.type === ARASH_DEVOTION_EFFECT)).toBe(true);
    foreignDef.abilities.push({ ...s1Template, id: 'forged.arash.devotion' });
    s.round.activePhase = 'preparation';
    s.round.prioritySeat = p2.seat;
    const forgedDevotionRes = session.dispatchPlayerAction(p2.id, {
      type: 'activate_ability',
      cardInstanceId: foreignSkill.instanceId,
      abilityId: 'forged.arash.devotion',
    });
    expect(forgedDevotionRes.ok).toBe(false);
    expect(forgedDevotionRes.rejection?.code).toBe('invalid_source');

    // Runtime gate (F1): generatedBy copy of S1 in skill zone must also be rejected with invalid_source
    const generatedS1Id = 'generated-arash-s1-copy';
    s.cards.push({
      instanceId: generatedS1Id,
      definitionId: ARASH_DEVOTION,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      zone: 'skill',
      visibility: { scope: 'public' },
      generatedBy: s1.instanceId,
    });
    s.round.prioritySeat = p1.seat;
    const generatedS1Res = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: generatedS1Id,
      abilityId: ARASH_DEVOTION_ABILITY,
    });
    expect(generatedS1Res.ok).toBe(false);
    expect(generatedS1Res.rejection?.code).toBe('invalid_source');

    // Runtime gate (F1): native S1 in wrong phase (action) and active native S2 combat ability in wrong phase (action) must be rejected
    s2.zone = 'attack_area';
    s2.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[s2.instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
    advanceAbilityPhase(s, 'action', s.round.roundNumber);
    s.round.prioritySeat = p1.seat;
    const s1WrongPhase = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: ARASH_DEVOTION_ABILITY,
    });
    expect(s1WrongPhase.ok).toBe(false);
    const s2WrongPhase = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: ARASH_CLAIRVOYANCE_COMBAT_ABILITY,
    });
    expect(s2WrongPhase.ok).toBe(false);

    // Runtime gate (B1): injecting ARASH_CLAIRVOYANCE_EFFECT onto a non-Arash attack card must be rejected with invalid_source
    const foreignBasic = s.cards.find(c => c.ownerPlayerId === p2.id && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
    foreignBasic.zone = 'attack_area';
    foreignBasic.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[foreignBasic.instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
    const foreignBasicDef = s.abilityRuntime!.pack.cards[foreignBasic.definitionId]!;
    const s2Template = structuredClone(
      s.abilityRuntime!.pack.cards[ARASH_CLAIRVOYANCE]!.abilities.find(ab => ab.id === ARASH_CLAIRVOYANCE_COMBAT_ABILITY)!,
    );
    expect(s2Template.effects.some(e => e.type === ARASH_CLAIRVOYANCE_EFFECT)).toBe(true);
    foreignBasicDef.abilities.push({ ...s2Template, id: 'forged.arash.clairvoyance' });
    advanceAbilityPhase(s, 'battle', s.round.roundNumber);
    s.round.prioritySeat = p2.seat;
    const forgedClairRes = session.dispatchPlayerAction(p2.id, {
      type: 'activate_ability',
      cardInstanceId: foreignBasic.instanceId,
      abilityId: 'forged.arash.clairvoyance',
    });
    expect(forgedClairRes.ok).toBe(false);
    expect(forgedClairRes.rejection?.code).toBe('invalid_source');
  });

  it('post-death identity excludes dead Arash from new Brynhildr beloved selection while preserving established bonds and historical attribution', () => {
    const session = createArashSession(20261261);
    const s = session.state;
    const p1 = s.players[0]!; // Arash
    const bryn = s.players.find(p => p.servantCardId === 'servant.brynhildr')!;
    expect(bryn).toBeDefined();

    // Before Arash dies: Arash IS a legal Brynhildr beloved candidate in advance phase
    s.round.activePhase = 'advance';
    s.round.prioritySeat = bryn.seat;
    expect(brynCandidates(s, bryn.id)).toContain(p1.id);

    // After Arash dies (record death receipt): Arash is excluded from NEW beloved selection
    s.abilityRuntime!.events.push({
      type: ARASH_DEATH_RECEIPT,
      playerId: p1.id,
      sourceCardId: `${p1.id}-${ARASH_STELLA}`,
      abilityId: 'sc-arash-3.stella-death',
      battlefieldId: 'miyama_town',
      details: { round: String(s.round.roundNumber) },
    });
    expect(brynCandidates(s, bryn.id)).not.toContain(p1.id);
    // Historical servantCardId remains intact for S1/provenance, and an already-established Brynhildr bond still resolves
    expect(p1.servantCardId).toBe(ARASH);
    expect(currentEffectiveServantId(s, p1.id)).toBeUndefined();
    expect(currentEffectiveServantClass(s, p1.id)).toBeUndefined();
    const mode = (s as unknown as { modeState?: Record<string, unknown> }).modeState!;
    mode.brynhildrBonds = {
      [bryn.id]: { targetId: p1.id, servantId: ARASH, usedRound: 1 },
    };
    p1.locationId = 'miyama_town';
    bryn.locationId = 'miyama_town';
    const brynNp = s.cards.find(c => c.ownerPlayerId === bryn.id && c.definitionId === 'servant.brynhildr.skill.sc-brynhildr-3')!;
    brynNp.zone = 'attack_area';
    expect(brynMultiplier(s, brynNp)).toBe(2);
  });
});
