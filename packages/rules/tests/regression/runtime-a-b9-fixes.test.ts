import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';

const testPool = [
  'servant.muramasa',
  'servant.xiangyu',
  'servant.hokusai',
  'servant.artoriac',
  'servant.drake',
  'servant.achilles',
  'servant.tomoe',
] as const;

function enterActionPhase(session: rules.MatchSession, playerId: string) {
  const state = session.state;
  const p = state.players.find(candidate => candidate.id === playerId)!;
  delete state.abilityRuntime!.pendingDecision;
  state.abilityRuntime!.responseWindows = [];
  state.abilityRuntime!.hostRequests = [];
  state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: p.seat, startingSeat: p.seat };
  rules.advanceAbilityPhase(state, 'action', 1);
  state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { [playerId]: { movement: 'pending', regularPlay: 'pending' } } } };
}

describe('A-B9-FIXES reproduction (B9-02, B9-05, B9-06, B9-07)', () => {
  it('B9-02: regular two-card batch containing Alter Ego (他人格) must NOT trigger Alter Ego on its same-batch partner, while subsequent effect-played card CAN trigger it', () => {
    const session = afterKiritsuguSetup(rules.createMatchSession({
      seed: 20261201,
      startingServantIds: testPool,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
    }));
    const state = session.state;
    const p1 = state.players.find(p => p.servantCardId === 'servant.muramasa')!;
    const p2 = state.players.find(p => p.id !== p1.id)!;
    p1.locationId = 'miyama_town';
    p2.locationId = 'shinto';
    p1.mana = 10;

    const alterEgoInst = state.cards.find(c => c.controllerPlayerId === p1.id && c.definitionId === 'servant.muramasa.skill.sc-muramasa-3')!;
    const executable = state.abilityRuntime!.pack;
    const basics = state.cards.filter(c => c.controllerPlayerId === p1.id && c.zone === 'hand' && executable.cards[c.definitionId]?.cardType === 'basic_attack');
    const partner = basics[0]!;
    const followup = basics[1]!;
    const followup2 = basics[2]!;

    enterActionPhase(session, p1.id);
    const skipMove = session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' });
    expect(skipMove.ok, JSON.stringify(skipMove.rejection)).toBe(true);

    // Play [alterEgoInst, partner] in the SAME regular batch
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: alterEgoInst.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: partner.instanceId }).ok).toBe(true);
    const confirm = session.dispatchPlayerAction(p1.id, { type: 'confirm_staged_attack' });
    expect(confirm.ok, JSON.stringify(confirm.rejection)).toBe(true);

    // B9-02: Alter Ego must NOT open a responseWindow for its same-batch partner!
    expect(state.abilityRuntime!.responseWindows.length).toBe(0);

    // Subsequent independent play (separate batch in next round while Alter Ego remains active) CAN trigger Alter Ego
    state.round = { roundNumber: 2, activePhase: 'action', prioritySeat: p1.seat, startingSeat: p1.seat };
    rules.advanceAbilityPhase(state, 'action', 2);
    state.modeState = { actionTurns: { version: 1, round: 2, byPlayer: { [p1.id]: { movement: 'skipped', regularPlay: 'pending' } } } };
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: followup.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p1.id, { type: 'stage_attack_card', cardInstanceId: followup2.instanceId }).ok).toBe(true);
    const confirm2 = session.dispatchPlayerAction(p1.id, { type: 'confirm_staged_attack' });
    expect(confirm2.ok, JSON.stringify(confirm2.rejection)).toBe(true);
    expect(state.abilityRuntime!.responseWindows.length).toBeGreaterThanOrEqual(1);
    expect(state.abilityRuntime!.responseWindows[0]!.choices.some(c => c.cardInstanceId === alterEgoInst.instanceId)).toBe(true);
  });

  it('B9-05 & B9-06: Xiangyu arm-matrix emits visible event, stays single-use per round, and settles opponent skill/seal/move reaction counter with visible event', () => {
    const session = afterKiritsuguSetup(rules.createMatchSession({
      seed: 20261201,
      startingServantIds: testPool,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
    }));
    const state = session.state;
    const p1 = state.players.find(p => p.servantCardId === 'servant.xiangyu')!;
    const p2 = state.players.find(p => p.id !== p1.id)!;
    p1.locationId = 'miyama_town';
    p2.locationId = 'shinto';
    p1.mana = 10;
    p2.mana = 10;

    const armCard = state.cards.find(c => c.controllerPlayerId === p1.id && c.definitionId === 'servant.xiangyu.skill.sc-xiangyu-1')!;
    enterActionPhase(session, p1.id);

    const act = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: armCard.instanceId,
      abilityId: 'sc-xiangyu-1.arm-matrix',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    // B9-05: must emit a visible event so client/log shows feedback, and must not stay endlessly re-armable in the same round!
    expect(act.events.some(e => e.type === 'reaction_counter_armed')).toBe(true);
    expect(rules.getLegalActions(state, p1.id).some(a => a.type === 'activate_ability' && a.cardInstanceId === armCard.instanceId && a.abilityId === 'sc-xiangyu-1.arm-matrix')).toBe(false);

    // B9-06: Opponent p2's action turn -> plays a skill card (+1), moves to p1's battlefield (+1), ends turn -> p1 gains 2 reaction + visible event!
    state.round.prioritySeat = p2.seat;
    state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { [p2.id]: { movement: 'moved', regularPlay: 'pending' } } } };
    const p2Skill = state.cards.find(c => c.controllerPlayerId === p2.id && state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'servant_skill' && c.zone === 'skill');
    const p2Basic = state.cards.find(c => c.controllerPlayerId === p2.id && state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack' && c.zone === 'hand');
    expect(p2Skill).toBeDefined();
    expect(p2Basic).toBeDefined();
    expect(session.dispatchPlayerAction(p2.id, { type: 'stage_attack_card', cardInstanceId: p2Skill!.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p2.id, { type: 'stage_attack_card', cardInstanceId: p2Basic!.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p2.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
    rules.processAbilityEvent(state, { id: 'b9-06-move', type: 'after_controller_enters_location', playerId: p2.id, locationId: 'miyama_town', locationChanged: true });
    // End p2's action turn -> settles pending reaction gains (+2: 1 skill play + 1 move to Xiangyu's battlefield)
    const eventsBeforeEnd = state.abilityRuntime!.events.length;
    const endP2 = session.passPriority(p2.id);
    expect(endP2.ok, JSON.stringify(endP2.rejection)).toBe(true);
    expect(state.abilityRuntime!.structuredPlayerFlagsByPlayer?.[p1.id]?.['xiangyu.reaction']).toBe(2);
    const settledEvents = state.abilityRuntime!.events.slice(eventsBeforeEnd);
    expect(settledEvents.some(e => e.type === 'reaction_counter_gained' && e.playerId === p1.id && e.delta === 2)).toBe(true);
  });

  it('B9-07: Hokusai sc-hokusai-1.swap-in-foreigner diagnostic in real MatchSession', () => {
    const session = afterKiritsuguSetup(rules.createMatchSession({
      seed: 20261201,
      startingServantIds: testPool,
      humanPlayerId: 'p1',
      humanPlayerIds: ['p1', 'p2'],
    }));
    const state = session.state;
    const p1 = state.players.find(p => p.servantCardId === 'servant.hokusai')!;
    const p2 = state.players.find(p => p.id !== p1.id)!;
    p1.locationId = 'miyama_town';
    p2.locationId = 'shinto';
    p1.mana = 10;

    const s1 = state.cards.find(c => c.controllerPlayerId === p1.id && c.definitionId === 'servant.hokusai.skill.sc-hokusai-1')!;
    const s2 = state.cards.find(c => c.controllerPlayerId === p1.id && c.definitionId === 'servant.hokusai.skill.sc-hokusai-2')!;
    const foreignerInHand = {
      instanceId: 'p1-hok-s4',
      definitionId: 'servant.hokusai.skill.sc-hokusai-4',
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      zone: 'hand' as const,
      visibility: { scope: 'owner_only' as const, ownerPlayerId: p1.id },
    };
    const activeAtk = {
      instanceId: 'p1-active-atk',
      definitionId: 'basic.strength.3',
      ownerPlayerId: p1.id,
      controllerPlayerId: p1.id,
      zone: 'attack_area' as const,
      visibility: { scope: 'public' as const },
    };
    state.cards.push(foreignerInHand, activeAtk);
    state.abilityRuntime!.cardState[activeAtk.instanceId] = { active: true, faceDown: false, playedRound: 1 };

    enterActionPhase(session, p1.id);

    // Activate sc-hokusai-1.swap-in-foreigner
    const act = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'servant.hokusai.skill.sc-hokusai-1.swap-in-foreigner',
    });
    expect(act.ok, JSON.stringify(act.rejection)).toBe(true);
    const choose1 = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [activeAtk.instanceId],
    });
    expect(choose1.ok, JSON.stringify(choose1.rejection)).toBe(true);
    const choose2 = session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: state.abilityRuntime!.pendingDecision!.id,
      selectedIds: [foreignerInHand.instanceId],
    });
    expect(choose2.ok, JSON.stringify(choose2.rejection)).toBe(true);

    // Complete movement, then check: can Hokusai still play s2 (森罗万象) in the same action turn?
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const legalAfter = rules.getLegalActions(state, p1.id);
    const canStageS2 = legalAfter.some(a => (a.type === 'stage_attack_card' || a.type === 'play_card') && a.cardInstanceId === s2.instanceId);
    expect(canStageS2, `legalActions after swap: ${JSON.stringify(legalAfter)}`).toBe(true);
  });
});

it('J05 exposes the actual Xiang Yu end-turn Reaction collection in journal and visuals', () => {
  const session=afterKiritsuguSetup(rules.createMatchSession({
    seed:20261201,startingServantIds:testPool,humanPlayerId:'p1',humanPlayerIds:['p1','p2'],
  }));
  const state=session.state;
  const owner=state.players.find(p=>p.servantCardId==='servant.xiangyu')!;
  const rival=state.players.find(p=>p.id!==owner.id)!;
  owner.locationId='miyama_town';rival.locationId='shinto';owner.mana=10;
  const source=state.cards.find(c=>c.controllerPlayerId===owner.id&&c.definitionId==='servant.xiangyu.skill.sc-xiangyu-1')!;
  enterActionPhase(session,owner.id);
  expect(session.dispatchPlayerAction(owner.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-xiangyu-1.arm-matrix'}).ok).toBe(true);
  state.round.prioritySeat=rival.seat;
  state.modeState={actionTurns:{version:1,round:1,byPlayer:{[rival.id]:{movement:'moved',regularPlay:'complete'}}}};
  rules.processAbilityEvent(state,{id:'j05-collect-entry',type:'after_controller_enters_location',playerId:rival.id,locationId:'miyama_town',locationChanged:true});
  expect(session.passPriority(rival.id).ok).toBe(true);
  expect(state.abilityRuntime!.events.filter(e=>e.type==='reaction_counter_gained')).toMatchObject([
    {playerId:owner.id,before:0,after:1,delta:1},
  ]);
  const projection=session.projectToClientState('spectator:j05');
  const rows=projection.logs.flatMap(l=>l.payload?.tableJournal as Record<string,unknown>[]??[])
    .filter(f=>f.kind==='reaction_counter_changed');
  expect(rows).toEqual([{kind:'reaction_counter_changed',actor:owner.id,deltas:[{player:owner.id,resource:'reaction',amount:1}]}]);
  expect(projection.recentVisualEvents.filter(e=>String(e.kind)==='reaction_counter_changed')).toMatchObject([
    {kind:'reaction_counter_changed',actorPlayerId:owner.id,targetPlayerIds:[owner.id],delta:1},
  ]);
});
