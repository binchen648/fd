import { expect, it } from 'vitest';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, getLegalActions, initializeActionTurns } from '../../src/ability/interpreter';

const servants = ['servant.artoriac', 'servant.musashi', 'servant.hokusai', 'servant.boudica'] as const;
type Servant = typeof servants[number];
const cardIds: Record<Servant, string> = {
  'servant.artoriac': 'servant.artoriac.skill.sc-artoriac-1',
  'servant.musashi': 'servant.musashi.skill.sc-musashi-original-noble-phantasm',
  'servant.hokusai': 'servant.hokusai.skill.sc-hokusai-3',
  'servant.boudica': 'servant.boudica.skill.sc-boudica-1',
};
const wheel = cardIds['servant.boudica'];
const signature = { persistenceSecret: 'expiry-native-fixture-secret', persistenceScope: 'expiry-native-fixture-scope' };

function play(servant: Servant) {
  const session = new MatchSession({
    ...signature, seed: 17, preserveRosterOrder: true,
    startingMasterIds: ['master.kayneth', 'master.bazett', 'master.waver', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou'],
    startingServantIds: [servant, 'servant.drake', 'servant.ozymandias', 'servant.achilles', 'servant.tomoe', 'servant.kintoki', 'servant.ereshkigal'],
    humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
  });
  const s = session.state;
  const rt = () => s.abilityRuntime!;
  const internals = session as unknown as {
    resolveBattlePhase(): void;
    discardRoundAttackAreaCards(): void;
    startRound(round: number): void;
  };
  const decide = (player: string, action: Parameters<MatchSession['dispatchPlayerAction']>[1]) => {
    const res = session.dispatchPlayerAction(player, action);
    expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
  };
  const finishDecisions = () => {
    for (let i = 0; i < 25; i++) {
      const d = rt().pendingDecision, w = rt().responseWindows[0];
      if (d) decide(d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) });
      else if (w) decide(w.controllerId, { type: 'decline_this_window', windowId: w.id });
      else return;
    }
    throw new Error('Unexpected unresolved choice loop');
  };
  finishDecisions();
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  for (const p of s.players) {
    p.locationId = ['p1', 'p2'].includes(p.id) ? 'miyama_town' : 'magic_workshop';
    p.mana = 30;
  }
  const id = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === cardIds[servant])!.instanceId;
  advanceAbilityPhase(s, 'action', 4);
  s.round.prioritySeat = 1;
  decide('p1', { type: 'skip_normal_move' });
  decide('p1', { type: 'stage_attack_card', cardInstanceId: id });
  const extra = getLegalActions(s, 'p1').find(a => a.type === 'stage_attack_card' && a.cardInstanceId !== id && !a.faceDown);
  if (extra?.type === 'stage_attack_card') decide('p1', extra);
  decide('p1', { type: 'confirm_staged_attack' });
  const zone = () => s.cards.find(c => c.instanceId === id)!.zone;
  const active = () => Boolean(rt().cardState[id]?.active);
  const ongoing = (ability: string) => rt().ongoingEffects.find(o => o.sourceCardId === id && o.abilityId === ability);
  const next = (round: number) => {
    s.round.activePhase = 'round_end';
    internals.discardRoundAttackAreaCards();
    internals.startRound(round);
  };
  expect([zone(), active()]).toEqual(['attack_area', true]);
  return { session, s, id, rt, internals, decide, finishDecisions, zone, active, ongoing, next };
}

it('武藏原宝具未赢仍残留，跨轮只移除打出时 +5', () => {
  const f = play('servant.musashi');
  const bonus = 'sc-musashi-original-noble-phantasm.played-power';
  const residual = 'sc-musashi-original-noble-phantasm.vajra-residual';
  // The real first-True-Name declaration opens Tengen before the subsequent
  // on-play callback. Its printed +5 is not settled while that choice waits.
  const tengen = f.s.cards.find(c => c.ownerPlayerId === 'p1' && c.controllerPlayerId === 'p1' &&
    c.definitionId === 'servant.musashi.skill.sc-musashi-tengen');
  expect(tengen).toBeDefined();
  const first = f.rt().pendingDecision;
  expect(first).toMatchObject({ controllerId: 'p1', context: { sourceCardId: tengen!.instanceId,
    abilityId: 'sc-musashi-tengen.first-release' } });
  expect(first!.candidates).toContain('yin');
  expect(f.ongoing(bonus)).toBeUndefined();
  f.decide('p1', { type: 'choose_target', decisionId: first!.id, selectedIds: ['yin'] });
  expect(f.rt().structuredPlayerFlagsByPlayer?.p1?.tengenFace).toBe(1);
  f.finishDecisions();
  expect(f.rt().ongoingEffects.filter(o => o.sourceCardId === f.id && o.abilityId === bonus)).toHaveLength(1);
  expect(f.ongoing(bonus)).toMatchObject({ expiresAtRound: 5, ruleModifiers: [{ definition: { value: 5 } }] });
  f.s.round.activePhase = 'action';
  f.s.round.prioritySeat = 2;
  initializeActionTurns(f.s);
  f.decide('p2', { type: 'skip_normal_move' });
  for (let i = 0; i < 2; i++) {
    const move = getLegalActions(f.s, 'p2').find(a => a.type === 'stage_attack_card' && !a.faceDown);
    if (move?.type === 'stage_attack_card') f.decide('p2', move);
  }
  f.decide('p2', { type: 'confirm_staged_attack' });
  f.finishDecisions();
  f.rt().roundTotalPowerAdjustments = { round: 4, byPlayer: { p2: 100 } };
  f.s.round.activePhase = 'battle';
  f.internals.resolveBattlePhase();
  f.finishDecisions();
  const result = f.session.battleHistory.find(row => row.winnerPlayerIds.includes('p2'));
  expect(result).toBeDefined();
  expect(result!.winnerPlayerIds).not.toContain('p1');
  expect([f.zone(), f.active()]).toEqual(['attack_area', true]);
  f.next(5);
  expect(f.ongoing(bonus)).toBeUndefined();
  expect(f.ongoing(residual)).toBeDefined();
  expect([f.zone(), f.active()]).toEqual(['attack_area', true]);
});

it('选王剑保持两个回合，到期清除其他特殊属性攻击 +2 并离场', () => {
  const f = play('servant.artoriac');
  const bonus = 'sc-artoriac-1.residual-special-power-bonus';
  expect(f.ongoing(bonus)).toMatchObject({ expiresAtRound: 6, ruleModifiers: [{ definition: { value: 2 } }] });
  f.next(5);
  expect([f.zone(), f.active()]).toEqual(['attack_area', true]);
  expect(f.ongoing(bonus)).toBeDefined();
  const restored = restoreMatchSession(JSON.parse(JSON.stringify(f.session.serializeSession())), signature);
  const restoredPhysical = () => restored.state.cards.find(c => c.instanceId === f.id)!;
  expect(restoredPhysical().zone).toBe('attack_area');
  expect(restored.state.abilityRuntime!.cardState[f.id]?.active).toBe(true);
  expect(restored.state.abilityRuntime!.ongoingEffects.some(o => o.sourceCardId === f.id && o.abilityId === bonus)).toBe(true);
  const restoredLifecycle = restored as unknown as {
    discardRoundAttackAreaCards(): void;
    startRound(round: number): void;
  };
  restored.state.round.activePhase = 'round_end';
  restoredLifecycle.discardRoundAttackAreaCards();
  restoredLifecycle.startRound(6);
  expect(restoredPhysical().zone).toBe('skill');
  expect(Boolean(restored.state.abilityRuntime!.cardState[f.id]?.active)).toBe(false);
  expect(restored.state.abilityRuntime!.ongoingEffects.some(o => o.sourceCardId === f.id && o.abilityId === bonus)).toBe(false);
  f.next(6);
  expect(f.ongoing(bonus)).toBeUndefined();
  expect([f.zone(), f.active()]).toEqual(['skill', false]);
});

it('富岳三十六景第二轮保留及减益，按独立的两轮残留期限关闭', () => {
  const f = play('servant.hokusai');
  const debuff = 'sc-hokusai-3.next-round-debuff';
  expect(f.ongoing(debuff)).toMatchObject({ starts: 'next_round', expiresAtRound: 6, ruleModifiers: [{ definition: { value: -3 } }] });
  f.next(5);
  expect([f.zone(), f.active()]).toEqual(['attack_area', true]);
  expect(f.ongoing(debuff)).toBeDefined();
  f.next(6);
  expect(f.ongoing(debuff)).toBeUndefined();
  expect([f.zone(), f.active()]).toEqual(['skill', false]);
});

it('布狄卡战车实际启用 +5 后当轮战斗结束显式关闭，而不等效果到期', () => {
  const f = play('servant.boudica');
  const id = wheel + '.power-and-arm-close';
  advanceAbilityPhase(f.s, 'battle', 4);
  f.s.round.prioritySeat = 1;
  f.decide('p1', { type: 'activate_ability', cardInstanceId: f.id, abilityId: id });
  expect(f.ongoing(id)).toMatchObject({ expiresAtRound: 5, ruleModifiers: [{ definition: { value: 5 } }] });
  f.internals.resolveBattlePhase();
  expect(f.s.round.roundNumber).toBe(4);
  expect([f.zone(), f.active()]).toEqual(['removed_from_game', false]);
  expect(f.ongoing(id)).toBeUndefined();
});
