import {expect,it} from 'vitest';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {initializeAbilityRuntime} from '../packages/rules/src/ability/interpreter';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {WHEEL_CARD,WHEELS,firstNormalMoveEvent,voidWheelStart,wheelWaterAmount,FIRST_NORMAL_MOVE,claimWheel,effectiveTengenFaces,wheelCount,wheelOptions} from '../packages/rules/src/ability/musashi-wheels';
import {readFileSync} from 'node:fs';
import type {AbilityEvent} from '../packages/rules/src/ability/types';
function setup(){
 const s=createSeededGameState({activeSeats:[1,2,3]});
 const raw=JSON.parse(readFileSync(new URL('./servant.musashi.candidate.json',import.meta.url),'utf8'));
 const pack=loadAuthoringJson({...raw,cards:raw.cards.slice(0,2)});
 initializeAbilityRuntime(s,pack);
 s.players[0]!.servantCardId='servant.musashi';
 s.cards.push({instanceId:'w',definitionId:WHEEL_CARD,controllerPlayerId:'p1',ownerPlayerId:'p1',zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 return s;
}
function result(s:ReturnType<typeof setup>,round:number,winners=['p1']):AbilityEvent {
 s.round.roundNumber=round;
 const phase='battle-phase:'+round,battle=phase+':battle:shinto:1',id=battle+':result',r=s.abilityRuntime!;
 (r.trustedBattleResultSnapshots??={})[id]={battlePhaseResolutionId:phase,battleId:battle,resultId:id,battlefieldId:'shinto',battleParticipantIds:['p1','p2'],winners,loserIds:[]};
 const e={type:'after_controller_wins_battle',id:id+':win:p1',resultId:id,battleId:battle,battlePhaseResolutionId:phase,playerId:'p1'};
 r.processedEvents.push(id,e.id);return e;
}
it('collects only missing wheels from actual wins once per result, including a shared win; all five grant both faces',()=>{
 const s=setup();
 for(const [i,key] of WHEELS.entries()){
  const e=result(s,i+1,i===1?['p1','p2']:['p1']);
  expect(wheelOptions(s,'w',e)).toEqual(WHEELS.slice(i));
  if(i)expect(claimWheel(s,'w',e,['earth'])).toBe(false);
  expect(claimWheel(s,'w',e,[key])).toBe(true);
  expect(claimWheel(s,'w',e,[WHEELS[(i+1)%5]!])).toBe(false);
  expect(wheelCount(s,'p1')).toBe(i+1);
 }
 expect(effectiveTengenFaces(s,'p1')).toEqual(['yin','yang']);
 expect(wheelOptions(s,'w',result(s,6))).toEqual([]);
 expect(wheelCount(s,'p2')).toBe(0);
});
it('does not grant from mere waiver, from another seat, or from forged/missing result evidence',()=>{
 const s=setup(), waived=result(s,1,['p2']);
 expect(wheelOptions(s,'w',waived)).toEqual([]);
 const e=result(s,2);
 expect(wheelOptions(s,'w',{...e,playerId:'p2'})).toEqual([]);
 expect(wheelOptions(s,'w',{...e,resultId:'unknown'})).toEqual([]);
 expect(claimWheel(s,'w',e,['water','void'])).toBe(false);
 s.cards.find(x=>x.instanceId==='w')!.zone='discard';
 expect(wheelOptions(s,'w',e)).toEqual([]);
});

it('water reads the number of acquired wheel types; a normal-move receipt is per round, not per destination',()=>{
 const s=setup(),r=s.abilityRuntime!;
 expect(firstNormalMoveEvent(s,'p1')).toBeUndefined();
 const base=r.pack.cards['servant.musashi.skill.sc-musashi-tengen']!;
 r.pack.cards[WHEEL_CARD]={...base,id:WHEEL_CARD,abilities:[{...base.abilities[0]!,activation:{trigger:FIRST_NORMAL_MOVE}}]};
 const move=firstNormalMoveEvent(s,'p1')!;
 expect(move.playerId).toBe('p1');expect(firstNormalMoveEvent(s,'p2')).toBeUndefined();
 expect(wheelWaterAmount(s,'p1')).toBe(0);
 r.structuredPlayerFlagsByPlayer={p1:{musashiWheelMask:1}};
 expect(wheelWaterAmount(s,'p1')).toBe(0);
 r.structuredPlayerFlagsByPlayer.p1!.musashiWheelMask=5;
 expect(wheelWaterAmount(s,'p1')).toBe(2);
 r.processedEvents.push(move.id);
 expect(firstNormalMoveEvent(s,'p1')).toBeUndefined();
 s.round.roundNumber++;
 expect(firstNormalMoveEvent(s,'p1')?.id).not.toBe(move.id);
 r.structuredPlayerFlagsByPlayer.p1!.musashiWheelMask=31;
 expect(wheelWaterAmount(s,'p1')).toBe(5);
});

it('void observes every active seat once at the real action-turn-start boundary, even when the seat is not Musashi',()=>{
 const s=setup(),r=s.abilityRuntime!;
 r.structuredPlayerFlagsByPlayer={p1:{musashiWheelMask:16}};
 s.round.activePhase='action';
 for(const player of s.players.filter(p=>p.status==='active')){
  const event={id:'action-turn-start:'+s.round.roundNumber+':'+player.id,type:'on_controller_action_turn_start',playerId:player.id};
  s.round.prioritySeat=player.seat;
  expect(voidWheelStart(s,'w',event)).toBe(false);
  r.processedEvents.push(event.id);expect(voidWheelStart(s,'w',event)).toBe(true);
  expect(voidWheelStart(s,'w',{...event,id:'fabricated'})).toBe(false);
 }
 r.structuredPlayerFlagsByPlayer.p1!.musashiWheelMask=1;
 expect(voidWheelStart(s,'w',{id:'action-turn-start:'+s.round.roundNumber+':p3',type:'on_controller_action_turn_start',playerId:'p3'})).toBe(false);
});
