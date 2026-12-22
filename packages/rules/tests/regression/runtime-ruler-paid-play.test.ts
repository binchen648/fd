import { expect, it } from 'vitest';
import { initializeActionTurns, isRulerSealBindingSemantic } from '../../src/index';
import { listPlayableStartingServantIds, restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

const auth = { persistenceSecret: 'ruler-paid-play-test-only', persistenceScope: 'ruler-paid-play' };
const rulerCards = [
  'servant.amakusa.skill.sc-amakusa-3', 'servant.amor.skill.sc-amor-1',
  'servant.jeanne.skill.sc-jeanne-1', 'servant.morgan.skill.sc-morgan-3',
  'servant.oberon.skill.sc-oberon-3',
] as const;

function setup(definitionId: typeof rulerCards[number], firstMaster = 'master.kayneth') {
  const servantId = definitionId.split('.skill.')[0]!;
  expect(listPlayableStartingServantIds()).toContain(servantId);
  const session = createPostOpeningSession({
    ...auth, seed: 20260907, humanPlayerIds: humans, preserveRosterOrder: true,
    startingServantIds: [servantId, ...referenceSevenServants.slice(1)],
    startingMasterIds: [firstMaster, ...referenceSevenMasters.slice(1)],
  });
  const s = session.state;
  s.round.activePhase = 'action';
  s.round.prioritySeat = 1;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  const state = (s as typeof s & { modeState: Record<string, unknown> }).modeState;
  Object.assign(state, { closedLocations: [], cardPlayForbids: [] });
  for (const p of s.players) {
    p.locationId = 'miyama_town';
    p.mana = 8;
  }
  initializeActionTurns(s);
  const source = s.cards.find(c => c.definitionId === definitionId && c.ownerPlayerId === 'p1')!;
  const a = s.abilityRuntime!.pack.cards[definitionId]!.abilities.find(isRulerSealBindingSemantic)!;
  return { session, source, a };
}

function stagePair(session: ReturnType<typeof setup>['session'], instanceId: string, skip = true) {
  const cards = session.state.cards;
  const p = session.state.players.find(p => p.id === 'p1')!;
  const buddy = cards.find(c => c.ownerPlayerId === p.id && ['hand','deck'].includes(c.zone) &&
    session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
  buddy.zone = 'hand';
  buddy.visibility = { scope: 'owner_only', ownerPlayerId: p.id };
  const send = (action: Parameters<typeof session.dispatchPlayerAction>[1]) => {
    const done = session.dispatchPlayerAction(p.id, action);
    expect(done.ok, JSON.stringify(done.rejection)).toBe(true);
  };
  if (skip) send({ type: 'skip_normal_move' });
  for (const id of [instanceId,buddy.instanceId]) send({ type: 'stage_attack_card', cardInstanceId: id, faceDown: false });
  send({ type: 'confirm_staged_attack' });
}

it.each(rulerCards)('%s: no pre-play grant, then genuine play and signed selection without extra cost', (def) => {
  const { session, source, a } = setup(def);
  const s = session.state;
  const id = source.instanceId;
  const act = { type: 'activate_ability' as const, cardInstanceId: id, abilityId: a.id };
  for (const mana of [0,1,7,8]) {
    s.players[0]!.mana = mana;
    const before = s.abilityRuntime!.revision;
    expect(session.getPlayerView('p1').legalActions).not.toContainEqual(act);
    expect(session.dispatchPlayerAction('p1',act).ok).toBe(false);
    expect(s.abilityRuntime!.revision).toBe(before);
    expect(s.players[0]!.mana).toBe(mana);
    expect(s.abilityRuntime!.rulerSealBindings).toHaveLength(0);
    expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  }
  stagePair(session,id);
  expect(s.abilityRuntime!.cardState[id]).toMatchObject({
    active:true,faceDown:false,playedRound:s.round.roundNumber,paidManaOnPlay:1,
    playedAtSequence:expect.any(Number),revealedByFaceUpPlay:true,
  });
  const afterPlay = s.players[0]!.mana;
  expect(afterPlay).toBeLessThan(8);
  expect(session.getPlayerView('p1').legalActions).toContainEqual(act);
  const restored = restoreMatchSession(session.serializeSession(),auth);
  expect(restored.state.players[0]!.mana).toBe(afterPlay);
  expect(restored.getPlayerView('p1').legalActions).toContainEqual(act);
  expect(restored.getPlayerView('p2').legalActions).not.toContainEqual(act);
  expect(restored.dispatchPlayerAction('p1',act).ok).toBe(true);
  const pending = restored.getPlayerView('p1').pendingDecision!;
  expect(restored.state.players[0]!.mana).toBe(afterPlay);
  expect(restored.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:['p2','p3']}).ok).toBe(true);
  expect(restored.state.players[0]!.mana).toBe(afterPlay);
  expect(restored.state.abilityRuntime!.rulerSealBindings.map(b=>b.boundPlayerId)).toEqual(['p2','p3']);
  expect(restored.getPlayerView('p1').legalActions).not.toContainEqual(act);
});

it('mere entry is not a play; dark/closed plays are not active; an old pending target cannot bypass the gate', () => {
  const {session,source,a}=setup(rulerCards[1]);
  const s=session.state, id=source.instanceId;
  const act={type:'activate_ability' as const,cardInstanceId:id,abilityId:a.id};
  const denied=()=>{
    expect(session.getPlayerView('p1').legalActions).not.toContainEqual(act);
    expect(session.dispatchPlayerAction('p1',act).ok).toBe(false);
    expect(s.abilityRuntime!.rulerSealBindings).toHaveLength(0);
  };
  source.zone='attack_area';
  source.visibility={scope:'public'};
  s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber,playedAtSequence:1};
  denied();
  source.zone='skill';
  source.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  stagePair(session,id);
  const played=s.abilityRuntime!.cardState[id]!;
  played.faceDown=true;
  denied();
  played.faceDown=false;
  expect(session.dispatchPlayerAction('p1',act).ok).toBe(true);
  const pending=session.getPlayerView('p1').pendingDecision!;
  const priorMana=s.players[0]!.mana;
  const legacySource=s.cards.find(c=>c.instanceId===id)!;
  legacySource.zone='skill';
  legacySource.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  delete s.abilityRuntime!.cardState[id];
  const restored=restoreMatchSession(session.serializeSession(),auth);
  const action={type:'choose_target' as const,decisionId:pending.id};
  expect(restored.getPlayerView('p1').pendingDecision).toMatchObject({id:pending.id,candidates:[],min:0,max:0});
  expect(restored.getPlayerView('p1').legalActions).toContainEqual({...action,candidates:[],min:0,max:0});
  expect(restored.dispatchPlayerAction('p2',{...action,selectedIds:[]}).ok).toBe(false);
  expect(restored.dispatchPlayerAction('p1',{...action,selectedIds:['p2','p3']}).ok).toBe(false);
  expect(restored.dispatchPlayerAction('p1',{...action,selectedIds:[]}).ok).toBe(true);
  const live=restored.state.abilityRuntime!;
  expect(live.pendingDecision).toBeUndefined();
  expect(live.rulerSealBindings).toHaveLength(0);
  expect(live.abilityUsage[id+':'+a.id]).toBeUndefined();
  expect(live.abilityUsage['phase_action:'+restored.state.round.roundNumber+':'+id+':'+a.id]).toBeUndefined();
  expect(live.usedAbilities[id+':'+a.id]).toBeUndefined();
  expect(restored.state.players[0]!.mana).toBe(priorMana);
  expect(restored.state.round.activePhase).toBe('action');
});

it('Oberon can spend already-granted abstract seals with zero mana after the parent source leaves play', () => {
  const {session,source,a}=setup(rulerCards[4]);
  stagePair(session,source.instanceId);
  expect(session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:a.id}).ok).toBe(true);
  const pending=session.getPlayerView('p1').pendingDecision!;
  expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:['p2','p3']}).ok).toBe(true);
  const state=session.state;
  state.cards.find(c=>c.instanceId===source.instanceId)!.zone='skill';
  state.players[0]!.mana=0;
  const seal = state.abilityRuntime!.rulerSealBindings[0]!;
  const act = {type:'use_ruler_seal_binding' as const,bindingId:seal.id};
  expect(session.getPlayerView('p1').legalActions.find(x => x.type === act.type && x.bindingId === act.bindingId)).toMatchObject({ ...act, boundPlayerId: 'p2', boundSeat: 2 });
  expect(session.dispatchPlayerAction('p1',act).ok).toBe(true);
  const use=session.getPlayerView('p1').pendingDecision!;
  expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:use.id,selectedIds:['lock_movement']}).ok).toBe(true);
  expect(state.players[0]!.mana).toBe(0);
  expect(state.abilityRuntime!.rulerSealBindings.find(b=>b.id===seal.id)?.spent).toBe(true);
});

it('a real Round Table Beach play waives printing cost, not the eight-mana threshold or physical play', () => {
  const {session,source,a}=setup(rulerCards[1], 'master.bazett');
  const state=session.state;
  state.eventPlacements=[{eventCardId:'event.midsummer.round_table_beach',ruleInstanceId:'event:ruler-beach',
    locationId:'miyama_town',visibility:{scope:'public'}}];
  const id=source.instanceId;
  const grant={type:'activate_ability' as const,cardInstanceId:id,abilityId:a.id};
  const actor=state.players[0]!;
  actor.mana=7;
  expect(session.dispatchPlayerAction('p1',{type:'skip_normal_move'}).ok).toBe(true);
  expect(session.getPlayerView('p1').legalActions).not.toContainEqual(grant);
  expect(session.getPlayerView('p1').legalActions.some(x=>x.type==='stage_attack_card'&&x.cardInstanceId===id)).toBe(false);
  state.players[0]!.mana=8;
  stagePair(session,id,false);
  expect(state.abilityRuntime!.cardState[id]).toMatchObject({paidManaOnPlay:0,active:true,faceDown:false});
  expect(session.getPlayerView('p1').legalActions).toContainEqual(grant);
});

it('ordinary reveal cannot make a zero-cost dark play into a face-up Ruler play', () => {
  const {session,source,a}=setup(rulerCards[1]);
  const s=session.state, id=source.instanceId;
  stagePair(session,id);
  const r=s.abilityRuntime!;
  // Controlled fixture: this instance was replayed dark, then a generic move/flip
  // made it active, public and visible. Retain the prior valid fact to ensure the
  // gate reads the latest play, not any earlier face-up play in this round.
  r.attackPlayFacts!.push({instanceId:id,definitionId:source.definitionId,playerId:'p1',round:s.round.roundNumber,faceDown:true});
  const flipped=r.cardState[id]!;
  Object.assign(flipped,{active:true,faceDown:false,playedAtSequence:++r.sequence,
    paidManaOnPlay:0,revealedByFaceUpPlay:true});
  expect(s.cards.find(c=>c.instanceId===id)?.visibility.scope).toBe('public');
  const grant={type:'activate_ability' as const,cardInstanceId:id,abilityId:a.id};
  expect(session.getPlayerView('p1').legalActions).not.toContainEqual(grant);
  expect(session.dispatchPlayerAction('p1',grant).ok).toBe(false);
  expect(r.rulerSealBindings).toHaveLength(0);
});

import { addPhaseSeal } from './phase-gate-fixture';

it('shared gate blocks a direct seal before spending the binding', () => {
  const {session,source,a}=setup(rulerCards[4]);
  stagePair(session,source.instanceId);
  expect(session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:a.id}).ok).toBe(true);
  const pending=session.getPlayerView('p1').pendingDecision!;
  expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:pending.id,selectedIds:['p2','p3']}).ok).toBe(true);
  const state=session.state;
  state.cards.find(c=>c.instanceId===source.instanceId)!.zone='skill';
  state.players[0]!.mana=0;
  const seal = state.abilityRuntime!.rulerSealBindings[0]!;
  const act = {type:'use_ruler_seal_binding' as const,bindingId:seal.id};
  expect(session.getPlayerView('p1').legalActions.find(x => x.type === act.type && x.bindingId === act.bindingId)).toMatchObject({ ...act, boundPlayerId: 'p2', boundSeat: 2 });
  expect(session.dispatchPlayerAction('p1',act).ok).toBe(true);
  addPhaseSeal(session.state, 'p1');
  const before = structuredClone(session.state);
  const choice = { type: 'choose_target' as const, decisionId: session.getPlayerView('p1').pendingDecision!.id, selectedIds: ['lock_movement'] };
  expect(session.dispatchPlayerAction('p1', choice).ok).toBe(false);
  expect(session.state).toEqual(before);
  expect(session.dispatchPlayerAction('p1', { ...choice, selectedIds: [] }).ok).toBe(true);
  expect(session.getPlayerView('p1').legalActions.some(x => x.type === act.type && x.bindingId === act.bindingId)).toBe(false);
  expect(session.dispatchPlayerAction('p1', act).ok).toBe(false);
});
