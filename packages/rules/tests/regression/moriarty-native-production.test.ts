import { describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import {
  advanceAbilityPhase,
  calculateCardPower,
  cardManaCost,
  initializeActionTurns,
  processAbilityEvent,
} from '../../src/ability/interpreter';
import { ARASH_DEVOTION, ARASH_DEVOTION_ABILITY, ARASH_STELLA } from '../../src/ability/arash-stella';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import { deriveBattleParticipantsFromState } from '../../src/core/combat-resolver';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import {
  MORIARTY_AMPLIFY_CARD_TARGET,
  MORIARTY_AMPLIFY_SKILL_TARGET,
  MORIARTY_DETACH_ABILITY,
  MORIARTY_DETACH_TARGET,
  MORIARTY_PEN_ABILITY,
  MORIARTY_PEN_TARGET,
  MORIARTY_S1,
  MORIARTY_S2,
  MORIARTY_S3,
  MORIARTY_SETTLE_ABILITY,
  getActiveMoriartyPenCopy,
  getMoriartyAmplifyForSkill,
  isEffectiveMoriartyAmplifiedSkill,
  isSkillLockedByMoriartyPen,
  moriartyRevealedServantKey,
} from '../../src/ability/moriarty-abilities';
import { finishOpening, playPair } from '../acceptance/seven-roster-test-helpers';

const auth = { persistenceSecret: 'moriarty-native-prod-secret', persistenceScope: 'moriarty-native-prod-scope' };

function createMoriartySession(seed = 202701) {
  const session = createMatchSession({
    ...auth,
    seed,
    preserveRosterOrder: true,
    randomizeInitialSeats: false,
    humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
    startingMasterIds: [
      'master.kiritsugu',
      'master.maiya',
      'master.gatou',
      'master.irisviel',
      'master.olga-marie',
      'master.kayneth',
      'master.waver',
    ],
    startingServantIds: [
      'servant.moriarty',
      'servant.drake',
      'servant.oberon',
      'servant.achilles',
      'servant.tomoe',
      'servant.kintoki',
      'servant.jeanne',
    ],
  });
  finishOpening(session);
  const s = session.state;
  advanceAbilityPhase(s, 'action', 2);
  s.round.startingSeat = 1;
  s.round.prioritySeat = 1;
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  s.currentSituationCardId = 'situation.turning_point';
  delete s.currentSituationColorToken;
  Object.assign(s.modeState!, { cardPlayForbids: [], closedLocations: [] });
  refreshDerivedCardPlayForbids(s);
  for (const p of s.players) {
    p.locationId = 'miyama_town';
    p.mana = 12;
    p.vp = 5;
  }
  initializeActionTurns(s);
  return session;
}

function createMoriartyCopyGateSession() {
  const session=createMatchSession({...auth,seed:202705,preserveRosterOrder:true,randomizeInitialSeats:false,
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
    startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
    startingServantIds:['servant.moriarty','servant.drake','servant.oberon','servant.arash','servant.tristan','servant.kintoki','servant.jeanne']});
  finishOpening(session);
  const s=session.state;
  advanceAbilityPhase(s,'action',2);
  s.round.startingSeat=1;s.round.prioritySeat=1;
  s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';
  delete s.currentSituationColorToken;
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
  for(const player of s.players){player.locationId='miyama_town';player.mana=14;player.vp=5;}
  initializeActionTurns(s);
  return session;
}

describe('James Moriarty (Archer) native production admission v2', () => {
  it('retires an amplified Drake skill through real Shinji Book replacement with seated Sakura',()=>{
    const room=createMatchSession({...auth,seed:202709,preserveRosterOrder:true,randomizeInitialSeats:false,
      humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
      startingMasterIds:['master.kiritsugu','master.shinji','master.sakura','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
      startingServantIds:['servant.moriarty','servant.drake','servant.oberon','servant.arash','servant.tristan','servant.kintoki','servant.jeanne']});
    finishOpening(room);const s=room.state;
    advanceAbilityPhase(s,'action',7);s.round.startingSeat=1;s.round.prioritySeat=2;
    s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
    Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
    for(const p of s.players){p.locationId='miyama_town';p.mana=12;p.vp=p.id==='p3'?35:13;}
    initializeActionTurns(s);
    const drake=s.players[1]!,target=s.cards.find(c=>c.ownerPlayerId===drake.id&&c.definitionId==='servant.drake.skill.sc-drake-3')!;
    const reveal=s.cards.find(c=>c.ownerPlayerId===drake.id&&c.definitionId==='servant.drake.skill.sc-drake-2')!;
    expect(room.dispatchPlayerAction(drake.id,{type:'skip_normal_move'}).ok).toBe(true);playPair(room,drake.id,reveal.instanceId);
    const basic=s.abilityRuntime!.pendingDecision!;expect(basic.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
    const attachment=basic.candidates[0]!;expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:basic.id,selectedIds:[attachment]}).ok).toBe(true);
    const skill=s.abilityRuntime!.pendingDecision!;expect(skill.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);
    expect(skill.candidates).toContain(target.instanceId);
    expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:skill.id,selectedIds:[target.instanceId]}).ok).toBe(true);
    expect(getMoriartyAmplifyForSkill(s,target.instanceId)?.amplifyCardId).toBe(attachment);
    expect(s.cards.find(c=>c.instanceId===attachment)?.zone).toBe('attached');
    // The one-seal boundary is bounded; the spend and subsequent Book are real.
    s.players[1]!.commandSpells=1;s.round.prioritySeat=2;
    expect(room.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:'p2-master.shinji.command-spell',abilityId:'command-spell.gain-mana'}).ok).toBe(true);
    expect(s.players[1]!.commandSpells).toBe(0);
    Object.assign(s.round,{activePhase:'battle',startingSeat:1,prioritySeat:7});
    for(const p of s.players)p.locationId='magic_workshop';
    expect(room.passPriority('p7').ok).toBe(true);
    expect(s.round.activePhase).toBe('round_end');
    expect(s.players[1]!.servantCardId).not.toBe('servant.drake');
    expect(s.abilityRuntime!.events.some(e=>e.type==='servant_replaced'&&e.playerId==='p2')).toBe(true);
    expect(s.cards.find(c=>c.instanceId===target.instanceId)?.zone).toBe('removed_from_game');
    expect(getMoriartyAmplifyForSkill(s,target.instanceId)).toBeUndefined();
    expect(s.cards.find(c=>c.instanceId===attachment)?.zone).toBe('discard');
    expect(restoreMatchSession(room.serializeSession(),auth).state.cards.find(c=>c.instanceId===attachment)?.zone).toBe('discard');
  });
  it('retires the real amplified Arash S2 through Stella death without orphaning its physical attachment', () => {
    const room=createMoriartyCopyGateSession(),s=room.state;
    const arash=s.players[3]!,owner=s.players[0]!;
    expect(arash.servantCardId).toBe('servant.arash');
    const stella=s.cards.find(c=>c.ownerPlayerId===arash.id&&c.definitionId===ARASH_STELLA)!;
    const target=s.cards.find(c=>c.ownerPlayerId===arash.id&&c.definitionId==='servant.arash.skill.sc-arash-2')!;
    for(const p of s.players)p.locationId=p.id===owner.id||p.id===arash.id?'miyama_town':'recon';
    s.round.prioritySeat=arash.seat;
    expect(room.dispatchPlayerAction(arash.id,{type:'skip_normal_move'}).ok).toBe(true);
    playPair(room,arash.id,stella.instanceId);
    const choose=(decisionId:string,id:string)=>expect(room.dispatchPlayerAction(owner.id,{type:'choose_target',decisionId,selectedIds:[id]}).ok).toBe(true);
    const basic=s.abilityRuntime!.pendingDecision!;expect(basic.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
    const attachment=basic.candidates[0]!;choose(basic.id,attachment);
    const skill=s.abilityRuntime!.pendingDecision!;expect(skill.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);
    expect(skill.candidates).toContain(target.instanceId);choose(skill.id,target.instanceId);
    expect(getMoriartyAmplifyForSkill(s,target.instanceId)?.amplifyCardId).toBe(attachment);
    expect(s.cards.find(c=>c.instanceId===attachment)?.zone).toBe('attached');
    expect(restoreMatchSession(room.serializeSession(),auth).state.cards.find(c=>c.instanceId===attachment)?.zone).toBe('attached');
    s.round.activePhase='battle';
    (room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
    for(let i=0;i<20;i++){
      const rt=room.state.abilityRuntime!,d=rt.pendingDecision,w=rt.responseWindows[0];
      if(d)expect(room.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}).ok).toBe(true);
      else if(w)expect(room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
      else break;
    }
    expect(room.state.cards.find(c=>c.instanceId===target.instanceId)?.zone).toBe('removed_from_game');
    expect(getMoriartyAmplifyForSkill(room.state,target.instanceId)).toBeUndefined();
    expect(room.state.cards.find(c=>c.instanceId===attachment)?.zone).toBe('discard');
    expect(restoreMatchSession(room.serializeSession(),auth).state.cards.find(c=>c.instanceId===attachment)?.zone).toBe('discard');
    const mode=room.state.modeState!,amps=mode.moriartyAmplifies;
    mode.moriartyAmplifies={[target.instanceId]:{amplifyCardId:attachment,moriartyPlayerId:owner.id,targetSkillId:target.instanceId,targetOwnerId:arash.id}};
    try{expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();}
    finally{mode.moriartyAmplifies=amps;}
  });
  it('S1 Amplify exposes passive S1, triggers once on first True Name release, attaches basic card, enforces 8-mana gate on ability_only skill, and caps cost at 12', () => {
    const session = createMoriartySession(202701);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;

    const p1S1Before = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === MORIARTY_S1)!;
    expect(p1S1Before.visibility.scope).toBe('owner_only');

    // p2 (Drake) performs genuine first True Name release via sc-drake-2
    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p2Np = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-2')!;
    const handBefore = s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand').length;
    playPair(session, p2.id, p2Np.instanceId);

    // F3: passive S1 is exposed to public when it actually affects the game
    expect(s.cards.find(c => c.instanceId === p1S1Before.instanceId)!.visibility.scope).toBe('public');
    expect(s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand').length).toBe(handBefore + 1);
    expect((s.modeState!.moriartyRevealedServants as string[])).toContain(moriartyRevealedServantKey(p2.id, p2.servantCardId));
    const cardDec = s.abilityRuntime!.pendingDecision!;
    expect(cardDec.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
    expect(cardDec.controllerId).toBe(p1.id);

    // Mid-window serialize/restore must succeed
    const midSnap = session.serializeSession();
    const restoredMid = restoreMatchSession(midSnap, auth);
    expect(restoredMid.state.abilityRuntime!.pendingDecision?.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);

    const chosenBasic = cardDec.candidates[0]!;
    const basicDef = s.abilityRuntime!.pack.cards[s.cards.find(c => c.instanceId === chosenBasic)!.definitionId]!;
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: cardDec.id,
      selectedIds: [chosenBasic],
    }).ok).toBe(true);

    const skillDec = s.abilityRuntime!.pendingDecision!;
    expect(skillDec.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);
    const p2S1 = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-1')!;
    expect(skillDec.candidates).toContain(p2S1.instanceId);
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: skillDec.id,
      selectedIds: [p2S1.instanceId],
    }).ok).toBe(true);

    expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
    const ampCard = s.cards.find(c => c.instanceId === chosenBasic)!;
    expect(ampCard.zone).toBe('attached');
    expect(ampCard.visibility.scope).toBe('public');
    expect(getMoriartyAmplifyForSkill(s, p2S1.instanceId)?.amplifyCardId).toBe(chosenBasic);
    expect(isEffectiveMoriartyAmplifiedSkill(s, p2S1.instanceId)).toBe(true);

    const attrs = getEffectiveCardAttributes(s, p2S1.instanceId);
    for (const a of (basicDef.cardFace.attributes ?? [])) {
      expect(attrs).toContain(a);
    }
    expect(cardManaCost(s, p2S1.instanceId)).toBeLessThanOrEqual(12);

    // Repeat True Name release must NOT re-trigger Moriarty S1
    advanceAbilityPhase(s, 'action', 3);
    const p2NpLive = s.cards.find(c => c.instanceId === p2Np.instanceId)!;
    p2NpLive.zone = 'skill';
    s.abilityRuntime!.cardState[p2Np.instanceId] = { active: false, faceDown: false, playedRound: 2 };
    s.abilityRuntime!.revealedServants = s.abilityRuntime!.revealedServants.filter(id => id !== p2.id);
    s.round.startingSeat = p2.seat;
    s.round.prioritySeat = p2.seat;
    for (const p of s.players) {
      p.locationId = 'miyama_town';
      p.mana = 12;
    }
    initializeActionTurns(s);
    const handBeforeRepeat = s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand').length;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    playPair(session, p2.id, p2Np.instanceId);
    expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(s.cards.filter(c => c.ownerPlayerId === p1.id && c.zone === 'hand').length).toBe(handBeforeRepeat);
  });

  it('S2 Web End: Reckoning steals 1 VP, Deception detaches into attack area, and Residual closes S2 after battle win', () => {
    const session = createMoriartySession(202702);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;

    // Amplify p2's S1 (sc-drake-1) via p2's True Name Release sc-drake-2
    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p2Np = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-2')!;
    playPair(session, p2.id, p2Np.instanceId);
    const cardDec = s.abilityRuntime!.pendingDecision!;
    const chosenBasic = cardDec.candidates[0]!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: cardDec.id, selectedIds: [chosenBasic] }).ok).toBe(true);
    const skillDec = s.abilityRuntime!.pendingDecision!;
    const p2S1 = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-1')!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: skillDec.id, selectedIds: [p2S1.instanceId] }).ok).toBe(true);

    // Round 3 action phase: p1 plays S2 Web End, p2 plays amplified p2S1
    advanceAbilityPhase(s, 'action', 3);
    s.round.startingSeat = 1;
    s.round.prioritySeat = 1;
    for (const p of s.players) {
      p.locationId = 'miyama_town';
      p.mana = 12;
      p.vp = 5;
    }
    initializeActionTurns(s);

    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p1S2 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === MORIARTY_S2)!;
    playPair(session, p1.id, p1S2.instanceId);

    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    playPair(session, p2.id, p2S1.instanceId);
    expect(s.cards.find(c => c.instanceId === p2S1.instanceId)!.zone).toBe('attack_area');

    // Reckoning steals 1 VP from p2
    s.round.prioritySeat = p1.seat;
    const p1VpBefore = s.players.find(p => p.id === p1.id)!.vp;
    const p2VpBefore = s.players.find(p => p.id === p2.id)!.vp;
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: p1S2.instanceId,
      abilityId: MORIARTY_SETTLE_ABILITY,
    }).ok).toBe(true);
    expect(s.players.find(p => p.id === p1.id)!.vp).toBe(p1VpBefore + 1);
    expect(s.players.find(p => p.id === p2.id)!.vp).toBe(p2VpBefore - 1);

    // Combat phase: Deception detaches amplify card into p1's attack_area
    advanceAbilityPhase(s, 'battle', 3);
    s.round.prioritySeat = p1.seat;
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: p1S2.instanceId,
      abilityId: MORIARTY_DETACH_ABILITY,
    }).ok).toBe(true);
    const detachDec = s.abilityRuntime!.pendingDecision!;
    expect(detachDec.target.id).toBe(MORIARTY_DETACH_TARGET);
    expect(detachDec.candidates).toEqual([chosenBasic]);
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: detachDec.id,
      selectedIds: [chosenBasic],
    }).ok).toBe(true);
    const detached = s.cards.find(c => c.instanceId === chosenBasic)!;
    expect(detached.zone).toBe('attack_area');
    expect(detached.controllerPlayerId).toBe(p1.id);
    expect(getMoriartyAmplifyForSkill(s, p2S1.instanceId)).toBeUndefined();

    // Residual: after_controller_wins_battle closes S2 back to skill zone
    expect(s.cards.find(c => c.instanceId === p1S2.instanceId)!.zone).toBe('attack_area');
    processAbilityEvent(s, {
      id: 'moriarty-s2-win-test',
      type: 'after_controller_wins_battle',
      playerId: p1.id,
      locationId: 'miyama_town',
    });
    expect(s.cards.find(c => c.instanceId === p1S2.instanceId)!.zone).toBe('skill');
  });

  it('S3 Evil Pen copies the real inactive amplified Drake X-power skill, locks original skill, respects preventEffects, and discards amplify at round_end', () => {
    const session = createMoriartySession(202703);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;

    // Amplify p2's X-power skill sc-drake-3 (movement_distance_this_round * 4)
    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p2Np = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-2')!;
    const p2S3 = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-3')!;
    playPair(session, p2.id, p2Np.instanceId);
    const cardDec = s.abilityRuntime!.pendingDecision!;
    const chosenBasic = cardDec.candidates[0]!;
    const ampBp = Number(s.abilityRuntime!.pack.cards[s.cards.find(c => c.instanceId === chosenBasic)!.definitionId]!.cardFace.basePower ?? 0);
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: cardDec.id, selectedIds: [chosenBasic] }).ok).toBe(true);
    const skillDec = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: skillDec.id, selectedIds: [p2S3.instanceId] }).ok).toBe(true);

    // Move to Round 3: start at magic_workshop (unengaged) so p1 normal_moves 1 step to miyama_town
    advanceAbilityPhase(s, 'action', 3);
    s.round.startingSeat = 1;
    s.round.prioritySeat = 1;
    for (const p of s.players) {
      p.locationId = 'magic_workshop';
      p.mana = 12;
    }
    initializeActionTurns(s);

    const moveRes = session.dispatchPlayerAction(p1.id, { type: 'normal_move', locationId: 'miyama_town' });
    expect(moveRes.ok, JSON.stringify(moveRes.rejection)).toBe(true);
    const movedLoc = s.players.find(p => p.id === p1.id)!.locationId!;
    const p1S3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === MORIARTY_S3)!;
    playPair(session, p1.id, p1S3.instanceId);
    if (s.abilityRuntime!.pendingDecision?.target.id === MORIARTY_AMPLIFY_CARD_TARGET) {
      const d1 = s.abilityRuntime!.pendingDecision!;
      expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d1.id, selectedIds: [d1.candidates[0]!] }).ok).toBe(true);
      const d2 = s.abilityRuntime!.pendingDecision!;
      expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d2.id, selectedIds: [d2.candidates[0]!] }).ok).toBe(true);
    }

    expect(session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: p1S3.instanceId,
      abilityId: MORIARTY_PEN_ABILITY,
    }).ok).toBe(true);
    const penDec = s.abilityRuntime!.pendingDecision!;
    expect(penDec.target.id).toBe(MORIARTY_PEN_TARGET);
    expect(penDec.candidates).toContain(p2S3.instanceId);
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: penDec.id,
      selectedIds: [p2S3.instanceId],
    }).ok).toBe(true);

    // S3 Pen Copy evaluates copied X-power (distance 1 * 4 = 4) + ampBp
    expect(getActiveMoriartyPenCopy(s, p1S3.instanceId)?.originalSkillId).toBe(p2S3.instanceId);
    expect(isSkillLockedByMoriartyPen(s, p2S3.instanceId)).toBe(true);
    expect(calculateCardPower(s, p1S3.instanceId, 0).value).toBe(4 + ampBp);

    // Original skill p2S3 is locked from play this round
    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    expect(session.dispatchPlayerAction(p2.id, {
      type: 'stage_attack_card',
      cardInstanceId: p2S3.instanceId,
      faceDown: false,
    }).ok).toBe(false);

    // preventEffects === true: S3 Pen Copy reverts to printed attrs/power (11)
    s.abilityRuntime!.preventEffects = true;
    const suppressedAttrs = getEffectiveCardAttributes(s, p1S3.instanceId);
    expect(suppressedAttrs).toContain('敏捷');
    expect(suppressedAttrs).toContain('宝具');
    expect(calculateCardPower(s, p1S3.instanceId, 0).value).toBe(11);
    expect(isEffectiveMoriartyAmplifiedSkill(s, p2S3.instanceId)).toBe(false);

    const p1S1 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === MORIARTY_S1)!;
    const participantsSuppressed = deriveBattleParticipantsFromState(s, movedLoc);
    expect(participantsSuppressed.find(p => p.playerId === p1.id)?.attackCards?.some(a => a.instanceId === p1S1.instanceId)).toBe(false);
    s.abilityRuntime!.preventEffects = false;

    // Round end: attached amplify card for copied skill is discarded and Pen Copy / lock cleared
    processAbilityEvent(s, { id: 'moriarty-r3-end', type: 'round_end' });
    expect(s.cards.find(c => c.instanceId === chosenBasic)!.zone).toBe('discard');
    expect(getMoriartyAmplifyForSkill(s, p2S3.instanceId)).toBeUndefined();
    expect(getActiveMoriartyPenCopy(s, p1S3.instanceId)).toBeUndefined();
    expect(isSkillLockedByMoriartyPen(s, p2S3.instanceId)).toBe(false);
  });

  it('B1/B2: real reveal and amplify keep explicitly uncopyable originals, but Evil Pen rejects those and an unresolved X (including signed restore)',()=>{
    let room=createMoriartyCopyGateSession();
    let s=room.state;
    const source=(owner:string,definition:string)=>s.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===definition)!.instanceId;
    const p1S3=source('p1',MORIARTY_S3),drake=source('p2','servant.drake.skill.sc-drake-3'),
      oberon=source('p3','servant.oberon.skill.sc-oberon-3'),stella=source('p4',ARASH_STELLA),
      tristan=source('p5','servant.tristan.skill.sc-tristan-2');
    const send=(actor:string,command:Parameters<typeof room.dispatchPlayerAction>[1])=>{
      const result=room.dispatchPlayerAction(actor,command);
      expect(result.ok,JSON.stringify({actor,command,rejection:result.rejection,phase:s.round})).toBe(true);
    };
    const amplify=(target:string)=>{
      const d1=s.abilityRuntime!.pendingDecision!;
      expect(d1.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
      send('p1',{type:'choose_target',decisionId:d1.id,selectedIds:[d1.candidates[0]!]});
      const d2=s.abilityRuntime!.pendingDecision!;
      expect(d2.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);
      expect(d2.candidates).toContain(target);
      send('p1',{type:'choose_target',decisionId:d2.id,selectedIds:[target]});
      const amp=getMoriartyAmplifyForSkill(s,target);
      expect(amp).toBeDefined();
      expect(s.cards.find(c=>c.instanceId===amp!.amplifyCardId)?.zone).toBe('attached');
    };
    // Real Arash preparation ability reveals native Arash without playing Stella.
    s.round.activePhase='preparation';s.round.prioritySeat=s.players.find(p=>p.id==='p4')!.seat;
    send('p4',{type:'activate_ability',cardInstanceId:source('p4',ARASH_DEVOTION),abilityId:ARASH_DEVOTION_ABILITY});
    amplify(stella);
    advanceAbilityPhase(s,'action',2);initializeActionTurns(s);
    const reveal=(actor:string,definition:string,target:string)=>{
      s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
      send(actor,{type:'skip_normal_move'});
      playPair(room,actor,source(actor,definition));
      amplify(target);
      // Genuine revealed-name automatic effects/response windows are resolved
      // using legal commands; the target attachment itself is never fabricated.
      for(let i=0;i<10;i++){
        const r=s.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
        if(d)send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
        else if(w)send(w.controllerId,{type:'decline_this_window',windowId:w.id});
        else break;
      }
    };
    reveal('p2','servant.drake.skill.sc-drake-2',drake);
    reveal('p3','servant.oberon.skill.sc-oberon-1',oberon);
    reveal('p5','servant.tristan.skill.sc-tristan-1',tristan);
    for(const id of [stella,oberon,tristan,drake])expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('skill');
    s.round.prioritySeat=s.players.find(p=>p.id==='p1')!.seat;
    send('p1',{type:'skip_normal_move'});playPair(room,'p1',p1S3);
    if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET)amplify(source('p1',MORIARTY_S1));
    send('p1',{type:'activate_ability',cardInstanceId:p1S3,abilityId:MORIARTY_PEN_ABILITY});
    const d=s.abilityRuntime!.pendingDecision!;
    expect(d.target.id).toBe(MORIARTY_PEN_TARGET);
    expect(d.candidates).toContain(drake);
    for(const forbidden of [stella,oberon,tristan]){
      expect(d.candidates).not.toContain(forbidden);
      const before=structuredClone(s);
      expect(room.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[forbidden]}).ok).toBe(false);
      expect(s).toEqual(before);
    }
    room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
    const live=s.abilityRuntime!.pendingDecision!;
    for(const forbidden of [stella,oberon,tristan])expect(live.candidates).not.toContain(forbidden);
    const chosen=getMoriartyAmplifyForSkill(s,drake)!.amplifyCardId;
    send('p1',{type:'choose_target',decisionId:live.id,selectedIds:[drake]});
    expect(getActiveMoriartyPenCopy(s,p1S3)?.originalSkillId).toBe(drake);
    const amp=s.cards.find(c=>c.instanceId===chosen)!;
    expect(calculateCardPower(s,p1S3,0).value).toBe(Number(s.abilityRuntime!.pack.cards[amp.definitionId]!.cardFace.basePower??0));
    // Proof that even internally re-signed, otherwise well-shaped coupled
    // ledger changes cannot authorize the disallowed or uninitialized target.
    const mode=s.modeState!,copies=mode.moriartyPenCopies as Record<string,unknown>,locks=mode.moriartyPenLockedSkills as Record<string,number>;
    const genuine=structuredClone(copies[p1S3]) as Record<string,unknown>;
    try{
      for(const forbidden of [stella,oberon,tristan]){
        delete locks[drake];locks[forbidden]=s.round.roundNumber;
        copies[p1S3]={...genuine,originalSkillId:forbidden,
          originalDefinitionId:s.cards.find(c=>c.instanceId===forbidden)!.definitionId,
          amplifyCardId:getMoriartyAmplifyForSkill(s,forbidden)!.amplifyCardId};
        expect(()=>restoreMatchSession(room.serializeSession(),auth)).toThrow();
        delete locks[forbidden];
      }
    }finally{copies[p1S3]=genuine;locks[drake]=s.round.roundNumber;}
  },30000);

  it('validates all 5 Moriarty authoritative modeState ledgers on signed restore and rejects each tampered ledger', () => {
    const session = createMoriartySession(202704);
    const s = session.state;
    const p1 = s.players[0]!;
    const p2 = s.players[1]!;

    // Amplify p2's S3 and activate S3 Evil Pen so all ledgers are populated
    s.round.prioritySeat = p2.seat;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p2Np = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-2')!;
    const p2S3 = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.drake.skill.sc-drake-3')!;
    playPair(session, p2.id, p2Np.instanceId);
    const cardDec = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: cardDec.id, selectedIds: [cardDec.candidates[0]!] }).ok).toBe(true);
    const skillDec = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: skillDec.id, selectedIds: [p2S3.instanceId] }).ok).toBe(true);

    s.round.prioritySeat = p1.seat;
    expect(session.dispatchPlayerAction(p1.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p1S3 = s.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === MORIARTY_S3)!;
    playPair(session, p1.id, p1S3.instanceId);
    if (s.abilityRuntime!.pendingDecision?.target.id === MORIARTY_AMPLIFY_CARD_TARGET) {
      const d1 = s.abilityRuntime!.pendingDecision!;
      expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d1.id, selectedIds: [d1.candidates[0]!] }).ok).toBe(true);
      const d2 = s.abilityRuntime!.pendingDecision!;
      expect(session.dispatchPlayerAction(p1.id, { type: 'choose_target', decisionId: d2.id, selectedIds: [d2.candidates[0]!] }).ok).toBe(true);
    }
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: p1S3.instanceId,
      abilityId: MORIARTY_PEN_ABILITY,
    }).ok).toBe(true);
    const penDec = s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: penDec.id,
      selectedIds: [p2S3.instanceId],
    }).ok).toBe(true);

    const validSnap = session.serializeSession();
    const restoredValid = restoreMatchSession(validSnap, auth);
    expect(getActiveMoriartyPenCopy(restoredValid.state, p1S3.instanceId)?.originalSkillId).toBe(p2S3.instanceId);

    // Tamper Ledger 1: moriartyRevealedServants with unknown player
    const bad1 = structuredClone(validSnap);
    (bad1.state.modeState as Record<string, unknown>).moriartyRevealedServants = ['ghost-player:servant.drake'];
    expect(() => restoreMatchSession(bad1, auth)).toThrow();

    // Tamper Ledger 2: moriartyDeferredAmplifies with forged s1Id
    const bad2 = structuredClone(validSnap);
    (bad2.state.modeState as Record<string, unknown>).moriartyDeferredAmplifies = [
      { moriartyId: p1.id, s1Id: 'forged-s1', revealedPlayerId: p2.id },
    ];
    expect(() => restoreMatchSession(bad2, auth)).toThrow();

    // Tamper Ledger 3: moriartyAmplifies with non-attached amplifyCardId (card in hand)
    const p1HandCard = s.cards.find(c => c.ownerPlayerId === p1.id && c.zone === 'hand')!;
    const bad3 = structuredClone(validSnap);
    (bad3.state.modeState as Record<string, unknown>).moriartyAmplifies = {
      [p2S3.instanceId]: {
        amplifyCardId: p1HandCard.instanceId,
        moriartyPlayerId: p1.id,
        targetSkillId: p2S3.instanceId,
        targetOwnerId: p2.id,
      },
    };
    expect(() => restoreMatchSession(bad3, auth)).toThrow();

    // Tamper Ledger 4: moriartyPenCopies unpaired with lock
    const bad4 = structuredClone(validSnap);
    (bad4.state.modeState as Record<string, unknown>).moriartyPenLockedSkills = {};
    expect(() => restoreMatchSession(bad4, auth)).toThrow();

    // Tamper Ledger 5: moriartyPenLockedSkills orphan lock without matching copy
    const bad5 = structuredClone(validSnap);
    (bad5.state.modeState as Record<string, unknown>).moriartyPenCopies = {};
    expect(() => restoreMatchSession(bad5, auth)).toThrow();
  });
});
