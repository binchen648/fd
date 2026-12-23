import { expect, it } from 'vitest';
import { dispatchAbilityCommand, initializeActionTurns } from '../../src/ability/interpreter';
import type { AlicePhantom } from '../../src/ability/alice-play-and-loss';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { applyDefeatStatus } from '../../src/phases/battle-phase';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';

const auth = { persistenceSecret: 'frozen-shared-restrictions-test', persistenceScope: 'frozen-shared-restrictions' };
const alice = 'master.alice';
const target = 'p1';
const caster = 'p2';
const helena = ['servant.helena.skill.sc-helena-3', 'mana-synchronization'] as const;
const sasaki = ['servant.sasaki.skill.sc-sasaki-2', 'sc-sasaki-2.same-battlefield-silence'] as const;
const tomoe = 'servant.tomoe.skill.sc-tomoe-2';
const card = (m: ReturnType<typeof createMatchSession>, player: string, definition: string) => {
  const c = m.state.cards.find(c => c.ownerPlayerId === player && c.definitionId === definition);
  expect(c, definition).toBeDefined();
  return c!;
};
const player = (m: ReturnType<typeof createMatchSession>, id: string) => m.state.players.find(p => p.id === id)!;
const prioritize = (m: ReturnType<typeof createMatchSession>, id: string) => { m.state.round.prioritySeat = player(m, id).seat; };
function active(m: ReturnType<typeof createMatchSession>, id: string, definition: string) {
  const c = card(m, id, definition);
  c.zone = 'attack_area';
  c.visibility = { scope: 'public' };
  m.state.abilityRuntime!.cardState[c.instanceId] = { active: true, faceDown: false, playedRound: m.state.round.roundNumber };
  return c;
}
function fixture(source: typeof helena | typeof sasaki) {
  const m = afterKiritsuguSetup(createMatchSession({
    ...auth, seed: 6027, preserveRosterOrder: true, humanPlayerIds: humans,
    startingMasterIds: [alice, ...referenceSevenMasters.slice(0, 6)],
    startingServantIds: ['servant.tomoe', source[0].split('.skill.')[0]!, ...referenceSevenServants.slice(0, 5)],
  }));
  finishOpening(m);
  const s = m.state;
  for (const p of s.players) p.locationId = p.id === target ? 'miyama_town' : 'magic_workshop';
  s.round = { ...s.round, roundNumber: 2, activePhase: 'advance', prioritySeat: player(m, target).seat };
  (s as unknown as { modeState: Record<string, unknown> }).modeState = {
    ...(s as unknown as { modeState?: Record<string, unknown> }).modeState,
    cardPlayForbids: [],
  };
  const origin = card(m, target, alice + '.skill.s1');
  expect(m.dispatchPlayerAction(target, { type: 'activate_ability', cardInstanceId: origin.instanceId, abilityId: 'alice.s1.deploy' }).ok).toBe(true);
  const d = s.abilityRuntime!.pendingDecision!;
  expect(m.dispatchPlayerAction(target, { type: 'choose_target', decisionId: d.id, selectedIds: ['shinto'] }).ok).toBe(true);
  player(m, caster).locationId = 'shinto';
  player(m, target).mana = 20;
  s.round.activePhase = 'action';
  initializeActionTurns(s);
  const attack = active(m, caster, source[0]);
  const command = { type: 'activate_ability' as const, cardInstanceId: attack.instanceId, abilityId: source[1] };
  return { m, command };
}
function tokens(m: ReturnType<typeof createMatchSession>, key: string) {
  return m.getPlayerView(target).players.find(p => p.id === target)?.tokens?.filter(t => t.id === key) ?? [];
}

it('P01-05 applies Helena to an exact shared location, not before declaration or after both pawns leave', () => {
  const { m, command } = fixture(helena);
  const attack = card(m, target, tomoe);
  m.state.abilityRuntime!.cardState[attack.instanceId] = { active: false, faceDown: true, playedRound: 0 };
  prioritize(m, target);
  const skip = dispatchAbilityCommand(m.state, target, { type: 'skip_normal_move' });
  expect(skip.ok, JSON.stringify(skip.rejection)).toBe(true);
  const quoted = { type: 'stage_attack_card' as const, cardInstanceId: attack.instanceId };
  expect(tokens(m, 'aura.forbid_facedown_skill')).toHaveLength(0);
  // Clone only to exercise the counterfactual without consuming the real attack.
  const prior = dispatchAbilityCommand(structuredClone(m.state), target, quoted);
  expect(prior.ok, JSON.stringify(prior.rejection)).toBe(true);
  prioritize(m, caster);
  expect(m.dispatchPlayerAction(caster, command).ok).toBe(true);
  const saved = restoreMatchSession(m.serializeSession(), auth);
  prioritize(saved, target);
  const blocked = dispatchAbilityCommand(saved.state, target, quoted);
  expect(blocked.rejection?.code).toBe('play_forbidden');
  expect(tokens(saved, 'aura.forbid_facedown_skill')).toHaveLength(1);
  const faceUp = structuredClone(saved.state);
  faceUp.abilityRuntime!.cardState[attack.instanceId]!.faceDown = false;
  faceUp.abilityRuntime!.cardState[attack.instanceId]!.revealedByFaceUpPlay = true;
  expect(dispatchAbilityCommand(faceUp, target, quoted).ok).toBe(true);
  player(saved, caster).locationId = 'recon';
  expect(tokens(saved, 'aura.forbid_facedown_skill')).toHaveLength(0);
  expect(dispatchAbilityCommand(saved.state, target, quoted).ok).toBe(true);
});

it('P01-07 silences one shared seat when the phantom alone is in Sasaki’s battle, across signed restore', () => {
  const { m, command } = fixture(sasaki);
  const seal = card(m, target, alice + '.command-spell');
  prioritize(m, target);
  const sealCommand = m.getPlayerView(target).legalActions.find(a => a.type === 'activate_ability' && a.cardInstanceId === seal.instanceId);
  expect(sealCommand).toBeDefined();
  expect(tokens(m, 'aura.sasaki.silence')).toHaveLength(0);
  prioritize(m, caster);
  expect(m.dispatchPlayerAction(caster, command).ok).toBe(true);
  const saved = restoreMatchSession(m.serializeSession(), auth);
  prioritize(saved, target);
  expect(m.state.players.find(p => p.id === target)?.locationId).toBe('miyama_town');
  expect(tokens(saved, 'aura.sasaki.silence')).toHaveLength(1);
  const before = player(saved, target).commandSpells;
  expect(saved.getPlayerView(target).legalActions).not.toContainEqual(sealCommand);
  expect(saved.dispatchPlayerAction(target, sealCommand!).rejection?.code).toBe('ability_forbidden_by_sasaki');
  expect(player(saved, target).commandSpells).toBe(before);

  const source = active(saved, target, tomoe);
  saved.state.round.activePhase = 'battle';
  const terrain = { type: 'activate_ability' as const, cardInstanceId: source.instanceId, abilityId: 'sc-tomoe-2.double-terrain' };
  expect(saved.dispatchPlayerAction(target, terrain).rejection?.code).toBe('ability_forbidden_by_sasaki');
  player(saved, caster).locationId = 'magic_workshop';
  expect(tokens(saved, 'aura.sasaki.silence')).toHaveLength(0);
  expect(saved.getPlayerView(target).legalActions).toContainEqual(expect.objectContaining(terrain));

  // A valid grouped battlefield can contain the two distinct physical fields.
  const mode = (saved.state as typeof saved.state & {
    modeState: { alicePhantoms: Record<string, AlicePhantom>; moonMerge?: { round: number; other: 'shinto'; source: string } };
  }).modeState;
  mode.alicePhantoms[target]!.location = 'moon_holy_grail';
  mode.moonMerge = { round: saved.state.round.roundNumber, other: 'shinto', source: 'fixture-merge' };
  player(saved, caster).locationId = 'shinto';
  expect(tokens(saved, 'aura.sasaki.silence')).toHaveLength(1);
  expect(saved.dispatchPlayerAction(target, terrain).rejection?.code).toBe('ability_forbidden_by_sasaki');
});


it('formal Luck must be used in battle, and Second Blade prevents its use without granting immunity', () => {
  const abilityId = 'basic.luck.immune-to-defeat';
  const run = (silenced: boolean) => {
    const { m, command } = fixture(sasaki);
    // Both Alice locations are in the same combat, so this does not test the
    // independent ruling for a pair split across two battlefields.
    player(m, target).locationId = 'shinto';
    if (silenced) {
      prioritize(m, caster);
      expect(m.dispatchPlayerAction(caster, command).ok).toBe(true);
    }
    const luck = active(m, target, 'basic.luck');
    m.state.round.activePhase = 'battle';
    prioritize(m, target);
    const activate = { type: 'activate_ability' as const, cardInstanceId: luck.instanceId, abilityId };
    const applyIndependentDefeat = (state: typeof m.state) =>
      applyDefeatStatus(state, target).players.find(p => p.id === target)!.statusEffects ?? [];
    return { m, luck, activate, applyIndependentDefeat };
  };

  const free = run(false);
  expect(free.m.getPlayerView(target).legalActions).toContainEqual(expect.objectContaining(free.activate));
  expect(free.applyIndependentDefeat(free.m.state)).toContain('defeated');
  expect(free.m.dispatchPlayerAction(target, free.activate).ok).toBe(true);
  const restored = restoreMatchSession(free.m.serializeSession(), auth);
  expect(free.applyIndependentDefeat(restored.state)).not.toContain('defeated');
  restored.state.abilityRuntime!.cardState[free.luck.instanceId]!.active = false;
  expect(free.applyIndependentDefeat(restored.state)).toContain('defeated');

  const sealed = run(true);
  expect(sealed.m.getPlayerView(target).legalActions).not.toContainEqual(expect.objectContaining(sealed.activate));
  expect(sealed.m.dispatchPlayerAction(target, sealed.activate).rejection?.code).toBe('ability_forbidden_by_sasaki');
  expect(sealed.applyIndependentDefeat(sealed.m.state)).toContain('defeated');
});
