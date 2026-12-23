import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/ability/interpreter';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createSeededGameState } from '../../src/tools/seeded-state';
import type { GameState } from '../../src/schema/game';

const ROOT = resolve(__dirname, '../../../..');
const HELENA_ID = 'servant.helena.skill.sc-helena-3';
const PASSIVE_PHASE_SKILL = 'fixture.helena.passive-phase-skill';
const PLAIN_PHASE_SKILL = 'fixture.helena.plain-phase-skill';
const PURE_PASSIVE_SKILL = 'fixture.helena.pure-passive-skill';
const MASTER_SKILL = 'fixture.helena.master-skill';
const SERVANT_SKILL = 'fixture.helena.servant-skill';

function rawHelenaArchive() {
  return JSON.parse(readFileSync(resolve(ROOT, 'data/authoring/servants/servant.helena.json'), 'utf8'));
}

function runtimePack() {
  const helena = loadAuthoringJson(rawHelenaArchive());
  expect(helena.report).toEqual([]);
  const fixtures = loadAuthoringJson({
    schemaVersion: 'fd-card-authoring-v1',
    id: 'fixture.helena.facedown-rules',
    cards: [
      {
        id: SERVANT_SKILL,
        name: '未明置从者技能',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '技能', attributes: ['魔术'], cost: 0, basePower: 3 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: MASTER_SKILL,
        name: '普通御主技能',
        cardType: 'master_skill',
        cardFace: { typeLabel: '魔术礼装', attributes: ['魔术'], cost: 0, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [],
      },
      {
        id: PASSIVE_PHASE_SKILL,
        name: '暗置被动阶段技能',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '技能', attributes: ['魔术'], cost: 0, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            id: 'passive-action-mana',
            kind: 'phase_action',
            printedClause: '被动/行动阶段：获得1点魔力。',
            activation: { phase: 'action', opens: 'controller_action_window' },
            conditions: [],
            targets: [],
            effects: [{ type: 'adjust_mana', player: 'controller', amount: 1 }],
            cost: [],
            creates: [],
            ruleModifiers: [],
            lifecycle: {},
            responseWindow: {},
            limit: {},
            visibility: {},
            execution: { mode: 'automatic' },
          },
        ],
      },
      {
        id: PLAIN_PHASE_SKILL,
        name: '暗置主动阶段技能',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '技能', attributes: ['魔术'], cost: 0, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            id: 'plain-action-mana',
            kind: 'phase_action',
            printedClause: '行动阶段：获得1点魔力。',
            activation: { phase: 'action', opens: 'controller_action_window' },
            conditions: [],
            targets: [],
            effects: [{ type: 'adjust_mana', player: 'controller', amount: 1 }],
            cost: [],
            creates: [],
            ruleModifiers: [],
            lifecycle: {},
            responseWindow: {},
            limit: {},
            visibility: {},
            execution: { mode: 'automatic' },
          },
        ],
      },
      {
        id: PURE_PASSIVE_SKILL,
        name: '暗置纯被动技能',
        cardType: 'servant_skill',
        cardFace: { typeLabel: '技能', attributes: ['魔术'], cost: 0, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            id: 'pure-passive-reverse-arrow',
            kind: 'passive',
            printedClause: '被动：你可以逆箭头移动。',
            activation: { trigger: 'while_active' },
            conditions: [],
            targets: [],
            effects: [],
            cost: [],
            creates: [],
            ruleModifiers: [
              {
                id: 'reverse-arrow',
                operation: 'add',
                rule: 'movement.reverse_arrows',
                scope: { subject: 'controller' },
              },
            ],
            lifecycle: {},
            responseWindow: {},
            limit: {},
            visibility: {},
            execution: { mode: 'automatic' },
          },
        ],
      },
    ],
  });
  expect(fixtures.report).toEqual([]);
  return { cards: { ...helena.cards, ...fixtures.cards }, events: {}, characters: {} };
}

function setup(): GameState {
  const state = createSeededGameState({ activeSeats: [1, 2, 3] });
  state.cards = [];
  state.round.activePhase = 'action';
  for (const player of state.players.slice(0, 3)) {
    player.locationId = 'miyama_town';
    player.mana = 20;
  }
  rules.initializeAbilityRuntime(state, runtimePack(), { seed: 20261223 });
  state.cards.push({
    instanceId: 'helena-source',
    definitionId: HELENA_ID,
    ownerPlayerId: 'p1',
    controllerPlayerId: 'p1',
    zone: 'attack_area',
    visibility: { scope: 'public' },
  });
  state.abilityRuntime!.cardState['helena-source'] = { active: true, faceDown: false, playedRound: 1 };
  return state;
}

function addUnplayedSkill(state: GameState, instanceId: string, definitionId: string, ownerId = 'p2') {
  state.cards.push({
    instanceId,
    definitionId,
    ownerPlayerId: ownerId,
    controllerPlayerId: ownerId,
    zone: 'skill',
    visibility: { scope: 'owner_only', ownerPlayerId: ownerId },
  });
}

function activateHelena(state: GameState) {
  state.round.prioritySeat = state.players.find((p) => p.id === 'p1')!.seat;
  const res = rules.dispatchAbilityCommand(state, 'p1', {
    type: 'activate_ability',
    cardInstanceId: 'helena-source',
    abilityId: 'mana-synchronization',
  });
  expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
}

function prioritize(state: GameState, playerId: string) {
  state.round.prioritySeat = state.players.find((p) => p.id === playerId)!.seat;
}

describe('Helena face-down skill use & global face-down skill rules', () => {
  it('blocks unplayed opening servant skills (no cardState entry yet) while allowing unflipped opening master skills', () => {
    const state = setup();
    addUnplayedSkill(state, 'p2-servant-skill', SERVANT_SKILL, 'p2');
    addUnplayedSkill(state, 'p2-master-skill', MASTER_SKILL, 'p2');
    activateHelena(state);

    prioritize(state, 'p2');
    const blockedServant = rules.dispatchAbilityCommand(state, 'p2', { type: 'play_card', cardInstanceId: 'p2-servant-skill' });
    expect(blockedServant.ok).toBe(false);
    expect(blockedServant.rejection?.code).toBe('play_forbidden');

    const allowedMaster = rules.dispatchAbilityCommand(state, 'p2', { type: 'play_card', cardInstanceId: 'p2-master-skill' });
    expect(allowedMaster.ok, JSON.stringify(allowedMaster.rejection)).toBe(true);
  });

  it('treats servant skills as face-up after true-name reveal or public exposure, unless explicitly flipped face-down again', () => {
    const revealed = setup();
    addUnplayedSkill(revealed, 'p2-skill-a', SERVANT_SKILL, 'p2');
    addUnplayedSkill(revealed, 'p2-skill-b', SERVANT_SKILL, 'p2');
    revealed.abilityRuntime!.revealedServants.push('p2');
    revealed.abilityRuntime!.cardState['p2-skill-b'] = { active: false, faceDown: true, playedRound: 0 };
    activateHelena(revealed);

    prioritize(revealed, 'p2');
    expect(rules.dispatchAbilityCommand(revealed, 'p2', { type: 'play_card', cardInstanceId: 'p2-skill-a' }).ok).toBe(true);
    const flippedAgain = rules.dispatchAbilityCommand(revealed, 'p2', { type: 'play_card', cardInstanceId: 'p2-skill-b' });
    expect(flippedAgain.ok).toBe(false);
    expect(flippedAgain.rejection?.code).toBe('play_forbidden');

    const exposed = setup();
    addUnplayedSkill(exposed, 'p2-exposed-skill', SERVANT_SKILL, 'p2');
    rules.recordCardExposure(exposed, 'p2-exposed-skill', 'public', [], true);
    activateHelena(exposed);

    prioritize(exposed, 'p2');
    expect(rules.dispatchAbilityCommand(exposed, 'p2', { type: 'play_card', cardInstanceId: 'p2-exposed-skill' }).ok).toBe(true);
  });

  it('blocks phase abilities on face-down skills under Helena, turns skill face-up when activated freely, and preserves pure passives', () => {
    const free = setup();
    addUnplayedSkill(free, 'p2-passive-phase', PASSIVE_PHASE_SKILL, 'p2');
    prioritize(free, 'p2');
    expect(rules.getLegalActions(free, 'p2')).toContainEqual(expect.objectContaining({
      type: 'activate_ability',
      cardInstanceId: 'p2-passive-phase',
      abilityId: 'passive-action-mana',
    }));
    const freeAct = rules.dispatchAbilityCommand(free, 'p2', {
      type: 'activate_ability',
      cardInstanceId: 'p2-passive-phase',
      abilityId: 'passive-action-mana',
    });
    expect(freeAct.ok, JSON.stringify(freeAct.rejection)).toBe(true);
    expect(free.cards.find((c) => c.instanceId === 'p2-passive-phase')!.visibility.scope).toBe('public');
    expect(free.abilityRuntime!.cardState['p2-passive-phase']?.faceDown).toBe(false);

    const locked = setup();
    addUnplayedSkill(locked, 'p2-passive-phase', PASSIVE_PHASE_SKILL, 'p2');
    addUnplayedSkill(locked, 'p2-pure-passive', PURE_PASSIVE_SKILL, 'p2');
    activateHelena(locked);
    prioritize(locked, 'p2');

    expect(rules.getLegalActions(locked, 'p2')).not.toContainEqual(expect.objectContaining({
      type: 'activate_ability',
      cardInstanceId: 'p2-passive-phase',
      abilityId: 'passive-action-mana',
    }));
    const denied = rules.dispatchAbilityCommand(locked, 'p2', {
      type: 'activate_ability',
      cardInstanceId: 'p2-passive-phase',
      abilityId: 'passive-action-mana',
    });
    expect(denied.ok).toBe(false);

    // Pure passive (reverse arrow movement) remains active while under Helena.
    const reverseReachable = rules.getReachableLocationsAlongArrows(locked, 'miyama_town', 1, 'p2');
    expect(reverseReachable).toContain('magic_workshop');
  });

  it('globally forbids activating non-passive phase abilities from a face-down skill, while allowing regular play from skill zone', () => {
    const state = setup();
    addUnplayedSkill(state, 'p2-plain-phase', PLAIN_PHASE_SKILL, 'p2');
    prioritize(state, 'p2');

    expect(rules.getLegalActions(state, 'p2')).not.toContainEqual(expect.objectContaining({
      type: 'activate_ability',
      cardInstanceId: 'p2-plain-phase',
      abilityId: 'plain-action-mana',
    }));
    const deniedActivate = rules.dispatchAbilityCommand(state, 'p2', {
      type: 'activate_ability',
      cardInstanceId: 'p2-plain-phase',
      abilityId: 'plain-action-mana',
    });
    expect(deniedActivate.ok).toBe(false);

    // Regular play from skill zone is still allowed (playing turns it face-up).
    const played = rules.dispatchAbilityCommand(state, 'p2', { type: 'play_card', cardInstanceId: 'p2-plain-phase' });
    expect(played.ok, JSON.stringify(played.rejection)).toBe(true);
    expect(state.cards.find((c) => c.instanceId === 'p2-plain-phase')!.zone).toBe('attack_area');
  });
});
