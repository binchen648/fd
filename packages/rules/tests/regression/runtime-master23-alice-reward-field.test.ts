import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession } from '../../src/match-session';

const auth = { persistenceSecret: 'alice-sphinx-proof-only', persistenceScope: 'alice-sphinx' };
const alice = 'master.alice';
const drakeSkill = 'servant.drake.skill.sc-drake-3';

function setup(scenario: 'two_wins' | 'two_losses' | 'body_loses' | 'phantom_loses' | 'shared_win' | 'same_location' | 'active_workshop' | 'ordinary_workshop', pauseForPrimary=false) {
  const mates = Object.entries(pack.rules.decks)
    .filter(([id, deck]) => deck.length === 12 && id !== 'servant.ozymandias' && id !== 'servant.drake')
     .slice(0, 5).map(([id]) => id);
  const session = new MatchSession({
    ...auth, seed: 17, preserveRosterOrder: true,
    startingMasterIds: [alice,'master.bazett','master.kayneth',scenario.endsWith('_workshop')?'master.taiga':'master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds: ['servant.ozymandias', ...mates, 'servant.drake'],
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
  s.round.startingSeat=1;
  s.round.prioritySeat=7;
  s.eventPlacements = [];
  for (const player of s.players) {
    player.mana = 2;
    if (player.id === 'p1' && scenario === 'same_location') player.locationId = 'shinto';
    if (player.id === 'p1' && (scenario === 'active_workshop' || scenario === 'ordinary_workshop')) player.locationId = 'magic_workshop';
    if (player.id === 'p2') player.locationId = 'miyama_town';
    if (player.id === 'p3') player.locationId = 'shinto';
  }
  const mode = s as typeof s & { modeState: { terrainAssignments: Record<string, (string | null)[]> } };
  mode.modeState.terrainAssignments = {
    ...(scenario !== 'same_location' ? { miyama_town: ['p1','p2'] } : {}),
    shinto: [null,'p3'],
  };
  const r = s.abilityRuntime!;
  if (scenario === 'active_workshop') {
    // Controlled pre-existing ascension; native Taiga semantic and real settlement below.
    const definitionId='master.taiga.skill.ascension', instanceId='alice-test:taiga-ascension';
    const taiga=s.players.find(q=>q.masterCardId==='master.taiga')!;
    expect(r.pack.cards[definitionId]).toBeDefined();
    s.cards.push({instanceId,definitionId,ownerPlayerId:taiga.id,controllerPlayerId:taiga.id,
      zone:'field',visibility:{scope:'public'}});
    r.cardState[instanceId]={active:true,faceDown:false,playedRound:2};
  }
  r.roundTotalPowerAdjustments = { round: 2, byPlayer:{
    ...(scenario==='active_workshop'?{p1:40}:{}),
    p2: scenario==='two_losses'||scenario==='body_loses' ? 20 : 0,
    p3: scenario==='two_losses'||scenario==='phantom_loses' ? 20 : scenario==='shared_win' ? 2 : 0,
  } };
  const source=s.cards.find(c=>c.ownerPlayerId==='p7'&&c.definitionId===drakeSkill)!;
  source.zone='attack_area';source.visibility={scope:'public'};
  r.cardState[source.instanceId]={active:true,faceDown:false,playedRound:2};
  // A real last-seat phase action remains legal before both battle results.
  const phaseAction={type:'activate_ability' as const,cardInstanceId:source.instanceId,abilityId:'sc-drake-3.plunder'};
  expect(session.getClientProjection('p7').view.legalActions).toContainEqual(expect.objectContaining(phaseAction));
  expect(session.dispatchPlayerAction('p7',phaseAction).ok).toBe(true);
  expect(session.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(session.state.battleResults).toHaveLength(0);
  const before=p.vp;
  const exited=session.passPriority('p7');
  expect(exited.ok,JSON.stringify(exited.rejection)).toBe(true);
  if (!pauseForPrimary) {
    const primary=session.state.abilityRuntime?.pendingDecision;
    if(primary?.target.id==='alice_primary_battlefield')
      expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:primary.id,selectedIds:[primary.candidates[0]!]}).ok).toBe(true);
  }
  return {session,before};
}


function points(session:MatchSession, id='p1') {
  return session.state.players.find(p=>p.id===id)?.vp;
}
function scores(session:MatchSession) {
  return session.state.log.filter(row=>row.type==='battle_scored').map(row=>row.payload?.battlefieldId);
}
function decision(session:MatchSession) {
  return session.state.abilityRuntime!.pendingDecision;
}

it.each([
 ['two_wins',7,[['p1'],['p1']]],
 ['body_loses',4,[['p2'],['p1']]],
 ['phantom_loses',3,[['p1'],['p3']]],
 ['two_losses',0,[['p2'],['p3']]],
] as const)('scores each battlefield independently: %s',(scenario,delta,winners)=>{
 const {session,before}=setup(scenario);
 expect(scores(session)).toEqual(['miyama_town','shinto']);
 expect(session.battleHistory.map(b=>b.winnerPlayerIds)).toEqual(winners);
 expect(points(session)).toBe(before+delta);
 const restored=restoreMatchSession(session.serializeSession(),auth);
 restored.advanceToNextDecision();
 expect(points(restored)).toBe(before+delta);
 expect(scores(restored)).toEqual(['miyama_town','shinto']);
});
it('splits the shared win while keeping the other victory',()=>{
 const {session,before}=setup('shared_win');
 expect(session.battleHistory[1]?.winnerPlayerIds).toEqual(['p1','p3']);
 expect(points(session)).toBeGreaterThan(before+3);
 expect(points(session,'p3')).toBeGreaterThan(0);
});
it('counts both presences in the same battle once',()=>{
 const {session}=setup('same_location');
 expect(decision(session)).toBeUndefined();
 expect(session.battleHistory.find(b=>b.battlefieldId==='shinto')!.participantBreakdowns?.filter(p=>p.playerId==='p1')).toHaveLength(1);
});
it('only scores Workshop while converted into a battlefield',()=>{
 const {session,before}=setup('active_workshop');
 expect(scores(session)).toEqual(expect.arrayContaining(['magic_workshop','shinto']));
 expect(points(session)).toBeGreaterThan(before+4);
 expect(scores(setup('ordinary_workshop').session)).not.toContain('magic_workshop');
});

it('clears both Alice pieces at round end and after signed restore',()=>{
 const {session}=setup('same_location');
 expect(session.state.round.activePhase).toBe('round_end');
 for(const current of [session,restoreMatchSession(session.serializeSession(),auth)]) {
  expect(current.state.players.find(p=>p.id==='p1')?.locationId).toBeUndefined();
  const mode=(current.state as typeof current.state & {modeState:{alicePhantoms?:Record<string,unknown>}}).modeState;
  expect(mode.alicePhantoms?.p1).toBeUndefined();
 }
});

it.each(['two_wins','body_loses'] as const)('chooses a primary battlefield and preserves independent rewards: %s',scenario=>{
 const {session,before}=setup(scenario,true);
 expect(scores(session)).toEqual([]);
 const d=decision(session)!;
 expect(d.controllerId).toBe('p1');
 expect(d.candidates).toEqual(['miyama_town','shinto']);
 expect(session.getClientProjection('p1').view.pendingDecision?.id).toBe(d.id);
 expect(JSON.stringify(session.getClientProjection('p2'))).not.toContain(d.id);
 expect(JSON.stringify(session.getClientProjection('spectator'))).not.toContain(d.id);
 expect(session.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']}).ok).toBe(false);
 for(const current of [session,restoreMatchSession(session.serializeSession(),auth)]) {
  expect(current.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['shinto','miyama_town']}).ok).toBe(false);
  expect(scores(current)).toEqual([]);
  expect(current.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']}).ok).toBe(true);
  expect(scores(current)).toEqual(['miyama_town','shinto']);
  expect(points(current)).toBe(before+(scenario==='two_wins'?7:4));
  expect(current.state.abilityRuntime!.abilityUsage['alice:last-battle-loss:p1']).not.toBe(2);
  expect(current.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']}).ok).toBe(false);
  expect(points(current)).toBe(before+(scenario==='two_wins'?7:4));
  if(scenario==='body_loses') {
   // Start at the next advance window to isolate the native deploy command.
   const state=current.state;
   state.round={...state.round,roundNumber:3,activePhase:'advance',prioritySeat:1};
   state.players.find(p=>p.id==='p1')!.locationId='miyama_town';
   const source=state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===alice+'.skill.s1')!;
   expect(current.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'alice.s1.deploy'}).ok).toBe(true);
   const next=state.abilityRuntime!.pendingDecision!;
   expect(current.dispatchPlayerAction('p1',{type:'choose_target',decisionId:next.id,selectedIds:['shinto']}).ok).toBe(true);
  }
 }
});
