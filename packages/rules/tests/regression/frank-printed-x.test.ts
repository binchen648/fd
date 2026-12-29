import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, dispatchAbilityCommand, getLegalActions, initializeActionTurns,committedPrintedAttackManaForPlayers } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { drawBeasts,validBeastCustodyForRestore } from '../../src/ability/chaos-beast-deck';
import { validTemporaryAttackState } from '../../src/ability/temporary-attacks';
import { hasCommittedFaceUpAttackPlayFact } from '../../src/ability/attack-entry-facts';
import { finishOpening,humans } from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'frank-printed-x',persistenceScope:'frank-printed-x'};

it('records only the actually chosen native Beast and Babylon X in the existing formal attack facts, restores and rejects forged fields',()=>{
  const session=createMatchSession({...auth,seed:220,preserveRosterOrder:true,humanPlayerIds:humans,startingMasterIds:['master.chaos','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.gil','servant.nursery','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki'],randomizeInitialSeats:false});
  finishOpening(session);
  const s=session.state, actor=s.players[0]!,pid=actor.id;
  const send=(command:Parameters<typeof dispatchAbilityCommand>[2])=>{
    const result=dispatchAbilityCommand(s,pid,command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  actor.mana=20;actor.locationId='miyama_town';s.eventPlacements=[];s.currentSituationModifiers=[];
  // Bound the available cards using the real side-pool draw writer, never manufacture a Beast identity.
  drawBeasts(s,pid,15);
  advanceAbilityPhase(s,'advance',s.round.roundNumber);s.round.prioritySeat=actor.seat;
  const provider=s.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId==='master.chaos.skill.s1')!;
  const beast=s.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId==='master.chaos.skill.s12')!;
  const choose=(ids:string[])=>{
    const d=s.abilityRuntime!.pendingDecision!;
    expect(d.candidates).toEqual(expect.arrayContaining(ids));
    send({type:'choose_target',decisionId:d.id,selectedIds:ids});
  };
  send({type:'activate_ability',cardInstanceId:provider.instanceId,abilityId:'chaos.s1.play-beast'});
  choose([beast.instanceId]);choose(['x:2']);
  const payment=s.abilityRuntime!.pendingDecision!;expect(payment.min).toBe(2);choose(payment.candidates.slice(0,2));
  const history=()=>s.abilityRuntime!.attackPlayFacts!;
  expect(history().find(f=>f.instanceId===beast.instanceId)).toMatchObject({printedX:2});
  const gil=s.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId==='servant.gil.skill.sc-gil-2')!;
  s.round.activePhase='action';s.round.prioritySeat=actor.seat;initializeActionTurns(s);
  s.players[0]!.mana=20;send({type:'skip_normal_move'});
  send({type:'stage_attack_card',cardInstanceId:gil.instanceId,faceDown:false});choose(['gil-babylon:7']);
  if(!getLegalActions(s,pid).some(a=>a.type==='confirm_staged_attack')){
    const dark=getLegalActions(s,pid).find(a=>a.type==='stage_attack_card'&&a.faceDown&&a.cardInstanceId!==gil.instanceId)!;
    expect(dark).toBeDefined();send(dark);
  }
  send({type:'confirm_staged_attack'});
  expect(history().find(f=>f.instanceId===gil.instanceId)).toMatchObject({printedX:3});
  expect(hasCommittedFaceUpAttackPlayFact(s,s.cards.find(c=>c.instanceId===gil.instanceId)!)).toBe(true);
  expect(validTemporaryAttackState(s)).toBe(true);
  const printed=history().reduce((sum,f)=>sum+(f.printedX??Number(s.abilityRuntime!.pack.cards[f.definitionId]!.cardFace.cost)),0);
  expect(committedPrintedAttackManaForPlayers(s,new Set([pid]))).toBe(printed);
  const restore=()=>restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),auth).state;
  expect(restore().abilityRuntime!.attackPlayFacts).toEqual(history());
  const row=history().find(f=>f.instanceId===gil.instanceId)!;
  row.printedX=4;expect(validTemporaryAttackState(s)).toBe(false);expect(()=>restore()).toThrow();row.printedX=3;
  row.printedX=1;expect(()=>restore()).toThrow();expect(committedPrintedAttackManaForPlayers(s,new Set([pid]))).toBeUndefined();row.printedX=3;
  delete row.printedX;expect(()=>restore()).toThrow();
  expect(committedPrintedAttackManaForPlayers(s,new Set([pid]))).toBeUndefined();
  row.printedX=3;
  const beastFact=history().find(f=>f.instanceId===beast.instanceId)!;
  beastFact.printedX=0;expect(validTemporaryAttackState(s)).toBe(false);beastFact.printedX=2;
  beastFact.printedX=1;expect(()=>restore()).toThrow();expect(committedPrintedAttackManaForPlayers(s,new Set([pid]))).toBeUndefined();beastFact.printedX=2;
  delete beastFact.printedX;expect(()=>restore()).toThrow();beastFact.printedX=2;
  const r=s.abilityRuntime!;
  const gilReceipt=r.events.find(e=>e.type==='babylon_printed_x_committed'&&e.cardInstanceId===gil.instanceId)!;
  const beastReceipt=r.events.find(e=>e.type==='definition_side_deck_played'&&e.cardInstanceId===beast.instanceId)!;
  expect(gilReceipt.details?.option).toBe('gil-babylon:7');expect(beastReceipt.details?.chosenX).toBe('2');
  r.events.push({...gilReceipt});expect(()=>restore()).toThrow();r.events.pop();
  const gd=gilReceipt.details!,bd=beastReceipt.details!;
  const oldSeq=gd.playSequence;gd.playSequence=String(Number(oldSeq)+1000);expect(()=>restore()).toThrow();gd.playSequence=oldSeq;
  const oldRound=gilReceipt.roundNumber;gilReceipt.roundNumber=Number(oldRound)+1;expect(()=>restore()).toThrow();gilReceipt.roundNumber=oldRound;
  const oldActor=gilReceipt.playerId;gilReceipt.playerId=s.players[1]!.id;expect(()=>restore()).toThrow();gilReceipt.playerId=oldActor;
  const oldIndex=bd.attackPlayIndex;bd.attackPlayIndex=gd.attackPlayIndex;expect(()=>restore()).toThrow();bd.attackPlayIndex=oldIndex;
  // Receipt-only loss is also caught by the independently committed processed-key witness.
  const eventIndex=r.events.indexOf(gilReceipt);r.events.splice(eventIndex,1);delete row.printedX;
  expect(()=>restore()).toThrow();r.events.splice(eventIndex,0,gilReceipt);row.printedX=3;
  // Genuine old format: no new receipt/index/processed keys, no printedX. Restore is compatible;
  // S2 cannot guess the missing historic numeric X from current state.
  const events=r.events,keys=r.processedEvents;
  r.events=events.filter(e=>e!==gilReceipt).map(e=>e===beastReceipt?{...e,details:{round:bd.round,playSequence:bd.playSequence,chosenX:bd.chosenX}}:e);
  r.processedEvents=keys.filter(k=>!k.startsWith('committed-attack-proof:x:'));
  delete row.printedX;delete beastFact.printedX;
  expect(restore().abilityRuntime!.attackPlayFacts?.find(f=>f.instanceId===gil.instanceId)?.printedX).toBeUndefined();
  expect(committedPrintedAttackManaForPlayers(s,new Set([pid]))).toBeUndefined();
  r.events=events;r.processedEvents=keys;row.printedX=3;beastFact.printedX=2;
  const fixed=history().find(f=>f.instanceId!==gil.instanceId&&f.instanceId!==beast.instanceId);
  if(fixed){fixed.printedX=1;expect(validTemporaryAttackState(s)).toBe(false);delete fixed.printedX;}
  // Resetting live payment and flags cannot erase the original chosen printed X.
  s.abilityRuntime!.cardState[gil.instanceId]!.paidManaOnPlay=0;
  s.abilityRuntime!.cardState[beast.instanceId]!.paidManaOnPlay=0;
  expect(history().map(f=>f.printedX).filter(x=>x!==undefined)).toEqual([2,3]);
  expect(committedPrintedAttackManaForPlayers(s,new Set([pid]))).toBe(printed);
  expect(validTemporaryAttackState(s)).toBe(true);
  // Native Nursery really plays then loses against the already-committed X attacks.
  // Its true restart writer clears this attempt's attack ledger but preserves old receipts.
  const peer=s.players[1]!,nursery=s.cards.find(c=>c.ownerPlayerId===peer.id&&c.definitionId==='servant.nursery.skill.sc-nursery-1')!;
  peer.locationId='miyama_town';peer.mana=20;
  s.players[0]!.locationId='miyama_town';
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
  Object.assign(s.round,{activePhase:'action',prioritySeat:peer.seat,startingSeat:peer.seat});initializeActionTurns(s);
  const peerSend=(command:Parameters<typeof dispatchAbilityCommand>[2])=>{
    const result=dispatchAbilityCommand(s,peer.id,command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  };
  peerSend({type:'skip_normal_move'});peerSend({type:'stage_attack_card',cardInstanceId:nursery.instanceId,faceDown:false});
  if(!getLegalActions(s,peer.id).some(a=>a.type==='confirm_staged_attack')){
    const companion=getLegalActions(s,peer.id).find(a=>a.type==='stage_attack_card'&&a.faceDown&&a.cardInstanceId!==nursery.instanceId)!;
    expect(companion).toBeDefined();peerSend(companion);
  }
  peerSend({type:'confirm_staged_attack'});
  const oldFact={...history().find(f=>f.instanceId===gil.instanceId)!};
  for(const p of s.players.slice(2)){p.status='eliminated';delete p.locationId;}
  s.round.startingSeat=s.players[0]!.seat;s.round.prioritySeat=peer.seat;
  const progress={movement:'skipped',regularPlay:'complete'};
  Object.assign(s.modeState!,{actionTurns:{version:1,round:s.round.roundNumber,byPlayer:{[pid]:progress,[peer.id]:progress}}});
  session.advanceToNextDecision();expect(s.round.activePhase).toBe('battle');
  (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  expect(s.round).toMatchObject({roundNumber:oldFact.round,activePhase:'preparation'});
  expect(s.cards.find(c=>c.instanceId===beast.instanceId)).toMatchObject({zone:'definition_side_discard',visibility:{scope:'owner_only',ownerPlayerId:pid}});
  expect(s.abilityRuntime!.cardState[beast.instanceId]).toMatchObject({active:false,faceDown:true});
  expect(validBeastCustodyForRestore(s)).toBe(true);
  expect(s.abilityRuntime!.events.filter(e=>e.type==='round_restarted_from_preparation')).toHaveLength(1);
  expect(committedPrintedAttackManaForPlayers(s,new Set([pid]))).toBe(0);
  expect(restore().abilityRuntime!.attackPlayFacts??[]).toEqual([]);
  (s.abilityRuntime!.attackPlayFacts??=[]).push(oldFact);
  expect(()=>restore()).toThrow();s.abilityRuntime!.attackPlayFacts!.pop();
},35_000);

it('counts the actual current-round play and excludes the previously played persistent Nursery attack',()=>{
  const session=createMatchSession({seed:31,preserveRosterOrder:true,humanPlayerIds:humans,startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],startingServantIds:['servant.nursery','servant.kintoki','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.drake'],randomizeInitialSeats:false});
  finishOpening(session);
  const s=session.state,oldActor=s.players[0]!,newActor=s.players[1]!;
  for(const p of s.players){p.mana=20;p.locationId='miyama_town';}
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
  const play=(actorId:string,sourceId:string)=>{
    const p=s.players.find(p=>p.id===actorId)!;
    Object.assign(s.round,{activePhase:'action',prioritySeat:p.seat,startingSeat:p.seat});
    initializeActionTurns(s);
    const send=(command:Parameters<typeof dispatchAbilityCommand>[2])=>{
      const result=dispatchAbilityCommand(s,actorId,command);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
    };
    send({type:'skip_normal_move'});
    send({type:'stage_attack_card',cardInstanceId:sourceId,faceDown:false});
    if(!getLegalActions(s,actorId).some(a=>a.type==='confirm_staged_attack')){
      const dark=getLegalActions(s,actorId).find(a=>a.type==='stage_attack_card'&&a.faceDown&&a.cardInstanceId!==sourceId)!;
      expect(dark).toBeDefined();send(dark);
    }
    send({type:'confirm_staged_attack'});
  };
  const nursery=s.cards.find(c=>c.ownerPlayerId===oldActor.id&&c.definitionId==='servant.nursery.skill.sc-nursery-1')!;
  const ids=new Set([oldActor.id,newActor.id]);
  play(oldActor.id,nursery.instanceId);
  expect(s.abilityRuntime!.attackPlayFacts!.some(f=>f.instanceId===nursery.instanceId&&f.round===1)).toBe(true);
  expect(committedPrintedAttackManaForPlayers(s,ids)).toBeGreaterThan(0);
  advanceAbilityPhase(s,'preparation',2);
  expect(s.cards.find(c=>c.instanceId===nursery.instanceId)?.zone).toBe('attack_area');
  expect(s.abilityRuntime!.cardState[nursery.instanceId]).toMatchObject({active:true,playedRound:1});
  expect(committedPrintedAttackManaForPlayers(s,ids)).toBe(0);
  const basic=s.cards.find(c=>c.ownerPlayerId===newActor.id&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost)>0)!;
  expect(basic).toBeDefined();basic.zone='hand';basic.visibility={scope:'owner_only',ownerPlayerId:newActor.id};
  play(newActor.id,basic.instanceId);
  const facts=s.abilityRuntime!.attackPlayFacts!;
  expect(facts.every(f=>f.playerId===newActor.id&&f.round===2)).toBe(true);
  expect(committedPrintedAttackManaForPlayers(s,ids)).toBe(facts.reduce((sum,f)=>sum+Number(s.abilityRuntime!.pack.cards[f.definitionId]!.cardFace.cost),0));
  expect(committedPrintedAttackManaForPlayers(s,new Set([oldActor.id]))).toBe(0);
});
