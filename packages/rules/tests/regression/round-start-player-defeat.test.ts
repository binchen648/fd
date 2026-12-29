import { expect, it } from 'vitest';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { finishOpening, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { validEffectDefeatState } from '../../src/ability/effect-defeat';
import { targetNativeLateServant } from '../acceptance/late-servant-seed';
import { isFrankFormalAttackSource } from '../../src/ability/attack-entry-facts';

it('rejects unsupported and malformed player-round defeat obligation records at the shared restore boundary', () => {
  const session=createMatchSession({seed:394,preserveRosterOrder:true,humanPlayerIds:humans,startingMasterIds:referenceSevenMasters,startingServantIds:referenceSevenServants});
  finishOpening(session);
  const s=session.state;
  Object.assign(s.abilityRuntime!,{roundStartDefeatObligations:[{controllerId:s.players[0]!.id,sourceCardId:'forged',sourceDefinitionId:'servant.frank.skill.sc-frank-3',abilityId:'sc-frank-3.death-and-rebirth',originRound:s.round.roundNumber,dueRound:s.round.roundNumber+1,triggerEventId:'play-999',unknown:true}]});
  expect(validEffectDefeatState(s)).toBe(false);
});
import { initializeActionTurns, dispatchAbilityCommand, getLegalActions, advanceAbilityPhase, hasActiveRuleModifier } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { hasEffectDefeat } from '../../src/ability/effect-defeat';

it('arms only after a native committed play, then retains the player assignment across relocation and same-number transition', () => {
  const session=createMatchSession({seed:394,preserveRosterOrder:true,humanPlayerIds:humans,startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.frank','servant.nursery','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],randomizeInitialSeats:false,persistenceSecret:'frank-round-start-fixture',persistenceScope:'frank-round-start-fixture'});
  finishOpening(session);
  const s=session.state, actor=s.players[0]!;
  const pack=s.abilityRuntime!.pack;
  const def='servant.frank.skill.sc-frank-3', sourceId=actor.id+'-'+def;
  expect(actor.servantCardId).toBe('servant.frank');
  expect(s.cards.find(c=>c.instanceId===sourceId)?.zone).toBe('skill');
  actor.mana=20;actor.locationId='miyama_town';s.players[1]!.locationId='miyama_town';
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  // First generate an unrelated *real* native face-up play ID from another seat.
  const peer=s.players[1]!;
  peer.mana=20;
  Object.assign(s.round,{activePhase:'action',prioritySeat:peer.seat,startingSeat:peer.seat});initializeActionTurns(s);
  const peerSend=(command:Parameters<typeof dispatchAbilityCommand>[2])=>{
    const result=dispatchAbilityCommand(s,peer.id,command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  const unrelated=s.cards.find(c=>c.ownerPlayerId===peer.id&&c.definitionId==='servant.nursery.skill.sc-nursery-1')!;
  expect(unrelated?.zone).toBe('skill');
  const beforeKeys=new Set(s.abilityRuntime!.processedEvents);
  peerSend({type:'skip_normal_move'});peerSend({type:'stage_attack_card',cardInstanceId:unrelated.instanceId,faceDown:false});
  if(!getLegalActions(s,peer.id).some(a=>a.type==='confirm_staged_attack')){
    const companion=getLegalActions(s,peer.id).find(a=>a.type==='stage_attack_card'&&a.faceDown&&a.cardInstanceId!==unrelated.instanceId)!;
    expect(companion).toBeDefined();peerSend(companion);
  }
  peerSend({type:'confirm_staged_attack'});
  const borrowed=s.abilityRuntime!.processedEvents.find(k=>!beforeKeys.has(k)&&/^play-\d+$/.test(k))!;
  expect(borrowed).toBeDefined();
  const forged={controllerId:actor.id,sourceCardId:sourceId,sourceDefinitionId:def,abilityId:'sc-frank-3.death-and-rebirth',originRound:s.round.roundNumber,dueRound:s.round.roundNumber+1,triggerEventId:borrowed};
  const forgedRuntime=s.abilityRuntime!;
  forgedRuntime.roundStartDefeatObligations=[forged];
  forgedRuntime.events.push({type:'round_start_player_defeat_armed',roundNumber:forged.originRound,controllerId:actor.id,playerId:actor.id,sourceCardId:sourceId,abilityId:forged.abilityId,triggerEventId:borrowed,details:{dueRound:String(forged.dueRound)}});
  expect(validEffectDefeatState(s)).toBe(false);
  delete forgedRuntime.roundStartDefeatObligations;forgedRuntime.events.pop();
  Object.assign(s.round,{activePhase:'action',prioritySeat:actor.seat,startingSeat:actor.seat});
  initializeActionTurns(s);
  expect(hasEffectDefeat(s,actor.id)).toBe(false);
  const send=(command:Parameters<typeof dispatchAbilityCommand>[2])=>{
    const result=dispatchAbilityCommand(s,actor.id,command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  send({type:'skip_normal_move'});
  send({type:'stage_attack_card',cardInstanceId:sourceId,faceDown:false});
  if(!getLegalActions(s,actor.id).some(a=>a.type==='confirm_staged_attack')){
    const companion=getLegalActions(s,actor.id).find(a=>a.type==='stage_attack_card'&&a.faceDown===true&&a.cardInstanceId!==sourceId)!;
    expect(companion).toBeDefined();send(companion);
  }
  send({type:'confirm_staged_attack'});
  expect(s.abilityRuntime!.roundStartDefeatObligations).toHaveLength(1);
  expect(hasActiveRuleModifier(s,actor.id,'immune_to_defeat','add',{requireActivation:true})).toBe(true);
  expect(hasEffectDefeat(s,actor.id)).toBe(false);
  expect(validEffectDefeatState(s)).toBe(true);
  const restore=()=>restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),{persistenceSecret:'frank-round-start-fixture',persistenceScope:'frank-round-start-fixture'}).state;
  expect(restore().abilityRuntime!.roundStartDefeatObligations).toEqual(s.abilityRuntime!.roundStartDefeatObligations);
  const r=s.abilityRuntime!,rows=r.roundStartDefeatObligations!;
  delete r.roundStartDefeatObligations;expect(validEffectDefeatState(s)).toBe(false);expect(()=>restore()).toThrow();
  r.roundStartDefeatObligations=rows;
  const arm=r.events.find(e=>e.type==='round_start_player_defeat_armed')!;
  const proof=r.events.find(e=>e.type==='frank_formal_attack_play_committed')!;
  expect(proof.triggerEventId).toBe(rows[0]!.triggerEventId);
  const oldProofId=proof.triggerEventId;proof.triggerEventId=borrowed;
  expect(validEffectDefeatState(s)).toBe(false);proof.triggerEventId=oldProofId;
  r.events.push({...arm});expect(validEffectDefeatState(s)).toBe(false);r.events.pop();
  expect(validEffectDefeatState(s)).toBe(true);
  const source=s.cards.find(c=>c.instanceId===sourceId)!;
  // Model post-round retirement without manufacturing an already-established obligation.
  source.zone='skill';s.abilityRuntime!.cardState[sourceId]!.active=false;
  s.round.activePhase='round_end';const due=s.round.roundNumber+1;
  advanceAbilityPhase(s,'round_start',due,undefined,'round_start_entry');
  expect(hasEffectDefeat(s,actor.id)).toBe(true);
  delete s.players[0]!.locationId;expect(hasEffectDefeat(s,actor.id)).toBe(true);
  s.players[0]!.locationId='shinto';expect(hasEffectDefeat(s,actor.id)).toBe(true);
  expect(s.abilityRuntime!.events.filter(e=>e.type==='round_start_player_defeat_assigned')).toHaveLength(1);
  expect(validEffectDefeatState(s)).toBe(true);
  expect(hasEffectDefeat(restore(),actor.id)).toBe(true);
  const dueRuntime=s.abilityRuntime!,dueRows=dueRuntime.roundStartDefeatObligations!;
  delete dueRuntime.roundStartDefeatObligations;expect(validEffectDefeatState(s)).toBe(false);
  dueRuntime.roundStartDefeatObligations=dueRows;
  const settled=dueRuntime.events.find(e=>e.type==='round_start_player_defeat_assigned')!;
  dueRuntime.events.push({...settled});expect(validEffectDefeatState(s)).toBe(false);dueRuntime.events.pop();
  expect(validEffectDefeatState(s)).toBe(true);
  // A signed state with a forged historical play event must fail shared restore validation.
  const armed=s.abilityRuntime!.roundStartDefeatObligations![0]!;
  const triggerId=armed.triggerEventId;armed.triggerEventId='play-99999999';
  expect(()=>restore()).toThrow();
  armed.triggerEventId=triggerId;
  const nursery=s.cards.find(c=>c.ownerPlayerId===s.players[1]!.id&&c.definitionId==='servant.nursery.skill.sc-nursery-1')!;
  expect(nursery).toBeDefined();
  // Nursery's prior-round real attack is still active; another native attack
  // beats it at the same battlefield, causing the actual authenticated restart.
  expect(nursery.zone).toBe('attack_area');
  expect(s.abilityRuntime!.cardState[nursery.instanceId]).toMatchObject({active:true,playedRound:due-1});
  const challenger=s.players[2]!;
  challenger.mana=20;challenger.locationId='miyama_town';s.players[1]!.locationId='miyama_town';
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{}});
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
  Object.assign(s.round,{activePhase:'action',startingSeat:challenger.seat,prioritySeat:challenger.seat});initializeActionTurns(s);
  const challengerSend=(command:Parameters<typeof dispatchAbilityCommand>[2])=>{
    const result=dispatchAbilityCommand(s,challenger.id,command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  const stronger=s.cards.filter(c=>c.ownerPlayerId===challenger.id&&['hand','deck'].includes(c.zone)&&pack.cards[c.definitionId]?.cardType==='basic_attack')
    .sort((a,b)=>Number(pack.cards[b.definitionId]!.cardFace.basePower)-Number(pack.cards[a.definitionId]!.cardFace.basePower))[0]!;
  expect(Number(pack.cards[stronger.definitionId]!.cardFace.basePower)).toBeGreaterThan(2);
  stronger.zone='hand';stronger.visibility={scope:'owner_only',ownerPlayerId:challenger.id};
  challengerSend({type:'skip_normal_move'});challengerSend({type:'stage_attack_card',cardInstanceId:stronger.instanceId,faceDown:false});
  if(!getLegalActions(s,challenger.id).some(a=>a.type==='confirm_staged_attack')){
    const companion=getLegalActions(s,challenger.id).find(a=>a.type==='stage_attack_card'&&a.faceDown&&a.cardInstanceId!==stronger.instanceId)!;
    expect(companion).toBeDefined();challengerSend(companion);
  }
  challengerSend({type:'confirm_staged_attack'});
  for(const p of s.players.slice(3)){p.status='eliminated';delete p.locationId;}
  s.round.startingSeat=s.players[0]!.seat;s.round.prioritySeat=challenger.seat;
  const progress={movement:'skipped',regularPlay:'complete'};
  Object.assign(s.modeState!,{actionTurns:{version:1,round:s.round.roundNumber,byPlayer:Object.fromEntries(s.players.slice(0,3).map(p=>[p.id,progress]))}});
  session.advanceToNextDecision();expect(s.round.activePhase).toBe('battle');
  (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(s.round).toMatchObject({roundNumber:due,activePhase:'preparation'});
  expect(hasEffectDefeat(s,actor.id)).toBe(true);
  expect(s.abilityRuntime!.events.filter(e=>e.type==='round_start_player_defeat_assigned')).toHaveLength(1);
  expect(hasEffectDefeat(restore(),actor.id)).toBe(true);
  s.round.activePhase='round_end';advanceAbilityPhase(s,'round_start',due+1,undefined,'round_start_entry');
  expect(hasEffectDefeat(s,actor.id)).toBe(false);
  expect(validEffectDefeatState(s)).toBe(true);
  expect(s.abilityRuntime!.roundStartDefeatObligations).toEqual([]);
},35_000);

it('binds the real Amakusa linked Frank NP copy to its actual payer and preserves the promised next-round defeat after expiry',()=>{
  const auth={persistenceSecret:'frank-amakusa-linked-copy',persistenceScope:'frank-amakusa-linked-copy'};
  const session=createMatchSession({...auth,seed:72,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.amakusa','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.artoriac','servant.frank','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],randomizeInitialSeats:false});
  finishOpening(session);
  const s=session.state,actor=s.players[0]!,originalOwner=s.players[1]!,def='servant.frank.skill.sc-frank-3';
  expect(actor.masterCardId).toBe('master.amakusa');expect(originalOwner.servantCardId).toBe('servant.frank');
  expect(s.abilityRuntime!.structuredPlayerFlagsByPlayer?.[originalOwner.id]?.['amakusa.memberSeat']).toBe(actor.seat);
  const original=s.cards.find(c=>c.ownerPlayerId===originalOwner.id&&c.definitionId===def)!;
  const provider=s.cards.find(c=>c.ownerPlayerId===actor.id&&c.definitionId==='master.amakusa.skill.s1a')!;
  expect(original.zone).toBe('skill');original.visibility={scope:'public'};
  actor.mana=20;actor.locationId='miyama_town';originalOwner.locationId='miyama_town';
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
  Object.assign(s.round,{activePhase:'action',prioritySeat:actor.seat,startingSeat:actor.seat});initializeActionTurns(s);
  const send=(command:Parameters<typeof dispatchAbilityCommand>[2])=>{
    const result=dispatchAbilityCommand(s,actor.id,command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  send({type:'skip_normal_move'});
  send({type:'activate_ability',cardInstanceId:provider.instanceId,abilityId:'amakusa.s1a.copy'});
  const choice=s.abilityRuntime!.pendingDecision!;expect(choice.candidates).toContain(original.instanceId);
  send({type:'choose_target',decisionId:choice.id,selectedIds:[original.instanceId]});
  const copied=s.cards.find(c=>c.generatedBy===provider.instanceId&&c.definitionId===def)!;
  expect(copied.zone).toBe('skill');
  send({type:'stage_attack_card',cardInstanceId:copied.instanceId,faceDown:false});
  if(!getLegalActions(s,actor.id).some(a=>a.type==='confirm_staged_attack')){
    const companion=getLegalActions(s,actor.id).find(a=>a.type==='stage_attack_card'&&a.faceDown===true&&a.cardInstanceId!==copied.instanceId)!;
    expect(companion).toBeDefined();send(companion);
  }
  send({type:'confirm_staged_attack'});
  expect(s.abilityRuntime!.events.some(e=>e.type==='amakusa_public_skill_used'&&e.sourceCardId===copied.instanceId)).toBe(true);
  expect(s.abilityRuntime!.roundStartDefeatObligations).toEqual([expect.objectContaining({controllerId:actor.id,sourceCardId:copied.instanceId,sourceDefinitionId:def})]);
  const restore=()=>restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),auth).state;
  expect(restore().abilityRuntime!.roundStartDefeatObligations).toEqual(s.abilityRuntime!.roundStartDefeatObligations);
  advanceAbilityPhase(s,'round_end');expect(s.cards.find(c=>c.instanceId===copied.instanceId)?.zone).toBe('removed_from_game');
  advanceAbilityPhase(s,'round_start',s.round.roundNumber+1,undefined,'round_start_entry');
  expect(hasEffectDefeat(s,actor.id)).toBe(true);expect(hasEffectDefeat(s,originalOwner.id)).toBe(false);
  expect(hasEffectDefeat(restore(),actor.id)).toBe(true);
  const history=s.abilityRuntime!.events;const used=history.findIndex(e=>e.type==='amakusa_public_skill_used'&&e.sourceCardId===copied.instanceId);
  expect(used).toBeGreaterThan(-1);history.splice(used,1);
  expect(validEffectDefeatState(s)).toBe(false);expect(()=>restore()).toThrow();
},35_000);
const FRANK_NP='servant.frank.skill.sc-frank-3';
const bookAuth=(scope:string)=>({persistenceSecret:'frank-book-replacement-fixture',persistenceScope:scope});
type BookSession=ReturnType<typeof createMatchSession>;
function boundedBookRound(session:BookSession,round:number){
  const s=session.state;
  advanceAbilityPhase(s,'action',round);s.round.prioritySeat=1;s.round.startingSeat=1;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
  for(const p of s.players){p.vp=p.id==='p2'?35:13;p.locationId='magic_workshop';}
  s.players[0]!.locationId='miyama_town';s.players[0]!.mana=20;if(round===7)s.players[0]!.commandSpells=1;
  initializeActionTurns(s);
}
function bookSend(session:BookSession,command:Parameters<typeof session.dispatchPlayerAction>[1]){
  const result=session.dispatchPlayerAction('p1',command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
}
function payLastBookSeal(session:BookSession){
  bookSend(session,{type:'activate_ability',cardInstanceId:'p1-master.shinji.command-spell',abilityId:'command-spell.gain-mana'});
}
function settleBookRound(session:BookSession){
  const s=session.state;
  Object.assign(s.round,{activePhase:'battle',startingSeat:1,prioritySeat:7});
  for(const p of s.players)p.locationId='magic_workshop';
  expect(session.passPriority('p7').ok).toBe(true);
  expect(session.state.round.activePhase).toBe('round_end');
}
function bookPlayFrank(session:BookSession,sourceId:string){
  bookSend(session,{type:'skip_normal_move'});
  bookSend(session,{type:'stage_attack_card',cardInstanceId:sourceId,faceDown:false});
  if(!getLegalActions(session.state,'p1').some(a=>a.type==='confirm_staged_attack')){
    const companion=getLegalActions(session.state,'p1').find(a=>a.type==='stage_attack_card'&&a.faceDown&&a.cardInstanceId!==sourceId)!;
    expect(companion).toBeDefined();bookSend(session,companion);
  }
  bookSend(session,{type:'confirm_staged_attack'});
  expect(session.state.abilityRuntime!.roundStartDefeatObligations).toEqual([
    expect.objectContaining({controllerId:'p1',sourceCardId:sourceId,originRound:session.state.round.roundNumber,dueRound:session.state.round.roundNumber+1})
  ]);
}
function assertBookFrankTamper(session:BookSession,auth:ReturnType<typeof bookAuth>,field:'skillInstances'|'retiredFrankSkillInstances'){
  const s=session.state,r=s.abilityRuntime!;
  const receipt=r.events.find(e=>e.type==='servant_replaced'&&e.abilityId==='false-attendant-book.first-empty-seals')!;
  const slot=receipt.details![field]!,originalRound=receipt.roundNumber,originalSource=receipt.sourceCardId;
  // The real signed receipt is required: tamper one exact identity at a time.
  const slots=JSON.parse(slot) as string[][];
  slots[2]![0]='servant-replace-skill-999999';
  receipt.details![field]=JSON.stringify(slots);
  expect(validEffectDefeatState(s)).toBe(false);expect(()=>restoreMatchSession(session.serializeSession(),auth)).toThrow();
  receipt.details![field]=slot;
  receipt.roundNumber=originalRound!+1;
  expect(validEffectDefeatState(s)).toBe(false);receipt.roundNumber=originalRound;
  receipt.sourceCardId='forged-book';
  expect(validEffectDefeatState(s)).toBe(false);receipt.sourceCardId=originalSource;
  expect(validEffectDefeatState(s)).toBe(true);
}
it('native Book replacement into Frank binds the generated NP to its own authentic late skill slot',()=>{
  const auth=bookAuth('incoming');
  const session=targetNativeLateServant('servant.frank',77,seed=>{
    const room=createMatchSession({...auth,seed,preserveRosterOrder:true,humanPlayerIds:humans,randomizeInitialSeats:false,
      startingMasterIds:['master.shinji','master.sakura','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:referenceSevenServants});
    finishOpening(room);boundedBookRound(room,7);payLastBookSeal(room);return room;
  },settleBookRound);
  expect(session.state.players[0]!.servantCardId).toBe('servant.frank');
  const source=session.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===FRANK_NP)!;
  expect(source.instanceId).toMatch(/^servant-replace-skill-\d+$/);
  for(const viewer of ['p2','spectator:frank-book']){
    const view=JSON.stringify(session.projectToClientState(viewer));expect(view).not.toContain('servant.frank');expect(view).not.toContain(source.instanceId);
  }
  const restored=restoreMatchSession(session.serializeSession(),auth);
  boundedBookRound(restored,8);bookPlayFrank(restored,source.instanceId);
  const s=restored.state;
  expect(hasActiveRuleModifier(s,'p1','immune_to_defeat','add',{requireActivation:true})).toBe(true);
  expect(hasEffectDefeat(s,'p1')).toBe(false);
  expect(validEffectDefeatState(s)).toBe(true);
  const replay=restoreMatchSession(restored.serializeSession(),auth);
  expect(replay.state.abilityRuntime!.roundStartDefeatObligations).toEqual(s.abilityRuntime!.roundStartDefeatObligations);
  assertBookFrankTamper(restored,auth,'skillInstances');
  const events=s.abilityRuntime!.events;
  const replacementIndex=events.findIndex(e=>e.type==='servant_replaced'&&e.abilityId==='false-attendant-book.first-empty-seals');
  expect(isFrankFormalAttackSource(s,source.instanceId,'p1',8,replacementIndex)).toBe(false);
  settleBookRound(restored);const due=restored.state;
  expect(due.abilityRuntime!.cardState[source.instanceId]?.active).not.toBe(true);
  advanceAbilityPhase(due,'round_start',9,undefined,'round_start_entry');
  expect(hasEffectDefeat(due,'p1')).toBe(true);
  expect(hasEffectDefeat(restoreMatchSession(restored.serializeSession(),auth).state,'p1')).toBe(true);
},35_000);
it('native Frank NP promise survives the actual outgoing Book replacement and signed next-round defeat',()=>{
  const auth=bookAuth('outgoing');
  const session=createMatchSession({...auth,seed:77,preserveRosterOrder:true,humanPlayerIds:humans,randomizeInitialSeats:false,
    startingMasterIds:['master.shinji','master.sakura','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.frank','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
  finishOpening(session);boundedBookRound(session,7);const sourceId='p1-'+FRANK_NP;
  bookPlayFrank(session,sourceId);
  const before=restoreMatchSession(session.serializeSession(),auth);
  expect(before.state.abilityRuntime!.roundStartDefeatObligations).toHaveLength(1);
  payLastBookSeal(before);settleBookRound(before);
  const s=before.state,r=s.abilityRuntime!;
  expect(s.players[0]!.servantCardId).not.toBe('servant.frank');
  expect(s.servantOwnership?.['servant.frank']).toBeNull();
  expect(s.cards.find(c=>c.instanceId===sourceId)?.zone).toBe('removed_from_game');
  expect(r.roundStartDefeatObligations).toHaveLength(1);
  expect(validEffectDefeatState(s)).toBe(true);
  const restored=restoreMatchSession(before.serializeSession(),auth);
  assertBookFrankTamper(before,auth,'retiredFrankSkillInstances');
  const replaceIndex=r.events.findIndex(e=>e.type==='servant_replaced'&&e.abilityId==='false-attendant-book.first-empty-seals');
  expect(isFrankFormalAttackSource(s,sourceId,'p1',7,replaceIndex+1)).toBe(false);
  const live=restored.state;advanceAbilityPhase(live,'round_start',8,undefined,'round_start_entry');
  expect(hasEffectDefeat(live,'p1')).toBe(true);
  expect(live.abilityRuntime!.events.filter(e=>e.type==='round_start_player_defeat_assigned')).toHaveLength(1);
  expect(hasEffectDefeat(restoreMatchSession(restored.serializeSession(),auth).state,'p1')).toBe(true);
},35_000);