import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const oriS1Id = 'servant.orion.skill.sc-orion-1';
const oriS2Id = 'servant.orion.skill.sc-orion-2';

function makeOrionArchive() {
  const common = {
    cost: [],
    creates: [],
    lifecycle: {},
    responseWindow: {},
    limit: {},
    visibility: {},
    execution: { mode: 'automatic' },
  };
  return {
    schemaVersion: 'fd-card-authoring-v1',
    id: 'servant.orion.s1s2.fixture',
    name: 'Orion S1 Post-Activation Basic Power + Same-Attr Bonus & S2 Residual Luck Until Loss Fixture',
    class: 'Archer',
    cards: [
      {
        id: oriS1Id,
        name: '触及月亮的猎人',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.orion' },
        printedText: '被动/行动阶段：花费4点魔力并随机弃置一张手牌，你发动此效果后打出的基础攻击+2威力。同时，若你在常规打牌时打出了至少两张具有相同属性的攻击，+3合计威力。',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${oriS1Id}.moon-hunter`,
            sourceEligibility: { kind: 'native_skill_or_active' },
            kind: 'phase_action',
            printedClause: '你发动此效果后打出的基础攻击+2威力。同时，若你在常规打牌时打出了至少两张具有相同属性的攻击，+3合计威力。',
            activation: { phase: 'action', opens: 'controller_action_window' },
            conditions: [],
            targets: [],
            effects: [
              {
                type: 'grant_post_activation_basic_power_and_same_attr_bonus',
                basicPowerBonus: 2,
                sameAttributeTotalPowerBonus: 3,
                minSameAttributeAttacks: 2,
              },
            ],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: oriS2Id,
        name: '海〔月〕神的祝福',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.orion' },
        printedText: '无偿之爱-行动阶段：从你的手牌或牌库将1张【幸运】基础牌加入攻击并令其获得“残留”和“唯一：战斗结束后，若你战败或【败北】，关闭此牌。”直至被关闭。你可以额外花费4点魔力再使用一次此效果。',
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 2, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${oriS2Id}.unconditional-love`,
            kind: 'phase_action',
            printedClause: '从你的手牌或牌库将1张【幸运】基础牌加入攻击并令其获得残留直至战败关闭；可额外花费4魔力再使用一次。',
            activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
            conditions: [],
            targets: [
              {
                id: 'luck_basic',
                type: 'card_instance',
                scope: { zone: ['hand', 'deck'], owner: 'controller', controller: 'self' },
                constraints: [],
                count: { min: 1, max: 1 },
              },
            ],
            effects: [
              {
                type: 'add_attribute_basic_from_hand_or_deck_as_residual_until_loss',
                target: 'luck_basic',
                attribute: '幸运',
                extraUseManaCost: 4,
              },
            ],
            ruleModifiers: [],
          },
        ],
      },
      {
        id: 'fixture.basic.str.p4',
        name: '力量基础4',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '力量', attributes: ['力量'], cost: 0, basePower: 4 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: 'fixture.basic.luck',
        name: '幸运基础',
        cardType: 'basic_attack',
        cardFace: { typeLabel: '幸运', attributes: ['幸运'], cost: 0, basePower: 1 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
    ],
  };
}

function setup() {
  const session = rules.createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants,
    restorePackKind: 'trusted_authoring_fixture',
    seed: 20261127,
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2', 'p3'],
  });
  const state = session.state;
  const loaded = rules.loadAuthoringJson(makeOrionArchive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;
  const prevRev = state.abilityRuntime!.revision;
  state.players.forEach((p, idx) => {
    p.locationId = idx < 2 ? 'miyama_town' : 'shinto';
    p.mana = 6;
    p.vp = 3;
  });
  state.players[0]!.servantCardId = 'servant.orion';
  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, {
    ...basePack,
    cards: {
      ...basePack.cards,
      ...loaded.cards,
      [oriS1Id]: {
        ...basePack.cards[oriS1Id],
        ...loaded.cards[oriS1Id],
        initialZone: 'skill' as const,
        ownerId: 'servant.orion',
      },
    },
  });
  state.abilityRuntime!.revision = prevRev;
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
  return { session, state };
}

describe('A-ORI-S1-S2: Orion S1 post-activation basic power & same-attribute bonus + S2 residual Luck until battle loss', () => {
  it('S1 boosts only basic attacks played AFTER activation (+2) and grants +3 battle.totalPower on regular play of >=2 same-attribute attacks (survives restore)', () => {
    const { session, state } = setup();
    state.cards = [
      { instanceId: 'p1-servant.orion.skill.sc-orion-1', definitionId: oriS1Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'public' } },
      { instanceId: 'c-pre-basic', definitionId: 'fixture.basic.str.p4', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-post-1', definitionId: 'fixture.basic.str.p4', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'c-post-2', definitionId: 'fixture.basic.str.p4', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    state.abilityRuntime!.cardState['p1-servant.orion.skill.sc-orion-1'] = { active: false, faceDown: false, playedRound: 0 };
    state.abilityRuntime!.cardState['c-pre-basic'] = { active: true, faceDown: false, playedRound: 1, playedAtSequence: 0, revealedByFaceUpPlay: true };
    state.abilityRuntime!.cardState['c-post-1'] = { active: false, faceDown: false, playedRound: 0 };
    state.abilityRuntime!.cardState['c-post-2'] = { active: false, faceDown: false, playedRound: 0 };

    // Activate Orion S1 first
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'p1-servant.orion.skill.sc-orion-1', abilityId: `${oriS1Id}.moon-hunter` }).ok).toBe(true);
    // Pre-activation basic attack gets NO +2 bonus
    expect(rules.calculateCardPower(state, 'c-pre-basic').value).toBe(4);

    // Regular play of 2 same-attribute basic attacks AFTER activation
    expect(session.dispatchPlayerAction('p1', { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'c-post-1' }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: 'c-post-2' }).ok).toBe(true);
    const commit = session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' });
    expect(commit.ok, JSON.stringify(commit.rejection)).toBe(true);

    // Pre-activation still 4; post-activation each 4 + 2 = 6; +3 battle.totalPower live!
    expect(rules.calculateCardPower(state, 'c-pre-basic').value).toBe(4);
    expect(rules.calculateCardPower(state, 'c-post-1').value).toBe(6);
    expect(rules.calculateCardPower(state, 'c-post-2').value).toBe(6);
    expect(rules.liveOngoing(state).filter(o => o.ruleModifiers.some(m => m.definition.rule === 'battle.totalPower' && m.definition.value === 3))).toHaveLength(1);

    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    expect(rules.calculateCardPower(restored.state, 'c-post-1').value).toBe(6);
    expect(rules.liveOngoing(restored.state).filter(o => o.ruleModifiers.some(m => m.definition.rule === 'battle.totalPower' && m.definition.value === 3))).toHaveLength(1);
  });

  it('S2 adds real production basic.luck from hand/deck as residual until battle loss, survives round-end cleanup & restore, allows 2nd use for 4 mana, and closes on battle loss', () => {
    const { session, state } = setup();
    expect(state.abilityRuntime!.pack.cards['basic.luck']).toBeDefined();
    state.cards = [
      { instanceId: 'c-ori-s2', definitionId: oriS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
      { instanceId: 'c-luck-hand', definitionId: 'basic.luck', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'c-luck-deck', definitionId: 'basic.luck', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'deck', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'c-str-hand', definitionId: 'fixture.basic.str.p4', ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'hand', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    state.abilityRuntime!.cardState['c-ori-s2'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    state.abilityRuntime!.cardState['c-luck-hand'] = { active: false, faceDown: false, playedRound: 0 };
    state.abilityRuntime!.cardState['c-luck-deck'] = { active: false, faceDown: false, playedRound: 0 };
    state.abilityRuntime!.cardState['c-str-hand'] = { active: false, faceDown: false, playedRound: 0 };

    // 1st use (free): candidates are ONLY real basic.luck cards (hand + deck), excluding str
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-ori-s2', abilityId: `${oriS2Id}.unconditional-love` }).ok).toBe(true);
    const d1 = state.abilityRuntime!.pendingDecision!;
    expect(d1.candidates.sort()).toEqual(['c-luck-deck', 'c-luck-hand']);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d1.id, selectedIds: ['c-luck-hand'] }).ok).toBe(true);
    expect(state.players[0]!.mana).toBe(6); // 1st use free
    expect(state.cards.find(c => c.instanceId === 'c-luck-hand')!.zone).toBe('attack_area');
    expect(state.abilityRuntime!.cardState['c-luck-hand']!.residualUntilBattleLoss).toBe(true);

    // 2nd use (costs 4 mana): adds c-luck-deck
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-ori-s2', abilityId: `${oriS2Id}.unconditional-love` }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['c-luck-deck'] }).ok).toBe(true);
    expect(state.players[0]!.mana).toBe(2); // paid 4 mana
    expect(state.abilityRuntime!.cardState['c-luck-deck']!.residualUntilBattleLoss).toBe(true);

    // 3rd use blocked
    expect(session.dispatchPlayerAction('p1', { type: 'activate_ability', cardInstanceId: 'c-ori-s2', abilityId: `${oriS2Id}.unconditional-love` }).ok).toBe(false);

    // Restore roundtrip preserves residualUntilBattleLoss
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    expect(restored.state.abilityRuntime!.cardState['c-luck-hand']!.residualUntilBattleLoss).toBe(true);

    // Round-end cleanup keeps both active residual basic.luck cards in attack_area while Orion has not lost
    (restored as unknown as { discardRoundAttackAreaCards(): void }).discardRoundAttackAreaCards();
    expect(restored.state.cards.find(c => c.instanceId === 'c-luck-hand')!.zone).toBe('attack_area');
    expect(restored.state.abilityRuntime!.cardState['c-luck-hand']!.active).toBe(true);
    expect(restored.state.cards.find(c => c.instanceId === 'c-luck-deck')!.zone).toBe('attack_area');
    expect(restored.state.abilityRuntime!.cardState['c-luck-deck']!.active).toBe(true);

    // Battle loss (even if defeat effects suppressed so loserIds is empty) closes only the earliest residual Luck card
    const loss: Parameters<typeof rules.processAbilityEvent>[1] = {
      id: 'battle-loss:1:p1',
      type: 'after_battle_result_determined',
      battleResult: {
        id: 'br-ori',
        round: 1,
        battlefieldId: 'miyama_town',
        participants: [
          { playerId: 'p1', basePower: 2, environmentalPower: 0, totalPower: 2 },
          { playerId: 'p2', basePower: 8, environmentalPower: 0, totalPower: 8 },
        ],
        winners: ['p2'],
        loserIds: [],
        victoryPointsAwarded: { p2: 2 },
      },
    };
    rules.processAbilityEvent(restored.state, loss);
    expect(restored.state.abilityRuntime!.cardState['c-luck-hand']!.active).toBe(false);
    expect(restored.state.abilityRuntime!.cardState['c-luck-hand']!.residualUntilBattleLoss).toBeUndefined();
    expect(restored.state.abilityRuntime!.cardState['c-luck-deck']!.active).toBe(true);
    rules.processAbilityEvent(restored.state, loss);
    expect(restored.state.abilityRuntime!.cardState['c-luck-deck']!.active).toBe(true);
    // The separate signed seven-seat regression exercises the actual next round's loss.
  });

  it('rejects malformed Orion S1/S2 effects in loader', () => {
    const bad1 = makeOrionArchive();
    (bad1.cards[0]!.abilities[0]!.effects[0] as Record<string, unknown>).basicPowerBonus = 0;
    expect(rules.loadAuthoringJson(bad1).report.length).toBeGreaterThan(0);

    const bad2 = makeOrionArchive();
    (bad2.cards[1]!.abilities[0]!.effects[0] as Record<string, unknown>).attribute = '';
    expect(rules.loadAuthoringJson(bad2).report.length).toBeGreaterThan(0);
  });

  it.each([true, false])(
    'formal Orion second Luck use closes only earliest grant per battle loss, projects residual to all views, and survives restore + round boundary (Chalice=%s)',
    async (cup) => {
      const { createMatchSession, restoreMatchSession } = await import('../../src/match-session');
      const { hasSakuraCorruptedChalice } = await import('../../src/ability/sakura-master');
      const SAKURA = 'master.sakura';
      const CORRUPTED_GRAIL = SAKURA + '.skill.s4';
      const masterRoster = [SAKURA, 'master.kayneth', 'master.bazett', 'master.kiritsugu', 'master.shinji', 'master.gatou', 'master.irisviel'];
      const servantRoster = ['servant.orion', 'servant.sasaki', 'servant.drake', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe'];
      const seats = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
      const authentication = { persistenceSecret: 'official-orion-regression', persistenceScope: 'official-orion-regression' };
      let room = createMatchSession({ ...authentication, seed: 72, preserveRosterOrder: true, humanPlayerIds: seats, startingMasterIds: masterRoster, startingServantIds: servantRoster });
      for (let i = 0; i < 40; i++) {
        const { pendingDecision: d, responseWindows: [w] } = room.state.abilityRuntime!;
        if (!d && !w) break;
        const result = d
          ? room.dispatchPlayerCommand(d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) })
          : room.dispatchPlayerCommand(w!.controllerId, { type: 'decline_this_window', windowId: w!.id });
        expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
      }
      const s = room.state;
      s.round.activePhase = 'cleanup';
      s.round.roundNumber = 8;
      for (const p of s.players) p.vp = p.id === 'p1' ? 1 : 5;
      rules.advanceAbilityPhase(s, 'round_end', 8);
      expect(hasSakuraCorruptedChalice(s, 'p1')).toBe(true);
      const r = s.abilityRuntime!;

      r.cardState['p1-' + CORRUPTED_GRAIL]!.active = cup;
      s.players.find(p => p.id === 'p1')!.mana = cup ? 0 : 4;
      s.players.find(p => p.id === 'p1')!.locationId = 'miyama_town';
      s.round.activePhase = 'action';
      s.round.prioritySeat = 1;
      s.eventPlacements = [];
      s.currentSituationModifiers = [];
      s.modeState = { ...s.modeState, cardPlayForbids: [], closedLocations: [], terrainAssignments: {}, actionTurns: { version: 1, round: 8, byPlayer: { p1: { movement: 'skipped', regularPlay: 'complete' } } } };

      const source = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === 'servant.orion.skill.sc-orion-2')!;
      source.zone = 'attack_area';
      source.visibility = { scope: 'public' };
      r.cardState[source.instanceId] = { active: true, faceDown: false, playedRound: 8, revealedByFaceUpPlay: true };
      const cards = s.cards.filter(c => c.ownerPlayerId === 'p1' && ['hand', 'deck'].includes(c.zone) && r.pack.cards[c.definitionId]?.cardType === 'basic_attack').slice(0, 2);
      expect(cards).toHaveLength(2);
      for (const [i, c] of cards.entries()) {
        c.definitionId = i === 0 ? 'basic.luck' : 'card.luck';
        c.zone = 'hand';
        c.visibility = { scope: 'owner_only', ownerPlayerId: 'p1' };
      }
      const action = { type: 'activate_ability' as const, cardInstanceId: source.instanceId, abilityId: source.definitionId + '.unconditional-love' };
      if (cup) cards.reverse();
      for (const c of cards) {
        expect(room.getPlayerView('p1').legalActions).toContainEqual(expect.objectContaining(action));
        const open = room.dispatchPlayerAction('p1', action);
        expect(open.ok, JSON.stringify(open.rejection)).toBe(true);
        const d = room.state.abilityRuntime!.pendingDecision!;
        expect(d?.candidates).toContain(c.instanceId);
        const result = room.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: d.id, selectedIds: [c.instanceId] });
        expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
        expect(room.state.cards.find(x => x.instanceId === c.instanceId)?.zone).toBe('attack_area');
      }
      expect(room.state.players.find(p => p.id === 'p1')?.mana).toBe(0);
      for (const c of cards) {
        for (const viewer of ['p1', 'p2', 'spectator']) {
          expect(room.getPlayerView(viewer).cards.find(x => x.instanceId === c.instanceId)?.residual).toMatchObject({
            isResidual: true,
            cleanupPolicy: 'remain_active',
            bindingTarget: { kind: 'player', playerId: 'p1' },
          });
        }
      }
      expect(room.state.abilityRuntime!.manaSpentThisRound?.p1 ?? 0).toBe(cup ? 0 : 4);
      if (cup) room = restoreMatchSession(room.serializeSession(), authentication);

      for (const p of room.state.players) p.locationId = ['p1', 'p2'].includes(p.id) ? 'miyama_town' : 'magic_workshop';
      room.state.players.find(p => p.id === 'p1')!.vp = 30;
      const live = room.state.abilityRuntime!;
      for (const c of room.state.cards.filter(c => c.ownerPlayerId === 'p2' && live.pack.cards[c.definitionId]?.cardType === 'basic_attack')) {
        c.zone = 'attack_area';
        c.visibility = { scope: 'public' };
        live.cardState[c.instanceId] = { active: true, faceDown: false, playedRound: 8 };
      }
      room.state.round.activePhase = 'battle';
      room.state.round.prioritySeat = 1;
      (room as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
      expect(room.battleHistory.find(b => b.battlefieldId === 'miyama_town')?.winnerPlayerIds).toContain('p2');
      expect(cards.map(c => room.state.cards.find(x => x.instanceId === c.instanceId)?.zone)).toEqual(['discard', 'attack_area']);

      const restored = restoreMatchSession(room.serializeSession(), authentication);
      const remaining = cards[1]!.instanceId;
      expect(restored.state.abilityRuntime!.cardState[remaining]?.residualUntilBattleLoss).toBe(true);
      const native = restored as unknown as { resolveBattlePhase(): void; finishBattleRound(): void; startRound(round: number, state: typeof s, startingSeat: number): void };
      native.finishBattleRound();
      native.startRound(9, restored.state, 1);
      expect(restored.state.cards.find(c => c.instanceId === remaining)?.zone).toBe('attack_area');

      for (const p of restored.state.players) p.locationId = ['p1', 'p2'].includes(p.id) ? 'miyama_town' : 'magic_workshop';
      const later = restored.state.abilityRuntime!;
      for (const c of restored.state.cards.filter(c => c.ownerPlayerId === 'p2' && later.pack.cards[c.definitionId]?.cardType === 'basic_attack')) {
        c.zone = 'attack_area';
        c.visibility = { scope: 'public' };
        later.cardState[c.instanceId] = { active: true, faceDown: false, playedRound: 9 };
      }
      restored.state.round.activePhase = 'battle';
      restored.state.round.prioritySeat = 1;
      native.resolveBattlePhase();
      expect(restored.state.cards.find(c => c.instanceId === remaining)?.zone).toBe('discard');
    },
  );
});
