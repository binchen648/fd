import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack, type CompiledPlaytestContentLibrary } from '@fd/content';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { rawThrudTerminalAbility, THRUD, THRUD_TERMINAL, isThrudTerminalAbility } from '../../src/ability/thrud-terminal-close';
import { isCardCloseForbidden } from '../../src/ability/card-close-forbid';
import { createSeededGameState } from '../../src/tools/seeded-state';
import * as rules from '../../src/index';
import type { CardInstance } from '../../src/schema/card';

function setup(mode: 'played' | 'placement' | 'retriggered') {
  const archive = JSON.parse(readFileSync(new URL('../fixtures/valkyrie-hildr-candidate-authoring.json', import.meta.url), 'utf8')) as CompiledPlaytestContentLibrary['rules']['archives'][number];
  const authoring = archive.cards.find(c => c.id === THRUD)!;
  authoring.abilities.push(rawThrudTerminalAbility() as typeof authoring.abilities[number]);
  const { library } = compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: fileURLToPath(new URL('../../../../', import.meta.url)) }));
  library.rules.archives = library.rules.archives.filter(a => a.id !== 'servant.valkyrie');
  library.rules.archives.push(archive);
  const pack = compileExecutableCardPack(library);
  expect(isThrudTerminalAbility(pack.cards[THRUD]!.abilities.find(a => a.id === THRUD_TERMINAL)!)).toBe(true);
  const session = rules.createMatchSession({ humanPlayerId: 'p1', humanPlayerIds: ['p1', 'p2', 'p3'], restorePackKind: 'trusted_authoring_fixture' });
  const s = createSeededGameState({ activeSeats: [1, 2, 3] });
  s.round.activePhase = 'action';
  s.round.prioritySeat = 1;
  s.players[0]!.servantCardId = 'servant.valkyrie';
  s.players[0]!.mana = 12;
  s.players[0]!.locationId = 'miyama_town';
  s.players[1]!.locationId = 'shinto';
  s.players[2]!.locationId = 'shinto';
  session.state = s;
  session.logs = [];
  session.replay = [];
  session.replaySnapshots = [];
  session.battleHistory = [];
  const put = (instanceId: string, definitionId: string, zone: string, player = 'p1'): CardInstance =>
    ({ instanceId, definitionId, zone, controllerPlayerId: player, ownerPlayerId: player,
      visibility: zone === 'hand' ? { scope: 'owner_only', ownerPlayerId: player } : { scope: 'public' } });
  s.cards = [
    put('thrud', THRUD, mode === 'played' ? 'hand' : 'attack_area'),
    ...(mode === 'retriggered' ? [put('s3','servant.valkyrie.skill.sc-valkyrie-3','attack_area')] : []),
    put('own-hildr','card.x-commanderhildr','attack_area'),
    put('enemy-same-definition',THRUD,'attack_area','p3'),
    put('own-ordinary','card.cardb1','attack_area'),
    put('enemy-discard','card.x-commanderortlinde','discard','p2'),
  ];
  rules.initializeAbilityRuntime(s, pack);
  rules.initializeActionTurns(s);
  for (const c of s.cards.filter(c => c.zone === 'attack_area')) s.abilityRuntime!.cardState[c.instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
  return session;
}

function advanceThroughCombat(session: ReturnType<typeof setup>) {
  for (const actor of ['p1','p2','p3']) {
    const act = (type: 'skip_normal_move' | 'complete_empty_regular_play' | 'confirm_staged_attack') => {
      const action = session.getPlayerView(actor).legalActions.find(a => a.type === type);
      if (action) expect(session.dispatchPlayerAction(actor, action).ok).toBe(true);
    };
    act('skip_normal_move');
    act('confirm_staged_attack');
    act('complete_empty_regular_play');
    const passed = session.passPriority(actor); expect(passed.ok, actor + JSON.stringify(passed.rejection) + JSON.stringify(session.getPlayerView(actor).legalActions)).toBe(true);
  }
  expect(session.state.round.activePhase).toBe('battle');
  for (const actor of ['p1','p2','p3']) expect(session.passPriority(actor).ok).toBe(true);
  expect(session.runUntilHumanInputOrRoundEnd()).toBe('round_end');
}

it.each(['played', 'placement', 'retriggered'] as const)('terminal closure distinguishes placement from genuine on-play (%s)', mode => {
  const start = setup(mode);
  if (mode === 'played') {
    expect(start.dispatchPlayerAction('p1', { type:'skip_normal_move' }).ok).toBe(true);
    expect(start.dispatchPlayerAction('p1', { type:'stage_attack_card', cardInstanceId:'thrud', faceDown:false }).ok).toBe(true);
    expect(start.dispatchPlayerAction('p1', { type:'confirm_staged_attack' }).ok).toBe(true);
    expect(start.state.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({ instanceId:'thrud', faceDown:false }));
  }
  if (mode === 'retriggered') {
    const used = start.dispatchPlayerAction('p1', { type:'activate_ability', cardInstanceId:'s3', abilityId:'false-gungnir-retrigger-commanders' });
    expect(used.ok, JSON.stringify(used.rejection)).toBe(true);
    expect(start.state.abilityRuntime!.attackPlayFacts ?? []).toHaveLength(0);
  }
  const session = rules.restoreMatchSession(start.serializeSession(), { restorePackKind: 'trusted_authoring_fixture' });
  expect(session.state.abilityRuntime!.events.filter(e => e.type === 'attack_closed')).toHaveLength(0);
  const runtime = session.state.abilityRuntime!;
  runtime.preventEffects = true;
  const protection = { operation: 'forbid', rule: 'card_close',
    scope: { controller: 'self', constraints: [{ type:'has_card_id', cardId:THRUD }] },
    lifecycle: { duration:'this_round' } };
  runtime.ongoingEffects.push({
    id:'fixture.commander-close-protection', sourceCardId:'enemy-same-definition', abilityId:'fixture.commander-close-protection',
    controllerId:'p3', starts:'immediate', duration:'this_round', startRound:session.state.round.roundNumber,
    expiresAtRound:session.state.round.roundNumber+1, cleanup:'expire_after_duration', publicZones:[],
    ruleModifiers:[{ sourceCardId:'enemy-same-definition',controllerId:'p3',definition:protection }],
  });
  expect(isCardCloseForbidden(session.state, 'enemy-same-definition')).toBe(true);
  advanceThroughCombat(session);
  const closed = session.state.abilityRuntime!.events.filter(e => e.type === 'attack_closed').map(e => e.sourceCardId);
  expect(closed.sort()).toEqual(mode === 'placement' ? [] : ['enemy-same-definition', 'own-hildr']);
  expect(session.state.cards.find(c=>c.instanceId==='enemy-discard')?.zone).toBe('discard');
  expect(session.runUntilHumanInputOrRoundEnd()).toBe('round_end');
  expect(session.state.abilityRuntime!.events.filter(e=>e.type==='attack_closed')).toHaveLength(closed.length);
});
