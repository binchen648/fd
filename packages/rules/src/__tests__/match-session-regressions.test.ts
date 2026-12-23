import { afterKiritsuguSetup } from './kiritsugu-fixture-opening';
import { describe, expect, it } from 'vitest';
import { createMatchSession, resolveBattlefield, restoreMatchSession, type GameState } from '../index';
import type { ActivateAbilityAction } from '../ability/types';

// Keep these gameplay fixtures independent of additions to the playable roster.
const referenceSevenMasters = [
  'master.kayneth', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.olga-marie',
] as const;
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

function armRemoteOperation(session: ReturnType<typeof createMatchSession>, playerId: string, cardInstanceId: string): void {
  setPriority(mutableState(session), playerId, 'battle');
  const result = session.dispatchPlayerAction(playerId, {
    type: 'activate_ability', cardInstanceId, abilityId: 'basic.preparation.win-bonus',
  });
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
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
    const session = afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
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
    const session = afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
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
    const session = afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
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
    const session = afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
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
    const session = afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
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
    setPriority(state, 'p3', 'action');
    const terrainChoice = session.dispatchPlayerAction('p3', {
      type: 'activate_ability', cardInstanceId: 'test-p3-basic-preparation', abilityId: 'basic.preparation.ranged-operation',
    });
    expect(terrainChoice.ok, JSON.stringify(terrainChoice.rejection)).toBe(true);
    armRemoteOperation(session, 'p3', 'test-p3-basic-preparation');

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

  it('offers the real Remote Operation terrain choice in action, without doubling before use', () => {
    const session = afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
    const state = mutableState(session);
    const playerId = 'p3';
    const cardInstanceId = 'test-p3-optional-basic-preparation';
    setPriority(state, playerId, 'advance');
    expect(session.dispatchPlayerAction(playerId, { type: 'deploy_player', locationId: 'miyama_town' }).ok).toBe(true);
    state.cards.push({ instanceId: cardInstanceId, definitionId: 'basic.preparation', ownerPlayerId: playerId,
      controllerPlayerId: playerId, zone: 'attack_area', visibility: { scope: 'public' } });
    state.abilityRuntime!.cardState[cardInstanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
    const command = { type: 'activate_ability', cardInstanceId, abilityId: 'basic.preparation.ranged-operation' } as const;
    const offered = () => session.getPlayerView(playerId).legalActions.some(action =>
      action.type === command.type && action.cardInstanceId === cardInstanceId && action.abilityId === command.abilityId);
    expect(offered()).toBe(false);
    expect(session.dispatchPlayerAction(playerId, command).ok).toBe(false);
    setPriority(state, playerId, 'action');
    expect(offered()).toBe(true);
    expect(session.getPlayerView('p2').legalActions).not.toContainEqual(command);
    expect(session.getClientProjection('spectator:remote-operation').view.legalActions).toEqual([]);
    const beforeChoice = restoreMatchSession(session.serializeSession());
    expect(beforeChoice.getPlayerView(playerId).legalActions).toContainEqual(command);
    armRemoteOperation(beforeChoice, playerId, cardInstanceId);
    const resultBefore = resolveBattlefield(beforeChoice.state, { battlefieldId: 'miyama_town' }).nextState.battleResults.at(-1);
    expect(resultBefore?.participantBreakdowns.find(row => row.playerId === playerId)?.modifiers)
      .toContainEqual(expect.objectContaining({ source: 'location', value: 3 }));
    expect(resultBefore?.vpAdjustments?.filter(row => row.label === 'basic.preparation.win_bonus'))
      .toEqual([expect.objectContaining({ playerId, delta: 2 })]);
    expect(session.dispatchPlayerAction('p2', command).ok).toBe(false);
    expect(session.dispatchPlayerAction(playerId, command).ok).toBe(true);
    expect(session.dispatchPlayerAction(playerId, command).ok).toBe(false);
    const secondSource = cardInstanceId + '-copy';
    session.state.cards.push({ instanceId: secondSource, definitionId: 'basic.preparation', ownerPlayerId: playerId,
      controllerPlayerId: playerId, zone: 'attack_area', visibility: { scope: 'public' } });
    session.state.abilityRuntime!.cardState[secondSource] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
    const second = { ...command, cardInstanceId: secondSource };
    expect(session.getPlayerView(playerId).legalActions).toContainEqual(second);
    expect(session.dispatchPlayerAction(playerId, second).ok).toBe(true);
    expect(session.dispatchPlayerAction(playerId, second).ok).toBe(false);
    const restored = restoreMatchSession(session.serializeSession());
    expect(restored.getPlayerView(playerId).legalActions).not.toContainEqual(command);
    expect(restored.dispatchPlayerAction(playerId, command).ok).toBe(false);
    const settle = () => resolveBattlefield(restored.state, { battlefieldId: 'miyama_town' }).nextState.battleResults.at(-1)!;
    const bonus = () => settle().vpAdjustments?.filter(row => row.label === 'basic.preparation.win_bonus').map(row => row.delta) ?? [];
    const terrain = () => settle().participantBreakdowns.find(row => row.playerId === playerId)?.modifiers.find(row => row.source === 'location')?.value;
    expect(terrain()).toBe(12);
    expect(bonus()).toEqual([]);
    armRemoteOperation(restored, playerId, cardInstanceId);
    expect(bonus()).toEqual([2]);
    armRemoteOperation(restored, playerId, secondSource);
    expect(bonus()).toEqual([4]);
    expect(restored.dispatchPlayerAction(playerId,{type:'activate_ability',cardInstanceId:secondSource,abilityId:'basic.preparation.win-bonus'}).ok).toBe(false);
    expect(bonus()).toEqual([4]);
    restored.state.abilityRuntime!.cardState[cardInstanceId]!.active = false;
    expect(terrain()).toBe(6);
    expect(bonus()).toEqual([2]);
    restored.state.abilityRuntime!.cardState[secondSource]!.active = false;
    expect(terrain()).toBe(3);
    expect(bonus()).toEqual([]);
    setPriority(state, playerId, 'battle');
    expect(offered()).toBe(false);
  });

  it.each([3, 4])('keeps all %i declared Remote Operation entities independent through seal, restore and close', n => {
    const room = afterKiritsuguSetup(createMatchSession({ preserveRosterOrder:true, startingMasterIds: referenceSevenMasters,
      startingServantIds: [referenceSevenServants[0], 'servant.sasaki', ...referenceSevenServants.slice(2)], seed:20260906, humanPlayerId:'p1' }));
    const p='p3', area='miyama_town' as const;
    setPriority(room.state,p,'advance');
    expect(room.dispatchPlayerAction(p,{type:'deploy_player',locationId:area}).ok).toBe(true);
    const sealOwner=room.state.players.find(u=>u.id==='p2')!;
    sealOwner.locationId='shinto';
    const blade=room.state.cards.find(c=>c.controllerPlayerId==='p2' && c.definitionId==='servant.sasaki.skill.sc-sasaki-2')!;
    blade.zone='attack_area'; blade.visibility={scope:'public'};
    const active=()=>({active:true,faceDown:false,playedRound:room.state.round.roundNumber});
    room.state.abilityRuntime!.cardState[blade.instanceId]=active();
    const ids=Array.from({length:n+1},(_,i)=>'physical-remote-'+i);
    for(const id of ids){
      room.state.cards.push({instanceId:id,definitionId:'basic.preparation',ownerPlayerId:p,controllerPlayerId:p,zone:'attack_area',visibility:{scope:'public'}});
      room.state.abilityRuntime!.cardState[id]=active();
    }
    const cmd=(id:string,phase:'action'|'battle')=>({type:'activate_ability' as const,cardInstanceId:id,
      abilityId:phase==='action'?'basic.preparation.ranged-operation':'basic.preparation.win-bonus'});
    setPriority(room.state,'p2','action');
    expect(room.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:blade.instanceId,abilityId:'sc-sasaki-2.same-battlefield-silence'}).ok).toBe(true);
    for(const phase of ['action','battle'] as const){
      setPriority(room.state,p,phase);
      for(const id of ids.slice(0,n)){
        const a=cmd(id,phase);
        expect(room.getPlayerView(p).legalActions).toContainEqual(a);
        expect(room.dispatchPlayerAction(p,a).ok).toBe(true);
        expect(room.dispatchPlayerAction(p,a).ok).toBe(false);
      }
    }
    expect(room.getPlayerView(p).legalActions).toContainEqual(cmd(ids[n]!, 'battle'));
    // A previously declared Second Blade begins affecting the player only upon sharing the battlefield.
    room.state.players.find(u=>u.id==='p2')!.locationId=area;
    const restored=restoreMatchSession(room.serializeSession());
    expect(restored.getPlayerView(p).legalActions).not.toContainEqual(cmd(ids[n]!, 'battle'));
    expect(restored.dispatchPlayerAction(p,cmd(ids[n]!, 'battle')).ok).toBe(false);
    const check=(count:number)=>{
      const b=resolveBattlefield(restored.state,{battlefieldId:area}).nextState.battleResults.at(-1)!;
      expect(b.winnerPlayerIds).toContain(p);
      expect(b.participantBreakdowns.find(r=>r.playerId===p)?.modifiers).toContainEqual(expect.objectContaining({source:'location',value:3*2**count}));
      expect(b.vpAdjustments?.filter(r=>r.playerId===p && r.label==='basic.preparation.win_bonus').map(r=>r.delta)).toEqual([2*count]);
    };
    check(n);
    restored.state.abilityRuntime!.cardState[ids[0]!]!.active=false;
    check(n-1);
  });

  it('publishes the paid Remote Operation bonus as its own public scoring reason', () => {
    const session = afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
    const state = mutableState(session);
    const winner = state.players.find(player => player.id === 'p3')!;
    const cardInstanceId = 'test-p3-remote-operation-reward';
    state.eventPlacements = [];
    winner.locationId = 'miyama_town';
    for (const opponent of state.players) if (opponent !== winner) delete opponent.locationId;
    state.cards.push({ instanceId: cardInstanceId, definitionId: 'basic.preparation', ownerPlayerId: winner.id,
      controllerPlayerId: winner.id, zone: 'attack_area', visibility: { scope: 'public' } });
    state.abilityRuntime!.cardState[cardInstanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
    armRemoteOperation(session, winner.id, cardInstanceId);
    const runtime = session as unknown as { resolveBattlePhase(): void };
    runtime.resolveBattlePhase();
    for (const viewer of [winner.id, 'p1', 'spectator:remote-operation']) {
      const rows = session.projectToClientState(viewer).logs.filter(log => log.type === 'battle_scored' && log.payload?.battlefieldId === 'miyama_town');
      expect(rows).toHaveLength(1);
      expect(rows[0]?.payload).toMatchObject({ specialAwards: [{ playerId: winner.id, reasons: [
        { source: 'battle_vp', label: 'basic.preparation.win_bonus', value: 2 },
      ] }] });
      expect(JSON.stringify(rows[0]?.payload)).not.toContain(cardInstanceId);
    }
  });

  it('offers dash movement in action phase only after the special card is active', () => {
    const session = afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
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
    const session=afterKiritsuguSetup(createMatchSession({startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants,seed:20260906,humanPlayerId:'p1'}));
    setPriority(session.state,'p1','action');
    session.state.players.find(p=>p.id==='p1')!.locationId='magic_workshop';
    const source=session.state.cards.find(c=>c.controllerPlayerId==='p1'&&session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='command_spell')!;
    session.getPlayerView('p1');const before=session.getState();
    expect(session.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===source.instanceId&&a.abilityId==='command-spell.free-move')).toBe(false);
    expect(session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'command-spell.free-move'}).ok).toBe(false);
    expect(session.getState()).toEqual(before);
  });

  it('keeps an active Dash unavailable under the real seeded entry/exit barrier', () => {
    const session=afterKiritsuguSetup(createMatchSession({startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants,seed:20260906,humanPlayerId:'p1'}));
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

it('offers Remote Operation conditional VP during battle and never pays an unarmed winner', () => {
  const session = afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters, startingServantIds: referenceSevenServants, seed: 20260906, humanPlayerId: 'p1' }));
  const state = mutableState(session);
  const playerId = 'p3';
  const cardInstanceId = 'test-optional-remote-operation-win';
  state.eventPlacements = [];
  for (const opponent of state.players) {
    if (opponent.id === playerId) opponent.locationId = 'miyama_town';
    else delete opponent.locationId;
  }
  state.cards.push({ instanceId: cardInstanceId, definitionId: 'basic.preparation', ownerPlayerId: playerId,
    controllerPlayerId: playerId, zone: 'attack_area', visibility: { scope: 'public' } });
  state.abilityRuntime!.cardState[cardInstanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
  const claim = { type: 'activate_ability', cardInstanceId, abilityId: 'basic.preparation.win-bonus' } as const;
  expect(session.getPlayerView(playerId).legalActions).not.toContainEqual(claim);
  setPriority(state, playerId, 'battle');
  expect(session.getPlayerView(playerId).legalActions).toContainEqual(claim);
  expect(session.getPlayerView('p1').legalActions).not.toContainEqual(claim);
  expect(session.getClientProjection('spectator:remote-operation').view.legalActions).toEqual([]);
  const score = (source: GameState) => resolveBattlefield(source, { battlefieldId: 'miyama_town' }).nextState.battleResults.at(-1);
  const unarmed = score(state);
  expect(unarmed?.winnerPlayerId).toBe(playerId);
  expect((unarmed?.vpAdjustments ?? []).filter(row => row.label === 'basic.preparation.win_bonus')).toEqual([]);
  const originalVp = state.players.find(player => player.id === playerId)!.vp;
  expect(session.dispatchPlayerAction('p1', claim).ok).toBe(false);
  expect(session.dispatchPlayerAction(playerId, claim).ok).toBe(true);
  expect(state.players.find(player => player.id === playerId)!.vp).toBe(originalVp);
  expect(session.dispatchPlayerAction(playerId, claim).ok).toBe(false);
  const restored = restoreMatchSession(session.serializeSession());
  expect(restored.getPlayerView(playerId).legalActions).not.toContainEqual(claim);
  expect(score(restored.state)?.vpAdjustments?.filter(row => row.label === 'basic.preparation.win_bonus'))
    .toEqual([expect.objectContaining({ playerId, delta: 2 })]);
  const armedLoser = restoreMatchSession(session.serializeSession());
  armedLoser.state.players.find(player => player.id === 'p1')!.locationId = 'miyama_town';
  for (let i = 0; i < 2; i++) {
    const instanceId = 'opponent-strong-attack-' + i;
    armedLoser.state.cards.push({ instanceId, definitionId: 'basic.strength.5', ownerPlayerId: 'p1',
      controllerPlayerId: 'p1', zone: 'attack_area', visibility: { scope: 'public' } });
    armedLoser.state.abilityRuntime!.cardState[instanceId] = { active: true, faceDown: false, playedRound: state.round.roundNumber };
  }
  const lost = score(armedLoser.state);
  expect(lost?.winnerPlayerId).toBe('p1');
  expect((lost?.vpAdjustments ?? []).filter(row => row.label === 'basic.preparation.win_bonus')).toEqual([]);
  restored.state.abilityRuntime!.cardState[cardInstanceId]!.active = false;
  expect((score(restored.state)?.vpAdjustments ?? []).filter(row => row.label === 'basic.preparation.win_bonus')).toEqual([]);
});
