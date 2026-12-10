import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';

import type {CardInstance} from '../packages/rules/src/schema/card';

it.each(['win','loss','tie'])('real battle %s: previous round Tengen flip is legal only once in advance and survives signing',outcome=>{
  const raw=JSON.parse(readFileSync(new URL('./servant.musashi.candidate.json',import.meta.url),'utf8'));
  const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
  const pack=loadAuthoringJson(raw);
  expect(pack.report).toEqual([]);
  for(const id of ['card.cardb4','card.cardb1'])pack.cards[id]=lib.rules.cards[id];
  const s=createSeededGameState({activeSeats:[1,2,3]});
  s.eventPlacements=[];
  s.currentSituationModifiers=[];
  s.round.activePhase='battle';s.round.startingSeat=3;
  s.round.prioritySeat=1;
  s.players[0]!.servantCardId='servant.musashi';
  s.players[0]!.locationId='shinto';
  s.players[1]!.locationId='shinto';
  s.players[2]!.locationId='miyama_town';
  const card=(instanceId:string,definitionId:string,playerId:string,zone:CardInstance['zone']):CardInstance=>({
    instanceId,definitionId,ownerPlayerId:playerId,controllerPlayerId:playerId,zone,
    visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:playerId}
  });
  s.cards=[card('tengen','servant.musashi.skill.sc-musashi-tengen','p1','skill'),card('winner',outcome==='loss'?'card.cardb1':'card.cardb4','p1','attack_area'),
    card('loser',outcome==='win'?'card.cardb1':'card.cardb4','p2','attack_area')];
  initializeAbilityRuntime(s,pack);
  for(const c of s.cards.filter(c=>c.zone==='attack_area'))
    s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  s.abilityRuntime!.structuredPlayerFlagsByPlayer={p1:{tengenFace:1}};
  const cfg={humanPlayerIds:['p1','p2','p3'],restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'musashi-real-wheel'};
  const room=new MatchSession(cfg,false);
  room.state=s;
  for(let i=0;i<12&&!room.battleHistory.some(r=>r.battlefieldId==='shinto');i++){
    room.advanceToNextDecision();
    if(room.state.round.activePhase==='battle'&&!room.state.abilityRuntime!.pendingDecision){
      const p=room.state.players.find(x=>x.seat===room.state.round.prioritySeat);
      if(p)room.passPriority(p.id);
    }
  }

  const winners=room.battleHistory.find(f=>f.battlefieldId==='shinto')?.winnerPlayerIds;
  expect(winners).toEqual(outcome==='win'?['p1']:outcome==='loss'?['p2']:['p1','p2']);
  const use={type:'activate_ability',cardInstanceId:'tengen',abilityId:'sc-musashi-tengen.flip'} as const;
  expect(room.dispatchPlayerAction('p1',use).ok).toBe(false);
  for(let n=0;n<50;n++){
    room.runUntilHumanInputOrStop();
    const phase=room.state.round.activePhase, seat=room.state.round.prioritySeat;
    if(room.state.round.roundNumber===2&&phase==='advance'&&seat===1)break;
    const player=room.state.players.find(x=>x.seat===seat);
    if(player)room.passPriority(player.id);
  }
  expect([room.state.round.roundNumber,room.state.round.activePhase,room.state.round.prioritySeat]).toEqual([2,'advance',1]);
  const resumed=restoreMatchSession(room.serializeSession(),cfg);
  expect(resumed.dispatchPlayerAction('p1',use).ok).toBe(outcome!=='loss');
  const after=restoreMatchSession(resumed.serializeSession(),cfg);
  expect(after.state.abilityRuntime!.structuredPlayerFlagsByPlayer!.p1!.tengenFace).toBe(outcome==='loss'?1:2);
  expect(after.dispatchPlayerAction('p1',use).ok).toBe(false);
});
