import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase } from '../../src/ability/interpreter';
import { HeuristicPolicy } from '../../src/ai/heuristic-policy';
import { createAiPublicMemory } from '../../src/ai/types';
import { currentIndiaCycle, publicIndiaId, prepareEraCycle, takeExpansion, commitIndiaRoundCleanup, currentEraValue, indiaJudgmentPower } from '../../src/ability/peperoncino-era-cycle';

function ready(withChaos=false, withMusashi=false) {
  const master='master.peperoncino';
  const auth={persistenceSecret:'pepe-admission',persistenceScope:'pepe-admission'};
  const seats=['p1','p2','p3','p4','p5','p6','p7'];
  const servants=Object.entries(pack.rules.decks).filter(([,deck])=>deck.length===12).slice(0,7).map(([id])=>id);
  if(withMusashi && !servants.includes('servant.musashi')) servants[0]='servant.musashi';
  const masters=[master,withChaos?'master.chaos':'master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
  expect(pack.masters.map(m=>m.id)).toContain(master);
  const m=new MatchSession({...auth,seed:4,startingMasterIds:masters,startingServantIds:servants,humanPlayerIds:seats});
  for(let n=0;n<32;n++){
    const r=m.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    if(!d&&!w)break;
    const result=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      m.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(result.ok).toBe(true);
  }

  advanceAbilityPhase(m.state,'preparation',1);
  return {m,auth};
}

function aiChoice(session:MatchSession,playerId:string) {
  const matchView=session.projectToClientState(playerId);
  const seat=matchView.view.players.find(p=>p.id===playerId)!.seat;
  const {command}=new HeuristicPolicy().decide({
    playerId, seat, seed:4, view:matchView.view, matchView,
    memory:createAiPublicMemory(matchView), config:{difficulty:'standard'},
  });
  if(command.type!=='choose_target') throw new Error('Expected AI choice, got '+command.type);
  return command;
}

it('awards size once per discarded expansion, never for removal, and resolves judgment once via AI after restore',()=>{
  const {m,auth}=ready();
  const cycle=currentIndiaCycle(m.state)!;
  for(const round of [1,2,3,5]){
    prepareEraCycle(cycle,round);
    const slot=takeExpansion(cycle,round,'shinto',ids=>ids.find(id=>!id.includes('rock')))!;
    expect(slot.zone).toBe('field');
    const ids=new Set([slot.instanceId]);
    if(round!==1)(m.state.eventDiscardPile??=[]).push({eventCardId:publicIndiaId(slot),locationId:'shinto',visibility:{scope:'public'}});
    const before=cycle.size;
    for(let i=0;i<2;i++) commitIndiaRoundCleanup(cycle,round,round===1?ids:new Set(),ids);
    expect(cycle.size).toBe(before+(round===1?0:1));
  }
  expect(cycle.size).toBe(3);
  advanceAbilityPhase(m.state,'round_start',11);
  advanceAbilityPhase(m.state,'preparation',11);
  expect(m.state.abilityRuntime!.pendingDecision?.target.id).toBe('india_judgment_event');
  const session=restoreMatchSession(m.serializeSession(),auth);
  const state=session.state;
  const actor=cycle.controllerId;
  const d=state.abilityRuntime!.pendingDecision!;
  const before=state.eventDeck!.slice();
  expect(session.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:['invalid']}).ok).toBe(false);
  expect(state.eventDeck).toEqual(before);
  const choice=aiChoice(session,actor);
  expect(session.dispatchPlayerAction(actor,choice).ok).toBe(true);
  expect(state.eventDeck).toHaveLength(before.length-1);
  expect(state.eventPlacements.at(-1)?.locationId).toBe('miyama_town');
  expect(session.dispatchPlayerAction(actor,choice).ok).toBe(false);
  expect(state.eventDeck).toHaveLength(before.length-1);
  for(const size of [0,1,2,3,4,5,6]){
    currentIndiaCycle(state)!.size=size;
    expect(currentEraValue(currentIndiaCycle(state)!)).toBe(size);
    expect(indiaJudgmentPower(state,actor)).toBe(size<2?-10:size>=5?5:0);
  }
});

it.each([2,3])('checks size %i at preparation entry before the scheduled beast discard',size=>{
  const {m,auth}=ready(true);
  const s=m.state;
  currentIndiaCycle(s)!.size=size;
  advanceAbilityPhase(s,'round_start',11);
  const source=s.cards.find(c=>c.definitionId==='master.chaos.skill.s4')!;
  expect(source).toBeDefined();
  s.abilityRuntime!.abilityUsage['chaos-beast:watch-due:'+source.instanceId]=11;
  advanceAbilityPhase(s,'preparation',11);
  const first=s.abilityRuntime!.pendingDecision!;
  expect(first?.target.id).toBe('chaos-beast-watch');
  const restored=restoreMatchSession(m.serializeSession(),auth);
  // Simulate a change while blocked. A late gain cannot create a retroactive entitlement.
  if(size===2) currentIndiaCycle(restored.state)!.size=3;
  expect(restored.dispatchPlayerAction(first.controllerId,{type:'choose_target',decisionId:first.id,
    selectedIds:first.candidates.slice(0,first.min)}).ok).toBe(true);
  const next=restored.state.abilityRuntime!.pendingDecision;
  if(size===2){expect(next).toBeUndefined();return;}
  expect(next?.target.id).toBe('india_judgment_event');
  expect(next?.controllerId).toBe(currentIndiaCycle(restored.state)!.controllerId);
});

it('does not offer judgment below size three',()=>{
  const {m}=ready();
  currentIndiaCycle(m.state)!.size=2;
  advanceAbilityPhase(m.state,'round_start',11);
  advanceAbilityPhase(m.state,'preparation',11);
  expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
});

it('settles a real Musashi battle and lets AI take the last missing wheel once after restore',()=>{
  const {m,auth}=ready(false,true);
  const s=m.state;
  const actor=s.players.find(p=>p.servantCardId==='servant.musashi')!;
  (s.abilityRuntime!.structuredPlayerFlagsByPlayer??={})[actor.id]={musashiWheelMask:15};
  for(const p of s.players){
    p.locationId='shinto';
    const id='wheel-attack-'+p.id;
    s.cards.push({instanceId:id,definitionId:'card.cardb4',ownerPlayerId:p.id,controllerPlayerId:p.id,zone:'attack_area',visibility:{scope:'public'}});
    s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:1,permanentPowerBonus:p===actor?40:0};
  }
  advanceAbilityPhase(s,'battle');
  for(let i=0;i<24 && s.round.activePhase==='battle' && !s.abilityRuntime!.pendingDecision;i++){
    const w=s.abilityRuntime!.responseWindows[0];
    const out=w?m.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}):m.passPriority(m.projectToClientState().priorityPlayerId);
    expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
  }
  expect(s.abilityRuntime!.pendingDecision?.target.id).toBe('unowned_wheel');
  const session=restoreMatchSession(m.serializeSession(),auth);
  const d=session.state.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toEqual(['void']);
  expect(session.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:d.id,selectedIds:['earth']}).ok).toBe(false);
  const choice=aiChoice(session,actor.id);
  expect(session.dispatchPlayerAction(actor.id,choice).ok).toBe(true);
  expect(session.dispatchPlayerAction(actor.id,choice).ok).toBe(false);
  const tokens=restoreMatchSession(session.serializeSession(),auth).projectToClientState(actor.id).view.players.find(p=>p.id===actor.id)?.tokens;
  expect(tokens?.find(t=>t.id==='mark.musashi.wheels')?.stacks).toBe(5);
  expect(tokens?.find(t=>t.id==='mark.musashi.tengen')?.stacks).toBe(2);
});

it('charges seven mana only on a successful forced expansion and preserves the increase across rounds',()=>{
  const {m}=ready();
  const s=m.state;
  const p=s.players.find(q=>q.masterCardId==='master.peperoncino')!;
  // Post-unlock fixture, keeping the production ascension ability and cost.
  const source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='master.peperoncino.skill.s1')!;
  const card={...source,instanceId:'pepe-force-fixture',definitionId:'master.peperoncino.skill.ascension'};
  s.cards.push(card);
  s.abilityRuntime!.cardState[card.instanceId]={active:false,faceDown:false,playedRound:0,...s.abilityRuntime!.cardState[source.instanceId]};
  Object.assign(s.round,{activePhase:'action',prioritySeat:p.seat});
  const activate={type:'activate_ability',cardInstanceId:card.instanceId,abilityId:'peperoncino.nirvana.force-expansion'} as const;
  const owner=()=>s.players.find(q=>q.id===p.id)!;
  owner().mana=6;
  expect(m.dispatchPlayerAction(p.id,activate).ok).toBe(false);
  expect(owner().mana).toBe(6);
  expect(currentIndiaCycle(s)!.size).toBe(0);
  owner().mana=7;
  const paid=m.dispatchPlayerAction(p.id,activate);
  expect(paid.ok,JSON.stringify(paid.rejection)).toBe(true);
  expect(owner().mana).toBe(0);
  expect(currentIndiaCycle(s)!.size).toBe(1);
  expect(m.dispatchPlayerAction(p.id,activate).ok).toBe(false);
  advanceAbilityPhase(s,'round_start',2);
  expect(currentIndiaCycle(s)!.size).toBe(1);
});

it.each(['removed','transferred'])('does not issue judgment from a %s Era Cycle source',kind=>{
  const {m}=ready();
  const s=m.state;
  currentIndiaCycle(s)!.size=5;
  advanceAbilityPhase(s,'round_start',11);
  const source=s.cards.find(c=>c.definitionId==='master.peperoncino.skill.s3')!;
  if(kind==='removed') source.zone='removed_from_game';
  else source.controllerPlayerId=s.players.find(p=>p.id!==source.ownerPlayerId)!.id;
  advanceAbilityPhase(s,'preparation',11);
  expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
});
