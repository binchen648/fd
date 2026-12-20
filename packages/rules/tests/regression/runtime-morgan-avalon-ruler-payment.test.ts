import { seedPaidRulerPlay } from '../acceptance/ruler-paid-play-fixture';
import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { expect,it } from 'vitest';
import { advanceAbilityPhase, calculateCardPower, initializeActionTurns } from '../../src/ability/interpreter';
import { morganAvalonActive, MORGAN_AVALON_ABILITY, MORGAN_ORDINARY_SEAL } from '../../src/ability/morgan-avalon-advance';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { getEffectiveCardAttributes } from '../../src/ability/card-instance-state';

const auth={persistenceSecret:'morgan-advance-ruler-payment',persistenceScope:'morgan-advance-ruler-payment'};
const roster=['servant.morgan','servant.oberon','servant.carmilla','servant.sasaki','servant.darius','servant.stheno','servant.hassan'];
const humans=Array.from({length:7},(_,i)=>'p'+(i+1));

it.each(['ruler-only','ruler-with-ordinary','ordinary'] as const)('spends only the chosen S2 seal after a private signed restore (%s)',route=>{
  let room=afterKiritsuguSetup(createMatchSession({ startingMasterIds: referenceSevenMasters,...auth,startingServantIds:roster,humanPlayerIds:humans,seed:8832}));
  const start=room.state;
  const morgan=start.players.find(p=>p.servantCardId==='servant.morgan')!;
  const oberon=start.players.find(p=>p.servantCardId==='servant.oberon')!;
  const bound=start.players.filter(p=>p.id!==morgan.id&&p.id!==oberon.id).slice(0,2);
  const m=morgan.id,o=oberon.id,[a,b]=bound.map(p=>p.id) as [string,string];
  const send=(p:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
    const result=room.dispatchPlayerAction(p,cmd);expect(result.ok,JSON.stringify({cmd,rejection:result.rejection})).toBe(true);
  };
  const open=(p:string,id:string)=>{
    const v=room.getPlayerView(p).legalActions.find(q=>q.type==='activate_ability'&&q.abilityId===id);
    expect(v).toBeDefined();if(!v||v.type!=='activate_ability')throw new Error('Missing requested activation');send(p,v);
  };
  const choose=(p:string,selectedIds:string[])=>{
    const d=room.getPlayerView(p).pendingDecision!;expect(d?.candidates).toEqual(expect.arrayContaining(selectedIds));
    send(p,{type:'choose_target',decisionId:d.id,selectedIds});
  };
  for(let i=0;i<35&&start.round.activePhase==='round_start';i++){
    const w=start.abilityRuntime!.responseWindows[0]!;
    expect(w).toBeDefined();send(w.controllerId,{type:'decline_this_window',windowId:w.id});
  }
  const round=start.round.roundNumber;
  advanceAbilityPhase(start,'action',round);
  start.eventPlacements=[];start.currentSituationModifiers=[];
  for(const p of start.players){p.mana=20;p.locationId='magic_workshop';}
  initializeActionTurns(start);
  start.round.prioritySeat=morgan.seat;
  seedPaidRulerPlay(start, m, 'servant.morgan.skill.sc-morgan-3');
  open(m,'sc-morgan-3.ruler-binding');choose(m,[a,b]);
  start.round.prioritySeat=oberon.seat;
  const binding=start.cards.find(c=>c.ownerPlayerId===o&&c.definitionId==='servant.oberon.skill.sc-oberon-3')!;
  const basic=start.cards.find(c=>c.ownerPlayerId===o&&['hand','deck'].includes(c.zone)&&
    start.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
  basic.zone='hand';basic.visibility={scope:'owner_only',ownerPlayerId:o};
  send(o,{type:'skip_normal_move'});
  for(const c of [binding,basic]) send(o,{type:'stage_attack_card',cardInstanceId:c.instanceId,faceDown:false});
  send(o,{type:'confirm_staged_attack'});
  open(o,'sc-oberon-3.ruler-binding');choose(o,[a,b]);
  advanceAbilityPhase(start,'advance',round+1);
  start.round.prioritySeat=morgan.seat;
  start.players.find(p=>p.id===m)!.commandSpells=route==='ruler-only'?0:2;
  const beforeSpells=start.players.find(p=>p.id===m)!.commandSpells;
  const bindings=start.abilityRuntime!.rulerSealBindings!;
  const own=bindings.filter(q=>q.issuerPlayerId===m);
  const foreign=bindings.find(q=>q.issuerPlayerId===o&&q.boundPlayerId===a)!;
  expect(own).toHaveLength(2);expect(foreign).toBeDefined();
  const rawHistory=structuredClone(start.abilityRuntime!.rulerSealBindingHistory);
  open(m,MORGAN_AVALON_ABILITY);
  const ticket=room.getPlayerView(m).pendingDecision!;
  expect(ticket?.candidates).toEqual([...(beforeSpells>0?[MORGAN_ORDINARY_SEAL]:[]),...own.map(b=>b.id)]);
  expect(morganAvalonActive(start,m)).toBe(false);
  expect(start.players.find(p=>p.id===m)!.commandSpells).toBe(beforeSpells);
  const projected=room.projectToClientState(m).interactionWindows.find(w=>w.id===ticket.id);
  expect(projected).toMatchObject({ title:'来自止境：选择支付一枚令咒',min:1,max:1 });
  expect(projected?.candidates?.filter(c=>c.label.startsWith('裁决者令咒'))).toHaveLength(2);
  for(const p of [a,b,o,'spectator:dev']){
    expect(room.getPlayerView(p).pendingDecision).toBeUndefined();
    expect(room.projectToClientState(p).interactionWindows.some(w=>w.id===ticket.id)).toBe(false);
  }
  room=restoreMatchSession(room.serializeSession(),auth);
  expect(room.getPlayerView(m).pendingDecision).toEqual(ticket);
  const before=room.getState();
  const chosen=route==='ordinary'?MORGAN_ORDINARY_SEAL:own[1]!.id;
  const pay=(p:string,selectedIds:string[])=>room.dispatchPlayerAction(p,{type:'choose_target',decisionId:ticket.id,selectedIds});
  expect(pay(a,[chosen]).ok).toBe(false);
  for(const ids of [[],[own[0]!.id,own[1]!.id],[foreign.id],['ruler-seal-forged']])expect(pay(m,ids).ok).toBe(false);
  if(route==='ruler-only')expect(pay(m,[MORGAN_ORDINARY_SEAL]).ok).toBe(false);
  expect(room.getState()).toEqual(before);
  const result=pay(m,[chosen]);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  expect(pay(m,[chosen]).ok).toBe(false);
  const end=restoreMatchSession(room.serializeSession(),auth), s=end.state;
  expect(s.players.find(p=>p.id===m)!.commandSpells).toBe(beforeSpells-(route==='ordinary'?1:0));
  expect(s.abilityRuntime!.rulerSealBindings!.filter(q=>q.spent).map(q=>q.id)).toEqual(route==='ordinary'?[]:[chosen]);
  expect(s.abilityRuntime!.rulerSealBindingHistory).toEqual(rawHistory);
  expect(s.abilityRuntime!.pendingRulerSealRewards).toEqual([]);
  expect(s.players.find(p=>p.id===b)?.locationId).toBe('magic_workshop');
  expect(morganAvalonActive(s,m)).toBe(true);
  const receipts=s.abilityRuntime!.events.filter(e=>e.type==='morgan_avalon_seal_paid');
  expect(receipts).toHaveLength(1);
  if(route!=='ordinary')expect(receipts[0]?.details).toMatchObject({rulerSealId:chosen,boundPlayerId:b});
  expect(end.getPlayerView(m).legalActions.some(q=>q.type==='activate_ability'&&q.abilityId===MORGAN_AVALON_ABILITY)).toBe(false);
  // S2 alone does not reveal the package; an actual S1 play does.
  advanceAbilityPhase(s,'action',round+1);
  s.round.prioritySeat=morgan.seat;s.eventPlacements=[];s.currentSituationModifiers=[];
  const actor=s.players.find(p=>p.id===m)!;actor.mana=20;actor.locationId='miyama_town';
  initializeActionTurns(s);
  const s1=s.cards.find(c=>c.ownerPlayerId===m&&c.definitionId==='servant.morgan.skill.sc-morgan-1')!;
  const magic=s.cards.find(c=>c.ownerPlayerId===m&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&
    (s.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.attributes as string[]).includes('魔术'))!;
  expect(magic).toBeDefined();magic.zone='hand';magic.visibility={scope:'owner_only',ownerPlayerId:m};
  room=end;
  send(m,{type:'skip_normal_move'});
  send(m,{type:'stage_attack_card',cardInstanceId:s1.instanceId,faceDown:false});
  send(m,{type:'stage_attack_card',cardInstanceId:magic.instanceId,faceDown:false});
  send(m,{type:'confirm_staged_attack'});
  expect(end.projectToClientState(m).view.players.find(p=>p.id===m)?.servantPackage?.class).toBe('Berserker');
  expect(getEffectiveCardAttributes(s,magic.instanceId)).toContain('宝具');
  expect(calculateCardPower(s,magic.instanceId).lines.some(line=>line.label===MORGAN_AVALON_ABILITY)).toBe(true);
  advanceAbilityPhase(s,'round_start',round+2);
  expect(morganAvalonActive(s,m)).toBe(false);
});