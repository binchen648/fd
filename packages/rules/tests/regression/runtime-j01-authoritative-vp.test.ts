import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import type { AbilityCommand } from '../../src/ability/types';
import { getLegalActions } from '../../src/ability/interpreter';
import { commitObservedAbilityVictoryPoints,settleDefinitionResourceAuditEvents } from '../../src/ability/definition-resource-binding-capability';
import { committedResourceEffect } from '../../src/projection/committed-resource-effect';
import { MatchSession, restoreMatchSession } from '../../src/match-session';

function setup(roles:string[],secondMaster='master.bazett') {
  const extras=Object.entries(pack.rules.decks).filter(([id,d])=>d.length===12&&!roles.includes(id))
    .slice(0,7-roles.length).map(([id])=>id);
  const m=new MatchSession({seed:17,preserveRosterOrder:true,humanPlayerIds:Array.from({length:7},(_,i)=>'p'+(i+1)),
    startingMasterIds:['master.alice',secondMaster,'master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:[...roles,...extras]});
  for(let i=0;i<24;i++){
    const {pendingDecision:d,responseWindows:[w]}=m.state.abilityRuntime!;
    if(!d&&!w) break;
    if(d) send(m,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else send(m,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  const s=m.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  s.modeState={...s.modeState,closedLocations:[],cardPlayForbids:[]};
  for (const p of s.players){p.mana=12;p.vp=8;p.locationId=p.seat<=2?'miyama_town':'magic_workshop';}
  return m;
}
function send(m:MatchSession,p:string,a:AbilityCommand){ const result=m.dispatchPlayerAction(p,a); expect(result.ok,JSON.stringify(result.rejection)).toBe(true);return result; }
function lead(m:MatchSession,id:string,phase:'action'|'battle'='action'){
  Object.assign(m.state.round,{activePhase:phase,prioritySeat:m.state.players.find(p=>p.id===id)!.seat});
}
function play(m:MatchSession,p:string,defId:string,hidden:number,faceUp=0){
  lead(m,p);
  send(m,p,{type:'skip_normal_move'});
  const source=m.state.cards.find(c=>c.definitionId===defId&&c.controllerPlayerId===p)!;
  send(m,p,{type:'stage_attack_card',cardInstanceId:source.instanceId});
  for(let i=0;i<faceUp;i++){
    const a=getLegalActions(m.state,p).find(a=>a.type==='stage_attack_card'&&!a.faceDown&&a.cardInstanceId!==source.instanceId&&
      m.state.cards.find(c=>c.instanceId===a.cardInstanceId)?.zone==='hand');
    expect(a).toBeDefined(); send(m,p,a!);
  }
  for(let i=0;i<hidden;i++){
    const a=getLegalActions(m.state,p).find(a=>a.type==='stage_attack_card'&&a.faceDown);
    expect(a).toBeDefined(); send(m,p,a!);
  }
  send(m,p,{type:'confirm_staged_attack'});
  return source.instanceId;
}
const journal=(m:MatchSession)=>m.projectToClientState('spectator:j01').logs.flatMap(row=>Array.isArray(row.payload?.tableJournal)?row.payload.tableJournal:[]);
const score=(m:MatchSession,id:string)=>m.state.players.find(p=>p.id===id)!;

it('J01: Poison Gas and Wither each emit the actual committed -1 VP and are not no-change',()=>{
  const m=setup(['servant.ozymandias','servant.hassanser','servant.leonidas']);
  const source=play(m,'p2','servant.hassanser.skill.sc-hassanser-2',1,1);
  const abilities=['sc-hassanser-2.poison-gas','sc-hassanser-2.wither'] as const;
  for(const [i,abilityId] of abilities.entries()){
    lead(m,'p2',i===0?'action':'battle');
    send(m,'p2',{type:'activate_ability',cardInstanceId:source,abilityId});
    expect(score(m,'p1').vp).toBe(7-i);
  }
  const receipts=journal(m).filter(f=>f.source===source&&f.kind==='activation');
  expect(receipts).toEqual(abilities.map((_,i)=>expect.objectContaining({
    abilityNumber:i+1,outcome:'applied',deltas:[{player:'p1',amount:-1}],
  })));
  expect(m.state.abilityRuntime!.events.filter(e=>e.sourceCardId===source&&e.type==='victory_points_adjusted')
    .map(e=>[e.abilityId,e.controllerId,e.playerId,e.before,e.after,e.delta]))
    .toEqual([[abilities[0],'p2','p1',8,7,-1],[abilities[1],'p2','p1',7,6,-1]]);
});

it('J01: same-location Caren halves a true Self Modification servant VP gain and converts only the loss once',()=>{
  const m=setup(['servant.hassan','servant.medusa','servant.leonidas'],'master.caren');
  const caren=m.state.cards.find(c=>c.definitionId==='master.caren.skill.s2'&&c.ownerPlayerId==='p2');
  expect(caren).toMatchObject({zone:'skill',visibility:{scope:'owner_only'}});
  const source=play(m,'p1','servant.hassan.skill.sc-hassan-2',1);
  expect([score(m,'p1').vp,score(m,'p2').vp,score(m,'p2').mana]).toEqual([9,9,11]);
  const receipts=m.state.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted');
  expect(receipts.map(e=>[e.sourceCardId,e.playerId,e.delta])).toEqual([
    [source,'p1',2],[caren!.instanceId,'p1',-1],[caren!.instanceId,'p2',1],
  ]);
  expect(journal(m)).toContainEqual(expect.objectContaining({source,deltas:[{player:'p1',amount:1}]}));
  expect(journal(m).some(f=>f.source===caren!.instanceId)).toBe(false);
});

it('J01: Caren does not halve a real servant gain in a different location',()=>{
  const m=setup(['servant.hassan','servant.medusa','servant.leonidas'],'master.caren');
  score(m,'p2').locationId='shinto';
  const source=play(m,'p1','servant.hassan.skill.sc-hassan-2',1);
  expect([score(m,'p1').vp,score(m,'p2').vp,score(m,'p2').mana]).toEqual([10,8,12]);
  expect(journal(m)).toContainEqual(expect.objectContaining({source,deltas:[{player:'p1',amount:2}]}));
});

it('J01: sequential gross gains settle Caren exactly once each, and rounded-to-zero never publishes gain',()=>{
  const m=setup(['servant.hassan','servant.medusa','servant.leonidas'],'master.caren');
  const s=m.state, r=s.abilityRuntime!;
  const start=r.events.length;
  const origin={playerId:'p1',controllerId:'p1',sourceCardId:'p1-servant.hassan.skill.sc-hassan-2',
    abilityId:'servant.hassan.skill.sc-hassan-2.on-play-hide-and-vp'};
  const each=[2,2,1].map(gain=>commitObservedAbilityVictoryPoints(s,{...origin,after:score(m,'p1').vp+gain}).event!);
  expect(each.map(e=>committedResourceEffect(e)?.amount)).toEqual([1,1,undefined]);
  expect([score(m,'p1').vp,score(m,'p2').vp,score(m,'p2').mana]).toEqual([10,11,9]);
  settleDefinitionResourceAuditEvents(s,start);
  expect([score(m,'p1').vp,score(m,'p2').vp,score(m,'p2').mana]).toEqual([10,11,9]);
});

it('J01: crossing 2 to 1 mana retires Caren media before the next committed gain in the same action',()=>{
  const m=setup(['servant.hassan','servant.medusa','servant.leonidas'],'master.caren');
  const s=m.state,r=s.abilityRuntime!,start=r.events.length;
  score(m,'p2').mana=2;
  const origin={playerId:'p1',controllerId:'p1',sourceCardId:'p1-servant.hassan.skill.sc-hassan-2',
    abilityId:'servant.hassan.skill.sc-hassan-2.on-play-hide-and-vp'};
  const two=[2,2].map(gain=>commitObservedAbilityVictoryPoints(s,{...origin,after:score(m,'p1').vp+gain}).event!);
  expect(two.map(e=>committedResourceEffect(e)?.amount)).toEqual([1,2]);
  expect([score(m,'p1').vp,score(m,'p2').vp,score(m,'p2').mana]).toEqual([11,9,1]);
  settleDefinitionResourceAuditEvents(s,start);
  expect(r.events.filter(e=>e.type==='definition_skill_removed_on_first_mana_crossing')).toHaveLength(1);
  expect(s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='master.caren.skill.s2')?.zone).toBe('removed_from_game');
  expect([score(m,'p1').vp,score(m,'p2').vp,score(m,'p2').mana]).toEqual([11,9,1]);
});

it('2C P01: Caren counts an exact-location Alice phantom as one opponent for actual servant VP',()=>{
  const m=setup(['servant.hassan','servant.medusa','servant.leonidas'],'master.caren');
  const s=m.state, alice=score(m,'p1'), caren=score(m,'p2');
  caren.locationId='shinto';
  Object.assign(s.round,{roundNumber:2,activePhase:'advance',prioritySeat:alice.seat});
  const phantomSource=s.cards.find(c=>c.ownerPlayerId===alice.id && c.definitionId==='master.alice.skill.s1')!;
  send(m,alice.id,{type:'activate_ability',cardInstanceId:phantomSource.instanceId,abilityId:'alice.s1.deploy'});
  const pending=s.abilityRuntime!.pendingDecision!;
  expect(pending.candidates).toContain('shinto');
  send(m,alice.id,{type:'choose_target',decisionId:pending.id,selectedIds:['shinto']});
  expect(alice.locationId).toBe('miyama_town');
  expect(m.getClientProjection(caren.id).view.extraPlayerPresences).toContainEqual({
    playerId:alice.id,locationId:'shinto',kind:'alice_phantom',
  });
  const source=play(m,alice.id,'servant.hassan.skill.sc-hassan-2',1);
  expect([score(m,alice.id).vp,score(m,caren.id).vp,score(m,caren.id).mana]).toEqual([9,9,11]);
  expect(journal(m)).toContainEqual(expect.objectContaining({source,deltas:[{player:alice.id,amount:1}]}));
  const media=s.cards.find(c=>c.ownerPlayerId===caren.id && c.definitionId==='master.caren.skill.s2')!;
  const restored=restoreMatchSession(m.serializeSession());
  for (const candidate of [m,restored]) {
    expect([score(candidate,alice.id).vp,score(candidate,caren.id).vp,score(candidate,caren.id).mana]).toEqual([9,9,11]);
    expect(candidate.state.abilityRuntime!.events.filter(e=>e.sourceCardId===media.instanceId && e.type==='victory_points_adjusted')
      .map(e=>[e.playerId,e.delta])).toEqual([[alice.id,-1],[caren.id,1]]);
    for (const viewer of [alice.id,'p3','spectator:2c']) {
      expect(JSON.stringify(candidate.projectToClientState(viewer).logs)).not.toContain(media.instanceId);
    }
  }
});

it('freezes a public resource effect source face at dispatch, independently of later zone changes',()=>{
  const m=setup(['servant.ozymandias','servant.hassanser','servant.leonidas']);
  const source=play(m,'p2','servant.hassanser.skill.sc-hassanser-2',1,1);
  lead(m,'p2','action');send(m,'p2',{type:'activate_ability',cardInstanceId:source,abilityId:'sc-hassanser-2.poison-gas'});
  const card=m.state.cards.find(c=>c.instanceId===source)!;
  const face=m.state.abilityRuntime!.pack.cards[card.definitionId]!.name;
  const rows=(session:MatchSession,who:string)=>session.projectToClientState(who).logs.flatMap(l=>
    Array.isArray(l.payload?.tableJournal)?l.payload.tableJournal:[]).filter(f=>f.source===source&&f.deltas?.length);
  const before=rows(m,'p1');
  expect(before).toContainEqual(expect.objectContaining({actor:'p2',sourceOwnerPlayerId:'p2',publicSourceName:face,
    players:['p1'],deltas:[{player:'p1',amount:-1}]}));
  card.zone='skill';card.visibility={scope:'owner_only',ownerPlayerId:'p2'};
  const restored=restoreMatchSession(m.serializeSession());
  for (const viewer of ['p1','p2','spectator:contract']) expect(rows(restored,viewer)).toEqual(before);
});
