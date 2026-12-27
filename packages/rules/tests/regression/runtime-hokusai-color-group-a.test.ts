import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { availableSkadiRunes } from '../../src/ability/skadi-rune-use';
import { sameColorTokenAttribute } from '../../src/ability/color-token';
import { advanceAbilityPhase, calculateCardPower, dispatchAbilityCommand, initializeAbilityRuntime, initializeActionTurns, isCanonicalGenericPendingDecisionForRestore } from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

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

describe('Hokusai color token Group A: Skadi S2, BB Slot, Saitou Flag & S3, Ryouma', () => {
  it('Skadi S2 dyed to 力量: requires 2 力量 basic attacks and unlocks all 6 runes for player choice', () => {
    const facts = new Map<string, readonly string[]>([
      ['agi-1', ['迅捷']],
      ['agi-2', ['迅捷']],
      ['str-1', ['力量']],
      ['str-2', ['力量']],
    ]);

    expect(availableSkadiRunes(facts, ['agi-1', 'agi-2'])).toEqual(['far-journey']);
    expect(availableSkadiRunes(facts, ['str-1', 'str-2'])).toEqual([]);

    expect(availableSkadiRunes(facts, ['agi-1', 'agi-2'], '力量')).toEqual([]);
    expect(availableSkadiRunes(facts, ['str-1', 'str-2'], '力量')).toEqual([
      'far-journey',
      'hurricane',
      'death-thorn',
      'freeze',
      'mystic',
      'enlightenment',
    ]);
  });

  it('Skadi S1 full loop in MatchSession: dyed S2 unlocks all runes & settles 启明 (+4 VP, -3 mana); faceDown S2 ignores dye', () => {
    const session = createMatchSession({
      seed: 20261227,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.skadi',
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
    {
      const initState = session.state;
      const initP1 = initState.players[0]!;
      const md = (initState as typeof initState & { modeState?: Record<string, unknown> }).modeState;
      if (md) {
        delete md.roundOpening;
        delete md.matchReveal;
        delete md.preparationUpkeepRound;
      }
      initState.abilityRuntime!.responseWindows = [];
      initState.round.activePhase = 'action';
      initState.round.prioritySeat = initP1.seat;
      initP1.locationId = 'miyama_town';
      initP1.mana = 10;
      initializeActionTurns(initState);
      expect(session.dispatchPlayerAction(initP1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    }
    const state = session.state;
    const p1 = state.players[0]!;
    const vpBefore = p1.vp;

    const s1 = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.skadi.skill.sc-skadi-1')!;
    const s2 = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.skadi.skill.sc-skadi-2')!;
    s2.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[s2.instanceId] = {
      ...(state.abilityRuntime!.cardState[s2.instanceId] ?? {}),
      active: true,
      faceDown: true,
      playedRound: state.round.roundNumber,
      colorTokenAttribute: '力量',
      colorTokenExpiresAtRound: state.round.roundNumber,
    };

    // Put 2 real printed 力量 basic attacks into p1's hand and play them through normal stage/confirm
    for (const c of state.cards) {
      if (c.ownerPlayerId === p1.id && c.zone === 'hand') c.zone = 'deck';
    }
    const str1 = {
      instanceId: `${p1.id}-skadi-str-1`,
      definitionId: 'basic.strength.2',
      zone: 'hand' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id },
    };
    const str2 = {
      instanceId: `${p1.id}-skadi-str-2`,
      definitionId: 'basic.strength.3',
      zone: 'hand' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id },
    };
    state.cards.push(str1, str2);
    const strBasics = [str1, str2];

    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: str1.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: str2.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    // Negative: while S2 is faceDown, its colorTokenAttribute is ignored so 2 力量 plays do NOT qualify
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-skadi-1.staged-rune-choice',
    }).ok).toBe(false);

    // Face-up S2 dyed to 力量 -> 2 力量 plays activate S1, pick pair, restore mid-decision, choose 启明, and settle
    session.state.abilityRuntime!.cardState[s2.instanceId]!.faceDown = false;
    const act = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-skadi-1.staged-rune-choice',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const pairDec = session.state.abilityRuntime!.pendingDecision!;
    expect(pairDec.candidates).toEqual(expect.arrayContaining(strBasics.map(c => c.instanceId)));

    const pickPair = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: pairDec.id,
      selectedIds: strBasics.map(c => c.instanceId),
    });
    expect(pickPair.ok, JSON.stringify(pickPair.rejection)).toBe(true);
    const branchDec = session.state.abilityRuntime!.pendingDecision!;
    expect(branchDec.target.id).toBe('skadi_rune_branch');
    expect(branchDec.candidates).toEqual(expect.arrayContaining(['冰冻', '秘仪', '启明', '死棘']));

    // Serialize + restore mid-decision with dyed S2, then settle 启明 once without double payment
    expect(isCanonicalGenericPendingDecisionForRestore(session.state, branchDec)).toBe(true);
    session.logs = [];
    session.replay = [];
    session.replaySnapshots = [];
    session.battleHistory = [];
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    const pickEnlightenment = restored.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: branchDec.id,
      selectedIds: ['启明'],
    });
    expect(pickEnlightenment.ok, JSON.stringify(pickEnlightenment.rejection)).toBe(true);
    expect(restored.state.players[0]!.mana).toBe(7);
    expect(restored.state.players[0]!.vp).toBe(vpBefore + 4);
    expect(restored.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: branchDec.id,
      selectedIds: ['启明'],
    }).ok).toBe(false);
    expect(restored.state.players[0]!.vp).toBe(vpBefore + 4);
  });

  it('Skadi S1 post-payment restore with dyed S2: restores pending 远行 destination without double mana spend', () => {
    const session = createMatchSession({
      seed: 20261227,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.skadi',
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
    {
      const initState = session.state;
      const initP1 = initState.players[0]!;
      const md = (initState as typeof initState & { modeState?: Record<string, unknown> }).modeState;
      if (md) {
        delete md.roundOpening;
        delete md.matchReveal;
        delete md.preparationUpkeepRound;
      }
      initState.abilityRuntime!.responseWindows = [];
      initState.round.activePhase = 'action';
      initState.round.prioritySeat = initP1.seat;
      initP1.locationId = 'miyama_town';
      initP1.mana = 10;
      initializeActionTurns(initState);
      expect(session.dispatchPlayerAction(initP1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    }
    const state = session.state;
    const p1 = state.players[0]!;
    const s1 = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.skadi.skill.sc-skadi-1')!;
    const s2 = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.skadi.skill.sc-skadi-2')!;
    s2.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[s2.instanceId] = {
      ...(state.abilityRuntime!.cardState[s2.instanceId] ?? {}),
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
      colorTokenAttribute: '力量',
      colorTokenExpiresAtRound: state.round.roundNumber,
    };
    for (const c of state.cards) {
      if (c.ownerPlayerId === p1.id && c.zone === 'hand') c.zone = 'deck';
    }
    const str1 = { instanceId: `${p1.id}-skadi-post-str-1`, definitionId: 'basic.strength.2', zone: 'hand' as const, ownerPlayerId: p1.id, controllerPlayerId: p1.id, visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id } };
    const str2 = { instanceId: `${p1.id}-skadi-post-str-2`, definitionId: 'basic.strength.3', zone: 'hand' as const, ownerPlayerId: p1.id, controllerPlayerId: p1.id, visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id } };
    state.cards.push(str1, str2);
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: str1.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: str2.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    expect(session.dispatchPlayerAction(p1.id, { type: 'activate_ability', cardInstanceId: s1.instanceId, abilityId: 'sc-skadi-1.staged-rune-choice' }).ok).toBe(true);
    const pairDec = session.state.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: pairDec.id, selectedIds: [str1.instanceId, str2.instanceId] }).ok).toBe(true);
    const branchDec = session.state.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: branchDec.id, selectedIds: ['远行'] }).ok).toBe(true);

    // Post-payment pending decision: skadi_rune_destination, mana already paid (10 -> 7)
    const travelDec = session.state.abilityRuntime!.pendingDecision!;
    expect(travelDec.target.id).toBe('skadi_rune_destination');
    expect(session.state.players[0]!.mana).toBe(7);
    expect(isCanonicalGenericPendingDecisionForRestore(session.state, travelDec)).toBe(true);

    session.logs = [];
    session.replay = [];
    session.replaySnapshots = [];
    session.battleHistory = [];
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    const dest = travelDec.candidates.find(id => id !== 'miyama_town')!;
    const moveRes = restored.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: travelDec.id,
      selectedIds: [dest],
    });
    expect(moveRes.ok, JSON.stringify(moveRes.rejection)).toBe(true);
    expect(restored.state.players[0]!.locationId).toBe(dest);
    expect(restored.state.players[0]!.mana).toBe(7);
  });

  it('Saitou S2 Flag dyed to 魔术: plays 魔术 basics from hand, deduplicates close choice, closes 魔术 basic, keeps 力量 basic, survives restore', () => {
    const session = createMatchSession({
      seed: 20261227,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.saitou',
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
    const state = session.state;
    const p1 = state.players[0]!;
    state.round.activePhase = 'action';
    state.round.prioritySeat = p1.seat;
    p1.locationId = 'miyama_town';
    p1.mana = 12;

    const flag = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.saitou.skill.sc-saitou-2')!;
    flag.zone = 'attack_area';
    flag.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[flag.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
      colorTokenAttribute: '魔术',
      colorTokenExpiresAtRound: state.round.roundNumber,
    };

    for (const c of state.cards) {
      if (c.ownerPlayerId === p1.id && c.zone === 'hand') c.zone = 'deck';
    }
    const strBasics = state.cards.filter(c => {
      const def = state.abilityRuntime!.pack.cards[c.definitionId];
      return c.ownerPlayerId === p1.id && def?.cardType === 'basic_attack' && def.cardFace.attributes.some(a => sameColorTokenAttribute(a, '力量'));
    });
    const handMag = {
      instanceId: `${p1.id}-hand-mag-test`,
      definitionId: 'basic.magecraft.2',
      zone: 'hand' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id },
    };
    state.cards.push(handMag);
    const handStr = strBasics[0]!;
    const boardStr = strBasics[1]!;
    handStr.zone = 'hand';
    boardStr.zone = 'attack_area';
    boardStr.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[boardStr.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
    };

    const act = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: flag.instanceId,
      abilityId: 'sc-saitou-2.flag',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    // Deduplicated to single attribute '魔术' -> no pending choice, handMag played then closed, handStr stayed in hand, boardStr stayed active
    expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(session.state.cards.find(c => c.instanceId === handMag.instanceId)?.zone).toBe('attack_area');
    expect(session.state.abilityRuntime!.cardState[handMag.instanceId]?.active).toBe(false);
    expect(session.state.cards.find(c => c.instanceId === handStr.instanceId)?.zone).toBe('hand');
    expect(session.state.abilityRuntime!.cardState[boardStr.instanceId]?.active).toBe(true);

    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    expect(restored.state.abilityRuntime!.cardState[handMag.instanceId]?.active).toBe(false);
    expect(restored.state.abilityRuntime!.cardState[boardStr.instanceId]?.active).toBe(true);
  });

  it('Saitou S2 Flag continuation survives source closure/token clear after activation without losing committed 魔术 close', () => {
    const session = createMatchSession({
      seed: 20261227,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.saitou',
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
    {
      const initState = session.state;
      const initP1 = initState.players[0]!;
      const md = (initState as typeof initState & { modeState?: Record<string, unknown> }).modeState;
      if (md) {
        delete md.roundOpening;
        delete md.matchReveal;
        delete md.preparationUpkeepRound;
      }
      initState.abilityRuntime!.responseWindows = [];
      initState.round.activePhase = 'action';
      initState.round.prioritySeat = initP1.seat;
      initP1.locationId = 'miyama_town';
      initP1.mana = 12;
      initializeActionTurns(initState);
    }
    const state = session.state;
    const p1 = state.players[0]!;
    const flag = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.saitou.skill.sc-saitou-2')!;
    flag.zone = 'attack_area';
    flag.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[flag.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
      colorTokenAttribute: '魔术',
      colorTokenExpiresAtRound: state.round.roundNumber,
    };
    const boardMag = {
      instanceId: `${p1.id}-flag-cont-mag`,
      definitionId: 'basic.magecraft.2',
      zone: 'attack_area' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'public' as const },
    };
    const boardStr = {
      instanceId: `${p1.id}-flag-cont-str`,
      definitionId: 'basic.strength.3',
      zone: 'attack_area' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'public' as const },
    };
    state.cards.push(boardMag, boardStr);
    state.abilityRuntime!.cardState[boardMag.instanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
    state.abilityRuntime!.cardState[boardStr.instanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };

    // Simulate Flag activation having recorded its committed allowedAttributes: ['魔术'], paused before closure,
    // and then S2 itself becoming closed / face-down / token-cleared before continuation resumes & restores.
    (state as typeof state & { modeState: Record<string, unknown> }).modeState.saitouFlagClose = {
      source: flag.instanceId,
      actor: p1.id,
      round: state.round.roundNumber,
      allowedAttributes: ['魔术'],
    };
    state.abilityRuntime!.cardState[flag.instanceId] = { active: false, faceDown: true, playedRound: state.round.roundNumber };

    session.logs = [];
    session.replay = [];
    session.replaySnapshots = [];
    session.battleHistory = [];
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    // Resuming action phase triggers finishSaitouFlagClose(copy) -> closes boardMag without losing '魔术' or closing boardStr
    const skipRes = restored.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' });
    expect(skipRes.ok, JSON.stringify(skipRes.rejection)).toBe(true);
    expect(restored.state.abilityRuntime!.cardState[boardMag.instanceId]?.active).toBe(false);
    expect(restored.state.abilityRuntime!.cardState[boardStr.instanceId]?.active).toBe(true);
  });

  it('Saitou S3 dyed to 魔术: activates on 魔术 basic (not 迅捷), zeros opponent unmatched 魔术 basic once with no duplicate modifier', () => {
    const session = createMatchSession({
      seed: 20261227,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.saitou',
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
    {
      const initState = session.state;
      const initP1 = initState.players[0]!;
      const initP2 = initState.players[1]!;
      const md = (initState as typeof initState & { modeState?: Record<string, unknown> }).modeState;
      if (md) {
        delete md.roundOpening;
        delete md.matchReveal;
        delete md.preparationUpkeepRound;
        delete md.actionTurns;
      }
      initState.abilityRuntime!.responseWindows = [];
      delete initState.abilityRuntime!.pendingDecision;
      initP1.locationId = 'miyama_town';
      initP2.locationId = 'miyama_town';
      initP1.mana = 10;
      advanceAbilityPhase(initState, 'action');
      advanceAbilityPhase(initState, 'battle');
      initState.abilityRuntime!.responseWindows = [];
      delete initState.abilityRuntime!.pendingDecision;
      delete initState.abilityRuntime!.pendingBattleStart;
      initState.round.prioritySeat = initP1.seat;
    }
    const state = session.state;
    const p1 = state.players[0]!;
    const p2 = state.players[1]!;

    const s3 = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.saitou.skill.sc-saitou-3')!;
    s3.zone = 'skill';
    s3.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[s3.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
      colorTokenAttribute: '魔术',
      colorTokenExpiresAtRound: state.round.roundNumber,
    };

    const p1Basic = state.cards.find(c => {
      const def = state.abilityRuntime!.pack.cards[c.definitionId];
      return c.ownerPlayerId === p1.id && def?.cardType === 'basic_attack' && c.definitionId !== 'basic.preparation';
    })!;
    p1Basic.zone = 'attack_area';
    p1Basic.visibility = { scope: 'public' };

    // With only 迅捷 basic on board, dyed S3 (魔术) CANNOT activate sc-saitou-3.quick
    state.abilityRuntime!.cardState[p1Basic.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
      attributeOverrides: ['迅捷'],
    };
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s3.instanceId,
      abilityId: 'sc-saitou-3.quick',
    }).ok).toBe(false);

    // With 魔术 basic on board, dyed S3 activates cleanly (no invalid_state)
    state.abilityRuntime!.cardState[p1Basic.instanceId]!.attributeOverrides = ['魔术'];
    const ok = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s3.instanceId,
      abilityId: 'sc-saitou-3.quick',
    });
    expect(ok.ok, JSON.stringify(ok.rejection)).toBe(true);

    // Opponent unmatched 魔术 basic (different definitionId) is zeroed ONCE; opponent 力量 basic is untouched
    const liveState = session.state;
    const p2Basics = liveState.cards.filter(c => {
      const def = liveState.abilityRuntime!.pack.cards[c.definitionId];
      return c.ownerPlayerId === p2.id && def?.cardType === 'basic_attack' && c.definitionId !== p1Basic.definitionId && c.definitionId !== 'basic.preparation';
    });
    const oppMag = p2Basics[0]!;
    const oppStr = p2Basics[1]!;
    for (const [c, attr] of [[oppMag, '魔术'], [oppStr, '力量']] as const) {
      c.zone = 'attack_area';
      c.visibility = { scope: 'public' };
      liveState.abilityRuntime!.cardState[c.instanceId] = {
        active: true,
        faceDown: false,
        playedRound: liveState.round.roundNumber,
        attributeOverrides: [attr],
      };
    }

    const oppMagPower = calculateCardPower(liveState, oppMag.instanceId);
    expect(oppMagPower.value).toBe(0);
    expect(oppMagPower.lines.filter(l => l.label.startsWith('unmatched-basic-'))).toHaveLength(1);
    const oppStrPower = calculateCardPower(liveState, oppStr.instanceId);
    expect(oppStrPower.value).toBeGreaterThan(0);

    // Closing / flipping S3 face-down and clearing its color token after activation MUST NOT break the already-committed 魔术 zeroing effect
    const liveS3State = liveState.abilityRuntime!.cardState[s3.instanceId]!;
    liveS3State.active = false;
    liveS3State.faceDown = true;
    delete liveS3State.colorTokenAttribute;
    delete liveS3State.colorTokenExpiresAtRound;
    const oppMagPowerAfterClose = calculateCardPower(liveState, oppMag.instanceId);
    expect(oppMagPowerAfterClose.value).toBe(0);
    expect(oppMagPowerAfterClose.lines.filter(l => l.label.startsWith('unmatched-basic-'))).toHaveLength(1);
    expect(calculateCardPower(liveState, oppStr.instanceId).value).toBeGreaterThan(0);

    // Must also survive serializeSession + restoreMatchSession after S3 closure/token clear
    session.logs = [];
    session.replay = [];
    session.replaySnapshots = [];
    session.battleHistory = [];
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())));
    const restoredOppMagPower = calculateCardPower(restored.state, oppMag.instanceId);
    expect(restoredOppMagPower.value).toBe(0);
    expect(restoredOppMagPower.lines.filter(l => l.label.startsWith('unmatched-basic-'))).toHaveLength(1);
    expect(calculateCardPower(restored.state, oppStr.instanceId).value).toBeGreaterThan(0);
  });

  it('BB Slot dyed to 力量: matching discard enqueues all 4 branches independently, survives restore, and non-matching discard enqueues none', () => {
    const bbRaw = JSON.parse(readFileSync(new URL('../../../../batch5-evidence/servant.bb.extra-draft.json', import.meta.url), 'utf8'));
    const lib = JSON.parse(readFileSync(new URL('../../../../data/generated/fd-playtest-v1.content-library.json', import.meta.url), 'utf8')).rules.cards;
    const slotDefId = bbRaw.cards[1].id as string;

    const makeBbState = (p2HandDefId: string) => {
      const pack = loadAuthoringJson(bbRaw);
      expect(pack.report).toEqual([]);
      for (const id of ['basic.magecraft.2', 'basic.strength.3']) pack.cards[id] = lib[id];
      const s = createSeededGameState({ activeSeats: [1, 2, 3, 4] });
      s.cards = [];
      s.eventPlacements = [];
      s.currentSituationModifiers = [];
      s.players[0]!.locationId = 'shinto';
      s.round.activePhase = 'action';
      s.round.prioritySeat = 1;
      initializeAbilityRuntime(s, pack);
      initializeActionTurns(s);
      s.cards.push(
        {
          instanceId: 'slot',
          definitionId: slotDefId,
          ownerPlayerId: 'p1',
          controllerPlayerId: 'p1',
          zone: 'attack_area',
          visibility: { scope: 'public' },
        },
        {
          instanceId: 'p2-hand-card',
          definitionId: p2HandDefId,
          ownerPlayerId: 'p2',
          controllerPlayerId: 'p2',
          zone: 'hand',
          visibility: { scope: 'owner_only', ownerPlayerId: 'p2' },
        },
      );
      s.abilityRuntime!.cardState.slot = {
        active: true,
        faceDown: false,
        playedRound: s.round.roundNumber,
        colorTokenAttribute: '力量',
        colorTokenExpiresAtRound: s.round.roundNumber,
      };
      return s;
    };

    // Case 1: p2 has only a printed 魔术 hand card -> does NOT match dyed 力量 -> queue empty
    const s1 = makeBbState('basic.magecraft.2');
    const manaBefore1 = s1.players[0]!.mana;
    expect(dispatchAbilityCommand(s1, 'p1', { type: 'activate_ability', cardInstanceId: 'slot', abilityId: 'bb.slot.roll' }).rejection).toBeUndefined();
    expect(dispatchAbilityCommand(s1, 'p1', { type: 'choose_target', decisionId: s1.abilityRuntime!.pendingDecision!.id, selectedIds: ['p2'] }).rejection).toBeUndefined();
    expect(s1.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(s1.players[0]!.mana).toBe(manaBefore1);

    // Case 2: p2 has only a printed 力量 hand card -> matches dyed 力量 -> enqueues ['choice', 'mana', 'move', 'power']
    const s2 = makeBbState('basic.strength.3');
    const manaBefore2 = s2.players[0]!.mana;
    expect(dispatchAbilityCommand(s2, 'p1', { type: 'activate_ability', cardInstanceId: 'slot', abilityId: 'bb.slot.roll' }).rejection).toBeUndefined();
    expect(dispatchAbilityCommand(s2, 'p1', { type: 'choose_target', decisionId: s2.abilityRuntime!.pendingDecision!.id, selectedIds: ['p2'] }).rejection).toBeUndefined();

    const dChoice = s2.abilityRuntime!.pendingDecision!;
    expect(dChoice.target.id).toBe('bb-slot-reward');
    expect(dChoice.candidates).toEqual(['power', 'move', 'mana']);

    // Wrap in trusted_authoring_fixture MatchSession, serialize + restore mid-slot queue, then resolve all 4 branches
    const session = createMatchSession({ seed: 20261227, humanPlayerIds: ['p1', 'p2', 'p3', 'p4'], restorePackKind: 'trusted_authoring_fixture' });
    session.state = s2;
    session.logs = [];
    session.replay = [];
    session.replaySnapshots = [];
    session.battleHistory = [];

    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'trusted_authoring_fixture',
    });
    expect(restored.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: dChoice.id,
      selectedIds: ['mana'],
    }).ok).toBe(true);
    const dMove = restored.state.abilityRuntime!.pendingDecision!;
    expect(dMove.target.id).toBe('bb-slot-reward');
    expect(dMove.candidates).toContain('stay');
    expect(restored.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: dMove.id,
      selectedIds: ['stay'],
    }).ok).toBe(true);
    expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
    // 2 mana rewards (chosen mana + queued mana) and +2 total power reward (queued power)
    expect(restored.state.players[0]!.mana).toBe(Math.min(12, manaBefore2 + 2));
    expect(restored.state.abilityRuntime!.roundTotalPowerAdjustments.byPlayer.p1).toBe(2);
  });

  it('Ryouma S2 dyed to 魔术: triggers extra-play offer on 2 魔术 attacks and filters extra-play candidates by 魔术', () => {
    const session = createMatchSession({
      seed: 20261227,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.ryouma',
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
    {
      const initState = session.state;
      const initP1 = initState.players[0]!;
      initState.round.activePhase = 'action';
      initState.round.prioritySeat = initP1.seat;
      initP1.locationId = 'miyama_town';
      initP1.mana = 12;
      expect(session.dispatchPlayerAction(initP1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    }
    const state = session.state;
    const p1 = state.players[0]!;

    const blade = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.ryouma.skill.sc-ryouma-2')!;
    blade.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[blade.instanceId] = {
      ...(state.abilityRuntime!.cardState[blade.instanceId] ?? {}),
      active: true,
      faceDown: false,
      colorTokenAttribute: '魔术',
      colorTokenExpiresAtRound: state.round.roundNumber,
    };

    for (const c of state.cards) {
      if (c.ownerPlayerId === p1.id && c.zone === 'hand') c.zone = 'deck';
    }
    const m1 = {
      instanceId: `${p1.id}-ryouma-mag-1`,
      definitionId: 'basic.magecraft.2',
      zone: 'hand' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id },
    };
    const m2 = {
      instanceId: `${p1.id}-ryouma-mag-2`,
      definitionId: 'basic.magecraft.3',
      zone: 'hand' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id },
    };
    const extraMag = {
      instanceId: `${p1.id}-ryouma-mag-3`,
      definitionId: 'basic.magecraft.4',
      zone: 'hand' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id },
    };
    const extraStr = {
      instanceId: `${p1.id}-ryouma-str-1`,
      definitionId: 'basic.strength.3',
      zone: 'hand' as const,
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id },
    };
    state.cards.push(m1, m2, extraMag, extraStr);

    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: m1!.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: m2!.instanceId }).ok).toBe(true);
    const confirm = session.dispatchPlayerAction(p1.id, { type: 'confirm_staged_attack' });
    expect(confirm.ok, JSON.stringify(confirm.rejection)).toBe(true);

    const rw = session.state.abilityRuntime!.responseWindows[0];
    if (rw) {
      const resp = session.dispatchPlayerAction(p1.id, {
        type: 'resolve_response',
        windowId: rw.id,
        cardInstanceId: blade.instanceId,
        abilityId: 'sc-ryouma-2.double-strength',
      });
      expect(resp.ok, JSON.stringify(resp.rejection)).toBe(true);
    }

    const pd = session.state.abilityRuntime!.pendingDecision!;
    expect(pd).toBeDefined();
    expect(pd.target.id).toBe('ryouma_matched_batch_extra');
    expect(pd.candidates).toContain(extraMag!.instanceId);
    expect(pd.candidates).not.toContain(extraStr!.instanceId);

    // Reject illegal non-matching candidate without mutating state
    const badPick = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: pd.id,
      selectedIds: [extraStr!.instanceId],
    });
    expect(badPick.ok).toBe(false);
    expect(session.state.cards.find(c => c.instanceId === extraStr!.instanceId)?.zone).toBe('hand');

    // Accept legal matching 魔术 candidate -> actually plays into attack_area
    const goodPick = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: pd.id,
      selectedIds: [extraMag!.instanceId],
    });
    expect(goodPick.ok, JSON.stringify(goodPick.rejection)).toBe(true);
    expect(session.state.cards.find(c => c.instanceId === extraMag!.instanceId)?.zone).toBe('attack_area');
    expect(session.state.abilityRuntime!.cardState[extraMag!.instanceId]?.active).toBe(true);
  });

  it('BB Slot dyed to 力量: awards +3 VP exactly once per batch when any reward reaches >= 3 (2 matches -> +3 VP; 3 matches with all 3 >= 3 -> still only +3 VP)', () => {
    const bbRaw = JSON.parse(readFileSync(new URL('../../../../batch5-evidence/servant.bb.extra-draft.json', import.meta.url), 'utf8'));
    const lib = JSON.parse(readFileSync(new URL('../../../../data/generated/fd-playtest-v1.content-library.json', import.meta.url), 'utf8')).rules.cards;
    const slotDefId = bbRaw.cards[1].id as string;

    const runMultiMatch = (targetIds: string[]) => {
      const pack = loadAuthoringJson(bbRaw);
      expect(pack.report).toEqual([]);
      pack.cards['basic.strength.3'] = lib['basic.strength.3'];
      const s = createSeededGameState({ activeSeats: [1, 2, 3, 4] });
      s.cards = [];
      s.eventPlacements = [];
      s.currentSituationModifiers = [];
      s.players[0]!.locationId = 'shinto';
      s.round.activePhase = 'action';
      s.round.prioritySeat = 1;
      initializeAbilityRuntime(s, pack);
      initializeActionTurns(s);
      s.cards.push({
        instanceId: 'slot',
        definitionId: slotDefId,
        ownerPlayerId: 'p1',
        controllerPlayerId: 'p1',
        zone: 'attack_area',
        visibility: { scope: 'public' },
      });
      for (const pid of targetIds) {
        s.cards.push({
          instanceId: `${pid}-str`,
          definitionId: 'basic.strength.3',
          ownerPlayerId: pid,
          controllerPlayerId: pid,
          zone: 'hand',
          visibility: { scope: 'owner_only', ownerPlayerId: pid },
        });
      }
      s.abilityRuntime!.cardState.slot = {
        active: true,
        faceDown: false,
        playedRound: s.round.roundNumber,
        colorTokenAttribute: '力量',
        colorTokenExpiresAtRound: s.round.roundNumber,
      };
      const vpBefore = s.players[0]!.vp;
      expect(dispatchAbilityCommand(s, 'p1', { type: 'activate_ability', cardInstanceId: 'slot', abilityId: 'bb.slot.roll' }).rejection).toBeUndefined();
      expect(dispatchAbilityCommand(s, 'p1', { type: 'choose_target', decisionId: s.abilityRuntime!.pendingDecision!.id, selectedIds: targetIds }).rejection).toBeUndefined();
      // Drain every choice -> 'mana' and every move -> 'stay'
      let guard = 0;
      while (s.abilityRuntime!.pendingDecision && guard++ < 20) {
        const pd = s.abilityRuntime!.pendingDecision;
        const pick = pd.candidates.includes('mana') ? 'mana' : 'stay';
        expect(dispatchAbilityCommand(s, 'p1', { type: 'choose_target', decisionId: pd.id, selectedIds: [pick] }).rejection).toBeUndefined();
      }
      expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
      return s.players[0]!.vp - vpBefore;
    };

    // 2 matching dyed discards -> 4 mana, 2 move, 2 power -> mana >= 3 -> +3 VP once
    expect(runMultiMatch(['p2', 'p3'])).toBe(3);
    // 3 matching dyed discards -> 6 mana, 3 move, 3 power -> all three >= 3 -> STILL +3 VP once (no stacking)
    expect(runMultiMatch(['p2', 'p3', 'p4'])).toBe(3);
  });

  it('Ryouma S3 dyed to 魔术: triggers extra-play on 2 魔术 attacks, rejects non-魔术 candidate, and plays legal 魔术 candidate', () => {
    const session = createMatchSession({
      seed: 20261227,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.ryouma',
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
    {
      const initState = session.state;
      const initP1 = initState.players[0]!;
      initState.round.activePhase = 'action';
      initState.round.prioritySeat = initP1.seat;
      initP1.locationId = 'miyama_town';
      initP1.mana = 12;
      expect(session.dispatchPlayerAction(initP1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    }
    const state = session.state;
    const p1 = state.players[0]!;

    const s3 = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.ryouma.skill.sc-ryouma-3')!;
    s3.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[s3.instanceId] = {
      ...(state.abilityRuntime!.cardState[s3.instanceId] ?? {}),
      active: true,
      faceDown: false,
      colorTokenAttribute: '魔术',
      colorTokenExpiresAtRound: state.round.roundNumber,
    };
    for (const c of state.cards) {
      if (c.ownerPlayerId === p1.id && c.zone === 'hand') c.zone = 'deck';
    }
    const m1 = { instanceId: `${p1.id}-ryouma-s3-mag-1`, definitionId: 'basic.magecraft.2', zone: 'hand' as const, ownerPlayerId: p1.id, controllerPlayerId: p1.id, visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id } };
    const m2 = { instanceId: `${p1.id}-ryouma-s3-mag-2`, definitionId: 'basic.magecraft.3', zone: 'hand' as const, ownerPlayerId: p1.id, controllerPlayerId: p1.id, visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id } };
    const extraMag = { instanceId: `${p1.id}-ryouma-s3-mag-3`, definitionId: 'basic.magecraft.4', zone: 'hand' as const, ownerPlayerId: p1.id, controllerPlayerId: p1.id, visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id } };
    const extraStr = { instanceId: `${p1.id}-ryouma-s3-str-1`, definitionId: 'basic.strength.3', zone: 'hand' as const, ownerPlayerId: p1.id, controllerPlayerId: p1.id, visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id } };
    state.cards.push(m1, m2, extraMag, extraStr);

    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: m1.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: m2.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'confirm_staged_attack' }).ok).toBe(true);

    const rw = session.state.abilityRuntime!.responseWindows[0];
    if (rw) {
      const resp = session.dispatchPlayerAction(p1.id, {
        type: 'resolve_response',
        windowId: rw.id,
        cardInstanceId: s3.instanceId,
        abilityId: 'sc-ryouma-3.double-agility',
      });
      expect(resp.ok, JSON.stringify(resp.rejection)).toBe(true);
    }

    const pd = session.state.abilityRuntime!.pendingDecision!;
    expect(pd).toBeDefined();
    expect(pd.target.id).toBe('ryouma_matched_batch_extra');
    expect(pd.candidates).toContain(extraMag.instanceId);
    expect(pd.candidates).not.toContain(extraStr.instanceId);

    // Reject illegal non-matching candidate
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: pd.id,
      selectedIds: [extraStr.instanceId],
    }).ok).toBe(false);
    // Accept legal matching 魔术 candidate -> actually plays into attack_area
    const good = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: pd.id,
      selectedIds: [extraMag.instanceId],
    });
    expect(good.ok, JSON.stringify(good.rejection)).toBe(true);
    expect(session.state.cards.find(c => c.instanceId === extraMag.instanceId)?.zone).toBe('attack_area');
    expect(session.state.abilityRuntime!.cardState[extraMag.instanceId]?.active).toBe(true);
  });
});
