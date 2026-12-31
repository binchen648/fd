import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, initializeActionTurns, skillCurrentlyFaceUp } from '../../src/ability/interpreter';
import { CHLOE, CHLOE_S1, CHLOE_S2, CHLOE_S3, CHLOE_UBW_ABILITY, CHLOE_PASSIVE_PLAY_ABILITY, CHLOE_CRANE_WING_ABILITY, CHLOE_PROJECTION_ABILITY, hasChloeProjectionMagicActive } from '../../src/ability/chloe-abilities';
import { isHistoricalAmakusaCopiedSource } from '../../src/ability/amakusa-linked-copy';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { finishOpening, humans, dispatch, playPair, activate, choose } from '../acceptance/seven-roster-test-helpers';
import { clean } from './roche-draw-test-helpers';
import { targetNativeLateServant } from '../acceptance/late-servant-seed';
import { exactBookReplacementEvents } from '../../src/ability/attack-entry-facts';
import { isNativeChloeS2Source } from '../../src/ability/chloe-abilities';

type Session = ReturnType<typeof createMatchSession>;
function action(room: Session, actor: string, round: number) {
  const state = room.state;
  advanceAbilityPhase(state, 'action', round);
  state.round.prioritySeat = state.players.find(p => p.id === actor)!.seat;
  state.eventPlacements = [];
  state.currentSituationModifiers = [];
  delete state.currentSituationCardId;
  delete state.currentSituationColorToken;
  Object.assign(state.modeState!, { cardPlayForbids: [], closedLocations: [] });
  delete state.modeState?.actionTurns;
  for (const p of state.players) {
    p.locationId = p.id === actor ? 'shinto' : 'magic_workshop';
    p.mana = 16;
  }
  refreshDerivedCardPlayForbids(state);
  initializeActionTurns(state);
  dispatch(room, actor, { type: 'skip_normal_move' });
}

it('Amakusa can actually activate the full-text copy of Projection Magic from a revealed Chloe', () => {
  const room = createMatchSession({
    seed: 17, preserveRosterOrder: true, randomizeInitialSeats: false, humanPlayerIds: humans,
    startingMasterIds: ['master.amakusa','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
    startingServantIds: ['servant.achilles','servant.chloe','servant.artoriac','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea'],
  });
  finishOpening(room); clean(room);
  const state = room.state;
  expect(state.abilityRuntime!.structuredPlayerFlagsByPlayer?.p2?.['amakusa.memberSeat']).toBe(1);
  action(room, 'p2', 1);
  playPair(room, 'p2', 'p2-' + CHLOE_S1); clean(room);
  const original = state.cards.find(c => c.instanceId === 'p2-' + CHLOE_S2)!;
  expect(original.zone).toBe('skill');
  expect(skillCurrentlyFaceUp(state, original)).toBe(true);
  action(room, 'p1', 2);
  const leader = 'p1-master.amakusa.skill.s1a';
  activate(room, 'p1', leader, 'amakusa.s1a.copy');
  expect(state.abilityRuntime!.pendingDecision?.candidates).toContain(original.instanceId);
  choose(room, 'p1', [original.instanceId]);
  const copy = state.cards.find(c => c.definitionId === CHLOE_S2 && c.generatedBy === leader)!;
  expect(copy).toBeDefined();
  playPair(room, 'p1', copy.instanceId); clean(room);
  expect(isHistoricalAmakusaCopiedSource(state,'p1',copy.instanceId,CHLOE_S2,2,state.abilityRuntime!.events.length)).toBe(true);
  // The actual copied and already active physical skill is still an action
  // ability. A bounded phase fixture must not turn unpreventability into a
  // cross-phase permission.
  state.round.activePhase='battle';
  expect(room.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.cardInstanceId===copy.instanceId&&a.abilityId===CHLOE_PROJECTION_ABILITY)).toBe(false);
  const denied=room.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:copy.instanceId,abilityId:CHLOE_PROJECTION_ABILITY});
  expect(denied.ok).toBe(false);
  expect(hasChloeProjectionMagicActive(state,'p1')).toBe(false);
  state.round.activePhase='action';
  activate(room, 'p1', copy.instanceId, CHLOE_PROJECTION_ABILITY);
  expect(hasChloeProjectionMagicActive(state, 'p1')).toBe(true);
  expect(hasChloeProjectionMagicActive(state, 'p2')).toBe(false);
});

const authority = { persistenceSecret: 'chloe-native-source-test', persistenceScope: 'chloe-native-source-test' };
function bookAction(room: Session, round: number) {
  const s = room.state;
  advanceAbilityPhase(s, 'action', round);
  Object.assign(s.round, {prioritySeat: 1, startingSeat: 1});
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [] });
  s.currentSituationCardId = 'situation.turning_point';
  delete s.currentSituationColorToken;
  refreshDerivedCardPlayForbids(s);
  for (const p of s.players) {p.vp = p.id==='p2'?35:13; p.locationId='magic_workshop';}
  s.players[0]!.locationId='miyama_town';
  s.players[0]!.mana=20;
  if(round===7)s.players[0]!.commandSpells=1;
  initializeActionTurns(s);
}
function settleBook(room: Session) {
  const s=room.state;
  Object.assign(s.round,{activePhase:'battle',startingSeat:1,prioritySeat:7});
  for(const p of s.players)p.locationId='magic_workshop';
  expect(room.passPriority('p7').ok).toBe(true);
  expect(room.state.round.activePhase).toBe('round_end');
}
let bookSnapshot: ReturnType<Session['serializeSession']> | undefined;
function realBookRoom(){
  if (bookSnapshot) return restoreMatchSession(bookSnapshot,authority);
  const initial = targetNativeLateServant(CHLOE,77,seed=>{
    const selected=createMatchSession({...authority,seed,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
      startingMasterIds:['master.shinji','master.sakura','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
    finishOpening(selected);bookAction(selected,7);
    dispatch(selected,'p1',{type:'activate_ability',cardInstanceId:'p1-master.shinji.command-spell',abilityId:'command-spell.gain-mana'});
    return selected;
  },settleBook);
  bookSnapshot=initial.serializeSession();
  return restoreMatchSession(bookSnapshot,authority);
}
it('real last-seal Book replacement can play and activate actual Chloe Projection Magic after signed restore',()=>{
  let room=realBookRoom();
  expect(room.state.players[0]!.servantCardId).toBe(CHLOE);
  const source=room.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===CHLOE_S2)!;
  expect(source.instanceId).toMatch(/^servant-replace-skill-[1-9][0-9]*$/);
  room=restoreMatchSession(room.serializeSession(),authority);
  expect(exactBookReplacementEvents(room.state,'p1').some(e=>e.details?.servantDefinitionId===CHLOE)).toBe(true);
  bookAction(room,8);dispatch(room,'p1',{type:'skip_normal_move'});
  playPair(room,'p1',source.instanceId);clean(room);
  activate(room,'p1',source.instanceId,CHLOE_PROJECTION_ABILITY);
  expect(hasChloeProjectionMagicActive(room.state,'p1')).toBe(true);
  const bad=structuredClone(room.state);
  const proof=exactBookReplacementEvents(bad,'p1').find(e=>e.details?.servantDefinitionId===CHLOE)!;
  proof.details!.skillInstances='[]';
  expect(isNativeChloeS2Source(bad,source.instanceId,'p1',CHLOE_PROJECTION_ABILITY)).toBe(false);
});
it('Book physical UBW can activate and settle its actual matching-card decision',()=>{
  let room=realBookRoom(), s=room.state;
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===CHLOE_S1)!;
  room=restoreMatchSession(room.serializeSession(),authority);s=room.state;
  bookAction(room,8);dispatch(room,'p1',{type:'skip_normal_move'});
  const basic=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&c.definitionId==='card.cardb1')
    ??s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck'&&c.definitionId==='card.cardb1')!;
  // Bounded hand fixture, not a generated source or fabricated activation.
  basic.zone='hand';
  dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:source.instanceId,faceDown:false});
  dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:basic.instanceId,faceDown:false});
  dispatch(room,'p1',{type:'confirm_staged_attack'});clean(room);
  activate(room,'p1',source.instanceId,CHLOE_UBW_ABILITY);
  expect(s.abilityRuntime!.pendingDecision?.candidates).toContain(basic.instanceId);choose(room,'p1',[basic.instanceId]);
  expect(s.abilityRuntime!.pendingDecision?.target.id).toBe('chloe-ubw-play');
  room=restoreMatchSession(room.serializeSession(),authority);
  choose(room,'p1',[]);
  expect(room.state.abilityRuntime!.cardState[source.instanceId]?.active).toBe(false);
});

it('Book physical Kanshou and Bakuya supports its action ability and actual Crane Wing delayed return',()=>{
  let room=realBookRoom(), s=room.state;
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===CHLOE_S3)!;
  room=restoreMatchSession(room.serializeSession(),authority);s=room.state;
  bookAction(room,8);dispatch(room,'p1',{type:'skip_normal_move'});
  playPair(room,'p1',source.instanceId);clean(room);
  activate(room,'p1',source.instanceId,CHLOE_PASSIVE_PLAY_ABILITY);
  const target=s.abilityRuntime!.pendingDecision!.candidates.find(id=>id!==source.instanceId)!;
  expect(target).toBeDefined();choose(room,'p1',[target]);clean(room);
  advanceAbilityPhase(s,'battle',8);s.round.prioritySeat=1;
  activate(room,'p1',source.instanceId,CHLOE_CRANE_WING_ABILITY);
  expect(s.abilityRuntime!.cardState[source.instanceId]?.active).toBe(false);
  room=restoreMatchSession(room.serializeSession(),authority);
  (room as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
  const mana=room.state.players[0]!.mana;
  advanceAbilityPhase(room.state,'round_start',9);
  expect(room.state.cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe('attack_area');
  expect(room.state.abilityRuntime!.cardState[source.instanceId]?.active).toBe(true);
  expect(room.state.players[0]!.mana).toBe(mana);
});