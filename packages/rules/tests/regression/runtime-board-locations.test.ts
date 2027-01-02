import { expect, it } from 'vitest';
import { restoreMatchSession } from '../../src/match-session';
import { fujinoInjuryKey } from '../../src/ability/fujino-injury-draw';
import { installStatus } from '../../src/ability/status';
import { createPostOpeningSession, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

const people = Array.from({length: 7}, (_, i) => 'p' + (i+1));
function table(first = 'master.bazett') {
  const m = createPostOpeningSession({seed: 20260904, humanPlayerIds: people,
    startingMasterIds: [first, ...referenceSevenMasters.slice(1)], preserveRosterOrder: true });
  m.state.round.activePhase = 'advance';
  m.state.round.prioritySeat = 1;
  m.state.eventPlacements = [];
  m.state.currentSituationModifiers = [];
  Object.assign((m.state as any).modeState, {cardPlayForbids: [], closedLocations: [], deploymentLimitOnly: {}});
  for (const p of m.state.players) { delete p.locationId; p.mana = 8; p.vp = 5; }
  return m;
}
const view = (m: ReturnType<typeof table>, id = 'p1') => m.projectToClientState(id).view.boardLocations!;
const workshop = (m: ReturnType<typeof table>, id = 'p1') => view(m, id).magic_workshop!;
const event = (eventCardId: string) => ({eventCardId, ruleInstanceId: 'event:board-test', locationId: 'miyama_town' as const,
  visibility: {scope: 'public' as const}, victoryPoints: 3});

it('previews actual capped mana, proves occupancy after log truncation and signed restore without DTO persistence', () => {
  const m = table();
  m.state.players[0]!.mana = 11;
  const before = JSON.stringify(m.state);
  expect(workshop(m).deploy?.options).toEqual([{slotIndex: 0, entryManaCost: 0, entrySealCost: 0,
    printedManaReward: 2, expectedManaReward: 1}]);
  expect(workshop(m, 'p2').deploy).toBeUndefined();
  expect(workshop(m, 'spectator:x').deploy).toBeUndefined();
  expect(JSON.stringify(m.state)).toBe(before);
  expect(m.dispatchPlayerCommand('p1', {type: 'deploy_player', locationId: 'magic_workshop'}).ok).toBe(true);
  expect(m.state.players[0]!.mana).toBe(12);
  for (let i = 0; i < 120; i++) m.logs.push({round:m.state.round.roundNumber, phase:'advance', id:'log:'+(m.logs.length+1), type:'paused', message:'human_input'});
  expect(m.projectToClientState('p1').logs.some(e => e.type === 'workshop_deployment_mana_awarded')).toBe(false);
  const snapshot = m.serializeSession();
  expect(JSON.stringify(snapshot)).not.toContain('"boardLocations"');
  const restored = restoreMatchSession(snapshot);
  for (const who of ['p1','p2','spectator:x'])
    expect(workshop(restored,who).workshop?.residents).toEqual([{playerId:'p1',status:'awarded',slotIndex:0,appliedManaReward:1}]);
  const log = m.logs.find(e=>e.type==='workshop_deployment_mana_awarded')!;
  delete log.payload!.slotIndex;
  expect(workshop(restoreMatchSession(m.serializeSession())).workshop?.residents).toEqual([{playerId:'p1',status:'unconfirmed'}]);
});

it('invalidates stale workshop award on actual move out and re-entry without inventing slot or repeat mana', () => {
  const m = table();
  expect(m.dispatchPlayerCommand('p1',{type:'deploy_player',locationId:'magic_workshop'}).ok).toBe(true);
  m.state.round.activePhase = 'action';
  m.state.round.prioritySeat = 1;
  expect(m.dispatchPlayerCommand('p1',{type:'normal_move',locationId:'miyama_town'}).ok).toBe(true);
  expect(workshop(m).workshop?.residents).toEqual([]);
  // Fixture of the current runtime receipt after a subsequent effect move (no ordinary reverse path).
  m.state.players[0]!.locationId = 'magic_workshop';
  m.state.abilityRuntime!.playersMovedThisRound = [{playerId:'p1',locationId:'magic_workshop'}];
  expect(workshop(m).workshop?.residents).toEqual([{playerId:'p1',status:'moved_without_reward'}]);
});

it('uses the real Fujino stomach filter, leaves +2 vacant, then detects no permitted slot', () => {
  const m = table('master.fujino');
  m.state.abilityRuntime!.abilityUsage[fujinoInjuryKey('p1','acquired')] = 4;
  expect(workshop(m).deploy?.options[0]).toMatchObject({slotIndex:1,printedManaReward:1});
  expect(view(m).miyama_town?.deploy?.options[0]?.slotIndex).toBe(1);
  expect(m.dispatchPlayerCommand('p1',{type:'deploy_player',locationId:'magic_workshop'}).ok).toBe(true);
  expect(workshop(m,'p2').deploy?.options[0]).toMatchObject({slotIndex:0,printedManaReward:2});
  expect(workshop(m).workshop?.residents[0]).toMatchObject({playerId:'p1',slotIndex:1,appliedManaReward:1});
  const full = table('master.fujino');
  full.state.abilityRuntime!.abilityUsage[fujinoInjuryKey('p1','acquired')] = 4;
  for(const [i,p] of full.state.players.slice(1,4).entries()){
    p.locationId = 'magic_workshop';
    full.state.abilityRuntime!.abilityUsage['workshop-deployment-slot:'+p.id] = full.state.round.roundNumber*8 + i+1;
  }
  expect(workshop(full).deploy).toEqual({options:[],reason:'no_slot'});
});

it('uses legal per-bid terrain options, public fee, and real debit; never exposes a private cause to other seats', () => {
  const m = table();
  installStatus(m.state,{id:'inferno_fire',controllerId:'p3',locationId:'miyama_town'});
  m.state.players[1]!.locationId='miyama_town';
  m.state.eventPlacements=[event('event.moon_holy_grail.intimidation')];
  const row = view(m).miyama_town!;
  expect(row.deploy?.options.map(o=>o.slotIndex)).toEqual([null,1,1,0,0,0]);
  expect(row.deploy?.options.every(o=>o.entryManaCost===2)).toBe(true);
  m.state.players[0]!.mana=1;
  expect(view(m).miyama_town?.deploy?.reason).toBe('insufficient_mana');
  expect(view(m,'spectator:test').miyama_town?.deploy).toBeUndefined();
  m.state.players[0]!.mana=8;
  expect(m.dispatchPlayerCommand('p1',{type:'deploy_player',locationId:'miyama_town',terrainBid:1}).ok).toBe(true);
  expect(m.state.players[0]!).toMatchObject({mana:6,vp:4});
  expect(view(m).miyama_town!.terrain![1]).toMatchObject({occupantId:'p1'});
});

it('distinguishes omitted contribution from disabled base and hidden events, preserves moon three-slot order', () => {
  const m = table();
  expect(m.dispatchPlayerCommand('p1',{type:'deploy_player',locationId:'miyama_town'}).ok).toBe(true);
  expect(view(m).miyama_town!.terrain![0]!.contribution).toBeUndefined();
  m.state.round.activePhase='battle';
  m.state.locationConfig.enabledLocationIds.push('moon_holy_grail');
  expect(view(m).moon_holy_grail!.terrain!.map(slot=>slot.printed)).toEqual([4,2,1]);
  const p=event('event.witch_on_the_holy_night.road_home');
  m.state.eventPlacements=[p];
  expect(view(m).miyama_town!.terrain![0]).toMatchObject({occupantId:'p1',omitPower:true,baseDisabled:false,contribution:0});
  for (const viewer of ['p1','p2','spectator:trace']) {
    const trace=m.projectToClientState(viewer).view.battlePowerBreakdownsByPlayer?.p1;
    expect(trace?.terrainOmittedBy).toEqual({name:'归家之路'});
    expect(trace?.modifiers.filter(row=>row.source==='location'&&row.label.includes('terrain'))).toEqual([]);
  }
  m.state.eventPlacements=[event('event.midsummer.seaside_corner_racer')];
  expect(view(m).miyama_town!.terrain![0]).toMatchObject({baseDisabled:true,adjustedBase:0,omitPower:false});
  m.state.eventPlacements=[{...event('event.midsummer.sea_flier'),challengedByPlayerIds:['p2']}];
  expect(view(m).miyama_town!.terrain![0]).toMatchObject({adjustedBase:6,contribution:6});
  expect(view(m).miyama_town!.effects).toContainEqual({sourceId:'event.midsummer.sea_flier',kind:'event_vp',value:6});
  m.state.eventPlacements=[{...p,visibility:{scope:'owner_only',ownerPlayerId:'p1'}}];
  const hidden=view(m,'spectator:test');
  expect(JSON.stringify(hidden)).not.toContain(p.eventCardId);
  expect(hidden.miyama_town?.effects).toEqual([]);
  expect(hidden.shinto?.eventVpIncomplete).toBe(true);
  expect(hidden.miyama_town?.eventVpIncomplete).toBe(true);
});

it('explains a wholly blocked deployment to its verified owner only', () => {
  const m=table();
  m.state.currentSituationCardId='situation.gate_of_hell';
  Object.assign((m.state as any).modeState, {closedLocations:['shinto','recon'],deploymentLimitOnly:{magic_workshop:1}});
  m.state.players[0]!.mana=0;
  m.state.players[1]!.locationId='magic_workshop';
  m.state.players[2]!.locationId='miyama_town';
  m.state.eventPlacements=[event('event.moon_holy_grail.intimidation')];
  expect(m.legalDeploymentActions('p1')).toEqual([]);
  const board=view(m);
  expect(board.magic_workshop?.deploy).toEqual({options:[],reason:'capacity'});
  expect(board.miyama_town?.deploy).toEqual({options:[],reason:'insufficient_mana'});
  expect(board.shinto?.deploy).toEqual({options:[],reason:'closed'});
  for(const id of ['p2','p4','spectator:x'])
    expect(Object.values(view(m,id)).some(loc=>loc.deploy)).toBe(false);
  m.state.round.activePhase='preparation';
  expect(workshop(m).deploy).toBeUndefined();
});

it('uses the effective moon event location for slot changes even when the physical field is closed', () => {
  const m=table();
  m.state.locationConfig.enabledLocationIds.push('moon_holy_grail');
  const sourceId='event.midsummer.sea_flier';
  Object.assign((m.state as any).modeState,{closedLocations:['moon_holy_grail'],
    moonEventLocality:{round:m.state.round.roundNumber,actor:'p1',locationId:'miyama_town',source:'private-token'}});
  m.state.eventPlacements=[{...event(sourceId),locationId:'moon_holy_grail'}];
  const board=view(m,'spectator:moon');
  expect(board.miyama_town?.terrain?.[0]?.adjustedBase).toBe(6);
  expect(board.miyama_town?.effects).toContainEqual({kind:'terrain_add',sourceId,value:3});
  expect(board.moon_holy_grail?.effects.some(e=>e.kind==='terrain_add')).toBe(false);
  expect(JSON.stringify(board)).not.toContain('private-token');
});

it('reports active Alice phantom identity without attributing the original body power', () => {
  const m = table('master.alice');
  const source=m.state.cards.find(c=>c.definitionId==='master.alice.skill.s1')!.instanceId;
  m.state.players[0]!.locationId='shinto';
  (m.state as any).modeState.alicePhantoms={p1:{source,location:'miyama_town',round:m.state.round.roundNumber,terrainSlot:0}};
  const slot=view(m,'spectator:x').miyama_town!.terrain![0]!;
  expect(slot).toMatchObject({occupantId:'p1',phantom:true});
  expect(slot.contribution).toBeUndefined();
});

it('exposes only viewer movement quotes and restrictions during the actual movement window', () => {
  const m=table();
  m.state.round.activePhase='action';
  m.state.players[0]!.locationId='magic_workshop';
  m.state.players[0]!.mana=0;
  expect(view(m).shinto?.move).toEqual({allowed:false,reason:'insufficient_mana'});
  expect(view(m,'p2').shinto?.move).toBeUndefined();
  expect(view(m,'spectator:test').shinto?.move).toBeUndefined();
  m.state.players[0]!.mana=8;
  expect(view(m).shinto?.move).toEqual({allowed:true,manaCost:3});
  const sourceId='event.witch_on_the_holy_night.kitsy_land';
  m.state.eventPlacements=[{locationId:'miyama_town',visibility:{scope:'public'},eventCardId:sourceId}];
  expect(view(m).miyama_town?.move?.allowed).toBe(false);
  expect(view(m,'spectator:x').miyama_town?.effects).toEqual(expect.arrayContaining([
    {sourceId,kind:'blocks_entry'}, {sourceId,kind:'blocks_exit'}, {sourceId,kind:'event_vp'},
  ]));
  expect(view(m).miyama_town?.eventVpIncomplete).toBe(true);
  m.state.eventPlacements=[];
  (m.state as any).modeState.closedLocations=['shinto'];
  expect(view(m).shinto?.move).toEqual({allowed:false,reason:'closed'});
  expect(m.dispatchPlayerCommand('p1',{type:'skip_normal_move'}).ok).toBe(true);
  expect(view(m).shinto?.move).toBeUndefined();
});

it('links a public board effect to the actual event face and effective battlefield, never a private placement',()=>{
  const m=table();const id='event.midsummer.sea_flier', hiddenId='event.moon_holy_grail.intimidation';
  const s=m.state;const pack=s.abilityRuntime!.pack;
  s.locationConfig.enabledLocationIds.push('moon_holy_grail');
  Object.assign((s as any).modeState,{closedLocations:['moon_holy_grail'],
    moonEventLocality:{round:s.round.roundNumber,actor:'p1',locationId:'miyama_town',source:'private-token'}});
  const source={...event(id),locationId:'moon_holy_grail' as const};
  s.eventPlacements=[source,{...event(hiddenId),ruleInstanceId:'hidden-contract',visibility:{scope:'owner_only',ownerPlayerId:'p2'}}];
  for(const viewer of ['p1','p2','spectator:contract']){
    const board=view(m,viewer);
    expect(board.miyama_town?.effects).toContainEqual({sourceId:id,kind:'terrain_add',value:3});
    expect(board.miyama_town).toMatchObject({eventSources:[{definitionId:id,name:pack.eventRules![id]!.name,
      placementLocationId:'moon_holy_grail',battlefieldId:'miyama_town'}]});
    expect(board.moon_holy_grail).not.toHaveProperty('eventSources');
    expect(JSON.stringify(board)).not.toContain(hiddenId);
    expect(JSON.stringify(board)).not.toContain('private-token');
  }
});
