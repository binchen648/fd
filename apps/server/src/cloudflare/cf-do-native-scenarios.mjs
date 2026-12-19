/** Test-only bounded native-room fixtures, with production cards and dispatch. */
import { createMatchRoom } from '@fd/rules/match-room';

export const families = ['close-to-one', 'close-draw-play', 'attack-offer', 'ordinary', 'ordinary-phase'];
export const clients = ['seat-one', 'seat-two', 'seat-three', 'seat-four', 'seat-five', 'seat-six', 'seat-seven'];
export const watcher = 'native-observer';
export const configFor = (roomId, family) => ({
  roomId, hostClientId: clients[0], seed: 20260907, manualAiSteps: true, emptySeats: true, preserveRosterOrder: true,
  startingMasterIds: ['master.kayneth','master.waver','master.irisviel','master.kiritsugu','master.olga-marie','master.maiya','master.gatou'],
  startingServantIds: [{ 'close-to-one': 'servant.astolfo', 'close-draw-play': 'servant.stheno', 'attack-offer': 'servant.kotarou',
    ordinary: 'servant.artoriac', 'ordinary-phase': 'servant.artoriac' }[family], 'servant.drake','servant.artoria-alt','servant.achilles','servant.tomoe','servant.kintoki','servant.ereshkigal'],
  // Provisioned fixture input, not a production secret or player response.
  persistenceSecret: 'private-workerd-native-fixture-only-20261218',
});
export const requirement = (condition, label) => { if (!condition) throw new Error(label); };

const kinds = {
  'close-to-one': 'opponent_close_non_residual_to_one_v1',
  'close-draw-play': 'battle_drawn_card_optional_play_v1',
  'attack-offer': 'battlefield_attack_offer_choice_v1',
};
const fields = {
  'close-to-one': 'pendingOpponentCloseToOne',
  'close-draw-play': 'pendingBattleCloseDrawPlayTransaction',
  'attack-offer': 'pendingBattlefieldAttackOfferTransaction',
};
const activation = {
  'close-to-one': ['servant.astolfo.skill.sc-astolfo-1', 'panic-flute-close-to-one'],
  'close-draw-play': ['servant.stheno.skill.sc-stheno-3', 'sc-stheno-3.goddess-conceit'],
  'attack-offer': ['servant.kotarou.skill.sc-kotarou-3', 'sc-kotarou-3.offer-stratagem'],
};

export function buildRoom(roomId, family) {
  const room = createMatchRoom(configFor(roomId, family));
  for (const [i, id] of clients.entries()) {
    if (i) room.joinRoom({ clientId: id, displayName: id, role: 'player' });
    room.selectSeat(id, i + 1);
  }
  room.joinRoom({ clientId: watcher, displayName: 'Observer', role: 'spectator' });
  room.startMatch(clients[0]);
  const state = room.session.state, rt = state.abilityRuntime;
  // The phase is arranged directly only before the isolated test genesis. Every
  // relevant opening, pending window, selection, refund and card effect uses native dispatch.
  state.round.activePhase = family === 'attack-offer' || family === 'ordinary' ? 'action' : 'battle';
  state.round.startingSeat = 1;
  state.round.prioritySeat = 1;
  rt.hostRequests = []; rt.responseWindows = [];
  delete rt.pendingDecision;
  state.eventPlacements = []; state.currentSituationModifiers = [];
  state.modeState = { ...state.modeState, closedLocations: [], cardPlayForbids: [] };
  const [source, target] = state.players;
  requirement(source.id === 'p1' && target.id === 'p2', 'fixture roster not preserved');
  for (const player of state.players) {
    player.mana = 12;
    player.locationId = [source.id, target.id].includes(player.id) ? 'miyama_town' : 'magic_workshop';
  }
  const zone = (card, to, active = false) => {
    card.zone = to;
    card.visibility = active ? { scope: 'public' } : { scope: 'owner_only', ownerPlayerId: card.ownerPlayerId };
    rt.cardState[card.instanceId] = { active, faceDown: false, playedRound: state.round.roundNumber };
  };
  const hand = id => state.cards.filter(c => c.ownerPlayerId === id && c.zone === 'hand');
  const deck = id => state.cards.filter(c => c.ownerPlayerId === id && c.zone === 'deck');
  const bodies = id => [...hand(id), ...deck(id)].filter(c => rt.pack.cards[c.definitionId]?.cardType === 'basic_attack'
    && !['basic.luck', 'card.luck'].includes(c.definitionId));
  const setup = { sourceCardId: '', attackIds: [], drawnId: '', offerId: '' };
  if (family in activation) {
    const [definitionId] = activation[family];
    const asset = state.cards.find(c => c.ownerPlayerId === source.id && c.definitionId === definitionId);
    requirement(asset, 'native source not in production pack');
    setup.sourceCardId = asset.instanceId;
    if (family !== 'attack-offer') zone(asset, 'attack_area', true);
  }
  if (family === 'close-to-one' || family === 'close-draw-play') {
    const attacks = bodies(target.id).slice(0, family === 'close-to-one' ? 2 : 1);
    requirement(attacks.length === (family === 'close-to-one' ? 2 : 1), 'native target attacks missing');
    for (const card of attacks) zone(card, 'attack_area', true);
    setup.attackIds = attacks.map(c => c.instanceId);
    if (family === 'close-draw-play') {
      const luck = state.cards.find(c => c.ownerPlayerId === source.id && ['basic.luck', 'card.luck'].includes(c.definitionId));
      requirement(luck, 'native luck card missing');
      for (const card of hand(source.id)) if (card !== luck && ['basic.luck', 'card.luck'].includes(card.definitionId)) zone(card,'deck');
      zone(luck, 'hand');
      const draw = deck(target.id)[0];
      requirement(draw, 'native target has no deck');
      setup.drawnId = draw.instanceId;
    }
  }
  if (family === 'attack-offer') {
    const offer = bodies(source.id)[0];
    requirement(offer, 'native attack offer card missing');
    for (const player of state.players) for (const card of hand(player.id)) if (card !== offer) zone(card, 'deck');
    zone(offer, 'hand'); setup.offerId = offer.instanceId;
  }
  const padding = 3072;
  const marker = 'fd-native-ledger-proof-' + padding;
  for (let i = 0; i < padding; i++) {
    rt.events.push({ type: 'fd_native_proof_padding', tag: i === padding - 1 ? marker : 'padding' });
    rt.processedEvents.push(i === padding - 1 ? marker : 'fd-native-probe-' + i);
    state.log.push({ type: 'fd_native_proof_padding', message: i === padding - 1 ? marker : 'padding' });
    room.session.logs.push({ id: 'native-padding:' + i, type: 'paused', message: i === padding - 1 ? marker : 'padding',
      round: state.round.roundNumber, phase: state.round.activePhase });
  }
  return { room, setup, marker, eventIndex: rt.events.length - 1, processedIndex: rt.processedEvents.length - 1,
    gameLogIndex: state.log.length - 1, sessionLogIndex: room.session.logs.length - 1 };
}

export function hotPathGuard(room, checkpoint) {
  const stringify = JSON.stringify, clone = globalThis.structuredClone, slice = Array.prototype.slice, map = Array.prototype.map;
  const priorSerialize = Object.getPrototypeOf(room.session).serializeSession;
  const proto = Object.getPrototypeOf(room.session);
  const evidence = { executions: 0, legacySnapshots: 0, stateSerializations: 0, historyCopies: 0 };
  const hits = [];
  const mark = (mode) => { evidence.historyCopies++; if (hits.length < 8) hits.push({ mode, frames: String(new Error().stack).split('\n').slice(2, 8) }); };
  const isLifetime = value => Array.isArray(value) &&
    (value[checkpoint.eventIndex]?.tag === checkpoint.marker || value[checkpoint.processedIndex] === checkpoint.marker ||
      value[checkpoint.gameLogIndex]?.message === checkpoint.marker || value[checkpoint.sessionLogIndex]?.message === checkpoint.marker);
  const runtime = value => value?.abilityRuntime ?? value?.state?.abilityRuntime ?? value?.session?.state?.abilityRuntime;
  function inspect(value, mode) {
    const rt = runtime(value);
    if (isLifetime(value) || isLifetime(rt?.events) || isLifetime(rt?.processedEvents) ||
      [value?.logs, value?.log, value?.state?.log, value?.session?.logs, value?.session?.state?.log].some(isLifetime) ||
      Array.isArray(value?.replaySnapshots) || Array.isArray(value?.session?.replaySnapshots)) mark(mode);
    if (mode === 'encode' && rt?.pack != null) evidence.stateSerializations++;
  }
  return { evidence, hits, run(fn) {
    evidence.executions++;
    JSON.stringify = function(value, ...rest) { inspect(value, 'encode'); return Reflect.apply(stringify, JSON, [value, ...rest]); };
    globalThis.structuredClone = function(value, ...rest) { inspect(value, 'clone'); return Reflect.apply(clone, globalThis, [value, ...rest]); };
    proto.serializeSession = function() { evidence.legacySnapshots++; throw new Error('unexpected legacy full snapshot'); };
    Array.prototype.slice = function(start, end) {
      if ((start === undefined || start === 0 || start <= -this.length) &&
          (end === undefined || end >= this.length) && isLifetime(this)) mark('slice');
      return Reflect.apply(slice, this, arguments);
    };
    Array.prototype.map = function(...args) {
      if (isLifetime(this)) mark('map');
      return Reflect.apply(map, this, args);
    };
    try { return fn(); }
    finally { JSON.stringify = stringify; globalThis.structuredClone = clone; Array.prototype.slice = slice; Array.prototype.map = map; proto.serializeSession = priorSerialize; }
  } };
}

function pending(room) {
  return room.session.state.abilityRuntime.pendingDecision;
}
export function requestAction(room, playerId, command, requestId, generation) {
  const seat = room.seats.find(s => s.playerId === playerId);
  requirement(seat?.clientId, 'fixture actor seat missing');
  return { generation, clientId: seat.clientId, reconnectToken: room.getIssuedCredential(seat.clientId), requestId,
    expectedRevision: room.session.state.abilityRuntime.revision, action: { kind: 'command', command } };
}
function legalActivate(room, family, setup) {
  const [, abilityId] = activation[family];
  const action = room.session.getPlayerView('p1').legalActions.find(a => a.type === 'activate_ability'
    && a.abilityId === abilityId && a.cardInstanceId === setup.sourceCardId);
  requirement(action, 'native activation not offered (' + family + ')');
  return action;
}
function select(d, ids) { return { type: 'choose_target', decisionId: d.id, selectedIds: ids }; }

export function openPending(room, adapter, guard, family, setup, generation) {
  if (family === 'ordinary-phase') {
    let receipt;
    for (let index = 0; index < clients.length && room.session.state.round.activePhase === 'battle'; index++) {
      const projection = room.getProjection(clients[0]).match;
      const request = requestAction(room, projection.priorityPlayerId, {}, 'native-phase-' + index, generation);
      receipt = guard.run(() => adapter.submit({ ...request, action: { kind: 'end_turn' } }));
      if (room.session.battleHistory.length > 0) break;
    }
    requirement(room.session.battleHistory.some(result => result.battlefieldId === 'miyama_town'),
      'ordinary pass path did not resolve a real battlefield');
    return receipt;
  }
  if (family === 'ordinary') {
    const action = room.session.getPlayerView('p1').legalActions.find(a => a.type === 'skip_normal_move');
    requirement(action, 'ordinary move not offered');
    const request = requestAction(room, 'p1', action, 'native-ordinary', generation);
    return guard.run(() => adapter.submit(request));
  }
  const opening = requestAction(room, 'p1', legalActivate(room, family, setup), 'native-open', generation);
  guard.run(() => adapter.submit(opening));
  if (family === 'close-draw-play') {
    let d = pending(room);
    if (d?.interaction?.kind === 'battle_luck_discard_choice_v1') {
      const choose = requestAction(room, 'p1', select(d, [d.candidates[0]]), 'native-luck', generation);
      guard.run(() => adapter.submit(choose));
      d = pending(room);
    }
    requirement(d?.controllerId === 'p1' && d.candidates.includes(setup.attackIds[0]), 'native battle close not offered');
    const choose = requestAction(room, 'p1', select(d, [setup.attackIds[0]]), 'native-close', generation);
    guard.run(() => adapter.submit(choose));
  }
  const d = pending(room);
  requirement(d?.interaction?.kind === kinds[family], 'unexpected pending family ' + family);
  return d;
}

export function assertPrivacy(room, adapter, generation, id) {
  let owner = 0;
  for (const clientId of [...clients, watcher]) {
    const token = room.getIssuedCredential(clientId);
    const { viewer, match } = adapter.project(generation, clientId, token);
    const choice = match.view.pendingDecision;
    if (viewer.playerId === id) { requirement(choice?.candidates?.length, 'owner lost pending choice'); owner++; }
    else { requirement(!choice, 'pending choice leaked to another viewer'); }
  }
  requirement(owner === 1, 'unexpected choice owner count');
}
export function buildPendingRequest(room, family, setup, generation, requestId = 'native-final-selection') {
  const d = pending(room);
  requirement(d?.interaction?.kind === kinds[family], 'cold restore did not recover intended pending choice');
  requirement(d.controllerId === (family === 'attack-offer' ? 'p1' : 'p2'), 'wrong pending owner');
  const chosen = family === 'close-to-one' ? setup.attackIds[0] : family === 'close-draw-play' ? setup.drawnId : setup.offerId;
  requirement(d.candidates.includes(chosen), 'authorized candidate lost after cold recovery');
  return requestAction(room, d.controllerId, select(d, [chosen]), requestId, generation);
}
export function assertSettled(room, family, setup, before) {
  const s = room.session.state, rt = s.abilityRuntime;
  const after = rt.events.slice(before);
  const card = id => s.cards.find(c => c.instanceId === id);
  requirement(!pending(room) && (family !== 'close-to-one' || !rt[fields[family]]?.length), 'pending choice still open after submit');
  if (family !== 'close-to-one') requirement(!rt[fields[family]], 'authority transaction remained open');
  if (family === 'close-to-one') {
    requirement(rt.cardState[setup.attackIds[0]]?.active && !rt.cardState[setup.attackIds[1]]?.active, 'close-to-one did not keep exactly one');
    requirement(after.filter(e => e.type === 'opponent_card_closed_to_one' && e.cardInstanceId === setup.attackIds[1]).length === 1,
      'close-to-one did not emit exactly one original receipt');
  } else if (family === 'close-draw-play') {
    requirement(card(setup.drawnId)?.zone === 'attack_area' && rt.cardState[setup.drawnId]?.active,
      'native drawn attack was not immediately played');
    requirement(after.filter(e => e.type === 'battle_drawn_card_immediate_played' && e.cardInstanceId === setup.drawnId).length === 1,
      'drawn attack must emit exactly one original play receipt');
  } else {
    requirement(card(setup.offerId)?.zone === 'attack_area' && rt.cardState[setup.offerId]?.faceDown,
      'native attack offer did not result in exactly one face-down card');
  }
}
