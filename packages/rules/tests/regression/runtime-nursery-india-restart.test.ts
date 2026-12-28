import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { expect,it } from 'vitest';
import { createPostOpeningSession, humans, referenceSevenServants, referenceSevenMasters, playPair, dispatch } from '../acceptance/seven-roster-test-helpers';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { actionTurnProgress } from '../../src/ability/round-ledgers';
import { hasEffectDefeat } from '../../src/ability/effect-defeat';
import { recordCreationDestructionNobleUse, validCreationDestructionState } from '../../src/ability/event-creation-destruction';
import { restoreMatchSession } from '../../src/match-session';
import { drawLostbeltEvent, LOSTBELT_EVENT_IDS } from '../../src/core/alien-lostbelt-event-pile';

const eventId='event.alien_god.creation_destruction_cycle';
const sourceDefinition='servant.nursery.skill.sc-nursery-1';
const core=sourceDefinition+'.eternal-core';
const defeatReceipt='lostbelt_creation_destruction_defeat_committed';
const location='miyama_town' as const;
const progress={movement:'skipped',regularPlay:'complete'};

function residualFixture(servant='servant.nursery', definition=sourceDefinition, phase:'advance'|'preparation'='advance'){
  const session=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true,
    startingServantIds:[servant,'servant.artoria-alt','servant.achilles','servant.drake',...referenceSevenServants.slice(4)]});
  const state=session.state, [owner,other]=state.players;
  const source=state.cards.find(card=>card.ownerPlayerId===owner!.id&&card.definitionId===definition)!;
  state.round.activePhase='action';state.round.prioritySeat=owner!.seat;
  owner!.mana=20;owner!.locationId=location;
  state.eventPlacements=[];state.currentSituationModifiers=[];
  Object.assign(state.modeState!,{cardPlayForbids:[],closedLocations:[]});
  state.currentSituationCardId='situation.turning_point';delete state.currentSituationColorToken; refreshDerivedCardPlayForbids(state);
  dispatch(session,owner!.id,{type:'skip_normal_move'});
  playPair(session,owner!.id,source.instanceId);
  expect(state.abilityRuntime!.cardState[source.instanceId]).toMatchObject({active:true,faceDown:false,playedRound:1,paidManaOnPlay:state.abilityRuntime!.pack.cards[definition]!.cardFace.cost});
  advanceAbilityPhase(state,phase,2);
  // Bounded R2 event selection; the real dedicated pile exists before the event is revealed.
  state.lostbeltEventPile={version:1,remaining:[eventId,...LOSTBELT_EVENT_IDS.filter(id=>id!==eventId)],drawn:[]};
  state.round.prioritySeat=state.players[0]!.seat;
  state.players[0]!.locationId=location;state.players[1]!.locationId=location;
  for(const p of state.players.slice(2)){p.status='eliminated';delete p.locationId;}
  return {session,ownerId:owner!.id,otherId:other!.id,sourceId:source.instanceId};
}

function revealIndia(session: ReturnType<typeof residualFixture>['session']){
  expect(drawLostbeltEvent(session.state)).toBe(eventId);
  session.state.eventPlacements=[{eventCardId:eventId,locationId:location,visibility:{scope:'public'},battleModifiers:[],ruleInstanceId:'lostbelt-public-fixture'}];
}

function actionEnd(session: ReturnType<typeof residualFixture>['session']){
  const state=session.state,[first,last]=state.players;
  state.round.activePhase='action';state.round.startingSeat=first!.seat;state.round.prioritySeat=last!.seat;
  Object.assign(state.modeState!,{actionTurns:{version:1,round:state.round.roundNumber,byPlayer:{[first!.id]:progress,[last!.id]:progress}}});
  session.advanceToNextDecision();
  expect(state.round.activePhase).toBe('battle');
}

it.each([false,true])('counts only confirmed same-round advance use of the previously played Noble Phantasm (%s)',use=>{
  const {session,ownerId,otherId,sourceId}=residualFixture();
  const state=session.state;
  const command={type:'activate_ability' as const,cardInstanceId:sourceId,abilityId:core};
  expect(session.getPlayerView(ownerId).legalActions).toContainEqual(command);
  expect(session.dispatchPlayerAction(otherId,command).ok).toBe(false);
  expect(state.abilityRuntime!.creationDestructionNobleUsers).toBeUndefined();
  if(use){
    const previous=state.players[0]!.vp;
    dispatch(session,ownerId,command);
    expect(state.players[0]!.vp).toBe(previous+1);
    expect(session.dispatchPlayerAction(ownerId,command).ok).toBe(false);
  }
  revealIndia(session);
  actionEnd(session);
  const restored=restoreMatchSession(session.serializeSession());
  for(const candidate of [state,restored.state]){
    expect(Boolean(hasEffectDefeat(candidate,ownerId))).toBe(!use);
    expect(hasEffectDefeat(candidate,otherId)).toBe(true);
    expect(candidate.abilityRuntime!.creationDestructionNobleUsers??[]).toEqual(use?[ownerId]:[]);
  }
});

it('settles effect-assigned loss through the real Nursery restart, discards only the current attempt ledger and re-evaluates India',()=>{
  const {session,ownerId,otherId,sourceId}=residualFixture();
  revealIndia(session);
  const state=session.state;
  const priorRound=state.round.roundNumber;
  const other=state.players[1]!;
  other.mana=20;state.round.activePhase='action';state.round.prioritySeat=other.seat;
  dispatch(session,otherId,{type:'skip_normal_move'});
  const phantasm=state.cards.find(card=>card.ownerPlayerId===otherId&&card.definitionId==='servant.artoria-alt.skill.sc-artoria-alt-1')!;
  dispatch(session,otherId,{type:'stage_attack_card',cardInstanceId:phantasm.instanceId});
  const supplement=session.getPlayerView(otherId).legalActions.find(action=>action.type==='stage_attack_card'&&action.faceDown)!;
  dispatch(session,otherId,supplement);
  expect(state.abilityRuntime!.creationDestructionNobleUsers).toBeUndefined();
  dispatch(session,otherId,{type:'confirm_staged_attack'});
  expect(state.abilityRuntime!.creationDestructionNobleUsers).toEqual([otherId]);
  actionEnd(session);
  expect(state.modeState!.actionTurns).toEqual({version:1,round:priorRound,byPlayer:{[ownerId]:progress,[otherId]:progress}});
  const old=structuredClone(state.abilityRuntime!.creationDestructionOutcome!);
  expect(old.targetPlayerIds).toEqual([ownerId]);
  expect(state.abilityRuntime!.events.filter(row=>row.type===defeatReceipt)).toHaveLength(1);
  (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(session.state.round).toMatchObject({roundNumber:priorRound,activePhase:'preparation'});
  expect(session.state.modeState!.actionTurns).toEqual({version:1,round:priorRound,byPlayer:{}});
  expect(session.state.cards.find(card=>card.instanceId===sourceId)?.zone).toBe('removed_from_game');
  expect(session.state.abilityRuntime!.events.filter(row=>row.type==='round_restarted_from_preparation')).toHaveLength(1);
  expect(session.state.abilityRuntime!.creationDestructionOutcome).toBeUndefined();
  expect(session.state.abilityRuntime!.creationDestructionNobleUsers).toBeUndefined();
  expect(hasEffectDefeat(session.state,ownerId)).toBe(false);
  expect(session.state.abilityRuntime!.events.filter(row=>row.type===defeatReceipt)).toHaveLength(1);
  const restored=restoreMatchSession(session.serializeSession());
  expect(restored.state.modeState!.actionTurns).toEqual({version:1,round:priorRound,byPlayer:{}});
  for(const id of [ownerId,otherId]) expect(actionTurnProgress(restored.state,id)).toEqual({movement:'pending',regularPlay:'pending'});
  restored.state.abilityRuntime!.creationDestructionOutcome=old;
  expect(validCreationDestructionState(restored.state)).toBe(false);
  expect(()=>restoreMatchSession(restored.serializeSession())).toThrow();
  delete restored.state.abilityRuntime!.creationDestructionOutcome;
  restored.state.players[0]!.locationId='shinto';
  restored.state.players[1]!.locationId=location;
  actionEnd(restored);
  expect(restored.state.abilityRuntime!.creationDestructionOutcome?.targetPlayerIds).toEqual([otherId]);
  expect(restored.state.abilityRuntime!.events.filter(row=>row.type===defeatReceipt)).toHaveLength(2);
  expect(restoreMatchSession(restored.serializeSession()).state.abilityRuntime!.creationDestructionOutcome?.targetPlayerIds).toEqual([otherId]);
});

it('does not introduce a Session action-turn ledger when restarting a ledger-free state',()=>{
  const {session}=residualFixture();
  revealIndia(session);actionEnd(session);
  // The legacy offline engine does not own a Session action-turn ledger.
  delete session.state.modeState!.actionTurns;
  const priorRound=session.state.round.roundNumber;
  (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(session.state.round).toMatchObject({roundNumber:priorRound,activePhase:'preparation'});
  expect(session.state.modeState!.actionTurns).toBeUndefined();
});

it('keeps actual Alien God and Indian Crypter identities exempt even without using a Noble Phantasm',()=>{
  const session=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:['master.u-olga-marie','master.peperoncino',...referenceSevenMasters.slice(0,5)]});
  const state=session.state;
  state.lostbeltEventPile={version:1,remaining:[eventId,...LOSTBELT_EVENT_IDS.filter(id=>id!==eventId)],drawn:[]};
  revealIndia(session);
  for(const p of state.players.slice(0,3)){p.locationId=location;}
  const last=state.players.at(-1)!;
  state.round.activePhase='action';state.round.startingSeat=state.players[0]!.seat;state.round.prioritySeat=last.seat;
  Object.assign(state.modeState!,{actionTurns:{version:1,round:state.round.roundNumber,byPlayer:{[last.id]:progress}}});
  session.advanceToNextDecision();
  expect(state.abilityRuntime!.creationDestructionOutcome?.targetPlayerIds).toEqual([state.players[2]!.id]);
});


it('does not count a pending or rejected Skadi advance Noble Phantasm choice; restored confirmation does',()=>{
  const {session,ownerId,otherId,sourceId}=residualFixture('servant.skadi','servant.skadi.skill.sc-skadi-3');
  const command={type:'activate_ability' as const,cardInstanceId:sourceId,abilityId:'sc-skadi-3.castle-power'};
  expect(session.getPlayerView(ownerId).legalActions).toContainEqual(command);
  dispatch(session,ownerId,command);
  expect(session.state.abilityRuntime!.creationDestructionNobleUsers).toBeUndefined();
  const pending=session.getPlayerView(ownerId).pendingDecision!;
  expect(pending.candidates.length).toBeGreaterThan(0);
  expect(session.dispatchPlayerAction(ownerId,{type:'choose_target',decisionId:pending.id,selectedIds:['forged']}).ok).toBe(false);
  expect(session.state.abilityRuntime!.creationDestructionNobleUsers).toBeUndefined();
  const restored=restoreMatchSession(session.serializeSession());
  dispatch(restored,ownerId,{type:'choose_target',decisionId:pending.id,selectedIds:[pending.candidates[0]!]});
  expect(restored.state.abilityRuntime!.creationDestructionNobleUsers).toEqual([ownerId]);
  revealIndia(restored);actionEnd(restored);
  expect(hasEffectDefeat(restored.state,ownerId)).toBe(false);
  expect(hasEffectDefeat(restored.state,otherId)).toBe(true);
});

it('counts a genuine preparation-phase Molay Noble Phantasm, before India is revealed',()=>{
  const {session,ownerId,otherId,sourceId}=residualFixture('servant.molay','servant.molay.skill.sc-molay-2','preparation');
  const command={type:'activate_ability' as const,cardInstanceId:sourceId,abilityId:'sc-molay-2.preparation'};
  expect(session.getPlayerView(ownerId).legalActions).toContainEqual(command);
  dispatch(session,ownerId,command);
  expect(session.state.abilityRuntime!.creationDestructionNobleUsers).toEqual([ownerId]);
  expect(restoreMatchSession(session.serializeSession()).state.abilityRuntime!.creationDestructionNobleUsers).toEqual([ownerId]);
  revealIndia(session);actionEnd(session);
  expect(hasEffectDefeat(session.state,ownerId)).toBe(false);
  expect(hasEffectDefeat(session.state,otherId)).toBe(true);
});

it('does not record non-Noble-Phantasm use or a later combat use retroactively',()=>{
  const {session,ownerId,otherId}=residualFixture();
  const state=session.state;
  recordCreationDestructionNobleUse(state,ownerId,['魔术']);
  expect(state.abilityRuntime!.creationDestructionNobleUsers).toBeUndefined();
  revealIndia(session);actionEnd(session);
  const before=structuredClone(state.abilityRuntime!.creationDestructionOutcome);
  recordCreationDestructionNobleUse(state,ownerId,['宝具']);
  expect(state.abilityRuntime!.creationDestructionNobleUsers).toBeUndefined();
  expect(state.abilityRuntime!.creationDestructionOutcome).toEqual(before);
  expect(hasEffectDefeat(state,otherId)).toBe(true);
  // Also reject the shared writer if an action-end caller is re-entered after commitment.
  state.round.activePhase='action';
  recordCreationDestructionNobleUse(state,ownerId,['宝具']);
  expect(state.abilityRuntime!.creationDestructionNobleUsers).toBeUndefined();
});
it.each([false,true])('only confirmed face-up Leonidas Noble Phantasm avoids India; later paid activation cannot change the defeat (%s)',faceDown=>{
  const session=createPostOpeningSession({seed:31,humanPlayerIds:humans,preserveRosterOrder:true,
    startingMasterIds:['master.kayneth','master.u-olga-marie',...referenceSevenMasters.filter(id=>id!=='master.kayneth').slice(0,5)],
    startingServantIds:['servant.leonidas',...referenceSevenServants.slice(1)]});
  const state=session.state,[owner,alien]=state.players;
  const attack=state.cards.find(c=>c.ownerPlayerId===owner!.id&&c.definitionId==='servant.leonidas.skill.sc-leonidas-2')!;
  const activation=state.cards.find(c=>c.ownerPlayerId===owner!.id&&c.definitionId==='servant.leonidas.skill.sc-leonidas-3')!;
  state.lostbeltEventPile={version:1,remaining:[eventId,...LOSTBELT_EVENT_IDS.filter(id=>id!==eventId)],drawn:[]};
  revealIndia(session);
  state.currentSituationModifiers=[];
  state.round.activePhase='action';state.round.prioritySeat=owner!.seat;
  owner!.locationId=alien!.locationId=location;owner!.mana=20;
  for(const p of state.players.slice(2)){p.status='eliminated';delete p.locationId;}
  Object.assign(state.modeState!,{cardPlayForbids:[],closedLocations:[]});
  dispatch(session,owner!.id,{type:'skip_normal_move'});
  if(faceDown){
    dispatch(session,owner!.id,{type:'stage_attack_card',cardInstanceId:activation.instanceId});
    const dark={type:'stage_attack_card' as const,cardInstanceId:attack.instanceId,faceDown:true};
    expect(session.getPlayerView(owner!.id).legalActions).toContainEqual(dark);
    dispatch(session,owner!.id,dark);
  }else{
    dispatch(session,owner!.id,{type:'stage_attack_card',cardInstanceId:attack.instanceId});
    const supplement=session.getPlayerView(owner!.id).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown)!;
    dispatch(session,owner!.id,supplement);
  }
  expect(state.abilityRuntime!.creationDestructionNobleUsers).toBeUndefined();
  dispatch(session,owner!.id,{type:'confirm_staged_attack'});
  expect(state.abilityRuntime!.cardState[attack.instanceId]).toMatchObject({active:!faceDown,faceDown,paidManaOnPlay:faceDown?0:2});
  expect(state.abilityRuntime!.creationDestructionNobleUsers??[]).toEqual(faceDown?[]:[owner!.id]);
  const resumed=restoreMatchSession(session.serializeSession());
  actionEnd(resumed);
  expect(hasEffectDefeat(resumed.state,owner!.id)).toBe(faceDown);
  expect(hasEffectDefeat(resumed.state,alien!.id)).toBe(false);
  if(!faceDown)return;
  const committed=structuredClone(resumed.state.abilityRuntime!.creationDestructionOutcome);
  const battle=restoreMatchSession(resumed.serializeSession());
  battle.state.round.prioritySeat=battle.state.players[0]!.seat;
  const command={type:'activate_ability' as const,cardInstanceId:activation.instanceId,abilityId:'servant.leonidas.skill.sc-leonidas-3.activate-3x'};
  const player=battle.state.players[0]!;
  player.mana=5;
  const before=structuredClone(battle.state);
  expect(battle.dispatchPlayerAction(owner!.id,command).ok).toBe(false);
  expect(battle.state).toEqual(before);
  player.mana=20;
  expect(battle.getPlayerView(owner!.id).legalActions).toContainEqual(command);
  dispatch(battle,owner!.id,command);
  const pending=battle.getPlayerView(owner!.id).pendingDecision!;
  expect(pending.candidates).toEqual([attack.instanceId]);
  expect(battle.state.abilityRuntime!.creationDestructionNobleUsers).toBeUndefined();
  const mid=restoreMatchSession(battle.serializeSession());
  const mana=mid.state.players[0]!.mana;
  dispatch(mid,owner!.id,{type:'choose_target',decisionId:pending.id,selectedIds:[attack.instanceId]});
  expect(mid.state.players[0]!.mana).toBe(mana-6);
  expect(mid.state.abilityRuntime!.cardState[attack.instanceId]).toMatchObject({active:true,faceDown:false});
  expect(mid.state.abilityRuntime!.creationDestructionNobleUsers).toBeUndefined();
  expect(mid.state.abilityRuntime!.creationDestructionOutcome).toEqual(committed);
  const final=restoreMatchSession(mid.serializeSession());
  expect(hasEffectDefeat(final.state,owner!.id)).toBe(true);
  expect(final.state.abilityRuntime!.creationDestructionOutcome).toEqual(committed);
  expect(final.state.abilityRuntime!.events.filter(e=>e.type==='facedown_attack_activated_in_combat'&&e.cardInstanceId===attack.instanceId)).toHaveLength(1);
});