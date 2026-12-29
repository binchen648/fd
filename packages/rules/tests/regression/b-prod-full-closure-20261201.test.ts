import { seedPaidRulerPlay } from '../acceptance/ruler-paid-play-fixture';
import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/index';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import {
  calculateCardPower,
  initializeActionTurns,
} from '../../src/ability/interpreter';
import { hasStorageManaOverflowReaction } from '../../src/ability/mana-transaction-capability';
import { roundTotalPowerAdjustment } from '../../src/ability/outer-god-life';
import { currentDeploymentBonus } from '../../src/core/terrain-advantage';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createMatchSession } from '../../src/match-session';

function readServant(role: string) {
  return JSON.parse(readFileSync(`data/authoring/servants/servant.${role}.json`, 'utf8'));
}

function compiledPack() {
  const pack = loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() });
  return compileExecutableCardPack(compileLoadedPlaytestPack(pack).library);
}

describe('B-line full production closure on 4d97cf08 + 27fb3f95 + 1cc034d8', () => {
  it('reconciles printed faces & texts for Oberon S1/S2, Avenger, Hokusai S2/S3, Ozymandias S3, Stheno S2', () => {
    const oberon = readServant('oberon');
    expect(loadAuthoringJson(oberon).report).toEqual([]);
    const obe1 = oberon.cards.find((c: { id: string }) => c.id === 'servant.oberon.skill.sc-oberon-1');
    expect(obe1.cardFace).toMatchObject({ typeLabel: '宝具', attributes: ['宝具'], cost: 5, basePower: 10 });

    const obe2 = oberon.cards.find((c: { id: string }) => c.id === 'servant.oberon.skill.sc-oberon-2');
    expect(obe2.cardFace).toMatchObject({
      typeLabel: '力量/敏捷/魔术',
      attributes: ['力量', '敏捷', '魔术'],
      cost: 3,
      basePower: {
        formula: { formulaRef: 'card.storedValue', id: 'first_activation_round' },
        printedExpression: 'X',
      },
    });
    expect(obe2.verification?.implementationStatus).toBeUndefined();

    const avenger = oberon.cards.find((c: { id: string }) => c.id === 'card.x-avenger');
    expect(avenger.cardFace).toMatchObject({ typeLabel: '特殊', attributes: ['特殊'], cost: 1, basePower: 0 });
    expect(avenger.printedText).toContain('战斗阶段：你的其余攻击威力+1');
    expect(avenger.abilities.length).toBeGreaterThanOrEqual(2);

    const hokusai = readServant('hokusai');
    expect(loadAuthoringJson(hokusai).report).toEqual([]);
    expect(hokusai.cards.find((c: { id: string }) => c.id === 'servant.hokusai.skill.sc-hokusai-2').cardFace).toMatchObject({ cost: 7, basePower: 8 });
    expect(hokusai.cards.find((c: { id: string }) => c.id === 'servant.hokusai.skill.sc-hokusai-3').cardFace).toMatchObject({ cost: 4, basePower: 5 });

    const ozymandias = readServant('ozymandias');
    expect(loadAuthoringJson(ozymandias).report).toEqual([]);
    expect(ozymandias.cards.find((c: { id: string }) => c.id === 'servant.ozymandias.skill.sc-ozymandias-3').cardFace).toMatchObject({ cost: 0, basePower: 8 });

    const stheno = readServant('stheno');
    expect(loadAuthoringJson(stheno).report).toEqual([]);
    const sth2 = stheno.cards.find((c: { id: string }) => c.id === 'servant.stheno.skill.sc-stheno-2');
    expect(sth2.printedText).toContain('获得4点战果');
    const winReward = sth2.abilities.find((a: { id: string }) => a.id === 'goddess-smile-win-reward.settle');
    expect(winReward.effects[0].amount).toBe(4);
  });

  it('fixes Tesla S2 (PASSIVE-SOURCE-ACTIVE-02), Ibaraki S1 (B9-01), Hokusai S4 (B9-09) in production pack & MatchSession', () => {
    const tesla = readServant('tesla');
    expect(loadAuthoringJson(tesla).report).toEqual([]);
    const teslaOverload = tesla.cards
      .find((c: { id: string }) => c.id === 'servant.tesla.skill.sc-tesla-2')
      .abilities.find((a: { id: string }) => a.id === 'sc-tesla-2.overload-defeat');
    expect(teslaOverload.activation.requiresSourceState).toBeUndefined();

    const ibaraki = readServant('ibaraki');
    expect(loadAuthoringJson(ibaraki).report).toEqual([]);
    const iba1 = ibaraki.cards
      .find((c: { id: string }) => c.id === 'servant.ibaraki.skill.sc-ibaraki-1')
      .abilities.find((a: { id: string }) => a.id === 'great-river-ogre-rampage');
    expect(iba1.kind).toBe('phase_action');
    expect(iba1.activation).toEqual({ phase: 'action', opens: 'controller_action_window' });

    const hokusai = readServant('hokusai');
    expect(loadAuthoringJson(hokusai).report).toEqual([]);
    const hok4 = hokusai.cards
      .find((c: { id: string }) => c.id === 'servant.hokusai.skill.sc-hokusai-4')
      .abilities.find((a: { id: string }) => a.id === 'sc-hokusai-4.outer-god-life');
    expect(hok4.kind).toBe('forced_trigger');
    expect(hok4.activation).toEqual({ trigger: 'on_card_played', requiresSourceState: 'active' });

    const pack = compiledPack();
    const session = createMatchSession({
      // Seed 20261201: exact successful main roster, independent of catalog admissions.
      startingMasterIds: ['master.kayneth','master.bazett','master.zouken','master.sion','master.ryuunosuke','master.caren','master.amakusa'],
      startingServantIds: ['servant.ibaraki','servant.tesla','servant.euryale','servant.ozymandias','servant.stheno','servant.hokusai','servant.oberon'],
      preserveRosterOrder: true, randomizeInitialSeats: false,
      humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
      seed: 20261201,
    });
    const state = session.state;
    state.abilityRuntime!.pack = pack;
    for (const p of state.players) {
      p.locationId = 'miyama_town';
      p.mana = 12;
    }

    // Tesla skill-zone passive overflow reaction active without playing sc-tesla-2
    const oppOfTesla = state.players.find(p => p.servantCardId !== 'servant.tesla')!;
    expect(hasStorageManaOverflowReaction(state, oppOfTesla.id)).toBe(true);

    // Hokusai S4 immediate +6 on play (deduped when controller is Hokusai)
    const hokPlayer = state.players.find(p => p.servantCardId === 'servant.hokusai')!;
    const hokOgl = state.cards.find(c => c.ownerPlayerId === hokPlayer.id && c.definitionId === 'servant.hokusai.skill.sc-hokusai-4')!;
    const hokBasic = state.cards.find(
      c => c.controllerPlayerId === hokPlayer.id && c.instanceId !== hokOgl.instanceId && pack.cards[c.definitionId]?.cardType === 'basic_attack' && pack.cards[c.definitionId]!.cardFace.cost === 0,
    )!;
    hokOgl.zone = 'hand';
    hokBasic.zone = 'hand';
    state.abilityRuntime!.hostRequests = [];
    state.abilityRuntime!.responseWindows = [];
    delete state.abilityRuntime!.pendingDecision;
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: hokPlayer.seat, startingSeat: hokPlayer.seat };
    state.modeState = {};
    initializeActionTurns(state);
    expect(session.dispatchPlayerAction(hokPlayer.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(hokPlayer.id, { type: 'stage_attack_card', cardInstanceId: hokOgl.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(hokPlayer.id, { type: 'stage_attack_card', cardInstanceId: hokBasic.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(hokPlayer.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
    expect(roundTotalPowerAdjustment(state, hokPlayer.id)).toBe(6);
  });

  it('verifies Oberon S2 first-activation X power & B9-04 Euryale divine-core.remote requires action declaration', () => {
    const pack = compiledPack();
    const session = createMatchSession({
      startingMasterIds: referenceSevenMasters,
      startingServantIds: ['oberon', 'euryale', 'tesla', 'ibaraki', 'hokusai', 'stheno', 'ozymandias'].map(s => `servant.${s}`),
      humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
      seed: 20261201,
    });
    finishOpening(session);
    const state = session.state;
    state.abilityRuntime!.pack = pack;

    // 1. Oberon S2 first activation at round 2 -> X = 2 power
    const obePlayer = state.players.find(p => p.servantCardId === 'servant.oberon')!;
    const obe2 = state.cards.find(c => c.ownerPlayerId === obePlayer.id && c.definitionId === 'servant.oberon.skill.sc-oberon-2')!;
    const obeBasic = state.cards.find(
      c => c.controllerPlayerId === obePlayer.id && c.instanceId !== obe2.instanceId && pack.cards[c.definitionId]?.cardType === 'basic_attack' && pack.cards[c.definitionId]!.cardFace.cost === 0,
    )!;
    for (const p of state.players) {
      p.locationId = 'miyama_town';
      p.mana = 12;
    }
    obe2.zone = 'hand';
    obeBasic.zone = 'hand';
    state.abilityRuntime!.hostRequests = [];
    state.abilityRuntime!.responseWindows = [];
    delete state.abilityRuntime!.pendingDecision;
    state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: obePlayer.seat, startingSeat: obePlayer.seat };
    state.modeState = {};
    initializeActionTurns(state);
    expect(session.dispatchPlayerAction(obePlayer.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(obePlayer.id, { type: 'stage_attack_card', cardInstanceId: obe2.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(obePlayer.id, { type: 'stage_attack_card', cardInstanceId: obeBasic.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(obePlayer.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
    // Quote intrinsic X separately from this seed's live situation and public event.
    expect(calculateCardPower(state, obe2.instanceId, 0).value).toBe(2);
    const steps: import('../../src/ability/types').CardPowerStep[] = [];
    expect(calculateCardPower(state, obe2.instanceId, undefined, undefined, [], steps).value).toBe(4);
    expect(steps.map(({ stage, before, after }) => [stage, before, after])).toEqual([
      ['base', 2, 2], ['situation', 2, 3], ['event', 3, 4],
    ]);
    expect(steps[2]?.eventSource?.definitionId).toBe('event.waxing_moon_ritual.edo');

    // 2. B9-04: Euryale divine-core.remote must NOT double terrain until declared in action phase
    const eurPlayer = state.players.find(p => p.servantCardId === 'servant.euryale')!;
    const core = state.cards.find(c => c.ownerPlayerId === eurPlayer.id && c.definitionId === 'card.x-divine-core')!;
    eurPlayer.locationId = 'miyama_town';
    core.zone = 'attack_area';
    state.abilityRuntime!.cardState[core.instanceId] = { active: true, faceDown: false, playedRound: 2 };
    state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: eurPlayer.seat, startingSeat: eurPlayer.seat };
    state.modeState = {
      actionTurns: { version: 1, round: 2, byPlayer: { [eurPlayer.id]: { movement: 'skipped', regularPlay: 'complete' } } },
      terrainBonuses: [{ playerId: eurPlayer.id, locationId: 'miyama_town', bonus: 3, layer: 'base' }],
    };

    const terrainBefore = currentDeploymentBonus(state, eurPlayer.id);
    expect(terrainBefore).toBe(3);
    const act = session.dispatchPlayerAction(eurPlayer.id, {
      type: 'activate_ability',
      cardInstanceId: core.instanceId,
      abilityId: 'divine-core.remote',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const terrainAfter = currentDeploymentBonus(state, eurPlayer.id);
    expect(terrainAfter).toBe(terrainBefore * 2);

    // 3. Oberon S3 (sc-oberon-3.ruler-binding) requires active source state (cannot fire from skill zone)
    const obe3 = state.cards.find(c => c.ownerPlayerId === obePlayer.id && c.definitionId === 'servant.oberon.skill.sc-oberon-3')!;
    obe3.zone = 'skill';
    state.abilityRuntime!.cardState[obe3.instanceId] = { active: false, faceDown: false, playedRound: 2 };
    state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: obePlayer.seat, startingSeat: obePlayer.seat };
    state.modeState = { actionTurns: { version: 1, round: 2, byPlayer: { [obePlayer.id]: { movement: 'skipped', regularPlay: 'complete' } } } };
    expect(session.dispatchPlayerAction(obePlayer.id, {
      type: 'activate_ability',
      cardInstanceId: obe3.instanceId,
      abilityId: 'sc-oberon-3.ruler-binding',
    }).ok).toBe(false);

    seedPaidRulerPlay(state, obePlayer.id, 'servant.oberon.skill.sc-oberon-3');
    const rulerAct = session.dispatchPlayerAction(obePlayer.id, {
      type: 'activate_ability',
      cardInstanceId: obe3.instanceId,
      abilityId: 'sc-oberon-3.ruler-binding',
    });
    expect(rulerAct.ok, JSON.stringify(rulerAct.rejection)).toBe(true);
  });
});
