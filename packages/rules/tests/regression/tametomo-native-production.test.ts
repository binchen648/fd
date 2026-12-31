import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  TAMETOMO,
  TAMETOMO_S1,
  TAMETOMO_S2,
  TAMETOMO_S3,
  countFaceUpTametomoSkills,
  shouldRevealTametomo,
} from '../../src/ability/tametomo-reveal';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, humans, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

const AUTH = {
  persistenceSecret: 'tametomo-native-production-test',
  persistenceScope: 'tametomo-native-production-test',
};

const TAMETOMO_MASTERS = [
  'master.kiritsugu',
  'master.shinji',
  'master.kayneth',
  'master.maiya',
  'master.gatou',
  'master.irisviel',
  'master.olga-marie',
];

const TAMETOMO_ROSTER = [
  'servant.tametomo',
  'servant.billy',
  'servant.medusa',
  'servant.tomoe',
  'servant.gilles',
  'servant.brynhildr',
  'servant.astolfo',
];

function createTametomoSession(seed: number) {
  const session = createMatchSession({
    seed,
    preserveRosterOrder: true,
    startingMasterIds: [...TAMETOMO_MASTERS],
    startingServantIds: [...TAMETOMO_ROSTER],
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

describe('Minamoto no Tametomo (Archer) native production admission', () => {
  it('loads exact Tametomo authoring archive with 12-card deck, exact vanilla values, and canonical 8-mana skill gates', () => {
    const raw = JSON.parse(readFileSync('data/authoring/servants/servant.tametomo.playtest.json', 'utf8'));
    expect(raw.id).toBe(TAMETOMO);
    expect(raw.class).toBe('Archer');
    expect(raw.deck).toHaveLength(12);
    const loaded = loadAuthoringJson(raw);
    expect(loaded.report).toEqual([]);
    expect(loaded.cards[TAMETOMO_S1]?.cardFace).toMatchObject({ cost: 2, basePower: 7, attributes: ['敏捷'] });
    expect(loaded.cards[TAMETOMO_S2]?.cardFace).toMatchObject({ cost: 5, basePower: 11, attributes: ['力量'] });
    expect(loaded.cards[TAMETOMO_S3]?.cardFace).toMatchObject({ cost: 10, basePower: 19, attributes: ['力量','宝具'] });
    expect(loaded.cards[TAMETOMO_S1]?.playRequirements).toEqual([{ type: 'skill_zone_mana_at_least', value: 8 }]);
    expect(loaded.cards[TAMETOMO_S2]?.playRequirements).toEqual([{ type: 'skill_zone_mana_at_least', value: 8 }]);
    expect(loaded.cards[TAMETOMO_S3]?.playRequirements).toEqual([{ type: 'skill_zone_mana_at_least', value: 8 }]);

    // Verify compiled content library: exact rules basePower for 12-card deck (cardb4=5, cardq3=4, carda2=3) and agility attribute
    const compiled = JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json', 'utf8'));
    expect(compiled.rules.cards['card.cardb4']?.cardFace?.basePower).toBe(5);
    expect(compiled.rules.cards['card.cardq3']?.cardFace?.basePower).toBe(4);
    expect(compiled.rules.cards['card.carda2']?.cardFace?.basePower).toBe(3);
    const compiledS1 = compiled.cards.find((c: { id: string }) => c.id === TAMETOMO_S1);
    expect(compiledS1).toMatchObject({
      attribute: 'agility',
      attributes: ['agility'],
      printedCost: 2,
      printedValue: 7,
    });
    const compiledS3 = compiled.cards.find((c: { id: string }) => c.id === TAMETOMO_S3);
    expect(compiledS3).toMatchObject({
      attribute: 'strength',
      attributes: ['strength', 'special'],
      printedCost: 10,
      printedValue: 19,
    });
  });

  it('enforces 8-mana skill gate and reveals true name only once >= 2 Tametomo skills are face-up across 3 views and signed restore', () => {
    const session = createTametomoSession(20261281);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) {
      p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';
    }
    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === TAMETOMO_S1)!;
    const s2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === TAMETOMO_S2)!;
    const handCards = s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand');

    // Negative: with 7 mana (< 8), S1 (cost 2) cannot be staged from skill zone
    p1.mana = 7;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const deniedLowMana = session.dispatchPlayerAction(p1.id, {
      type: 'stage_attack_card',
      cardInstanceId: s1.instanceId,
      faceDown: false,
    });
    expect(deniedLowMana.ok).toBe(false);

    // Round 1: play S1 face-up + 1 dark hand card (1 face-up skill -> NO true-name reveal yet!)
    session.state.players[0]!.mana = 10;
    for (const cmd of [
      { type: 'stage_attack_card' as const, cardInstanceId: s1.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: handCards[0]!.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const res = session.dispatchPlayerAction(p1.id, cmd);
      expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
    }
    expect(countFaceUpTametomoSkills(session.state, p1.id)).toBe(1);
    expect(shouldRevealTametomo(session.state, p1.id)).toBe(false);
    expect(session.state.abilityRuntime!.revealedServants).not.toContain(p1.id);
    for (const viewer of [p2.id, 'spectator:tametomo']) {
      expect(session.getClientProjection(viewer).view.players.find(pl => pl.id === p1.id)?.servantPackage).toBeUndefined();
    }

    // Round-end cleanup returns S1 to skill zone face-up (publicly visible), still only 1 skill -> still unrevealed
    (session as unknown as { discardRoundAttackAreaCards(): void }).discardRoundAttackAreaCards();
    expect(session.state.cards.find(c => c.instanceId === s1.instanceId)!.zone).toBe('skill');
    expect(countFaceUpTametomoSkills(session.state, p1.id)).toBe(1);
    expect(session.state.abilityRuntime!.revealedServants).not.toContain(p1.id);

    // Round 2: play S2 face-up -> now S1 (face-up in skill) + S2 (active face-up in attack_area) = 2 face-up skills -> True Name Release!
    session.state.round.roundNumber = 2;
    session.state.players[0]!.mana = 10;
    advanceAbilityPhase(session.state, 'action', 2);
    initializeActionTurns(session.state);
    session.state.round.prioritySeat = p1.seat;
    const r2Hand = session.state.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s2.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: r2Hand.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const res = session.dispatchPlayerAction(p1.id, cmd);
      expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
    }
    expect(countFaceUpTametomoSkills(session.state, p1.id)).toBeGreaterThanOrEqual(2);
    expect(session.state.abilityRuntime!.revealedServants).toContain(p1.id);
    for (const viewer of [p1.id, p2.id, 'spectator:tametomo']) {
      expect(session.getClientProjection(viewer).view.players.find(pl => pl.id === p1.id)?.servantPackage?.id).toBe(TAMETOMO);
    }

    // Simultaneous 2-skill play in clean Round 1: triggers conditional reveal AND passes signed restore cleanly
    const clean = createTametomoSession(20261282);
    const cs = clean.state;
    const cp1 = cs.players[0]!;
    const cp2 = cs.players[1]!;
    for (const p of cs.players) {
      p.locationId = p.id === cp1.id || p.id === cp2.id ? 'miyama_town' : 'recon';
    }
    const cs1 = cs.cards.find(c => c.ownerPlayerId === cp1.id && c.definitionId === TAMETOMO_S1)!;
    const cs2 = cs.cards.find(c => c.ownerPlayerId === cp1.id && c.definitionId === TAMETOMO_S2)!;
    cp1.mana = 12;
    advanceAbilityPhase(cs, 'action', 1);
    initializeActionTurns(cs);
    cs.round.prioritySeat = cp1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: cs1.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: cs2.instanceId, faceDown: false },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const res = clean.dispatchPlayerAction(cp1.id, cmd);
      expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
    }
    expect(clean.state.abilityRuntime!.revealedServants).toContain(cp1.id);
    const cs3 = clean.state.cards.find(c => c.ownerPlayerId === cp1.id && c.definitionId === TAMETOMO_S3)!;
    expect(clean.state.abilityRuntime!.cardState[cs3.instanceId]?.faceDown).not.toBe(true);
    const oppPkg = clean.getClientProjection(cp2.id).view.players.find(pl => pl.id === cp1.id)?.servantPackage;
    expect(oppPkg?.skillCards.some(c => c.id === TAMETOMO_S3)).toBe(true);
    const restored = restoreMatchSession(clean.serializeSession(), AUTH);
    expect(restored.state.abilityRuntime!.revealedServants).toContain(cp1.id);
    expect(restored.getClientProjection(cp2.id).view.players.find(pl => pl.id === cp1.id)?.servantPackage?.id).toBe(TAMETOMO);
  });

  it('plays S3 (10 cost / 19 power), settles non-play processEvent reveal, and keeps unrevealed if < 2 skills are face-up', () => {
    const session = createTametomoSession(20261283);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    for (const p of s.players) {
      p.locationId = p.id === p1.id || p.id === p2.id ? 'miyama_town' : 'recon';
    }
    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === TAMETOMO_S1)!;
    const s2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === TAMETOMO_S2)!;
    const s3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === TAMETOMO_S3)!;
    const handCard = s.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;

    // Play S3 (10 cost / 19 power) when mana = 10 -> succeeds; only 1 face-up skill -> stays unrevealed
    p1.mana = 10;
    advanceAbilityPhase(s, 'action', 1);
    initializeActionTurns(s);
    s.round.prioritySeat = p1.seat;
    for (const cmd of [
      { type: 'skip_normal_move' as const },
      { type: 'stage_attack_card' as const, cardInstanceId: s3.instanceId, faceDown: false },
      { type: 'stage_attack_card' as const, cardInstanceId: handCard.instanceId, faceDown: true },
      { type: 'confirm_staged_attack' as const },
    ]) {
      const res = session.dispatchPlayerAction(p1.id, cmd);
      expect(res.ok, JSON.stringify({ cmd, rejection: res.rejection })).toBe(true);
    }
    expect(session.state.players[0]!.mana).toBe(0);
    expect(session.state.cards.find(c => c.instanceId === s3.instanceId)?.zone).toBe('attack_area');
    expect(session.state.abilityRuntime!.revealedServants).not.toContain(p1.id);

    // Negative: flipping S3 face-down drops face-up count to 0; revealing only S1 (= 1 face-up) must NOT reveal Tametomo
    session.state.abilityRuntime!.cardState[s3.instanceId] = {
      ...(session.state.abilityRuntime!.cardState[s3.instanceId] ?? {}),
      faceDown: true,
    };
    session.state.cards.find(c => c.instanceId === s1.instanceId)!.visibility = { scope: 'public' };
    advanceAbilityPhase(session.state, 'battle', 1);
    expect(countFaceUpTametomoSkills(session.state, p1.id)).toBe(1);
    expect(session.state.abilityRuntime!.revealedServants).not.toContain(p1.id);

    // Non-play reveal of S2 in skill zone brings face-up count to 2 -> processEvent immediately settles conditional reveal
    session.state.cards.find(c => c.instanceId === s2.instanceId)!.visibility = { scope: 'public' };
    advanceAbilityPhase(session.state, 'battle_end', 1);
    expect(countFaceUpTametomoSkills(session.state, p1.id)).toBe(2);
    expect(session.state.abilityRuntime!.revealedServants).toContain(p1.id);
    expect(session.getClientProjection(p2.id).view.players.find(pl => pl.id === p1.id)?.servantPackage?.id).toBe(TAMETOMO);
  });
  it('S3 is a dual-attribute Noble Phantasm in real play, the situation ban, paid history and viewer projection', () => {
    let session=createTametomoSession(20261284);
    const s=session.state, p=s.players[0]!;
    for(const other of s.players)other.locationId=other.id===p.id?'miyama_town':'recon';
    const s3=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId===TAMETOMO_S3)!;
    const hand=s.cards.find(c=>c.ownerPlayerId===p.id&&c.zone==='hand')!;
    p.mana=10;advanceAbilityPhase(s,'action',1);initializeActionTurns(s);s.round.prioritySeat=p.seat;
    s.currentSituationCardId='situation.angra_mainyu_shadow';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
    expect(session.dispatchPlayerAction(p.id,{type:'skip_normal_move'}).ok).toBe(true);
    const stage={type:'stage_attack_card' as const,cardInstanceId:s3.instanceId,faceDown:false};
    expect(session.getPlayerView(p.id).legalActions.some(a=>(a.type==='stage_attack_card'||a.type==='play_card')&&a.cardInstanceId===s3.instanceId&&!a.faceDown)).toBe(false);
    const before=structuredClone(s);
    expect(session.dispatchPlayerAction(p.id,stage).ok).toBe(false);
    expect(s).toEqual(before);
    delete s.currentSituationCardId;refreshDerivedCardPlayForbids(s);
    for(const cmd of [stage,{type:'stage_attack_card' as const,cardInstanceId:hand.instanceId,faceDown:true},{type:'confirm_staged_attack' as const}]){
      const result=session.dispatchPlayerAction(p.id,cmd);
      expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
    }
    expect(s.players[0]!.mana).toBe(0);
    expect(s.abilityRuntime!.noblePhantasmCostsThisRound[p.id]).toContainEqual({cardId:s3.instanceId,cost:10});
    for(const viewer of [p.id,s.players[1]!.id,'spectator:tametomo']){
      const actual=session.getClientProjection(viewer).view.cards.find(c=>c.instanceId===s3.instanceId);
      expect(actual?.isNoblePhantasm).toBe(true);
    }
    session=restoreMatchSession(session.serializeSession(),AUTH);
    expect(session.state.abilityRuntime!.noblePhantasmCostsThisRound[p.id]).toContainEqual({cardId:s3.instanceId,cost:10});
    expect(session.getClientProjection(p.id).view.cards.find(c=>c.instanceId===s3.instanceId)?.isNoblePhantasm).toBe(true);
  });

});
