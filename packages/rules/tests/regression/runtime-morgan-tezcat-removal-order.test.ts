import { seedPaidRulerPlay } from '../acceptance/ruler-paid-play-fixture';
import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { expect, it, vi } from 'vitest';
import { advanceAbilityPhase, calculateCardPower, initializeActionTurns } from '../../src/ability/interpreter';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';
import * as combat from '../../src/core/combat-resolver';
import * as scoring from '../../src/core/scoring-resolver';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { MORGAN_AVALON_ABILITY, MORGAN_ORDINARY_SEAL } from '../../src/ability/morgan-avalon-advance';
import { MORGAN_IDEAL, MORGAN_IDEAL_RECEIPT } from '../../src/ability/morgan-ideal-removals';
import { TEZCAT_S2_ABILITY_ID, TEZCAT_S2_SOURCE_ID } from '../../src/ability/tezcat-secret-battle-plan';

it.each([true,false])('rechecks Morgan and Tezcat win removals in turn order (Morgan first: %s)',morganFirst=>{
  const auth={persistenceSecret:'morgan-tezcat-joint-match-signed-regression-private',persistenceScope:'morgan-tezcat-joint-match'};
  const roster=['servant.morgan','servant.tezcat','servant.carmilla','servant.sasaki','servant.darius','servant.stheno','servant.hassan'];
  let room=afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters,...auth,startingServantIds:roster,humanPlayerIds:Array.from({length:7},(_,i)=>'p'+(i+1)),seed:8832}));
  const s=room.state;
  const m=s.players.find(p=>p.servantCardId===roster[0])!,t=s.players.find(p=>p.servantCardId===roster[1])!;
  const send=(id:string,command:Parameters<typeof room.dispatchPlayerAction>[1])=>{
    const res=room.dispatchPlayerAction(id,command);
    expect(res.ok,JSON.stringify({id,command,rejection:res.rejection})).toBe(true);
  };
  for(let i=0;i<35&&s.round.activePhase==='round_start';i++){
    const w=s.abilityRuntime!.responseWindows[0]!;
    send(w.controllerId,{type:'decline_this_window',windowId:w.id});
  }
  expect(s.round.activePhase).toBe('preparation');
  const round=s.round.roundNumber;
  advanceAbilityPhase(s,'advance',round);
  s.round.prioritySeat=m.seat;
  const av=room.getPlayerView(m.id).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===MORGAN_AVALON_ABILITY);
  expect(av?.type).toBe('activate_ability');
  if(av?.type!=='activate_ability')throw Error('Missing Avalon');
  send(m.id,av);
  advanceAbilityPhase(s,'action',round);
  s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const p of s.players)p.locationId=p.id===m.id||p.id===t.id?'miyama_town':'shinto';
  for(const p of s.players.filter(p=>p.id===m.id||p.id===t.id)){p.mana=25;p.vp=6;}
  const pack=s.abilityRuntime!.pack;
  const top=s.cards.find(c=>c.ownerPlayerId===m.id&&c.zone==='deck'&&
    (pack.cards[c.definitionId]?.cardFace.attributes as string[]|undefined)?.includes('魔术'))!;
  expect(top).toBeDefined();
  s.cards=[top,...s.cards.filter(c=>c!==top)];
  const stage=(id:string,definitionId:string)=>{
    const card=s.cards.find(c=>c.ownerPlayerId===id&&c.definitionId===definitionId)!;
    const partner=s.cards.find(c=>c.ownerPlayerId===id&&c.zone==='hand'&&pack.cards[c.definitionId]?.cardType==='basic_attack'&&
      !(pack.cards[c.definitionId]?.cardFace.attributes as string[]|undefined)?.includes('魔术')&&c.definitionId!=='basic.preparation')!;
    expect(partner).toBeDefined();
    s.round.prioritySeat=s.players.find(p=>p.id===id)!.seat;
    send(id,{type:'skip_normal_move'});
    send(id,{type:'stage_attack_card',cardInstanceId:card.instanceId,faceDown:false});
    send(id,{type:'stage_attack_card',cardInstanceId:partner.instanceId,faceDown:false});
    send(id,{type:'confirm_staged_attack'});
  };
  initializeActionTurns(s);
  stage(m.id,MORGAN_IDEAL);
  stage(t.id,TEZCAT_S2_SOURCE_ID);
  advanceAbilityPhase(s,'battle',round);
  s.round.startingSeat=(morganFirst?m:t).seat;
  s.round.prioritySeat=t.seat;
  send(t.id,{type:'activate_ability',cardInstanceId:s.cards.find(c=>c.ownerPlayerId===t.id&&c.definitionId===TEZCAT_S2_SOURCE_ID)!.instanceId,abilityId:TEZCAT_S2_ABILITY_ID});
  expect(room.runUntilHumanInputOrStop()).toBe('human_input');
  room=restoreMatchSession(room.serializeSession(),auth);
  for(const [player,x] of [[m,1],[t,0]] as const){
    const ticket=room.getPlayerView(player.id).pendingDecision!;
    expect(ticket?.candidates).toContain('tezcat-x:'+x);
    send(player.id,{type:'choose_target',decisionId:ticket.id,selectedIds:['tezcat-x:'+x]});
  }
  // Observe the live input to the real resolver; never substitute a battle result.
  const realResolve=combat.resolveBattlefield;
  let refundedVp: number|undefined;
  const realScore=scoring.applyBattleScoring;
  const observeScoring=vi.spyOn(scoring,'applyBattleScoring').mockImplementation(state=>{
    refundedVp=state.players.find(p=>p.id===m.id)?.vp;
    return realScore(state);
  });
  let joiningAttack: { attributes: string[]; bonus: boolean }|undefined;
  const observe=vi.spyOn(combat,'resolveBattlefield').mockImplementation((state,args)=>{
    if(args.battlefieldId==='miyama_town'&&state.cards.find(c=>c.instanceId===top.instanceId)?.zone==='attack_area'){
      joiningAttack={attributes:getEffectiveCardAttributes(state,top.instanceId),
        bonus:calculateCardPower(state,top.instanceId).lines.some(line=>line.label===MORGAN_AVALON_ABILITY)};
    }
    return realResolve(state,args);
  });
  try {
    for(let i=0;i<8&&room.state.round.activePhase==='battle';i++){
      const p=room.state.players.find(p=>p.seat===room.state.round.prioritySeat)!;
      const res=room.passPriority(p.id);expect(res.ok,JSON.stringify(res.rejection)).toBe(true);
    }
  } finally {observe.mockRestore();observeScoring.mockRestore();}
  expect(refundedVp).toBe(6); // Paid 1, exactly refunded 1 before base battle scoring.
  expect(joiningAttack).toEqual({attributes:expect.arrayContaining(['魔术','宝具']),bonus:true});
  const battle=room.battleHistory.find(b=>b.battlefieldId==='miyama_town');
  expect(battle?.winnerPlayerIds).toEqual([m.id]);
  expect(room.state.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('removed_from_game');
  expect(room.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===top.instanceId)).toBe(false);
  const removed=room.state.abilityRuntime!.events.filter(e=>e.type===MORGAN_IDEAL_RECEIPT).map(e=>e.cardInstanceId);
  const played=room.state.cards.find(c=>c.ownerPlayerId===m.id&&c.definitionId===MORGAN_IDEAL)!;
  expect(removed).toContain(played.instanceId);
  expect(removed.includes(top.instanceId)).toBe(morganFirst);
});

// Put the production deck at deterministic phase/checkpoint locations. All
// seven counting cards leave play through real authored actions and results.
it.each([true,false])('the joined card can be the seventh actual removal (Morgan first: %s)', morganFirst => {
  const auth={persistenceSecret:'morgan-seventh-native-join-signed-test-secret',persistenceScope:'morgan-seventh-native-join'};
  let room=afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters,...auth,seed:8832,
    humanPlayerIds:Array.from({length:7},(_,i)=>'p'+(i+1)),
    startingServantIds:['servant.morgan','servant.tezcat','servant.carmilla','servant.sasaki','servant.darius','servant.stheno','servant.hassan']}));
  const p=room.state.players.find(p=>p.servantCardId==='servant.morgan')!;
  const foe=room.state.players.find(p=>p.servantCardId==='servant.tezcat')!;
  const send=(id:string,command:Parameters<typeof room.dispatchPlayerAction>[1])=>{
    const r=room.dispatchPlayerAction(id,command);
    expect(r.ok,JSON.stringify({id,command,rejection:r.rejection})).toBe(true);
  };
  const pick=(id:string,ids:string[])=>{
    const d=room.getPlayerView(id).pendingDecision;
    expect(d?.candidates).toEqual(expect.arrayContaining(ids));
    send(id,{type:'choose_target',decisionId:d!.id,selectedIds:ids});
  };
  const activate=(id:string,abilityId:string)=>{
    const act=room.getPlayerView(id).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===abilityId);
    if(act?.type!=='activate_ability')throw new Error('Missing '+abilityId);
    send(id,act);
  };
  for(let i=0;i<35&&room.state.round.activePhase==='round_start';i++){
    const w=room.state.abilityRuntime!.responseWindows[0]!;
    send(w.controllerId,{type:'decline_this_window',windowId:w.id});
  }
  const pack=room.state.abilityRuntime!.pack;
  const my=room.state.cards.filter(c=>c.ownerPlayerId===p.id);
  const magic=(id:string)=>(pack.cards[id]?.cardFace.attributes as string[]|undefined)?.includes('魔术');
  const basics=my.filter(c=>['hand','deck'].includes(c.zone));
  const attacks=basics.filter(c=>magic(c.definitionId));
  const prep=basics.find(c=>c.definitionId==='basic.preparation')!;
  const final=attacks.sort((a,b)=>Number(pack.cards[b.definitionId]?.cardFace.basePower)-Number(pack.cards[a.definitionId]?.cardFace.basePower))[0]!;
  const normal=[my.find(c=>c.definitionId===MORGAN_IDEAL)!,prep,...attacks.filter(c=>c!==final)];
  expect(normal.filter(Boolean)).toHaveLength(6);
  const removed=()=>room.state.abilityRuntime!.events.filter(e=>e.type===MORGAN_IDEAL_RECEIPT);
  const stage=(id:string,ids:string[])=>{
    const s=room.state;
    s.round.prioritySeat=s.players.find(p=>p.id===id)!.seat;
    for(const cid of ids){
      const c=s.cards.find(c=>c.instanceId===cid)!;
      if(c.zone==='deck'){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:id};}
    }
    send(id,{type:'skip_normal_move'});
    for(const cid of ids)send(id,{type:'stage_attack_card',cardInstanceId:cid,faceDown:false});
    send(id,{type:'confirm_staged_attack'});
  };
  // Issue the seal in an earlier Ruler round; the four later paid Avalon
  // rounds transform Morgan, so S3 cannot grant during those rounds.
  const grantState=room.state;
  advanceAbilityPhase(grantState,'action',1);
  grantState.round.prioritySeat=p.seat;
  for(const actor of grantState.players)actor.mana=25;
  initializeActionTurns(grantState);
  const ruler = seedPaidRulerPlay(grantState, p.id, 'servant.morgan.skill.sc-morgan-3');
  activate(p.id,'sc-morgan-3.ruler-binding');
  pick(p.id,room.getPlayerView(p.id).pendingDecision!.candidates.slice(0,2));
  grantState.cards.find(c => c.instanceId === ruler.instanceId)!.zone = 'skill';
  for(let round=1;round<=4;round++){
    const s=room.state;
    const actualRound=round+1;
    advanceAbilityPhase(s,'advance',actualRound);
    s.round.prioritySeat=p.seat;
    activate(p.id,MORGAN_AVALON_ABILITY);
    const fee=room.getPlayerView(p.id).pendingDecision;
    if(fee)pick(p.id,[fee.candidates.includes(MORGAN_ORDINARY_SEAL)?MORGAN_ORDINARY_SEAL:fee.candidates[0]!]);
    advanceAbilityPhase(s,'action',actualRound);
    s.round.prioritySeat=p.seat;
    s.battleResults=[];s.eventPlacements=[];s.currentSituationModifiers=[];
    for(const actor of s.players){
      actor.locationId=actor.id===p.id||round===4&&actor.id===foe.id?'miyama_town':'shinto';
      actor.mana=25;
    }
    initializeActionTurns(s);
    if(round<4)stage(p.id,normal.slice((round-1)*2,round*2).map(c=>c.instanceId));
    else{
      const finalNow=s.cards.find(c=>c.instanceId===final.instanceId)!;
      finalNow.zone='deck';finalNow.visibility={scope:'owner_only',ownerPlayerId:p.id};
      s.cards=[finalNow,...s.cards.filter(c=>c!==finalNow)];
      const plain=basics.filter(c=>!magic(c.definitionId)&&c.definitionId!=='basic.preparation')
        .sort((a,b)=>Number(pack.cards[b.definitionId]?.cardFace.basePower)-Number(pack.cards[a.definitionId]?.cardFace.basePower));
      stage(p.id,plain.slice(0,2).map(c=>c.instanceId));
      const ts2=s.cards.find(c=>c.ownerPlayerId===foe.id&&c.definitionId===TEZCAT_S2_SOURCE_ID)!;
      const partner=s.cards.filter(c=>c.ownerPlayerId===foe.id&&['hand','deck'].includes(c.zone)&&
        pack.cards[c.definitionId]?.cardType==='basic_attack')
        .sort((a,b)=>Number(pack.cards[a.definitionId]?.cardFace.basePower)-Number(pack.cards[b.definitionId]?.cardFace.basePower))[0]!;
      stage(foe.id,[ts2.instanceId,partner.instanceId]);
    }
    advanceAbilityPhase(s,'battle',actualRound);
    s.round.startingSeat=round===4&&!morganFirst?foe.seat:p.seat;
    s.round.prioritySeat=round===4?foe.seat:p.seat;
    if(round===4){
      expect(removed()).toHaveLength(6);
      send(foe.id,{type:'activate_ability',cardInstanceId:s.cards.find(c=>c.ownerPlayerId===foe.id&&c.definitionId===TEZCAT_S2_SOURCE_ID)!.instanceId,abilityId:TEZCAT_S2_ABILITY_ID});
      expect(room.runUntilHumanInputOrStop()).toBe('human_input');
      room=restoreMatchSession(room.serializeSession(),auth);
      pick(p.id,['tezcat-x:1']);pick(foe.id,['tezcat-x:0']);
    }
    for(let i=0;i<8&&room.state.round.activePhase==='battle'&&!room.projectToClientState(p.id).outcome;i++){
      const actor=room.state.players.find(p=>p.seat===room.state.round.prioritySeat)!;
      const r=room.passPriority(actor.id);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
    }
    if(round<4)expect(removed()).toHaveLength(round*2);
  }
  expect(room.battleHistory.filter(b=>b.battlefieldId==='miyama_town').at(-1)?.winnerPlayerIds).toEqual([p.id]);
  expect(removed()).toHaveLength(morganFirst?7:6);
  expect(removed().some(e=>e.cardInstanceId===final.instanceId&&e.details?.basis==='tezcat_join')).toBe(morganFirst);
  const saved=restoreMatchSession(room.serializeSession(),auth);
  const outcome=saved.projectToClientState(foe.id).outcome;
  if(morganFirst)expect(outcome).toMatchObject({kind:'winner',winnerPlayerId:p.id,reason:'morgan_ideal'});
  else expect(outcome).toBeUndefined();
});
