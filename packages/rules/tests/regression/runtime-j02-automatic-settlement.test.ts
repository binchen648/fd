import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {compileLoadedPlaytestPack,loadPlaytestContentPack,type CompiledPlaytestContentLibrary} from '@fd/content';
import {compileExecutableCardPack} from '../../src/ability/executable-card-pack';
import {createSeededGameState} from '../../src/tools/seeded-state';
import * as rules from '../../src/index';
import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { nonClimaxSituations, type MatchSituationDefinition } from '../../src/core/match-situations';
import type { GameState } from '../../src/schema/game';
import type { LocationId } from '../../src/schema/location';

type Fixture = {
  applySituation(state: GameState, situation: MatchSituationDefinition): void;
  applyDeploymentLocationReward(playerId: string, location: LocationId, slot: number): void;
  drawToHandLimit(state: GameState, playerId: string, limit: number): boolean;
};
function setup() {
  const session = createMatchSession({ seed: 20260904, humanPlayerId: 'p1', humanPlayerIds: ['p1','p2'] });
  return { session, state: session.state, fixture: session as unknown as Fixture };
}
function facts(session: ReturnType<typeof createMatchSession>, viewerId: string) {
  return session.projectToClientState(viewerId).logs.flatMap(row =>
    Array.isArray(row.payload?.automaticFacts) ? row.payload.automaticFacts : []);
}

it('records actual situation mana at the storage cap, separately from printed mana', () => {
  const { session, state, fixture } = setup();
  const [almost, full] = state.players;
  almost!.mana = 11;
  full!.mana = 12;
  const situation = nonClimaxSituations[0]!;
  fixture.applySituation(state, situation);
  expect(almost!.mana).toBe(12);
  expect(full!.mana).toBe(12);
  expect(session.logs.findLast(row => row.type === 'situation_applied')?.payload?.mana).toBe(2);
  for (const viewer of [almost!.id, full!.id, 'spectator:j02']) {
    const receipts = facts(session, viewer).filter(row => row.stage === 'situation' && row.source.id === situation.id);
    expect(receipts.filter(row => row.playerId === almost!.id)).toEqual([expect.objectContaining({
      id: expect.any(String), playerId: almost!.id, audience: 'public',
      change: { kind: 'resource', resource: 'mana', before: 11, after: 12, delta: 1 },
    })]);
    expect(receipts.some(row => row.playerId === full!.id)).toBe(false);
  }
});

it('publishes the actual workshop deployment reward as a shared resource fact', () => {
  const { session, state, fixture } = setup();
  const player = state.players[0]!;
  player.mana = 11;
  player.locationId = 'magic_workshop';
  fixture.applyDeploymentLocationReward(player.id, 'magic_workshop', 0);
  expect(player.mana).toBe(12);
  expect(facts(session, 'spectator:j02')).toContainEqual(expect.objectContaining({
    stage: 'deployment', playerId: player.id, audience: 'public',
    change: {kind:'resource', resource:'mana', before:11, after:12, delta:1},
  }));
});

it('records a real preparation draw count without leaking private card identity through the receipt', () => {
  const { session, state, fixture } = setup();
  const player = state.players[0]!;
  const hand = () => state.cards.filter(card => card.ownerPlayerId === player.id && card.zone === 'hand');
  const priorIds = new Set(hand().map(card => card.instanceId));
  fixture.drawToHandLimit(state, player.id, priorIds.size + 1);
  const drawn = hand().find(card => !priorIds.has(card.instanceId));
  expect(drawn).toBeDefined();
  const ownerFacts = facts(session, player.id);
  expect(ownerFacts).toContainEqual(expect.objectContaining({
    stage:'preparation', playerId:player.id, change:{kind:'draw', count:1},
  }));
  for (const viewer of [state.players[1]!.id, 'spectator:j02']) {
    expect(JSON.stringify(facts(session, viewer))).not.toContain(drawn!.instanceId);
    expect(JSON.stringify(facts(session, viewer))).not.toContain(drawn!.definitionId);
  }
});


it('never reports printed situation mana for a suppressed recipient', () => {
  const { session, state, fixture } = setup();
  const player = state.players[0]!;
  player.mana = 1;
  state.abilityRuntime!.manaGainBlocked.push(player.id);
  const situation = nonClimaxSituations[0]!;
  const other = state.players[1]!;
  other.mana = 10;
  fixture.applySituation(state, situation);
  expect(player.mana).toBe(1);
  expect(other.mana).toBe(12);
  const rows = facts(session, 'spectator:j02').filter(r => r.stage === 'situation' && r.source.id === situation.id);
  expect(rows.some(r => r.playerId === player.id)).toBe(false);
  expect(rows).toContainEqual(expect.objectContaining({
    playerId:other.id, change:{kind:'resource',resource:'mana',before:10,after:12,delta:2},
  }));
});

it('keeps one stable authoritative fact after signed restore and repeated projection', () => {
  const { session, state, fixture } = setup();
  const player = state.players[0]!;
  player.mana = 11;
  const situation = nonClimaxSituations[0]!;
  fixture.applySituation(state,situation);
  const restored = restoreMatchSession(session.serializeSession());
  for (const candidate of [session,restored]) {
    const read = () => facts(candidate,'spectator:j02').filter(r =>
      r.stage === 'situation' && r.playerId === player.id && r.source.id === situation.id);
    const once = read();
    expect(once).toHaveLength(1);
    expect(read()).toEqual(once);
    expect(once[0].id).toBe(facts(session,'spectator:j02').find(r =>
      r.stage === 'situation' && r.playerId === player.id && r.source.id === situation.id)?.id);
  }
});

it('records actual standard round-end eliminations once', () => {
  const { session, state } = setup();
  state.round.roundNumber = 8;
  state.round.activePhase = 'round_end';
  state.players.forEach((p,i)=>{p.status='active';p.vp=10-i;});
  state.abilityRuntime!.hostRequests=[];
  state.abilityRuntime!.responseWindows=[];
  delete state.abilityRuntime!.pendingDecision;
  const settle = () => (session as unknown as {finalizeStandardRoundEnd():void}).finalizeStandardRoundEnd();
  settle();
  expect(state.players.filter(p => p.status==='eliminated').map(p=>p.id)).toEqual(state.players.slice(4).map(p=>p.id));
  settle();
  const rows = facts(session,'spectator:j02').filter(r=>r.stage==='elimination');
  expect(rows.map(r=>r.playerId).sort()).toEqual(state.players.slice(4).map(p=>p.id).sort());
  for(const row of rows) expect(row).toMatchObject({
    audience:'public',change:{kind:'elimination',before:'active',after:'eliminated'},
  });
});


it('publishes real recon scoring amounts without replaying stale GameState log rows', () => {
  const {session,state} = setup();
  state.round.activePhase='battle';
  state.eventPlacements=[];
  for (const p of state.players) { delete p.locationId; p.vp=0; }
  state.abilityRuntime!.hostRequests=[];
  state.abilityRuntime!.responseWindows=[];
  delete state.abilityRuntime!.pendingDecision;
  const player=state.players[0]!;
  player.locationId='recon';
  state.log.push({type:'recon_reward_scored',message:'old',payload:{playerId:'p7',vpDelta:20}});
  (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(player.vp).toBe(2);
  const scores=facts(session,'spectator:j02').filter(r=>r.stage==='scoring');
  expect(scores).toEqual([expect.objectContaining({playerId:player.id, audience:'public',
    change:{kind:'resource',resource:'vp',before:0,after:2,delta:2},
  })]);
});

const C='servant.nitocris',S2=C+'.skill.sc-nitocris-2',S3=C+'.skill.sc-nitocris-3';
const options={humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3','p4'],restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'nitocris-source-signed-20261205'};
function setupNito(){
 const raw=JSON.parse(readFileSync(new URL('../../../../data/authoring/servants/servant.nitocris.playtest.json',import.meta.url),'utf8')) as CompiledPlaytestContentLibrary['rules']['archives'][number];
 const {library}=compileLoadedPlaytestPack(loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json',{workspaceRoot:fileURLToPath(new URL('../../../../',import.meta.url))}));
 library.rules.archives=library.rules.archives.filter(a=>a.id!==C);library.rules.archives.push(raw);
 const pack=compileExecutableCardPack(library);
 expect(pack.characters[C]?.cardIds).toHaveLength(3);
 expect(pack.decks[C]).toHaveLength(12);
 const session=afterKiritsuguSetup(rules.createMatchSession(options));
 const s=createSeededGameState({activeSeats:[1,2,3,4]});s.round.activePhase='battle';s.round.prioritySeat=2;
 for(const p of s.players.filter(p=>p.status==='active'))p.locationId=p.id==='p4'?'miyama_town':'shinto';
 s.players[0]!.servantCardId=C;s.players[1]!.servantCardId=C;
 s.cards=[{instanceId:'s2',definitionId:S2,zone:'attack_area',controllerPlayerId:'p2',ownerPlayerId:'p2',visibility:{scope:'public'}},
 {instanceId:'s3',definitionId:S3,zone:'attack_area',controllerPlayerId:'p1',ownerPlayerId:'p1',visibility:{scope:'public'}}];
 session.state=s;session.logs=[];session.replay=[];session.replaySnapshots=[];session.battleHistory=[];
 rules.initializeAbilityRuntime(s,pack);rules.initializeActionTurns(s);
 for(const c of s.cards)s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 return session;
}


it('publishes only actual Nitocris burial mana without exposing the private choice key', () => {
  const game=setupNito(),s=game.state;
  s.round.activePhase='action'; s.round.prioritySeat=1;
  s.cards.push({instanceId:'s1',definitionId:C+'.skill.sc-nitocris-1',zone:'attack_area',controllerPlayerId:'p1',ownerPlayerId:'p1',visibility:{scope:'public'}});
  s.abilityRuntime!.cardState.s1={active:true,faceDown:false,playedRound:s.round.roundNumber};
  s.eventPlacements=[{locationId:'shinto',eventCardId:'event.waxing_moon_ritual.keian_ceremony',victoryPoints:1,visibility:{scope:'public'}},
    {locationId:'shinto',eventCardId:'event.waxing_moon_ritual.banquet',victoryPoints:3,visibility:{scope:'public'}}];
  s.players[0]!.mana=4;
  expect(game.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'s1',abilityId:'sc-nitocris-1.egyptian-magic'}).ok).toBe(true);
  s.round.activePhase='battle';
  for(let i=0;i<4&&!game.getPlayerView('p1').pendingDecision;i++){
    const priority=game.state.players.find(p=>p.seat===game.state.round.prioritySeat)!;
    expect(game.passPriority(priority.id).ok).toBe(true);
  }
  const selected=game.getPlayerView('p1').pendingDecision!;
  const hiddenChoice=selected.candidates[0]!;
  const command={type:'choose_target' as const,decisionId:selected.id,selectedIds:[hiddenChoice]};
  expect(game.dispatchPlayerAction('p1',command).ok).toBe(true);
  expect(game.state.players[0]!.mana).toBe(5);
  for (const viewer of ['p2','spectator:j02']) {
    const projected=facts(game,viewer);
    expect(projected).toContainEqual(expect.objectContaining({playerId:'p1',audience:'public',
      change:{kind:'resource',resource:'mana',before:4,after:5,delta:1},
    }));
    expect(JSON.stringify(projected)).not.toContain(hiddenChoice);
    const raw=JSON.stringify(game.projectToClientState(viewer).logs);
    expect(raw).not.toContain(selected.id);
    expect(raw).not.toContain(hiddenChoice);
  }
});


it('projects a face-down cleanup fact only to that card owner', () => {
  const {session,state}=setup();
  const p=state.players[0]!;
  const card=state.cards.find(c=>c.ownerPlayerId===p.id&&c.zone==='hand')!;
  const privateId=card.instanceId;
  card.zone='attack_area';
  card.visibility={scope:'owner_only',ownerPlayerId:p.id};
  state.abilityRuntime!.cardState[privateId]={active:true,faceDown:true,playedRound:state.round.roundNumber};
  (session as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
  expect(card.zone).toBe('discard');
  expect(facts(session,p.id)).toContainEqual(expect.objectContaining({
    stage:'cleanup',playerId:p.id,audience:'owner',source:{kind:'card',id:privateId},change:{kind:'cleanup',count:1},
  }));
  for (const viewer of [state.players[1]!.id,'spectator:j02']) {
    expect(JSON.stringify(facts(session,viewer))).not.toContain(privateId);
  }
});


it('never exposes a dark event identity in its automatic cleanup fact', () => {
  const {session,state}=setup();
  const darkId='event.waxing_moon_ritual.keian_ceremony';
  state.eventPlacements=[{locationId:'shinto',eventCardId:darkId,visibility:{scope:'hidden_until_trigger'}}];
  (session as unknown as {discardRoundSituationAndEvents(indiaRecon:boolean):void}).discardRoundSituationAndEvents(false);
  expect(state.eventPlacements).toEqual([]);
  for(const viewer of ['p1','p2','spectator:j02']){
    const rows=facts(session,viewer).filter(r=>r.stage==='cleanup');
    expect(rows).toContainEqual(expect.objectContaining({audience:'public',change:{kind:'cleanup',count:1}}));
    expect(JSON.stringify(rows)).not.toContain(darkId);
  }
});

it('publishes Shinji’s actual command seal loss after the scoring barrier', () => {
  const session=afterKiritsuguSetup(createMatchSession({
    startingMasterIds:referenceSevenMasters,seed:20260904,humanPlayerId:'p1',humanPlayerIds:['p1'],
  }));
  const s=session.state;
  const [victim,winner]=s.players;
  expect(victim?.masterCardId).toBe('master.shinji');
  s.round.activePhase='battle';
  s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const player of s.players){player.militaryResult=0;player.vp=0;delete player.locationId;}
  victim!.locationId=winner!.locationId='miyama_town';
  (victim as unknown as {commandSpells:number}).commandSpells=3;
  const attack=s.cards.find(c=>c.ownerPlayerId===winner!.id&&['hand','deck'].includes(c.zone))!;
  attack.definitionId='basic.strength.5';attack.zone='attack_area';attack.visibility={scope:'public'};
  s.abilityRuntime!.cardState[attack.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect((session.state.players.find(p=>p.id===victim!.id) as unknown as {commandSpells:number}).commandSpells).toBe(2);
  expect(facts(session,victim!.id)).toContainEqual(expect.objectContaining({
    stage:'battle',playerId:victim!.id,change:{kind:'resource',resource:'command_seals',before:3,after:2,delta:-1},
  }));
  const logs=session.projectToClientState(victim!.id).logs;
  expect(logs.findIndex(row=>Array.isArray(row.payload?.automaticFacts)&&
    row.payload.automaticFacts.some(f=>f.stage==='battle'&&f.playerId===victim!.id)))
    .toBeGreaterThan(logs.findIndex(row=>row.type==='battle_post_scoring_barrier_open'));
});


it('publishes Barghest’s native action-opening draw without leaking the two drawn cards', () => {
  const session=afterKiritsuguSetup(createMatchSession({
    startingServantIds:['servant.barghest','servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.euryale'],
    seed:20260907,humanPlayerId:'p1',humanPlayerIds:['p1','p2'],
  }));
  const s=session.state,r=s.abilityRuntime!;
  const owner=s.players.find(p=>p.servantCardId==='servant.barghest')!;
  const source=s.cards.find(c=>c.controllerPlayerId===owner.id&&c.definitionId==='servant.barghest.skill.sc-barghest-3')!;
  source.zone='attack_area';source.visibility={scope:'public'};
  r.cardState[source.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  s.eventPlacements=[];
  r.hostRequests=[];r.responseWindows=[];delete r.pendingDecision;
  s.round.activePhase='advance';s.round.prioritySeat=owner.seat;s.round.startingSeat=owner.seat;
  const hand=()=>session.state.cards.filter(c=>c.ownerPlayerId===owner.id&&c.zone==='hand');
  const prior=new Set(hand().map(c=>c.instanceId));
  rules.advanceAbilityPhase(s,'action',s.round.roundNumber,undefined,'action_reveal_entry');
  (session as unknown as {finishActionReveal():void}).finishActionReveal();
  const after=hand().filter(c=>!prior.has(c.instanceId));
  expect(after).toHaveLength(2);
  const draws=facts(session,owner.id).filter(r=>r.stage==='action'&&r.playerId===owner.id&&r.change.kind==='draw');
  expect(draws).toHaveLength(2);
  expect(new Set(draws.map(r=>r.id)).size).toBe(2);
  for(const row of draws) expect(row).toMatchObject({
    audience:'owner',source:{kind:'ability',id:source.instanceId},change:{kind:'draw',count:1},
  });
  const watcher=JSON.stringify(facts(session,'spectator:j02'));
  for(const card of after) expect(watcher).not.toContain(card.instanceId);
});

it('backfills only the projected workshop fact after the legacy log leaves the recent window', () => {
  const { session, state, fixture } = setup();
  const player = state.players[0]!;
  player.mana = 11;
  player.locationId = 'magic_workshop';
  fixture.applyDeploymentLocationReward(player.id, 'magic_workshop', 0);
  const legacy = session.logs.findLast(row => row.type === 'workshop_deployment_mana_awarded')!;
  const expected = facts(session, 'spectator:j02').find(row => row.id === legacy.id + ':auto:0');
  expect(expected).toMatchObject({ change: { kind:'resource', resource:'mana', delta:1 } });
  for (let i = 0; i < 80; i++) {
    session.logs.push({ id:'log:'+(session.logs.length+1), round:legacy.round, phase:legacy.phase,
      type:'paused', message:'human_input' });
  }
  const restored = restoreMatchSession(session.serializeSession());
  expect(restored.logs.find(row => row.id === legacy.id)).toEqual(legacy);
  for (const viewer of [player.id, state.players[1]!.id, 'spectator:j02']) {
    expect(restored.projectToClientState(viewer).logs.find(row => row.id === legacy.id)).toEqual({
      id:legacy.id, round:legacy.round, phase:legacy.phase, type:'automatic_settlement', message:'deployment',
      payload:{automaticFacts:[expected]},
    });
  }
});

it('never labels a face from a sealed removed zone, even on an owner-only resource receipt',async()=>{
  const {automaticAbilityReceipts,projectAutomaticFacts}=await import('../../src/projection/automatic-settlement');
  const {state}=setup(), card=state.cards.find(c=>!!state.abilityRuntime?.pack.cards[c.definitionId]?.abilities.length)!;
  const ability=state.abilityRuntime!.pack.cards[card.definitionId]!.abilities[0]!.id;
  card.zone='removed_from_game';card.visibility={scope:'hidden_until_trigger'};
  const receipts=automaticAbilityReceipts(state,'cleanup',[{type:'mana_adjusted',sourceCardId:card.instanceId,abilityId:ability,
    playerId:card.ownerPlayerId,visibility:card.ownerPlayerId,resource:'mana',before:1,after:2,delta:1}]);
  const rows=projectAutomaticFacts(receipts,card.ownerPlayerId,'proof')!;
  expect(rows).toHaveLength(1);
  expect(rows[0]).not.toHaveProperty('sourceCardName');
  expect(projectAutomaticFacts(receipts,'spectator:contract','proof')).toEqual([]);
});
