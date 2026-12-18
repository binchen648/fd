import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { advanceAbilityPhase, getLegalActions, selectorPlayerIds } from '../../src/ability/interpreter';
import { MatchSession } from '../../src/match-session';

function opening(rivalServant: 'servant.angra' | 'servant.drake', phantomAtRival = true) {
  const mains = ['servant.ozymandias', rivalServant];
  const mates = Object.entries(pack.rules.decks)
    .filter(([id, deck]) => deck.length === 12 && !mains.includes(id)).slice(0, 5).map(([id]) => id);
  const session = new MatchSession({
    seed: 17, preserveRosterOrder: true,
    startingMasterIds: ['master.alice','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds: [...mains, ...mates],
    humanPlayerIds: ['p1','p2','p3','p4','p5','p6','p7'],
  });
  const state = session.state;
  const run = (id: string, command: Parameters<MatchSession['dispatchPlayerAction']>[1]) => {
    const result = session.dispatchPlayerAction(id, command);
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  };
  for (let i = 0; i < 24; i++) {
    const { pendingDecision: d, responseWindows: [w] } = state.abilityRuntime!;
    if (!d && !w) break;
    if (d) run(d.controllerId, { type:'choose_target', decisionId:d.id, selectedIds:d.candidates.slice(0,d.min) });
    else run(w!.controllerId, { type:'decline_this_window', windowId:w!.id });
  }
  expect(state.players[0]!.masterCardId).toBe('master.alice');
  expect(state.players[1]!.servantCardId).toBe(rivalServant);
  state.round = { ...state.round, roundNumber:2, activePhase:'advance', prioritySeat:1 };
  for (const p of state.players) p.locationId = p.id === 'p1' ? (phantomAtRival ? 'miyama_town' : 'recon') : 'magic_workshop';
  const deploy = state.cards.find(c => c.ownerPlayerId === 'p1' && c.definitionId === 'master.alice.skill.s1')!;
  run('p1', { type:'activate_ability', cardInstanceId:deploy.instanceId, abilityId:'alice.s1.deploy' });
  run('p1', { type:'choose_target', decisionId:state.abilityRuntime!.pendingDecision!.id, selectedIds:[phantomAtRival ? 'shinto' : 'miyama_town'] });
  const rival = state.players[1]!;
  rival.locationId = 'shinto';
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  advanceAbilityPhase(state, 'action', 2);
  state.players.find(p => p.id === rival.id)!.mana = 12;
  state.round.prioritySeat = rival.seat;
  const stage = (definitionId: string) => {
    const source = state.cards.find(c => c.ownerPlayerId === rival.id && c.definitionId === definitionId)!;
    run(rival.id, { type:'skip_normal_move' });
    run(rival.id, { type:'stage_attack_card', cardInstanceId:source.instanceId });
    const second = getLegalActions(state,rival.id).find(a => a.type === 'stage_attack_card' && a.cardInstanceId !== source.instanceId)!;
    run(rival.id, { type:'stage_attack_card', cardInstanceId:second.cardInstanceId! });
    run(rival.id, { type:'confirm_staged_attack' });
    return source.instanceId;
  };
  const expectOccupancy = (sourceCardId:string, abilityId:string) => {
    expect(state.players.filter(p => p.id !== rival.id && p.locationId === rival.locationId)).toEqual([]);
    expect(selectorPlayerIds(state, { sourceCardId, abilityId, controllerId:rival.id, variables:{}, selections:{} }, 'opponents_at_same_battlefield')).toEqual(phantomAtRival ? ['p1'] : []);
  };
  const currentRival = () => state.players.find(p => p.id === rival.id)!;
  return { state, rival, currentRival, stage, run, expectOccupancy };
}

it.each([true,false])('Angra Fangs draw rather than granting capped alone mana when only the phantom opposes: %s', (phantomAtRival) => {
  const { state, rival, currentRival, stage, run, expectOccupancy } = opening('servant.angra', phantomAtRival);
  const source = stage('servant.angra.skill.sc-angra-3');
  const abilityId = 'sc-angra-3.fangs';
  expectOccupancy(source, abilityId);
  const hand = () => state.cards.filter(c => c.ownerPlayerId === rival.id && c.zone === 'hand').length;
  expect(state.cards.filter(c => c.ownerPlayerId === rival.id && c.zone === 'deck').length).toBeGreaterThanOrEqual(2);
  const before = { hand:hand(), mana:currentRival().mana };
  run(rival.id, { type:'activate_ability', cardInstanceId:source, abilityId });
  expect({ draw:hand()-before.hand, mana:currentRival().mana-before.mana }).toEqual(phantomAtRival ? { draw:2, mana:0 } : { draw:0, mana:Math.min(4,12-before.mana) });
});

it.each([true,false])('Drake Golden Hind moves and claims only without an opposing phantom: %s', (phantomAtRival) => {
  const { state, rival, currentRival, stage, run, expectOccupancy } = opening('servant.drake', phantomAtRival);
  const source = stage('servant.drake.skill.sc-drake-2');
  const abilityId = 'sc-drake-2.reward-and-move';
  expectOccupancy(source, abilityId);
  const event = { locationId:'shinto' as const, eventCardId:'event.moon_holy_grail.intimidation',
    victoryPoints:2, visibility:{scope:'public' as const} };
  state.eventPlacements = [event];
  advanceAbilityPhase(state, 'battle', 2);
  state.round.prioritySeat = rival.seat;
  const before = { vp:currentRival().vp, discarded:state.eventDiscardPile?.length ?? 0 };
  run(rival.id, { type:'activate_ability', cardInstanceId:source, abilityId });
  const decision = state.abilityRuntime!.pendingDecision!;
  const destination = phantomAtRival ? 'recon' : 'miyama_town';
  expect(decision.candidates).toContain(destination);
  run(rival.id, { type:'choose_target', decisionId:decision.id, selectedIds:[destination] });
  expect(currentRival().locationId).toBe(destination);
  expect({ vp:currentRival().vp-before.vp, discarded:(state.eventDiscardPile?.length ?? 0)-before.discarded,
    remaining:state.eventPlacements.map(p=>p.eventCardId) }).toEqual(phantomAtRival ? { vp:0, discarded:0, remaining:[event.eventCardId] } : { vp:2, discarded:1, remaining:[] });
});
