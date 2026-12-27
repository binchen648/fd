import { describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import {
  advanceAbilityPhase,
  applyMorganAvalonAttackAttributes,
  calculateCardPower,
  initializeActionTurns,
} from '../../src/ability/interpreter';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { MORGAN_AVALON_ABILITY, morganAvalonQualifyingAttack } from '../../src/ability/morgan-avalon-advance';
import {
  MORGAN_IDEAL,
  MORGAN_IDEAL_MARKER,
  MORGAN_IDEAL_RECEIPT,
  morganCurrentActivatedNoblePhantasms,
  validateMorganIdealRemovalHistory,
  writeMorganIdealRemoval,
} from '../../src/ability/morgan-ideal-removals';

const referenceSevenMasters = [
  'master.kiritsugu',
  'master.kayneth',
  'master.maiya',
  'master.gatou',
  'master.irisviel',
  'master.dan',
  'master.shinji',
] as const;

const humans = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'] as const;

function finishOpening(session: ReturnType<typeof createMatchSession>): void {
  let guard = 0;
  while (guard++ < 40) {
    const pd = session.state.abilityRuntime?.pendingDecision;
    if (!pd) break;
    const pick = pd.min === 0 ? [] : pd.candidates.slice(0, pd.min);
    const res = session.dispatchPlayerAction(pd.controllerId, {
      type: 'choose_target',
      decisionId: pd.id,
      selectedIds: pick,
    });
    if (!res.ok) break;
  }
}

function clearOpeningForPhase(
  session: ReturnType<typeof createMatchSession>,
  targetPhase: 'advance' | 'action' | 'battle',
): void {
  const s = session.state;
  const md = (s as typeof s & { modeState?: Record<string, unknown> }).modeState;
  if (md) {
    delete md.roundOpening;
    delete md.matchReveal;
    delete md.preparationUpkeepRound;
    delete md.actionTurns;
  }
  s.abilityRuntime!.responseWindows = [];
  delete s.abilityRuntime!.pendingDecision;
  delete s.abilityRuntime!.pendingBattleStart;
  advanceAbilityPhase(s, targetPhase);
  s.abilityRuntime!.responseWindows = [];
  delete s.abilityRuntime!.pendingDecision;
  delete s.abilityRuntime!.pendingBattleStart;
  if (targetPhase === 'action') initializeActionTurns(s);
}

describe('Hokusai color token Group B: Morgan Avalon (3A), Caules Ascension (4A), Summer Exchange (5A)', () => {
  it('3A Morgan Avalon: grants 宝具 +3 power to dyed 魔术 attack, blocks self-referential loop when S2 is dyed to 宝具, and survives restore', () => {
    const session = createMatchSession({
      seed: 20261227,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.morgan',
        'servant.hokusai',
        'servant.achilles',
        'servant.ibaraki',
        'servant.billy',
        'servant.ozymandias',
        'servant.suzuka',
      ],
      humanPlayerIds: [...humans],
    });
    finishOpening(session);
    clearOpeningForPhase(session, 'advance');
    const state = session.state;
    const p1 = state.players[0]!;
    state.round.prioritySeat = p1.seat;
    p1.locationId = 'miyama_town';
    p1.commandSpells = 3;

    const s2 = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.morgan.skill.sc-morgan-2')!;
    s2.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[s2.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
    };

    // Pay 1 command spell to activate Morgan Avalon in advance phase
    const payRes = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: 'servant.morgan.skill.sc-morgan-2.advance-veil',
    });
    expect(payRes.ok, JSON.stringify(payRes.rejection)).toBe(true);

    // Put 3 attacks in p1's attack_area:
    // 1) printed 魔术 basic (qualifies -> gets avalonGrantedAttribute: '宝具' + +3 power)
    // 2) printed 力量 basic dyed to 魔术 (qualifies via color token -> gets avalonGrantedAttribute: '宝具' + +3 power)
    // 3) printed 宝具 card (e.g. Morgan NP) for positive control when S2 is dyed to 宝具
    const live = session.state;
    const magBasic = {
      instanceId: `${p1.id}-morgan-mag`,
      definitionId: 'basic.magecraft.2',
      zone: 'attack_area' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'public' as const },
    };
    const strBasic = {
      instanceId: `${p1.id}-morgan-str`,
      definitionId: 'basic.strength.3',
      zone: 'attack_area' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'public' as const },
    };
    const printedNp = live.cards.find(c => {
      const def = live.abilityRuntime!.pack.cards[c.definitionId];
      return c.ownerPlayerId === p1.id && Array.isArray(def?.cardFace.attributes) && def.cardFace.attributes.includes('宝具') && def.cardType === 'servant_skill';
    })!;
    printedNp.zone = 'attack_area';
    printedNp.visibility = { scope: 'public' };
    live.cards.push(magBasic, strBasic);
    live.abilityRuntime!.cardState[magBasic.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: live.round.roundNumber,
    };
    live.abilityRuntime!.cardState[strBasic.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: live.round.roundNumber,
      colorTokenAttribute: '魔术',
      colorTokenExpiresAtRound: live.round.roundNumber,
    };
    live.abilityRuntime!.cardState[printedNp.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: live.round.roundNumber,
    };

    applyMorganAvalonAttackAttributes(live, magBasic.instanceId);
    applyMorganAvalonAttackAttributes(live, strBasic.instanceId);
    applyMorganAvalonAttackAttributes(live, printedNp.instanceId);

    expect(morganAvalonQualifyingAttack(live, magBasic.instanceId)).toBe(true);
    expect(live.abilityRuntime!.cardState[magBasic.instanceId]?.avalonGrantedAttribute).toBe('宝具');
    expect(getEffectiveCardAttributes(live, magBasic.instanceId)).toContain('宝具');
    expect(calculateCardPower(live, magBasic.instanceId).value).toBe(2 + 3);

    expect(morganAvalonQualifyingAttack(live, strBasic.instanceId)).toBe(true);
    expect(live.abilityRuntime!.cardState[strBasic.instanceId]?.avalonGrantedAttribute).toBe('宝具');
    expect(calculateCardPower(live, strBasic.instanceId).value).toBe(3 + 3);

    // Serialize + restore with avalonGrantedAttribute intact
    session.logs = [];
    session.replay = [];
    session.replaySnapshots = [];
    session.battleHistory = [];
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    expect(restored.state.abilityRuntime!.cardState[magBasic.instanceId]?.avalonGrantedAttribute).toBe('宝具');
    expect(morganAvalonQualifyingAttack(restored.state, magBasic.instanceId)).toBe(true);

    // Verify morganCurrentActivatedNoblePhantasms recognizes dyed-魔术 attack (strBasic) as basis: 'avalon'
    (restored.state.abilityRuntime!.attackPlayFacts ??= []).push({
      id: `fact-morgan-str-${restored.state.round.roundNumber}`,
      playerId: p1.id,
      round: restored.state.round.roundNumber,
      instanceId: strBasic.instanceId,
      definitionId: strBasic.definitionId,
      faceDown: false,
    });
    expect(morganCurrentActivatedNoblePhantasms(restored.state, p1.id, () => false)).toEqual(
      expect.arrayContaining([{ id: strBasic.instanceId, basis: 'avalon' }]),
    );
    restored.state.abilityRuntime!.attackPlayFacts!.pop();

    // Ruling 3A self-recursion guard: dye Morgan S2 to 宝具 (condition '魔术' -> '宝具').
    // magBasic only had 宝具 from Avalon itself, so excluding avalonGrantedAttribute disqualifies it cleanly.
    restored.state.abilityRuntime!.cardState[s2.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: restored.state.round.roundNumber,
      colorTokenAttribute: '宝具',
      colorTokenExpiresAtRound: restored.state.round.roundNumber,
    };
    applyMorganAvalonAttackAttributes(restored.state, magBasic.instanceId);
    expect(morganAvalonQualifyingAttack(restored.state, magBasic.instanceId)).toBe(false);
    expect(restored.state.abilityRuntime!.cardState[magBasic.instanceId]?.avalonGrantedAttribute).toBeUndefined();
    expect(getEffectiveCardAttributes(restored.state, magBasic.instanceId)).not.toContain('宝具');
    expect(calculateCardPower(restored.state, magBasic.instanceId).value).toBe(2);

    // printedNp inherently has 宝具 -> still qualifies when S2 is dyed to 宝具
    expect(morganAvalonQualifyingAttack(restored.state, printedNp.instanceId)).toBe(true);

    // Validate Morgan Ideal removal history accepts dyed-魔术 card removed with basis:'avalon' (has card-level qualification witness)
    const round = restored.state.round.roundNumber;
    const ideal = restored.state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.morgan.skill.sc-morgan-1')!;
    const battleId = `battle:${round}:miyama_town`;
    const resultId = `${battleId}:result`;
    const triggerEventId = `${resultId}:win:${p1.id}`;
    writeMorganIdealRemoval(restored.state, {
      type: MORGAN_IDEAL_RECEIPT,
      playerId: p1.id,
      sourceCardId: ideal.instanceId,
      abilityId: MORGAN_IDEAL_MARKER,
      cardInstanceId: strBasic.instanceId,
      battleId,
      battlefieldId: 'miyama_town',
      battlePhaseResolutionId: `battle-phase:${round}`,
      resultId,
      triggerEventId,
      details: {
        basis: 'avalon',
        round: String(round),
        definitionId: strBasic.definitionId,
      },
    });
    expect(validateMorganIdealRemovalHistory(restored.state)).toBe(true);
    restored.logs = [];
    restored.replay = [];
    restored.replaySnapshots = [];
    restored.battleHistory = [];
    expect(() => restoreMatchSession(JSON.parse(JSON.stringify(restored.serializeSession())))).not.toThrow();

    // Negative counterexample: a non-魔术 printed card WITHOUT card-level Avalon qualification witness MUST be rejected
    // even though Morgan paid a command spell this round!
    const forgedStr = {
      instanceId: `${p1.id}-forged-str`,
      definitionId: 'basic.strength.2',
      zone: 'removed_from_game' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'public' as const },
    };
    restored.state.cards.push(forgedStr);
    writeMorganIdealRemoval(restored.state, {
      type: MORGAN_IDEAL_RECEIPT,
      playerId: p1.id,
      sourceCardId: ideal.instanceId,
      abilityId: MORGAN_IDEAL_MARKER,
      cardInstanceId: forgedStr.instanceId,
      battleId,
      battlefieldId: 'miyama_town',
      battlePhaseResolutionId: `battle-phase:${round}`,
      resultId,
      triggerEventId,
      details: {
        basis: 'avalon',
        round: String(round),
        definitionId: forgedStr.definitionId,
      },
    });
    expect(validateMorganIdealRemovalHistory(restored.state)).toBe(false);
    expect(() => restoreMatchSession(JSON.parse(JSON.stringify(restored.serializeSession())))).toThrow();
  });

  it('3A Morgan Avalon re-dye & round-end cleanup: revokes old 宝具 when re-dyed to 力量 on 远隔操作, and clears avalonGrantedAttribute at round end', () => {
    const session = createMatchSession({
      seed: 20261227,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.morgan',
        'servant.hokusai',
        'servant.achilles',
        'servant.ibaraki',
        'servant.billy',
        'servant.ozymandias',
        'servant.suzuka',
      ],
      humanPlayerIds: [...humans],
    });
    finishOpening(session);
    clearOpeningForPhase(session, 'advance');
    const state = session.state;
    const p1 = state.players[0]!;
    state.round.prioritySeat = p1.seat;
    p1.locationId = 'miyama_town';
    p1.commandSpells = 3;

    const s2 = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.morgan.skill.sc-morgan-2')!;
    s2.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[s2.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
    };
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s2.instanceId,
      abilityId: 'servant.morgan.skill.sc-morgan-2.advance-veil',
    }).ok).toBe(true);

    const prep = {
      instanceId: `${p1.id}-morgan-prep`,
      definitionId: 'basic.preparation',
      zone: 'attack_area' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'public' as const },
    };
    session.state.cards.push(prep);
    session.state.abilityRuntime!.cardState[prep.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
    };
    applyMorganAvalonAttackAttributes(session.state, prep.instanceId);
    expect(session.state.abilityRuntime!.cardState[prep.instanceId]?.avalonGrantedAttribute).toBe('宝具');
    expect(getEffectiveCardAttributes(session.state, prep.instanceId)).toEqual(['特殊', '宝具']);

    // Re-dye Morgan S2 from 宝具 to 力量: 远隔操作 remains qualifying, old 宝具 must be revoked and replaced with 力量 only
    session.state.abilityRuntime!.cardState[s2.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: session.state.round.roundNumber,
      colorTokenAttribute: '力量',
      colorTokenExpiresAtRound: session.state.round.roundNumber,
    };
    applyMorganAvalonAttackAttributes(session.state, prep.instanceId);
    expect(session.state.abilityRuntime!.cardState[prep.instanceId]?.avalonGrantedAttribute).toBe('力量');
    expect(getEffectiveCardAttributes(session.state, prep.instanceId)).toEqual(['特殊', '力量']);

    // Advance to next round -> avalonGrantedAttribute, attributeOverrides, and expiry must all be cleared
    advanceAbilityPhase(session.state, 'round_start', session.state.round.roundNumber + 1);
    expect(session.state.abilityRuntime!.cardState[prep.instanceId]?.avalonGrantedAttribute).toBeUndefined();
    expect(session.state.abilityRuntime!.cardState[prep.instanceId]?.attributeOverrides).toBeUndefined();
    expect(session.state.abilityRuntime!.cardState[prep.instanceId]?.attributeOverrideExpiresAtRound).toBeUndefined();
  });

  it('4A Caules Ascension: +2 power bonus reads Ascension color token, NOT Battery S2 color token, and survives restore', () => {
    const setupCaules = (dyedCard: 'battery' | 'ascension') => {
      const session = createMatchSession({
        seed: 20261227,
        preserveRosterOrder: true,
        startingMasterIds: ['master.caules', ...referenceSevenMasters.slice(1)],
        startingServantIds: [
          'servant.hokusai',
          'servant.achilles',
          'servant.ibaraki',
          'servant.billy',
          'servant.ozymandias',
          'servant.suzuka',
          'servant.tomoe',
        ],
        humanPlayerIds: [...humans],
      });
      finishOpening(session);
      clearOpeningForPhase(session, 'advance');
      const s = session.state;
      const p1 = s.players[0]!;
      s.round.prioritySeat = p1.seat;
      p1.locationId = 'magic_workshop';
      p1.mana = 6;

      const s1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'master.caules.skill.s1')!;
      const battery = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'master.caules.skill.s2')!;
      let asc = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'master.caules.skill.ascension');
      if (!asc) {
        asc = {
          instanceId: `${p1.id}-master.caules.skill.ascension`,
          definitionId: 'master.caules.skill.ascension',
          zone: 'skill',
          ownerPlayerId: p1.id,
          controllerPlayerId: p1.id,
          visibility: { scope: 'public' },
        };
        s.cards.push(asc);
      }
      s1.zone = 'skill';
      s1.visibility = { scope: 'public' };
      battery.zone = 'skill';
      battery.visibility = { scope: 'public' };
      asc.zone = 'skill';
      asc.visibility = { scope: 'public' };
      s.abilityRuntime!.cardState[s1.instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
      s.abilityRuntime!.cardState[battery.instanceId] = {
        active: true,
        faceDown: false,
        playedRound: s.round.roundNumber,
        ...(dyedCard === 'battery' ? { colorTokenAttribute: '力量', colorTokenExpiresAtRound: s.round.roundNumber } : {}),
      };
      s.abilityRuntime!.cardState[asc.instanceId] = {
        active: true,
        faceDown: false,
        playedRound: s.round.roundNumber,
        ...(dyedCard === 'ascension' ? { colorTokenAttribute: '力量', colorTokenExpiresAtRound: s.round.roundNumber } : {}),
      };

      const act = session.dispatchPlayerAction(p1.id, {
        type: 'activate_ability',
        cardInstanceId: battery.instanceId,
        abilityId: 'caules.s2.overhaul',
      });
      expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

      const mag = {
        instanceId: `${p1.id}-caules-mag`,
        definitionId: 'basic.magecraft.2',
        zone: 'attack_area' as const,
        ownerPlayerId: p1.id,
        controllerPlayerId: p1.id,
        visibility: { scope: 'public' as const },
      };
      const str = {
        instanceId: `${p1.id}-caules-str`,
        definitionId: 'basic.strength.3',
        zone: 'attack_area' as const,
        ownerPlayerId: p1.id,
        controllerPlayerId: p1.id,
        visibility: { scope: 'public' as const },
      };
      session.state.cards.push(mag, str);
      session.state.abilityRuntime!.cardState[mag.instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
      session.state.abilityRuntime!.cardState[str.instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
      return { session, mag, str };
    };

    // Case 1: Battery S2 dyed to 力量, Ascension un-dyed -> still boosts 魔术 (+2), NOT 力量
    const c1 = setupCaules('battery');
    expect(calculateCardPower(c1.session.state, c1.mag.instanceId).value).toBe(2 + 2);
    expect(calculateCardPower(c1.session.state, c1.str.instanceId).value).toBe(3);

    // Case 2: Battery S2 un-dyed, Ascension dyed to 力量 -> boosts 力量 (+2), NOT 魔术, and survives restore
    const c2 = setupCaules('ascension');
    expect(calculateCardPower(c2.session.state, c2.str.instanceId).value).toBe(3 + 2);
    expect(calculateCardPower(c2.session.state, c2.mag.instanceId).value).toBe(2);

    c2.session.logs = [];
    c2.session.replay = [];
    c2.session.replaySnapshots = [];
    c2.session.battleHistory = [];
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(c2.session.serializeSession())));
    expect(calculateCardPower(restored.state, c2.str.instanceId).value).toBe(3 + 2);
    expect(calculateCardPower(restored.state, c2.mag.instanceId).value).toBe(2);
  });

  it('4A Caules Yggdmillennia declaration: zeroes opponent basic dyed to declared attribute', () => {
    const session = createMatchSession({
      seed: 20261227,
      preserveRosterOrder: true,
      startingMasterIds: ['master.caules-yggdmillennia', ...referenceSevenMasters.slice(1)],
      startingServantIds: [
        'servant.hokusai',
        'servant.achilles',
        'servant.ibaraki',
        'servant.billy',
        'servant.ozymandias',
        'servant.suzuka',
        'servant.tomoe',
      ],
      humanPlayerIds: [...humans],
    });
    finishOpening(session);
    clearOpeningForPhase(session, 'battle');
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    p1.locationId = 'miyama_town';
    p2.locationId = 'miyama_town';
    s.round.prioritySeat = p1.seat;

    const thunder = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'master.caules-yggdmillennia.skill.s3')!;
    thunder.zone = 'attack_area';
    thunder.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[thunder.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: s.round.roundNumber,
      declaredAttribute: '力量',
      declaredAttributeRevealed: true,
    };

    const oppDyedToStr = {
      instanceId: `${p2.id}-opp-dyed-str`,
      definitionId: 'basic.magecraft.3',
      zone: 'attack_area' as const,
      ownerPlayerId: p2.id,
      controllerPlayerId: p2.id,
      visibility: { scope: 'public' as const },
    };
    const oppUndyedMag = {
      instanceId: `${p2.id}-opp-undyed-mag`,
      definitionId: 'basic.magecraft.2',
      zone: 'attack_area' as const,
      ownerPlayerId: p2.id,
      controllerPlayerId: p2.id,
      visibility: { scope: 'public' as const },
    };
    s.cards.push(oppDyedToStr, oppUndyedMag);
    s.abilityRuntime!.cardState[oppDyedToStr.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: s.round.roundNumber,
      colorTokenAttribute: '力量',
      colorTokenExpiresAtRound: s.round.roundNumber,
    };
    s.abilityRuntime!.cardState[oppUndyedMag.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: s.round.roundNumber,
    };

    const res = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: thunder.instanceId,
      abilityId: 'caules-yggdmillennia.s3.electromancy',
    });
    expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
    expect(calculateCardPower(session.state, oppDyedToStr.instanceId).value).toBe(0);
    expect(calculateCardPower(session.state, oppUndyedMag.instanceId).value).toBe(2);
  });

  it('5A Summer Exchange: filters candidates by event placement colorTokenAttribute, rejects non-matching, executes & restores consistently', () => {
    const session = createMatchSession({
      seed: 20261227,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.hokusai',
        'servant.achilles',
        'servant.ibaraki',
        'servant.billy',
        'servant.ozymandias',
        'servant.suzuka',
        'servant.tomoe',
      ],
      humanPlayerIds: [...humans],
    });
    finishOpening(session);
    clearOpeningForPhase(session, 'action');
    const s = session.state;
    const p1 = s.players[0]!;
    s.round.prioritySeat = p1.seat;
    p1.locationId = 'miyama_town';
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);

    const live = session.state;
    const eventRuleId = 'neutral-summer-exchange-rule-test';
    live.eventPlacements = [
      {
        eventCardId: 'event.midsummer.swift_writing',
        locationId: 'miyama_town',
        visibility: { scope: 'public' },
        ruleInstanceId: eventRuleId,
        ruleControllerPlayerId: p1.id,
        colorTokenAttribute: '力量',
      },
    ];

    for (const c of live.cards) {
      if (c.ownerPlayerId === p1.id && c.zone === 'hand') c.zone = 'deck';
    }
    const handStr = {
      instanceId: `${p1.id}-summer-str`,
      definitionId: 'basic.strength.3',
      zone: 'hand' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id },
    };
    const handSpec = {
      instanceId: `${p1.id}-summer-spec`,
      definitionId: 'basic.preparation',
      zone: 'hand' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id },
    };
    live.cards.push(handStr, handSpec);

    const abilityId = 'event.midsummer.swift_writing.exchange-special-basic-for-preparation';
    const act = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: eventRuleId,
      abilityId,
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);

    const pd = session.state.abilityRuntime!.pendingDecision!;
    expect(pd).toBeDefined();
    expect(pd.candidates).toEqual([handStr.instanceId]);
    expect(pd.candidates).not.toContain(handSpec.instanceId);

    // Restore mid-decision and verify candidate consistency + non-matching rejection + matching execution
    session.logs = [];
    session.replay = [];
    session.replaySnapshots = [];
    session.battleHistory = [];
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    expect(restored.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: pd.id,
      selectedIds: [handSpec.instanceId],
    }).ok).toBe(false);

    const pick = restored.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: pd.id,
      selectedIds: [handStr.instanceId],
    });
    expect(pick.ok, JSON.stringify(pick.rejection)).toBe(true);
    expect(restored.state.cards.find(c => c.instanceId === handStr.instanceId)?.zone).toBe('removed_from_game');
    expect(restored.state.cards.some(c =>
      c.ownerPlayerId === p1.id && c.zone === 'hand' && c.definitionId === 'basic.preparation' && c.instanceId !== handSpec.instanceId)).toBe(true);
  });

  it('3A genuine post-battle cross-round restore: dyed-魔术 printed-non-魔术 attack wins real battle, triggers Ideal removal, advances round, and restores without synthetic facts', () => {
    const auth = {
      persistenceSecret: 'hokusai-group-b-cross-round-restore',
      persistenceScope: 'hokusai-group-b-cross-round-restore',
    };
    const room = createMatchSession({
      seed: 20261227,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.morgan',
        'servant.carmilla',
        'servant.achilles',
        'servant.ibaraki',
        'servant.billy',
        'servant.ozymandias',
        'servant.suzuka',
      ],
      humanPlayerIds: [...humans],
      persistenceSecret: auth.persistenceSecret,
      persistenceScope: auth.persistenceScope,
    });
    finishOpening(room);
    clearOpeningForPhase(room, 'advance');
    const s = room.state;
    const morgan = s.players.find(p => p.servantCardId === 'servant.morgan')!;
    const opponent = s.players.find(p => p.servantCardId === 'servant.carmilla')!;
    const round = s.round.roundNumber;

    // 1. Advance phase: Morgan activates Avalon
    s.round.prioritySeat = morgan.seat;
    const avalonAction = room.getPlayerView(morgan.id).legalActions.find(
      a => a.type === 'activate_ability' && a.abilityId === MORGAN_AVALON_ABILITY,
    );
    expect(avalonAction).toBeDefined();
    expect(room.dispatchPlayerAction(morgan.id, avalonAction!).ok).toBe(true);

    // 2. Find a printed non-魔术, non-宝具 basic attack for Morgan
    const dyedBasic = s.cards.find(c => {
      if (c.ownerPlayerId !== morgan.id || !['hand', 'deck'].includes(c.zone)) return false;
      const def = s.abilityRuntime!.pack.cards[c.definitionId];
      if (!def || def.cardType !== 'basic_attack') return false;
      const attrs = def.cardFace.attributes as string[];
      return !attrs.includes('魔术') && !attrs.includes('宝具');
    })!;
    expect(dyedBasic).toBeDefined();
    dyedBasic.zone = 'hand';
    dyedBasic.visibility = { scope: 'owner_only', ownerPlayerId: morgan.id };

    const ideal = s.cards.find(c => c.ownerPlayerId === morgan.id && c.definitionId === MORGAN_IDEAL)!;
    expect(ideal).toBeDefined();

    // Pick a weak basic attack for opponent so Morgan wins cleanly
    const oppBasic = s.cards.filter(c => {
      if (c.ownerPlayerId !== opponent.id || !['hand', 'deck'].includes(c.zone)) return false;
      return s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack';
    }).sort((a, b) =>
      Number(s.abilityRuntime!.pack.cards[a.definitionId]!.cardFace.basePower) -
      Number(s.abilityRuntime!.pack.cards[b.definitionId]!.cardFace.basePower),
    )[0]!;
    oppBasic.zone = 'hand';
    oppBasic.visibility = { scope: 'owner_only', ownerPlayerId: opponent.id };
    const oppSkill = s.cards.find(c => c.ownerPlayerId === opponent.id && c.definitionId === 'servant.carmilla.skill.sc-carmilla-2')!;

    // 3. Action phase: move Morgan + opponent to miyama_town, stage & confirm real attacks
    advanceAbilityPhase(s, 'action', round);
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    for (const p of s.players) {
      p.locationId = [morgan.id, opponent.id].includes(p.id) ? 'miyama_town' : 'magic_workshop';
      p.mana = 24;
    }
    initializeActionTurns(s);

    s.round.prioritySeat = morgan.seat;
    expect(room.dispatchPlayerAction(morgan.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(room.dispatchPlayerAction(morgan.id, { type: 'stage_attack_card', cardInstanceId: ideal.instanceId, faceDown: false }).ok).toBe(true);
    expect(room.dispatchPlayerAction(morgan.id, { type: 'stage_attack_card', cardInstanceId: dyedBasic.instanceId, faceDown: false }).ok).toBe(true);
    expect(room.dispatchPlayerAction(morgan.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    // Dye Morgan's face-up attack_area card to 魔术 -> Avalon qualifies it and grants 宝具
    s.abilityRuntime!.cardState[dyedBasic.instanceId] = {
      ...s.abilityRuntime!.cardState[dyedBasic.instanceId]!,
      colorTokenAttribute: '魔术',
      colorTokenExpiresAtRound: round,
    };
    applyMorganAvalonAttackAttributes(s, dyedBasic.instanceId);

    expect(s.abilityRuntime!.cardState[dyedBasic.instanceId]?.avalonGrantedAttribute).toBe('宝具');
    expect(getEffectiveCardAttributes(s, dyedBasic.instanceId)).toContain('宝具');

    s.round.prioritySeat = opponent.seat;
    expect(room.dispatchPlayerAction(opponent.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(room.dispatchPlayerAction(opponent.id, { type: 'stage_attack_card', cardInstanceId: oppSkill.instanceId, faceDown: false }).ok).toBe(true);
    expect(room.dispatchPlayerAction(opponent.id, { type: 'stage_attack_card', cardInstanceId: oppBasic.instanceId, faceDown: false }).ok).toBe(true);
    expect(room.dispatchPlayerAction(opponent.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    // 4. Battle phase: pass priority until battle resolves and round ends
    advanceAbilityPhase(s, 'battle', round);
    for (let i = 0; i < 7 && s.round.activePhase === 'battle'; i++) {
      const participant = s.players.find(p => p.seat === s.round.prioritySeat)!;
      const pass = room.passPriority(participant.id);
      expect(pass.ok, JSON.stringify(pass.rejection)).toBe(true);
    }
    if (s.round.activePhase === 'battle') {
      expect(room.runUntilHumanInputOrRoundEnd()).toBe('round_end');
    }

    expect(room.battleHistory.find(b => b.battlefieldId === 'miyama_town')?.winnerPlayerIds).toEqual([morgan.id]);
    const receipts = s.abilityRuntime!.events.filter(e => e.type === MORGAN_IDEAL_RECEIPT);
    expect(receipts.some(e => e.cardInstanceId === ideal.instanceId && e.details?.basis === 'avalon')).toBe(true);
    expect(receipts.some(e => e.cardInstanceId === dyedBasic.instanceId && e.details?.basis === 'avalon')).toBe(true);
    expect(s.cards.find(c => c.instanceId === ideal.instanceId)?.zone).toBe('removed_from_game');
    expect(s.cards.find(c => c.instanceId === dyedBasic.instanceId)?.zone).toBe('removed_from_game');

    // 5. Advance to next round (clears round attackPlayFacts, colorTokenAttribute, avalonGrantedAttribute) and restore
    advanceAbilityPhase(s, 'round_start', round + 1);
    expect(s.round.roundNumber).toBe(round + 1);
    expect((s.abilityRuntime!.attackPlayFacts ?? []).filter(f => f.round === round)).toHaveLength(0);
    expect(s.abilityRuntime!.cardState[dyedBasic.instanceId]?.colorTokenAttribute).toBeUndefined();
    expect(s.abilityRuntime!.cardState[dyedBasic.instanceId]?.avalonGrantedAttribute).toBeUndefined();

    const restored = restoreMatchSession(room.serializeSession(), auth);
    expect(validateMorganIdealRemovalHistory(restored.state)).toBe(true);
    expect(restored.state.abilityRuntime!.events.filter(e => e.type === MORGAN_IDEAL_RECEIPT)).toEqual(receipts);
  });
});
