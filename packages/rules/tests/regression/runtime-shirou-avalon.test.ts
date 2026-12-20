import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { initializeAbilityRuntime, loadAuthoringJson, processAbilityEvent } from '../../src/index';
import { restoreMatchSession } from '../../src/match-session';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { activate, createPostOpeningSession, dispatch, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { SHIROU_AVALON_CARD, SHIROU_AVALON_RECEIPT, SHIROU_MASTER } from '../../src/ability/shirou-elimination-rescue';

const persistence = { persistenceSecret: 'shirou-targeted-test', persistenceScope: 'shirou-avalon-test' };
const id = 'p6';
const receipt = (session: ReturnType<typeof createPostOpeningSession>) =>
  session.state.abilityRuntime!.events.filter(event => event.type === SHIROU_AVALON_RECEIPT);
const player = (session: ReturnType<typeof createPostOpeningSession>) =>
  session.state.players.find(candidate => candidate.id === id)!;

function ending(mana: number, round = 8) {
  const session = createPostOpeningSession({eventPoolId:'event-set.moon_holy_grail', ...persistence, seed: 20260904, humanPlayerIds: humans, preserveRosterOrder:true,
    startingMasterIds:referenceSevenMasters.map((m,i)=>i===5?SHIROU_MASTER:m) });
  session.state.round = { roundNumber: round, activePhase: 'round_end', prioritySeat: 1 };
  session.state.players.forEach((candidate, index) => { candidate.vp = 7 - index; });
  expect(player(session).masterCardId).toBe(SHIROU_MASTER);
  player(session).mana=mana;
  return session;
}

describe('Shirou opening mana and first elimination protection', () => {
  it('sets exactly 2 via the existing game-start hook and leaves other players unchanged', () => {
    const raw = JSON.parse(readFileSync('data/authoring/masters/master.shirou-emiya.json', 'utf8'));
    const pack = loadAuthoringJson(raw);
    expect(pack.report.filter(entry => entry.status === 'unsupported')).toEqual([]);
    const state = createSeededGameState();
    const source = 'master.shirou-emiya.skill.s1';
    state.players[0]!.masterCardId = SHIROU_MASTER;
    state.players[0]!.mana = 4;
    state.players[1]!.mana = 5;
    state.cards = [{ instanceId: 'p1-' + source, definitionId: source, zone: 'skill',
      controllerPlayerId: 'p1', ownerPlayerId: 'p1', visibility: { scope: 'owner_only', ownerPlayerId: 'p1' } }];
    initializeAbilityRuntime(state, pack);
    processAbilityEvent(state, { id: 'shirou-test-start', type: 'game_start' });
    expect(state.players.slice(0, 2).map(candidate => candidate.mana)).toEqual([2, 5]);
  });

  it.each([0, 7])('prevents the real elimination with %s mana but not another player’s elimination', mana => {
    const session = ending(mana);
    const vp = player(session).vp;
    session.runUntilHumanInputOrRoundEnd();
    expect(player(session)).toMatchObject({ status: 'active', mana: 0, vp });
    expect(session.state.players.filter(candidate => candidate.status === 'eliminated').map(candidate => candidate.id)).toEqual(['p5', 'p7']);
    expect(receipt(session)).toEqual([expect.objectContaining({ playerId: id, before: mana, after: 0, delta: -mana || 0, roundNumber: 8 })]);
    session.runUntilHumanInputOrRoundEnd();
    expect(receipt(session)).toHaveLength(1);
  });

  it('does not consume the protection on a defeat event or a non-elimination round', () => {
    const session = ending(7, 7);
    processAbilityEvent(session.state, { id: 'ordinary-defeat', type: 'on_any_player_defeated_or_eliminated', playerId: id });
    session.runUntilHumanInputOrRoundEnd();
    expect(player(session)).toMatchObject({ status: 'active', mana: 7 });
    expect(receipt(session)).toEqual([]);
  });

  it('survives signed restore but cannot prevent a second true elimination', () => {
    const first = ending(7);
    first.runUntilHumanInputOrRoundEnd();
    const saved = first.serializeSession();
    const restored = restoreMatchSession(saved, persistence);
    expect(player(restored)).toMatchObject({ status: 'active', mana: 0 });
    expect(receipt(restored)).toHaveLength(1);
    restored.state.round = { roundNumber: 9, activePhase: 'round_end', prioritySeat: 1 };
    player(restored).mana = 4;
    restored.runUntilHumanInputOrRoundEnd();
    expect(player(restored)).toMatchObject({ status: 'eliminated', mana: 4 });
    expect(receipt(restored)).toHaveLength(1);
    delete saved.state.abilityRuntime!.usedAbilities['shirou.avalon.first-elimination:p6'];
    expect(() => restoreMatchSession(saved, persistence)).toThrow();
  });

  it('does not grant rescue to a changed controller', () => {
    const session = ending(7);
    const source = session.state.cards.find(card => card.definitionId === SHIROU_AVALON_CARD)!;
    source.controllerPlayerId = 'p1';
    session.runUntilHumanInputOrRoundEnd();
    expect(player(session)).toMatchObject({ status: 'eliminated', mana: 7 });
    expect(receipt(session)).toEqual([]);
  });
});

it('retains protection when tied on the line, then spends it only at real elimination',()=>{
 const session=ending(5);
 player(session).vp=4;
 session.runUntilHumanInputOrRoundEnd();
 expect(player(session)).toMatchObject({status:'active',mana:5});
 expect(receipt(session)).toHaveLength(0);
 const resumed=restoreMatchSession(session.serializeSession(),persistence);
 resumed.state.round={roundNumber:9,activePhase:'round_end',prioritySeat:1};
 player(resumed).vp=0;
 resumed.runUntilHumanInputOrRoundEnd();
 expect(player(resumed)).toMatchObject({status:'active',mana:0});
 expect(receipt(resumed)).toHaveLength(1);
});

it('preserves Avalon while Fou chooses another threatened player across a signed restore',()=>{
 const session=createPostOpeningSession({...persistence, eventPoolId:'event-set.midsummer',humanPlayerIds:humans,
   preserveRosterOrder:true,startingMasterIds:referenceSevenMasters.map((m,i)=>i===0?'master.fou':i===5?SHIROU_MASTER:m),
   startingServantIds:['servant.shakespeare',...referenceSevenServants.slice(1)]});
 const s=session.state;
 s.round.activePhase='action';s.round.prioritySeat=1;s.currentSituationModifiers=[];s.eventPlacements=[];
 for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p2'?'shinto':'miyama_town';p.mana=16;p.vp=8-p.seat;}
 Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
 const src=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 const unlock=s.abilityRuntime!.pack.cards[src.definitionId]!.abilities.find(a=>a.effects.some(e=>e.type==='unlock_controller_master_ascension'))!;
 dispatch(session,'p1',{type:'skip_normal_move'});
 activate(session,'p1',src.instanceId,unlock.id);
 s.round={roundNumber:8,activePhase:'round_end',prioritySeat:1};
 session.runUntilHumanInputOrRoundEnd();
 expect(receipt(session)).toHaveLength(0);
 expect(player(session).mana).toBe(16);
 const resumed=restoreMatchSession(session.serializeSession(),persistence);
 const choice=resumed.getPlayerView('p1').pendingDecision!;
 expect(choice.candidates).toEqual(['p5','p7']);
 expect(resumed.dispatchPlayerAction('p1',{type:'choose_target',decisionId:choice.id,selectedIds:[id]}).ok).toBe(false);
 dispatch(resumed,'p1',{type:'choose_target',decisionId:choice.id,selectedIds:['p5']});
 expect(player(resumed)).toMatchObject({status:'active',mana:0,vp:2});
 expect(receipt(resumed)).toHaveLength(1);
 expect(resumed.state.players.filter(p=>p.status==='eliminated').map(p=>p.id)).toEqual(['p7']);
 expect(resumed.state.players.find(p=>p.id==='p5')).toMatchObject({status:'active',vp:7});
});
