import { expect, it } from 'vitest';
import { advanceAbilityPhase } from '../../src/index';
import { listEventRuleCandidates, moveEventRuleCandidates } from '../../src/ability/event-rule';
import { MERGED_VORTEX, VORTEX_ENTRY_POWER } from '../../src/ability/event-movement-effects';
import { roundTotalPowerAdjustment } from '../../src/ability/outer-god-life';
import { createPostOpeningSession, dispatch, humans } from '../acceptance/seven-roster-test-helpers';

it.each(['public-occupied','public-empty','hidden-occupied'] as const)('reports only real public Merged Vortex movement power (%s)', (variant) => {
  const m=createPostOpeningSession({seed:20260907,humanPlayerIds:humans});
  const s=m.state;
  advanceAbilityPhase(s,'action');
  s.round.prioritySeat=1;
  s.eventPlacements=[];
  s.currentSituationModifiers=[];
  for(const p of s.players){
    p.locationId=p.id==='p1'?'miyama_town':p.id==='p2'&&variant!=='public-empty'?'shinto':'magic_workshop';
    p.mana=12;
  }
  const pack=s.abilityRuntime!.pack;
  s.eventDeck.unshift(MERGED_VORTEX);
  const entry=listEventRuleCandidates(s,pack,['event_deck']).find(e=>e.eventCardId===MERGED_VORTEX)!;
  moveEventRuleCandidates(s,pack,[entry.token],'event_battlefield',{locationId:'shinto',
    visibility:variant==='hidden-occupied'?'hidden_until_trigger':'public'});
  const event=s.eventPlacements.find(e=>e.eventCardId===MERGED_VORTEX)!;
  expect(roundTotalPowerAdjustment(s,'p1')).toBe(0);
  dispatch(m,'p1',{type:'normal_move',locationId:'shinto'});
  const applied=variant==='public-occupied';
  expect(s.players.find(p=>p.id==='p1')?.locationId).toBe('shinto');
  expect(roundTotalPowerAdjustment(s,'p1')).toBe(applied?1:0);
  expect(s.abilityRuntime!.events.filter(e=>e.sourceCardId===event.ruleInstanceId&&e.abilityId===VORTEX_ENTRY_POWER)
    .map(e=>e.delta)).toEqual(applied?[1]:[]);
  for(const viewer of ['p1','p2','spectator:p10']){
    const projection=m.projectToClientState(viewer);
    const automatic=projection.logs.flatMap(l=>(l.payload?.automaticFacts??[]) as Array<{
      source?:{abilityId?:string;id?:string};playerId:string;change?:{kind:string;resource?:string;before?:number;after?:number;delta?:number};
    }>).filter(f=>f.change?.kind==='resource'&&f.change.resource==='power'&&
      (f.source?.abilityId===VORTEX_ENTRY_POWER || f.source?.id===event.ruleInstanceId || f.source?.id===MERGED_VORTEX));
    expect.soft(automatic.map(f=>({playerId:f.playerId,before:f.change?.before,after:f.change?.after,delta:f.change?.delta})),viewer)
      .toEqual(applied?[{playerId:'p1',before:0,after:1,delta:1}]:[]);
    if(variant==='hidden-occupied'&&viewer!=='p1') expect(JSON.stringify(projection.logs)).not.toContain(MERGED_VORTEX);
  }
});

it('binds an applied public event buff to its face and battlefield, without retaining a hidden event link on restore', async () => {
  const {restoreMatchSession}=await import('../../src/match-session');
  const auth={persistenceSecret:'test-event-attribution-only',persistenceScope:'event-attribution'};
  for (const hidden of [false,true]) {
    const m=createPostOpeningSession({...auth,seed:20260907,humanPlayerIds:humans});
    const s=m.state;advanceAbilityPhase(s,'action');s.round.prioritySeat=1;s.eventPlacements=[];s.currentSituationModifiers=[];
    for (const p of s.players) {p.locationId=p.id==='p1'?'miyama_town':p.id==='p2'?'shinto':'magic_workshop';p.mana=12;}
    const pack=s.abilityRuntime!.pack;s.eventDeck.unshift(MERGED_VORTEX);
    const entry=listEventRuleCandidates(s,pack,['event_deck']).find(e=>e.eventCardId===MERGED_VORTEX)!;
    moveEventRuleCandidates(s,pack,[entry.token],'event_battlefield',{locationId:'shinto',visibility:hidden?'hidden_until_trigger':'public'});
    dispatch(m,'p1',{type:'normal_move',locationId:'shinto'});
    const read=(subject:typeof m,viewer:string)=>subject.projectToClientState(viewer).logs.flatMap(l=>
      Array.isArray(l.payload?.automaticFacts)?l.payload.automaticFacts:[]).filter(f=>f.source?.abilityId===VORTEX_ENTRY_POWER);
    const restored=restoreMatchSession(m.serializeSession(),auth);
    for(const viewer of ['p1','p2','spectator:contract']) {
      const rows=read(m,viewer);
      expect(rows).toHaveLength(hidden?0:1);
      if(!hidden) expect(rows[0]).toMatchObject({affectedPlayerIds:['p1'],
        eventSource:{definitionId:MERGED_VORTEX,battlefieldId:'shinto'},source:{name:pack.eventRules![MERGED_VORTEX]!.name},
        change:{kind:'resource',resource:'power',before:0,after:1,delta:1}});
      expect(read(restored,viewer)).toEqual(rows);
    }
  }
});
