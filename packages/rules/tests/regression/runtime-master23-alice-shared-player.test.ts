import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { getLegalActions } from '../../src/ability/interpreter';
import { MatchSession } from '../../src/match-session';

const auth = { persistenceSecret: 'alice-shared-proof-only', persistenceScope: 'alice-shared' };
const alice = 'master.alice';
import { effectDefeatedPlayerIds } from '../../src/ability/effect-defeat';
import { faceUpCardPlayLimitReached, recordCompletedFaceUpCardPlay } from '../../src/ability/face-up-cards-per-round';

function setup() {
  const mates = Object.entries(pack.rules.decks)
    .filter(([id, deck]) => deck.length === 12 && id !== 'servant.ozymandias' && id !== 'servant.leonidas' && id !== 'servant.corday')
    .slice(0, 4).map(([id]) => id);
  const session = new MatchSession({
    ...auth, seed: 17, preserveRosterOrder: true,
    startingMasterIds: [alice,'master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds: ['servant.ozymandias', 'servant.leonidas', 'servant.corday', ...mates],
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

  return session;
}

it.each(['shinto','miyama_town'] as const)('shares one face-up play quota with the gate at %s', field => {
  const s = setup().state, r = s.abilityRuntime!;
  const owner = s.players.find(p => p.id === 'p2')!;
  const gate = s.cards.find(c => c.ownerPlayerId === owner.id && c.definitionId === 'servant.leonidas.skill.sc-leonidas-1')!;
  gate.zone = 'attack_area';
  r.cardState[gate.instanceId] = { active: true, faceDown: false, playedRound: 2 };
  expect(faceUpCardPlayLimitReached(s,'p1',2)).toBe(false);
  owner.locationId = field;
  expect(faceUpCardPlayLimitReached(s,'p1',2)).toBe(true);
  expect(faceUpCardPlayLimitReached(s,'p1',1)).toBe(false);
  recordCompletedFaceUpCardPlay(s,'p1');
  expect(faceUpCardPlayLimitReached(s,'p1',1)).toBe(true);
  expect(faceUpCardPlayLimitReached(s,'p1',0)).toBe(false);
  expect(faceUpCardPlayLimitReached(s,'p3',2)).toBe(false);
  r.cardState[gate.instanceId]!.active = false;
  expect(faceUpCardPlayLimitReached(s,'p1',1)).toBe(false);
});

it.each(['shinto','miyama_town'] as const)('shares explicit defeat from %s but not ordinary losses', field => {
  const s = setup().state, r = s.abilityRuntime!;
  expect(effectDefeatedPlayerIds(s,'shinto')).toEqual([]);
  r.effectDefeats = [{round:2, battlefieldId:field, controllerId:'p2', sourceCardId:'fixture',
    sourceDefinitionId:'fixture', abilityId:'fixture', targetPlayerIds:['p1']}];
  expect(effectDefeatedPlayerIds(s,'shinto')).toEqual(['p1']);
  expect(effectDefeatedPlayerIds(s,'miyama_town')).toEqual(['p1']);
  expect(effectDefeatedPlayerIds(s,'magic_workshop')).toEqual([]);
  r.effectDefeatImmunityRoundByPlayer = {p1:2};
  expect(effectDefeatedPlayerIds(s,'shinto')).toEqual([]);
  expect(effectDefeatedPlayerIds(s,'miyama_town')).toEqual([]);
});

it.each(['shinto','miyama_town',undefined] as const)('resolves both authoritative results after assigned defeat at %s', field => {
  const session = setup(), s = session.state, r = s.abilityRuntime!;
  s.round.activePhase = 'battle';
  s.eventPlacements = [];
  s.players.find(p => p.id === 'p2')!.locationId = 'miyama_town';
  s.players.find(p => p.id === 'p3')!.locationId = 'shinto';
  (s as typeof s & { modeState: { terrainAssignments: Record<string, (string | null)[]> } }).modeState.terrainAssignments =
    { miyama_town: ['p1','p2'], shinto: [null,'p3'] };
  r.roundTotalPowerAdjustments = { round: 2, byPlayer: { p1: 30 } };
  if (field) r.effectDefeats = [{round:2, battlefieldId:field, controllerId:field === 'shinto' ? 'p3' : 'p2',
    sourceCardId:'fixture', sourceDefinitionId:'fixture', abilityId:'fixture', targetPlayerIds:['p1']}];
  const before = s.players.find(p => p.id === 'p1')!.vp;
  (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  if (!field) {
    const primary = session.state.abilityRuntime!.pendingDecision;
    expect(primary).toMatchObject({
      controllerId: 'p1', target: { id: 'alice_primary_battlefield' }, min: 1, max: 1,
      candidates: ['miyama_town', 'shinto'],
    });
    expect(session.dispatchPlayerAction('p1', {
      type: 'choose_target', decisionId: primary!.id, selectedIds: ['miyama_town'],
    }).ok).toBe(true);
  }
  expect(session.battleHistory.map(row => row.winnerPlayerIds)).toEqual(field ? [['p2'],['p3']] : [['p1'],['p1']]);
  expect(session.state.players.find(p => p.id === 'p1')!.vp - before).toBe(field ? 0 : 7);
});

it.each(['shinto','miyama_town'] as const)('carries prebattle defeat from %s in either settlement order', field => {
  const session = setup(), s = session.state, r = s.abilityRuntime!;
  s.round.activePhase = 'battle'; s.eventPlacements = [];
  s.players.find(p => p.id === 'p2')!.locationId = 'miyama_town';
  s.players.find(p => p.id === 'p3')!.locationId = 'shinto';
  r.roundTotalPowerAdjustments = { round: 2, byPlayer: { p1: 30 } };
  r.pendingPreBattleDefeats = [{round:2, battlefieldId:field, controllerId:field === 'shinto' ? 'p3' : 'p2',
    sourceCardId:'fixture', abilityId:'fixture', targetPlayerIds:['p1']}];
  (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
  expect(session.battleHistory.map(row => row.winnerPlayerIds)).toEqual([['p2'],['p3']]);
  expect(session.state.abilityRuntime!.pendingPreBattleDefeats).toEqual([]);
});

it.each(['shinto','miyama_town'] as const)('commits the declared concealment at %s before publishing either winner', field => {
  const session = setup(), s = session.state, r = s.abilityRuntime!;
  s.round.activePhase = 'battle'; s.eventPlacements = [];
  s.players.find(p => p.id === 'p2')!.locationId = field === 'shinto' ? 'miyama_town' : 'shinto';
  s.players.find(p => p.id === 'p3')!.locationId = field;
  s.players.find(p => p.id === 'p4')!.locationId = field;
  r.roundTotalPowerAdjustments = { round: 2, byPlayer: { p1:30, p3:10 } };
  const card = s.cards.find(c => c.ownerPlayerId === 'p3' && c.definitionId === 'servant.corday.skill.sc-corday-1')!;
  card.zone = 'attack_area'; card.visibility = {scope:'public'};
  r.cardState[card.instanceId] = {active:true, faceDown:false, playedRound:2};
  const runner = session as unknown as { resolveBattlePhase(): void };
  s.round.prioritySeat=3;
  expect(session.battleHistory).toHaveLength(0);
  const action = getLegalActions(session.state,'p3').find(a => a.type === 'activate_ability' && a.cardInstanceId === card.instanceId);
  expect(action).toBeDefined();
  expect(session.dispatchPlayerAction('p3',action!).ok).toBe(true);
  expect(session.battleHistory).toHaveLength(0);
  expect(session.state.abilityRuntime!.effectDefeats??[]).toHaveLength(0);
  if (!session.battleHistory.length) runner.resolveBattlePhase();
  expect(session.battleHistory.map(row => row.winnerPlayerIds)).toEqual(field === 'shinto' ? [['p2'],['p3']] : [['p3'],['p2']]);
});
