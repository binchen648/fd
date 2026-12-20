import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { advanceAbilityPhase, getLegalActions, processAbilityEvent } from '../../src/ability/interpreter';
import { MatchSession, restoreMatchSession } from '../../src/match-session';

const melt = 'servant.meltryllis.skill.sc-meltryllis-1';
const absorb = 'sc-meltryllis-1.absorb';
const auth = {persistenceSecret:'stage-2c-melt-proof',persistenceScope:'stage-2c-melt'};

it.each([
  { foe:'body', field:'miyama_town', deployPhantom:false, eligible:true },
  { foe:'phantom', field:'shinto', deployPhantom:true, eligible:true },
  { foe:'elsewhere', field:'shinto', deployPhantom:false, eligible:false },
] as const)('handles Melt Absorb against Alice present via $foe', ({foe,field,deployPhantom,eligible}) => {
  const mains = ['servant.ozymandias','servant.meltryllis','servant.leonidas'];
  const mates = Object.entries(pack.rules.decks).filter(([id, deck]) => deck.length === 12 && !mains.includes(id))
    .slice(0, 4).map(([id]) => id);
  const session = new MatchSession({ ...auth, seed:17, preserveRosterOrder:true,
    startingMasterIds:['master.alice','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:[...mains,...mates], humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'] });
  const state = session.state;
  function run(pid:string, action:Parameters<typeof session.dispatchPlayerAction>[1]) {
    const result = session.dispatchPlayerAction(pid,action);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  for (let i=0; i<24; i++) {
    const {pendingDecision:d,responseWindows:[w]} = state.abilityRuntime!;
    if (!d && !w) break;
    if (d) run(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else run(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  state.round = {...state.round,roundNumber:2,activePhase:'advance',prioritySeat:1};
  for (const p of state.players) p.locationId = p.id === 'p1' ? 'miyama_town' : p.id === 'p2' ? field : 'magic_workshop';
  if (deployPhantom) {
    const deploy = state.cards.find(c=>c.ownerPlayerId==='p1' && c.definitionId==='master.alice.skill.s1')!;
    run('p1',{type:'activate_ability',cardInstanceId:deploy.instanceId,abilityId:'alice.s1.deploy'});
    const deployment = state.abilityRuntime!.pendingDecision!;
    run('p1',{type:'choose_target',decisionId:deployment.id,selectedIds:['shinto']});
  }
  expect(state.players[0]!.locationId).toBe('miyama_town');

  advanceAbilityPhase(state,'action',2);
  state.players[1]!.mana=8;
  state.round.prioritySeat=2;
  const source = state.cards.find(c=>c.ownerPlayerId==='p2' && c.definitionId===melt)!;
  run('p2',{type:'skip_normal_move'});
  run('p2',{type:'stage_attack_card',cardInstanceId:source.instanceId});
  const second = getLegalActions(state,'p2').find(a=>a.type==='stage_attack_card'&&a.cardInstanceId!==source.instanceId)?.cardInstanceId;
  expect(second).toBeDefined();
  run('p2',{type:'stage_attack_card',cardInstanceId:second!});
  run('p2',{type:'confirm_staged_attack'});

  advanceAbilityPhase(state,'battle',2);
  state.round.prioritySeat=2;
  const action = getLegalActions(state,'p2').find(a=>a.type==='activate_ability'&&a.abilityId===absorb);
  if (!eligible) {
    expect(action).toBeUndefined();
    expect(session.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:absorb}).ok).toBe(false);
    expect(state.abilityRuntime!.pendingSkillInfections ?? []).toEqual([]);
    return;
  }
  expect(action).toBeDefined();
  run('p2',action!);
  const pending = state.abilityRuntime!.pendingSkillInfections!;
  expect(pending).toMatchObject([{controllerId:'p2', targetPlayerId:'p1', dueRound:3, processed:false}]);
  if (foe !== 'phantom') return;

  const restored = restoreMatchSession(session.serializeSession(),auth);
  expect(restored.state.abilityRuntime!.pendingSkillInfections).toEqual(pending);
  expect(restored.dispatchPlayerAction('p2',action!).ok).toBe(false);
  expect(restored.state.abilityRuntime!.pendingSkillInfections).toEqual(pending);
  advanceAbilityPhase(restored.state,'action',3);
  restored.state.round.prioritySeat=1;
  const opening = { id:'action-turn-start:3:p1', type:'on_controller_action_turn_start', playerId:'p1' } as const;
  processAbilityEvent(restored.state,opening);
  const actual = restored.state.abilityRuntime!.pendingSkillInfections!;
  expect(actual).toMatchObject([{controllerId:'p2', targetPlayerId:'p1', dueRound:3, processed:true, affectedCardId:expect.any(String)}]);
  const privateInstance = actual[0]!.affectedCardId!;
  const infected = restored.state.cards.find(card=>card.instanceId===privateInstance)!;
  expect(infected.visibility.scope).toBe('owner_only');
  const once = structuredClone(actual);
  processAbilityEvent(restored.state,opening);
  expect(restored.state.abilityRuntime!.pendingSkillInfections).toEqual(once);
  for (const viewer of ['p2','spectator:melt']) {
    expect(JSON.stringify(restored.projectToClientState(viewer))).not.toContain(privateInstance);
  }
  expect(JSON.stringify(restored.projectToClientState('p1'))).toContain(privateInstance);
});
