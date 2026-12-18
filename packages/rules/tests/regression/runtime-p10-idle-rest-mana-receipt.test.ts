import { expect,it } from 'vitest';
import { advanceAbilityPhase } from '../../src/index';
import { listEventRuleCandidates,moveEventRuleCandidates } from '../../src/ability/event-rule';
import { IDLE_REST,IDLE_REST_MANA } from '../../src/ability/event-reward-routing';
import { restoreMatchSession } from '../../src/match-session';
import { createPostOpeningSession,dispatch,humans } from '../acceptance/seven-roster-test-helpers';

it('P10 Idle Rest reports actual capped mana once, no full-mana success or private dark attack IDs',()=>{
  const auth={persistenceSecret:'p10-idle-rest',persistenceScope:'p10:idle-rest'};
  const m=createPostOpeningSession({...auth,seed:73,eventPoolId:'event-set.midsummer',humanPlayerIds:humans});
  const s=m.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[],terrainAssignments:{}});
  advanceAbilityPhase(s,'action');
  s.round.prioritySeat=1;
  for(const player of s.players){
    player.locationId=['p1','p2'].includes(player.id)?'miyama_town':'magic_workshop';
    player.mana=player.id==='p1'?11:12;
  }
  const pack=s.abilityRuntime!.pack;
  s.eventDeck.unshift(IDLE_REST);
  const candidate=listEventRuleCandidates(s,pack,['event_deck']).find(row=>row.eventCardId===IDLE_REST)!;
  moveEventRuleCandidates(s,pack,[candidate.token],'event_battlefield',{locationId:'miyama_town',visibility:'public'});
  const source=s.eventPlacements.find(row=>row.eventCardId===IDLE_REST)!.ruleInstanceId!;
  expect(source).toBeTruthy();
  dispatch(m,'p1',{type:'skip_normal_move'});
  const dark:string[]=[];
  for(let i=0;i<2;i++){
    const stage=m.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown===true);
    expect(stage).toBeDefined();
    if(!stage||stage.type!=='stage_attack_card')throw Error('dark attack option missing');
    dark.push(stage.cardInstanceId);
    dispatch(m,'p1',stage);
  }
  dispatch(m,'p1',{type:'confirm_staged_attack'});
  expect(new Set(dark).size).toBe(2);
  expect(s.abilityRuntime!.attackPlayFacts!.filter(f=>f.playerId==='p1'&&f.faceDown).map(f=>f.instanceId).sort()).toEqual([...dark].sort());
  expect(s.players.find(p=>p.id==='p1')?.mana).toBe(11);
  expect(s.players.find(p=>p.id==='p2')?.mana).toBe(12);
  advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
  for(let i=0;i<24&&m.state.round.activePhase==='battle';i++){
    const {pendingDecision:d,responseWindows:[w]}=m.state.abilityRuntime!;
    const result=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      w?m.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}):
      m.passPriority(m.projectToClientState().priorityPlayerId!);
    if(!result.ok&&result.rejection?.code==='battle_settling'){m.advanceToNextDecision();continue;}
    expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
  }
  expect(m.state.round.activePhase).toBe('round_end');
  expect(m.state.players.find(p=>p.id==='p1')?.mana).toBe(12);
  expect(m.state.players.find(p=>p.id==='p2')?.mana).toBe(12);
  const restored=restoreMatchSession(m.serializeSession(),auth);
  for(const room of [m,restored])for(const viewer of ['p1','p2','spectator:p10']){
    const projection=room.projectToClientState(viewer);
    const facts=projection.logs.flatMap(l=>(l.payload?.automaticFacts??[]) as Array<{
      source?:{abilityId?:string;id?:string};playerId:string;audience?:string;
      change?:{kind:string;resource?:string;before?:number;after?:number;delta?:number};
    }>).filter(f=>f.source?.abilityId===IDLE_REST_MANA&&f.change?.kind==='resource'&&f.change.resource==='mana');
    expect.soft(facts.map(f=>({playerId:f.playerId,audience:f.audience,source:f.source?.id,change:f.change})),viewer)
      .toMatchObject([{playerId:'p1',audience:'public',source,change:{kind:'resource',resource:'mana',before:11,after:12,delta:1}}]);
    if(viewer!=='p1')for(const id of dark)expect.soft(JSON.stringify(projection.logs),viewer).not.toContain(id);
  }
});
