import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, dispatchAbilityCommand, getLegalActions, initializeActionTurns } from '../../src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../src/ability/color-token';
import { drawBeasts,validBeastCustodyForRestore } from '../../src/ability/chaos-beast-deck';
import { finishOpening,humans } from '../acceptance/seven-roster-test-helpers';

const auth={persistenceSecret:'nursery-beast-restart',persistenceScope:'nursery-beast-restart'};

it('returns a genuinely played Beast to its own private discard on a native Nursery same-round restart',()=>{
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
  const gil=s.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId==='servant.gil.skill.sc-gil-2')!;
  s.round.activePhase='action';s.round.prioritySeat=actor.seat;initializeActionTurns(s);
  s.players[0]!.mana=20;send({type:'skip_normal_move'});
  send({type:'stage_attack_card',cardInstanceId:gil.instanceId,faceDown:false});choose(['gil-babylon:7']);
  if(!getLegalActions(s,pid).some(a=>a.type==='confirm_staged_attack')){
    const dark=getLegalActions(s,pid).find(a=>a.type==='stage_attack_card'&&a.faceDown&&a.cardInstanceId!==gil.instanceId)!;
    expect(dark).toBeDefined();send(dark);
  }
  send({type:'confirm_staged_attack'});
  // Native Nursery really plays then loses against the already-committed attacks.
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
  const restored=restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())),auth).state;
  expect(restored.cards.find(c=>c.instanceId===beast.instanceId)).toMatchObject({zone:'definition_side_discard',visibility:{scope:'owner_only',ownerPlayerId:pid}});
  expect(validBeastCustodyForRestore(restored)).toBe(true);
  expect(restored.abilityRuntime!.attackPlayFacts??[]).toEqual([]);
},35_000);
