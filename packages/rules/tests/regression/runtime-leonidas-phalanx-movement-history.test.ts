import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { advanceAbilityPhase, getLegalActions } from '../../src/ability/interpreter';
import { MatchSession, restoreMatchSession } from '../../src/match-session';

const phalanx = 'sc-leonidas-3.phalanx';
const auth = { persistenceSecret:'batch01-phalanx-test-only', persistenceScope:'batch01-phalanx' };

it.each(['none','deploy-only','stay','leave','signed-leave'] as const)('uses same-round actual movement rather than occupancy or deployment for Phalanx: %s', (mode) => {
  const ingress = mode === 'stay' || mode === 'leave' || mode === 'signed-leave';
  const leave = mode === 'leave' || mode === 'signed-leave';
  const main = ['servant.leonidas','servant.ereshkigal'];
  const fillers = Object.entries(pack.rules.decks)
    .filter(([id,deck]) => deck.length === 12 && !main.includes(id)).slice(0,5).map(([id]) => id);
  const session = new MatchSession({
    ...auth, seed:17, preserveRosterOrder:true,
    startingServantIds:[...main,...fillers],
    startingMasterIds:['master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.waver'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
  });
  const state = session.state;
  const run = (id:string, command:Parameters<MatchSession['dispatchPlayerAction']>[1], table=session) => {
    const result = table.dispatchPlayerAction(id, command);
    expect(result.ok, JSON.stringify({command,error:result.rejection})).toBe(true);
  };
  for (let i=0; i<24; i++) {
    const { pendingDecision:d, responseWindows:[w] } = state.abilityRuntime!;
    if (!d && !w) break;
    if (d) run(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else run(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  state.round = { ...state.round,roundNumber:2,activePhase:'advance',prioritySeat:1 };
  for (const p of state.players) {
    p.locationId = p.id === 'p1' || p.id === 'p3' ? 'shinto' : p.id === 'p2' ? 'miyama_town' : 'magic_workshop';
  }
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  const player = (id:string) => state.players.find(p=>p.id===id)!;
  const card = (playerId:string,definitionId:string) => state.cards.find(c=>c.ownerPlayerId===playerId&&c.definitionId===definitionId)!.instanceId;
  const stagePair = (id:string, source:string) => {
    run(id,{type:'stage_attack_card',cardInstanceId:source});
    const companion = getLegalActions(state,id).find(a=>a.type==='stage_attack_card' && a.cardInstanceId!==source);
    expect(companion).toBeDefined();
    run(id,{type:'stage_attack_card',cardInstanceId:companion!.cardInstanceId!,
      ...(companion!.faceDown === true ? {faceDown:true} : {}),
      ...(companion!.declaredAttribute ? {declaredAttribute:companion!.declaredAttribute} : {})});
    run(id,{type:'confirm_staged_attack'});
  };
  if (mode === 'deploy-only') {
    delete player('p2').locationId;
    state.round.prioritySeat = player('p2').seat;
    const deployment = session.getPlayerView('p2').legalActions.find(a=>a.type==='deploy_player' && a.locationId==='shinto');
    expect(deployment).toBeDefined();
    run('p2',{type:'deploy_player',locationId:'shinto',terrainBid:deployment!.terrainBid});
    expect(player('p2').locationId).toBe('shinto');
    expect(session.logs).toContainEqual(expect.objectContaining({
      type:'player_deployed',payload:expect.objectContaining({playerId:'p2',locationId:'shinto'}),
    }));
  }
  advanceAbilityPhase(state,'action',2);

  const source = card('p1','servant.leonidas.skill.sc-leonidas-3');
  state.round.prioritySeat = player('p1').seat;
  player('p1').mana = 12;
  run('p1',{type:'skip_normal_move'});
  stagePair('p1',source);

  if (ingress) {
    state.round.prioritySeat = player('p2').seat;
    player('p2').mana = 12;
    run('p2',{type:'normal_move',locationId:'shinto'});
    expect(player('p2').locationId).toBe('shinto');
    expect(state.log).toContainEqual(expect.objectContaining({
      type:'movement', payload:expect.objectContaining({playerId:'p2',from:'miyama_town',to:'shinto',movementKind:'normal'}),
    }));
  }
  if (leave) {
    const movingSource = card('p2','servant.ereshkigal.skill.sc-ereshkigal-1');
    stagePair('p2',movingSource);
    run('p2',{type:'activate_ability',cardInstanceId:movingSource,abilityId:'sc-ereshkigal-1.battle-continuation'});
    const d = state.abilityRuntime!.pendingDecision!;
    expect(d.candidates).toContain('recon');
    run('p2',{type:'choose_target',decisionId:d.id,selectedIds:['recon']});
    expect(player('p2').locationId).toBe('recon');
    expect(state.log).toContainEqual(expect.objectContaining({
      type:'movement', payload:expect.objectContaining({playerId:'p2',from:'shinto',to:'recon',movementKind:'effect',roundNumber:2}),
    }));
  }
  advanceAbilityPhase(state,'battle',2);
  state.round.prioritySeat = player('p1').seat;
  expect(player('p3').locationId).toBe('shinto');
  expect(state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(state.abilityRuntime!.responseWindows).toEqual([]);
  expect(state.abilityRuntime!.hostRequests).toEqual([]);
  const internalMarker = 'phalanx-internal-history-fixture';
  if (mode === 'signed-leave') {
    state.log.push({type:'diagnostic',message:internalMarker,payload:{internalMarker}});
  }
  const replay = mode === 'signed-leave' ? restoreMatchSession(session.serializeSession(),auth) : session;
  if (mode === 'signed-leave') {
    expect(replay.state.log).toContainEqual(expect.objectContaining({message:internalMarker}));
    for (const viewer of ['p1','p2','spectator:phalanx']) {
      expect(JSON.stringify(replay.projectToClientState(viewer))).not.toContain(internalMarker);
    }
  }
  const offer = getLegalActions(replay.state,'p1').find(a=>a.type==='activate_ability' && a.cardInstanceId===source && a.abilityId===phalanx);
  expect(Boolean(offer)).toBe(ingress);
  if (ingress) {
    run('p1',{type:'activate_ability',cardInstanceId:source,abilityId:phalanx},replay);
    const board = (replay.state as typeof state & {modeState:{terrainBonuses:Array<Record<string,unknown>>}}).modeState;
    expect(board.terrainBonuses.filter(b=>b.sourceCardId===source&&b.abilityId===phalanx)).toEqual([
      expect.objectContaining({playerId:'p1',bonus:3,layer:'base'}),
    ]);
  }
});
