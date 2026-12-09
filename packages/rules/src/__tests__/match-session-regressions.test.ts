import { afterKiritsuguSetup } from './kiritsugu-fixture-opening';
import { describe, expect, it } from 'vitest';
import { createMatchSession, resolveBattlefield, type GameState } from '../index';
import type { ActivateAbilityAction } from '../ability/types';

// Keep these seeded gameplay fixtures independent of additions to the playable pool.
const referenceSevenServants = [
  'servant.artoriac', 'servant.drake', 'servant.achilles', 'servant.artoria-alt',
  'servant.ereshkigal', 'servant.tomoe', 'servant.kintoki',
] as const;

function mutableState(session: ReturnType<typeof createMatchSession>): GameState {
  return (session as unknown as { state: GameState }).state;
}

function setPriority(state: GameState, playerId: string, phase: GameState['round']['activePhase']): void {
  const player = state.players.find((candidate) => candidate.id === playerId);
  expect(player).toBeDefined();
  state.round.activePhase = phase;
  state.round.prioritySeat = player!.seat;
}

function moveDeckCardsToHand(state: GameState, playerId: string, count: number): string[] {
  const cards = state.cards.filter((card) => card.ownerPlayerId === playerId && card.zone === 'deck').slice(0, count);
  expect(cards).toHaveLength(count);
  for (const card of cards) {
    card.zone = 'hand';
    card.visibility = { scope: 'owner_only', ownerPlayerId: playerId };
  }
  return cards.map((card) => card.instanceId);
}

describe('match session gameplay regressions', () => {
  it('projects correct basic special attack costs and power', () => {
    const session = afterKiritsuguSetup(createMatchSession({ seed: 20260906 }));
    const pack = mutableState(session).abilityRuntime!.pack.cards;

    expect(pack['basic.preparation']?.cardFace).toMatchObject({ cost: 1, basePower: 2 });
    expect(pack['basic.surveil']?.cardFace).toMatchObject({ cost: 1, basePower: 3 });
    expect(pack['basic.luck']?.cardFace).toMatchObject({ cost: 0, basePower: 4 });
  });

  it('does not offer ordinary advance deployment to recon', () => {
    const session = afterKiritsuguSetup(createMatchSession({ startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
    const state = mutableState(session);
    setPriority(state, 'p1', 'advance');
    delete state.players.find((player) => player.id === 'p1')!.locationId;

    const actions = session.getPlayerView('p1').legalActions;
    expect(actions).not.toContainEqual({ type: 'deploy_player', locationId: 'recon' });
    expect(actions).toContainEqual({ type: 'deploy_player', locationId: 'magic_workshop' });

    const result = session.dispatchPlayerAction('p1', { type: 'deploy_player', locationId: 'recon' });
    expect(result.ok).toBe(false);
    expect(result.rejection?.code).toBe('illegal_deployment');
  });

  it('keeps command spell effects reusable while seals remain', () => {
    const session = afterKiritsuguSetup(createMatchSession({ startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
    const state = mutableState(session);
    setPriority(state, 'p1', 'action');
    // L1 fixture: provide a legal battlefield origin and isolate unrelated seeded events.
    state.players.find(player => player.id === 'p1')!.locationId = 'miyama_town';
    state.eventPlacements = [];
    (state as any).modeState.movementLocks = [];
    const commandSpell = state.cards.find((card) =>
      card.controllerPlayerId === 'p1' &&
      state.abilityRuntime?.pack.cards[card.definitionId]?.cardType === 'command_spell');
    expect(commandSpell).toBeDefined();

    const before = session.getPlayerView('p1').legalActions
      .filter((action): action is ActivateAbilityAction =>
        action.type === 'activate_ability' && action.cardInstanceId === commandSpell!.instanceId)
      .map((action) => action.abilityId)
      .sort();
    expect(before).toEqual(['command-spell.free-move', 'command-spell.gain-mana', 'command-spell.power-victory']);

    const result = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: commandSpell!.instanceId,
      abilityId: 'command-spell.gain-mana',
    });
    expect(result.ok).toBe(true);
    expect((state.players.find((player) => player.id === 'p1') as { commandSpells?: number }).commandSpells).toBe(2);

    const after = session.getPlayerView('p1').legalActions
      .filter((action): action is ActivateAbilityAction =>
        action.type === 'activate_ability' && action.cardInstanceId === commandSpell!.instanceId)
      .map((action) => action.abilityId)
      .sort();
    expect(after).toEqual(['command-spell.free-move', 'command-spell.gain-mana', 'command-spell.power-victory']);
  });

  it('allows the normal two-card attack batch and rejects a third attack in the round', () => {
    const session = afterKiritsuguSetup(createMatchSession({ startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
    const state = mutableState(session);
    setPriority(state, 'p1', 'action');
    state.players.find((player) => player.id === 'p1')!.mana = 10;
    const [first, second, third] = moveDeckCardsToHand(state, 'p1', 3);
    expect(session.dispatchPlayerAction('p1', { type: 'skip_normal_move' }).ok).toBe(true);

    const staged = session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: first! });
    expect(staged.ok).toBe(true);
    expect(session.getPlayerView('p1').legalActions).toContainEqual({ type: 'stage_attack_card', cardInstanceId: second });
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: second! }).ok).toBe(true);

    const confirmed = session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' });
    expect(confirmed.ok).toBe(true);

    const thirdResult = session.dispatchPlayerAction('p1', { type: 'play_card', cardInstanceId: third! });
    expect(thirdResult.ok).toBe(false);
    expect(thirdResult.rejection?.code).toBe('attack_play_limit_reached');
  });

  it('preserves deployment terrain slots when another player later moves into the battlefield', () => {
    const session = afterKiritsuguSetup(createMatchSession({ startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
    const state = mutableState(session);
    for (const playerId of ['p3', 'p4']) {
      setPriority(state, playerId, 'advance');
      delete state.players.find((player) => player.id === playerId)!.locationId;
      expect(session.dispatchPlayerAction(playerId, { type: 'deploy_player', locationId: 'miyama_town' }).ok).toBe(true);
    }
    state.players.find((player) => player.id === 'p1')!.locationId = 'miyama_town';

    const result = resolveBattlefield(state, { battlefieldId: 'miyama_town' }).nextState.battleResults.at(-1);
    expect(result?.participantBreakdowns.find((entry) => entry.playerId === 'p3')?.modifiers)
      .toContainEqual(expect.objectContaining({ source: 'location', value: 3 }));
    expect(result?.participantBreakdowns.find((entry) => entry.playerId === 'p4')?.modifiers)
      .toContainEqual(expect.objectContaining({ source: 'location', value: 1 }));
    expect(result?.participantBreakdowns.find((entry) => entry.playerId === 'p1')?.modifiers ?? [])
      .not.toContainEqual(expect.objectContaining({ source: 'location' }));
  });

  it('applies remote operation terrain doubling and win bonus from the real special card', () => {
    const session = afterKiritsuguSetup(createMatchSession({ startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
    const state = mutableState(session);
    setPriority(state, 'p3', 'advance');
    expect(session.dispatchPlayerAction('p3', { type: 'deploy_player', locationId: 'miyama_town' }).ok).toBe(true);
    state.cards.push({
      instanceId: 'test-p3-basic-preparation',
      definitionId: 'basic.preparation',
      ownerPlayerId: 'p3',
      controllerPlayerId: 'p3',
      zone: 'attack_area',
      visibility: { scope: 'public' },
    });
    state.abilityRuntime!.cardState['test-p3-basic-preparation'] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
    };

    const result = resolveBattlefield(state, { battlefieldId: 'miyama_town' }).nextState.battleResults.at(-1);
    expect(result?.winnerPlayerId).toBe('p3');
    expect(result?.participantBreakdowns.find((entry) => entry.playerId === 'p3')?.modifiers)
      .toContainEqual(expect.objectContaining({ source: 'location', value: 6 }));
    expect(result?.vpAdjustments).toContainEqual(expect.objectContaining({
      playerId: 'p3',
      delta: 2,
      label: 'basic.preparation.win_bonus',
    }));
  });

  it('offers dash movement in action phase only after the special card is active', () => {
    const session = afterKiritsuguSetup(createMatchSession({ startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
    const state = mutableState(session);
    setPriority(state, 'p1', 'action');
    (state as unknown as { modeState?: { cardPlayForbids?: unknown[] } }).modeState ??= {};
    (state as unknown as { modeState: { cardPlayForbids?: unknown[] } }).modeState.cardPlayForbids = [];
    // Positive activation fixture excludes the seeded barrier; its real lock is tested below.
    state.eventPlacements = [];
    (state as any).modeState.movementLocks = [];
    const player = state.players.find((candidate) => candidate.id === 'p1')!;
    player.locationId = 'miyama_town';
    player.mana = 10;
    const dash = state.cards.find((card) => card.ownerPlayerId === 'p1' && card.definitionId === 'basic.surveil');
    expect(dash).toBeDefined();
    dash!.zone = 'hand';
    dash!.visibility = { scope: 'owner_only', ownerPlayerId: 'p1' };

    expect(session.getPlayerView('p1').legalActions).not.toContainEqual(expect.objectContaining({
      type: 'activate_ability',
      cardInstanceId: dash!.instanceId,
      abilityId: 'basic.surveil.battle-dash',
    }));

    expect(session.dispatchPlayerAction('p1', { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: dash!.instanceId }).ok).toBe(true);
    const supplement = session.getPlayerView('p1').legalActions.find(candidate => candidate.type === 'stage_attack_card');
    expect(supplement).toBeDefined();
    expect(session.dispatchPlayerAction('p1', supplement!).ok).toBe(true);
    expect(session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' }).ok).toBe(true);
    const action = session.getPlayerView('p1').legalActions.find((candidate) =>
      candidate.type === 'activate_ability' &&
      candidate.cardInstanceId === dash!.instanceId &&
      candidate.abilityId === 'basic.surveil.battle-dash') as ActivateAbilityAction | undefined;
    expect(action).toBeDefined();
  });
  it('rejects a movement seal from the workshop without spending a seal', () => {
    const session=afterKiritsuguSetup(createMatchSession({startingServantIds:referenceSevenServants,seed:20260906,humanPlayerId:'p1'}));
    setPriority(session.state,'p1','action');
    session.state.players.find(p=>p.id==='p1')!.locationId='magic_workshop';
    const source=session.state.cards.find(c=>c.controllerPlayerId==='p1'&&session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='command_spell')!;
    session.getPlayerView('p1');const before=session.getState();
    expect(session.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===source.instanceId&&a.abilityId==='command-spell.free-move')).toBe(false);
    expect(session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'command-spell.free-move'}).ok).toBe(false);
    expect(session.getState()).toEqual(before);
  });

  it('keeps an active Dash unavailable under the real seeded entry/exit barrier', () => {
    const session=afterKiritsuguSetup(createMatchSession({startingServantIds:referenceSevenServants,seed:20260906,humanPlayerId:'p1'}));
    setPriority(session.state,'p1','action');
    session.state.players.find(p=>p.id==='p1')!.locationId='miyama_town';
    const source=session.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='basic.surveil')!;
    source.zone='attack_area';source.visibility={scope:'public'};
    session.state.abilityRuntime!.cardState[source.instanceId]={active:true,faceDown:false,playedRound:1};
    expect((session.state as any).modeState.movementLocks).toContainEqual(expect.objectContaining({locationId:'miyama_town',blocksExit:true}));
    session.getPlayerView('p1');const before=session.getState();
    expect(session.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===source.instanceId&&a.abilityId==='basic.surveil.battle-dash')).toBe(false);
    expect(session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'basic.surveil.battle-dash'}).ok).toBe(false);
    expect(session.getState()).toEqual(before);
  });

});
