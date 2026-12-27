import { expect, it } from 'vitest';
import { selectableOpeningDeckMembers, finalizeOpeningDeckMembership, validateOpeningDeckMembership } from '../../src/ability/opening-deck-members';
import { initializeActionTurns } from '../../src/ability/interpreter';
import { sha256Hex } from '../../src/ability/portable-sha256';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, humans, type Session } from '../acceptance/seven-roster-test-helpers';

const auth = { persistenceSecret: 'opening-membership-test-secret', persistenceScope: 'opening-membership-contract' };
const masters = ['master.kuzuki', 'master.goredolf', 'master.kiritsugu', 'master.sion',
  'master.kayneth', 'master.shinji', 'master.maiya'];
const servants = ['servant.artoriac', 'servant.medea', 'servant.jaguarman', 'servant.drake',
  'servant.achilles', 'servant.ereshkigal', 'servant.kintoki'];
const normalDeckIds = (s: Session, playerId: string) => s.state.cards.filter(c => c.ownerPlayerId === playerId &&
  c.controllerPlayerId === playerId && (c.zone === 'deck' || c.zone === 'hand')).map(c => c.instanceId).sort();
function membership(s: Session) { return s.state.abilityRuntime!.openingDeckMembership; }
function newRoom(options: Parameters<typeof createMatchSession>[0] = {}) {
  return createMatchSession({ ...auth, seed: 17, preserveRosterOrder: true, manualAiSteps: true, humanPlayerIds: humans, ...options,
    startingMasterIds: options.startingMasterIds ?? masters, startingServantIds: options.startingServantIds ?? servants });
}
function restore(s: Session) { return restoreMatchSession(JSON.parse(JSON.stringify(s.serializeSession())), auth); }

it('freezes each complete real opening roster only after all mandatory choices and before dealing', () => {
  let room = newRoom();
  const seen: string[] = [];
  expect(room.state.abilityRuntime!.pendingDecision).toBeDefined();
  expect(membership(room)).toMatchObject({ status: 'pending' });
  for (let n = 0; n < 20 && room.state.round.activePhase === 'round_start'; n++) {
    const d = room.state.abilityRuntime!.pendingDecision;
    if (!d) break;
    // All real native opening choices precede the first ordinary draw.
    if (['magus-killer.setup','goredolf.opening','sion.s1.training'].includes(d.context.abilityId)) {
      seen.push(d.context.abilityId);
      expect(membership(room)).toMatchObject({ status: 'pending' });
      expect(room.state.cards.every(c => c.zone !== 'hand' || c.definitionId === 'master.kiritsugu.deck.origin-bullet')).toBe(true);
      room = restore(room);
      const offer = room.getPlayerView(d.controllerId).legalActions.find(a => a.type === 'choose_target' && a.decisionId === d.id);
      expect(offer?.type).toBe('choose_target');
      if (offer?.type !== 'choose_target') throw Error('native opening choice unavailable');
      expect(room.dispatchPlayerAction(d.controllerId, { type:'choose_target', decisionId:d.id,
        selectedIds:offer.candidates.slice(0,offer.min) }).ok).toBe(true);
    } else {
      break;
    }
  }
  finishOpening(room);
  expect(seen).toEqual(expect.arrayContaining(['goredolf.opening','magus-killer.setup','sion.s1.training']));
  const frozen = membership(room);
  expect(frozen?.status).toBe('finalized');
  if (frozen?.status !== 'finalized') throw Error('opening membership missing');
  expect(Object.keys(frozen.membersByPlayer).sort()).toEqual(humans);
  for (const playerId of humans) expect(frozen.membersByPlayer[playerId]).toEqual(normalDeckIds(room,playerId));
  expect(frozen.membersByPlayer.p1).toHaveLength(14);
  for (const [playerId, definitionId, count] of [
    ['p1','master.kuzuki.deck.snake',2], ['p2','master.goredolf.deck.fist',2], ['p3','master.kiritsugu.deck.origin-bullet',1],
  ] as const) {
    const physical = room.state.cards.filter(c => c.ownerPlayerId === playerId && c.definitionId === definitionId);
    expect(physical).toHaveLength(count);
    expect(frozen.membersByPlayer[playerId]).toEqual(expect.arrayContaining(physical.map(c => c.instanceId)));
  }
  const snapshots = JSON.stringify(frozen);
  room = restore(room);
  expect(JSON.stringify(membership(room))).toBe(snapshots);
  const restoredLedger=membership(room);
  if(restoredLedger?.status!=='finalized') throw Error('missing restored membership');
  const viewers=['p1','p2','spectator:membership'];
  const wire=()=>viewers.map(viewer=>JSON.stringify(room.projectToClientState(viewer)));
  const withLedger=wire();
  for(const publicJson of withLedger) {
    expect(publicJson).not.toContain('openingDeckMembership');
    expect(publicJson).not.toContain('membersByPlayer');
    expect(publicJson).not.toContain(restoredLedger.witness.digest);
  }
  // Compare to legacy absence in exactly the same authenticated state. No new
  // private identity may appear even if the existing owner view recognizes IDs.
  delete room.state.abilityRuntime!.openingDeckMembership;
  expect(wire()).toEqual(withLedger);
  room.state.abilityRuntime!.openingDeckMembership=restoredLedger;
}, 30000);


it('queries only current controlled draw/discard members, including actual opening replacements but not late authentic grants', () => {
  let room = newRoom({ startingServantIds: servants.map((id, i) => i === 2 ? 'servant.shakespeare' : id) });
  finishOpening(room);
  const sourceLedger = membership(room);
  expect(sourceLedger?.status).toBe('finalized');
  if (sourceLedger?.status !== 'finalized') throw Error('missing membership');
  const actor='p3';
  // A bounded later phase fixture; the later grant is made by a real production command.
  room.state.eventPlacements=[];
  room.state.currentSituationModifiers=[];
  delete room.state.currentSituationCardId;
  Object.assign(room.state.round,{activePhase:'action',startingSeat:1,prioritySeat:3});
  initializeActionTurns(room.state);
  for (const p of room.state.players) p.locationId='miyama_town';
  room.state.players.find(p=>p.id===actor)!.mana=12;
  expect(room.dispatchPlayerAction(actor,{type:'skip_normal_move'}).ok).toBe(true);
  const shakespeare=room.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  expect(room.dispatchPlayerAction(actor,{type:'activate_ability',abilityId:'sc-shakespeare-2.role-reversal',cardInstanceId:shakespeare.instanceId}).ok).toBe(true);
  const late=room.state.cards.filter(c=>c.ownerPlayerId===actor&&c.definitionId==='master.kiritsugu.deck.origin-bullet'&&
    !sourceLedger.membersByPlayer[actor]!.includes(c.instanceId));
  expect(late).toHaveLength(2);
  for (const c of late) c.zone='discard'; // Test-only current-zone query boundary.

  const cards=room.state.cards.filter(c=>sourceLedger.membersByPlayer[actor]!.includes(c.instanceId));
  const [discarded, enemyControl, outside, stillHeld]=cards.slice(0,4);
  expect([discarded,enemyControl,outside,stillHeld].every(Boolean)).toBe(true);
  discarded!.zone='discard';
  enemyControl!.zone='deck';enemyControl!.controllerPlayerId='p1';
  outside!.zone='removed_from_game';
  stillHeld!.zone='hand';
  const query=selectableOpeningDeckMembers(room.state,actor);
  expect(query).toContain(discarded!.instanceId);
  expect(query).not.toContain(enemyControl!.instanceId);
  expect(query).not.toContain(outside!.instanceId);
  expect(query).not.toContain(stillHeld!.instanceId);
  for (const c of late) expect(query).not.toContain(c.instanceId);
  expect(query).toEqual(cards.filter(c=>c.ownerPlayerId===actor&&c.controllerPlayerId===actor&&
    (c.zone==='deck'||c.zone==='discard')).map(c=>c.instanceId).sort());
  expect(selectableOpeningDeckMembers(room.state,'no-such-seat')).toEqual([]);
  expect(membership(room)).toEqual(sourceLedger);
  room=restore(room);
  expect(selectableOpeningDeckMembers(room.state,actor)).toEqual(query);
  // Query and validation are read-only.
  expect(membership(room)).toEqual(sourceLedger);
},30000);

it('never arms a signed pre-membership opening or later-round save on restore',()=>{
  let room=newRoom({offlineReplaySnapshots:'none'});
  // Simulate a historical persisted schema (no ledger); no replay snapshots.
  delete room.state.abilityRuntime!.openingDeckMembership;
  room=restore(room);
  expect(membership(room)).toBeUndefined();
  finishOpening(room);
  expect(membership(room)).toBeUndefined();
  expect(selectableOpeningDeckMembers(room.state,'p1')).toEqual([]);
  room=restore(room);
  expect(membership(room)).toBeUndefined();
},30000);

it.each(['missing-witness','bad-digest','missing-seat','all-empty','duplicate','unsorted','absent-instance','late-pending','wrong-pack'] as const)(
  'rejects a signed but structurally inconsistent opening member ledger: %s', mode => {
    const room=newRoom({offlineReplaySnapshots:'none'});
    finishOpening(room);
    const frozen=membership(room);
    if(frozen?.status!=='finalized') throw Error('expected finalized');
    // Raw edits are deliberately invalid fixtures, then signed by the test Session.
    const ledger=frozen as any;
    if(mode==='missing-witness') delete ledger.witness;
    else if(mode==='bad-digest') ledger.witness.digest='0'.repeat(64);
    else if(mode==='missing-seat') delete ledger.membersByPlayer.p1;
    else if(mode==='all-empty') for(const id of Object.keys(ledger.membersByPlayer)) ledger.membersByPlayer[id]=[];
    else if(mode==='duplicate') ledger.membersByPlayer.p2=[...ledger.membersByPlayer.p2,ledger.membersByPlayer.p1[0]].sort();
    else if(mode==='unsorted') ledger.membersByPlayer.p1.reverse();
    else if(mode==='absent-instance') ledger.membersByPlayer.p1=[...ledger.membersByPlayer.p1.slice(1),'unknown-instance'].sort();
    else if(mode==='wrong-pack') ledger.witness.packIdentity.definitionHash='1'.repeat(64);
    else room.state.abilityRuntime!.openingDeckMembership={status:'pending',version:1};
    expect(()=>restore(room)).toThrow(/Invalid MatchSession state container/);
},30000);

it('requires the existing Session HMAC even if an untrusted changed ledger recomputes a valid digest',()=>{
  const room=newRoom({offlineReplaySnapshots:'none'});finishOpening(room);
  const snapshot=JSON.parse(JSON.stringify(room.serializeSession()));
  const ledger=snapshot.state.abilityRuntime.openingDeckMembership;
  const a=ledger.membersByPlayer.p1[0],b=ledger.membersByPlayer.p2[0];
  ledger.membersByPlayer.p1=[b,...ledger.membersByPlayer.p1.slice(1)].sort();
  ledger.membersByPlayer.p2=[a,...ledger.membersByPlayer.p2.slice(1)].sort();
  const {version,roundNumber,openingEventId,gameId,packIdentity}=ledger.witness;
  ledger.witness.digest=sha256Hex(JSON.stringify(['fd.opening-deck-membership.v1',version,roundNumber,openingEventId,gameId,
    [packIdentity.packId,packIdentity.version,packIdentity.definitionHash],
    Object.keys(ledger.membersByPlayer).sort().map(id=>[id,ledger.membersByPlayer[id]])]));
  expect(()=>restoreMatchSession(snapshot,auth)).toThrow(/Invalid or missing deferred runtime state authority/);
},30000);

it('restores a genuine pending replay checkpoint then freezes exactly once again by answering the same opening choices',()=>{
  let room=newRoom();
  const first=room.serializeSession().replaySnapshots[0]!.checkpointId;
  expect(membership(room)?.status).toBe('pending');
  finishOpening(room);
  const finalized=structuredClone(membership(room));
  expect(finalized?.status).toBe('finalized');
  room=restore(room);
  expect(room.restoreToCheckpoint(first)).toBe(true);
  expect(membership(room)?.status).toBe('pending');
  finishOpening(room);
  expect(membership(room)).toEqual(finalized);
},30000);

it('keeps the finalized private ledger through a real reversible action and signed undo checkpoint',()=>{
  let room=newRoom();
  finishOpening(room);
  const frozen=structuredClone(membership(room));
  expect(frozen?.status).toBe('finalized');
  for(let n=0;n<120;n++){
    const r=room.state.abilityRuntime!;
    const id=r.pendingDecision?.controllerId??r.responseWindows[0]?.controllerId??
      room.state.players.find(p=>p.seat===room.state.round.prioritySeat)!.id;
    const actions=room.getPlayerView(id).legalActions;
    if(room.state.round.activePhase==='action'&&!r.pendingDecision&&!r.responseWindows.length&&
        actions.some(a=>a.type==='skip_normal_move')){
      expect(room.dispatchPlayerAction(id,{type:'skip_normal_move'}).ok).toBe(true);
      expect(membership(room)).toEqual(frozen);
      expect(room.getPlayerView(id).legalActions).toContainEqual(expect.objectContaining({type:'undo_last_action',mode:'undo_step'}));
      room=restore(room);
      expect(room.dispatchPlayerAction(id,{type:'undo_last_action'}).ok).toBe(true);
      expect(membership(room)).toEqual(frozen);
      expect(room.getPlayerView(id).legalActions).toContainEqual(expect.objectContaining({type:'skip_normal_move'}));
      return;
    }
    const choice=actions.find(a=>a.type==='choose_target');
    if(choice?.type==='choose_target'){
      expect(room.dispatchPlayerAction(id,{type:'choose_target',decisionId:choice.decisionId,
        selectedIds:choice.candidates.slice(0,choice.min)}).ok).toBe(true);continue;
    }
    const simple=actions.find(a=>a.type==='decline_this_window'||a.type==='deploy_player'||a.type==='complete_empty_regular_play');
    if(simple){expect(room.dispatchPlayerAction(id,simple).ok).toBe(true);continue;}
    expect(room.passPriority(id).ok).toBe(true);
  }
  throw Error('did not reach a reversible real action');
},30000);


it('rejects a premature or later-cursor finalization even when the native opening root was processed',()=>{
  const room=newRoom();
  const r=room.state.abilityRuntime!;
  expect(membership(room)?.status).toBe('pending');
  expect(()=>finalizeOpeningDeckMembership(room.state)).toThrow(/completed native opening/);
  // Deliberately malformed fixtures: remove the pending choice solely to isolate
  // the actual-cursor requirement, never assert these states are playable.
  delete r.pendingDecision;
  r.responseWindows=[];r.hostRequests=[];
  const state=room.state as typeof room.state & {modeState:Record<string,unknown>};
  delete state.modeState.roundOpening;
  expect(()=>finalizeOpeningDeckMembership(state)).toThrow(/completed native opening/);
  state.modeState.roundOpening={nextEvent:0,drawCursor:1};
  expect(()=>finalizeOpeningDeckMembership(state)).toThrow(/completed native opening/);
  expect(membership(room)).toMatchObject({status:'pending'});
});

it('rejects a finalized but otherwise genuine witness attached to a still-unfinished signed opening',()=>{
  const complete=newRoom({offlineReplaySnapshots:'none'});
  finishOpening(complete);
  const ledger=membership(complete);
  if(ledger?.status!=='finalized') throw Error('missing real finalized witness');
  const pending=newRoom({offlineReplaySnapshots:'none'});
  expect(pending.state.abilityRuntime!.pendingDecision).toBeDefined();
  expect(membership(pending)?.status).toBe('pending');
  pending.state.abilityRuntime!.openingDeckMembership=structuredClone(ledger);
  // Valid witness and existing member IDs alone never authorize premature completion.
  expect(validateOpeningDeckMembership(pending.state)).toBe(true);
  expect(validateOpeningDeckMembership(pending.state,true)).toBe(false);
  expect(()=>restore(pending)).toThrow(/Invalid MatchSession state container/);
},30000);
