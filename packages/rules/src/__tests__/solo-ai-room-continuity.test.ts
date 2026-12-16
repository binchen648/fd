import {createMatchRoom,restoreMatchRoom} from '../match-room';
import {createAiPublicMemory,HeuristicPolicy} from '../ai';
import {expect,it} from 'vitest';

const host='human-fixture';
const policy=new HeuristicPolicy();
const midsummer='event-set.midsummer';
const witch='event-set.witch_on_the_holy_night';
const moon='event-set.moon_holy_grail';
const officialPoolPrefix={
  [midsummer]:'event.midsummer.',
  [witch]:'event.witch_on_the_holy_night.',
  [moon]:'event.moon_holy_grail.',
} as const;
const makeRoom=(seed:number) => createMatchRoom({
  roomId:'solo-continuity-'+seed,hostClientId:host,seed,emptySeats:true,
  manualAiSteps:true,autoSkipAiHostDirectives:true,soloDefaultAiConfig:{difficulty:'standard'},
  persistenceSecret:'fd-solo-continuity-test-secret',
  startingMasterIds:['master.kayneth','master.waver','master.irisviel','master.kiritsugu','master.olga-marie','master.maiya','master.gatou'],
  startingServantIds:['servant.artoriac','servant.drake','servant.artoria-alt','servant.achilles','servant.tomoe','servant.kintoki','servant.ereshkigal'],
});

function exerciseRoom(seed:number,roundLimit:2|11,eventPoolId?:keyof typeof officialPoolPrefix) {
  let room=makeRoom(seed);
  room.manageBotSeat(host,'fill_all');
  if(eventPoolId) room.selectEventPool(host,eventPoolId);
  room.startMatch(host);
  const selectedPool=room.session!.eventPoolId;
  if(eventPoolId) expect(selectedPool).toBe(eventPoolId);
  const seenEvents=new Set<string>();
  const participant=room.getProjection(host).viewer.playerId!;
  expect(participant).toBe('p1');
  expect(room.getProjection(host).seats.filter(s=>s.controller==='ai')).toHaveLength(6);
  let native=0,human=0,restored=false;
  let passActions=0;
  for(let steps=0;steps<(roundLimit===2?340:1600);steps++){
    const session=room.session!;
    for(const event of session.state.eventPlacements??[]) seenEvents.add(event.eventCardId);
    const done=session.logs.filter(e=>e.type==='standard_round_end_resolved').map(e=>e.round);
    if(done.length===roundLimit)break;
    const before=session.state.abilityRuntime!.revision;
    const r=room.stepSoloAi(host);
    if(r.acted){native++; continue;}
    expect(r.pauseReason,JSON.stringify({seed,round:session.state.round.roundNumber,phase:session.state.round.activePhase,
      seat:r.playerId,revision:before,stopped:r.pauseReason,kind:r.actionType,rejection:session.rejection?.code})).toBe('human_input');
    expect(session.state.abilityRuntime!.revision).toBe(before);
    if(!restored && r.playerId===participant && session.state.round.roundNumber===2){
      const context=room.getPersistenceContext();
      const snapshot=JSON.parse(JSON.stringify(room.serializeRoom()));
      const signed=restoreMatchRoom(snapshot,context);
      const views=(x:typeof room)=>x.getProjection(host).match!.view;
      expect(signed.session?.eventPoolId).toBe(selectedPool);
      expect(views(signed).legalActions).toEqual(views(room).legalActions);
      expect(views(signed).cards).toEqual(views(room).cards);
      expect(signed.stepSoloAi(host)).toEqual(r);
      room=signed;restored=true;
    }
    const view=room.getProjection(host).match!;
    // Rule-authorized private target selection may temporarily show one opponent hand.
    // It is not information that another seat can inspect outside that own window.
    const allowed = new Set([...(view.view.pendingDecision?.candidates ?? []),
      ...(view.view.lastHandReveal?.cards.map(c=>c.cardId) ?? [])]);
    const unexpected=view.view.cards.filter(c=>c.zone==='hand'&&c.ownerPlayerId!==participant&&
      c.publiclyVisible!==true&&!allowed.has(c.instanceId));
    expect(unexpected.map(c=>c.zone),JSON.stringify({round:view.round,phase:view.phase,pending:!!view.view.pendingDecision})).toEqual([]);
    const d=policy.decide({playerId:participant,seat:1,seed,config:{difficulty:'standard'},
      matchView:view,view:view.view,memory:createAiPublicMemory(view)});
    const out=d.command.type==='pass_turn'?room.endClientTurn(host):room.dispatchClientCommand(host,d.command);
    if(d.command.type==='pass_turn')passActions++;
    expect(out.ok,JSON.stringify({round:view.round,phase:view.phase,command:d.command.type,rejection:out.rejection})).toBe(true);
    human++;
  }
  expect(room.session!.logs.filter(e=>e.type==='standard_round_end_resolved').map(e=>e.round)).toEqual(Array.from({length:roundLimit},(_,i)=>i+1));
  expect(room.session!.logs.filter(e=>e.type==='ai_decision').every(e=>e.payload?.playerId!==participant)).toBe(true);
  expect(native).toBeGreaterThan(40);
  expect(human).toBeGreaterThan(4);
  expect(passActions).toBeGreaterThan(0);
  expect(restored).toBe(true);
  const finalView=room.getProjection(host);
  const outcome=finalView.match?.outcome;
  const lateRounds=room.session!.logs.filter(e=>e.type==='standard_round_end_resolved'&&e.round>=8);
  if(roundLimit===11){
    expect(outcome).toBeDefined();
    expect(room.stepSoloAi(host)).toMatchObject({acted:false,pauseReason:'match_complete'});
    expect(room.getProjection(host).status).toBe('ended');
    expect(lateRounds.map(e=>e.round)).toEqual([8,9,10,11]);
    const terminal=room.session!.logs.filter(e=>e.type==='final_scoring');
    expect(terminal).toHaveLength(1);
    expect(terminal[0]?.payload?.outcome).toEqual(outcome);
  }
  if(eventPoolId){
    expect(finalView.eventPool?.selectedId).toBe(eventPoolId);
    expect(seenEvents.size).toBeGreaterThan(4);
    expect([...seenEvents].every(id=>id.startsWith(officialPoolPrefix[eventPoolId]))).toBe(true);
  }
  console.log(JSON.stringify({seed,roundLimit,selectedPool,uniqueEvents:seenEvents.size,native,human,restored,outcome,
    latePayouts:lateRounds.map(e=>({round:e.round,cutoff:e.payload?.cutoffVp,
      eliminated:e.payload?.eliminatedPlayerIds})),
  }));
}

it.runIf(process.env.FD_SOLO_AI_CONTINUITY==='1').each([73,20260904,20260907])(
  'runs one host and six AI across two consecutive rounds with a signed mid-turn restart (seed %s)',
  seed=>exerciseRoom(seed,2),90000,
);

it.runIf(process.env.FD_SOLO_AI_ROOM_FULL_MATCH==='1')(
  'finishes eleven rounds through the local room with one scripted human and six AI',
  ()=>exerciseRoom(73,11),240000,
);

it.runIf(process.env.FD_SOLO_AI_MIDSUMMER_FULL_MATCH==='1')(
  'finishes eleven Midsummer rounds with one scripted human and six AI',
  ()=>exerciseRoom(73,11,midsummer),240000,
);

it.runIf(process.env.FD_SOLO_AI_WITCH_FULL_MATCH==='1')(
  'finishes eleven Witch rounds with one scripted human and six AI',
  ()=>exerciseRoom(73,11,witch),240000,
);

it.runIf(process.env.FD_SOLO_AI_MOON_FULL_MATCH==='1')(
  'finishes eleven Moon Grail rounds with one scripted human and six AI',
  ()=>exerciseRoom(73,11,moon),240000,
);
it('keeps the selected event pool and local bot settings together across a signed room restore',()=>{
  const room=makeRoom(73);
  const picked='event-set.midsummer';
  room.manageBotSeat(host,'fill_all');
  room.setAiSeatConfig(host,2,{difficulty:'advanced',archetype:'control'});
  room.selectEventPool(host,picked);
  room.startMatch(host);
  const context=room.getPersistenceContext();
  const snapshot=JSON.parse(JSON.stringify(room.serializeRoom()));
  const signed=restoreMatchRoom(snapshot,context);
  expect(signed.getProjection(host).eventPool?.selectedId).toBe(picked);
  expect(signed.session!.eventPoolId).toBe(picked);
  expect(signed.session!.getAiSeatConfig('p2')).toEqual({difficulty:'advanced',archetype:'control'});
  expect(signed.manualAiSteps).toBe(true);
  expect(signed.getProjection(host).match?.view.players.every(p=>Number.isInteger(p.initialDeckSize))).toBe(true);
  expect(()=>restoreMatchRoom({...snapshot,eventPoolId:'event-set.moon_holy_grail'},context)).toThrow();
});
