
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import * as rules from '../packages/rules/src/index';
import { createSeededGameState } from '../packages/rules/src/tools/seeded-state';

const skill = 'servant.arthur.skill.sc-arthur-3';
const windSkill = 'servant.arthur.skill.sc-arthur-2';
function setup(wind=false) {
  const archive=JSON.parse(readFileSync('batch3-evidence/arthur-source-bound.json','utf8'));
  const original=archive.cards.find((c:{id:string})=>c.id===(wind?windSkill:skill));
  // Isolate the supported combat clause: the passive reveal bar remains blocked in the full pack.
  if(wind)original.abilities=original.abilities.filter((a:{id:string})=>a.id.endsWith('.invisible-air'));
  const basics=[['fixture.magic','魔术',5],['fixture.force','力量',4]].map(([id,attr,power])=>({
    id,name:id,cardType:'basic_attack',cardFace:{typeLabel:attr,attributes:[attr],cost:0,basePower:power},
    playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],abilities:[],
  }));
  const pack=rules.loadAuthoringJson({...archive,cards:[original,...basics]});
  expect(pack.report).toEqual([]);
  const state=createSeededGameState({activeSeats:[1,2,3]});
  state.cards=[];
  state.round.activePhase='battle'; state.round.prioritySeat=1;
  state.players[0]!.servantCardId='servant.arthur';
  state.players[0]!.locationId='shinto'; state.players[1]!.locationId='shinto'; state.players[2]!.locationId='miyama_town';
  rules.initializeAbilityRuntime(state,pack,{seed:20261205});
  function add(id:string, definitionId:string, playerId:string, zone:'field'|'skill'|'attack_area', active=true) {
    state.cards.push({instanceId:id,definitionId,zone,ownerPlayerId:playerId,controllerPlayerId:playerId,
      visibility:zone==='skill'?{scope:'owner_only',ownerPlayerId:playerId}:{scope:'public'}});
    state.abilityRuntime!.cardState[id]={active,faceDown:false,playedRound:state.round.roundNumber};
  }
  return {state,add};
}
it('Arthur Magic Resistance zeroes engaged opponents’ Magic attacks, not his own, remote, or Force',()=>{
  const {state,add}=setup();
  add('arthur',skill,'p1','field');
  add('local-magic','fixture.magic','p2','attack_area');
  add('local-force','fixture.force','p2','attack_area');
  add('self','fixture.magic','p1','attack_area');
  add('remote','fixture.magic','p3','attack_area');
  const legal=rules.getLegalActions(state,'p1').find(a=>a.type==='activate_ability'&&a.cardInstanceId==='arthur'&&a.abilityId==='sc-arthur-3.magic-resistance');
  expect(legal).toBeDefined();
  expect(rules.dispatchAbilityCommand(state,'p1',legal!).ok).toBe(true);
  expect(['local-magic','local-force','self','remote'].map(id=>rules.calculateCardPower(state,id).value)).toEqual([0,4,5,5]);
});
it.each([[3,1],[4,2]])('Arthur Noble Bloom payment %s offers %s independent VP responses',(cost,total)=>{
  const {state,add}=setup();
  add('arthur',skill,'p1','skill',false);
  state.players[0]!.vp=4;
  state.abilityRuntime!.noblePhantasmCostsThisRound.p1=[{cardId:'recorded-np',cost}];
  rules.processAbilityEvent(state,{id:'arthur-result',type:'after_battle_result_determined',battlePhaseResolutionId:'phase-1',
    battleId:'arthur-battle',resultId:'arthur-result',battleParticipantIds:['p1','p2'],battlefieldId:'shinto',
    battleResult:{winners:['p1'],loserIds:['p2']}});
  for (const suffix of ['noble-bloom','noble-bloom-extra-vp'].slice(0,total)) {
    const legal=rules.getLegalActions(state,'p1').find(a=>a.type==='resolve_response'&&a.abilityId==='sc-arthur-3.'+suffix);
    expect(legal).toBeDefined();
    expect(rules.dispatchAbilityCommand(state,'p1',legal!).ok).toBe(true);
  }
  expect(state.players[0]!.vp).toBe(4+total);
  expect(rules.getLegalActions(state,'p1').some(a=>a.type==='resolve_response'&&a.abilityId.startsWith('sc-arthur-3.noble-bloom'))).toBe(false);
});


it('Wind King zeros Strength only in the same battle; unrelated definitions cannot declare this shape',()=>{
  const {state,add}=setup(true);
  add('arthur',windSkill,'p1','attack_area');
  add('local-magic','fixture.magic','p2','attack_area');
  add('local-force','fixture.force','p2','attack_area');
  add('self','fixture.force','p1','attack_area');
  add('remote','fixture.force','p3','attack_area');
  const legal=rules.getLegalActions(state,'p1').find(a=>a.type==='activate_ability'&&a.cardInstanceId==='arthur'&&a.abilityId==='sc-arthur-2.invisible-air');
  expect(legal).toBeDefined();
  expect(rules.dispatchAbilityCommand(state,'p1',legal!).ok).toBe(true);
  expect(['local-magic','local-force','self','remote'].map(id=>rules.calculateCardPower(state,id).value)).toEqual([5,0,4,4]);
  const raw=JSON.parse(readFileSync('batch3-evidence/arthur-source-bound.json','utf8'));
  const original=raw.cards.find((c:{id:string})=>c.id===windSkill);
  const copy={...original,id:'fixture.not-wind',abilities:original.abilities.filter((a:{id:string})=>a.id.endsWith('.invisible-air'))};
  expect(rules.loadAuthoringJson({...raw,cards:[copy]}).report.length).toBeGreaterThan(0);
});
