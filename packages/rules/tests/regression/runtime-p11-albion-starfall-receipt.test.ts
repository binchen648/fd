import { expect,it } from 'vitest';
import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { initializeActionTurns } from '../../src/ability/interpreter';
import { createMatchSession,restoreMatchSession,type MatchSession } from '../../src/match-session';

const native='servant.melusine', replacement='servant.albion';
const starfall=replacement+'.skill.sc-albion-1', abilityId='sc-albion-1.recon-starfall';
const auth={persistenceSecret:'p11-albion-starfall-receipt',persistenceScope:'p11:starfall-receipt'};
function ready(room:MatchSession) {
  for(let n=0;n<14&&room.state.round.activePhase==='round_start';n++){
    const w=room.state.abilityRuntime!.responseWindows[0]!;
    expect(room.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
  }
  expect(room.state.round.activePhase).toBe('preparation');
}
function battle(room:MatchSession) {
  const s=room.state;
  s.round.activePhase='battle';s.eventPlacements=[];s.currentSituationModifiers=[];
  const start=s.round.startingSeat??1;
  const ordered=s.players.filter(p=>p.status==='active')
    .sort((a,b)=>Number(a.seat<start)-Number(b.seat<start)||a.seat-b.seat);
  const last=ordered.at(-1)!;
  s.round.prioritySeat=last.seat;
  const pass=room.passPriority(last.id);
  expect(pass.ok,JSON.stringify(pass.rejection)).toBe(true);
}
function next(room:MatchSession){
  const prior=room.state.round.roundNumber;
  room.runUntilHumanInputOrStop();
  expect(room.state.round.roundNumber).toBe(prior+1);
  ready(room);
}

it('P11 actual replacement-only Albion publishes Starfall debt once to all three audiences across signed restore',()=>{
  let m=afterKiritsuguSetup(createMatchSession({...auth,seed:20261204,startingMasterIds:referenceSevenMasters,
    startingServantIds:[native,'servant.artoriac','servant.artoria-alt','servant.achilles','servant.drake','servant.euryale','servant.tomoe'],
    humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']}));
  ready(m);
  const owner=m.state.players.find(p=>p.servantCardId===native)!.id;
  const foe=m.state.players.find(p=>p.id!==owner)!.id;
  for(const round of [1,2]){
    const s=m.state;
    expect(s.round.roundNumber).toBe(round);
    for(const p of s.players)p.locationId=p.id===owner||p.id===foe?'miyama_town':'shinto';
    const attack=s.cards.find(c=>c.ownerPlayerId===foe&&['deck','hand','discard'].includes(c.zone)&&
      s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&
      Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower)>0)!;
    attack.zone='attack_area';attack.visibility={scope:'public'};
    s.abilityRuntime!.cardState[attack.instanceId]={active:true,faceDown:false,playedRound:round};
    battle(m);
    m=restoreMatchSession(m.serializeSession(),auth);
    expect(m.state.players.find(p=>p.id===owner)?.servantCardId).toBe(round===1?native:replacement);
    next(m);
  }

  const s=m.state,p=s.players.find(p=>p.id===owner)!;
  s.round.activePhase='action';s.round.prioritySeat=p.seat;
  for(const peer of s.players){peer.locationId=peer.id===owner?'magic_workshop':'shinto';if(peer.id===owner)peer.mana=12;}
  initializeActionTurns(s);
  expect(m.dispatchPlayerAction(owner,{type:'normal_move',locationId:'recon'}).ok).toBe(true);
  m=restoreMatchSession(m.serializeSession(),auth);
  const response=m.getPlayerView(owner).legalActions.find(a=>a.type==='resolve_response'&&a.abilityId===abilityId)!;
  expect(m.dispatchPlayerAction(owner,response).ok).toBe(true);
  const choice=m.getPlayerView(owner).legalActions.find(a=>a.type==='choose_target')!;
  expect(choice.candidates).toContain('magic_workshop');
  const beforeActivation=m.state.players.find(p=>p.id===owner)!.mana;
  expect(m.dispatchPlayerAction(owner,{type:'choose_target',decisionId:choice.decisionId,selectedIds:['magic_workshop']}).ok).toBe(true);
  const source=m.state.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===starfall)!;
  expect(source).toMatchObject({zone:'attack_area',visibility:{scope:'public'}});
  const before=m.state.players.find(p=>p.id===owner)!.mana;
  expect(before).toBe(beforeActivation+4);
  const hidden=m.state.cards.find(c=>c.ownerPlayerId===owner&&c.zone==='hand')!;
  const delta=-Math.min(8,before);
  const after=before+delta;
  battle(m);
  expect(m.state.players.find(p=>p.id===owner)?.mana).toBe(after);
  expect(m.state.abilityRuntime!.events.filter(e=>e.type==='albion_starfall_mana_lost_after_battle_phase').map(e=>e.delta)).toEqual([delta]);

  const restored=restoreMatchSession(m.serializeSession(),auth);
  for(const room of [m,restored])for(const viewer of [owner,foe,'spectator:p11']){
    const projection=room.projectToClientState(viewer);
    const facts=projection.logs.flatMap(l=>(l.payload?.automaticFacts??[]) as Array<{
      source?:{id?:string;abilityId?:string};playerId:string;audience?:string;
      change?:{kind:string;resource?:string;before?:number;after?:number;delta?:number};
    }>).filter(f=>f.source?.id===source.instanceId&&f.source.abilityId===abilityId&&f.change?.resource==='mana'&&(f.change.delta??0)<0);
    expect.soft(facts,viewer).toMatchObject([{playerId:owner,audience:'public',change:{kind:'resource',resource:'mana',before,after,delta}}]);
    if(viewer!==owner)expect.soft(JSON.stringify(projection.logs),viewer).not.toContain(hidden.instanceId);
  }
});
