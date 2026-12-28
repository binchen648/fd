import { seedPaidRulerPlay } from '../acceptance/ruler-paid-play-fixture';
import { createPostOpeningSession,referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { expect,it } from 'vitest';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { morganAvalonActive, MORGAN_AVALON_ABILITY, MORGAN_ORDINARY_SEAL } from '../../src/ability/morgan-avalon-advance';

const auth={persistenceSecret:'morgan-advance-ruler-payment',persistenceScope:'morgan-advance-ruler-payment'};
const roster=['servant.morgan','servant.oberon','servant.carmilla','servant.sasaki','servant.darius','servant.stheno','servant.hassan'];
const humans=Array.from({length:7},(_,i)=>'p'+(i+1));

it.each(['eliminated-payment','transformed-use','transformed-grant'])('new ruler-seal consumption rejects %s and preserves legal history',scenario=>{
  const route='ruler-with-ordinary' as string;
  const room=createPostOpeningSession({ ...auth,startingMasterIds: referenceSevenMasters,startingServantIds:roster,preserveRosterOrder:true,humanPlayerIds:humans,seed:8832});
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
  // The two bindings came from a real source activation. Bound seat B is now
  // eliminated; retaining the historical binding is intentional (Amor can transfer it).
  const eliminated=start.players.find(p=>p.id===b)!;eliminated.status='eliminated';delete eliminated.locationId;
  const stale=own.find(q=>q.boundPlayerId===b)!,live=own.find(q=>q.boundPlayerId===a)!;
  expect(stale.spent).toBe(false);
  open(m,MORGAN_AVALON_ABILITY);
  const ticket=room.getPlayerView(m).pendingDecision!;
  if(scenario==='eliminated-payment') {
    expect(ticket.candidates).not.toContain(stale.id);
    expect(ticket.candidates).toContain(live.id);
    const before=room.getState();
    expect(room.dispatchPlayerAction(m,{type:'choose_target',decisionId:ticket.id,selectedIds:[stale.id]}).ok).toBe(false);
    expect(room.getState()).toEqual(before);
  }
  send(m,{type:'choose_target',decisionId:ticket.id,selectedIds:[MORGAN_ORDINARY_SEAL]});
  expect(start.abilityRuntime!.rulerSealBindings.find(q=>q.id===stale.id)?.spent).toBe(false);
  expect(morganAvalonActive(start,m)).toBe(true);
  advanceAbilityPhase(start,'action',round+1);start.round.prioritySeat=morgan.seat;initializeActionTurns(start);
  expect(morganAvalonActive(start,m)).toBe(true);
  if(scenario==='transformed-grant') {
    const source=seedPaidRulerPlay(start,m,'servant.morgan.skill.sc-morgan-3');
    const grant={type:'activate_ability' as const,cardInstanceId:source.instanceId,abilityId:'sc-morgan-3.ruler-binding'};
    expect(room.getPlayerView(m).legalActions.some(q=>q.type==='activate_ability'&&q.abilityId===grant.abilityId)).toBe(false);
    const before=room.getState();expect(room.dispatchPlayerAction(m,grant).ok).toBe(false);expect(room.getState()).toEqual(before);
    advanceAbilityPhase(start,'action',round+2);start.round.prioritySeat=morgan.seat;initializeActionTurns(start);
    seedPaidRulerPlay(start,m,'servant.morgan.skill.sc-morgan-3');
    expect(room.getPlayerView(m).legalActions).toContainEqual(grant);
    send(m,grant);expect(room.getPlayerView(m).pendingDecision?.candidates.length).toBeGreaterThan(0);
    return;
  }
  expect(room.getPlayerView(m).legalActions.some(q=>q.type==='use_ruler_seal_binding'&&q.bindingId===live.id)).toBe(false);
  expect(room.dispatchPlayerAction(m,{type:'use_ruler_seal_binding',bindingId:live.id}).ok).toBe(false);
  expect(start.abilityRuntime!.rulerSealBindings.find(q=>q.id===live.id)?.spent).toBe(false);
  const legacy=start.cards.find(c=>c.controllerPlayerId===m&&c.instanceId.startsWith('ruler-seal-card-'))!;
  expect(legacy).toBeDefined();
  expect(room.getPlayerView(m).legalActions.some(q=>q.type==='activate_ability'&&q.cardInstanceId===legacy.instanceId)).toBe(false);
  expect(room.dispatchPlayerAction(m,{type:'activate_ability',cardInstanceId:legacy.instanceId,abilityId:'sc-oberon-4.ruler-seal-use'}).ok).toBe(false);
  // Native Oberon is the explicit Pretender exception, not an ordinary non-Ruler grant.
  start.round.prioritySeat=oberon.seat;
  expect(room.getPlayerView(o).legalActions).toContainEqual(expect.objectContaining({type:'use_ruler_seal_binding',bindingId:foreign.id}));
  expect(room.dispatchPlayerAction(a,{type:'use_ruler_seal_binding',bindingId:foreign.id}).ok).toBe(false);
  send(o,{type:'use_ruler_seal_binding',bindingId:foreign.id});choose(o,['lock_movement']);
  expect(start.abilityRuntime!.rulerSealBindings.find(q=>q.id===foreign.id)?.spent).toBe(true);
  advanceAbilityPhase(start,'action',round+2);start.round.prioritySeat=morgan.seat;initializeActionTurns(start);
  expect(morganAvalonActive(start,m)).toBe(false);
  expect(room.getPlayerView(m).legalActions.some(q=>q.type==='use_ruler_seal_binding'&&q.bindingId===live.id)).toBe(true);
  send(m,{type:'use_ruler_seal_binding',bindingId:live.id});
  const direct=room.getPlayerView(m).pendingDecision!;
  expect(direct.candidates).toContain('lock_movement');
  send(m,{type:'choose_target',decisionId:direct.id,selectedIds:['lock_movement']});
  expect(start.abilityRuntime!.rulerSealBindings.find(q=>q.id===live.id)?.spent).toBe(true);
  expect(morganAvalonActive(start,m)).toBe(false);
});
