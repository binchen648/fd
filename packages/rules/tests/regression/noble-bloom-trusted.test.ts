import { describe, expect, it } from 'vitest';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { humans, referenceSevenMasters, type Session } from '../acceptance/seven-roster-test-helpers';

const persistence = { persistenceSecret: 'noble-bloom-trusted', persistenceScope: 'noble-bloom-trusted' };

type BloomCase = {
  key: string;
  master?: string;
  servant: string;
  np: string;
  cost: number;
  ability: string;
  reward: number;
  support?: boolean;
  classDefinition?: string;
};

const cases: BloomCase[] = [
  { key: 'altera', servant: 'servant.altera', np: 'servant.altera.skill.sc-altera-1', cost: 10, ability: 'sc-altera-3.noble-bloom', reward: 2, classDefinition: 'servant.altera.skill.sc-altera-3' },
  { key: 'arthur', servant: 'servant.arthur', np: 'servant.arthur.skill.sc-arthur-1', cost: 4, ability: 'sc-arthur-3.noble-bloom', reward: 2, classDefinition: 'servant.arthur.skill.sc-arthur-3' },
  { key: 'artoria-alt', servant: 'servant.artoria-alt', np: 'servant.artoria-alt.skill.sc-artoria-alt-1', cost: 2, ability: 'sc-artoria-alt-3.noble-bloom', reward: 1, classDefinition: 'servant.artoria-alt.skill.sc-artoria-alt-3' },
  { key: 'bedivere', servant: 'servant.bedivere', np: 'servant.bedivere.skill.sc-bedivere-3', cost: 7, ability: 'sc-bedivere-1.noble-bloom', reward: 2, classDefinition: 'servant.bedivere.skill.sc-bedivere-1' },
  { key: 'gawain', servant: 'servant.gawain', np: 'servant.gawain.skill.sc-gawain-2', cost: 9, ability: 'sc-gawain-3.noble-bloom', reward: 2, classDefinition: 'servant.gawain.skill.sc-gawain-3' },
  { key: 'mordred', servant: 'servant.mordred', np: 'servant.mordred.skill.sc-mordred-2', cost: 1, ability: 'sc-mordred-3.noble-bloom', reward: 1, classDefinition: 'servant.mordred.skill.sc-mordred-3' },
  { key: 'saber', servant: 'servant.saber', np: 'servant.saber.skill.sc-saber-np', cost: 8, ability: 'sc-saber-1.noble-bloom', reward: 2, classDefinition: 'servant.saber.skill.sc-saber-1' },
  { key: 'saitou', servant: 'servant.saitou', np: 'servant.saitou.skill.sc-saitou-2', cost: 3, ability: 'sc-saitou-1.noble-bloom', reward: 1, classDefinition: 'servant.saitou.skill.sc-saitou-1' },
  { key: 'sion-support', master: 'master.sion', servant: 'servant.saber', np: 'servant.saber.skill.sc-saber-np', cost: 8, ability: 'sion.new-chaldea.magic-resistance-saber.noble-bloom', reward: 2, support: true },
];

function finishOpening(table: Session) {
  for (let i = 0; i < 40; i++) {
    const state = table.state, r = state.abilityRuntime!, d = r.pendingDecision, w = r.responseWindows[0];
    if (!d && !w) return;
    const cmd = d ? { type: 'choose_target' as const, decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) }
      : { type: 'decline_this_window' as const, windowId: w!.id };
    const result = table.dispatchPlayerAction(d?.controllerId ?? w!.controllerId, cmd);
    expect(result.ok, JSON.stringify({ cmd, rejection: result.rejection })).toBe(true);
  }
}

function setup(c: BloomCase, options: { opponent?: { servant: string; np: string }; remote?: { np: string } } = {}) {
  const masters = c.master ? [c.master, ...referenceSevenMasters.slice(1)] : referenceSevenMasters;
  const opponentServant = options.opponent?.servant ?? (c.key === 'sion-support' ? 'servant.medusa' : 'servant.iskandar');
  const otherServants = ['servant.artoria-alt', 'servant.medusa', 'servant.iskandar', 'servant.kintoki', 'servant.tomoe', 'servant.achilles', 'servant.ereshkigal', 'servant.drake']
    .filter(id => id !== c.servant && id !== opponentServant);
  const table: Session = createMatchSession({
    ...persistence,
    seed: 7331,
    humanPlayerIds: humans,
    startingMasterIds: masters,
    startingServantIds: [c.servant, opponentServant, ...otherServants].slice(0, 7),
  });
  finishOpening(table);
  const state = table.state;
  const actor = state.players.find(p => p.servantCardId === c.servant)!;
  const rival = state.players.find(p => p.servantCardId === opponentServant)!;
  const outside = state.players.find(p => p.servantCardId === 'servant.medusa' && p.id !== rival.id && p.id !== actor.id)
    ?? state.players.find(p => p.id !== actor.id && p.id !== rival.id)!;
  let classSource: string;
  if (c.support) {
    const support = {
      instanceId: `${actor.id}-master.sion.skill.new-chaldea.magic-resistance-saber`,
      definitionId: 'master.sion.skill.new-chaldea.magic-resistance-saber',
      ownerPlayerId: actor.id,
      controllerPlayerId: actor.id,
      zone: 'skill' as const,
      visibility: { scope: 'owner_only' as const, ownerPlayerId: actor.id },
    };
    state.cards.push(support);
    state.abilityRuntime!.cardState[support.instanceId] = { active: false, faceDown: false, playedRound: 1 };
    classSource = support.instanceId;
  } else {
    classSource = state.cards.find(card => card.ownerPlayerId === actor.id && card.definitionId === c.classDefinition)!.instanceId;
  }
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  for (const p of state.players) {
    p.mana = 50;
    p.locationId = p.id === actor.id || p.id === rival.id ? 'miyama_town' : p.id === outside.id ? 'shinto' : 'magic_workshop';
  }
  const send = (who: string, cmd: Record<string, unknown>) => {
    const result = table.dispatchPlayerAction(who, cmd as never);
    expect(result.ok, JSON.stringify({ cmd, rejection: result.rejection })).toBe(true);
  };
  const stage = (who: string, definition: string) => {
    const src = state.cards.find(card => card.ownerPlayerId === who && card.definitionId === definition)!;
    expect(src, definition).toBeDefined();
    state.round.prioritySeat = state.players.find(p => p.id === who)!.seat;
    send(who, { type: 'skip_normal_move' });
    send(who, { type: 'stage_attack_card', cardInstanceId: src.instanceId, faceDown: false });
    const legal = table.getPlayerView(who).legalActions.filter(a => a.type === 'stage_attack_card');
    const supplement = legal.find(a => a.faceDown)
      ?? legal.find(a => a.cardInstanceId !== src.instanceId && !a.faceDown);
    expect(supplement, JSON.stringify(legal)).toBeDefined();
    send(who, { type: 'stage_attack_card', cardInstanceId: supplement!.cardInstanceId, faceDown: !!supplement!.faceDown });
    send(who, { type: 'confirm_staged_attack' });
  };
  advanceAbilityPhase(state, 'action', 1);
  stage(actor.id, c.np);
  if (options.opponent) stage(rival.id, options.opponent.np);
  if (options.remote) stage(outside.id, options.remote.np);
  return { table, state, actorId: actor.id, rivalId: rival.id, outsideId: outside.id, classSource, send };
}

function nobleBloomAward(state: Session['state'], classSource: string): number {
  return state.abilityRuntime!.events
    .filter(e => e.sourceCardId === classSource && (e.type === 'victory_points_adjusted' || e.resource === 'victory_points'))
    .reduce((sum, e) => sum + Number(e.delta ?? 0), 0);
}

function activateAndResolve(c: BloomCase, options: Parameters<typeof setup>[1] = {}) {
  const ctx = setup(c, options);
  advanceAbilityPhase(ctx.state, 'battle', 1);
  ctx.state.round.prioritySeat = ctx.state.players.find(p => p.id === ctx.actorId)!.seat;
  const before = ctx.state.players.find(p => p.id === ctx.actorId)!.vp;
  const action = ctx.table.getPlayerView(ctx.actorId).legalActions.find(a =>
    a.type === 'activate_ability' && a.cardInstanceId === ctx.classSource && a.abilityId === c.ability);
  expect(action, JSON.stringify(ctx.table.getPlayerView(ctx.actorId).legalActions)).toBeDefined();
  ctx.send(ctx.actorId, action as never);
  expect(ctx.state.players.find(p => p.id === ctx.actorId)!.vp).toBe(before);
  expect(ctx.table.getPlayerView(ctx.actorId).legalActions.some(a =>
    a.type === 'activate_ability' && a.cardInstanceId === ctx.classSource && a.abilityId === c.ability)).toBe(false);
  const restored = restoreMatchSession(ctx.table.serializeSession(), persistence);
  (restored as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  return { ...ctx, restored, before };
}

describe('Noble Bloom unified combat declaration and trusted battle result', () => {
  it.each(cases)('$key declares in combat and auto-awards after the trusted battle result', (c) => {
    const { restored, classSource } = activateAndResolve(c);
    expect(nobleBloomAward(restored.state, classSource)).toBe(c.reward);
    expect(restored.state.abilityRuntime!.responseWindows.filter(w => w.choices.some(choice =>
      choice.cardInstanceId === classSource && choice.abilityId.startsWith(c.ability)))).toEqual([]);
  });

  it('does not award without a combat declaration', () => {
    const c = cases[1]!;
    const { table, state, classSource } = setup(c);
    advanceAbilityPhase(state, 'battle', 1);
    (table as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    expect(nobleBloomAward(state, classSource)).toBe(0);
  });

  it('does not score when an opponent played a higher-cost Noble Phantasm in the same battle', () => {
    const c = cases[1]!; // Arthur cost 4
    const { restored, classSource } = activateAndResolve(c, { opponent: { servant: 'servant.iskandar', np: 'servant.iskandar.skill.sc-iskandar-np' } });
    expect(nobleBloomAward(restored.state, classSource)).toBe(0);
  });

  it('does not score for Sion 对魔力 when an opponent has a higher-cost Noble Phantasm', () => {
    const c = cases[8]!; // Sion support, own saber NP cost 8
    const { restored, classSource } = activateAndResolve(c, { opponent: { servant: 'servant.medusa', np: 'servant.medusa.skill.sc-medusa-np' } });
    expect(nobleBloomAward(restored.state, classSource)).toBe(0);
  });

  it('ignores a remote high-cost Noble Phantasm outside the trusted battle participants', () => {
    const c = cases[1]!; // Arthur cost 4; remote Medusa cost 9 is at shinto
    const { restored, classSource } = activateAndResolve(c, { remote: { np: 'servant.medusa.skill.sc-medusa-np' } });
    expect(nobleBloomAward(restored.state, classSource)).toBe(2);
  });

  it('clears the round-scoped noble phantasm ledger at the next round and never scores from a stale ledger alone', () => {
    const c = cases[1]!;
    const { state, actorId } = setup(c);
    state.abilityRuntime!.noblePhantasmCostsThisRound[actorId] = [{ cardId: 'stale-np', cost: 9 }];
    advanceAbilityPhase(state, 'preparation', 2);
    expect(state.abilityRuntime!.noblePhantasmCostsThisRound).toEqual({});
  });
});
