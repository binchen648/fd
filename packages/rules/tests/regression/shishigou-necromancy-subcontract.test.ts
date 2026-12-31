import { describe, expect, it } from 'vitest';
import * as rules from '../../src/index';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { currentDeploymentBonus, terrainBonusAt } from '../../src/core/terrain-advantage';
import { assignDeploymentTerrain, ownedTerrainBase, terrainBonusWriteRows } from '../../src/ability/terrain-state';
import type { GameState } from '../../src/schema/game';

// Isolated authoring probes only: no Shishigou owner, no cold-storage or
// ascension authorization, no production registration. Establish which
// shared effect shapes can implement already-selected spell consequences.
const ID='fixture.necromancy-effect.skill', SOURCE='fixture-necromancy-source';
const STRENGTH='fixture.necromancy-strength', MAGIC='fixture.necromancy-magic', MOVE='fixture.necromancy-move';
const phase={phase:'action',opens:'controller_action_window',requiresSourceState:'active'};
const common={kind:'phase_action',activation:phase,conditions:[],cost:[],ruleModifiers:[],creates:[],lifecycle:{},responseWindow:{},limit:{},visibility:{},execution:{mode:'automatic'}};
function setup() {
  const pack=rules.loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.necromancy-owner',name:'Necromancy shared-effect fixture',class:'Caster',cards:[{
    id:ID,name:'Necromancy shared-effect fixture',cardType:'servant_skill',cardFace:{cost:0,basePower:0},playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],abilities:[
      {...common,id:STRENGTH,printedClause:'移动至一处战场并获得2点地利。',targets:[{id:'destination',type:'location',count:{min:1,max:1},constraints:[{type:'any_enabled_location'},{type:'location_kind',locationKind:'battlefield'}]}],effects:[{type:'move_player',player:'controller',to:'destination'},{type:'create_modifier',modifier:{type:'terrain_bonus',amount:2,duration:'this_round',scope:{subject:'controller'}}}]},
      {...common,id:MOVE,printedClause:'移动至一处战场。',targets:[{id:'destination',type:'location',count:{min:1,max:1},constraints:[{type:'any_enabled_location'},{type:'location_kind',locationKind:'battlefield'}]}],effects:[{type:'move_player',player:'controller',to:'destination'}]},
      {...common,id:MAGIC,printedClause:'将你的地利变为2倍。',targets:[],effects:[{type:'create_modifier',modifier:{type:'terrain_multiplier',amount:2,duration:'this_round',scope:{subject:'controller'}}}]},
    ]}]});
  expect(pack.report).toEqual([]);
  const state=createSeededGameState({activeSeats:[1,2,3,4,5,6,7]});
  state.cards=[]; (state as GameState & {modeState?:Record<string,unknown>}).modeState={}; state.round.activePhase='action';state.round.prioritySeat=1;
  state.players[0]!.locationId='miyama_town';
  for(const player of state.players.slice(1))player.locationId='magic_workshop';
  rules.initializeAbilityRuntime(state,pack,{seed:20261230});
  state.cards.push({instanceId:SOURCE,definitionId:ID,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'field',visibility:{scope:'public'}});
  state.abilityRuntime!.cardState[SOURCE]={active:true,faceDown:false,playedRound:state.round.roundNumber};
  return state;
}
function activate(s:GameState,id:string) {
  const action=rules.getLegalActions(s,'p1').find(a=>a.type==='activate_ability'&&a.cardInstanceId===SOURCE&&a.abilityId===id);
  expect(action).toBeDefined();return rules.dispatchAbilityCommand(s,'p1',action!);
}

describe('Shishigou test-only shared effect subcontract',()=>{
  it('retains the strict generic movement gate: an unapproved composite is not an offered action',()=>{
    const s=setup();const before=structuredClone(s);
    expect(rules.getLegalActions(s,'p1').some(a=>a.type==='activate_ability'&&a.abilityId===STRENGTH)).toBe(false);
    expect(rules.dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:SOURCE,abilityId:STRENGTH}).ok).toBe(false);
    expect(s).toEqual(before);
  });
  it('proves the shared movement and terrain write as separately authorized components; no production spell route',()=>{
    const s=setup();expect(activate(s,MOVE).ok).toBe(true);
    const d=s.abilityRuntime!.pendingDecision!;
    expect(d.candidates).toContain('shinto');expect(d.candidates).not.toContain('recon');expect(d.candidates).not.toContain('magic_workshop');
    const pre=structuredClone(s);
    const illegal=structuredClone(s);
    expect(rules.dispatchAbilityCommand(illegal,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['recon']}).ok).toBe(false);
    expect(illegal).toEqual(pre);
    const candidate=structuredClone(s),eventStart=candidate.abilityRuntime!.events.length;
    expect(rules.dispatchAbilityCommand(candidate,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']}).ok).toBe(true);
    expect(candidate.players[0]!.locationId).toBe('shinto');
    const receipt=candidate.abilityRuntime!.events.slice(eventStart).find(e=>e.type==='effect_resolved'&&e.playerId==='p1'&&e.sourceCardId===SOURCE&&e.abilityId===MOVE&&e.resultId?.endsWith('.effects[0]'));
    expect(receipt).toBeDefined();
    expect(candidate.log).toContainEqual(expect.objectContaining({type:'movement',payload:expect.objectContaining({playerId:'p1',from:'miyama_town',to:'shinto',movementKind:'effect',manaSpent:0})}));
    expect(candidate.abilityRuntime!.movementDistanceThisRound.p1).toBe(1);
    // This test-only transaction is deliberately NOT a native spell authority.
    // A future authorized spell will call this same writer only after its own
    // real movement receipt. Never occupy a fictitious destination slot.
    terrainBonusWriteRows(candidate).push({playerId:'p1',bonus:2,layer:'base',locationId:'shinto',sourceCardId:SOURCE,abilityId:MOVE,duration:'this_round',expiresAtRound:candidate.round.roundNumber+1});
    expect(currentDeploymentBonus(candidate,'p1')).toBe(2);
    expect(ownedTerrainBase(candidate,'p1','shinto')).toBe(0);
    expect(currentDeploymentBonus(candidate,'p2')).toBe(0);
    expect(s).toEqual(pre);
  });
  it('applies the magic multiplier to real owned terrain, not printed or other player slots',()=>{
    const s=setup();assignDeploymentTerrain(s,'p1','miyama_town',[0,1]);
    const base=ownedTerrainBase(s,'p1','miyama_town');expect(base).toBeGreaterThan(0);
    expect(activate(s,MAGIC).ok).toBe(true);
    expect(terrainBonusAt(s,'miyama_town','p1',0)).toBe(base*2);
    expect(ownedTerrainBase(s,'p1','miyama_town')).toBe(base);
    const inactive=setup();inactive.abilityRuntime!.cardState[SOURCE]!.active=false;
    expect(rules.getLegalActions(inactive,'p1').some(a=>a.type==='activate_ability'&&a.abilityId===MAGIC)).toBe(false);
  });
});


it('existing generic multiplier cannot be repurposed for a different physical strength/agility target',()=>{
 const raw={schemaVersion:'fd-card-authoring-v1',id:'fixture.necromancy-special-owner',name:'Necromancy special contract witness',class:'Caster',cards:[{
   id:'fixture.necromancy-special.skill',name:'Special contract witness',cardType:'servant_skill',cardFace:{cost:0,basePower:0},playTiming:{phase:'action',window:'controller_play_card_window'},playRequirements:[],abilities:[{
     ...common,id:'fixture.necromancy-special.double',printedClause:'Double one controlled strength or agility attack base power',targets:[{id:'chosen',type:'card_instance',scope:{zone:'attack_area',owner:'controller',controller:'self'},constraints:[{type:'or',conditions:[{type:'has_attribute',attribute:'力量'},{type:'has_attribute',attribute:'迅捷'}]}],count:{min:1,max:1}}],effects:[{type:'create_modifier',modifier:{type:'power_bonus',rule:'attack.basePower',operation:'multiply',amount:2,duration:'this_round',scope:{subject:'controller',targetRef:'chosen'}}}]
   }]
 }]};
 const loaded=rules.loadAuthoringJson(raw);
 // Intended target multiplier must not be represented by the existing source-only
 // modifier format. This test is a true authoring gate witness, not a source bypass.
 expect(loaded.report).toHaveLength(1);
 expect(loaded.report[0]).toMatchObject({abilityId:'fixture.necromancy-special.double',path:'effects[0]',reason:'Unsupported source card multiplier',status:'unsupported'});
});