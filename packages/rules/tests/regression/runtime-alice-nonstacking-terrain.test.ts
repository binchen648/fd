import { expect, it } from 'vitest';
import type { AlicePhantom } from '../../src/ability/alice-play-and-loss';
import { playAbilityCardBatch } from '../../src/ability/interpreter';
import { projectAbilityFieldPower } from '../../src/core/combat-resolver';
import { currentDeploymentBonus } from '../../src/core/terrain-advantage';
import { restoreMatchSession } from '../../src/match-session';
import type { LocationId } from '../../src/schema/location';
import { activate, choose, createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

function table(place: LocationId, alternate?: number[], rival?: string) {
  const session = createPostOpeningSession({ seed: 20260904, humanPlayerIds: humans,
    startingMasterIds: ['master.alice', ...referenceSevenMasters.slice(1)], preserveRosterOrder: true,
    ...(rival ? { startingServantIds: [referenceSevenServants[0],rival,...referenceSevenServants.slice(2)] } : {}),
    persistenceSecret: 'same-terrain-proof-only', persistenceScope: 'alice-terrain-test',
  });
  const { state } = session;
  const mode = (state as typeof state & { modeState: {
    terrainAssignments: Record<string, (string | null)[]>;
    alicePhantoms: Record<string, AlicePhantom>;
  } }).modeState;
  Object.assign(mode, { closedLocations: [], terrainAssignments: {} });
  state.round.activePhase = 'advance';
  state.round.prioritySeat = 1;
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  for (const p of state.players) { delete p.locationId; p.mana = 12; }
  if (place === 'moon_holy_grail') state.locationConfig.enabledLocationIds.push(place);
  if (alternate) state.map = { ...state.map, locations: state.map.locations.map(location =>
    location.id === place ? { ...location, terrainBonuses: alternate } : location) };
  const source = state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === 'master.alice.skill.s1')!;
  return { session, state, mode, source };
}

function occupy(place: LocationId, phantomFirst: boolean, alternate?: number[]) {
  const result = table(place, alternate);
  const { session, state, source } = result;
  const deployPhantom = () => {
    state.round.prioritySeat = 1;
    activate(session, 'p1', source.instanceId, 'alice.s1.deploy');
    choose(session, 'p1', [place]);
  };
  const deployBody = () => {
    state.round.prioritySeat = 1;
    expect(session.dispatchPlayerCommand('p1', { type: 'deploy_player', locationId: place }).ok).toBe(true);
  };
  if (phantomFirst) { deployPhantom(); deployBody(); }
  else { deployBody(); deployPhantom(); }
  state.round.activePhase = 'battle';
  return result;
}

it.each([
  ['body takes 3 / phantom takes 1', 'miyama_town', false, undefined, 3],
  ['phantom takes 3 / body takes 1', 'miyama_town', true, undefined, 3],
  ['two equal printed slots', 'shinto', false, [1, 1], 1],
  ['Moon Cup phantom takes 4 / body takes 2', 'moon_holy_grail', true, undefined, 4],
] as const)('retains both occupations but settles only one terrain: %s', (_title, place, phantomFirst, alternate, expected) => {
  const { session, state } = occupy(place, phantomFirst, alternate && [...alternate]);
  const selected = 0;
  expect(currentDeploymentBonus(state, 'p1')).toBe(expected);
  expect(projectAbilityFieldPower(state, place, ['p1']).get('p1')).toBe(expected);
  for (const viewerId of ['p1', 'p2', 'spectator:test']) {
    const { view } = session.projectToClientState(viewerId);
    const slots = view.boardLocations![place]!.terrain!;
    expect(slots.slice(0, 2).map(slot => [slot.occupantId, slot.phantom])).toEqual([
      ['p1', phantomFirst], ['p1', !phantomFirst],
    ]);
    expect(slots[selected]).toMatchObject({ contribution: expected });
    expect(slots[1 - selected]).toMatchObject({ supersededBySlotIndex: selected });
    expect(slots[1 - selected]?.contribution).toBeUndefined();
    expect(view.battlePowerBreakdownsByPlayer?.p1?.modifiers.filter(m => m.source === 'location')).toEqual([
      { source: 'location', label: place + '.terrain_1', value: expected },
    ]);
  }
}, 15000);

it('keeps different battlefields independent and resolves one battle result per location', () => {
  const { session, state, source } = table('miyama_town');
  expect(session.dispatchPlayerCommand('p1', { type: 'deploy_player', locationId: 'miyama_town' }).ok).toBe(true);
  state.round.prioritySeat = 1;
  activate(session, 'p1', source.instanceId, 'alice.s1.deploy');
  choose(session, 'p1', ['shinto']);
  state.round.activePhase = 'battle';
  expect(projectAbilityFieldPower(state, 'miyama_town', ['p1']).get('p1')).toBe(3);
  expect(projectAbilityFieldPower(state, 'shinto', ['p1']).get('p1')).toBe(3);
  (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  const mainField = session.getPlayerView('p1').pendingDecision!;
  expect(mainField.candidates).toEqual(['miyama_town', 'shinto']);
  expect(state.abilityRuntime?.pendingDecision).toMatchObject({
    controllerId: 'p1', target: { id: 'alice_primary_battlefield' },
  });
  expect(session.dispatchPlayerAction('p1', {
    type: 'choose_target', decisionId: mainField.id, selectedIds: ['miyama_town'],
  }).ok).toBe(true);
  expect(session.battleHistory.filter(row => row.winnerPlayerIds.includes('p1')).map(row => row.battlefieldId)).toEqual(['miyama_town','shinto']);
}, 15000);

it('keeps the physical slots and the one contribution after signed restore; a power-4 opponent wins', () => {
  const { session, state } = occupy('miyama_town', true);
  state.players.find(p => p.id === 'p2')!.locationId = 'miyama_town';
  state.abilityRuntime!.roundTotalPowerAdjustments = { round: state.round.roundNumber, byPlayer: { p2: 4 } };
  const saved = restoreMatchSession(session.serializeSession(), {
    persistenceSecret: 'same-terrain-proof-only', persistenceScope: 'alice-terrain-test',
  });
  expect(saved.projectToClientState('spectator:test').view.boardLocations?.miyama_town?.terrain).toMatchObject([
    { occupantId: 'p1', phantom: true, contribution: 3 },
    { occupantId: 'p1', phantom: false, supersededBySlotIndex: 0 },
  ]);
  (saved as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  expect(saved.battleHistory.find(row => row.battlefieldId === 'miyama_town')?.winnerPlayerIds).toEqual(['p2']);
}, 15000);

it('still sums two slots legitimately held by the ordinary body, independent of the phantom rule', () => {
  const { session, state, mode } = table('miyama_town');
  state.players[1]!.locationId = 'miyama_town';
  mode.terrainAssignments.miyama_town = ['p2', 'p2'];
  state.round.activePhase = 'battle';
  expect(currentDeploymentBonus(state, 'p2')).toBe(4);
  expect(session.projectToClientState('spectator:test').view.boardLocations?.miyama_town?.terrain).toMatchObject([
    { occupantId: 'p2', contribution: 4 }, { occupantId: 'p2', includedAtSlotIndex: 0 },
  ]);
}, 15000);

it('applies modifiers once after selecting the base, and retains an existing personal terrain override', () => {
  const { state } = occupy('miyama_town', true);
  const mode = (state as typeof state & { modeState: Record<string, unknown> }).modeState;
  Object.assign(mode, {
    terrainBonuses: [{ playerId: 'p1', locationId: 'miyama_town', layer: 'base', bonus: 2 },
      { playerId: 'p1', locationId: 'miyama_town', layer: 'final', bonus: 1 }],
    terrainMultipliers: [{ playerId: 'p1', multiplier: 2 }],
  });
  expect(currentDeploymentBonus(state, 'p1')).toBe((3 + 2) * 2 + 1);
  Object.assign(mode, { retainedTerrain: { p1: { round: state.round.roundNumber, locationId: 'miyama_town', value: 2 } } });
  expect(currentDeploymentBonus(state, 'p1')).toBe((2 + 2) * 2 + 1);
}, 15000);

it('merged Moon Cup uses the higher resolved Alice candidate once, not the primary or higher printed terrain', () => {
  const { session, state, source } = table('moon_holy_grail', [2, 1]);
  expect(session.dispatchPlayerCommand('p1', { type: 'deploy_player', locationId: 'miyama_town' }).ok).toBe(true);
  state.round.prioritySeat = 1;
  activate(session, 'p1', source.instanceId, 'alice.s1.deploy');
  choose(session, 'p1', ['moon_holy_grail']);
  Object.assign((state as typeof state & {modeState: Record<string,unknown>}).modeState, { moonMerge: { round: state.round.roundNumber, other: 'miyama_town', source: 'event' },
    terrainBonuses: [{ playerId: 'p1', locationId: 'moon_holy_grail', layer: 'final', bonus: 4 }] });
  state.round.activePhase = 'battle';
  for (const field of ['miyama_town', 'moon_holy_grail'] as const)
    expect(projectAbilityFieldPower(state, field, ['p1']).get('p1')).toBe(6);
  for (const viewer of ['p1', 'p2', 'spectator:test']) {
    const view = session.projectToClientState(viewer).view;
    expect(view.battlePowerBreakdownsByPlayer?.p1?.effectivePower).toBe(6);
    expect(view.boardLocations?.moon_holy_grail?.terrain?.[0]).toMatchObject({ phantom:true, contribution:6 });
    expect(view.boardLocations?.miyama_town?.terrain?.[0]?.contribution ?? 0).toBe(0);
  }
  (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  const results = session.battleHistory.filter(row => row.winnerPlayerIds.includes('p1'));
  expect(results).toHaveLength(1);
  expect(results[0]?.participantBreakdowns.find(row => row.playerId === 'p1')?.effectivePower).toBe(6);
}, 15000);

it('counts Alice once with both tokens on the secondary physical field in a merged battle', () => {
  const { state } = occupy('moon_holy_grail', true);
  Object.assign((state as typeof state & {modeState:Record<string,unknown>}).modeState, {
    moonMerge:{round:state.round.roundNumber,other:'miyama_town',source:'event'},
  });
  expect([...projectAbilityFieldPower(state, 'miyama_town', ['p1'])]).toEqual([['p1',4]]);
});

it('publishes only the separate phantom field total after regular play; preserves zero and signed recovery', () => {
  const { session, state, source, mode } = table('shinto', [0, 0]);
  expect(session.dispatchPlayerCommand('p1', { type: 'deploy_player', locationId: 'miyama_town' }).ok).toBe(true);
  state.round.prioritySeat = 1;
  activate(session, 'p1', source.instanceId, 'alice.s1.deploy');
  choose(session, 'p1', ['shinto']);
  state.round.activePhase = 'action';
  const viewers = ['p1','p2','spectator:test'];
  const totals = (m: typeof session, id: string) => {
    const v = m.projectToClientState(id).view;
    return [v.players.find(p => p.id === 'p1')?.totalPower, v.boardLocations?.shinto?.phantomPowerByPlayerId];
  };
  for (const id of viewers) expect(totals(session,id)).toEqual([undefined,undefined]);
  Object.assign((state as typeof state & {modeState:typeof mode}).modeState,{actionTurns:{version:1,round:state.round.roundNumber,byPlayer:{p1:{movement:'skipped',regularPlay:'complete'}}}});
  for (const id of viewers) expect(totals(session,id)).toEqual([3,{p1:0}]);
  const attack = state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === 'card.carda1')!;
  attack.zone = 'attack_area'; attack.visibility = {scope:'public'};
  state.abilityRuntime!.cardState[attack.instanceId] = {active:true,faceDown:false,playedRound:state.round.roundNumber};
  state.round.activePhase = 'battle';
  const restored = restoreMatchSession(session.serializeSession(), {
    persistenceSecret:'same-terrain-proof-only', persistenceScope:'alice-terrain-test',
  });
  for (const id of viewers) {
    expect(totals(session,id)).toEqual([5,{p1:2}]);
    expect(totals(restored,id)).toEqual(totals(session,id));
  }
  // Losing permission to see the presence also removes the derived field.
  state.cards.find(c=>c.instanceId===source.instanceId)!.visibility = {scope:'owner_only',ownerPlayerId:'p1'};
  for (const id of ['p2','spectator:test']) {
    const v = session.projectToClientState(id).view;
    expect(v.extraPlayerPresences).toBeUndefined();
    expect(v.boardLocations?.shinto?.phantomPowerByPlayerId).toBeUndefined();
  }
},15000);

it('only publishes one complete total when both presences share a physical or merged battlefield', () => {
  const {session,state,mode}=occupy('miyama_town',true);
  for(const id of ['p1','p2','spectator:test']){
    const v=session.projectToClientState(id).view;
    expect(v.players.find(p=>p.id==='p1')?.totalPower).toBe(3);
    expect(v.boardLocations?.miyama_town?.phantomPowerByPlayerId).toBeUndefined();
  }
  state.locationConfig.enabledLocationIds.push('moon_holy_grail');
  const liveMode=(state as typeof state & {modeState:typeof mode}).modeState;
  liveMode.alicePhantoms.p1!.location='moon_holy_grail';
  Object.assign(liveMode,{moonMerge:{round:state.round.roundNumber,other:'miyama_town',source:'event'},
    terrainBonuses:[{playerId:'p1',locationId:'moon_holy_grail',layer:'final',bonus:4}]});
  for(const id of ['p1','p2','spectator:test']){
    const v=session.projectToClientState(id).view;
    expect(v.players.find(p=>p.id==='p1')?.totalPower).toBe(projectAbilityFieldPower(state,'miyama_town',['p1']).get('p1'));
    expect(v.boardLocations?.moon_holy_grail?.phantomPowerByPlayerId).toBeUndefined();
  }
});

it('does not evaluate a different player awaiting a stored X when reading the phantom field total', () => {
  const {session,state,source}=table('shinto',undefined,'servant.tristan');
  expect(session.dispatchPlayerCommand('p1',{type:'deploy_player',locationId:'miyama_town'}).ok).toBe(true);
  state.round.prioritySeat=1;
  activate(session,'p1',source.instanceId,'alice.s1.deploy');
  choose(session,'p1',['shinto']);
  state.round.activePhase='action';
  state.players[1]!.locationId='shinto';
  state.round.prioritySeat=state.players[1]!.seat;
  Object.assign((state as typeof state & {modeState:Record<string,unknown>}).modeState,
    {actionTurns:{version:1,round:state.round.roundNumber,byPlayer:{p1:{movement:'skipped',regularPlay:'complete'}}}});
  const other=state.cards.find(c=>c.ownerPlayerId==='p2' && c.zone==='hand')!;
  other.zone='discard'; other.visibility={scope:'public'};
  const tristan=state.cards.find(c=>c.ownerPlayerId==='p2' && c.definitionId==='servant.tristan.skill.sc-tristan-2')!;
  expect(tristan.zone).toBe('skill');
  expect(session.dispatchPlayerAction('p2',{type:'skip_normal_move'}).ok).toBe(true);
  const supplement=session.getPlayerView('p2').legalActions.find(a=>a.type==='stage_attack_card' && a.faceDown===true && a.cardInstanceId!==tristan.instanceId);
  if(!supplement || supplement.type!=='stage_attack_card')throw new Error('missing formal face-down supplement');
  playAbilityCardBatch(state,'p2',[{cardInstanceId:tristan.instanceId,faceDown:false},
    {cardInstanceId:supplement.cardInstanceId,faceDown:true}]);
  expect(state.abilityRuntime!.pendingDecision?.controllerId).toBe('p2');
  // Tristan's native pending on-play choice owns X. No other viewer or Alice total may force evaluation.
  expect(()=>projectAbilityFieldPower(state,'shinto',['p2'])).toThrow('Stored card value is unavailable');
  for(const id of ['p1','p2','spectator:test']){
    const v=session.projectToClientState(id).view;
    expect(v.players.find(p=>p.id==='p2')?.totalPower).toBeUndefined();
    expect(v.boardLocations?.shinto?.phantomPowerByPlayerId).toEqual({p1:3});
  }
});
