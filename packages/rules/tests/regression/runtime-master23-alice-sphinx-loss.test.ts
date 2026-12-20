import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession } from '../../src/match-session';

const auth = { persistenceSecret: 'alice-sphinx-proof-only', persistenceScope: 'alice-sphinx' };
const alice = 'master.alice';
const sphinx = 'servant.ozymandias.skill.sc-ozymandias-2';

function setup(loss: 'phantom' | 'both' | 'same_location') {
  const mates = Object.entries(pack.rules.decks)
    .filter(([id, deck]) => deck.length === 12 && id !== 'servant.ozymandias')
    .slice(0, 6).map(([id]) => id);
  const session = new MatchSession({
    ...auth, seed: 17, preserveRosterOrder: true,
    startingMasterIds: [alice,'master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds: ['servant.ozymandias', ...mates],
    humanPlayerIds: ['p1','p2','p3','p4','p5','p6','p7'],
  });
  for (let i = 0; i < 24; i++) {
    const r = session.state.abilityRuntime!;
    const d = r.pendingDecision, w = r.responseWindows[0];
    if (!d && !w) break;
    const result = d
      ? session.dispatchPlayerAction(d.controllerId, { type:'choose_target', decisionId:d.id, selectedIds:d.candidates.slice(0,d.min) })
      : session.dispatchPlayerAction(w!.controllerId, { type:'decline_this_window', windowId:w!.id });
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  }
  const s = session.state;
  const p = s.players.find(player => player.id === 'p1')!;
  expect(p.masterCardId).toBe(alice);
  expect(p.servantCardId).toBe('servant.ozymandias');
  s.round = { ...s.round, roundNumber: 2, activePhase: 'advance', prioritySeat: p.seat };
  for (const player of s.players) player.locationId = player.id === p.id ? 'miyama_town' : 'magic_workshop';
  const deploy = s.cards.find(c => c.ownerPlayerId === p.id && c.definitionId === alice + '.skill.s1')!;
  expect(session.dispatchPlayerAction(p.id, { type:'activate_ability', cardInstanceId:deploy.instanceId, abilityId:'alice.s1.deploy' }).ok).toBe(true);
  const d = s.abilityRuntime!.pendingDecision!;
  expect(session.dispatchPlayerAction(p.id, { type:'choose_target', decisionId:d.id, selectedIds:['shinto'] }).ok).toBe(true);

  // Controlled combat fixture: genuine pack and native settlement; stage combat
  // inputs directly to isolate the loss trigger, not a natural multi-round match.
  s.round.activePhase = 'battle';
  s.eventPlacements = [];
  for (const player of s.players) {
    player.mana = 2;
    if (player.id === 'p1' && loss === 'same_location') player.locationId = 'shinto';
    if (player.id === 'p2') player.locationId = 'miyama_town';
    if (player.id === 'p3') player.locationId = 'shinto';
  }
  const mode = s as typeof s & { modeState: { terrainAssignments: Record<string, (string | null)[]> } };
  mode.modeState.terrainAssignments = {
    ...(loss !== 'same_location' ? { miyama_town: ['p1','p2'] } : {}),
    shinto: [null,'p3'],
  };
  const r = s.abilityRuntime!;
  r.roundTotalPowerAdjustments = { round: 2, byPlayer: { p3: 20, ...(loss === 'both' ? { p2: 20 } : {}) } };
  const source = s.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === sphinx)!;
  source.zone = 'attack_area';
  source.visibility = { scope:'public' };
  r.cardState[source.instanceId] = { active:true, faceDown:false, playedRound:2 };
  (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  return { session, sourceId:source.instanceId };
}

function grants(session: MatchSession) {
  return session.state.abilityRuntime!.events.filter(e => e.type === 'same_location_mana_granted_before_close')
    .map(e => [e.playerId,e.delta]);
}
function fieldOrder(session: MatchSession) {
  return session.state.log.filter(row => row.type === 'battle_scored').map(row => row.payload?.battlefieldId);
}
function sourceZone(session: MatchSession, id: string) {
  return session.state.cards.find(c => c.instanceId === id)?.zone;
}

it('uses the one actual loss battlefield, instead of the body battlefield', () => {
  const { session,sourceId } = setup('phantom');
  const primary=session.state.abilityRuntime!.pendingDecision!;
  expect(primary.target.id).toBe('alice_primary_battlefield');
  expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:primary.id,selectedIds:['miyama_town']}).ok).toBe(true);
  expect(fieldOrder(session)).toEqual(['miyama_town','shinto']);
  expect(session.battleHistory.map(row => row.winnerPlayerIds)).toEqual([['p1'],['p3']]);
  expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(grants(session)).toEqual([['p1',3],['p3',3]]);
  expect(sourceZone(session,sourceId)).toBe('skill');
});

it.each([
  { field:'miyama_town', neighbor:'p2' },
  { field:'shinto', neighbor:'p3' },
])('lets only Alice pick $field once after both battle receipts; signs and restores the choice', ({field,neighbor}) => {
  const { session,sourceId } = setup('both');
  expect(fieldOrder(session)).toEqual(['miyama_town','shinto']);
  expect(session.battleHistory.map(row => row.winnerPlayerIds)).toEqual([['p2'],['p3']]);
  expect(grants(session)).toEqual([]);
  expect(sourceZone(session,sourceId)).toBe('attack_area');
  const restored = restoreMatchSession(session.serializeSession(), auth);
  const d = restored.state.abilityRuntime!.pendingDecision!;
  expect(d).toMatchObject({ controllerId:'p1', target:{id:'alice_outcome_battlefield'}, candidates:['miyama_town','shinto'], min:1, max:1 });
  expect(restored.getClientProjection('p2').view.pendingDecision).toBeUndefined();
  expect(restored.getClientProjection('spectator:alice-sphinx').view.pendingDecision).toBeUndefined();
  const choose = { type:'choose_target' as const, decisionId:d.id, selectedIds:[field] };
  expect(restored.dispatchPlayerAction('p2', choose).ok).toBe(false);
  expect(restored.dispatchPlayerAction('p1', { ...choose, selectedIds:[] }).ok).toBe(false);
  expect(restored.dispatchPlayerAction('p1', { ...choose, selectedIds:['magic_workshop'] }).ok).toBe(false);
  expect(restored.dispatchPlayerAction('p1', choose).ok).toBe(true);
  expect(grants(restored)).toEqual([['p1',3],[neighbor,3]]);
  expect(sourceZone(restored,sourceId)).toBe('skill');
  expect(restored.dispatchPlayerAction('p1', choose).ok).toBe(false);
  expect(grants(restored)).toHaveLength(2);
});

it('counts two on the same field as one player, not two recipients', () => {
  const { session,sourceId } = setup('same_location');
  expect(session.battleHistory.find(row => row.battlefieldId === 'shinto')!.participantBreakdowns
    ?.filter(row => row.playerId === 'p1')).toHaveLength(1);
  expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(grants(session)).toEqual([['p1',3],['p3',3]]);
  expect(sourceZone(session,sourceId)).toBe('skill');
});
