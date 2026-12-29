import { isPrivateTableFieldChoice, publicTableJournal } from '../../src/projection/table-journal';
import type {InternalResolutionNode} from '../../src/ability/types';
import { expect, it } from 'vitest';
import { activate, choose, createPostOpeningSession, fixture, humans, playPair, referenceSevenMasters, referenceSevenServants, type Session } from '../acceptance/seven-roster-test-helpers';

function facts(s: Session,id:string) {
  return s.projectToClientState(id).logs.flatMap(log=>Array.isArray(log.payload?.tableJournal) ? log.payload.tableJournal : []);
}
it('keeps an actual two-card play ordered and a dark play anonymous even after disclosure; records movement, never candidates',()=>{
  const {session,playerId,sourceId}=fixture('servant.drake.skill.sc-drake-2');
  const s=session.state;
  s.eventPlacements=[{locationId:'miyama_town',eventCardId:'event-a',victoryPoints:2,visibility:{scope:'public'}}];
  playPair(session,playerId,sourceId);
  const hidden=s.abilityRuntime!.attackPlayFacts!.find(p=>p.faceDown)!.instanceId;
  for(const id of [playerId,'p2','spectator:journal']){
    const rows=facts(session,id);
    expect(rows.filter(f=>f.kind==='play' || f.kind==='hidden')).toEqual([
      {kind:'play',actor:playerId,source:sourceId},{kind:'hidden',actor:playerId},
    ]);
    expect(JSON.stringify(rows)).not.toContain(hidden);
  }
  s.round.activePhase='battle';
  activate(session,playerId,sourceId,'sc-drake-2.reward-and-move');
  const committedLogs=session.projectToClientState('spectator:journal').logs;
  const activationLog=committedLogs.filter(log=>log.type==='dispatch_ok' && Array.isArray(log.payload?.tableJournal) &&
    log.payload.tableJournal.some(f=>f.kind==='activation'&&f.actor===playerId&&f.source===sourceId)).slice(-1)[0]!;
  const activation=(activationLog.payload!.tableJournal as Record<string,unknown>[]).slice(-1)[0];
  expect(activation).toMatchObject({kind:'activation',actor:playerId,source:sourceId});
  expect(activation).not.toHaveProperty('locations');
  const publicChange=committedLogs.slice(committedLogs.indexOf(activationLog)+1).filter(log=>log.type==='public_board_change');
  expect(publicChange).toHaveLength(1);
  expect(publicChange[0]!.payload?.tableJournal).toEqual([
    {kind:'public_board_change',actor:playerId,change:'event_removed',locationId:'miyama_town'},
  ]);
  choose(session,playerId,['shinto']);
  const movement=facts(session,'spectator:journal').slice(-1)[0];
  expect(movement).toMatchObject({kind:'resolution',actor:playerId,source:sourceId,players:[playerId]});
  expect(movement.locations).toContain('shinto');
  expect(JSON.stringify(movement)).not.toContain('recon');
  s.cards.find(c=>c.instanceId===hidden)!.visibility={scope:'public'};
  s.abilityRuntime!.cardState[hidden]!.faceDown=false;
  expect(JSON.stringify(facts(session,'spectator:journal'))).not.toContain(hidden);
});
it('attributes committed Astolfo closures to the caster, not the private chooser; no kept card or raw candidates',()=>{
  const session=createPostOpeningSession({seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true,
    startingServantIds:['servant.astolfo',...referenceSevenServants.slice(1)]});
  const s=session.state;
  s.round.activePhase='battle';s.round.prioritySeat=1;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const [i,p] of s.players.entries()){p.locationId=i<2?'miyama_town':'magic_workshop';p.mana=12;}
  const src=s.cards.find(c=>c.definitionId==='servant.astolfo.skill.sc-astolfo-1')!;
  const attacks=s.cards.filter(c=>c.ownerPlayerId==='p2' && c.zone==='deck').slice(0,2);
  for(const card of [src,...attacks]){
    card.zone='attack_area';card.visibility={scope:'public'};
    s.abilityRuntime!.cardState[card.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  }
  activate(session,'p1',src.instanceId,'panic-flute-close-to-one');
  choose(session,'p2',[attacks[0]!.instanceId]);
  const rows=facts(session,'spectator:journal');
  const committed=rows.filter(f=>f.players?.includes('p2'));
  expect(committed).toHaveLength(1);
  expect(committed[0]).toMatchObject({actor:'p1',source:src.instanceId,locations:['miyama_town']});
  expect(JSON.stringify(rows)).not.toContain(attacks[0]!.instanceId);
  expect(JSON.stringify(rows)).not.toMatch(/selectedIds|candidates/);
  expect(rows).toEqual(facts(session,'p2'));
});
it('keeps the one ordinary victory point separate from three actual location points and two points for recon',()=>{
  const session=createPostOpeningSession({seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true});
  const s=session.state;
  s.round.activePhase='battle'; s.eventPlacements=[];s.currentSituationModifiers=[];
  for(const p of s.players){delete p.locationId;p.vp=0;}
  s.players[2]!.locationId='recon';
  for (const p of s.players.slice(0,2)){
    p.locationId='shinto';
    const instanceId='board-attack:'+p.id;
    s.cards.push({ instanceId,definitionId:p.id==='p1'?'basic.strength.5':'basic.strength.2',controllerPlayerId:p.id,
      ownerPlayerId:p.id,visibility:{scope:'public'},zone:'attack_area'});
    s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  }
  (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  for(const id of ['p1','p2','spectator:journal']){
    const logs=session.projectToClientState(id).logs;
    expect(logs.filter(l=>l.type==='recon_reward_scored').map(l=>l.payload)).toMatchObject([{playerId:'p3',vpDelta:2}]);
    expect(logs.filter(l=>l.type==='battle_scored' && l.payload?.battlefieldId==='shinto').map(l=>l.payload)).toMatchObject([{
      winAwards:[{playerId:'p1',amount:1}],scoringBreakdown:[{playerId:'p1',vpDelta:3}]}]);
    expect(logs.find(l=>l.type==='battle_resolved' && l.payload?.battlefieldId==='shinto')?.payload?.winnerPlayerIds).toEqual(['p1']);
  }
});


it('recognizes owner-only fields from permissions or their legacy identity, not from hidden candidates',()=>{
  for(const id of ['alice_ability_battlefield','alice_outcome_battlefield','alice_battle_reward_location']) {
    expect(isPrivateTableFieldChoice({target:{id,type:'location'}})).toBe(true);
  }
  const target={id:'ordinary',type:'location'};
  expect(isPrivateTableFieldChoice({target,interaction:{visibility:'owner_only'}})).toBe(true);
  expect(isPrivateTableFieldChoice({target:{...target,visibility:'private_to_controller'}})).toBe(true);
  expect(isPrivateTableFieldChoice({target})).toBe(false);
});

it('keeps only public historical text when a hidden placement shares its definition',()=>{
 const {session}=fixture('servant.drake.skill.sc-drake-2');
 const card=Object.values(session.state.abilityRuntime!.pack.eventCatalog!)[0]!;
 const id=Object.keys(session.state.abilityRuntime!.pack.eventCatalog!)[0]!;
 const project=(scope:string)=>{
   const placement={eventCardId:id,locationId:'shinto',victoryPoints:3,visibility:{scope},privateDetails:'secret'};
   const entry={id:'e',type:'event_placed',round:1,phase:'action' as const,message:id,payload:{placement}};
   return (session as unknown as {projectLogEntry:(row:typeof entry,viewer:string,hidden:string[])=>{payload:Record<string,unknown>}})
     .projectLogEntry(entry,'spectator:journal',[id]).payload;
 };
 const visible=project('public'),dark=project('hidden_until_trigger');
 expect(visible.publicEventName).toBe(card.name);
 expect(visible.publicPlacement).toEqual({locationId:'shinto',victoryPoints:3,visibility:{scope:'public'}});
 expect(dark.publicPlacement).toBeUndefined();
 expect(dark.publicEventName).toBeUndefined();
 expect(JSON.stringify([visible,dark])).not.toContain('secret');
 expect(JSON.stringify([visible,dark])).not.toContain(id);
});

it('separates two proven action nodes without doubling a nested terminal echo or misattributing unbound amounts',()=>{
 const {session,playerId,sourceId}=fixture('servant.drake.skill.sc-drake-2');
 const s=session.state;
 const card=s.cards.find(c=>c.instanceId===sourceId)!;
 card.visibility={scope:'public'};card.zone='attack_area';
 const ability='sc-drake-2.reward-and-move';
 const node=(id:string,fields:Partial<InternalResolutionNode>={}):InternalResolutionNode=>({
   nodeId:id,kind:'action',status:'resolved',effectOutcome:'applied',actorPlayerId:playerId,
   sourceCardInstanceId:sourceId,abilityId:ability,...fields,
 });
 const result=publicTableJournal(s,playerId,{type:'activate_ability',cardInstanceId:sourceId,abilityId:ability},[
   {type:'victory_points_adjusted',playerId,sourceCardId:sourceId,abilityId:ability,delta:2,before:0,after:2},
 ],{attacks:0,sequence:Number.MAX_SAFE_INTEGER,beforePublicCardIds:new Set([sourceId])},[
   node('leaf',{kind:'decision',parentNodeId:'first',affectedLocationIds:['shinto']}),
   node('first',{affectedLocationIds:['shinto']}),
   node('second',{affectedLocationIds:['recon']}),
 ],false);
 expect(result.map(r=>[r.nodes,r.locations,r.deltas])).toEqual([
   [['leaf','first'],['shinto'],undefined],[['second'],['recon'],undefined],
 ]);
});

it('projects actual Akasha clerical privilege alongside separate base recon points',()=>{
 const session=createPostOpeningSession({seed:20260907,humanPlayerIds:humans,preserveRosterOrder:true,
   startingMasterIds:['master.akasha',...referenceSevenMasters.slice(1)]});
 const s=session.state;
 s.round.activePhase='battle';s.eventPlacements=[];s.currentSituationModifiers=[];
 for(const p of s.players){delete p.locationId;p.vp=0;}
 s.players[0]!.locationId='recon';
 s.players[1]!.locationId='recon';
 (session as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(s.players.slice(0,2).map(p=>p.vp)).toEqual([3,2]);
 for(const viewer of ['p1','p2','spectator:journal']){
   const logs=session.projectToClientState(viewer).logs.filter(l=>l.type==='recon_reward_scored');
   expect(logs.map(r=>r.payload)).toEqual([
     {playerId:'p1',vpDelta:3,reasons:[{source:'recon_vp',label:'recon.scout',value:2},
       {source:'recon_vp',label:'akasha.s3.recon',value:1}]},
     {playerId:'p2',vpDelta:2,reasons:[{source:'recon_vp',label:'recon.scout',value:2}]},
   ]);
 }
});

it.each([[2,-2], [2,2]] as const)('keeps same-command mana facts %i and %i in all three projections', (first,second)=>{
  const {session,playerId,sourceId}=fixture('servant.drake.skill.sc-drake-2');
  const s=session.state, r=s.abilityRuntime!;
  const source=s.cards.find(c=>c.instanceId===sourceId)!;
  source.zone='attack_area';
  source.visibility={scope:'public'};
  r.cardState[sourceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  s.round.activePhase='battle';
  const owner=s.players.find(p=>p.id===playerId)!;
  owner.mana=5;
  const def=r.pack.cards[source.definitionId]!;
  const abilityId='sc-drake-2.reward-and-move';
  // Controlled effect program on an isolated loaded definition; the real dispatch,
  // mana settlement, event journal and audience projections below are unchanged.
  r.pack={...r.pack,cards:{...r.pack.cards,[def.id]:{...def,abilities:def.abilities.map(a=>a.id!==abilityId?a:{
    ...a,targets:[],cost:[],effects:[first,second].map(amount=>({type:'adjust_mana',player:'controller',amount})),
  })}}};
  const beforeEvents=r.events.length;
  const viewers=[playerId, s.players.find(p=>p.id!==playerId)!.id, 'spectator:mana-gate'];
  const beforeVisual=session.getClientProjection(playerId).latestVisualEventSeq ?? 0;
  activate(session,playerId,sourceId,abilityId);
  const expected=[{player:playerId,resource:'mana',amount:first},{player:playerId,resource:'mana',amount:second}];
  expect(session.state.players.find(p=>p.id===playerId)!.mana).toBe(5+first+second);
  expect(session.state.abilityRuntime!.events.slice(beforeEvents)
    .filter(e=>e.type==='mana_adjusted'&&e.sourceCardId===sourceId)
    .map(e=>[e.before,e.after,e.delta])).toEqual([[5,5+first,first],[5+first,5+first+second,second]]);
  const visualReceipts=viewers.map(viewer=>{
    expect(facts(session,viewer).filter(f=>f.source===sourceId).flatMap(f=>f.deltas??[])).toEqual(expected);
    return (session.getClientProjection(viewer).recentVisualEvents??[]).filter(e=>
      e.seq>beforeVisual&&e.kind==='resource_delta'&&e.resource==='MANA'&&e.targetPlayerIds?.includes(playerId));
  });
  expect(visualReceipts[0]?.map(e=>e.delta)).toEqual([first,second]);
  expect(new Set(visualReceipts[0]?.map(e=>e.eventId)).size).toBe(2);
  expect(visualReceipts[0]![0]!.seq).toBeLessThan(visualReceipts[0]![1]!.seq);
  expect(visualReceipts).toEqual(viewers.map(()=>visualReceipts[0]));
});
