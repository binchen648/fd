import { beforeAll, describe, expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, calculateCardPower, cardManaCost, initializeActionTurns, moriartyPenHasPrintedPower } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { disarmedByRomulus, validRomulusLedger } from '../../src/ability/romulus-state';
import { statusesOf } from '../../src/ability/status';
import { getMoriartyAmplifyForSkill, MORIARTY_AMPLIFY_CARD_TARGET, MORIARTY_AMPLIFY_SKILL_TARGET, validMoriartyModeStateForRestore } from '../../src/ability/moriarty-abilities';
import { createPostOpeningSession, finishOpening, humans, playPair } from '../acceptance/seven-roster-test-helpers';

const auth = { persistenceSecret: 'p1-hokusai-lifecycle-test-secret', persistenceScope: 'p1-hokusai-lifecycle-test' };
const HOKUSAI_S1 = 'servant.hokusai.skill.sc-hokusai-1';
const HOKUSAI_FOREIGNER = 'servant.hokusai.skill.sc-hokusai-4';
const HOKUSAI_SWAP = HOKUSAI_S1 + '.swap-in-foreigner';
const ROMULUS_S1 = 'servant.romulus.skill.sc-romulus-1';
const ROMULUS_S2 = 'servant.romulus.skill.sc-romulus-2';
type Session = ReturnType<typeof createMatchSession>;

function send(room: Session, actor: string, command: Parameters<Session['dispatchPlayerAction']>[1]) {
  const result = room.dispatchPlayerAction(actor, command);
  expect(result.ok, JSON.stringify({actor, command, rejection:result.rejection, round:room.state.round})).toBe(true);
}
function physical(room:Session, actor:string, definition:string) {
  const c=room.state.cards.find(card=>card.ownerPlayerId===actor&&card.definitionId===definition);
  expect(c, definition).toBeDefined();return c!;
}
function beginFixtureAction(room:Session, round:number) {
  const s=room.state;
  advanceAbilityPhase(s,'action',round);
  Object.assign(s.round,{activePhase:'action',startingSeat:1,prioritySeat:1});
  s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';
  delete s.currentSituationColorToken;
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],currentSituationIsClimax:false,terrainAssignments:{}});
  refreshDerivedCardPlayForbids(s);
  for(const p of s.players){p.mana=20;p.vp=20;p.locationId='magic_workshop';}
  initializeActionTurns(s);
}
function prepareHokusaiHand(room:Session, actor:string) {
  const c=room.state.cards.find(card=>card.ownerPlayerId===actor&&card.definitionId===HOKUSAI_FOREIGNER&&card.zone==='hand')??
    room.state.cards.find(card=>card.ownerPlayerId===actor&&card.definitionId===HOKUSAI_FOREIGNER&&card.zone==='deck');
  expect(c).toBeDefined();
  // Bounded opening-resource fixture only; no effect, play, receipt, or attachment is forged.
  if(c!.zone==='deck'){
    const spare=room.state.cards.find(card=>card.ownerPlayerId===actor&&card.zone==='hand');
    expect(spare).toBeDefined();spare!.zone='deck';spare!.visibility={scope:'owner_only',ownerPlayerId:actor};
    c!.zone='hand';c!.visibility={scope:'owner_only',ownerPlayerId:actor};
  }
  return c!.instanceId;
}
function hokusaiSwap(room:Session, actor:string, targetId:string, foreignerId:string) {
  const sourceId=physical(room,actor,HOKUSAI_S1).instanceId;
  room.state.round.prioritySeat=room.state.players.find(p=>p.id===actor)!.seat;
  send(room,actor,{type:'skip_normal_move'});
  const cost=cardManaCost(room.state,targetId),mana=room.state.players.find(p=>p.id===actor)!.mana;
  expect(room.getPlayerView(actor).legalActions).toContainEqual(expect.objectContaining({type:'activate_ability',cardInstanceId:sourceId,abilityId:HOKUSAI_SWAP}));
  send(room,actor,{type:'activate_ability',cardInstanceId:sourceId,abilityId:HOKUSAI_SWAP});
  let d=room.state.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe('removable_attack');expect(d.candidates).toContain(targetId);
  send(room,actor,{type:'choose_target',decisionId:d.id,selectedIds:[targetId]});
  d=room.state.abilityRuntime!.pendingDecision!;
  expect(d.target.id).toBe('hand_foreigner');expect(d.candidates).toContain(foreignerId);
  send(room,actor,{type:'choose_target',decisionId:d.id,selectedIds:[foreignerId]});
  const s=room.state;
  expect(s.players.find(p=>p.id===actor)!.mana).toBe(mana-cost);
  expect(s.cards.find(c=>c.instanceId===targetId)?.zone).toBe('removed_from_game');
  expect(s.abilityRuntime!.cardState[targetId]).toMatchObject({active:false,faceDown:false,temporaryRemovedUntilRoundEnd:{round:s.round.roundNumber,returnZone:'skill'}});
  expect(s.cards.find(c=>c.instanceId===foreignerId)).toMatchObject({zone:'attack_area',ownerPlayerId:actor});
  expect(s.abilityRuntime!.events.filter(e=>e.type==='card_temporarily_removed_and_replaced'&&e.details?.removedCardId===targetId)).toEqual([
    expect.objectContaining({playerId:actor,sourceCardId:sourceId,abilityId:HOKUSAI_SWAP,cardInstanceId:foreignerId,details:expect.objectContaining({removedCardId:targetId,returnZone:'skill'})})]);
}

describe('native Hokusai temporary source departure with real production lifecycle records',()=>{
  it('retires only Romulus live disarm on actual temporary exile and restores the signed release',()=>{
    const room=createPostOpeningSession({...auth,seed:21,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
      startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:['servant.romulus','servant.astolfo','servant.drake','servant.hokusai','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    beginFixtureAction(room,1);
    const s=room.state;
    for(const p of s.players)if(['p1','p2','p4'].includes(p.id))p.locationId='shinto';
    const sourceId=physical(room,'p1',ROMULUS_S1).instanceId;
    const foreigner=prepareHokusaiHand(room,'p4');
    send(room,'p1',{type:'skip_normal_move'});
    playPair(room,'p1',sourceId);
    expect(room.state.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({instanceId:sourceId,playerId:'p1',faceDown:false}));
    room.state.round.prioritySeat=room.state.players.find(p=>p.id==='p3')!.seat;
    send(room,'p3',{type:'normal_move',locationId:'shinto'});
    expect(disarmedByRomulus(room.state,'p3')).toBe(true);
    expect(validRomulusLedger(room.state)).toBe(true);
    const entry=room.state.abilityRuntime!.processedEvents.find(x=>x.startsWith('romulus:entry:'))!;
    expect(entry).toBeDefined();
    hokusaiSwap(room,'p4',sourceId,foreigner);
    const after=room.state;
    expect(disarmedByRomulus(after,'p3')).toBe(false);
    expect(statusesOf(after).filter(x=>x.id==='romulus_disarmed'&&x.targetPlayerId==='p3')).toHaveLength(0);
    const release='romulus:release:'+entry;
    expect(after.abilityRuntime!.processedEvents.filter(x=>x===release)).toHaveLength(1);
    expect(after.abilityRuntime!.processedEvents.filter(x=>x==='romulus:release-cause:'+JSON.stringify([entry,'source-exit']))).toHaveLength(1);
    expect(after.abilityRuntime!.events.filter(e=>e.type==='romulus_disarm_released'&&e.details?.receipt===release)).toHaveLength(1);
    expect(validRomulusLedger(after)).toBe(true);
    const restored=restoreMatchSession(room.serializeSession(),auth);
    expect(validRomulusLedger(restored.state)).toBe(true);
    expect(disarmedByRomulus(restored.state,'p3')).toBe(false);
    // The real Session round-end cleanup is the same production entry used by the existing Hokusai regression.
    (restored as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
    expect(restored.state.cards.find(c=>c.instanceId===sourceId)?.zone).toBe('skill');
    expect(restored.state.abilityRuntime!.cardState[sourceId]?.temporaryRemovedUntilRoundEnd).toBeUndefined();
    expect(disarmedByRomulus(restored.state,'p3')).toBe(false);
    expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='romulus_disarm_released'&&e.details?.receipt===release)).toHaveLength(1);
  });

  describe('Moriarty attached skill temporary removal',()=>{
    let fixture:{before:ReturnType<Session['serializeSession']>;signed:ReturnType<Session['serializeSession']>;target:string;attachment:string;power:number;cost:number};
    beforeAll(()=>{
    const room=createMatchSession({...auth,seed:202709,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
      startingMasterIds:['master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie','master.kayneth','master.waver'],
      startingServantIds:['servant.moriarty','servant.romulus','servant.hokusai','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne']});
    finishOpening(room);beginFixtureAction(room,2);
    for(const p of room.state.players)if(['p1','p2','p3'].includes(p.id))p.locationId='miyama_town';
    const target=physical(room,'p2',ROMULUS_S2).instanceId;
    const foreigner=prepareHokusaiHand(room,'p3');
    room.state.round.prioritySeat=2;
    send(room,'p2',{type:'skip_normal_move'});playPair(room,'p2',target);
    let d=room.state.abilityRuntime!.pendingDecision!;
    expect(d.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
    const attachment=d.candidates[0]!;send(room,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[attachment]});
    d=room.state.abilityRuntime!.pendingDecision!;
    expect(d.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);expect(d.candidates).toContain(target);
    send(room,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[target]});
    expect(getMoriartyAmplifyForSkill(room.state,target)?.amplifyCardId).toBe(attachment);
    expect(room.state.cards.find(c=>c.instanceId===attachment)?.zone).toBe('attached');
    expect(room.state.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({instanceId:target,playerId:'p2',faceDown:false}));
    const power=calculateCardPower(room.state,target).value, cost=cardManaCost(room.state,target);
    const before=room.serializeSession();
    hokusaiSwap(room,'p3',target,foreigner);
    expect(getMoriartyAmplifyForSkill(room.state,target)?.amplifyCardId).toBe(attachment);
    expect(room.state.cards.find(c=>c.instanceId===attachment)?.zone).toBe('attached');
      fixture={before,signed:room.serializeSession(),target,attachment,power,cost};
    });
    it('retains the original attached state before temporary departure',()=>{
      const {before,attachment}=fixture;
      expect(restoreMatchSession(before,auth).state.cards.find(c=>c.instanceId===attachment)?.zone).toBe('attached');
    });
    it('restores a physically attached Moriarty Amplify through temporary exile',()=>{
      const {signed,target,attachment}=fixture;
      // Verify both the live validator and independently recorded replay checkpoint.
      // No mutation precedes the genuine positive signed restore.
      expect.soft(validMoriartyModeStateForRestore(signed.state,moriartyPenHasPrintedPower)).toBe(true);
      const recorded=signed.replaySnapshots.filter(row=>row.state.cards.find(c=>c.instanceId===target)?.zone==='removed_from_game'&&row.state.abilityRuntime?.cardState[target]?.temporaryRemovedUntilRoundEnd?.round===2);
      expect(recorded.length).toBeGreaterThan(0);
      for(const row of recorded)expect.soft(validMoriartyModeStateForRestore(row.state,moriartyPenHasPrintedPower),row.checkpointId).toBe(true);
      const restored=restoreMatchSession(signed,auth);
      expect(getMoriartyAmplifyForSkill(restored.state,target)?.amplifyCardId).toBe(attachment);
    });
    it('rejects a permanently removed amplified skill without the authentic temporary return marker',()=>{
      const {signed,target}=fixture;
      const negative=restoreMatchSession(signed,auth);
      delete negative.state.abilityRuntime!.cardState[target]!.temporaryRemovedUntilRoundEnd;
      expect(validMoriartyModeStateForRestore(negative.state,moriartyPenHasPrintedPower)).toBe(false);
      expect(()=>restoreMatchSession(negative.serializeSession(),auth)).toThrow();
    });
    it('rejects missing, duplicate, wrong-round, wrong-attempt and wrong-source temporary occurrence proof',()=>{
      const {signed,target}=fixture;
      const variants=['receipt','duplicate','round','attempt','source','receiver','return'] as const;
      for(const variant of variants){
        const state=structuredClone(signed.state),r=state.abilityRuntime!;
        const event=r.events.find(e=>e.type==='card_temporarily_removed_and_replaced'&&e.details?.removedCardId===target)!;
        expect(event).toBeDefined();
        if(variant==='receipt')r.processedEvents=r.processedEvents.filter(key=>!key.startsWith('hokusai:temporary-removal:'));
        if(variant==='duplicate')r.events.push(structuredClone(event));
        if(variant==='round')event.roundNumber=1;
        if(variant==='attempt')event.details!.attempt='99';
        if(variant==='source')event.sourceCardId=target;
        if(variant==='receiver')event.cardInstanceId=target;
        if(variant==='return')event.details!.returnZone='discard';
        expect(validMoriartyModeStateForRestore(state,moriartyPenHasPrintedPower),variant).toBe(false);
      }
    });
    it('returns the original attached skill and legally replays it without treating temporary exile as permanent',()=>{
      const {signed,target,attachment,power,cost}=fixture;
      const restored=restoreMatchSession(signed,auth);
      expect(getMoriartyAmplifyForSkill(restored.state,target)?.amplifyCardId).toBe(attachment);
    (restored as unknown as {discardRoundAttackAreaCards():void}).discardRoundAttackAreaCards();
    expect(restored.state.cards.find(c=>c.instanceId===target)?.zone).toBe('skill');
    expect(restored.state.cards.find(c=>c.instanceId===attachment)?.zone).toBe('attached');
    expect(restored.state.abilityRuntime!.cardState[target]?.temporaryRemovedUntilRoundEnd).toBeUndefined();
    expect(getMoriartyAmplifyForSkill(restored.state,target)?.amplifyCardId).toBe(attachment);
    beginFixtureAction(restored,3);
    restored.state.players[1]!.locationId='miyama_town';restored.state.round.prioritySeat=2;
    send(restored,'p2',{type:'skip_normal_move'});playPair(restored,'p2',target);
    expect(restored.state.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({instanceId:target,playerId:'p2',faceDown:false,round:3}));
    expect(calculateCardPower(restored.state,target).value).toBe(power);
    expect(cardManaCost(restored.state,target)).toBe(cost);
    expect(getMoriartyAmplifyForSkill(restoreMatchSession(restored.serializeSession(),auth).state,target)?.amplifyCardId).toBe(attachment);
    });
  });
});
