import { referenceSevenMasters, createPostOpeningSession, dispatch, player, rejectAtomically } from '../acceptance/seven-roster-test-helpers';
import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import * as engine from '../../src/ability/interpreter';
import { effectiveCardDefinition } from '../../src/ability/temporary-attacks';
import { copiedSkillDefinition,copyPrintedProfileKey } from '../../src/ability/skill-copy-stance';
import { loadAuthoringJson } from '../../src/ability/loader';
import { readFileSync } from 'node:fs';
import * as comb from '../../src/core/combat-resolver';

const hero = 'servant.benkei';
const stanceDef = hero + '.skill.sc-benkei-2';
const stance = 'sc-benkei-2.use-category-stance';
const otherSkill = 'servant.diarmuid.skill.sc-diarmuid-3';
const cfg = { persistenceSecret: 'b4-benkei-fixture-only', persistenceScope: 'b4:benkei-executable' };
const ids = Array.from({ length: 7 }, (_, i) => 'p' + (i + 1));

function board() {
  const m = afterKiritsuguSetup(createMatchSession({
    ...cfg,
    startingMasterIds: referenceSevenMasters,
    seed: 20261207,
    humanPlayerIds: ids,
    startingServantIds: ['servant.gil', 'servant.diarmuid', 'servant.anastasia', 'servant.jaguarman', 'servant.angra', 'servant.enkidu', hero],
  }));
  const s = m.state;
  const p = s.players.find(pl => pl.servantCardId === hero)!;
  const other = s.players.find(pl => pl.servantCardId === 'servant.diarmuid')!;
  const remote = s.players.find(pl => pl.servantCardId === 'servant.anastasia')!;
  expect(s.cards.filter(c => c.ownerPlayerId === p.id && c.zone === 'skill' && c.definitionId.startsWith(hero + '.'))).toHaveLength(3);
  expect(s.cards.filter(c => c.ownerPlayerId === p.id && ['deck', 'hand'].includes(c.zone)).map(c => c.definitionId).sort()).toEqual([
    'card.cardb2', 'card.cardb3', 'card.cardb4', 'card.cardb4', 'card.cardb4', 'card.cardq2', 'card.cardq2', 'card.cardq2', 'card.carda2',
    'basic.luck', 'basic.preparation', 'basic.preparation',
  ].sort());
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  s.round = { roundNumber: 3, activePhase: 'action', prioritySeat: other.seat };
  s.players.forEach(q => {
    q.mana = 12;
    q.locationId = [p.id, other.id].includes(q.id) ? 'shinto' : 'miyama_town';
  });
  const actionTurn = (actor = p, session = m) => {
    session.state.round.prioritySeat = actor.seat;
    session.state.modeState = {
      ...session.state.modeState,
      actionTurns: {
        version: 1,
        round: session.state.round.roundNumber,
        byPlayer: { [actor.id]: { movement: 'moved', regularPlay: 'pending' } },
      },
    };
  };
  s.modeState = {};
  const pack = s.abilityRuntime!.pack;
  delete s.abilityRuntime;
  engine.initializeAbilityRuntime(s, pack);
  engine.initializeActionTurns(s);
  actionTurn(other);
  const attach = (instanceId: string, definitionId: string, playerId: string, zone: 'hand' | 'skill' | 'attack_area' = 'hand') => {
    s.cards.push({
      instanceId,
      definitionId,
      ownerPlayerId: playerId,
      controllerPlayerId: playerId,
      zone,
      visibility: zone === 'attack_area' ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: playerId },
    });
    if (zone === 'attack_area') s.abilityRuntime!.cardState[instanceId] = { active: true, faceDown: false, playedRound: 3, playedAtSequence: 1 };
  };
  for (const q of [p, other, remote]) attach('basic-' + q.id, 'basic.luck', q.id);
  const instance = (def: string, actor = p, session = m) => session.state.cards.find(c => c.definitionId === def && c.controllerPlayerId === actor.id)!;
  const act = (actor = p, session = m) => (action: Parameters<typeof m.dispatchPlayerAction>[1], ok = true) => {
    const x = session.dispatchPlayerAction(actor.id, action);
    expect(x.ok, JSON.stringify({ actor: actor.id, action, reject: x.rejection, legal: x.view.legalActions })).toBe(ok);
    return x;
  };
  const play = (cardId: string, actor = p, session = m, basic = 'basic-' + actor.id) => {
    act(actor, session)({ type: 'stage_attack_card', cardInstanceId: cardId });
    act(actor, session)({ type: 'stage_attack_card', cardInstanceId: basic });
    act(actor, session)({ type: 'confirm_staged_attack' });
  };
  const choose = (items: string[], actor = p, session = m, ok = true) => {
    const choice = session.state.abilityRuntime!.pendingDecision!;
    return act(actor, session)({ type: 'choose_target', decisionId: choice.id, selectedIds: items }, ok);
  };
  const save = (session = m) => restoreMatchSession(session.serializeSession(), cfg);
  const copied = (session = m) => session.state.cards.filter(c => /^skill-copy-\d+$/.test(c.instanceId));
  const cardZone = (id: string, session = m) => session.state.cards.find(c => c.instanceId === id)?.zone;
  return { m, s, p, other, remote, actionTurn, attach, act, play, choose, instance, save, copied, cardZone };
}

it('Benkei S3 offers a copy only after a real same-battlefield skill use, hides payment, and replaces phase text', () => {
  const { m, s, p, other, remote, act, play, choose, instance, save, copied, cardZone, actionTurn } = board();
  const orig = instance(otherSkill, other);
  const passive = instance(hero + '.skill.sc-benkei-3');
  const before = s.players.find(q => q.id === p.id)!.mana;
  const remoteCard = instance('servant.anastasia.skill.sc-anastasia-2', remote);
  actionTurn(remote);
  play(remoteCard.instanceId, remote);
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  actionTurn(other);
  act(other)({ type: 'stage_attack_card', cardInstanceId: orig.instanceId });
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  act(other)({ type: 'stage_attack_card', cardInstanceId: 'basic-' + other.id });
  act(other)({ type: 'confirm_staged_attack' });
  expect(m.getPlayerView(other.id).pendingDecision).toBeUndefined();
  expect(m.getPlayerView(remote.id).pendingDecision).toBeUndefined();
  expect(m.getPlayerView(p.id).pendingDecision?.candidates).toContain('basic-' + p.id);
  expect(m.projectToClientState(p.id).interactionWindows.find(w => w.id === s.abilityRuntime!.pendingDecision?.id)?.title).toContain('弃置');
  expect(m.projectToClientState(other.id).interactionWindows).toHaveLength(0);
  const pending = save();
  choose(['basic-' + other.id], p, pending, false);
  const receipt = pending.state.abilityRuntime!.pendingDecision!;
  choose(['basic-' + p.id], p, pending);
  const restored = save(pending);
  expect(cardZone('basic-' + p.id, restored)).toBe('discard');
  expect(restored.state.players.find(q => q.id === p.id)!.mana).toBe(before);
  expect(copied(restored)).toHaveLength(1);
  const copy = copied(restored)[0]!;
  expect(copy).toMatchObject({ zone: 'skill', ownerPlayerId: p.id, generatedBy: passive.instanceId });
  const copyView=(session:typeof restored,viewer:string)=>session.getPlayerView(viewer).cards.find(c=>c.instanceId===copy.instanceId);
  expect(copyView(restored,p.id)).toMatchObject({definitionId:hero+'.skill.sc-benkei-3',copiedSkillArtDefinitionId:otherSkill,
    effectiveName:expect.any(String),grantedRulesText:expect.stringContaining('+3')});
  for(const viewer of [other.id,remote.id,'spectator:benkei'])expect(copyView(restored,viewer)?.copiedSkillArtDefinitionId).toBeUndefined();
  // Projection-only negative: without the real original public exposure witness, the artwork stays absent.
  const isolated=structuredClone(restored.state);
  isolated.abilityRuntime!.cardExposureLedger=isolated.abilityRuntime!.cardExposureLedger?.filter(e=>e.instanceId!==orig.instanceId);
  expect(engine.projectAbilityState(isolated,p.id).cards.find(c=>c.instanceId===copy.instanceId)?.copiedSkillArtDefinitionId).toBeUndefined();
  expect(effectiveCardDefinition(restored.state, copy.instanceId)?.abilities.map(a => a.printedClause)).toEqual(['行动阶段：+3合计威力']);
  expect(effectiveCardDefinition(restored.state, copy.instanceId)?.cardFace.basePower).toBe(5);
  act(p, restored)({ type: 'choose_target', decisionId: receipt.id, selectedIds: ['basic-' + p.id] }, false);
  actionTurn(p, restored);
  const use = { type: 'activate_ability', cardInstanceId: copy.instanceId, abilityId: 'copied-skill.action' } as const;
  act(p, restored)(use, false);
  restored.state.cards.push({
    instanceId: 'new-basic',
    definitionId: 'basic.luck',
    ownerPlayerId: p.id,
    controllerPlayerId: p.id,
    zone: 'hand',
    visibility: { scope: 'owner_only', ownerPlayerId: p.id },
  });
  play(copy.instanceId, p, restored, 'new-basic');
  for(const viewer of [p.id,other.id,remote.id,'spectator:benkei'])expect(copyView(restored,viewer),viewer).toMatchObject({
    definitionId:hero+'.skill.sc-benkei-3',copiedSkillArtDefinitionId:otherSkill,publiclyVisible:true});
  const originalLocation = restored.state.players.find(q => q.id === p.id)!.locationId;
  act(p, restored)(use);
  expect(restored.state.players.find(q => q.id === p.id)!.locationId).toBe(originalLocation);
  expect(comb.getTotalPowerBreakdowns(restored.state, { playerId: p.id, totalPower: 5 }).map(z => z.value)).toContain(3);
  const again = save(restored);
  act(p, again)(use, false);
  engine.advanceAbilityPhase(again.state, 'round_start', 4);
  again.state.round.activePhase = 'action';
  actionTurn(p, again);
  act(p, again)(use, false);
});

it('Benkei S3 can decline without paying and can later copy from an actual phase activation', () => {
  const { m, s, p, other, act, play, choose, instance, copied, cardZone } = board();
  const original = instance(otherSkill, other);
  play(original.instanceId, other);
  choose([]);
  expect(copied()).toHaveLength(0);
  expect(cardZone('basic-' + p.id)).toBe('hand');
  const phaseAbility = s.abilityRuntime!.pack.cards[otherSkill]!.abilities.find(a => a.kind === 'phase_action')!;
  act(other)({ type: 'activate_ability', cardInstanceId: original.instanceId, abilityId: phaseAbility.id });
  expect(m.getPlayerView(p.id).pendingDecision).toBeUndefined();
  const dest = m.getPlayerView(other.id).pendingDecision!.candidates.find(id => id === 'miyama_town')!;
  choose([dest], other);
  expect(m.getPlayerView(p.id).pendingDecision?.candidates).toContain('basic-' + p.id);
  choose(['basic-' + p.id]);
  expect(copied()).toHaveLength(1);
});

it('Benkei S2 seals only the chosen category for opponents including remote seats, once per option per game', () => {
  const { s, p, other, remote, act, play, choose, instance, actionTurn, save } = board();
  actionTurn(p);
  const source = instance(stanceDef);
  play(source.instanceId);
  const use = { type: 'activate_ability', cardInstanceId: source.instanceId, abilityId: stance } as const;
  expect(s.abilityRuntime!.revealedServants).toContain(p.id);
  act()(use);
  const saved = save();
  expect(saved.getPlayerView(p.id).pendingDecision?.candidates).toEqual(['seal', 'np', 'copy']);
  choose(['not-a-category'], p, saved, false);
  choose(['seal'], p, saved);
  for (const viewer of [p.id,other.id,remote.id,'spectator:stance']) {
    const logs=saved.projectToClientState(viewer).logs;
    const bans=logs.flatMap(row=>(row.payload?.tableJournal??[]) as Record<string,unknown>[]).filter(f=>f.privateAbility==='opponent_category_banned');
    expect(bans,viewer).toEqual([other.id,remote.id].includes(viewer) ? [
      expect.objectContaining({actor:p.id,players:[viewer],bannedCategory:'seal',expiresAtRound:4}),
    ] : []);
  }
  const sealFor = (who: typeof p) => {
    const physical = saved.state.cards.find(c => c.controllerPlayerId === who.id && saved.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'command_spell')!;
    const a = saved.state.abilityRuntime!.pack.cards[physical.definitionId]!.abilities.find(ab => ab.id === 'command-spell.power-victory')!;
    return { type: 'activate_ability', cardInstanceId: physical.instanceId, abilityId: a.id } as const;
  };
  actionTurn(remote, saved);
  expect(saved.projectToClientState(p.id).interactionWindows).toHaveLength(0);
  const remoteActions = saved.getPlayerView(remote.id).legalActions;
  expect(remoteActions).not.toContainEqual(sealFor(remote));
  act(remote, saved)(sealFor(remote), false);
  actionTurn(p, saved);
  act(p, saved)(sealFor(p));
  act(p, saved)(use, false);
  const next = 4;
  engine.advanceAbilityPhase(saved.state, 'round_start', next);
  saved.state.round.activePhase = 'action';
  actionTurn(p, saved);
  const current = saved.state.cards.find(c => c.instanceId === source.instanceId)!;
  current.zone = 'attack_area';
  current.visibility = { scope: 'public' };
  saved.state.abilityRuntime!.cardState[current.instanceId] = { active: true, faceDown: false, playedRound: next };
  act(p, saved)(use);
  expect(saved.getPlayerView(p.id).pendingDecision?.candidates).toEqual(['np', 'copy']);
  choose(['np'], p, saved);
  const np = instance('servant.anastasia.skill.sc-anastasia-3', remote, saved);
  actionTurn(remote, saved);
  expect(saved.getPlayerView(remote.id).legalActions).toContainEqual(sealFor(remote));
  act(remote, saved)({ type: 'stage_attack_card', cardInstanceId: np.instanceId }, false);
  act(remote, saved)({ type: 'stage_attack_card', cardInstanceId: 'basic-' + remote.id });
  expect(saved.state.players.find(q => q.id === other.id)!.status).toBe('active');
});

it('Benkei S2 copy-ban only forbids copied instances, lasts this round, and S3 never copies same definition twice', () => {
  const { s, p, other, remote, act, play, choose, instance, copied, actionTurn, save, attach } = board();
  const original = instance(otherSkill, other);
  play(original.instanceId, other);
  choose(['basic-' + p.id]);
  const authentic = copied()[0]!;
  const originalAbility = s.abilityRuntime!.pack.cards[otherSkill]!.abilities.find(a => a.kind === 'phase_action')!;
  act(other)({ type: 'activate_ability', cardInstanceId: original.instanceId, abilityId: originalAbility.id });
  choose(['miyama_town'], other);
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(copied()).toHaveLength(1);
  s.cards.find(c => c.instanceId === authentic.instanceId)!.controllerPlayerId = remote.id;
  attach('original-control', otherSkill, remote.id, 'skill');
  actionTurn(p);
  s.cards.push({
    instanceId: 'stance-supplement',
    definitionId: 'basic.luck',
    ownerPlayerId: p.id,
    controllerPlayerId: p.id,
    zone: 'hand',
    visibility: { scope: 'owner_only', ownerPlayerId: p.id },
  });
  const source = instance(stanceDef);
  play(source.instanceId, p, undefined, 'stance-supplement');
  act(p)({ type: 'activate_ability', cardInstanceId: source.instanceId, abilityId: stance });
  choose(['copy']);
  const locked = save();
  actionTurn(remote, locked);
  const tryCopy = { type: 'stage_attack_card', cardInstanceId: authentic.instanceId } as const;
  expect(act(remote, locked)(tryCopy, false).rejection?.code).toBe('play_forbidden');
  expect(locked.getPlayerView(remote.id).legalActions.some(a => a.type === 'stage_attack_card' && a.cardInstanceId === 'original-control')).toBe(true);
  engine.advanceAbilityPhase(locked.state, 'round_start', 4);
  locked.state.round.activePhase = 'action';
  actionTurn(remote, locked);
  act(remote, locked)(tryCopy);
});

it('Benkei S3 never copies master card ability_only skills, while still allowing costless/powerless red SKILL cards', async () => {
  const { isCopyableSkill } = await import('../../src/ability/skill-copy-stance');
  const { s, p, act, copied, actionTurn } = board();
  const kayneth = s.players.find(pl => pl.masterCardId === 'master.kayneth' && pl.id !== p.id)!;
  kayneth.locationId = 'shinto';
  const alchemist = s.cards.find(c => c.controllerPlayerId === kayneth.id && c.definitionId === 'master.kayneth.skill.alchemist')!;
  expect(isCopyableSkill(s.abilityRuntime!.pack.cards['master.kayneth.skill.alchemist'])).toBe(false);
  expect(isCopyableSkill(s.abilityRuntime!.pack.cards['servant.ozymandias.skill.sc-ozymandias-1'])).toBe(true);
  expect(isCopyableSkill(s.abilityRuntime!.pack.cards['master.ciel.skill.s1a'])).toBe(false);
  expect(isCopyableSkill(s.abilityRuntime!.pack.cards['master.ciel.skill.s2'])).toBe(true);

  actionTurn(kayneth);
  act(kayneth)({ type: 'activate_ability', cardInstanceId: alchemist.instanceId, abilityId: 'alchemist.draw-volumen' });
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(copied()).toHaveLength(0);
});


it.each([
  ['servant.diarmuid', 'servant.diarmuid.skill.sc-diarmuid-3', 3, 8],
  ['servant.carmilla', 'servant.carmilla.skill.sc-carmilla-1', 0, 6],
] as const)('native Benkei copy of %s requires eight held mana without inheriting the original low-mana exception', (originalServant, originalDefinition, cost, originalMana) => {
  let room = originalServant === 'servant.diarmuid'
    ? createPostOpeningSession({
      ...cfg, seed: 67, preserveRosterOrder: true, randomizeInitialSeats: false, humanPlayerIds: ids,
      startingMasterIds: ['master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
      startingServantIds: ['servant.diarmuid', 'servant.benkei', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki'],
    })
    : createPostOpeningSession({
      ...cfg, seed: 67, preserveRosterOrder: true, randomizeInitialSeats: false, humanPlayerIds: ids,
      startingMasterIds: ['master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
      startingServantIds: ['servant.carmilla', 'servant.benkei', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki'],
    });
  // Bounded later-phase setup; original and copy are native physical cards and
  // all play, copy payment and continuation facts are produced by actual commands.
  const s = room.state;
  engine.advanceAbilityPhase(s, 'action', 3);
  s.eventPlacements = []; s.currentSituationModifiers = [];
  for (const p of s.players) {
    p.locationId = ['p1', 'p2'].includes(p.id) ? 'shinto' : 'miyama_town';
    p.mana = 12;
  }
  player(room, 'p1').mana = originalMana;
  player(room, 'p2').mana = 6;
  s.round.prioritySeat = player(room, 'p1').seat;
  engine.initializeActionTurns(s);
  const stage = (cardInstanceId: string) => ({ type: 'stage_attack_card' as const, cardInstanceId, faceDown: false });
  const offered = (actor: string, cardInstanceId: string) => room.getPlayerView(actor).legalActions.some(a =>
    a.type === 'stage_attack_card' && a.cardInstanceId === cardInstanceId && !a.faceDown);
  const stageHandDark = (actor: string) => {
    const offer = room.getPlayerView(actor).legalActions.find(a => a.type === 'stage_attack_card' && a.faceDown &&
      room.state.cards.some(c => c.instanceId === a.cardInstanceId && c.zone === 'hand' && c.ownerPlayerId === actor));
    expect(offer).toBeDefined(); dispatch(room, actor, offer!);
  };
  const originalId = 'p1-' + originalDefinition;
  const sourceId = 'p2-servant.benkei.skill.sc-benkei-3';
  expect(s.cards.find(c => c.instanceId === originalId)).toMatchObject({ definitionId: originalDefinition, zone: 'skill', ownerPlayerId: 'p1' });
  expect(s.abilityRuntime!.pack.cards[originalDefinition]?.cardFace.cost).toBe(cost);
  dispatch(room, 'p1', { type: 'skip_normal_move' });
  expect(offered('p1', originalId)).toBe(true);
  dispatch(room, 'p1', stage(originalId)); stageHandDark('p1'); dispatch(room, 'p1', { type: 'confirm_staged_attack' });
  expect(player(room, 'p1').mana).toBe(originalMana - cost);
  const decision = room.getPlayerView('p2').pendingDecision!;
  expect(decision).toBeDefined();
  const payment = decision.candidates.find(id => s.cards.some(c => c.instanceId === id && c.ownerPlayerId === 'p2' && c.zone === 'hand'))!;
  expect(payment).toBeDefined();
  dispatch(room, 'p2', { type: 'choose_target', decisionId: decision.id, selectedIds: [payment] });
  const receipt = s.abilityRuntime!.events.find(e => e.type === 'copied_phase_skill_created' && e.sourceCardId === sourceId)!;
  expect(receipt?.details).toMatchObject({originalDefinitionId: originalDefinition, paymentCardId: payment});
  const copyId = receipt.cardInstanceId!;
  expect(s.cards.find(c => c.instanceId === copyId)).toMatchObject({ zone: 'skill', ownerPlayerId: 'p2', generatedBy: sourceId });
  expect(s.cards.find(c => c.instanceId === payment)?.zone).toBe('discard');
  expect(player(room, 'p2').mana).toBe(6);
  room = restoreMatchSession(room.serializeSession(), cfg);
  if (room.state.round.prioritySeat === player(room, 'p1').seat) {
    expect(room.passPriority('p1').ok).toBe(true);
  }
  expect(room.state.round.prioritySeat).toBe(player(room, 'p2').seat);
  dispatch(room, 'p2', { type: 'skip_normal_move' });
  expect(effectiveCardDefinition(room.state, copyId)?.cardFace.cost).toBe(cost);
  for (const mana of [6, 7]) {
    player(room, 'p2').mana = mana;
    const visible = offered('p2', copyId), before = structuredClone(room.state);
    const attempt = room.dispatchPlayerAction('p2', stage(copyId));
    // On old code prove the leak reaches actual native payment and not merely
    // a projected action. The fixed path rejects atomically before staging.
    if (attempt.ok) {
      stageHandDark('p2'); dispatch(room, 'p2', { type: 'confirm_staged_attack' });
    }
    expect(attempt.ok, JSON.stringify({mana, visible, remaining: player(room, 'p2').mana, paid: room.state.abilityRuntime!.cardState[copyId]?.paidManaOnPlay})).toBe(false);
    expect(visible).toBe(false); expect(room.state).toEqual(before);
  }
  expect(effectiveCardDefinition(room.state, copyId)?.playRequirements).toContainEqual(expect.objectContaining({type: 'skill_zone_mana_at_least', value: 8}));
  player(room, 'p2').mana = 8; expect(offered('p2', copyId)).toBe(true);
  dispatch(room, 'p2', stage(copyId)); stageHandDark('p2');
  room = restoreMatchSession(room.serializeSession(), cfg);
  player(room, 'p2').mana = 7;
  rejectAtomically(room, 'p2', { type: 'confirm_staged_attack' });
  player(room, 'p2').mana = 8;
  dispatch(room, 'p2', { type: 'confirm_staged_attack' });
  expect(player(room, 'p2').mana).toBe(8 - cost);
  expect(room.state.cards.find(c => c.instanceId === copyId)?.zone).toBe('attack_area');
  expect(room.state.abilityRuntime!.cardState[copyId]?.paidManaOnPlay).toBe(cost);
  const restored = restoreMatchSession(room.serializeSession(), cfg);
  expect(restored.state.cards.find(c => c.instanceId === copyId)?.zone).toBe('attack_area');
  expect(restored.state.abilityRuntime!.cardState[copyId]?.paidManaOnPlay).toBe(cost);
}, 30000);


it('native Benkei copy of an ability-only red skill can activate at zero mana without being an attack play', () => {
  const room = createPostOpeningSession({
    ...cfg, seed: 67, preserveRosterOrder: true, randomizeInitialSeats: false, humanPlayerIds: ids,
    startingMasterIds: ['master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie'],
    startingServantIds: ['servant.spartacus', 'servant.benkei', 'servant.achilles', 'servant.artoria-alt', 'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki'],
  });
  const s = room.state;
  engine.advanceAbilityPhase(s, 'action', 3);
  s.eventPlacements = []; s.currentSituationModifiers = [];
  for (const p of s.players) {
    p.locationId = ['p1', 'p2'].includes(p.id) ? 'shinto' : 'miyama_town';
    p.mana = 12;
  }
  player(room, 'p2').mana = 0;
  s.round.prioritySeat = player(room, 'p1').seat;
  engine.initializeActionTurns(s);
  const originalDefinition = 'servant.spartacus.skill.sc-spartacus-1';
  const originalId = 'p1-' + originalDefinition;
  const original = s.abilityRuntime!.pack.cards[originalDefinition]!;
  expect(original).toMatchObject({playKind: 'ability_only'});
  dispatch(room, 'p1', {type: 'skip_normal_move'});
  dispatch(room, 'p1', {type: 'activate_ability',cardInstanceId: originalId,abilityId:'sc-spartacus-1.unused-seals'});
  const decision = room.getPlayerView('p2').pendingDecision!;
  expect(decision).toBeDefined();
  const payment = decision.candidates.find(id => s.cards.some(c => c.instanceId === id && c.ownerPlayerId === 'p2' && c.zone === 'hand'))!;
  expect(payment).toBeDefined();
  dispatch(room, 'p2', {type:'choose_target',decisionId:decision.id,selectedIds:[payment]});
  const receipt = s.abilityRuntime!.events.find(e=>e.type==='copied_phase_skill_created' && e.playerId==='p2')!;
  expect(receipt?.details).toMatchObject({originalDefinitionId:originalDefinition,paymentCardId:payment});
  const copyId=receipt.cardInstanceId!;
  expect(effectiveCardDefinition(s,copyId)?.playRequirements).toEqual([]);
  if(s.round.prioritySeat===player(room,'p1').seat){
    if(room.getPlayerView('p1').actionTurn?.regularPlay==='pending'){
      for(let i=0;i<2;i++){
        const offered=room.getPlayerView('p1').legalActions.filter(a=>a.type==='stage_attack_card'&&s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'&&c.ownerPlayerId==='p1'));
        const offer=offered.find(a=>a.type==='stage_attack_card'&&a.faceDown)??offered[0];
        expect(offer,JSON.stringify(room.getPlayerView('p1').legalActions)).toBeDefined();dispatch(room,'p1',offer!);
      }
      dispatch(room,'p1',{type:'confirm_staged_attack'});
    }
    if(s.round.prioritySeat===player(room,'p1').seat)expect(room.passPriority('p1').ok).toBe(true);
  }
  expect(s.round.prioritySeat).toBe(player(room,'p2').seat);
  dispatch(room,'p2',{type:'skip_normal_move'});
  const restored=restoreMatchSession(room.serializeSession(),cfg);
  expect(restored.getPlayerView('p2').legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===copyId)).toBe(false);
  dispatch(restored,'p2',{type:'activate_ability',cardInstanceId:copyId,abilityId:'copied-skill.action'});
  expect(player(restored,'p2').mana).toBe(0);
  expect(restored.state.cards.find(c=>c.instanceId===copyId)?.zone).toBe('skill');
  expect(comb.getTotalPowerBreakdowns(restored.state,{playerId:'p2',totalPower:0}).map(row=>row.value)).toContain(3);
  expect(restored.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===copyId)).not.toBe(true);
  const signed=restoreMatchSession(restored.serializeSession(),cfg);
  expect(comb.getTotalPowerBreakdowns(signed.state,{playerId:'p2',totalPower:0}).map(row=>row.value)).toContain(3);
  for(const change of ['missing-marker','forged-value','duplicated-ongoing'] as const){
    const forged=restoreMatchSession(signed.serializeSession(),cfg),r=forged.state.abilityRuntime!;
    const ongoing=r.ongoingEffects.find(o=>o.sourceCardId===copyId&&o.abilityId==='copied-skill.action')!;
    expect(ongoing).toBeDefined();
    const key=Object.keys(r.usedAbilities).find(k=>k.startsWith('copied-skill-settled-power:')&&k.includes(copyId))!;
    expect(key).toBeDefined();
    if(change==='missing-marker')delete r.usedAbilities[key];
    else if(change==='forged-value')ongoing.ruleModifiers[0]!.definition.value=99;
    else r.ongoingEffects.push(structuredClone(ongoing));
    expect(()=>restoreMatchSession(forged.serializeSession(),cfg)).toThrow();
  }
  engine.advanceAbilityPhase(signed.state,'cleanup',3);
  expect(signed.state.cards.find(c=>c.instanceId===copyId)?.zone).toBe('removed_from_game');
  expect(comb.getTotalPowerBreakdowns(signed.state,{playerId:'p2',totalPower:0}).map(row=>row.value)).toContain(3);
  const after=restoreMatchSession(signed.serializeSession(),cfg);
  expect(after.state.cards.find(c=>c.instanceId===copyId)?.zone).toBe('removed_from_game');
  expect(comb.getTotalPowerBreakdowns(after.state,{playerId:'p2',totalPower:0}).map(row=>row.value)).toContain(3);
},30000);

// Official BB/Vlad definitions plus Li Shuwen's archived candidate (not a
// production admission), never fabricated phase handlers. A printed clause
// can contain several machine handlers (Li Shuwen), even across runtime phases.
it('Benkei replacement counts independent printed clauses and never internal handlers', () => {
  const {s}=board();
  const pack=s.abilityRuntime!.pack.cards;
  const defs=[
    ['servant.bb.skill.sc-bb-1',['action','action']],
    ['servant.vlad.skill.sc-vlad-1',['action','combat']],
    ['servant.lishuwen.skill.sc-lishuwen-2',['action']],
    ['servant.sitonai.skill.sc-sitonai-2',['action']],
    ['servant.saitou.skill.sc-saitou-3',['combat','combat']],
    ['servant.xiangyu.skill.sc-xiangyu-3',['action','combat']],
  ] as const;
  for(const [id,phases] of defs){
    const original=id==='servant.lishuwen.skill.sc-lishuwen-2'
      ? loadAuthoringJson(readFileSync(new URL('../../../../batch5-evidence/servant.lishuwen.candidate.json',import.meta.url),'utf8')).cards[id]!
      : pack[id]!;
    expect(original,id).toBeDefined();
    const copy=copiedSkillDefinition(original,'skill-copy-999');
    expect(copy.abilities.map(a=>a.activation.phase),id).toEqual(phases);
    expect(new Set(copy.abilities.map(a=>a.id)).size,id).toBe(phases.length);
    for(const ability of copy.abilities){
      expect(ability.limit.type,id).not.toBe('per_game');
      expect(ability.ruleModifiers,id).toEqual([{rule:'battle.totalPower',operation:'add',scope:{subject:'controller'},value:3}]);
      expect(ability.effects,id).toEqual([]);
      expect(ability.cost,id).toEqual([]);
    }
  }
});

it.each([
  ['servant.bb','servant.bb.skill.sc-bb-1','sc-bb-1.move-to-moon','action'],
  ['servant.vlad','servant.vlad.skill.sc-vlad-1','sc-vlad-1.double-terrain','combat'],
] as const)('native %s copied skill settles both distinct printed clauses during the same physical use', (servantId,originalDefinition,originalAbility,secondPhase)=>{
  let room=servantId==='servant.bb'
    ? createPostOpeningSession({
      ...cfg,seed:67,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:ids,
      startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:['servant.bb','servant.benkei','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    })
    : createPostOpeningSession({
      ...cfg,seed:67,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:ids,
      startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:['servant.vlad','servant.benkei','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
    });
  const s=room.state;
  engine.advanceAbilityPhase(s,'action',3);
  s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'shinto':'miyama_town';p.mana=12;}
  player(room,'p2').mana=0;
  s.round.prioritySeat=player(room,'p1').seat;
  engine.initializeActionTurns(s);
  const originalId='p1-'+originalDefinition;
  expect(s.cards.find(c=>c.instanceId===originalId)?.zone).toBe('skill');
  dispatch(room,'p1',{type:'skip_normal_move'});
  dispatch(room,'p1',{type:'activate_ability',cardInstanceId:originalId,abilityId:originalAbility});
  if(servantId==='servant.bb'){
    const move=room.getPlayerView('p1').pendingDecision!;
    expect(move.candidates).toContain('moon_holy_grail');
    dispatch(room,'p1',{type:'choose_target',decisionId:move.id,selectedIds:['moon_holy_grail']});
  }
  const choice=room.getPlayerView('p2').pendingDecision!;
  expect(choice).toBeDefined();
  const payment=choice.candidates.find(id=>s.cards.some(c=>c.instanceId===id&&c.ownerPlayerId==='p2'&&c.zone==='hand'))!;
  expect(payment).toBeDefined();
  dispatch(room,'p2',{type:'choose_target',decisionId:choice.id,selectedIds:[payment]});
  const receipt=s.abilityRuntime!.events.find(e=>e.type==='copied_phase_skill_created'&&e.playerId==='p2')!;
  expect(receipt?.details).toMatchObject({originalDefinitionId:originalDefinition,paymentCardId:payment});
  const copyId=receipt.cardInstanceId!;
  const clauses=effectiveCardDefinition(s,copyId)!.abilities;
  expect(clauses).toHaveLength(2);

  // Bounded phase setup only; actual copied effects and usage are committed by
  // the public dispatch path and restored from the actual signed session.
  s.round.prioritySeat=player(room,'p2').seat;
  engine.initializeActionTurns(s);
  dispatch(room,'p2',{type:'skip_normal_move'});
  const use=(abilityId:string)=>({type:'activate_ability' as const,cardInstanceId:copyId,abilityId});
  const total=()=>comb.getTotalPowerBreakdowns(room.state,{playerId:'p2',totalPower:0}).filter(row=>row.value===3&&row.label===copyId+'.total_power').length;
  const first=clauses[0]!.id,second=clauses[1]!.id;
  if(secondPhase==='combat')rejectAtomically(room,'p2',use(second));
  dispatch(room,'p2',use(first));expect(total()).toBe(1);
  rejectAtomically(room,'p2',use(first));
  room=restoreMatchSession(room.serializeSession(),cfg);
  if(secondPhase==='combat'){
    engine.advanceAbilityPhase(room.state,'battle',3);
    room.state.round.prioritySeat=player(room,'p2').seat;
  }
  dispatch(room,'p2',use(second));expect(total()).toBe(2);
  rejectAtomically(room,'p2',use(second));
  room=restoreMatchSession(room.serializeSession(),cfg);
  expect(total()).toBe(2);
  expect(player(room,'p2').mana).toBe(0);
  engine.advanceAbilityPhase(room.state,'cleanup',3);
  expect(room.state.cards.find(c=>c.instanceId===copyId)?.zone).toBe('removed_from_game');
  room=restoreMatchSession(room.serializeSession(),cfg);
  expect(room.state.cards.find(c=>c.instanceId===copyId)?.zone).toBe('removed_from_game');
},30000);
it.each(['action-only','action-and-combat'] as const)('native copied Robin S2 independently selects and preserves profile %s without original effects', profile=>{
  let room=createPostOpeningSession({
    ...cfg,seed:67,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:ids,
    startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.robin','servant.benkei','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
  });
  const s=room.state;
  engine.advanceAbilityPhase(s,'action',3);
  s.eventPlacements=[]; s.currentSituationModifiers=[];
  for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'shinto':'miyama_town';p.mana=12;}
  player(room,'p2').mana=8;
  s.round.prioritySeat=player(room,'p1').seat;
  engine.initializeActionTurns(s);
  const originalDefinition='servant.robin.skill.sc-robin-2', originalId='p1-'+originalDefinition;
  const stageHandDark=(actor:string)=>{
    const offer=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&
      room.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.ownerPlayerId===actor&&c.zone==='hand'));
    expect(offer).toBeDefined();dispatch(room,actor,offer!);
  };
  dispatch(room,'p1',{type:'skip_normal_move'});
  dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:originalId,faceDown:false});
  stageHandDark('p1');dispatch(room,'p1',{type:'confirm_staged_attack'});
  const nativeChoice=room.getPlayerView('p1').pendingDecision!;
  expect(nativeChoice.candidates).toEqual(['move','terrain']);
  dispatch(room,'p1',{type:'choose_target',decisionId:nativeChoice.id,selectedIds:['move']});
  const offer=room.getPlayerView('p2').pendingDecision!;
  const payment=offer.candidates.find(id=>s.cards.some(c=>c.instanceId===id&&c.ownerPlayerId==='p2'&&c.zone==='hand'))!;
  expect(payment).toBeDefined();
  dispatch(room,'p2',{type:'choose_target',decisionId:offer.id,selectedIds:[payment]});
  const receipt=s.abilityRuntime!.events.find(e=>e.type==='copied_phase_skill_created'&&e.playerId==='p2')!;
  expect(receipt?.details).toMatchObject({originalDefinitionId:originalDefinition,paymentCardId:payment});
  const copyId=receipt.cardInstanceId!;
  if(s.round.prioritySeat===player(room,'p1').seat)expect(room.passPriority('p1').ok).toBe(true);
  expect(s.round.prioritySeat).toBe(player(room,'p2').seat);
  dispatch(room,'p2',{type:'skip_normal_move'});
  dispatch(room,'p2',{type:'stage_attack_card',cardInstanceId:copyId,faceDown:false});
  stageHandDark('p2');dispatch(room,'p2',{type:'confirm_staged_attack'});
  const choice=room.getPlayerView('p2').pendingDecision!;
  expect(choice).toBeDefined();
  expect(choice.candidates).toEqual(['action-only','action-and-combat']);
  const base=()=>({mana:player(room,'p2').mana,vp:player(room,'p2').vp,location:player(room,'p2').locationId,
    revealed:room.state.abilityRuntime!.revealedServants.includes('p2')});
  expect(base().mana).toBe(6);
  const before=base();
  room=restoreMatchSession(room.serializeSession(),cfg);
  expect(room.getPlayerView('p2').pendingDecision?.candidates).toEqual(choice.candidates);
  const pendingCandidates=room.state.abilityRuntime!.pendingDecision!.candidates;
  pendingCandidates.push('terrain');
  try{expect(()=>restoreMatchSession(room.serializeSession(),cfg)).toThrow();}
  finally{pendingCandidates.pop();}
  rejectAtomically(room,'p1',{type:'choose_target',decisionId:choice.id,selectedIds:[profile]});
  rejectAtomically(room,'p2',{type:'choose_target',decisionId:choice.id,selectedIds:[]});
  rejectAtomically(room,'p2',{type:'choose_target',decisionId:choice.id,selectedIds:choice.candidates});
  rejectAtomically(room,'p2',{type:'choose_target',decisionId:choice.id,selectedIds:['terrain']});
  dispatch(room,'p2',{type:'choose_target',decisionId:choice.id,selectedIds:[profile]});
  rejectAtomically(room,'p2',{type:'choose_target',decisionId:choice.id,selectedIds:[profile==='action-only'?'action-and-combat':'action-only']});
  room=restoreMatchSession(room.serializeSession(),cfg);
  const committed=room.state.abilityRuntime!.events.filter(e=>e.type==='copied_skill_profile_committed'&&e.sourceCardId===copyId);
  expect(committed).toHaveLength(1);
  expect(committed[0]?.details?.profile).toBe(profile);
  for(const alter of ['flip','remove','duplicate'] as const){
    const r=room.state.abilityRuntime!;
    const i=r.events.findIndex(e=>e.type==='copied_skill_profile_committed'&&e.sourceCardId===copyId);
    expect(i).toBeGreaterThanOrEqual(0);
    const originalReceipt=r.events[i]!;
    if(alter==='flip')originalReceipt.details!.profile=profile==='action-only'?'action-and-combat':'action-only';
    else if(alter==='remove')r.events.splice(i,1);
    else r.events.push(structuredClone(originalReceipt));
    // The native state itself is signed while the deliberate negative edit
    // exists; restore it after each assertion without another deep-valid copy.
    try{expect(()=>restoreMatchSession(room.serializeSession(),cfg)).toThrow();}
    finally{
      if(alter==='flip')originalReceipt.details!.profile=profile;
      else if(alter==='remove')r.events.splice(i,0,originalReceipt);
      else r.events.pop();
    }
  }
  const action={type:'activate_ability' as const,cardInstanceId:copyId,abilityId:'copied-skill.action'};
  const battle={type:'activate_ability' as const,cardInstanceId:copyId,abilityId:'copied-skill.combat'};
  const total=()=>comb.getTotalPowerBreakdowns(room.state,{playerId:'p2',totalPower:0})
    .filter(row=>row.value===3&&row.label===copyId+'.total_power').length;
  rejectAtomically(room,'p2',battle);
  dispatch(room,'p2',action);expect(total()).toBe(1);
  rejectAtomically(room,'p2',action);expect(base()).toEqual(before);
  engine.advanceAbilityPhase(room.state,'battle',3);
  room.state.round.prioritySeat=player(room,'p2').seat;
  if(profile==='action-and-combat'){
    dispatch(room,'p2',battle);expect(total()).toBe(2);
    rejectAtomically(room,'p2',battle);
  }else{
    expect(room.getPlayerView('p2').legalActions).not.toContainEqual(battle);
    rejectAtomically(room,'p2',battle);expect(total()).toBe(1);
  }
  expect(base()).toEqual(before);
  room=restoreMatchSession(room.serializeSession(),cfg);
  expect(total()).toBe(profile==='action-and-combat'?2:1);
  const rejectConflictingProfile=()=>{
    const r=room.state.abilityRuntime!;
    const proof=r.events.find(e=>e.type==='copied_skill_profile_committed'&&e.sourceCardId===copyId)!;
    // A matching forged receipt and scalar marker still cannot authorize the
    // existing real combat +3 obligation from the other printed branch.
    const oldIndex=r.abilityUsage[copyPrintedProfileKey(copyId)];
    proof.details!.profile='action-only';r.abilityUsage[copyPrintedProfileKey(copyId)]=1;
    try{expect(()=>restoreMatchSession(room.serializeSession(),cfg)).toThrow();}
    finally{proof.details!.profile=profile;r.abilityUsage[copyPrintedProfileKey(copyId)]=oldIndex!;}
  };
  if(profile==='action-and-combat')rejectConflictingProfile();
  engine.advanceAbilityPhase(room.state,'cleanup',3);
  expect(room.state.cards.find(c=>c.instanceId===copyId)?.zone).toBe('removed_from_game');
  if(profile==='action-and-combat')rejectConflictingProfile();
},30000);
it.each([
  ['combat-magic','copied-skill.combat'],
  ['action-movement','copied-skill.action'],
  ['combat-higher-tied','copied-skill.combat.2'],
] as const)('native copied Scathach S1 preserves only selected printed mode %s', (profile,abilityId)=>{
  let room=createPostOpeningSession({
    ...cfg,seed:67,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:ids,
    startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.scathach','servant.benkei','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
  });
  const s=room.state;engine.advanceAbilityPhase(s,'action',3);
  s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'shinto':'miyama_town';p.mana=12;}
  player(room,'p2').mana=8;
  s.round.prioritySeat=player(room,'p1').seat;engine.initializeActionTurns(s);
  const originalDefinition='servant.scathach.skill.sc-scathach-1',originalId='p1-'+originalDefinition;
  const stageHandDark=(actor:string)=>{
    const offer=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&
      room.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.ownerPlayerId===actor&&c.zone==='hand'));
    expect(offer).toBeDefined();dispatch(room,actor,offer!);
  };
  dispatch(room,'p1',{type:'skip_normal_move'});
  dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:originalId,faceDown:false});
  stageHandDark('p1');dispatch(room,'p1',{type:'confirm_staged_attack'});
  const donorChoice=room.getPlayerView('p1').pendingDecision!;
  expect(donorChoice.candidates).toEqual(['mode_1','mode_2','mode_3']);
  dispatch(room,'p1',{type:'choose_target',decisionId:donorChoice.id,selectedIds:['mode_1']});
  const offer=room.getPlayerView('p2').pendingDecision!;
  const payment=offer.candidates.find(id=>s.cards.some(c=>c.instanceId===id&&c.ownerPlayerId==='p2'&&c.zone==='hand'))!;
  expect(payment).toBeDefined();
  dispatch(room,'p2',{type:'choose_target',decisionId:offer.id,selectedIds:[payment]});
  const receipt=s.abilityRuntime!.events.find(e=>e.type==='copied_phase_skill_created'&&e.playerId==='p2')!;
  expect(receipt?.details).toMatchObject({originalDefinitionId:originalDefinition,paymentCardId:payment});
  const copyId=receipt.cardInstanceId!;
  if(s.round.prioritySeat===player(room,'p1').seat)expect(room.passPriority('p1').ok).toBe(true);
  expect(s.round.prioritySeat).toBe(player(room,'p2').seat);
  dispatch(room,'p2',{type:'skip_normal_move'});
  dispatch(room,'p2',{type:'stage_attack_card',cardInstanceId:copyId,faceDown:false});
  stageHandDark('p2');dispatch(room,'p2',{type:'confirm_staged_attack'});
  const choice=room.getPlayerView('p2').pendingDecision!;
  expect(choice.candidates).toEqual(['combat-magic','action-movement','combat-higher-tied']);
  const currentState=()=>({mana:player(room,'p2').mana,vp:player(room,'p2').vp,location:player(room,'p2').locationId});
  expect(currentState().mana).toBe(5); const before=currentState();
  room=restoreMatchSession(room.serializeSession(),cfg);
  rejectAtomically(room,'p2',{type:'choose_target',decisionId:choice.id,selectedIds:choice.candidates});
  dispatch(room,'p2',{type:'choose_target',decisionId:choice.id,selectedIds:[profile]});
  const use=(aid:string)=>({type:'activate_ability' as const,cardInstanceId:copyId,abilityId:aid});
  const all=['copied-skill.action','copied-skill.combat','copied-skill.combat.2'];
  const count=()=>comb.getTotalPowerBreakdowns(room.state,{playerId:'p2',totalPower:0}).filter(x=>x.value===3&&x.label===copyId+'.total_power').length;
  const assertWrong=()=>{for(const wrong of all.filter(id=>id!==abilityId))rejectAtomically(room,'p2',use(wrong));};
  assertWrong();
  if(abilityId==='copied-skill.action'){
    dispatch(room,'p2',use(abilityId));expect(count()).toBe(1);
  }else{rejectAtomically(room,'p2',use(abilityId));expect(count()).toBe(0);}
  room=restoreMatchSession(room.serializeSession(),cfg);
  engine.advanceAbilityPhase(room.state,'battle',3);room.state.round.prioritySeat=player(room,'p2').seat;
  assertWrong();
  if(abilityId!=='copied-skill.action')dispatch(room,'p2',use(abilityId));
  rejectAtomically(room,'p2',use(abilityId));expect(count()).toBe(1);
  expect(currentState()).toEqual(before);
  const def=effectiveCardDefinition(room.state,copyId)!;
  expect(def.abilities.every(a=>a.effects.length===0&&a.creates.length===0&&
    a.ruleModifiers.every(m=>m.rule==='battle.totalPower'&&m.operation==='add'&&m.value===3))).toBe(true);
  room=restoreMatchSession(room.serializeSession(),cfg);expect(count()).toBe(1);
  // Even another legitimate combat option cannot retrospectively authorize this
  // distinct selected clause. The donor selected mode_1 independently.
  const r=room.state.abilityRuntime!,proof=r.events.find(e=>e.type==='copied_skill_profile_committed'&&e.sourceCardId===copyId)!;
  const other=profile==='combat-magic'?'combat-higher-tied':'combat-magic',otherIndex=other==='combat-magic'?1:3;
  const oldIndex=r.abilityUsage[copyPrintedProfileKey(copyId)];
  proof.details!.profile=other;r.abilityUsage[copyPrintedProfileKey(copyId)]=otherIndex;
  expect(()=>restoreMatchSession(room.serializeSession(),cfg)).toThrow();
  proof.details!.profile=profile;r.abilityUsage[copyPrintedProfileKey(copyId)]=oldIndex!;
  engine.advanceAbilityPhase(room.state,'cleanup',3);
  expect(room.state.cards.find(c=>c.instanceId===copyId)?.zone).toBe('removed_from_game');
},30000);

it('native copied Xiang Yu S3 independently settles action and combat +3 without changing printed seven power',()=>{
  let room=createPostOpeningSession({
    ...cfg,seed:67,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:ids,
    startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.xiangyu','servant.benkei','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],
  });
  const s=room.state;engine.advanceAbilityPhase(s,'action',3);
  s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const p of s.players){p.locationId=['p1','p2'].includes(p.id)?'shinto':'miyama_town';p.mana=12;}
  player(room,'p2').mana=8;
  s.round.prioritySeat=player(room,'p1').seat;engine.initializeActionTurns(s);
  const originalDefinition='servant.xiangyu.skill.sc-xiangyu-3',originalId='p1-'+originalDefinition;
  expect(s.abilityRuntime!.pack.cards[originalDefinition]?.cardFace).toMatchObject({cost:6,basePower:7});
  const play=(actor:string,physical:string)=>{
    dispatch(room,actor,{type:'skip_normal_move'});
    dispatch(room,actor,{type:'stage_attack_card',cardInstanceId:physical,faceDown:false});
    const other=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&
      room.state.cards.some(c=>c.instanceId===a.cardInstanceId&&c.ownerPlayerId===actor&&c.zone==='hand'));
    expect(other).toBeDefined();dispatch(room,actor,other!);
    dispatch(room,actor,{type:'confirm_staged_attack'});
  };
  play('p1',originalId);
  const offer=room.getPlayerView('p2').pendingDecision!;
  const payment=offer.candidates.find(id=>s.cards.some(c=>c.instanceId===id&&c.ownerPlayerId==='p2'&&c.zone==='hand'))!;
  expect(payment).toBeDefined();dispatch(room,'p2',{type:'choose_target',decisionId:offer.id,selectedIds:[payment]});
  const receipt=s.abilityRuntime!.events.find(e=>e.type==='copied_phase_skill_created'&&e.playerId==='p2')!;
  expect(receipt?.details).toMatchObject({originalDefinitionId:originalDefinition,paymentCardId:payment});
  const copyId=receipt.cardInstanceId!;
  if(s.round.prioritySeat===player(room,'p1').seat)expect(room.passPriority('p1').ok).toBe(true);
  expect(s.round.prioritySeat).toBe(player(room,'p2').seat);
  play('p2',copyId);expect(player(room,'p2').mana).toBe(2);
  expect(effectiveCardDefinition(room.state,copyId)?.cardFace.basePower).toBe(7);
  const a={type:'activate_ability' as const,cardInstanceId:copyId,abilityId:'copied-skill.action'};
  const b={type:'activate_ability' as const,cardInstanceId:copyId,abilityId:'copied-skill.combat'};
  const total=()=>comb.getTotalPowerBreakdowns(room.state,{playerId:'p2',totalPower:0}).filter(row=>row.label===copyId+'.total_power').reduce((sum,row)=>sum+row.value,0);
  rejectAtomically(room,'p2',b);dispatch(room,'p2',a);expect(total()).toBe(3);
  expect(engine.calculateCardPower(room.state,copyId,0).value).toBe(7);
  engine.advanceAbilityPhase(room.state,'battle',3);room.state.round.prioritySeat=player(room,'p2').seat;
  dispatch(room,'p2',b);expect(total()).toBe(6);
  expect(engine.calculateCardPower(room.state,copyId,0).value).toBe(7);
  expect(player(room,'p2').mana).toBe(2);rejectAtomically(room,'p2',b);
  room=restoreMatchSession(room.serializeSession(),cfg);expect(total()).toBe(6);
},30000);