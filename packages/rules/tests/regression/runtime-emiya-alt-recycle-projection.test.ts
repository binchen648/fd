import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { advanceAbilityPhase, initializeAbilityRuntime, initializeActionTurns, projectAbilityState } from '../../src/ability/interpreter';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';

const hero = 'servant.emiya-alt';
const seats = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const skills = ['1', '2', '3'].map(n => hero + '.skill.sc-emiya-alt-' + n);
const cfg = { persistenceSecret: 'b4-emiya-alt-executable', persistenceScope: 'b4:emiya-alt-executable' };

function setup(discardCount = 0, secondBasic = false) {
  const m = afterKiritsuguSetup(createMatchSession({
    seed: 20261207,
    humanPlayerIds: seats,
    startingServantIds: [hero, 'servant.kagetora', 'servant.jaguarman', 'servant.diarmuid', 'servant.angra', 'servant.enkidu', 'servant.gil'],
    ...cfg,
  }));
  const s = m.state;
  const p = s.players.find(player => player.servantCardId === hero)!;
  const other = s.players.find(player => player.id !== p.id)!;
  const remote = s.players.find(player => player.id !== p.id && player.id !== other.id)!;
  const ownSkills = s.cards.filter(c => c.ownerPlayerId === p.id && c.zone === 'skill' && c.definitionId.startsWith(hero + '.')).map(c => c.definitionId).sort();
  expect(ownSkills).toEqual(skills);
  expect(s.cards.filter(c => c.ownerPlayerId === p.id && ['hand', 'deck'].includes(c.zone))).toHaveLength(12);
  s.modeState = {};
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  s.round = { roundNumber: 1, activePhase: 'action', prioritySeat: p.seat };
  for (const actor of s.players) {
    actor.mana = 12;
    actor.locationId = [p.id, other.id].includes(actor.id) ? 'shinto' : 'miyama_town';
  }
  const row = (instanceId: string, definitionId: string, ownerPlayerId: string, zone: 'hand' | 'discard') => ({
    instanceId,
    definitionId,
    ownerPlayerId,
    controllerPlayerId: ownerPlayerId,
    zone,
    visibility: { scope: 'owner_only' as const, ownerPlayerId },
  });
  s.cards = s.cards.filter(c => !((c.ownerPlayerId === p.id && ['hand', 'discard'].includes(c.zone)) || (c.ownerPlayerId === other.id && c.zone === 'discard')));
  if (secondBasic) s.cards.push(row('basic-b', 'card.carda1', p.id, 'hand'));
  s.cards.push(
    row('basic-a', 'basic.luck', p.id, 'hand'),
    row('remote-magic', 'card.carda1', remote.id, 'discard'),
    row('non-matching', 'card.cardq1', other.id, 'discard'),
  );
  for (let i = 0; i < discardCount; i++) s.cards.push(row('magic-' + i, 'card.carda1', other.id, 'discard'));
  const instances = skills.map(id => s.cards.find(c => c.ownerPlayerId === p.id && c.zone === 'skill' && c.definitionId === id)!.instanceId);
  const pack = s.abilityRuntime!.pack;
  delete s.abilityRuntime;
  initializeAbilityRuntime(s, pack);
  initializeActionTurns(s);
  s.modeState = { ...s.modeState, actionTurns: { version: 1, round: 1, byPlayer: { [p.id]: { movement: 'moved', regularPlay: 'pending' } } } };
  const act = (action: Parameters<typeof m.dispatchPlayerAction>[1], ok = true, session = m, who = p.id) => {
    const result = session.dispatchPlayerAction(who, action);
    expect(result.ok, JSON.stringify({ action, who, rejection: result.rejection, legal: projectAbilityState(session.state, who).legalActions })).toBe(ok);
  };
  const choose = (ids: string[], ok = true, session = m, who = p.id) =>
    act({ type: 'choose_target', decisionId: session.state.abilityRuntime!.pendingDecision!.id, selectedIds: ids }, ok, session, who);
  const stage = (id: string, ok = true) => act({ type: 'stage_attack_card', cardInstanceId: id }, ok);
  const zone = (id: string, session = m) => session.state.cards.find(c => c.instanceId === id)?.zone;
  return { m, s, p, other, remote, instances, act, choose, stage, zone, row };
}

it.each([[0, '魔术'], [3, '魔术'], [4, '魔术'], [1, '迅捷']] as const)(
  'Emiya Alter S2 recycles only selected attribute from a live battle participant (%i, %s)',
  (count, attribute) => {
    const x = setup(attribute === '迅捷' ? 0 : count);
    const { m, s, p, other, remote, instances, act, choose, stage, zone } = x;
    if (attribute === '迅捷') {
      s.cards.push(x.row('magic-0', 'card.cardq1', other.id, 'discard'));
      s.cards.find(card => card.instanceId === 'non-matching')!.definitionId = 'basic.luck';
    }
    stage(instances[1]!);
    stage('basic-a');
    act({ type: 'confirm_staged_attack' });
    const use = { type: 'activate_ability', cardInstanceId: instances[1]!, abilityId: 'sc-emiya-alt-2.recycle-discard' } as const;
    act(use, false);
    advanceAbilityPhase(s, 'battle');
    s.round.prioritySeat = p.seat;
    expect(projectAbilityState(s, p.id).cards.find(c => c.instanceId === 'non-matching')?.definitionId).toBeUndefined();
    act(use);
    choose([attribute]);
    const restored = restoreMatchSession(m.serializeSession(), cfg);
    const d = restored.state.abilityRuntime!.pendingDecision!;
    expect(d.candidates.sort()).toEqual([p.id, other.id].sort());
    choose([remote.id], false, restored);
    choose([other.id], true, restored);
    const final = restoreMatchSession(restored.serializeSession(), cfg);
    for (let i = 0; i < count; i++) expect(zone('magic-' + i, final)).toBe('deck');
    expect(zone('non-matching', final)).toBe('discard');
    expect(zone('remote-magic', final)).toBe('discard');
    const rt = final.state.abilityRuntime!;
    const reveal = rt.events.find(e => e.type === 'discard_pile_revealed')!;
    expect(reveal.revealedCards?.length).toBe(count + 1);
    expect(projectAbilityState(final.state, p.id).cards.some(c => c.instanceId === 'magic-0')).toBe(false);
    const mods = rt.ongoingEffects.filter(e => e.abilityId === use.abilityId).flatMap(e => e.ruleModifiers).map(mod => mod.definition.value);
    expect(mods).toEqual(count ? [count * 2] : []);
    expect(projectAbilityState(final.state, p.id).players.find(pl => pl.id === other.id)?.effectDefeated === true).toBe(count >= 4);
    const duplicate = final.dispatchPlayerAction(p.id, { type: 'choose_target', decisionId: d.id, selectedIds: [other.id] });
    expect(duplicate.ok).toBe(false);
  },
);

it('Emiya Alter S3 keeps additional play atomic: exact own discard payment, stale rollback, and acquired attributes', () => {
  const { m, s, p, other, instances, act, choose, stage, zone, row } = setup(0, true);
  stage('basic-a');
  stage('basic-b');
  stage(instances[2]!, false);
  s.cards.push(row('own-magic', 'card.carda1', p.id, 'discard'), row('own-quick', 'card.cardq1', p.id, 'discard'));
  stage(instances[2]!);
  choose([]);
  expect(zone('own-magic')).toBe('discard');
  stage(instances[2]!);
  const d = s.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toEqual(['own-magic', 'own-quick']);
  expect(projectAbilityState(s, other.id).pendingDecision).toBeUndefined();
  expect(s.players.find(player => player.id === p.id)?.mana).toBe(12);
  const restored = restoreMatchSession(m.serializeSession(), cfg);
  choose(['own-magic', 'own-magic'], false, restored);
  choose(['own-magic', 'non-matching'], false, restored);
  choose(['own-magic', 'own-quick'], true, restored);
  expect(zone('own-magic', restored)).toBe('discard');
  const staged = restoreMatchSession(restored.serializeSession(), cfg);
  const stale = restoreMatchSession(restored.serializeSession(), cfg);
  stale.state.cards.find(card => card.instanceId === 'own-quick')!.zone = 'deck';
  act({ type: 'confirm_staged_attack' }, false, stale);
  expect(zone('own-magic', stale)).toBe('discard');
  expect(stale.state.players.find(player => player.id === p.id)?.mana).toBe(12);
  act({ type: 'confirm_staged_attack' }, true, staged);
  expect(zone('own-magic', staged)).toBe('removed_from_game');
  expect(zone('own-quick', staged)).toBe('removed_from_game');
  expect(zone('non-matching', staged)).toBe('discard');
  expect(zone(instances[2]!, staged)).toBe('attack_area');
  expect(getEffectiveCardAttributes(staged.state, instances[2]!).sort()).toEqual(['宝具', '迅捷', '魔术'].sort());
  expect(staged.state.abilityRuntime!.cardState[instances[2]!]?.attributeOverrideExpiresAtRound).toBe(s.round.roundNumber);
  expect(staged.state.abilityRuntime!.revealedServants).toContain(p.id);
  act({ type: 'confirm_staged_attack' }, false, staged);
  advanceAbilityPhase(staged.state, 'round_start', s.round.roundNumber + 1);
  expect(getEffectiveCardAttributes(staged.state, instances[2]!)).toEqual(['宝具']);
});

it('Emiya Alter S2 cannot reveal or recycle an unaffected player discard under foreign-effect immunity', () => {
  const { s, p, other, instances, act, choose, stage, zone } = setup(4);
  stage(instances[1]!);
  stage('basic-a');
  act({ type: 'confirm_staged_attack' });
  advanceAbilityPhase(s, 'battle');
  s.round.prioritySeat = p.seat;
  const rt = s.abilityRuntime!;
  rt.ongoingEffects.push({
    id: 'fixture.protection',
    sourceCardId: 'non-matching',
    abilityId: 'fixture',
    controllerId: other.id,
    starts: 'immediate',
    duration: 'this_round',
    startRound: 1,
    expiresAtRound: 2,
    cleanup: '',
    sourceMustRemainActive: false,
    publicZones: [],
    ruleModifiers: [{
      sourceCardId: 'non-matching',
      controllerId: other.id,
      definition: { rule: 'opponent_ability_effects', operation: 'ignore', scope: { subject: 'controller' } },
    }],
  });
  const abilityId = 'sc-emiya-alt-2.recycle-discard';
  act({ type: 'activate_ability', cardInstanceId: instances[1]!, abilityId });
  choose(['魔术']);
  choose([other.id]);
  expect(zone('magic-0')).toBe('discard');
  expect(s.abilityRuntime!.events.some(e => e.type === 'discard_pile_revealed')).toBe(false);
  expect(s.abilityRuntime!.ongoingEffects.some(e => e.abilityId === abilityId)).toBe(false);
});
