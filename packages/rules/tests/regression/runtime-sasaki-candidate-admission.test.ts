import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { expect, it } from 'vitest';
import { collectTriggeredAbilities, initializeActionTurns } from '../../src/ability/interpreter';
import { getTotalPowerBreakdowns } from '../../src/core/combat-resolver';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';

const sasaki = 'servant.sasaki';
const roster = [sasaki, 'servant.artoriac', 'servant.artoria-alt', 'servant.achilles', 'servant.drake', 'servant.euryale', 'servant.tomoe'];
const humans = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const silenceId = 'sc-sasaki-2.same-battlefield-silence';

it('Sasaki native seven-seat candidate commits all three blades and must declare the live battlefield silence separately', () => {
  let room = afterKiritsuguSetup(createMatchSession({ seed: 6027, startingMasterIds: referenceSevenMasters, startingServantIds: roster, humanPlayerIds: humans }));
  for (let i = 0; i < 20 && room.state.round.activePhase === 'round_start'; i++) {
    const window = room.state.abilityRuntime!.responseWindows[0]!;
    expect(room.dispatchPlayerAction(window.controllerId, { type: 'decline_this_window', windowId: window.id }).ok).toBe(true);
  }
  expect(room.state.round.activePhase).toBe('preparation');
  const owner = room.state.players.find(p => p.servantCardId === sasaki)!.id;
  const spellFor = (id: string) => room.state.cards.find(c => c.ownerPlayerId === id &&
    room.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'command_spell');
  const advanceSpellMaster = ['master.shirou-emiya'];
  const peers = room.state.players.filter(p => p.id !== owner && !!spellFor(p.id) && !advanceSpellMaster.includes(p.masterCardId));
  const rival = peers[0]!.id, distant = peers[1]!.id;
  const seat = (id: string) => room.state.players.find(p => p.id === id)!;
  const blades = [1, 2, 3].map(n => room.state.cards.find(c => c.ownerPlayerId === owner && c.definitionId === sasaki+'.skill.sc-sasaki-'+n)!);
  expect(blades.every(c => c.zone === 'skill')).toBe(true);
  for (const p of room.state.players) p.locationId = p.id === distant ? 'shinto' : 'miyama_town';
  seat(owner).mana = 20;
  room.state.round.activePhase = 'action';
  room.state.round.prioritySeat = seat(owner).seat;
  initializeActionTurns(room.state);
  const prioritize = (id: string) => { room.state.round.prioritySeat = seat(id).seat; };
  const legal = (id: string) => room.getPlayerView(id).legalActions;
  const ownerSilence = () => legal(owner).find(a => a.type === 'activate_ability' && a.abilityId === silenceId);
  const spellAction = (id: string) => legal(id).find(a => a.type === 'activate_ability' && a.cardInstanceId === spellFor(id)?.instanceId);
  const assertOk = (r: ReturnType<typeof room.dispatchPlayerAction>) => expect(r.ok, JSON.stringify(r.rejection)).toBe(true);

  expect(ownerSilence()).toBeUndefined();
  const declineMove = legal(owner).find(a => a.type === 'skip_normal_move');
  expect(declineMove, JSON.stringify(legal(owner))).toBeDefined();
  assertOk(room.dispatchPlayerAction(owner, declineMove!));
  for (const blade of blades) {
    const staged = legal(owner).find(a => a.type === 'stage_attack_card' && a.cardInstanceId === blade.instanceId && a.faceDown !== true);
    expect(staged, JSON.stringify(legal(owner))).toBeDefined();
    assertOk(room.dispatchPlayerAction(owner, staged!));
  }
  assertOk(room.dispatchPlayerAction(owner, { type: 'confirm_staged_attack' }));
  expect(seat(owner).mana).toBe(10);
  expect(room.state.abilityRuntime!.revealedServants).toContain(owner);
  expect(room.state.abilityRuntime!.ongoingEffects).toContainEqual(expect.objectContaining({
    sourceCardId: blades[2]!.instanceId,
    ruleModifiers: [expect.objectContaining({ definition: expect.objectContaining({ rule: 'battle.totalPower', value: 3 }) })],
  }));
  prioritize(rival);
  const priorSeal = spellAction(rival);
  expect(priorSeal, JSON.stringify(legal(rival))).toBeDefined();
  prioritize(owner);
  const declaration = ownerSilence();
  expect(declaration, JSON.stringify(legal(owner))).toBeDefined();
  assertOk(room.dispatchPlayerAction(owner, declaration!));
  expect(ownerSilence()).toBeUndefined();
  expect(room.state.abilityRuntime!.ongoingEffects).toContainEqual(expect.objectContaining({
    sourceCardId: blades[1]!.instanceId, abilityId: silenceId, controllerId: owner, duration: 'this_round',
  }));
  room = restoreMatchSession(room.serializeSession());

  prioritize(rival);
  const originalSeals = seat(rival).commandSpells;
  expect(spellAction(rival)).toBeUndefined();
  const rejected = room.dispatchPlayerAction(rival, priorSeal!);
  expect(rejected.ok).toBe(false);
  expect(rejected.rejection?.code).toBe('ability_forbidden_by_sasaki');
  expect(seat(rival).commandSpells).toBe(originalSeals);
  prioritize(distant);
  expect(spellAction(distant)).toBeDefined();
  prioritize(rival);
  seat(rival).locationId = 'shinto';
  expect(spellAction(rival)).toBeDefined();
  seat(rival).locationId = 'miyama_town';
  expect(spellAction(rival)).toBeUndefined();
  const tomoe = room.state.players.find(p => p.servantCardId === 'servant.tomoe')!.id;
  const tomoeCard = room.state.cards.find(c => c.ownerPlayerId === tomoe && c.definitionId === 'servant.tomoe.skill.sc-tomoe-2')!;
  seat(tomoe).locationId = 'miyama_town';
  seat(tomoe).mana = 20;
  prioritize(tomoe);
  assertOk(room.dispatchPlayerAction(tomoe, { type: 'skip_normal_move' }));
  assertOk(room.dispatchPlayerAction(tomoe, { type: 'stage_attack_card', cardInstanceId: tomoeCard.instanceId, faceDown: false }));
  const regular = legal(tomoe).find(a => a.type === 'stage_attack_card' && a.cardInstanceId !== tomoeCard.instanceId && !a.faceDown);
  expect(regular, JSON.stringify(legal(tomoe))).toBeDefined();
  assertOk(room.dispatchPlayerAction(tomoe, regular!));
  assertOk(room.dispatchPlayerAction(tomoe, { type: 'confirm_staged_attack' }));
  room.state.round.activePhase = 'battle';
  const terrain = () => legal(tomoe).find(a => a.type === 'activate_ability' && a.abilityId === 'sc-tomoe-2.double-terrain');
  expect(terrain()).toBeUndefined();
  seat(tomoe).locationId = 'shinto';
  const staleCombat = terrain();
  expect(staleCombat).toBeDefined();
  seat(tomoe).locationId = 'miyama_town';
  const deniedCombat = room.dispatchPlayerAction(tomoe, staleCombat!);
  expect(deniedCombat.rejection?.code).toBe('ability_forbidden_by_sasaki');
  expect(terrain()).toBeUndefined();

  prioritize(owner);
  const strength = room.state.cards.find(c => c.ownerPlayerId === owner && c.zone === 'hand' &&
    room.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack' &&
    room.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes?.includes('\u529b\u91cf')) ??
    room.state.cards.find(c => c.ownerPlayerId === owner && c.zone === 'deck' &&
      room.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack' &&
      room.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes?.includes('\u529b\u91cf'))!;
  strength.zone = 'hand';
  const exchange = legal(owner).find(a => a.type === 'activate_ability' && a.abilityId === 'sc-sasaki-1.combat-exchange');
  expect(exchange).toBeDefined();
  const beforeExchange = seat(owner).mana;
  const strengthCost = Number(room.state.abilityRuntime!.pack.cards[strength.definitionId]!.cardFace.cost);
  assertOk(room.dispatchPlayerAction(owner, exchange!));
  const pick = legal(owner).find(a => a.type === 'choose_target')!;
  expect(pick.candidates).toContain(strength.instanceId);
  assertOk(room.dispatchPlayerAction(owner, { type: 'choose_target', decisionId: pick.decisionId, selectedIds: [strength.instanceId] }));
  expect(room.state.cards.find(c => c.instanceId === strength.instanceId)?.zone).toBe('attack_area');
  expect(seat(owner).mana).toBe(beforeExchange - strengthCost + 2);
  expect(room.state.abilityRuntime!.cardState[blades[0]!.instanceId]?.active).toBe(false);
  expect(getTotalPowerBreakdowns(room.state, { playerId: owner, totalPower: 20 })).toContainEqual(
    expect.objectContaining({label: blades[2]!.instanceId + '.total_power', value: 3}),
  );
  const optional = legal(owner).find(a => a.type === 'choose_target');
  if (optional) assertOk(room.dispatchPlayerAction(owner, { type: 'choose_target', decisionId: optional.decisionId, selectedIds: [] }));
  room = restoreMatchSession(room.serializeSession());

  const second = room.state.cards.find(c => c.instanceId === blades[1]!.instanceId)!;
  prioritize(tomoe);
  const activeRound = room.state.round.roundNumber;
  room.state.round.roundNumber += 1;
  expect(terrain()).toBeDefined();
  room.state.round.roundNumber = activeRound;
  second.zone = 'skill';
  expect(getTotalPowerBreakdowns(room.state, { playerId: owner, totalPower: 20 })).toContainEqual(
    expect.objectContaining({label: blades[2]!.instanceId + '.total_power', value: 3}),
  );
  expect(getTotalPowerBreakdowns(room.state, { playerId: tomoe, totalPower: 20 })).toHaveLength(0);
  expect(terrain()).toBeDefined();
});
it('silence does not suppress an authored forced battle trigger and a new controller may declare independently', () => {
  const room = afterKiritsuguSetup(createMatchSession({ seed: 6737, startingServantIds: [sasaki, 'servant.darius', 'servant.ereshkigal', ...roster.slice(3)], humanPlayerIds: humans }));
  for (let i = 0; i < 20 && room.state.round.activePhase === 'round_start'; i++) {
    const window = room.state.abilityRuntime!.responseWindows[0]!;
    expect(room.dispatchPlayerAction(window.controllerId, { type: 'decline_this_window', windowId: window.id }).ok).toBe(true);
  }
  const s = room.state;
  const owner = s.players.find(p => p.servantCardId === sasaki)!;
  const thief = s.players.find(p => p.servantCardId === 'servant.darius')!;
  const eresh = s.players.find(p => p.servantCardId === 'servant.ereshkigal')!;
  const second = s.cards.find(c => c.ownerPlayerId === owner.id && c.definitionId === sasaki+'.skill.sc-sasaki-2')!;
  const residual = s.cards.find(c => c.ownerPlayerId === thief.id && c.definitionId === 'servant.darius.skill.sc-darius-1')!;
  const forced = s.cards.find(c => c.ownerPlayerId === eresh.id && c.definitionId === 'servant.ereshkigal.skill.sc-ereshkigal-2')!;
  for (const p of s.players) p.locationId = [owner.id, thief.id, eresh.id].includes(p.id) ? 'miyama_town' : 'shinto';
  for (const c of [second, residual, forced]) {
    c.zone = 'attack_area';
    c.visibility = { scope: 'public' };
    s.abilityRuntime!.cardState[c.instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
  }
  s.round.activePhase = 'action';
  s.round.prioritySeat = owner.seat;
  initializeActionTurns(s);
  s.round.prioritySeat = eresh.seat;
  expect(room.dispatchPlayerAction(eresh.id, { type: 'activate_ability', cardInstanceId: forced.instanceId, abilityId: 'sc-ereshkigal-2.self-exempt' }).ok).toBe(true);
  s.round.prioritySeat = owner.seat;
  const command = { type: 'activate_ability' as const, cardInstanceId: second.instanceId, abilityId: silenceId };
  expect(room.dispatchPlayerAction(owner.id, command).ok).toBe(true);
  expect(s.abilityRuntime!.revealedServants).not.toContain(owner.id);
  s.round.activePhase = 'battle';
  const survivors = collectTriggeredAbilities(s, { type: 'after_battle_ended', id: 'native-dispatch-probe' });

  expect(survivors).toContainEqual(expect.objectContaining({ cardInstanceId: forced.instanceId, abilityId:'sc-ereshkigal-2.return-to-skill-zone' }));
  s.round.activePhase = 'action';
  s.round.prioritySeat = thief.seat;
  // Exercise the post-transfer controller seam; no native theft producer is claimed here.
  room.state.cards.find(c => c.instanceId === second.instanceId)!.controllerPlayerId = thief.id;
  expect(room.getPlayerView(thief.id).legalActions).toContainEqual(expect.objectContaining(command));
  expect(room.dispatchPlayerAction(thief.id, command).ok).toBe(true);
  expect(room.state.abilityRuntime!.ongoingEffects.filter(effect => effect.abilityId === silenceId))
    .toEqual([expect.objectContaining({ controllerId: thief.id, sourceCardId: second.instanceId })]);
  expect(room.dispatchPlayerAction(thief.id, command).ok).toBe(false);
});