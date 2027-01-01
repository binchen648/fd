import { retainedSionTerritoryValues as oldPublicRetention } from '../../src/ability/interpreter';
import { retainedSionTerritoryValues, trainedClassExOriginalName } from '../../src/ability/sion-class-ex-training-source';
import { clearTransientCardTransformStateCore } from '../../src/ability/card-transient-cleanup';
import { cardTextSuppressionSource } from '../../src/ability/interpreter';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import * as rules from '../../src/index';
import { createMatchSession } from '../../src/match-session';

const library = JSON.parse(readFileSync(new URL('../../../../data/generated/fd-playtest-v1.content-library.json', import.meta.url), 'utf8')) as {
  servants: { id: string; startingDeck?: { size: number } }[];
};
const masters = ['master.sion', 'master.alice', 'master.akiha', 'master.shinji', 'master.kiritsugu', 'master.maiya', 'master.gatou'];
const seats = masters.map((_id, index) => 'p' + (index + 1));
const routes = [
  ['servant.altera', 's5'], ['servant.benkei', 's6'], ['servant.atalanta', 's7'],
  ['servant.achilles', 's8'], ['servant.anastasia', 's9'], ['servant.carmilla', 's10'],
  ['servant.hokusai', 's16'],
] as const;

function roomFor(servantId: string) {
  const roster = [servantId, ...library.servants
    .filter(s => s.id !== servantId && s.id !== 'servant.albion' && s.startingDeck?.size === 12)
    .slice(0, 6).map(s => s.id)];
  for (let i = 0; i < roster.length; i++) {
    const ordered = [...roster];
    [ordered[0], ordered[i]] = [ordered[i]!, ordered[0]!];
    const room = createMatchSession({ seed: 17, startingMasterIds: masters, startingServantIds: ordered, humanPlayerIds: seats });
    if (room.state.players.find(p => p.masterCardId === 'master.sion')?.servantCardId === servantId) return room;
  }
  throw new Error('Failed to pin the Sion and servant pairing: ' + servantId);
}

it.each(routes)('Sion + %s cannot normally play trained %s below eight', (servantId, suffix) => {
  const room = roomFor(servantId);
  const s = room.state;
  type Command = Parameters<typeof room.dispatchPlayerAction>[1];
  const command = (id: string, action: Command) => {
    const result = room.dispatchPlayerAction(id, action);
    expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
  };
  for (let i = 0; i < 50; i++) {
    const { pendingDecision: d, responseWindows: [w] } = s.abilityRuntime!;
    if (d) command(d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) });
    else if (w) command(w.controllerId, { type: 'decline_this_window', windowId: w.id });
    else break;
  }
  const owner = s.players.find(p => p.masterCardId === 'master.sion')!;
  expect(owner.servantCardId).toBe(servantId);
  const school = s.cards.find(c => c.ownerPlayerId === owner.id && c.definitionId === 'master.sion.skill.s3')!;
  const origin = s.cards.find(c => c.ownerPlayerId === owner.id && c.definitionId === 'master.sion.skill.s1')!;
  const schoolState = s.abilityRuntime!.cardState[school.instanceId]!;
  const originalId = schoolState.trainingCover!.coveredInstanceId;
  // Fixture checkpoint: preserve the genuine school and cover; supply the two already-earned experience.
  schoolState.sionCafeteriaExperience = 2;
  Object.assign(s.round, { roundNumber: 3, activePhase: 'preparation', prioritySeat: owner.seat, startingSeat: owner.seat });
  command(owner.id, { type: 'activate_ability', cardInstanceId: origin.instanceId, abilityId: 'sion.s1.train-class-ex' });
  expect(s.cards.find(c => c.instanceId === originalId)?.definitionId).toBe('master.sion.skill.' + suffix);
  expect(s.cards.find(c => c.instanceId === school.instanceId)?.zone).toBe('removed_from_game');

  Object.assign(s.round, { activePhase: 'action', prioritySeat: owner.seat });
  for (const p of s.players) p.locationId = 'shinto';
  const currentOwner = () => s.players.find(p => p.id === owner.id)!;
  currentOwner().mana = 7;
  rules.initializeActionTurns(s);
  command(owner.id, { type: 'skip_normal_move' });
  const play = { type: 'stage_attack_card', cardInstanceId: originalId, faceDown: false } as const;
  expect(room.dispatchPlayerAction(owner.id, play).rejection?.code).toBe('play_requirement');
  expect(currentOwner().mana).toBe(7);
  expect(s.cards.find(c => c.instanceId === originalId)?.zone).toBe('skill');
  currentOwner().mana = 8;
  const hand = s.cards.find(c => c.ownerPlayerId === owner.id && c.zone === 'hand' &&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack')!;
  command(owner.id, play);
  command(owner.id, { type: 'stage_attack_card', cardInstanceId: hand.instanceId, faceDown: true });
  command(owner.id, { type: 'confirm_staged_attack' });
  expect(s.cards.find(c => c.instanceId === originalId)?.zone).toBe('attack_area');
  if(suffix==='s9') {
    // Real native school/original training receipt came from the above commands.
    // A bounded cleanup input supplies only the previously earned value and transient flags,
    // without claiming an actual three-win match or changing the live session.
    const checkpoint=structuredClone(s);
    const physical=checkpoint.cards.find(c=>c.instanceId===originalId)!;
    const state=checkpoint.abilityRuntime!.cardState[originalId]!;
    physical.zone='skill';state.active=false;state.faceDown=false;
    state.values={sionTerritoryWins:3,temporaryPower:17};state.reversed=true;
    expect(trainedClassExOriginalName(checkpoint,physical)).toBeTruthy();
    expect(oldPublicRetention).toBe(retainedSionTerritoryValues);
    expect(retainedSionTerritoryValues(checkpoint,originalId)).toEqual({sionTerritoryWins:3});
    expect(state.values).toEqual({sionTerritoryWins:3,temporaryPower:17});
    const missingProof=structuredClone(checkpoint);
    delete missingProof.abilityRuntime!.cardState[school.instanceId]!.trainingCover;
    expect(retainedSionTerritoryValues(missingProof,originalId)).toBeUndefined();
    clearTransientCardTransformStateCore(missingProof,originalId);
    expect(missingProof.abilityRuntime!.cardState[originalId]!.values).toBeUndefined();
    clearTransientCardTransformStateCore(checkpoint,originalId);
    expect(state.values).toEqual({sionTerritoryWins:3});expect(state.reversed).toBeUndefined();
    clearTransientCardTransformStateCore(checkpoint,originalId);
    expect(state.values).toEqual({sionTerritoryWins:3});
    for(const invalid of [-1,1.5,Number.NaN]){
      state.values={sionTerritoryWins:invalid};
      expect(retainedSionTerritoryValues(checkpoint,originalId)).toBeUndefined();
    }
  }
}, 20_000);


it('removes the original privately trained Assassin EX on a real loss from skill, never from outside game',()=>{
 for(const trained of [false,true]){
   const session=roomFor('servant.carmilla'),s=session.state;
   const send=(id:string,c:Parameters<typeof session.dispatchPlayerAction>[1])=>{
     const res=session.dispatchPlayerAction(id,c);expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
   };
   for(let i=0;i<50;i++){
     const {pendingDecision:d,responseWindows:[w]}=s.abilityRuntime!;
     if(d)send(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
     else if(w)send(w.controllerId,{type:'decline_this_window',windowId:w.id});
     else break;
   }
   const owner=s.players.find(p=>p.masterCardId==='master.sion')!,r=s.abilityRuntime!;
   const school=s.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId==='master.sion.skill.s3')!;
   const core=s.cards.find(c=>c.ownerPlayerId===owner.id&&c.definitionId==='master.sion.skill.s1')!;
   const targetId=r.cardState[school.instanceId]!.trainingCover!.coveredInstanceId;
   Object.assign(s.round,{roundNumber:3,activePhase:'preparation',prioritySeat:owner.seat,startingSeat:owner.seat});
   if(trained){
     r.cardState[school.instanceId]!.sionCafeteriaExperience=2;
     send(owner.id,{type:'activate_ability',cardInstanceId:core.instanceId,abilityId:'sion.s1.train-class-ex'});
     const physical=s.cards.find(c=>c.instanceId===targetId)!;
     expect(physical).toMatchObject({definitionId:'master.sion.skill.s10',zone:'skill'});
     const visible=()=>session.projectToClientState('spectator:sion-loss').view.cards.find(c=>c.instanceId===targetId)?.definitionId;
     expect(visible()).not.toBe('master.sion.skill.s10');
     rules.processAbilityEvent(s,{id:'forged-ex-loss',type:'after_controller_loses_battle',playerId:owner.id});
     expect(physical.zone).toBe('skill');
   }
   s.round.activePhase='battle';s.eventPlacements=[];s.currentSituationModifiers=[];
   s.round.prioritySeat=owner.seat;
   expect(rules.getLegalActions(s,owner.id).some(a=>a.type==='activate_ability'&&a.abilityId==='sion.s10.execution')).toBe(false);
   s.modeState={...s.modeState,closedLocations:[],cardPlayForbids:[]};
   const rival=s.players.find(p=>p.id!==owner.id)!;
   for(const p of s.players){p.locationId=p.id===owner.id||p.id===rival.id?'shinto':'magic_workshop';p.vp=20;}
   for(const n of [1,2,3]){
     const proof='sion-test-rival-attack-'+n;
     s.cards.push({instanceId:proof,definitionId:'basic.strength.5',ownerPlayerId:rival.id,controllerPlayerId:rival.id,visibility:{scope:'public'},zone:'attack_area'});
     s.abilityRuntime!.cardState[proof]={active:true,faceDown:false,playedRound:s.round.roundNumber};
   }
   (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
   const battle=session.battleHistory.find(b=>b.battlefieldId==='shinto');
   expect(battle?.winnerPlayerIds,JSON.stringify(battle?.participantBreakdowns)).toEqual([rival.id]);
   const removed=s.cards.find(c=>c.instanceId===targetId)!;
   expect(removed.zone).toBe(trained?'removed_from_game':'skill');
   const receipts=s.abilityRuntime!.events.filter(e=>e.sourceCardId===targetId&&e.abilityId==='sion.s10.concealment-loss'&&e.type==='source_card_revealed');
   expect(receipts).toHaveLength(trained?1:0);
   if(trained)expect(session.projectToClientState('spectator:sion-loss').view.cards.find(c=>c.instanceId===targetId)?.definitionId).toBe('master.sion.skill.s10');
 }
},20_000);

it('Anastasia’s covered S2 text cannot mute an opponent’s active Luck even with S1 in play',()=>{
 const room=roomFor('servant.anastasia'),s=room.state;
 const owner=s.players.find(p=>p.masterCardId==='master.sion')!, rival=s.players.find(p=>p.id!==owner.id)!;
 const companion=s.cards.find(c=>c.definitionId==='servant.anastasia.skill.sc-anastasia-1'&&c.ownerPlayerId===owner.id)!;
 const source=s.cards.find(c=>c.definitionId==='servant.anastasia.skill.sc-anastasia-2'&&c.ownerPlayerId===owner.id)!;
 const core=s.cards.find(c=>c.definitionId==='master.sion.skill.s1'&&c.ownerPlayerId===owner.id)!;
 const command=(id:string,c:Parameters<typeof room.dispatchPlayerCommand>[1])=>{
  const res=room.dispatchPlayerCommand(id,c); expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
 };
 for(let i=0;i<50;i++){
  const {pendingDecision:d,responseWindows:[w]}=s.abilityRuntime!;
  if(d){
   const selectedIds=d.context.abilityId==='sion.s1.training'&&d.target.id==='original_1' ? [companion.instanceId] : d.candidates.slice(0,d.min);
   command(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds});
  } else if(w)command(w.controllerId,{type:'decline_this_window',windowId:w.id});
  else break;
 }
 const covered=s.cards.find(c=>s.abilityRuntime!.cardState[c.instanceId]?.trainingCover?.coveredInstanceId===source.instanceId)!;
 expect(covered.zone).toBe('skill');
 Object.assign(s.round,{roundNumber:2,activePhase:'preparation',prioritySeat:owner.seat,startingSeat:owner.seat});
 command(owner.id,{type:'activate_ability',cardInstanceId:core.instanceId,abilityId:'sion.s1.train-library'});
 Object.assign(s.round,{activePhase:'action',prioritySeat:owner.seat});
 s.currentSituationModifiers=[];
 s.eventPlacements=[];
 for(const p of s.players){p.locationId='shinto';p.mana=12;}
 rules.initializeActionTurns(s);
 const hand=s.cards.find(c=>c.ownerPlayerId===owner.id && c.zone==='hand' && s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 command(owner.id,{type:'skip_normal_move'});
 command(owner.id,{type:'stage_attack_card',cardInstanceId:companion.instanceId,faceDown:false});
 command(owner.id,{type:'stage_attack_card',cardInstanceId:hand.instanceId,faceDown:true});
 command(owner.id,{type:'confirm_staged_attack'});
 expect(s.cards.find(c=>c.instanceId===companion.instanceId)?.zone).toBe('attack_area');
 expect(s.abilityRuntime!.cardState[companion.instanceId]?.active).toBe(true);
 expect(s.cards.find(c=>c.instanceId===source.instanceId)?.zone).toBe('skill');
 // Restored combat checkpoint: the opponent has played the real basic Luck card face up.
 const luck={instanceId:'formal-luck-combat-fixture', definitionId:'basic.luck', ownerPlayerId:rival.id, controllerPlayerId:rival.id, zone:'attack_area', visibility:{scope:'public'}} as const;
 expect(s.abilityRuntime!.pack.cards[luck.definitionId]?.cardType).toBe('basic_attack');
 s.cards.push(luck);
 s.abilityRuntime!.cardState[luck.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber,boardLocationId:'shinto'};
 Object.assign(s.round,{activePhase:'battle',prioritySeat:rival.seat});
 expect(cardTextSuppressionSource(s,luck.instanceId,'shinto')).toBeUndefined();
 Object.assign(s.round,{activePhase:'preparation',prioritySeat:owner.seat});
 command(owner.id,{type:'activate_ability',cardInstanceId:core.instanceId,abilityId:
   covered.definitionId==='master.sion.skill.s3' ? 'sion.s1.release-cafeteria' : 'sion.s1.release-gym'});
 Object.assign(s.round,{activePhase:'battle',prioritySeat:rival.seat});
 expect(cardTextSuppressionSource(s,luck.instanceId,'shinto')?.card.instanceId).toBe(source.instanceId);
},20_000);
