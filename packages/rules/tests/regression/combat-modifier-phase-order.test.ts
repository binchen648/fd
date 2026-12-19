import { expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { calculateCardPower, dispatchAbilityCommand } from '../../src/ability/interpreter';

it.each([
  ['saitou', 'sc-saitou-3', 'strength', 1, 0, undefined],
  ['passionlip', 'sc-passionlip-3', 'cap', 2, 9, '杜尔迦之甲'],
  ['passionlip', 'sc-passionlip-3', 'reversed', 2, 0, '杜尔迦之甲'],
] as const)('classifies %s %s %s after same-card combat growth', (owner, skill, variant, count, expected, label) => {
  const s = createMatchSession({ seed: 20261210,
    startingServantIds: ['servant.muramasa', 'servant.' + owner, 'servant.jeanne', 'servant.kagetora',
      'servant.oberon', 'servant.tomoe', 'servant.kintoki'],
    humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
  }).state;
  const muramasa = s.players.find(p => p.servantCardId === 'servant.muramasa')!;
  const other = s.players.find(p => p.servantCardId === 'servant.' + owner)!;
  const md = (s as typeof s & { modeState: Record<string, unknown> }).modeState;
  delete md.roundOpening; delete md.matchReveal;
  const runtime = s.abilityRuntime!;
  delete s.abilityRuntime!.pendingDecision; runtime.responseWindows = []; runtime.hostRequests = [];
  s.round.activePhase = 'battle'; s.round.prioritySeat = muramasa.seat;
  muramasa.locationId = other.locationId = 'shinto'; other.mana = 10;
  const owned = (id: string, suffix: string) => s.cards.find(c => c.ownerPlayerId === id && c.definitionId.endsWith(suffix))!;
  const growing = owned(muramasa.id, 'sc-muramasa-2');
  const secondary = owned(muramasa.id, 'card.cardb1');
  const modifier = owned(other.id, skill);
  const strength = owned(other.id, 'card.cardb1');
  for (const c of [growing, secondary, strength, ...(owner === 'passionlip' ? [modifier] : [])]) {
    c.zone = 'attack_area'; c.visibility = { scope: 'public' };
    runtime.cardState[c.instanceId] = { active: true, faceDown: false, reversed: c === modifier && variant === 'reversed', playedRound: s.round.roundNumber };
  }
  const act = (actor: string, cardInstanceId: string, abilityId: string) =>
    dispatchAbilityCommand(s, actor, { type: 'activate_ability', cardInstanceId, abilityId });
  const pick = (ids: string[]) => {
    const d = s.abilityRuntime!.pendingDecision!;
    expect(dispatchAbilityCommand(s, d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: ids }).rejection)
      .toBeUndefined();
  };
  const removals = s.cards.filter(c => c.ownerPlayerId === muramasa.id && c !== growing && c !== secondary &&
    runtime.pack.cards[c.definitionId]?.cardType === 'basic_attack' &&
    runtime.pack.cards[c.definitionId]?.cardFace.basePower === 4).slice(0, count);
  expect(removals).toHaveLength(count);
  for (const c of removals) c.zone = 'hand';
  expect(act(muramasa.id, growing.instanceId, 'servant.muramasa.skill.sc-muramasa-2.tameshigiri').rejection).toBeUndefined();
  pick(removals.map(c => c.instanceId));
  expect(calculateCardPower(s, growing.instanceId, 0).value).toBe(3 + 4 * count);
  s.round.prioritySeat = other.seat;
  if (owner === 'saitou') s.cards.find(c => c.instanceId === secondary.instanceId)!.zone = 'hand'; // the opposed basic must not match Saitou's.
  expect(act(other.id, modifier.instanceId, skill + '.' + variant).rejection).toBeUndefined();
  if (variant === 'reversed') {
    for (let step = 0; step < 7 && s.abilityRuntime!.pendingDecision; step++) {
      const d = s.abilityRuntime!.pendingDecision;
      pick([d.controllerId === muramasa.id ? secondary.instanceId : d.candidates[0]!]);
    }
    expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  }
  const trace: NonNullable<Parameters<typeof calculateCardPower>[5]> = [];
  expect(calculateCardPower(s, growing.instanceId, 0, undefined, [], trace).value).toBe(expected);
  expect(trace.at(-1)).toMatchObject({ stage: 'battle', labelZh: label ? '战斗阶段：《' + label + '》' : '战斗阶段修正', before: 3 + 4 * count, after: expected });
});
