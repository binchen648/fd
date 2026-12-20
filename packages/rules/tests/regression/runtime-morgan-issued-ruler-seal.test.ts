import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { seedPaidRulerPlay } from '../acceptance/ruler-paid-play-fixture';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { expect, it } from 'vitest';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { createMatchSession, restoreMatchSession } from '../../src/match-session';
import { isRulerSealUseSemantic } from '../../src/ability/ruler-seal';

const auth={persistenceScope:'morgan-issued-seal-regression',persistenceSecret:'morgan-issued-seal-regression'};
const roster=['servant.morgan','servant.oberon','servant.carmilla','servant.sasaki','servant.darius','servant.stheno','servant.hassan'];
const humans=Array.from({length:7},(_,i)=>'p'+(i+1));

it.each(['accept','decline'] as const)('Morgan can use her own issued Ruler seal; only its recipient can choose the free play (%s)', mode=>{
  let room=afterKiritsuguSetup(createMatchSession({...auth,startingMasterIds:referenceSevenMasters,startingServantIds:roster,humanPlayerIds:humans,seed:8832}));
  let s=room.state;
  const morgan=s.players.find(p=>p.servantCardId==='servant.morgan')!;
  const target=s.players.find(p=>p.servantCardId==='servant.carmilla')!;
  const other=s.players.find(p=>p.servantCardId==='servant.oberon')!;
  const spectator='spectator:dev';
  const send=(p:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
    const res=room.dispatchPlayerAction(p,cmd);
    expect(res.ok,JSON.stringify({cmd,rejection:res.rejection})).toBe(true);
  };
  const choose=(p:string,ids:string[])=>{
    const decision=room.getPlayerView(p).pendingDecision!;
    expect(decision?.candidates).toEqual(expect.arrayContaining(ids));
    send(p,{type:'choose_target',decisionId:decision.id,selectedIds:ids});
  };
  const open=(p:string,id:string)=>{
    const action=room.getPlayerView(p).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===id);
    expect(action,JSON.stringify({id,actions:room.getPlayerView(p).legalActions})).toBeDefined();
    send(p,action!);
  };
  for(let i=0;i<35&&s.round.activePhase==='round_start';i++){
    const w=s.abilityRuntime!.responseWindows[0]!;
    expect(w).toBeDefined(); send(w.controllerId,{type:'decline_this_window',windowId:w.id});
  }
  const round=s.round.roundNumber;
  advanceAbilityPhase(s,'action',round);
  s.round.prioritySeat=morgan.seat;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const p of s.players){p.locationId='magic_workshop';p.mana=0;}
  s.players.find(p=>p.id===target.id)!.locationId='miyama_town';
  initializeActionTurns(s);
  const attack=s.cards.find(c=>c.ownerPlayerId===target.id&&['hand','deck'].includes(c.zone)&&
    s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&
    Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost)>0)!;
  expect(attack).toBeDefined();
  attack.zone='hand';attack.visibility={scope:'owner_only',ownerPlayerId:target.id};
  seedPaidRulerPlay(s, morgan.id, 'servant.morgan.skill.sc-morgan-3');
  open(morgan.id,'sc-morgan-3.ruler-binding');
  choose(morgan.id,[target.id,other.id]);
  const useCard=s.cards.find(c=>c.controllerPlayerId===morgan.id&&s.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some(isRulerSealUseSemantic))!;
  expect(useCard).toMatchObject({ownerPlayerId:morgan.id,controllerPlayerId:morgan.id,zone:'skill'});
  const use=s.abilityRuntime!.pack.cards[useCard.definitionId]!.abilities.find(isRulerSealUseSemantic)!;
  expect(room.dispatchPlayerAction(other.id,{type:'activate_ability',cardInstanceId:useCard.instanceId,abilityId:use.id}).ok).toBe(false);
  open(morgan.id,use.id);
  choose(morgan.id,['free_play_reward']);
  choose(morgan.id,[target.id]);
  const ticket=room.getPlayerView(target.id).pendingDecision!;
  expect(ticket?.candidates).toContain(attack.instanceId);
  for(const viewer of [morgan.id,other.id,spectator]){
    expect(room.getPlayerView(viewer).pendingDecision).toBeUndefined();
    expect(room.projectToClientState(viewer).interactionWindows.some(w=>w.id===ticket.id)).toBe(false);
  }
  room=restoreMatchSession(room.serializeSession(),auth); s=room.state;
  const response={type:'choose_target' as const,decisionId:ticket.id,selectedIds:mode==='accept'?[attack.instanceId]:[]};
  const unchanged=room.getState();
  expect(room.dispatchPlayerAction(morgan.id,response).ok).toBe(false);
  expect(room.getState()).toEqual(unchanged);
  send(target.id,response);
  expect(room.dispatchPlayerAction(target.id,response).ok).toBe(false);
  expect(s.players.find(p=>p.id===target.id)?.mana).toBe(0);
  expect(s.cards.find(c=>c.instanceId===attack.instanceId)?.zone).toBe(mode==='accept'?'attack_area':'hand');
  const before=s.players.find(p=>p.id===morgan.id)!.vp;
  const binding=s.abilityRuntime!.rulerSealBindings!.find(b=>b.issuerPlayerId===morgan.id&&b.boundPlayerId===target.id)!;
  expect(binding.spent).toBe(true);
  expect(s.abilityRuntime!.rulerSealBindings!.find(b=>b.issuerPlayerId===morgan.id&&b.boundPlayerId===other.id)?.spent).toBe(false);
  advanceAbilityPhase(s,'battle',round);
  s.round.prioritySeat=s.players[0]!.seat;
  for(let i=0;i<7&&s.round.activePhase==='battle';i++) {
    const p=s.players.find(p=>p.seat===s.round.prioritySeat)!;
    const result=room.passPriority(p.id);
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  if(s.round.activePhase==='battle') expect(room.runUntilHumanInputOrRoundEnd()).toBe('round_end');
  expect(room.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toEqual([target.id]);
  const end=restoreMatchSession(room.serializeSession(),auth);
  const rewards=end.state.abilityRuntime!.events.filter(e=>e.abilityId===use.id&&e.type==='victory_points_adjusted');
  expect(rewards).toMatchObject([{playerId:morgan.id,delta:2}]);
  expect(end.state.players.find(p=>p.id===morgan.id)!.vp).toBe(before+2);
  expect(end.state.abilityRuntime!.pendingRulerSealRewards).toEqual([]);
});
it('spends exactly two Morgan-issued seals for independent movement and lock effects, with a restorable private destination', ()=>{
  let room=afterKiritsuguSetup(createMatchSession({...auth,startingMasterIds:referenceSevenMasters,startingServantIds:roster,humanPlayerIds:humans,seed:8832}));
  let s=room.state;
  const ids={
    morgan:s.players.find(p=>p.servantCardId==='servant.morgan')!,
    locked:s.players.find(p=>p.servantCardId==='servant.carmilla')!,
    moved:s.players.find(p=>p.servantCardId==='servant.oberon')!,
  };
  const player=(n:keyof typeof ids)=>s.players.find(p=>p.id===ids[n].id)!;
  const m=ids.morgan.id, a=ids.locked.id, b=ids.moved.id;
  const send=(actor:string,cmd:Parameters<typeof room.dispatchPlayerAction>[1])=>{
    const result=room.dispatchPlayerAction(actor,cmd);
    expect(result.ok,JSON.stringify({cmd,rejection:result.rejection})).toBe(true);
  };
  const open=(actor:string,abilityId:string)=>{
    const action=room.getPlayerView(actor).legalActions.find(a=>a.type==='activate_ability'&&a.abilityId===abilityId);
    expect(action,JSON.stringify(room.getPlayerView(actor).legalActions)).toBeDefined();
    if(!action||action.type!=='activate_ability')throw new Error('Missing activation');
    send(actor,action);
  };
  const select=(actor:string,selectedIds:string[])=>{
    const ticket=room.getPlayerView(actor).pendingDecision!;
    expect(ticket?.candidates).toEqual(expect.arrayContaining(selectedIds));
    send(actor,{type:'choose_target',decisionId:ticket.id,selectedIds});
  };
  for(let i=0;i<35&&s.round.activePhase==='round_start';i++){
    const w=s.abilityRuntime!.responseWindows[0]!;
    expect(w).toBeDefined();send(w.controllerId,{type:'decline_this_window',windowId:w.id});
  }
  const round=s.round.roundNumber;
  advanceAbilityPhase(s,'action',round);s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const p of s.players){p.locationId='magic_workshop';p.mana=16;}
  initializeActionTurns(s);
  s.round.prioritySeat=player('locked').seat;
  const preLock=room.getPlayerView(a).legalActions.find(move=>move.type==='normal_move');
  expect(preLock).toBeDefined();
  if(!preLock||preLock.type!=='normal_move')throw new Error('No normal route in checkpoint');
  s.round.prioritySeat=player('morgan').seat;
  const ordinary=player('morgan').commandSpells;
  seedPaidRulerPlay(s, m, 'servant.morgan.skill.sc-morgan-3');
  open(m,'sc-morgan-3.ruler-binding');
  select(m,[a,b]);
  const useCard=s.cards.find(c=>c.controllerPlayerId===m&&s.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some(isRulerSealUseSemantic))!;
  const use=s.abilityRuntime!.pack.cards[useCard.definitionId]!.abilities.find(isRulerSealUseSemantic)!;
  open(m,use.id);select(m,['lock_movement']);select(m,[a]);
  expect(player('locked').locationId).toBe('magic_workshop');
  expect(player('morgan').commandSpells).toBe(ordinary);
  open(m,use.id);select(m,['move']);
  expect(room.getPlayerView(m).pendingDecision?.candidates).toEqual([b]);
  select(m,[b]);
  const ticket=room.getPlayerView(m).pendingDecision!;
  expect(ticket.candidates).toEqual(['miyama_town','shinto']);
  for(const viewer of [a,b,'spectator:dev'])expect(room.getPlayerView(viewer).pendingDecision).toBeUndefined();
  room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
  expect(room.getPlayerView(m).pendingDecision).toEqual(ticket);
  const before=room.getState();
  const move=(actor:string,to:string)=>room.dispatchPlayerAction(actor,{type:'choose_target',decisionId:ticket.id,selectedIds:[to]});
  expect(move(b,'shinto').ok).toBe(false);
  expect(move(m,'magic_workshop').ok).toBe(false);
  expect(room.getState()).toEqual(before);
  expect(move(m,'shinto').ok).toBe(true);
  expect(move(m,'shinto').ok).toBe(false);
  expect(player('moved').locationId).toBe('shinto');
  expect(player('moved').mana).toBe(16);
  expect(player('morgan').commandSpells).toBe(ordinary);
  const spent=s.abilityRuntime!.rulerSealBindings!.filter(x=>x.issuerPlayerId===m&&x.spent);
  expect(spent.map(x=>x.boundPlayerId)).toEqual([a,b]);
  expect(new Set(spent.map(x=>x.id)).size).toBe(2);
  expect(room.getPlayerView(m).legalActions.some(x=>x.type==='activate_ability'&&x.abilityId===use.id)).toBe(false);
  s.round.prioritySeat=player('locked').seat;
  expect(room.getPlayerView(a).legalActions.some(x=>x.type==='normal_move')).toBe(false);
  expect(room.getPlayerView(a).legalActions.some(x=>x.type==='skip_normal_move')).toBe(true);
  expect(room.dispatchPlayerAction(a,preLock).ok).toBe(false);
  expect(player('locked').locationId).toBe('magic_workshop');
  advanceAbilityPhase(s,'action',round+1);
  s.round.prioritySeat=player('locked').seat;initializeActionTurns(s);
  expect(room.getPlayerView(a).legalActions).toContainEqual(preLock);
});
