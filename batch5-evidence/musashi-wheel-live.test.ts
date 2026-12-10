import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {WHEEL_CARD,wheelCount} from '../packages/rules/src/ability/musashi-wheels';
import type {CardInstance} from '../packages/rules/src/schema/card';

it('a real resolved win awards one eligible wheel privately, including signed resume',()=>{
  const raw=JSON.parse(readFileSync(new URL('./servant.musashi.candidate.json',import.meta.url),'utf8'));
  const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
  const pack=loadAuthoringJson(raw);
  expect(pack.report).toEqual([]);
  for(const id of ['card.cardb4','card.cardb1'])pack.cards[id]=lib.rules.cards[id];
  const s=createSeededGameState({activeSeats:[1,2,3]});
  s.eventPlacements=[];
  s.currentSituationModifiers=[];
  s.round.activePhase='battle';
  s.round.prioritySeat=1;
  s.players[0]!.servantCardId='servant.musashi';
  s.players[0]!.locationId='shinto';
  s.players[1]!.locationId='shinto';
  s.players[2]!.locationId='miyama_town';
  const card=(instanceId:string,definitionId:string,playerId:string,zone:CardInstance['zone']):CardInstance=>({
    instanceId,definitionId,ownerPlayerId:playerId,controllerPlayerId:playerId,zone,
    visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:playerId}
  });
  s.cards=[card('wheel',WHEEL_CARD,'p1','skill'),card('winner','card.cardb4','p1','attack_area'),
    card('loser','card.cardb1','p2','attack_area')];
  initializeAbilityRuntime(s,pack);
  for(const c of s.cards.filter(c=>c.zone==='attack_area'))
    s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  const cfg={humanPlayerIds:['p1','p2','p3'],restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'musashi-real-wheel'};
  const room=new MatchSession(cfg,false);
  room.state=s;
  for(let i=0;i<12&&!room.state.abilityRuntime!.pendingDecision;i++){
    room.advanceToNextDecision();
    if(room.state.round.activePhase==='battle'&&!room.state.abilityRuntime!.pendingDecision){
      const p=room.state.players.find(x=>x.seat===room.state.round.prioritySeat);
      if(p)room.passPriority(p.id);
    }
  }
  const view=room.getPlayerView('p1').pendingDecision!;
  expect(view?.candidates.sort()).toEqual(['earth','fire','void','water','wind']);
  expect(room.getPlayerView('p2').pendingDecision).toBeUndefined();
  expect(room.battleHistory.find(r=>r.battlefieldId==='shinto')?.winnerPlayerIds).toEqual(['p1']);
  const resumed=restoreMatchSession(room.serializeSession(),cfg);
  const choose={type:'choose_target' as const,decisionId:view.id,selectedIds:['earth']};
  expect(resumed.dispatchPlayerAction('p1',choose).rejection).toBeUndefined();
  expect(wheelCount(resumed.state,'p1')).toBe(1);
  expect(resumed.dispatchPlayerAction('p1',choose).rejection).toBeDefined();
  expect(wheelCount(restoreMatchSession(resumed.serializeSession(),cfg).state,'p1')).toBe(1);
});
