import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  SEI,
  SEI_FULL_MOON_ABILITY,
  SEI_FULL_MOON_TARGET,
  SEI_INHERIT_ABILITY_TARGET,
  SEI_PILLOW_BOOK_ABILITY,
  SEI_S1,
  SEI_S2,
  SEI_S3,
  seiCopyPerGameKey,
} from '../../src/ability/sei-shonagon-abilities';
import {
  advanceAbilityPhase,
  calculateCardPower,
  getLegalActions,
  initializeActionTurns,
  processAbilityEvent,
  projectAbilityState,
} from '../../src/ability/interpreter';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, humans } from '../acceptance/seven-roster-test-helpers';

const AUTH = {
  persistenceSecret: 'sei-shonagon-native-production-test',
  persistenceScope: 'sei-shonagon-native-production-test',
};

function createSeiSession(seed: number) {
  const session = createMatchSession({
    seed,
    preserveRosterOrder: true,
    startingMasterIds: ['master.shinji', 'master.kiritsugu', 'master.kayneth', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.waver'],
    startingServantIds: ['servant.sei-shonagon', 'servant.billy', 'servant.medusa', 'servant.tomoe', 'servant.gilles', 'servant.brynhildr', 'servant.astolfo'],
    humanPlayerIds: humans,
    persistenceSecret: AUTH.persistenceSecret,
    persistenceScope: AUTH.persistenceScope,
  });
  finishOpening(session);
  session.state.abilityRuntime!.responseWindows = [];
  session.state.eventPlacements = [];
  session.state.currentSituationModifiers = [];
  session.state.currentSituationCardId = 'situation.turning_point';
  return session;
}

describe('Sei Shonagon (Archer) native production admission', () => {
  it('loads exact Sei Shonagon authoring archive with 12-card deck, attribute-less S1, and canonical 8-mana skill gates', () => {
    const raw = JSON.parse(readFileSync('data/authoring/servants/servant.sei-shonagon.playtest.json', 'utf8'));
    const loaded = loadAuthoringJson(raw);
    const lib = JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json', 'utf8'));
    expect(lib.rules.characters[SEI]?.class).toBe('Archer');
    expect(lib.rules.decks[SEI]).toHaveLength(12);
    expect(loaded.cards[SEI_S1]?.cardFace.attributes).toEqual([]);
    expect(loaded.cards[SEI_S1]?.cardFace.cost).toBe(2);
    expect(loaded.cards[SEI_S1]?.cardFace.basePower).toBe(0);
    expect(loaded.cards[SEI_S2]?.cardFace.cost).toBe(1);
    expect(loaded.cards[SEI_S2]?.cardFace.basePower).toBe(4);
    expect(loaded.cards[SEI_S3]?.cardFace.cost).toBe(3);
    expect(loaded.cards[SEI_S3]?.cardFace.basePower).toBe(8);
    for (const id of [SEI_S1, SEI_S2, SEI_S3]) {
      expect(loaded.cards[id]?.playRequirements).toEqual([{ type: 'skill_zone_mana_at_least', value: 8 }]);
    }
  });

  it('S1 Spring Trees inherits previous-round basic power (capped at 10), attributes, and genuinely activates inherited phase ability, plus awards +2 VP (1 share) on self win', () => {
    const session = createSeiSession(20261321);
    const s = session.state;
    const r = s.abilityRuntime!;
    const p1 = s.players[0]!;
    p1.locationId = 'miyama_town';
    s.players[1]!.locationId = 'miyama_town';
    p1.mana = 12;

    const b1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.cardb1')!;
    const q4 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.cardq4')!;
    const a3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'card.carda3')!;
    const luck = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'basic.luck')!;
    expect(b1 && q4 && a3 && luck).toBeTruthy();

    // Round 1 played basics: 2 + 5 + 4 + 0 = 11 -> capped at 10, with 力量/迅捷/魔术/特殊 + basic.luck.immune-to-defeat
    r.attackPlayFacts = [
      { instanceId: b1.instanceId, definitionId: b1.definitionId, playerId: p1.id, round: 1, faceDown: false },
      { instanceId: q4.instanceId, definitionId: q4.definitionId, playerId: p1.id, round: 1, faceDown: false },
      { instanceId: a3.instanceId, definitionId: a3.definitionId, playerId: p1.id, round: 1, faceDown: false },
      { instanceId: luck.instanceId, definitionId: luck.definitionId, playerId: p1.id, round: 1, faceDown: false },
    ];

    advanceAbilityPhase(s, 'action', 2);
    s.round.prioritySeat = p1.seat;
    s.round.startingSeat = p1.seat;
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    initializeActionTurns(s);
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);

    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === SEI_S1)!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: s1.instanceId, faceDown: false }).ok).toBe(true);
    const playRes = session.dispatchPlayerAction(p1.id, { type: 'play_staged_attacks' });
    expect(playRes.ok, JSON.stringify(playRes.rejection)).toBe(true);

    // Pending decision offers inherited phase ability and survives serialize/restore
    expect(r.pendingDecision?.target.id).toBe(SEI_INHERIT_ABILITY_TARGET);
    expect(r.pendingDecision?.candidates).toContain('basic.luck::basic.luck.immune-to-defeat');
    const restoredMid = restoreMatchSession(session.serializeSession(), AUTH);
    expect(restoredMid.state.abilityRuntime!.pendingDecision?.target.id).toBe(SEI_INHERIT_ABILITY_TARGET);

    const pickRes = restoredMid.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: restoredMid.state.abilityRuntime!.pendingDecision!.id,
      selectedIds: ['basic.luck::basic.luck.immune-to-defeat'],
    });
    expect(pickRes.ok, JSON.stringify(pickRes.rejection)).toBe(true);

    const rs = restoredMid.state;
    expect(calculateCardPower(rs, s1.instanceId).value).toBe(10);
    const attrs = getEffectiveCardAttributes(rs, s1.instanceId);
    expect(attrs).toEqual(expect.arrayContaining(['力量', '迅捷', '魔术', '特殊']));

    // Real combat activation of the inherited basic.luck.immune-to-defeat phase_action on S1
    advanceAbilityPhase(rs, 'combat', 2);
    rs.round.prioritySeat = p1.seat;
    const combatLegal = getLegalActions(rs, p1.id);
    expect(combatLegal.some(a =>
      a.type === 'activate_ability' && a.cardInstanceId === s1.instanceId && a.abilityId === 'basic.luck.immune-to-defeat',
    )).toBe(true);
    const activateInherited = restoredMid.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'basic.luck.immune-to-defeat',
    });
    expect(activateInherited.ok, JSON.stringify(activateInherited.rejection)).toBe(true);
    expect(rs.abilityRuntime!.ongoingEffects.some(o =>
      o.sourceCardId === s1.instanceId && o.ruleModifiers.some(m => m.definition.rule === 'immune_to_defeat'),
    )).toBe(true);

    // Self win awards 1 share (+2 VP), not +4
    const vpBefore = rs.players[0]!.vp;
    processAbilityEvent(rs, {
      id: 'test-sei-self-win',
      type: 'after_controller_wins_battle',
      playerId: p1.id,
      battlefieldId: 'miyama_town',
    });
    expect(rs.players[0]!.vp).toBe(vpBefore + 2);
  });

  it('S3 Pillow Book grants per-game Spring Trees copies to engaged opponents and caps controller Spring Trees power at 0; S2 Full Moon uses new-controller cost, unified playBatch, and <8 mana waiver', () => {
    const session = createSeiSession(20261322);
    const s = session.state;
    const r = s.abilityRuntime!;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    const p3 = s.players[2]!;
    p1.locationId = 'miyama_town';
    p2.locationId = 'miyama_town';
    p3.locationId = 'miyama_town';
    p1.mana = 12;

    const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === SEI_S1)!;
    const s2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === SEI_S2)!;
    const s3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === SEI_S3)!;

    // Advance to round 2 combat first, then place S1/S3 active in attack_area -> S3 caps p1's active S1 at 0 and grants copies to p2 and p3
    advanceAbilityPhase(s, 'combat', 2);
    s.round.prioritySeat = p1.seat;
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    s1.zone = 'attack_area';
    s1.visibility = { scope: 'public' };
    r.cardState[s1.instanceId] = { active: true, faceDown: false, playedRound: 2, values: { 'sei-spring-power': 8 } };
    s3.zone = 'attack_area';
    s3.visibility = { scope: 'public' };
    r.cardState[s3.instanceId] = { active: true, faceDown: false, playedRound: 2 };
    expect(calculateCardPower(s, s1.instanceId).value).toBe(0);

    const pbRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s3.instanceId,
      abilityId: SEI_PILLOW_BOOK_ABILITY,
    });
    expect(pbRes.ok, JSON.stringify(pbRes.rejection)).toBe(true);
    const p2Copy = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === SEI_S1 && c.zone === 'skill')!;
    const p3Copy = s.cards.find(c => c.ownerPlayerId === p3.id && c.definitionId === SEI_S1 && c.zone === 'skill')!;
    expect(p2Copy && p3Copy).toBeTruthy();
    expect(r.abilityUsage[seiCopyPerGameKey(p2Copy.instanceId)]).toBe(1);

    // Round 2: p2 played a basic 5-power Strength card
    const p2Basic = s.cards.find(c => c.ownerPlayerId === p2.id && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack' && Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower) >= 3)!;
    const p2BasicPower = Number(s.abilityRuntime!.pack.cards[p2Basic.definitionId]!.cardFace.basePower);
    r.attackPlayFacts = [
      { instanceId: p2Basic.instanceId, definitionId: p2Basic.definitionId, playerId: p2.id, round: 2, faceDown: false },
    ];

    // Round 3: Install a +2 play-cost tax ONLY on p2 (original owner), and give p1 only 3 mana (< 8 mana gate!)
    // If Full Moon wrongly priced under original owner p2, p2Copy would cost 4 mana (> p1's 3 mana) and be unplayable!
    // Priced under new controller p1, p2Copy costs 2 mana (<= 3 mana) and succeeds via unified playBatch!
    advanceAbilityPhase(s, 'action', 3);
    s.round.prioritySeat = p1.seat;
    s.round.startingSeat = p1.seat;
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    p1.mana = 3;
    s3.zone = 'skill';
    r.cardState[s3.instanceId] = { active: false, faceDown: false, playedRound: 2 };
    s2.zone = 'attack_area';
    s2.visibility = { scope: 'public' };
    r.cardState[s2.instanceId] = { active: true, faceDown: false, playedRound: 3 };
    r.ongoingEffects.push({
      id: 'test-p2-cost-tax',
      sourceCardId: s2.instanceId,
      abilityId: 'test.cost.tax',
      controllerId: p2.id,
      starts: 'immediate',
      duration: 'this_round',
      startRound: 3,
      expiresAtRound: 4,
      cleanup: 'expire_after_duration',
      sourceMustRemainActive: false,
      ruleModifiers: [{
        sourceCardId: s2.instanceId,
        controllerId: p2.id,
        definition: {
          id: 'p2_cost_tax',
          operation: 'add',
          rule: 'card.manaCost',
          scope: { subject: 'controller' },
          value: 2,
        },
      }],
      publicZones: [],
    });

    const fmRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: SEI_FULL_MOON_ABILITY,
    });
    expect(fmRes.ok, JSON.stringify(fmRes.rejection)).toBe(true);
    expect(r.pendingDecision?.target.id).toBe(SEI_FULL_MOON_TARGET);

    // Check projected pendingPlayBudget uses new controller p1's cost (2), not p2's taxed cost (4), and caps max at 1 (3 mana < 4)
    const view = projectAbilityState(s, p1.id);
    expect(view.pendingDecision?.playBudget?.mana).toBe(3);
    expect(view.pendingDecision?.playBudget?.costs[p2Copy.instanceId]).toBe(2);
    expect(view.pendingDecision?.playBudget?.costs[p3Copy.instanceId]).toBe(2);

    // Trying to select BOTH copies (total 4 > 3 mana) must be rejected without charging mana
    const overBudget = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: r.pendingDecision!.id,
      selectedIds: [p2Copy.instanceId, p3Copy.instanceId],
    });
    expect(overBudget.ok).toBe(false);
    expect(p1.mana).toBe(3);

    // Selecting 1 copy succeeds through unified playBatch, costs 2 mana (3 -> 1), inherits p2's basic power + S2 +3 aura (<=1 attr)
    const chooseOne = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: r.pendingDecision!.id,
      selectedIds: [p2Copy.instanceId],
    });
    expect(chooseOne.ok, JSON.stringify(chooseOne.rejection)).toBe(true);
    expect(p1.mana).toBe(1);
    expect(p2Copy.zone).toBe('attack_area');
    expect(p2Copy.controllerPlayerId).toBe(p1.id);
    expect(r.cardState[p2Copy.instanceId]?.removeAtRoundEnd).toBe(true);
    expect(calculateCardPower(s, p2Copy.instanceId).value).toBe(p2BasicPower + 3);
  });

  it('S1 opponent win grants +2 VP to winner and caps Sei Shonagon at 3 VP per round across multiple wins', () => {
    const session = createSeiSession(20261323);
    const s = session.state;
    const r = s.abilityRuntime!;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    const p3 = s.players[2]!;
    const s3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === SEI_S3)!;

    advanceAbilityPhase(s, 'combat', 2);
    p1.locationId = 'miyama_town';
    p2.locationId = 'miyama_town';
    p3.locationId = 'shinto';
    // Create authentic Pillow Book copies for p2 and p3
    const p2CopyId = `${p2.id}-${SEI_S1}-copy-test1`;
    const p3CopyId = `${p3.id}-${SEI_S1}-copy-test2`;
    for (const [id, ownerId] of [[p2CopyId, p2.id], [p3CopyId, p3.id]] as const) {
      s.cards.push({
        instanceId: id,
        definitionId: SEI_S1,
        ownerPlayerId: ownerId,
        controllerPlayerId: ownerId,
        zone: 'attack_area',
        visibility: { scope: 'public' },
        generatedBy: s3.instanceId,
      });
      r.cardState[id] = { active: true, faceDown: false, playedRound: 2 };
      r.abilityUsage[seiCopyPerGameKey(id)] = 1;
    }

    const p1Start = p1.vp;
    const p2Start = p2.vp;
    const p3Start = p3.vp;
    processAbilityEvent(s, { id: 'opp-win-1', type: 'after_controller_wins_battle', playerId: p2.id, battlefieldId: 'miyama_town' });
    expect(p2.vp).toBe(p2Start + 2);
    expect(p1.vp).toBe(p1Start + 2);

    processAbilityEvent(s, { id: 'opp-win-2', type: 'after_controller_wins_battle', playerId: p3.id, battlefieldId: 'shinto' });
    expect(p3.vp).toBe(p3Start + 2);
    expect(p1.vp).toBe(p1Start + 3); // capped at 3/round!
  });
});
