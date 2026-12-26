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
            sourceEligibility: {kind:'native_skill_or_active'},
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

/** Match the actual native skill identity contract, without weakening the gate. */
function addNativePassiveFixture(state:GameState) {
  const pack=state.abilityRuntime!.pack, owner=state.players.find(p=>p.id==='p2')!;
  const def=pack.cards[PASSIVE_PHASE_SKILL]!;
  pack.cards[PASSIVE_PHASE_SKILL]={...def,ownerId:owner.servantCardId,initialZone:'skill'} as typeof pack.cards[string];
  (pack.characters??={})[owner.servantCardId]={id:owner.servantCardId,kind:'servant',name:'fixture native servant',
    publicInformation:{},cardIds:[PASSIVE_PHASE_SKILL]};
  const id=owner.id+'-'+PASSIVE_PHASE_SKILL;
  addUnplayedSkill(state,id,PASSIVE_PHASE_SKILL,owner.id);
  return id;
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

    // Explicitly flipped face-down master skill is blocked by Helena.
    addUnplayedSkill(state, 'p2-master-facedown', MASTER_SKILL, 'p2');
    state.abilityRuntime!.cardState['p2-master-facedown'] = { active: false, faceDown: true, playedRound: 0 };
    const blockedMaster = rules.dispatchAbilityCommand(state, 'p2', { type: 'play_card', cardInstanceId: 'p2-master-facedown' });
    expect(blockedMaster.ok).toBe(false);
    expect(blockedMaster.rejection?.code).toBe('play_forbidden');
  });

  it('treats servant skills as face-up after true-name reveal or public exposure, unless explicitly flipped face-down again', () => {
    const revealed = setup();
    const p2 = revealed.players.find((p) => p.id === 'p2')!;
    p2.servantCardId = 'servant.helena';
    const pack = revealed.abilityRuntime!.pack;
    pack.cards['servant.helena.skill.sc-helena-1'] = { ...pack.cards[SERVANT_SKILL]!, id: 'servant.helena.skill.sc-helena-1', ownerId: 'servant.helena', initialZone: 'skill' } as typeof pack.cards[string];
    pack.cards['servant.helena.skill.sc-helena-2'] = { ...pack.cards[SERVANT_SKILL]!, id: 'servant.helena.skill.sc-helena-2', ownerId: 'servant.helena', initialZone: 'skill' } as typeof pack.cards[string];
    pack.characters = {
      'servant.helena': {
        id: 'servant.helena',
        kind: 'servant',
        name: '海伦娜',
        cardIds: ['servant.helena.skill.sc-helena-1', 'servant.helena.skill.sc-helena-2', HELENA_ID],
      },
    };
    const skillA = 'p2-servant.helena.skill.sc-helena-1';
    const skillB = 'p2-servant.helena.skill.sc-helena-2';
    addUnplayedSkill(revealed, skillA, 'servant.helena.skill.sc-helena-1', 'p2');
    addUnplayedSkill(revealed, skillB, 'servant.helena.skill.sc-helena-2', 'p2');
    revealed.abilityRuntime!.revealedServants.push('p2');
    revealed.abilityRuntime!.cardState[skillB] = { active: false, faceDown: true, playedRound: 0 };
    activateHelena(revealed);

    prioritize(revealed, 'p2');
    expect(rules.dispatchAbilityCommand(revealed, 'p2', { type: 'play_card', cardInstanceId: skillA }).ok).toBe(true);
    const flippedAgain = rules.dispatchAbilityCommand(revealed, 'p2', { type: 'play_card', cardInstanceId: skillB });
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
    const passiveId=addNativePassiveFixture(free);
    prioritize(free, 'p2');
    expect(rules.getLegalActions(free, 'p2')).toContainEqual(expect.objectContaining({
      type: 'activate_ability',
      cardInstanceId: passiveId,
      abilityId: 'passive-action-mana',
    }));
    const freeAct = rules.dispatchAbilityCommand(free, 'p2', {
      type: 'activate_ability',
      cardInstanceId: passiveId,
      abilityId: 'passive-action-mana',
    });
    expect(freeAct.ok, JSON.stringify(freeAct.rejection)).toBe(true);
    expect(free.cards.find((c) => c.instanceId === passiveId)!.visibility.scope).toBe('public');
    expect(free.abilityRuntime!.cardState[passiveId]?.faceDown).toBe(false);

    const locked = setup();
    expect(addNativePassiveFixture(locked)).toBe(passiveId);
    addUnplayedSkill(locked, 'p2-pure-passive', PURE_PASSIVE_SKILL, 'p2');
    activateHelena(locked);
    prioritize(locked, 'p2');

    expect(rules.getLegalActions(locked, 'p2')).not.toContainEqual(expect.objectContaining({
      type: 'activate_ability',
      cardInstanceId: passiveId,
      abilityId: 'passive-action-mana',
    }));
    const denied = rules.dispatchAbilityCommand(locked, 'p2', {
      type: 'activate_ability',
      cardInstanceId: passiveId,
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

  it('keeps skills face-up even after true-name concealment, and aligns originalServantSkillFacePower with the unified gate', () => {
    const state = setup();
    const p2 = state.players.find((p) => p.id === 'p2')!;
    p2.servantCardId = 'servant.helena';
    const pack = state.abilityRuntime!.pack;
    pack.cards['servant.helena.skill.sc-helena-1'] = { ...pack.cards[SERVANT_SKILL]!, id: 'servant.helena.skill.sc-helena-1', ownerId: 'servant.helena', initialZone: 'skill' } as typeof pack.cards[string];
    pack.cards['servant.helena.skill.sc-helena-2'] = { ...pack.cards[SERVANT_SKILL]!, id: 'servant.helena.skill.sc-helena-2', ownerId: 'servant.helena', initialZone: 'skill' } as typeof pack.cards[string];
    pack.cards[HELENA_ID] = { ...pack.cards[HELENA_ID]!, ownerId: 'servant.helena', initialZone: 'skill' } as typeof pack.cards[string];
    pack.characters = {
      'servant.helena': {
        id: 'servant.helena',
        kind: 'servant',
        name: '海伦娜',
        cardIds: ['servant.helena.skill.sc-helena-1', 'servant.helena.skill.sc-helena-2', HELENA_ID],
      },
    };
    const s1 = 'p2-servant.helena.skill.sc-helena-1';
    const s2 = 'p2-servant.helena.skill.sc-helena-2';
    const s3 = `p2-${HELENA_ID}`;
    addUnplayedSkill(state, s1, 'servant.helena.skill.sc-helena-1', 'p2');
    addUnplayedSkill(state, s2, 'servant.helena.skill.sc-helena-2', 'p2');
    addUnplayedSkill(state, s3, HELENA_ID, 'p2');

    // Opening: all 3 servant skills are face-down.
    expect(rules.originalServantSkillFacePower(state, 'p2', true)).toBe(0);
    expect(rules.originalServantSkillFacePower(state, 'p2', false)).toBe(6);

    // True-name release marks all 3 native skills as published face-up.
    state.abilityRuntime!.revealedServants.push('p2');
    for (const id of [s1, s2, s3]) {
      expect(rules.skillCurrentlyFaceUp(state, state.cards.find((c) => c.instanceId === id)!)).toBe(true);
      expect(rules.isSkillZoneFaceDown(state, state.cards.find((c) => c.instanceId === id)!)).toBe(false);
    }
    expect(rules.originalServantSkillFacePower(state, 'p2', true)).toBe(6);
    expect(rules.originalServantSkillFacePower(state, 'p2', false)).toBe(0);

    // Persist publication as native true-name release does, then conceal true name: skills stay face-up.
    const flags = ((state.abilityRuntime!.structuredPlayerFlagsByPlayer ??= {})['p2'] ??= {});
    flags['true-name-skill-public:' + JSON.stringify([s1, 'servant.helena.skill.sc-helena-1'])] = 1;
    flags['true-name-skill-public:' + JSON.stringify([s2, 'servant.helena.skill.sc-helena-2'])] = 1;
    flags['true-name-skill-public:' + JSON.stringify([s3, HELENA_ID])] = 1;
    state.abilityRuntime!.revealedServants = state.abilityRuntime!.revealedServants.filter((id) => id !== 'p2');

    expect(rules.originalServantSkillFacePower(state, 'p2', true)).toBe(6);
    expect(rules.originalServantSkillFacePower(state, 'p2', false)).toBe(0);
    activateHelena(state);
    prioritize(state, 'p2');
    expect(rules.dispatchAbilityCommand(state, 'p2', { type: 'play_card', cardInstanceId: s1 }).ok).toBe(true);

    // Explicitly flipping one skill face-down returns only that card to face-down.
    state.abilityRuntime!.cardState[s2] = { active: false, faceDown: true, playedRound: 0 };
    expect(rules.originalServantSkillFacePower(state, 'p2', true)).toBe(4);
    expect(rules.originalServantSkillFacePower(state, 'p2', false)).toBe(2);
    const blockedAfterFlip = rules.dispatchAbilityCommand(state, 'p2', { type: 'play_card', cardInstanceId: s2 });
    expect(blockedAfterFlip.ok).toBe(false);
    expect(blockedAfterFlip.rejection?.code).toBe('play_forbidden');
  });

  it('aligns skillCurrentlyFaceUp and isSkillZoneFaceDown for opening ordinary master skills', () => {
    const state = setup();
    addUnplayedSkill(state, 'p2-master-open', MASTER_SKILL, 'p2');
    const card = state.cards.find((c) => c.instanceId === 'p2-master-open')!;
    expect(rules.skillCurrentlyFaceUp(state, card)).toBe(true);
    expect(rules.isSkillZoneFaceDown(state, card)).toBe(false);

    state.abilityRuntime!.cardState['p2-master-open'] = { active: false, faceDown: true, playedRound: 0 };
    expect(rules.skillCurrentlyFaceUp(state, card)).toBe(false);
    expect(rules.isSkillZoneFaceDown(state, card)).toBe(true);
  });

  it('blocks real Waver Strategic Deployment (ability_only) when face-down even without Helena, and allows it when face-up', () => {
    const waverRaw = JSON.parse(readFileSync(resolve(ROOT, 'data/authoring/masters/master.waver.playtest.json'), 'utf8'));
    const waverPack = loadAuthoringJson(waverRaw);
    expect(waverPack.report).toEqual([]);
    const state = createSeededGameState({ activeSeats: [1, 2] });
    state.cards = [];
    state.round.activePhase = 'advance';
    state.round.prioritySeat = state.players[0]!.seat;
    state.players[0]!.mana = 20;
    rules.initializeAbilityRuntime(state, { cards: waverPack.cards, events: {}, characters: {} }, { seed: 20261223 });
    const waverDeployId = 'master.waver.skill.s2';
    state.cards.push(
      { instanceId: 'p1-s2', definitionId: waverDeployId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'skill', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'p1-d1', definitionId: waverDeployId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'deck', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
      { instanceId: 'p1-d2', definitionId: waverDeployId, ownerPlayerId: 'p1', controllerPlayerId: 'p1', zone: 'deck', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } },
    );
    state.abilityRuntime!.cardState['p1-s2'] = { active: false, faceDown: true, playedRound: 0 };

    expect(rules.getLegalActions(state, 'p1')).not.toContainEqual(expect.objectContaining({
      type: 'activate_ability',
      cardInstanceId: 'p1-s2',
      abilityId: 'waver.strategic-deployment',
    }));
    const denied = rules.dispatchAbilityCommand(state, 'p1', {
      type: 'activate_ability',
      cardInstanceId: 'p1-s2',
      abilityId: 'waver.strategic-deployment',
    });
    expect(denied.ok).toBe(false);
    expect(state.players[0]!.mana).toBe(20);
    expect(state.abilityRuntime!.cardState['p1-s2']?.faceDown).toBe(true);

    // Default face-up ordinary master skill works in advance phase.
    delete state.abilityRuntime!.cardState['p1-s2'];
    const allowed = rules.dispatchAbilityCommand(state, 'p1', {
      type: 'activate_ability',
      cardInstanceId: 'p1-s2',
      abilityId: 'waver.strategic-deployment',
    });
    expect(allowed.ok, JSON.stringify(allowed.rejection)).toBe(true);
    expect(state.players[0]!.mana).toBe(19);
  });

  it('does not trigger or reveal non-passive forced_trigger abilities on face-down skills', () => {
    const forcedPack = loadAuthoringJson({
      schemaVersion: 'fd-card-authoring-v1',
      id: 'fixture.helena.forced-trigger',
      cards: [
        {
          id: 'fixture.helena.forced-skill',
          name: '暗置强制触发技能',
          cardType: 'servant_skill',
          cardFace: { typeLabel: '技能', attributes: ['魔术'], cost: 0, basePower: 2 },
          playTiming: { phase: 'action', window: 'controller_play_card_window' },
          playRequirements: [],
          abilities: [
            {
              id: 'forced-vp-loss',
              kind: 'forced_trigger',
              printedClause: '回合开始时：失去1点战果。',
              activation: { trigger: 'round_start' },
              conditions: [],
              targets: [],
              effects: [{ type: 'adjust_victory_points', player: 'controller', amount: -1 }],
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
      ],
    });
    expect(forcedPack.report).toEqual([]);
    const state = createSeededGameState({ activeSeats: [1, 2] });
    state.cards = [{
      instanceId: 'p1-forced',
      definitionId: 'fixture.helena.forced-skill',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'skill',
      visibility: { scope: 'owner_only', ownerPlayerId: 'p1' },
    }];
    state.players[0]!.vp = 5;
    rules.initializeAbilityRuntime(state, { cards: forcedPack.cards, events: {}, characters: {} }, { seed: 20261223 });
    state.abilityRuntime!.cardState['p1-forced'] = { active: false, faceDown: true, playedRound: 0 };

    rules.processAbilityEvent(state, { id: 'probe-round-start-1', type: 'round_start' });
    expect(state.players[0]!.vp).toBe(5);
    expect(state.cards[0]!.visibility.scope).toBe('owner_only');
    expect(state.abilityRuntime!.cardState['p1-forced']?.faceDown).toBe(true);
    expect(state.abilityRuntime!.events.some((e) => e.type === 'source_card_revealed')).toBe(false);

    // Once face-up, the forced_trigger executes normally.
    state.abilityRuntime!.cardState['p1-forced'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };
    state.cards[0]!.zone = 'attack_area';
    state.cards[0]!.visibility = { scope: 'public' };
    rules.processAbilityEvent(state, { id: 'probe-round-start-2', type: 'round_start' });
    expect(state.players[0]!.vp).toBe(4);
  });

  it('forbids phase and passive/phase abilities on Noble Phantasm skills when a Situation forbids Noble Phantasms', () => {
    const npPack = loadAuthoringJson({
      schemaVersion: 'fd-card-authoring-v1',
      id: 'fixture.situation.np-forbid',
      cards: [
        {
          id: 'fixture.np.passive-action',
          name: '宝具被动行动测试牌',
          cardType: 'servant_skill',
          cardFace: { typeLabel: '宝具', attributes: ['宝具'], cost: 3, basePower: 5 },
          playTiming: { phase: 'action', window: 'controller_play_card_window' },
          playRequirements: [],
          abilities: [
            {
              id: 'np.passive-action',
              kind: 'passive',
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
            {
              id: 'np.phase-action',
              kind: 'phase_action',
              printedClause: '行动阶段：获得1点魔力。',
              activation: { phase: 'action', opens: 'controller_action_window', requiresSourceState: 'active' },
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
      ],
    });
    expect(npPack.report).toEqual([]);
    const state = createSeededGameState({ activeSeats: [1, 2] });
    state.cards = [{
      instanceId: 'p1-np',
      definitionId: 'fixture.np.passive-action',
      ownerPlayerId: 'p1',
      controllerPlayerId: 'p1',
      zone: 'attack_area',
      visibility: { scope: 'public' },
    }];
    state.round.activePhase = 'action';
    state.round.prioritySeat = state.players[0]!.seat;
    state.players[0]!.mana = 10;
    rules.initializeAbilityRuntime(state, { cards: npPack.cards, events: {}, characters: {} }, { seed: 20261223 });
    state.abilityRuntime!.cardState['p1-np'] = { active: true, faceDown: false, playedRound: 1, revealedByFaceUpPlay: true };

    // Install a Situation Noble Phantasm forbid (宝禁).
    (state as unknown as { modeState: { cardPlayForbids: unknown[] } }).modeState = {
      cardPlayForbids: [{ sourceType: 'situation', attribute: '宝具', rule: 'situation_play_forbid' }],
    };

    const actionsWhileForbidden = rules.getLegalActions(state, 'p1');
    expect(actionsWhileForbidden.some((a) => a.type === 'activate_ability' && a.cardInstanceId === 'p1-np')).toBe(false);
    expect(rules.dispatchAbilityCommand(state, 'p1', { type: 'activate_ability', cardInstanceId: 'p1-np', abilityId: 'np.passive-action' }).ok).toBe(false);
    expect(rules.dispatchAbilityCommand(state, 'p1', { type: 'activate_ability', cardInstanceId: 'p1-np', abilityId: 'np.phase-action' }).ok).toBe(false);
    expect(state.players[0]!.mana).toBe(10);

    // Clear situation forbid -> both abilities become available.
    (state as unknown as { modeState: { cardPlayForbids: unknown[] } }).modeState.cardPlayForbids = [];
    const actionsWhenFree = rules.getLegalActions(state, 'p1');
    expect(actionsWhenFree).toContainEqual(expect.objectContaining({ type: 'activate_ability', cardInstanceId: 'p1-np', abilityId: 'np.passive-action' }));
    expect(actionsWhenFree).toContainEqual(expect.objectContaining({ type: 'activate_ability', cardInstanceId: 'p1-np', abilityId: 'np.phase-action' }));
  });
});
