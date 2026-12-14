import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const davS2Id = 'servant.davinci.skill.sc-davinci-2';
const monaLisaId = 'servant.davinci.skill.sc-davinci-9';
const shopItemIds = [
  'servant.davinci.skill.sc-davinci-4',
  'servant.davinci.skill.sc-davinci-5',
  'servant.davinci.skill.sc-davinci-6',
  'servant.davinci.skill.sc-davinci-7',
  'servant.davinci.skill.sc-davinci-8',
  monaLisaId,
  'servant.davinci.skill.sc-davinci-10',
  'servant.davinci.skill.sc-davinci-11',
  'servant.davinci.skill.sc-davinci-12',
  'servant.davinci.skill.sc-davinci-13',
  'servant.davinci.skill.sc-davinci-14',
  'servant.davinci.skill.sc-davinci-15',
  'servant.davinci.skill.sc-davinci-16',
];

function makeShopArchive() {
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
    id: 'servant.davinci.shop.fixture',
    name: 'Da Vinci S2 Shop Deck & Auction Fixture',
    class: 'Caster',
    cards: [
      {
        id: davS2Id,
        name: '达·芬奇工房',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.davinci' },
        printedText: '残留：每当你部署于魔术工房时，抽3张【商店货品】，选取并展示其中一张，弃置剩余两张。按照回合顺序，其他玩家可以选择支付给你2战果以获得该牌。如果没人这样做，你获得之。',
        cardFace: { typeLabel: '魔术', attributes: ['魔术'], cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: `${davS2Id}.shop-auction`,
            kind: 'forced_trigger',
            printedClause: '每当你部署于魔术工房时，抽3张【商店货品】，选取并展示其中一张，弃置剩余两张。按照回合顺序，其他玩家可以选择支付给你2战果以获得该牌。如果没人这样做，你获得之。',
            activation: { trigger: 'after_player_deployed_to_location', requiresSourceState: 'active' },
            conditions: [{ type: 'controller_at_location_kind', locationKind: 'magic_workshop' }],
            targets: [],
            effects: [
              {
                type: 'start_shop_auction',
                shopDeckCardIds: shopItemIds,
                drawCount: 3,
                buyoutVpCost: 2,
                instantWinCardId: monaLisaId,
                awardZone: 'skill',
              },
            ],
            ruleModifiers: [],
          },
        ],
      },
      ...shopItemIds.map((id, idx) => ({
        id,
        name: `商店货品-${idx + 1}`,
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.davinci' },
        printedText: `商店货品 ${id}`,
        cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: 0 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      })),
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
  const loaded = rules.loadAuthoringJson(makeShopArchive());
  expect(loaded.report).toEqual([]);
  const basePack = state.abilityRuntime!.pack;
  state.players.forEach((p, idx) => {
    p.locationId = idx === 0 ? 'magic_workshop' : 'miyama_town';
    p.mana = 6;
    p.vp = idx === 1 ? 3 : idx === 2 ? 2 : 0; // p1:0, p2:3, p3:2, p4..p7:0
  });
  delete state.abilityRuntime;
  rules.initializeAbilityRuntime(state, { ...basePack, cards: { ...basePack.cards, ...loaded.cards } });
  state.round = { roundNumber: 1, activePhase: 'advance', prioritySeat: 1 };
  state.cards = [
    { instanceId: 'c-dav-s2', definitionId: davS2Id, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } },
  ];
  state.abilityRuntime!.cardState['c-dav-s2'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
  return { session, state };
}

describe('A-DAV-S2-SHOP: Da Vinci S2 independent shop deck & turn-order VP buyout auction', () => {
  it('draws 3 shop items, controller picks 1 & discards 2, bidders in seat order may pay 2 VP to win (with mid-auction restore)', () => {
    const { session, state } = setup();
    rules.processAbilityEvent(state, {
      id: 'deploy:1:p1:magic_workshop',
      type: 'after_player_deployed_to_location',
      playerId: 'p1',
      locationId: 'magic_workshop',
    });

    // Stage 1: controller picks 1 of 3 drawn items
    const pick = state.abilityRuntime!.pendingDecision!;
    expect(pick.interaction?.kind).toBe('shop_auction_pick_v1');
    expect(pick.controllerId).toBe('p1');
    expect(pick.candidates.length).toBe(3);
    const chosenId = pick.candidates[0]!;
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: pick.id, selectedIds: [chosenId] }).ok).toBe(true);

    // 2 unselected items discarded into shop deck discard pile; 10 remain in shop deck
    expect(state.abilityRuntime!.shopDecks?.['p1']?.discard.length).toBe(2);
    expect(state.abilityRuntime!.shopDecks?.['p1']?.deck.length).toBe(10);

    // Stage 3: bidder turn starts with p2 (vp 3 >= 2); restore mid-auction before p2 decides
    const restored = rules.restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), { restorePackKind: 'trusted_authoring_fixture' });
    const bidP2 = restored.state.abilityRuntime!.pendingDecision!;
    expect(bidP2.interaction?.kind).toBe('shop_auction_bid_v1');
    expect(bidP2.controllerId).toBe('p2');
    // p2 passes -> p3 (vp 2 >= 2) gets turn and buys
    expect(restored.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: bidP2.id, selectedIds: ['pass'] }).ok).toBe(true);
    const bidP3 = restored.state.abilityRuntime!.pendingDecision!;
    expect(bidP3.controllerId).toBe('p3');
    expect(restored.dispatchPlayerAction('p3', { type: 'choose_target', decisionId: bidP3.id, selectedIds: ['buy'] }).ok).toBe(true);

    expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(restored.state.abilityRuntime!.pendingShopAuction).toBeUndefined();
    expect(restored.state.players[0]!.vp).toBe(2); // p1 received 2 VP
    expect(restored.state.players[2]!.vp).toBe(0); // p3 paid 2 VP
    const wonCard = restored.state.cards.find(c => c.definitionId === chosenId && c.ownerPlayerId === 'p3');
    expect(wonCard?.zone).toBe('skill');
  });

  it('awards item to controller when all eligible bidders pass', () => {
    const { session, state } = setup();
    rules.processAbilityEvent(state, {
      id: 'deploy:1:p1:magic_workshop',
      type: 'after_player_deployed_to_location',
      playerId: 'p1',
      locationId: 'magic_workshop',
    });
    const pick = state.abilityRuntime!.pendingDecision!;
    const chosenId = pick.candidates[1]!;
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: pick.id, selectedIds: [chosenId] }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['pass'] }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p3', { type: 'choose_target', decisionId: state.abilityRuntime!.pendingDecision!.id, selectedIds: ['pass'] }).ok).toBe(true);

    expect(state.abilityRuntime!.pendingShopAuction).toBeUndefined();
    expect(state.players[0]!.vp).toBe(0);
    const wonCard = state.cards.find(c => c.definitionId === chosenId && c.ownerPlayerId === 'p1');
    expect(wonCard?.zone).toBe('skill');
  });

  it('Mona Lisa instant-win removes sc-davinci-9 and awards item immediately without VP cost', () => {
    const { session, state } = setup();
    state.cards.push({
      instanceId: 'c-mona',
      definitionId: monaLisaId,
      ownerPlayerId: 'p2',
      controllerPlayerId: 'p2',
      zone: 'skill',
      visibility: { scope: 'public' },
    });
    state.abilityRuntime!.cardState['c-mona'] = { active: false, faceDown: false, playedRound: 0 };

    rules.processAbilityEvent(state, {
      id: 'deploy:1:p1:magic_workshop',
      type: 'after_player_deployed_to_location',
      playerId: 'p1',
      locationId: 'magic_workshop',
    });
    const pick = state.abilityRuntime!.pendingDecision!;
    const chosenId = pick.candidates[0]!;
    expect(session.dispatchPlayerAction('p1', { type: 'choose_target', decisionId: pick.id, selectedIds: [chosenId] }).ok).toBe(true);

    const iw = state.abilityRuntime!.pendingDecision!;
    expect(iw.interaction?.kind).toBe('shop_auction_instant_win_v1');
    expect(iw.controllerId).toBe('p2');
    expect(session.dispatchPlayerAction('p2', { type: 'choose_target', decisionId: iw.id, selectedIds: ['use_mona_lisa'] }).ok).toBe(true);

    expect(state.cards.find(c => c.instanceId === 'c-mona')!.zone).toBe('removed_from_game');
    expect(state.players[1]!.vp).toBe(3); // no VP paid
    expect(state.players[0]!.vp).toBe(0);
    expect(state.cards.find(c => c.definitionId === chosenId && c.ownerPlayerId === 'p2')?.zone).toBe('skill');
  });

  it('reshuffles shop discard when deck has fewer than drawCount cards and rejects malformed loader shapes', () => {
    const { session, state } = setup();
    state.abilityRuntime!.shopDecks = {
      p1: {
        deck: [shopItemIds[0]!],
        discard: [shopItemIds[1]!, shopItemIds[2]!, shopItemIds[3]!],
      },
    };
    rules.processAbilityEvent(state, {
      id: 'deploy:reshuffle:p1',
      type: 'after_player_deployed_to_location',
      playerId: 'p1',
      locationId: 'magic_workshop',
    });
    expect(state.abilityRuntime!.pendingDecision!.candidates.length).toBe(3);
    expect(state.abilityRuntime!.shopDecks!['p1']!.deck.length).toBe(1);
    expect(state.abilityRuntime!.shopDecks!['p1']!.discard.length).toBe(0);

    const bad = makeShopArchive();
    (bad.cards[0]!.abilities[0]!.effects[0] as Record<string, unknown>).shopDeckCardIds = [];
    expect(rules.loadAuthoringJson(bad).report.length).toBeGreaterThan(0);

    const badCost = makeShopArchive();
    (badCost.cards[0]!.abilities[0]!.effects[0] as Record<string, unknown>).buyoutVpCost = 0;
    expect(rules.loadAuthoringJson(badCost).report.length).toBeGreaterThan(0);
  });
});
