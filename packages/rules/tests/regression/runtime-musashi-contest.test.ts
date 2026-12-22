import {expect,it} from 'vitest';
import {readFileSync} from 'node:fs';
import {MatchSession,restoreMatchSession} from '../../src/match-session';
import {createSeededGameState} from '../../src/tools/seeded-state';
import {getTotalPowerBreakdowns} from '../../src/core/combat-resolver';
import {initializeAbilityRuntime,initializeActionTurns,calculateCardPower} from '../../src/ability/interpreter';
import {loadAuthoringJson} from '../../src/ability/loader';
import {installStatus} from '../../src/ability/status';
import {WHEEL_CARD,wheelCount} from '../../src/ability/musashi-wheels';
import type {CardInstance} from '../../src/schema/card';

const cfg={humanPlayerIds:['p1','p2','p3'],restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'musashi-contest'};
const np='servant.musashi.skill.sc-musashi-original-noble-phantasm';
const ten='servant.musashi.skill.sc-musashi-tengen';
const library=JSON.parse(readFileSync(new URL('../../../../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
function fixture(outcome:string){
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='battle';s.round.prioritySeat=1;s.round.startingSeat=3;
 s.players[0]!.servantCardId='servant.musashi';
 s.players[0]!.locationId='shinto';
 s.players[1]!.locationId=outcome==='solo'?'miyama_town':'shinto';
 s.players[2]!.locationId='miyama_town';
 const card=(instanceId:string,definitionId:string,zone:CardInstance['zone'],p='p1'):CardInstance=>({
  instanceId,definitionId,zone,controllerPlayerId:p,ownerPlayerId:p,visibility:{scope:'public'}
 });
 s.cards=[card('wheel',WHEEL_CARD,'skill'),card('ten',ten,'skill'),card('np',np,'attack_area'),
  card('other',outcome==='tie'?'card.cardb2':outcome==='defeated-opponent'?'card.cardb4':'card.cardb1','attack_area','p2')];
 if(outcome==='defeated-opponent')s.cards.push(card('earlier','servant.robin.skill.sc-robin-3','discard','p3'));
 const cards=Object.fromEntries(s.cards.map(c=>[c.definitionId,library.rules.cards[c.definitionId]]));
 const pack=loadAuthoringJson(JSON.parse(readFileSync(new URL('../../../../batch5-evidence/servant.musashi.candidate.json',import.meta.url),'utf8')));
 expect(pack.report).toEqual([]);
 Object.assign(pack.cards,cards);
 initializeAbilityRuntime(s,pack);
 const r=s.abilityRuntime!;
 for(const c of s.cards.filter(c=>c.zone==='attack_area'))r.cardState[c.instanceId]={active:true,faceDown:false,playedRound:1};
 r.structuredPlayerFlagsByPlayer={p1:{tengenFace:1}};
 if(outcome==='defeated-opponent')r.effectDefeats=[{round:1,battlefieldId:'shinto',controllerId:'p3',sourceCardId:'earlier',sourceDefinitionId:'servant.robin.skill.sc-robin-3',abilityId:'sc-robin-3.poison',targetPlayerIds:['p2']}];
 if(outcome==='accept'||outcome==='pass')installStatus(s,{id:'maiya_cannot_win_battle_this_round',controllerId:'p1',duration:'this_round'});
 const m=new MatchSession(cfg,false);m.state=s;return m;
}
it.each(['solo','win','defeated-opponent','tie','accept','pass'])('Musashi signed battle %s',outcome=>{
 let m=fixture(outcome);
 const before=m.state.players[0]!.vp;
 for(let i=0;i<14&&!m.battleHistory.some(b=>b.battlefieldId==='shinto');i++){
  m.advanceToNextDecision();
  const w=m.state.abilityRuntime!.responseWindows[0];
  if(w){
   expect(w.controllerId).toBe('p1');
   expect(m.dispatchPlayerAction('p1',outcome==='accept'?{type:'resolve_response',windowId:w.id,cardInstanceId:'np',abilityId:'sc-musashi-original-noble-phantasm.vajra'}:{type:'pass',windowId:w.id}).ok).toBe(true);
  }else if(m.state.round.activePhase==='battle'&&!m.state.abilityRuntime!.pendingDecision){
   const p=m.state.players.find(x=>x.seat===m.state.round.prioritySeat);
   if(p)m.passPriority(p.id);
  }
 }
 const result=m.battleHistory.find(b=>b.battlefieldId==='shinto')!;
 const blocked=['accept','pass'].includes(outcome);
 expect(result.winnerPlayerIds).toEqual(blocked?['p2']:outcome==='tie'?['p1','p2']:['p1']);
 if(blocked)expect(m.state.players[0]!.vp).toBe(before);
 const contestWin=!['solo','pass'].includes(outcome);
 expect.soft(m.state.cards.find(c=>c.instanceId==='np')!.zone).toBe(contestWin?'skill':'attack_area');
 const d=m.getPlayerView('p1').pendingDecision;
 expect(Boolean(d)).toBe(contestWin);
 if(d){
  expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
  m=restoreMatchSession(m.serializeSession(),cfg);
  const choose={type:'choose_target' as const,decisionId:d.id,selectedIds:['earth']};
  expect(m.dispatchPlayerAction('p1',choose).ok).toBe(true);
  expect(m.dispatchPlayerAction('p1',choose).ok).toBe(false);
  expect(wheelCount(m.state,'p1')).toBe(1);
 }
 for(let i=0;i<50;i++){
  m.runUntilHumanInputOrStop();
  const {roundNumber,activePhase,prioritySeat}=m.state.round;
  if(roundNumber===2&&activePhase==='advance'&&prioritySeat===1)break;
  const p=m.state.players.find(x=>x.seat===prioritySeat);
  if(p)m.passPriority(p.id);
 }
 expect(m.state.round.activePhase).toBe('advance');
 m=restoreMatchSession(m.serializeSession(),cfg);
 const flip={type:'activate_ability' as const,cardInstanceId:'ten',abilityId:'sc-musashi-tengen.flip'};
 expect(m.dispatchPlayerAction('p1',flip).ok).toBe(outcome!=='pass');
 expect(m.dispatchPlayerAction('p1',flip).ok).toBe(false);
});

it('resumes a paid first release, keeps total +5 separate from Fire and doubles only base power with Peak',()=>{
 let m=fixture('win');
 const s=m.state,r=s.abilityRuntime!;
 s.round.activePhase='action';
 s.players[0]!.mana=20;
 const source=s.cards.find(c=>c.instanceId==='np')!;
 source.zone='skill';
 delete r.cardState.np;
 r.pack.cards['card.cardb4']=library.rules.cards['card.cardb4'];
 s.cards.push({...source,instanceId:'five',definitionId:'card.cardb4',zone:'hand'});
 r.structuredPlayerFlagsByPlayer={p1:{musashiWheelMask:8}};
 initializeActionTurns(s);
 const send=(cmd:Parameters<MatchSession['dispatchPlayerAction']>[1])=>{
  const result=m.dispatchPlayerAction('p1',cmd);
  expect(result.rejection).toBeUndefined();
  expect(result.ok).toBe(true);
 };
 send({type:'skip_normal_move'});
 for(const cardInstanceId of ['np','five'])send({type:'stage_attack_card',cardInstanceId});
 send({type:'confirm_staged_attack'});
 const d=m.getPlayerView('p1').pendingDecision!;
 expect(d.candidates).toEqual(['yin','yang']);
 expect(m.getPlayerView('p2').pendingDecision).toBeUndefined();
 m=restoreMatchSession(m.serializeSession(),cfg);
 send({type:'choose_target',decisionId:d.id,selectedIds:['yang']});
 const mana=m.state.players[0]!.mana;
 expect(calculateCardPower(m.state,'np').value).toBe(4);
 expect(calculateCardPower(m.state,'five').value).toBe(6);
 send({type:'activate_ability',cardInstanceId:'five',abilityId:'musashi.granted-peak'});
 expect(m.state.players[0]!.mana).toBe(mana-2);
 expect(calculateCardPower(m.state,'five').value).toBe(11);
 expect(getTotalPowerBreakdowns(m.state,{playerId:'p1',totalPower:0}).reduce((sum,line)=>sum+line.value,0)).toBe(5);
});
