import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import type { AbilityCommand } from '../../src/ability/types';
import { MatchSession, restoreMatchSession } from '../../src/match-session';

const seats=['p1','p2','p3','p4','p5','p6','p7'];
const masters=['master.waver','master.alice','master.kayneth','master.shinji',
  'master.kiritsugu','master.maiya','master.gatou'];
function setup(leadServant:string) {
  const others=Object.entries(pack.rules.decks).filter(([id,d])=>id!==leadServant&&d.length===12)
    .slice(0,6).map(([id])=>id);
  const m=new MatchSession({seed:17,preserveRosterOrder:true,startingMasterIds:masters,
    startingServantIds:[leadServant,...others],humanPlayerIds:seats});
  for(let i=0;i<24;i++){
    const {pendingDecision:d,responseWindows:[w]}=m.state.abilityRuntime!;
    if(!d&&!w)break;
    if(d)command(m,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else command(m,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  const s=m.state;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  s.modeState={...s.modeState,closedLocations:[],cardPlayForbids:[]};
  for(const p of s.players){p.mana=12;p.locationId=p.id==='p1'?'shinto':p.id==='p2'?'miyama_town':'magic_workshop';}
  return m;
}
function command(m:MatchSession,p:string,input:AbilityCommand) {
  const result=m.dispatchPlayerAction(p,input);
  expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
}
function physical(m:MatchSession,owner:string,defId:string) {
  return m.state.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===defId)!;
}
function deployPhantom(m:MatchSession) {
  const alice=m.state.players.find(p=>p.id==='p2')!;
  Object.assign(m.state.round,{roundNumber:2,activePhase:'advance',prioritySeat:alice.seat});
  command(m,alice.id,{type:'activate_ability',cardInstanceId:physical(m,alice.id,'master.alice.skill.s1').instanceId,
    abilityId:'alice.s1.deploy'});
  const w=m.state.abilityRuntime!.pendingDecision!;
  expect(w.candidates).toContain('shinto');
  command(m,alice.id,{type:'choose_target',decisionId:w.id,selectedIds:['shinto']});
  expect(alice.locationId).toBe('miyama_town');
  expect(m.getClientProjection('p1').view.extraPlayerPresences).toContainEqual({
    playerId:alice.id,locationId:'shinto',kind:'alice_phantom',
  });
}

it('2C P01: Goddess Gaze includes a same-location Alice phantom once and retains exact private choice at reconnect',()=>{
  const m=setup('servant.euryale');
  deployPhantom(m);
  const s=m.state, source=physical(m,'p1','servant.euryale.skill.sc-euryale-3');
  const candidate=physical(m,'p1','card.x-divine-core');
  const p2Hand=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='hand')!;
  const p3Hand=s.cards.find(c=>c.ownerPlayerId==='p3'&&c.zone==='hand')!;
  expect(p2Hand).toBeDefined();
  expect(p3Hand).toBeDefined();
  candidate.zone='hand';candidate.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  advanceAbilityPhase(s,'action',2);
  initializeActionTurns(s);
  s.round.prioritySeat=1;
  command(m,'p1',{type:'skip_normal_move'});
  command(m,'p1',{type:'stage_attack_card',cardInstanceId:source.instanceId,faceDown:false});
  const follow=m.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&a.cardInstanceId!==candidate.instanceId);
  expect(follow).toBeDefined();
  command(m,'p1',follow!);
  command(m,'p1',{type:'confirm_staged_attack'});
  command(m,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-euryale-3.gaze'});
  const d=s.abilityRuntime!.pendingDecision!;
  expect(d.context.selections.players).toEqual(['p1','p2']);
  expect(d.candidates).toContain(candidate.instanceId);
  const restored=restoreMatchSession(m.serializeSession());
  expect(restored.getPlayerView('p1').pendingDecision?.id).toBe(d.id);
  for(const viewer of ['p1','p2','spectator:2c']){
    const view=restored.getPlayerView(viewer);
    expect(view.cards.some(c=>c.instanceId===p2Hand.instanceId)).toBe(true);
    expect(view.cards.some(c=>c.instanceId===p3Hand.instanceId)).toBe(false);
    if(viewer!=='p1')expect(view.pendingDecision).toBeUndefined();
    const logs=JSON.stringify(restored.projectToClientState(viewer).logs);
    expect(logs).not.toContain(p3Hand.instanceId);
  }
  expect(restored.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:[]}).ok).toBe(false);
  command(restored,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[]});
  expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='hands_revealed'&&e.sourceCardId===source.instanceId)).toHaveLength(1);
});

it('2C P01: Waver discards two cards once from each exact-location player, including Alice via her phantom',()=>{
  const m=setup('servant.shakespeare');
  const s=m.state;
  Object.assign(s.round,{activePhase:'action',prioritySeat:1});
  command(m,'p1',{type:'activate_ability',
    cardInstanceId:physical(m,'p1','servant.shakespeare.skill.sc-shakespeare-2').instanceId,
    abilityId:'sc-shakespeare-2.role-reversal'});
  const ascension=physical(m,'p1','master.waver.skill.ascension');
  expect(ascension?.zone).toBe('skill');
  deployPhantom(m);
  s.round.startingSeat=1;s.round.prioritySeat=1;
  const ids=(session:MatchSession,owner:string,zone:'hand'|'discard')=>
    session.state.cards.filter(c=>c.ownerPlayerId===owner && c.zone===zone).map(c=>c.instanceId);
  const relevant=['p1','p2','p3'];
  const before=relevant.map(id=>ids(m,id,'hand'));
  expect(before.every(hand=>hand.length>=2)).toBe(true);
  const mana=s.players.find(p=>p.id==='p1')!.mana;
  command(m,'p1',{type:'activate_ability',cardInstanceId:ascension.instanceId,abilityId:'waver.case-files.random-discard'});
  expect(s.players.find(p=>p.id==='p1')!.mana).toBe(mana-5);
  expect(relevant.map(id=>ids(m,id,'hand'))).toEqual(before);

  const restored=restoreMatchSession(m.serializeSession());
  for(let i=0;i<7&&restored.state.round.activePhase==='advance';i++) {
    const id=restored.projectToClientState().priorityPlayerId!;
    const passed=restored.passPriority(id);
    expect(passed.ok,JSON.stringify(passed.rejection)).toBe(true);
  }
  expect(restored.state.round.activePhase).toBe('action');
  const discarded=relevant.map((id,i)=>ids(restored,id,'discard').filter(cardId=>before[i]!.includes(cardId)));
  expect(discarded.map(cards=>cards.length)).toEqual([2,2,0]);
  expect(restored.state.players.find(p=>p.id==='p2')!.locationId).toBe('miyama_town');
  const after=restoreMatchSession(restored.serializeSession());
  expect(relevant.map(id=>ids(after,id,'hand'))).toEqual(relevant.map(id=>ids(restored,id,'hand')));
  for(const viewer of ['p1','p2','spectator:2c']) {
    const raw=JSON.stringify(after.projectToClientState(viewer).logs);
    for(const cardId of before[2]!)expect(raw).not.toContain(cardId);
  }
});
