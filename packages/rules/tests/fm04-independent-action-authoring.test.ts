import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import * as rules from '../src/index';
import type { GameState } from '../src/schema/game';
import { createSeededGameState } from '../src/tools/seeded-state';

const F1_COMMIT = '59f145434695d29bdd17e4cb3adc887e84182377';
const REFERENCE_COMMIT = 'b2f9fa15fba07c63530bbf4612b03b8b704755f9';
const FULL_TEXT_SHA = '792fe5ed9a320b58e58103d05aaf9ae27755c5940c159bf47733f04d36da7bc5';
const LINE1_SHA = '7c6de07a6a417f713775f4b60e841702f277911a2cf4be6c44eb3a94daf890eb';
const LINE2_SHA = '776f615275054afec79151bd37488df2ec5bbc5cc74adc3a48e5355ed8456a14';
const LINE3_SHA = 'f3d42c4920cb6e66da0ad331c8cd2e994d01969a299881245db781a2fc24d4b5';

const family = [
  ['servant.atalanta', 'servant.atalanta.skill.sc-atalanta-3'],
  ['servant.baobhan', 'servant.baobhan.skill.sc-baobhan-3'],
  ['servant.chiron', 'servant.chiron.skill.sc-chiron-1'],
  ['servant.emiya-alt', 'servant.emiya-alt.skill.sc-emiya-alt-1'],
  ['servant.euryale', 'servant.euryale.skill.sc-euryale-1'],
  ['servant.gil', 'servant.gil.skill.sc-gil-1'],
  ['servant.ishtar', 'servant.ishtar.skill.sc-ishtar-3'],
  ['servant.napoleon', 'servant.napoleon.skill.sc-napoleon-3'],
  ['servant.robin', 'servant.robin.skill.sc-robin-1'],
  ['servant.tomoe', 'servant.tomoe.skill.sc-tomoe-1'],
  ['servant.tristan', 'servant.tristan.skill.sc-tristan-3'],
] as const;

const newMembers = family.filter(([owner]) => owner !== 'servant.tomoe');
const production = JSON.parse(readFileSync('data/generated/fd-playtest-v1.content-library.json', 'utf8'));

function sha(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function readArchive(ownerId: string): any {
  // The live Euryale archive was promoted in 1a359909. Retain the original
  // one-card migration evidence byte-for-byte from bf6b1a15, without changing production.
  const path = ownerId === 'servant.euryale'
    ? 'packages/rules/tests/fixtures/fm04-euryale-archive-bf6b1a15.json'
    : `data/authoring/servants/${ownerId}.json`;
  return JSON.parse(readFileSync(path, 'utf8'));
}

function selectedCard(ownerId: string, cardId: string): any {
  const card = readArchive(ownerId).cards.find((candidate: any) => candidate.id === cardId);
  if (!card) throw new Error(`Missing FM04 card ${cardId}`);
  return card;
}

function abilityIds(cardId: string): { action: string; penalty: string } {
  const suffix = cardId.split('.skill.')[1]!;
  return { action: `${suffix}.independent-action`, penalty: `${suffix}.penalty-on-defeat` };
}

function setupAtalanta(phase: 'action' | 'battle', vp: number, compiledProduct = false): { state: GameState; sourceId: string; actionId: string; penaltyId: string } {
  const ownerId = 'servant.atalanta';
  const cardId = 'servant.atalanta.skill.sc-atalanta-3';
  const archive = readArchive(ownerId);
  const pack = compiledProduct ? structuredClone(production.rules) as ReturnType<typeof rules.loadAuthoringJson>
    : rules.loadAuthoringJson(archive);
  expect(pack.report ?? []).toEqual([]);
  pack.cards['fixture.fm04.opponent-heavy-attack'] = {
    ...pack.cards[cardId]!, id: 'fixture.fm04.opponent-heavy-attack',
    name: 'Deterministic opponent attack', cardType: 'basic_attack',
    cardFace: { cost: 0, basePower: 12, attributes: ['力量'] }, playRequirements: [], abilities: [],
  };
  const state = createSeededGameState({ activeSeats: [1, 2] });
  state.cards = [];
  state.round.activePhase = 'action';
  state.round.prioritySeat = 1;
  state.players[0]!.servantCardId = ownerId;
  state.players[0]!.vp = vp;
  state.players[0]!.mana = 12;
  state.players[1]!.vp = 0;
  state.players[0]!.locationId = state.players[1]!.locationId = 'shinto';
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  rules.initializeAbilityRuntime(state, pack, { seed: 20260916 });
  const sourceId = 'fm04-atalanta-source';
  state.cards.push({
    instanceId: sourceId,
    definitionId: cardId,
    ownerPlayerId: 'p1',
    controllerPlayerId: 'p1',
    zone: 'skill',
    visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
  });
  expect(rules.dispatchAbilityCommand(state, 'p1', { type: 'play_card', cardInstanceId: sourceId }).ok).toBe(true);
  expect(state.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({ instanceId: sourceId }));
  state.round.activePhase = phase;
  const foeId = 'fm04-opponent-heavy-attack';
  state.cards.push({
    instanceId: foeId, definitionId: 'fixture.fm04.opponent-heavy-attack',
    ownerPlayerId: 'p2', controllerPlayerId: 'p2', zone: 'attack_area', visibility: { scope: 'public' },
  });
  state.abilityRuntime!.cardState[foeId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
  const ids = compiledProduct
    ? { action: cardId + '.gain-vp', penalty: cardId + '.loss-penalty' }
    : abilityIds(cardId);
  return { state, sourceId, actionId: ids.action, penaltyId: ids.penalty };
}

function lossEvent(id = 'fm04-loss') {
  return {
    id,
    type: 'after_battle_result_determined' as const,
    battlePhaseResolutionId: 'battle-phase:fm04',
    battleId: 'battle-phase:fm04:battle:shinto:1',
    resultId: id,
    battleParticipantIds: ['p1', 'p2'],
    battlefieldId: 'shinto',
    battleResult: { winners: ['p2'], loserIds: ['p1'] },
  };
}

describe('P3-FM04 exact Archer Independent Action migration', () => {
  it('freezes exactly the accepted eleven-member family while adding only ten minimal archives', () => {
    expect(new Set(family.map(([, cardId]) => cardId)).size).toBe(11);
    expect(newMembers).toHaveLength(10);
    for (const [ownerId, cardId] of newMembers) {
      const raw = readArchive(ownerId);
      expect(raw.id).toBe(ownerId);
      expect(raw.class).toBe('Archer');
      expect(raw.cards).toHaveLength(1);
      expect(raw.cards[0]!.id).toBe(cardId);
    }
    const tomoe = readArchive('servant.tomoe');
    expect(tomoe.cards.length).toBeGreaterThan(1);
    expect(tomoe.cards.some((card: any) => card.id === 'servant.tomoe.skill.sc-tomoe-1')).toBe(true);
  });

  it('preserves the frozen full text and exact three source clauses for all eleven', () => {
    for (const [ownerId, cardId] of family) {
      const card = selectedCard(ownerId, cardId);
      expect(sha(card.printedText)).toBe(FULL_TEXT_SHA);
      const [action, penalty] = card.abilities;
      expect(`${action.printedClause}\n${penalty.printedClause}`).toBe(card.printedText);
      const [line1, line2] = action.printedClause.split('\n');
      expect(sha(line1)).toBe(LINE1_SHA);
      expect(sha(line2)).toBe(LINE2_SHA);
      expect(sha(penalty.printedClause)).toBe(LINE3_SHA);
    }
  });

  it('preserves uniform static metadata and final 8-mana skill-zone threshold', () => {
    for (const [ownerId, cardId] of newMembers) {
      const card = selectedCard(ownerId, cardId);
      expect(card.cardFace).toEqual({ typeLabel: '特殊', attributes: ['特殊'], cost: 0, basePower: 6 });
      expect(card.playRequirements).toContainEqual({ type: 'skill_zone_mana_at_least', value: 8 });
      expect(card.phase3Evidence).toMatchObject({
        f1Commit: F1_COMMIT,
        sourceTextSha256: FULL_TEXT_SHA,
        referenceStaticMetadata: {
          commit: REFERENCE_COMMIT,
          cost: 0,
          basePower: 6,
          legacyRequirement: 0,
          typeLabel: '特殊',
        },
        canonicalSkillZoneManaRequirement: { value: 8, authority: 'final_rules_9.4' },
        acceptedContracts: { independentAction: 'P3-R31/TO08', penaltyOnDefeat: 'P3-R31/B21/R15' },
      });
      expect(card.phase3Evidence.f1ClauseSources.map((source: any) => source.sha256)).toEqual([LINE1_SHA, LINE2_SHA, LINE3_SHA]);
    }
  });

  it('loads all eleven into exactly the two independently accepted semantic contracts', () => {
    for (const [ownerId, cardId] of family) {
      const pack = rules.loadAuthoringJson(readArchive(ownerId));
      const errors = pack.report.filter((entry) => entry.cardId === cardId && entry.status === 'unsupported');
      expect(errors).toEqual([]);
      const compiled = pack.cards[cardId];
      expect(compiled).toBeDefined();
      expect(compiled!.abilities).toHaveLength(2);
      expect(rules.isResourceNumericDirectActionSemantic(compiled!.abilities[0]!)).toBe(true);
      expect(rules.isBattleLossUnpreventableVpTriggerSemantic(compiled!.abilities[1]!)).toBe(true);
    }
  });

  it('tracks the admitted Euryale separately from the frozen archive', () => {
    const id = 'servant.euryale.skill.sc-euryale-1';
    const current = production.rules.cards[id];
    expect(sha(production.cards.find((card: { id: string; printedText: string }) => card.id === id).printedText))
      .toBe(FULL_TEXT_SHA);
    expect(current.playRequirements).toEqual([
      { type: 'skill_zone_mana_at_least', value: 8 }, { type: 'controller_seat_in_first_half' },
    ]);
    expect(current.abilities.map((ability: { id: string }) => ability.id))
      .toEqual([id + '.gain-vp', id + '.loss-penalty']);
    expect(rules.isBattleLossUnpreventableVpTriggerSemantic(current.abilities[1])).toBe(true);
  });

  it.each([false, true])('runs Atalanta first-half +3 VP and trusted, unpreventable post-loss -5 VP (product=%s)', compiledProduct => {
    const actionSetup = setupAtalanta('action', 1, compiledProduct);
    const legal = rules.getLegalActions(actionSetup.state, 'p1').find((candidate) =>
      candidate.type === 'activate_ability' && candidate.cardInstanceId === actionSetup.sourceId && candidate.abilityId === actionSetup.actionId);
    expect(legal).toBeDefined();
    expect(rules.dispatchAbilityCommand(actionSetup.state, 'p1', legal!).ok).toBe(true);
    expect(actionSetup.state.players[0]!.vp).toBe(4);
    expect(actionSetup.state.abilityRuntime!.events).toContainEqual(expect.objectContaining({
      type: 'victory_points_adjusted', playerId: 'p1', abilityId: actionSetup.actionId, delta: 3, before: 1, after: 4,
    }));

    const lossSetup = setupAtalanta('battle', 7, compiledProduct);
    lossSetup.state.abilityRuntime!.preventEffects = true;
    rules.processAbilityEvent(lossSetup.state, lossEvent());
    expect(lossSetup.state.players[0]!.vp).toBe(7); // A caller-supplied result is not a scored battle.
    const result = rules.stepGameLoop(lossSetup.state).nextState;
    expect(Object.values(result.abilityRuntime!.trustedBattleResultSnapshots ?? {})).toContainEqual(
      expect.objectContaining({ winners: ['p2'], loserIds: ['p1'] }),
    );
    expect(result.players[0]!.vp).toBe(2);
    expect(result.abilityRuntime!.events).toContainEqual(expect.objectContaining({
      type: 'victory_points_adjusted', playerId: 'p1', abilityId: lossSetup.penaltyId,
      delta: -5, before: 7, after: 2, unpreventable: true,
    }));
    expect(result.abilityRuntime!.events.some((event) => event.type === 'effect_prevented' && event.abilityId === lossSetup.penaltyId)).toBe(false);
  });
});
