import {describe,expect,it} from 'vitest';
import {createInvariantValidator} from '../testing/invariant-validator.mjs';

describe('2B proof of skill close or return',()=>{
 const departed={instanceId:'skill:c',definitionId:'fixture.skill',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area'};
 const before={round:{activePhase:'action',roundNumber:1},cards:[departed]};
 const after={...before,cards:[{...departed,zone:'skill'}]};
 const expectProof=(events:unknown[], accepted:boolean)=>{
  const v=createInvariantValidator(97);
  v.step({context:{step:1},before,after,events});
  expect(v.summary().issues.map(x=>x.type)).toEqual(accepted?[]:['close_without_authority']);
 };
 it('accepts exact native self-close proof in sourceCardId',()=>{
  expectProof([{type:'attack_closed',sourceCardId:'skill:c',playerId:'p1'}],true);
  expectProof([{type:'source_card_closed',sourceCardId:'skill:c',playerId:'p1',abilityId:'sc-artoria-alt-2.angra-mainyu-embrace',resultId:'resolution:227.close'}],true);
 });
 it('rejects generic movement and native close for a different card or player',()=>{
  expectProof([{type:'card_moved',cardInstanceId:'skill:c',fromZone:'attack_area',toZone:'skill'}],false);
  expectProof([{type:'attack_closed',sourceCardId:'skill:other',playerId:'p1'}],false);
  expectProof([{type:'attack_closed',sourceCardId:'skill:c',playerId:'p2'}],false);
 });
 it('matches the exact owned source-return effect while rejecting incomplete or unrelated move proof',()=>{
  const proved={type:'source_card_moved',sourceCardId:'skill:c',cardInstanceId:'skill:c',playerId:'p1',
   fromZone:'attack_area',toZone:'skill',movedCount:1,abilityId:'sc-ereshkigal-2.return-to-skill-zone',
   resultId:'resolution.227.source_card_moved'};
  expectProof([proved],true);
  for(const variant of [
   {type:'card_moved'},{sourceCardId:'skill:other'},{cardInstanceId:'skill:other'},
   {playerId:'p2'},{fromZone:'field'},{toZone:'hand'},{movedCount:2},{abilityId:undefined},{resultId:undefined},
  ]) expectProof([{...proved,...variant}],false);
 });
});
