import { describe, expect, it } from 'vitest';
import { createPostOpeningSession, humans, referenceSevenServants, type Session } from '../acceptance/seven-roster-test-helpers';
import { restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, orderedRoundPlayers } from '../../src/ability/interpreter';
import { fujinoPhysicalInjury } from '../../src/ability/fujino-injury-draw';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';

const WINTER = 'event.witch_on_the_holy_night.winter_morning';
const auth = { persistenceSecret:'phase-opening-test', persistenceScope:'phase-opening-test' };
const masters=['master.fujino','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.olga-marie'];
function clean(m:Session) {
  for(let i=0;i<30;i++){
    const r=m.state.abilityRuntime!,d=r.pendingDecision,w=r.responseWindows[0];
    if(!d&&!w)return;
    const out=d?m.dispatchPlayerAction(d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)}):
      m.dispatchPlayerAction(w!.controllerId,{type:'decline_this_window',windowId:w!.id});
    expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
  }
  throw new Error('Fixture opening did not settle');
}
function setup() {
  const m=createPostOpeningSession({...auth,seed:72,eventPoolId:'event-set.witch_on_the_holy_night',
    startingMasterIds:masters,startingServantIds:referenceSevenServants,humanPlayerIds:humans,preserveRosterOrder:true});
  clean(m);
  return m;
}
function hand(m:Session,id:string) {return m.state.cards.filter(c=>c.ownerPlayerId===id&&c.controllerPlayerId===id&&c.zone==='hand');}
function injuryEvents(m:Session) {return m.state.abilityRuntime!.events.filter(e=>e.type==='injury_random_discard');}
function injured() {
  const start=setup(),id=start.state.players.find(p=>p.masterCardId==='master.fujino')!.id;
  for(let seed=1;seed<=32;seed++){
    const m=restoreMatchSession(start.serializeSession(),auth);
    const p=m.state.players.find(p=>p.id===id)!;
    p.locationId='shinto';p.mana=15;
    m.state.round.prioritySeat=p.seat;m.state.round.activePhase='action';
    m.state.abilityRuntime!.randomState=(seed*2654435761)>>>0;
    advanceAbilityPhase(m.state,'battle',1);
    const initial=m.state.abilityRuntime!.pendingDecision!;
    expect(initial.target.id).toBe('fujino-injury-activation');
    const activate=m.dispatchPlayerAction(id,{type:'choose_target',decisionId:initial.id,selectedIds:initial.candidates});
    expect(activate.ok).toBe(true);
    const offer=m.state.abilityRuntime!.pendingDecision;
    if(!offer?.candidates.includes('head'))continue;
    const count=injuryEvents(m).length;
    expect(m.dispatchPlayerAction(id,{type:'choose_target',decisionId:offer.id,selectedIds:['head']}).ok).toBe(true);
    expect(fujinoPhysicalInjury(m.state,id,'head')).toBeTruthy();
    expect(injuryEvents(m)).toHaveLength(count+1); // printed acquisition effect still immediate
    clean(m);
    return {m,id};
  }
  throw new Error('No official Head injury offer');
}
function stageAdvance(m:Session,id:string,hidden:boolean) {
  // Run the actual round cleanup and start APIs after the bounded combat fixture.
  m['finishBattleRound']();clean(m);
  expect(m['startNextRound']()).toBe(true);clean(m);
  expect(m.state.round.roundNumber).toBe(2);
  m.state.round.activePhase='advance';
  m.state.round.startingSeat=1;m.state.round.prioritySeat=7;
  const placements=listEventRuleCandidates(m.state,m.state.abilityRuntime!.pack,['event_battlefield']);
  if(placements.length) moveEventRuleCandidates(m.state,m.state.abilityRuntime!.pack,placements.map(c=>c.token),'event_discard');
  for(const p of m.state.players){p.locationId=p.id===id?'shinto':'magic_workshop';p.mana=3;}
  // Fill a bounded ordinary hand from real cards; no new cards or definitions.
  for(const c of m.state.cards.filter(c=>c.ownerPlayerId===id&&c.controllerPlayerId===id&&c.zone==='deck').slice(0,Math.max(0,3-hand(m,id).length))){
    c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:id};
  }
  expect(hand(m,id)).toHaveLength(3);
  if(hidden){
    const target=listEventRuleCandidates(m.state,m.state.abilityRuntime!.pack,['event_deck','event_discard']).find(c=>c.eventCardId===WINTER)!;
    moveEventRuleCandidates(m.state,m.state.abilityRuntime!.pack,[target.token],'event_battlefield',{locationId:'shinto',visibility:'hidden_until_trigger'});
  }
}
describe('MatchSession phase boundary',()=>{
  it('preparation to advance records exactly one ordinary phase entry',()=>{
    const m=setup();m.state.round.activePhase='preparation';m.state.round.prioritySeat=7;m.state.round.startingSeat=1;
    m.advanceToNextDecision();
    expect(m.state.round.activePhase).toBe('advance');
    expect(m.logs.filter(l=>l.type==='phase_started'&&l.message==='round 1 advance phase')).toHaveLength(1);
  });
  it.each(['first','last'] as const)('preparation to advance uses Nero paid %s ordering before phase effects', position=>{
    const m=createPostOpeningSession({...auth,seed:20261205,humanPlayerIds:humans,
      startingMasterIds:masters,startingServantIds:['servant.nero',...referenceSevenServants.slice(1)]});
    clean(m);
    const owner=m.state.players.find(p=>p.servantCardId==='servant.nero')!;
    for(let i=0;i<humans.length&&m.state.round.prioritySeat!==owner.seat;i++)m.advanceToNextDecision();
    const source=m.state.cards.find(c=>c.controllerPlayerId===owner.id&&c.definitionId==='servant.nero.skill.sc-nero-3')!;
    const mana=owner.mana;
    expect(m.dispatchPlayerAction(owner.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-nero-3.emperor-privilege'}).ok).toBe(true);
    const d=m.getPlayerView(owner.id).pendingDecision!;
    expect(m.dispatchPlayerAction(owner.id,{type:'choose_target',decisionId:d.id,selectedIds:[position]}).ok).toBe(true);
    expect(m.state.players.find(p=>p.id===owner.id)!.mana).toBe(mana-2);
    for(let i=0;i<humans.length&&m.state.round.activePhase==='preparation';i++)m.advanceToNextDecision();
    expect(m.state.round.activePhase).toBe('advance');
    const order=orderedRoundPlayers(m.state);
    expect(position==='first'?order[0]?.id:order.at(-1)?.id).toBe(owner.id);
    expect(m.state.round.prioritySeat).toBe(order[0]!.seat);
  });
  it('real advance to action settles the existing Head injury once with no extra choice',()=>{
    const {m,id}=injured();stageAdvance(m,id,false);
    const count=injuryEvents(m).length;
    m.advanceToNextDecision();
    expect(m.state.round.activePhase).toBe('action');
    expect(hand(m,id)).toHaveLength(2);
    expect(injuryEvents(m)).toHaveLength(count+1);
    expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(m.state.abilityRuntime!.abilityUsage['fujino-head-action:'+id]).toBe(2);
    advanceAbilityPhase(m.state,'action',2);
    expect(hand(m,id)).toHaveLength(2);expect(injuryEvents(m)).toHaveLength(count+1);
  });
  it('waits for the real hidden Winter Morning Chaldeas response, restores, and settles in order only once',()=>{
    let {m,id}=injured();stageAdvance(m,id,true);
    const count=injuryEvents(m).length;
    const olga=m.state.players.find(p=>p.masterCardId==='master.olga-marie')!.id;
    m.advanceToNextDecision();
    expect(m.state.round.activePhase).toBe('action');
    expect(m.projectToClientState(olga).pendingReveal).toMatchObject({kind:'event',id:WINTER,locationId:'shinto'});
    expect(m.state.eventPlacements.find(p=>p.eventCardId===WINTER)?.visibility.scope).toBe('hidden_until_trigger');
    expect(hand(m,id)).toHaveLength(3);expect(injuryEvents(m)).toHaveLength(count);
    expect(m.state.players.find(p=>p.id===id)!.mana).toBe(3);
    expect(m.logs.some(l=>l.type==='phase_started'&&l.message==='round 2 action phase')).toBe(false);
    const before=structuredClone(m.state);
    expect(()=>advanceAbilityPhase(m.state,'action',2,undefined,'action_reveal_settle')).toThrow();
    expect(m.state).toEqual(before);
    m=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),auth);
    const decline=m.getPlayerView(olga).legalActions.find(a=>a.type==='decline_this_window')!;
    expect(decline).toBeDefined();
    expect(m.dispatchPlayerAction(olga,decline).ok).toBe(true);
    expect(m.state.eventPlacements.find(p=>p.eventCardId===WINTER)?.visibility.scope).toBe('public');
    expect(m.state.players.find(p=>p.id===id)!.mana).toBe(5);
    expect(hand(m,id)).toHaveLength(2);expect(injuryEvents(m)).toHaveLength(count+1);
    const events=m.logs.filter(l=>l.round===2);
    const reveal=events.findIndex(l=>l.type==='event_revealed');
    const phase=events.findIndex(l=>l.type==='phase_started'&&l.message==='round 2 action phase');
    expect(reveal).toBeGreaterThanOrEqual(0);expect(phase).toBeGreaterThan(reveal);
    expect(events[reveal]?.phase).toBe('action');
    expect(m.dispatchPlayerAction(olga,decline).ok).toBe(false);
    m=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())),auth);
    const firstId=orderedRoundPlayers(m.state)[0]!.id;
    const turnEvent='action-turn-start:2:'+firstId;
    expect(m.state.abilityRuntime!.processedEvents.filter(e=>e===turnEvent)).toHaveLength(1);
    const settled=structuredClone(m.state);
    advanceAbilityPhase(m.state,'action',2,undefined,'action_reveal_settle');
    m['finishActionReveal']();
    expect(m.state).toEqual(settled);
    expect(m.state.abilityRuntime!.processedEvents.filter(e=>e===turnEvent)).toHaveLength(1);
    advanceAbilityPhase(m.state,'action',2);
    expect(hand(m,id)).toHaveLength(2);expect(injuryEvents(m)).toHaveLength(count+1);
    expect(m.state.players.find(p=>p.id===id)!.mana).toBe(5);
    expect(m.logs.filter(l=>l.type==='phase_started'&&l.message==='round 2 action phase')).toHaveLength(1);
  });
});
