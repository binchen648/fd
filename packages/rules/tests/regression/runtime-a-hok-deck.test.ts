import { describe, expect, it } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { OUTER_GOD_LIFE_CATEGORY, liveRoundTotalPowerAdjustment, settlePendingSourceCardReturns } from '../../src/ability/outer-god-life';
import { createMatchSession, initializeAbilityRuntime, playAbilityCardBatch } from '../../src/index';
import * as rules from '../../src/ability/interpreter';

function makeOuterGodLifeDeckCard(servantId: string, cardId: string) {
  return {
    id: cardId,
    name: '领域外生命',
    cardType: 'servant_deck_card',
    owner: { type: 'servant', id: servantId },
    printedText: '【真名解放】\n你和该从者各获得+6合计威力（若你是该从者，该效果不会令你+12合计威力）。\n战斗阶段结束后，将此牌加入该从者的弃牌堆。',
    cardFace: {
      typeLabel: '特殊',
      attributes: ['特殊'],
      cost: 1,
      basePower: 0,
      semanticCategory: OUTER_GOD_LIFE_CATEGORY,
    },
    playTiming: { phase: 'action', window: 'controller_play_card_window' },
    playRequirements: [],
    abilities: [
      {
        id: `${cardId}.reveal`,
        kind: 'declaration_reveal',
        printedClause: '【真名解放】',
        activation: { trigger: 'on_use_declared', requiresSourceState: 'active' },
        effects: [{ type: 'reveal_information', subject: 'controller.servant', scope: 'servant_package' }],
        execution: { mode: 'automatic' },
      },
      {
        id: `${cardId}.outer-god-life`,
        kind: 'phase_action',
        printedClause: '你和该从者各获得+6合计威力；战斗阶段结束后加入该从者的弃牌堆。',
        activation: { phase: 'combat', opens: 'controller_combat_action_window', requiresSourceState: 'active' },
        conditions: [],
        targets: [],
        effects: [
          { type: 'adjust_round_total_power', recipients: ['controller', 'source_servant_owner'], amount: 6, dedupe: true },
          { type: 'schedule_source_card_return', recipient: 'source_servant_owner' },
        ],
        cost: [],
        ruleModifiers: [],
        creates: [],
        lifecycle: {},
        responseWindow: {},
        limit: {},
        visibility: {},
        execution: { mode: 'automatic', allowedOperations: [] },
      },
    ],
  };
}

const hokusaiDeckIds = [
  'card.cardb1', 'card.cardb2', 'card.cardq2', 'card.cardq3', 'card.cardq3', 'card.cardq4',
  'card.carda2', 'card.carda3', 'card.carda3', 'card.carda4', 'card.x-foreigner', 'card.x-foreigner',
];

describe('A-HOK-DECK-01: strict deck mapping for card.x-foreigner (领域外生命)', () => {
  it('strictly compiles a 12-card deck with 2x card.x-foreigner by synthesizing a per-servant outer_god_life servant_deck_card and executes it in MatchSession', () => {
    const pack = loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() });
    const { library } = compileLoadedPlaytestPack(pack);
    const fixture = library.rules.archives.find(archive => archive.id.startsWith('servant.') && archive.deck?.length === 12)!;
    fixture.deck = hokusaiDeckIds.map(cardId => ({ cardId }));

    const compiled = compileExecutableCardPack(library);
    const generatedId = `${fixture.id}.deck.x-foreigner`;
    expect(compiled.decks[fixture.id]).toEqual([...hokusaiDeckIds.slice(0, 10), generatedId, generatedId]);
    const def = compiled.cards[generatedId];
    expect(def).toMatchObject({
      id: generatedId,
      name: '领域外生命',
      cardType: 'servant_deck_card',
      ownerId: fixture.id,
      cardFace: { cost: 1, basePower: 0, attributes: ['特殊'], semanticCategory: OUTER_GOD_LIFE_CATEGORY },
    });
    expect(def?.initialZone).toBeUndefined();

    // Verify real MatchSession execution through outer-god-life.ts (deduped +6 total power for owner-controller + return scheduled)
    const session = createMatchSession({ restorePackKind: 'trusted_authoring_fixture', seed: 20261125, humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2'], preserveRosterOrder: true, startingMasterIds: ['master.shirou-meal','master.tokiomi','master.ryuunosuke','master.sion','master.roche','master.fujino','master.caules-yggdmillennia'], startingServantIds: ['servant.billy','servant.hassanhf','servant.benkei','servant.euryale','servant.nero','servant.enkidu','servant.vlad'] });
    const state = session.state;
    state.players[0]!.servantCardId = fixture.id;
    for (const other of state.players.slice(1)) {
      if (other.servantCardId === fixture.id) other.servantCardId = 'servant.other';
    }
    state.players[0]!.mana = 5;
    state.players[0]!.locationId = 'miyama_town';
    state.players[1]!.locationId = 'miyama_town';
    state.cards = [
      { instanceId: 'ogl-1', definitionId: generatedId, zone: 'hand', ownerPlayerId: 'p1', controllerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    ];
    delete state.abilityRuntime;
    initializeAbilityRuntime(state, compiled);
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
    state.modeState = {};
    playAbilityCardBatch(state, 'p1', [{ cardInstanceId: 'ogl-1' }]);
    expect(state.abilityRuntime!.revealedServants).toContain('p1');

    state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: 1 };
    const act = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: 'ogl-1',
      abilityId: `${generatedId}.outer-god-life`,
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    expect(liveRoundTotalPowerAdjustment(state, 'p1')).toBe(6);
    expect(state.abilityRuntime!.pendingSourceCardReturns).toEqual(
      expect.arrayContaining([expect.objectContaining({ sourceCardId: 'ogl-1', recipientPlayerId: 'p1' })]),
    );
    // Restore provenance must accept servant_deck_card pending return and settle it cleanly at battle end
    expect(rules.isDeferredAbilityRuntimeProvenanceValidForRestore(state)).toBe(true);
    settlePendingSourceCardReturns(state, { id: 'battle-end-1', type: 'after_battle_ended', battlePhaseResolutionId: 'battle-res-1' });
    expect(state.cards.find(c => c.instanceId === 'ogl-1')?.zone).toBe('discard');
    expect(state.abilityRuntime!.pendingSourceCardReturns).toEqual([]);
  });

  it('binds card.x-foreigner to an explicit outer_god_life servant_deck_card when authored in the archive', () => {
    const pack = loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() });
    const { library } = compileLoadedPlaytestPack(pack);
    const fixture = library.rules.archives.find(archive => archive.id.startsWith('servant.') && archive.deck?.length === 12)!;
    const explicitId = `${fixture.id}.deck.outer-god-life`;
    fixture.cards.push(makeOuterGodLifeDeckCard(fixture.id, explicitId) as never);
    fixture.deck = hokusaiDeckIds.map(cardId => ({ cardId }));

    const compiled = compileExecutableCardPack(library);
    expect(compiled.decks[fixture.id]).toEqual([...hokusaiDeckIds.slice(0, 10), explicitId, explicitId]);
    expect(compiled.cards[explicitId]?.cardType).toBe('servant_deck_card');
  });

  it('rejects card.x-foreigner when the archive declares ambiguous duplicate outer_god_life servant_deck_cards', () => {
    const pack = loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() });
    const { library } = compileLoadedPlaytestPack(pack);
    const fixture = library.rules.archives.find(archive => archive.id.startsWith('servant.') && archive.deck?.length === 12)!;
    fixture.cards.push(makeOuterGodLifeDeckCard(fixture.id, `${fixture.id}.deck.outer-a`) as never);
    fixture.cards.push(makeOuterGodLifeDeckCard(fixture.id, `${fixture.id}.deck.outer-b`) as never);
    fixture.deck = hokusaiDeckIds.map(cardId => ({ cardId }));

    expect(() => compileExecutableCardPack(library)).toThrow('Ambiguous outer_god_life deck card');
  });

  it('rejects a colliding non-outer_god_life card that uses the synthesized deck.x-foreigner id', () => {
    const pack = loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() });
    const { library } = compileLoadedPlaytestPack(pack);
    const fixture = library.rules.archives.find(archive => archive.id.startsWith('servant.') && archive.deck?.length === 12)!;
    fixture.cards.push({
      id: `${fixture.id}.deck.x-foreigner`,
      name: '非领域外生命冲突牌',
      cardType: 'servant_deck_card',
      owner: { type: 'servant', id: fixture.id },
      printedText: '',
      cardFace: { typeLabel: '特殊', attributes: ['特殊'], cost: 1, basePower: 1 },
      playTiming: { phase: 'action', window: 'controller_play_card_window' },
      playRequirements: [],
      abilities: [],
    } as never);
    fixture.deck = hokusaiDeckIds.map(cardId => ({ cardId }));

    expect(() => compileExecutableCardPack(library)).toThrow(`Duplicate generated card definition: ${fixture.id}.deck.x-foreigner`);
  });
});
