import { describe, expect, it } from 'vitest';
import {
  createMatchSession,
  getLegalActions,
  initializeAbilityRuntime,
  loadAuthoringJson,
  playAbilityCardBatch,
  restoreMatchSession,
} from '../../src/index';

const sasakiS1Id = 'servant.sasaki.skill.sc-sasaki-1';

function makeSasakiArchive() {
  return {
    schemaVersion: 'fd-card-authoring-v1',
    id: 'fixture.sasaki-s1',
    cards: [
      {
        id: sasakiS1Id,
        name: '一之太刀',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.sasaki' },
        cardFace: { cost: 5, basePower: 7, attributes: ['迅捷'] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        abilities: [
          {
            id: 'sc-sasaki-1.combat-exchange',
            kind: 'phase_action',
            printedClause: '战斗阶段：关闭此牌，然后从手牌打出一张力量基础攻击。若如此，获得2点魔力且关闭一名交战玩家至多一张基础攻击。',
            activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
            targets: [
              {
                id: 'hand_strength_basic',
                type: 'card_instance',
                scope: { owner: 'controller', zone: 'hand' },
                constraints: [
                  { type: 'not', condition: { type: 'not_card_type', cardType: 'basic_attack' } },
                  { type: 'has_attribute', attribute: '力量' },
                ],
                count: { min: 1, max: 1 },
              },
              {
                id: 'engaged_basic',
                type: 'card_instance',
                scope: { controller: 'engaged_opponents_same_battlefield', owner: 'any', zone: 'attack_area' },
                constraints: [
                  { type: 'not', condition: { type: 'not_card_type', cardType: 'basic_attack' } },
                ],
                count: { min: 0, max: 1 },
              },
            ],
            effects: [
              { type: 'close_source_card' },
              { type: 'play_selected_cards', target: 'hand_strength_basic' },
              { type: 'adjust_mana', owner: 'controller', amount: 2 },
              { type: 'close_cards', target: 'engaged_basic' },
            ],
            execution: { mode: 'automatic' },
          },
        ],
      },
      {
        id: 'basic.strength.cost2',
        name: '力量攻击',
        cardType: 'basic_attack',
        cardFace: { cost: 2, basePower: 4, attributes: ['力量'] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        abilities: [],
      },
      {
        id: 'basic.agility.cost1',
        name: '迅捷攻击',
        cardType: 'basic_attack',
        cardFace: { cost: 1, basePower: 3, attributes: ['迅捷'] },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        abilities: [],
      },
    ],
  };
}

function setup(p2Location: 'miyama_town' | 'shinto' = 'miyama_town') {
  const session = createMatchSession({ restorePackKind: 'trusted_authoring_fixture', seed: 20261125, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], preserveRosterOrder: true, startingMasterIds: ['master.shirou-meal','master.tokiomi','master.ryuunosuke','master.sion','master.roche','master.fujino','master.caules-yggdmillennia'], startingServantIds: ['servant.billy','servant.hassanhf','servant.benkei','servant.euryale','servant.nero','servant.enkidu','servant.vlad'] });
  const state = session.state;
  const loaded = loadAuthoringJson(makeSasakiArchive());
  expect(loaded.report).toEqual([]);
  const pack = state.abilityRuntime!.pack;
  state.players[0]!.mana = 10;
  state.players[0]!.locationId = 'miyama_town';
  state.players[1]!.mana = 10;
  state.players[1]!.locationId = p2Location;
  state.cards = [
    { instanceId: 'sasaki-s1', definitionId: sasakiS1Id, zone: 'skill', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'p1-str', definitionId: 'basic.strength.cost2', zone: 'hand', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'p1-agi', definitionId: 'basic.agility.cost1', zone: 'hand', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    { instanceId: 'p2-basic', definitionId: 'basic.agility.cost1', zone: 'hand', ownerPlayerId: 'p2', controllerPlayerId: 'p2', visibility: { scope: 'owner_only', ownerPlayerId: 'p2' } },
  ];
  delete state.abilityRuntime;
  initializeAbilityRuntime(state, { ...pack, cards: { ...pack.cards, ...loaded.cards } });
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
  state.modeState = {};
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  // Play sasaki-s1 (cost 5 -> p1 mana = 5) and p2-basic (cost 1 -> p2 mana = 9) in action phase
  playAbilityCardBatch(state, 'p1', [{ cardInstanceId: 'sasaki-s1' }]);
  state.round.prioritySeat = 2;
  playAbilityCardBatch(state, 'p2', [{ cardInstanceId: 'p2-basic' }]);
  // Enter battle phase on p1's turn
  state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
  return { session, state };
}

describe('Sasaki S1 (SASAKI-S1-COMBAT): close source -> play Strength basic -> +2 mana & optional close opponent basic', () => {
  it('closes source, plays chosen hand Strength basic (paying cost), grants +2 mana, and closes engaged opponent basic', () => {
    const { session, state } = setup('miyama_town');
    const manaBefore = state.players[0]!.mana; // 5

    const act = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'sasaki-s1',
      abilityId: 'sc-sasaki-1.combat-exchange',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    expect(state.abilityRuntime!.pendingDecision?.target.id).toBe('hand_strength_basic');
    expect(state.abilityRuntime!.pendingDecision?.candidates).toEqual(['p1-str']);

    // Choose hand Strength basic attack (cost 2)
    const choosePlay = session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: state.abilityRuntime!.pendingDecision!.id,
      selectedIds: ['p1-str'],
    });
    expect(choosePlay.ok, JSON.stringify(choosePlay.rejection)).toBe(true);
    // Source is closed, p1-str is played into attack_area, +2 mana granted (5 - 2 + 2 = 5)
    expect(state.abilityRuntime!.cardState['sasaki-s1']?.active).toBe(false);
    expect(state.cards.find(c => c.instanceId === 'p1-str')?.zone).toBe('attack_area');
    expect(state.players[0]!.mana).toBe(manaBefore - 2 + 2);

    // Optional close choice for engaged opponent basic attack
    expect(state.abilityRuntime!.pendingDecision?.target.id).toBe('engaged_basic');
    expect(state.abilityRuntime!.pendingDecision?.candidates).toEqual(['p2-basic']);
    const closeId = state.abilityRuntime!.pendingDecision!.id;
    const chooseClose = session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: closeId,
      selectedIds: ['p2-basic'],
    });
    expect(chooseClose.ok, JSON.stringify(chooseClose.rejection)).toBe(true);
    expect(state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(state.abilityRuntime!.cardState['p2-basic']?.active).toBe(false);

    // Duplicate confirm rejected
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: closeId, selectedIds: ['p2-basic'] }).ok).toBe(false);
  });

  it('keeps played Strength basic and +2 mana when declining optional close or when no engaged opponent exists', () => {
    const { session, state } = setup('shinto'); // p2 is at shinto, not engaged with p1 at miyama_town
    const act = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'sasaki-s1',
      abilityId: 'sc-sasaki-1.combat-exchange',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const choosePlay = session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: state.abilityRuntime!.pendingDecision!.id,
      selectedIds: ['p1-str'],
    });
    expect(choosePlay.ok, JSON.stringify(choosePlay.rejection)).toBe(true);
    if (state.abilityRuntime!.pendingDecision) {
      expect(state.abilityRuntime!.pendingDecision.candidates).toEqual([]);
      expect(session.dispatchPlayerAction('p1', {
        type: 'choose_target',
        decisionId: state.abilityRuntime!.pendingDecision.id,
        selectedIds: [],
      }).ok).toBe(true);
    }
    expect(state.abilityRuntime!.cardState['sasaki-s1']?.active).toBe(false);
    expect(state.cards.find(c => c.instanceId === 'p1-str')?.zone).toBe('attack_area');
    expect(state.players[0]!.mana).toBe(5); // 5 - 2 + 2
    expect(state.abilityRuntime!.cardState['p2-basic']?.active).toBe(true);
  });

  it('rejects atomically without closing source or granting mana when no legal Strength basic attack exists in hand', () => {
    const { session, state } = setup('miyama_town');
    // Remove p1-str from hand (only Agility basic remains)
    state.cards.find(c => c.instanceId === 'p1-str')!.zone = 'discard';
    const before = structuredClone(state);
    const act = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'sasaki-s1',
      abilityId: 'sc-sasaki-1.combat-exchange',
    });
    expect(act.ok).toBe(false);
    expect(state).toEqual(before);
    expect(state.abilityRuntime!.cardState['sasaki-s1']?.active).toBe(true);
  });

  it('preserves pending close decision across restoreMatchSession', () => {
    const { session, state } = setup('miyama_town');
    expect(session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'sasaki-s1',
      abilityId: 'sc-sasaki-1.combat-exchange',
    }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: state.abilityRuntime!.pendingDecision!.id,
      selectedIds: ['p1-str'],
    }).ok).toBe(true);
    expect(state.abilityRuntime!.pendingDecision?.target.id).toBe('engaged_basic');

    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    expect(restored.state.abilityRuntime!.pendingDecision?.target.id).toBe('engaged_basic');
    const resClose = restored.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: restored.state.abilityRuntime!.pendingDecision!.id,
      selectedIds: ['p2-basic'],
    });
    expect(resClose.ok, JSON.stringify(resClose.rejection)).toBe(true);
    expect(restored.state.abilityRuntime!.cardState['p2-basic']?.active).toBe(false);
  });

  it('allows explicitly declining optional close when an engaged opponent basic is available', () => {
    const { session, state } = setup('miyama_town');
    expect(session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'sasaki-s1',
      abilityId: 'sc-sasaki-1.combat-exchange',
    }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: state.abilityRuntime!.pendingDecision!.id,
      selectedIds: ['p1-str'],
    }).ok).toBe(true);
    expect(state.abilityRuntime!.pendingDecision?.candidates).toEqual(['p2-basic']);
    const decline = session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [],
    });
    expect(decline.ok, JSON.stringify(decline.rejection)).toBe(true);
    expect(state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(state.abilityRuntime!.cardState['p2-basic']?.active).toBe(true);
    expect(state.cards.find(c => c.instanceId === 'p1-str')?.zone).toBe('attack_area');
    expect(state.players[0]!.mana).toBe(5);
  });

  it('rejects activation atomically without closing source, soft-locking, or granting mana when Strength basic is unaffordable (B1/F1)', () => {
    const { session, state } = setup('miyama_town');
    state.players[0]!.mana = 1; // p1-str costs 2
    expect(getLegalActions(state, 'p1').some(a => a.type === 'activate_ability' && a.abilityId === 'sc-sasaki-1.combat-exchange')).toBe(false);
    const before = structuredClone(state);
    const failAct = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'sasaki-s1',
      abilityId: 'sc-sasaki-1.combat-exchange',
    });
    expect(failAct.ok).toBe(false);
    expect(state).toEqual(before);
    expect(state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(state.abilityRuntime!.cardState['sasaki-s1']?.active).toBe(true);
    expect(state.players[0]!.mana).toBe(1);
    expect(state.cards.find(c => c.instanceId === 'p1-str')?.zone).toBe('hand');
    expect(state.abilityRuntime!.cardState['p2-basic']?.active).toBe(true);
  });

  it('excludes opponent basic attacks protected from opponent effects', () => {
    const { session, state } = setup('miyama_town');
    state.abilityRuntime!.ongoingEffects.push({
      id: 'p2-protection',
      sourceCardId: 'p2-basic',
      abilityId: 'fixture.protect',
      controllerId: 'p2',
      starts: 'immediate',
      duration: 'this_round',
      startRound: 1,
      expiresAtRound: 2,
      cleanup: 'expire_after_duration',
      ruleModifiers: [{
        sourceCardId: 'p2-basic',
        controllerId: 'p2',
        definition: { rule: 'opponent_ability_effects', operation: 'ignore', scope: { subject: 'controller' } },
      }],
      publicZones: [],
    });
    expect(session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'sasaki-s1',
      abilityId: 'sc-sasaki-1.combat-exchange',
    }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', {
      type: 'choose_target',
      decisionId: state.abilityRuntime!.pendingDecision!.id,
      selectedIds: ['p1-str'],
    }).ok).toBe(true);
    expect(state.abilityRuntime!.pendingDecision?.candidates).toEqual([]);
    expect(state.abilityRuntime!.cardState['p2-basic']?.active).toBe(true);
  });
});
