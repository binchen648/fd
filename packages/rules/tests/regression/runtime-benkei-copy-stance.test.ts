import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import * as engine from '../../src/ability/interpreter';
import { effectiveCardDefinition } from '../../src/ability/temporary-attacks';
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
