import { expect, it } from 'vitest';
import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { initializeActionTurns } from '../../src/ability/interpreter';
import { createMatchSession, type MatchSession } from '../../src/match-session';

const baseServants=['servant.okita-alt','servant.hassanhf','servant.amakusa','servant.tezcat','servant.morgan','servant.carmilla','servant.darius'];
const seats=Array.from({length:7},(_,i)=>'p'+(i+1));

function fixture(definitionId:string, phase:'action'|'battle'='action') {
  const session=createMatchSession({seed:19,startingMasterIds:referenceSevenMasters,startingServantIds:baseServants,humanPlayerIds:seats});
  finishOpening(session);
  const s=session.state;
  const r=s.abilityRuntime!;
  r.hostRequests=[];r.responseWindows=[];delete r.pendingDecision;
  s.eventPlacements=[];s.currentSituationModifiers=[];s.modeState={...s.modeState,cardPlayForbids:[]};
  const source=s.cards.find(c=>c.definitionId===definitionId)!;
  const actor=s.players.find(p=>p.id===source.controllerPlayerId)!;
  for(const p of s.players)p.locationId='shinto';
  actor.mana=12;
  s.round.activePhase=phase;s.round.prioritySeat=actor.seat;
  source.zone='attack_area';source.visibility={scope:'public'};
  s.abilityRuntime!.cardState[source.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  if(phase==='action') {
    initializeActionTurns(s);
    const sent=session.dispatchPlayerAction(actor.id,{type:'skip_normal_move'});
    expect(sent.ok,JSON.stringify(sent.rejection)).toBe(true);
  }
  return {session,s,source,actor,outsider:s.players.find(p=>p.id!==actor.id)!};
}

function selectTop(s:MatchSession['state'],owner:string,defs:string[]){
  const top=s.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='deck').slice(0,defs.length);
  if(top.length!==defs.length)throw new Error('Missing deck for fixture');
  top.forEach((c,i)=>{c.definitionId=defs[i]!;});
  return top;
}
function effects(session:MatchSession,viewer:string){
  return session.getClientProjection(viewer).recentVisualEvents?.filter(x=>x.kind==='skill_effect_feedback')??[];
}

it('reports a public Boundless match and an opaque mismatch in their actual order',()=>{
  const {session,s,source,actor,outsider}=fixture('servant.okita-alt.skill.sc-okita-alt-2');
  const [hit,miss]=selectTop(s,actor.id,['card.cardq1','card.cardb1']);
  const sent=session.dispatchPlayerAction(actor.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-okita-alt-2.boundless'});
  expect(sent.ok,JSON.stringify(sent.rejection)).toBe(true);
  expect(s.cards.find(c=>c.instanceId===hit!.instanceId)?.zone).toBe('attack_area');
  expect(s.cards.find(c=>c.instanceId===miss!.instanceId)?.zone).toBe('discard');
  const projected=effects(session,outsider.id).filter(e=>e.cardInstanceId===source.instanceId);
  expect(projected).toHaveLength(1);
  expect(projected[0]!.summaryZh).toMatch(/同属性：迅捷.*加入攻击，魔力 −1；抽到的牌不符合匹配条件 → 弃置，停止不断/);
  expect(projected[0]!.attackCardRoutes?.map(route=>[route.destination,route.count])).toEqual([['attack_area',1],['discard',1]]);
  expect(JSON.stringify(projected)).not.toContain(miss!.instanceId);
  const receipts=s.abilityRuntime!.events.filter(e=>e.type==='ability_attack_route_feedback');
  expect(receipts.map(e=>e.details?.outcome)).toEqual(['matching_join','no_match']);
  expect(receipts[1]!.cardInstanceId).toBeUndefined();
});

it('reports only a count and destination for Hundred Personas hidden joins',()=>{
  const {session,s,source,actor,outsider}=fixture('servant.hassanhf.skill.sc-hassanhf-2');
  const hidden=selectTop(s,actor.id,['card.cardq1','card.cardb1']);
  const sent=session.dispatchPlayerAction(actor.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-hassanhf-2.draw-dark'});
  expect(sent.ok,JSON.stringify(sent.rejection)).toBe(true);
  for(const c of hidden) {
    expect(s.cards.find(x=>x.instanceId===c.instanceId)?.zone).toBe('attack_area');
    expect(s.abilityRuntime!.cardState[c.instanceId]?.faceDown).toBe(true);
  }
  const projected=effects(session,outsider.id).filter(e=>e.cardInstanceId===source.instanceId);
  expect(projected).toHaveLength(1);
  expect(projected[0]!.summaryZh).toBe('从牌库抽 2 张 → 暗置加入攻击');
  expect(projected[0]!.attackCardRoutes).toEqual([{
    deckPlayerId:actor.id,destinationPlayerId:actor.id,destination:'attack_area',count:2,
  }]);
  const receipts=s.abilityRuntime!.events.filter(e=>e.type==='ability_attack_route_feedback');
  expect(receipts).toHaveLength(2);
  for(const c of hidden) {
    expect(JSON.stringify(projected)).not.toContain(c.instanceId);
    expect(JSON.stringify(receipts)).not.toContain(c.instanceId);
    expect(JSON.stringify(receipts)).not.toContain(c.definitionId);
  }
});

it('projects a real Amakusa borrowed-attack receipt from the selected opponent deck',()=>{
  const {session,s,source,actor,outsider}=fixture('servant.amakusa.skill.sc-amakusa-1','battle');
  const [top]=selectTop(s,outsider.id,['card.cardq1']);
  const activated=session.dispatchPlayerAction(actor.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-amakusa-1.borrow-deck-top'});
  expect(activated.ok,JSON.stringify(activated.rejection)).toBe(true);
  const pick=s.abilityRuntime!.pendingDecision!;
  expect(pick.candidates).toContain(outsider.id);
  const choice=session.dispatchPlayerAction(actor.id,{type:'choose_target',decisionId:pick.id,selectedIds:[outsider.id]});
  expect(choice.ok,JSON.stringify(choice.rejection)).toBe(true);
  expect(s.cards.find(c=>c.instanceId===top!.instanceId)).toMatchObject({zone:'attack_area',controllerPlayerId:actor.id,ownerPlayerId:outsider.id});
  const expected=s.abilityRuntime!.pack.cards[top!.definitionId]!.name;
  expect(effects(session,outsider.id).map(e=>e.summaryZh)).toContain(`从对手牌库借入【${expected}】 → 明置加入攻击`);
});

it('emits a count only once the trusted Tezcat rows really commit',()=>{
  const {session,s,source,actor,outsider}=fixture('servant.tezcat.skill.sc-tezcat-2','battle');
  const [top]=selectTop(s,outsider.id,['card.cardq1']);
  // Exercise the owned commit seam directly: the private-planner protocol and legality tests are separate.
  const commit=(session as unknown as {commitTezcatS2Rows(
    battle:{battlefieldId:'shinto';sourceCardInstanceId:string},
    rows:{playerId:string;requestedVpDebit:number;deckTopInstanceIds:string[]}[],
  ):boolean}).commitTezcatS2Rows.bind(session);
  s.players.find(p=>p.id===outsider.id)!.vp=3;
  const battle={battlefieldId:'shinto' as const,sourceCardInstanceId:source.instanceId};
  expect(commit(battle,[{playerId:outsider.id,requestedVpDebit:1,deckTopInstanceIds:['not-the-current-top']}])).toBe(false);
  expect(effects(session,actor.id)).toHaveLength(0);
  expect(commit(battle,[{playerId:outsider.id,requestedVpDebit:1,deckTopInstanceIds:[top!.instanceId]}])).toBe(true);
  expect(s.cards.find(c=>c.instanceId===top!.instanceId)?.zone).toBe('attack_area');
  const events=effects(session,actor.id);
  expect(events).toHaveLength(1);
  expect(events[0]).toMatchObject({actorPlayerId:outsider.id,summaryZh:'牌堆顶 1 张 → 明置加入攻击',
    attackCardRoutes:[{deckPlayerId:outsider.id,destinationPlayerId:outsider.id,destination:'attack_area',count:1}],
  });
  expect(JSON.stringify(events)).not.toContain(top!.instanceId);
});
