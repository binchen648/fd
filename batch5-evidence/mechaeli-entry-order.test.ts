import {expect,it} from 'vitest';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {orderedRoundPlayers} from '../packages/rules/src/ability/interpreter';
import {opponentEnteredControllerBattlefield as enters, laterOpponentsAtControllerBattlefield as later} from '../packages/rules/src/ability/battlefield-entry-order';

function setup(){
  const s=createSeededGameState({activeSeats:[1,2,3,4]});
  for (const p of s.players.filter(p=>p.status==='active')) p.locationId='shinto';
  s.round.activePhase='action'; s.round.startingSeat=3; s.round.prioritySeat=2;
  return s;
}

it('entry predicate requires an actual move or current matching deployment at the controller battlefield',()=>{
  const s=setup(),e={id:'move',type:'after_controller_enters_location',locationChanged:true,playerId:'p2',locationId:'shinto'};
  expect(enters(s,'p1',e)).toBe(true);
  expect(enters(s,'p1',{...e,locationChanged:false})).toBe(false);
  expect(enters(s,'p2',e)).toBe(false);
  const d={...e,type:'after_player_deployed_to_location',id:'deploy-location:'+s.round.roundNumber+':p2'};
  expect(enters(s,'p1',d)).toBe(true);
  expect(enters(s,'p1',{...d,id:'deploy-location:'+(s.round.roundNumber-1)+':p2'})).toBe(false);
  s.players.find(p=>p.id==='p2')!.locationId=undefined;
  expect(enters(s,'p1',d)).toBe(false);
});

it('later-target predicate uses authoritative round order rather than priority or numeric seats',()=>{
  const s=setup(), targets=()=>later(s,'p4',orderedRoundPlayers(s));
  expect(targets()).toEqual(['p1','p2']);
  s.players.find(p=>p.id==='p2')!.locationId=undefined;
  expect(targets()).toEqual(['p1']);
  Object.assign(s,{modeState:{neroRoundOrder:{round:s.round.roundNumber,playerId:'p1',position:'first'}}});
  expect(targets()).toEqual([]);
});
