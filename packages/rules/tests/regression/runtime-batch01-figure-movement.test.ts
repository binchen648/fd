import { expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { advanceAbilityPhase, initializeActionTurns } from '../../src/ability/interpreter';
import { alicePhantom } from '../../src/ability/alice-play-and-loss';
import { effectiveLocationRestrictionBlocksMovement } from '../../src/ability/effective-location-restriction-capability';
import type { AbilityCommand } from '../../src/ability/types';
import type { LocationId } from '../../src/schema/location';
import { MatchSession, restoreMatchSession } from '../../src/match-session';

const auth={persistenceSecret:'p01-figure-movement',persistenceScope:'p01'};
const seats=['p1','p2','p3','p4','p5','p6','p7'];
function room(master:string, servant:string) {
  const servants=Object.entries(pack.rules.decks).filter(([id,cards])=>id!==servant&&cards.length===12).slice(0,6).map(([id])=>id);
  const m=new MatchSession({...auth,seed:17,preserveRosterOrder:true,humanPlayerIds:seats,
    startingMasterIds:[master,'master.alice','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'],
    startingServantIds:[servant,...servants]});
  for(let k=0;k<25;k++){
    const {pendingDecision:d,responseWindows:[w]}=m.state.abilityRuntime!;
    if(d)send(m,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else if(w)send(m,w.controllerId,{type:'decline_this_window',windowId:w.id});
    else break;
  }
  m.state.eventPlacements=[];
  m.state.currentSituationModifiers=[];
  m.state.modeState.closedLocations=[];
  for(const p of m.state.players){p.mana=12;p.locationId=p.id==='p1'?'shinto':'recon';}
  return m;
}
function send(m:MatchSession,actor:string,input:AbilityCommand){
  const out=m.dispatchPlayerAction(actor,input);
  expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
}
const body=(m:MatchSession,actor:string)=>m.state.players.find(p=>p.id===actor)!;
function skill(m:MatchSession,actor:string,physical:string,abilityId:string){
  const card=m.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===physical)!;
  expect(card).toBeDefined();
  send(m,actor,{type:'activate_ability',cardInstanceId:card.instanceId,abilityId});
}
function pick(m:MatchSession,actor:string,id:string) {
  const d=m.state.abilityRuntime!.pendingDecision!;
  expect(d.candidates).toContain(id);
  send(m,actor,{type:'choose_target',decisionId:d.id,selectedIds:[id]});
}
function deployPhantom(m:MatchSession,field:LocationId) {
  Object.assign(m.state.round,{activePhase:'advance',prioritySeat:2});
  skill(m,'p2','master.alice.skill.s1','alice.s1.deploy');
  pick(m,'p2',field);
  expect(alicePhantom(m.state,'p2')?.location).toBe(field);
}
function beginAction(m:MatchSession,seat=1){
  advanceAbilityPhase(m.state,'action',m.state.round.roundNumber);
  initializeActionTurns(m.state);
  m.state.round.startingSeat=1;
  m.state.round.prioritySeat=seat;
}
it('P01-02: 矛盾螺旋 binds the phantom at Shinto but not remote movement and still requires one shared dark card',()=>{
  const m=room('master.araya','servant.shakespeare');
  for(let round=1;round<=5;round++){
    Object.assign(m.state.round,{roundNumber:round,activePhase:'advance',prioritySeat:1});
    delete body(m,'p1').locationId;
    m.state.modeState.terrainAssignments={};
    send(m,'p1',{type:'deploy_player',locationId:'shinto',terrainBid:0});
  }
  beginAction(m);
  skill(m,'p1','servant.shakespeare.skill.sc-shakespeare-2','sc-shakespeare-2.role-reversal');
  const araya=m.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.araya.skill.ascension')!;
  expect(araya.zone).toBe('skill');
  body(m,'p2').locationId='magic_workshop';
  deployPhantom(m,'shinto');
  beginAction(m,2);
  const hand=m.state.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='hand');
  const first=hand[0]!.instanceId, second=hand[1]!.instanceId;
  expect(effectiveLocationRestrictionBlocksMovement(m.state,'p2','shinto')).toBe(true);
  expect(effectiveLocationRestrictionBlocksMovement(m.state,'p2','magic_workshop')).toBe(false);
  send(m,'p2',{type:'normal_move',locationId:'miyama_town'});
  expect(alicePhantom(m.state,'p2')?.location).toBe('shinto');
  send(m,'p2',{type:'stage_attack_card',cardInstanceId:first});
  expect(m.dispatchPlayerAction('p2',{type:'stage_attack_card',cardInstanceId:second}).ok).toBe(false);
  send(m,'p2',{type:'stage_attack_card',cardInstanceId:second,faceDown:true});
  send(m,'p2',{type:'confirm_staged_attack'});
  expect(m.state.abilityRuntime!.cardState[second]?.faceDown).toBe(true);
});

function armedMecha(aliceBody:LocationId,phantom:LocationId) {
  const m=room('master.waver','servant.mechaeli');
  for(const p of m.state.players.slice(2))p.locationId='magic_workshop';
  if(aliceBody==='miyama_town')body(m,'p3').locationId='miyama_town';
  body(m,'p2').locationId=aliceBody;
  deployPhantom(m,phantom);
  beginAction(m);
  send(m,'p1',{type:'skip_normal_move'});
  const card=m.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.mechaeli.skill.sc-mechaeli-1')!;
  send(m,'p1',{type:'stage_attack_card',cardInstanceId:card.instanceId});
  const {legalActions}=m.getPlayerView('p1');
  const basic=legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&a.cardInstanceId!==card.instanceId);
  expect(basic).toBeDefined();
  send(m,'p1',basic!);
  const next=m.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&a.cardInstanceId!==basic!.cardInstanceId);
  expect(next).toBeDefined();
  send(m,'p1',next!);
  send(m,'p1',{type:'confirm_staged_attack'});
  advanceAbilityPhase(m.state,'battle');
  m.state.round.prioritySeat=1;
  return {m,card};
}
it('P01-03: 砰！ from a lone same-battlefield phantom uses that arrow and leaves the remote main figure in place',()=>{
  const {m,card}=armedMecha('miyama_town','shinto');
  skill(m,'p1',card.definitionId,'sc-mechaeli-1.bang-combat');
  pick(m,'p1','p2');
  const destination=m.state.abilityRuntime!.pendingDecision!;
  expect(destination.candidates).toEqual(['recon']);
  expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:destination.id,selectedIds:['miyama_town']}).ok).toBe(false);
  pick(m,'p1','recon');
  for(const viewer of ['p1','p2','spectator:move']){
    const facts=m.projectToClientState(viewer).logs.flatMap(l=>l.payload?.tableJournal??[]);
    expect(facts).toContainEqual(expect.objectContaining({moves:[
      {player:'p2',from:'shinto',to:'recon',pawn:'phantom'},
    ]}));
  }
  expect(body(m,'p2').locationId).toBe('miyama_town');
  expect(alicePhantom(m.state,'p2')?.location).toBe('recon');
});
it('P01-03: an earlier Alice cannot be chosen through either pawn',()=>{
  const {m,card}=armedMecha('shinto','shinto');
  m.state.round.startingSeat=2;
  expect(m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:card.instanceId,abilityId:'sc-mechaeli-1.bang-combat'}).ok).toBe(false);
  expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
});
it.each(['body','phantom'] as const)('P01-03: 砰！ offers both eligible pawns to the source, with a signed %s branch',figure=>{
  const {m,card}=armedMecha('shinto','shinto');
  skill(m,'p1',card.definitionId,'sc-mechaeli-1.bang-combat');
  pick(m,'p1','p2');
  const pending=m.state.abilityRuntime!.pendingDecision!;
  expect(pending.candidates).toEqual(['body','phantom']);
  const restored=restoreMatchSession(m.serializeSession(),auth);
  expect(restored.getPlayerView('p2').pendingDecision).toBeUndefined();
  expect(restored.dispatchPlayerAction('p2',{type:'choose_target',decisionId:pending.id,selectedIds:[figure]}).ok).toBe(false);
  pick(restored,'p1',figure);
  const restoredAgain=restoreMatchSession(restored.serializeSession(),auth);
  pick(restoredAgain,'p1','recon');
  expect(body(restoredAgain,'p2').locationId).toBe(figure==='body'?'recon':'shinto');
  expect(alicePhantom(restoredAgain.state,'p2')?.location).toBe(figure==='phantom'?'recon':'shinto');
});
