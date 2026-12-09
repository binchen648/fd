import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {evaluateFormula, initializeAbilityRuntime, resolveEffect} from '../packages/rules/src/ability/interpreter';
import {resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';

const archive=(slug:string)=>JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.'+slug+'.json',import.meta.url),'utf8'));
const common=()=>JSON.parse(readFileSync(new URL('./verified-common-skills/servant.baobhan.json',import.meta.url),'utf8'));
function probe(effects:object[]) {
  const a=common(),c=a.cards[0];
  c.abilities=[{...c.abilities[0],conditions:[],targets:[],effects,ruleModifiers:[],lifecycle:{duration:'this_round'}}];
  return loadAuthoringJson(a);
}

it('supports creating a fixed card but does not bind it to each selected opponent or initialize its own snapshot through source storage',()=>{
  const cardId=common().cards[0].id;
  const fixed={type:'create_card',cardId,to:{zone:'skill'}};
  expect(probe([fixed]).report).toEqual([]);
  const byOpponent=probe([{...fixed,cardId:{ref:'selectedOpponent.id'}}]);
  expect(byOpponent.report.length).toBeGreaterThan(0);
  // Repeating the fixed card gives no original-player identity. The existing write remains on the source.
  const fixedThen={...fixed,then:[{type:'store_card_value',id:'snapshot',value:17}]};
  const {cards,report,...pack}=probe([fixedThen]);
  expect(report).toEqual([]);
  const s=createSeededGameState({activeSeats:[1,2,3]});
  initializeAbilityRuntime(s,{...pack,report,cards});
  s.cards=[{instanceId:'source',definitionId:cardId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}}];
  s.abilityRuntime!.cardState.source={active:true,faceDown:false};
  const ability=cards[cardId]!.abilities[0]!;
  resolveEffect(s,{controllerId:'p1',sourceCardId:'source',abilityId:ability.id,selections:{},variables:{}},ability.effects[0]!);
  const created=s.cards.find(c=>c.instanceId!=='source')!;
  expect(created).toMatchObject({ownerPlayerId:'p1',controllerPlayerId:'p1',generatedBy:'source',zone:'skill'});
  expect(s.abilityRuntime!.cardState.source!.values?.snapshot).toBe(17);
  expect(s.abilityRuntime!.cardState[created.instanceId]?.values?.snapshot).toBeUndefined();
});

it('the native pre-scoring snapshot has distinct opponent totals, but the generic numeric field does not read a selected participant total',()=>{
  const a=common(),c=a.cards[0];
  c.abilities=[{id:'probe.read-pre-scoring',kind:'optional_trigger',printedClause:'fixture only',
    activation:{phase:'combat',trigger:'after_battle_power_calculated',requiresSourceState:'active'},
    conditions:[{type:'controller_strict_second_battle_power'}],targets:[],effects:[{type:'defeat_highest_power_opponents'}],cost:[],creates:[],ruleModifiers:[],lifecycle:{},
    responseWindow:{opens:'post_power_response',order:'turn_order',passBehavior:'decline_this_window'},
    limit:{type:'per_round',uses:1,scope:'this_card'},visibility:{},execution:{mode:'automatic'}}];
  const p=loadAuthoringJson(a);expect(p.report).toEqual([]);
  const s=createSeededGameState({activeSeats:[1,2,3]});
  s.round.activePhase='battle';s.eventPlacements=[];s.currentSituationModifiers=[];
  for (const q of s.players.slice(0,3)) q.locationId='shinto';
  initializeAbilityRuntime(s,p);
  s.cards=[{instanceId:'source',definitionId:c.id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}}];
  s.abilityRuntime!.cardState.source={active:true,faceDown:false};
  const out=resolveBattlefield(s,{battlefieldId:'shinto',participants:[
    {playerId:'p1',totalPower:12},{playerId:'p2',totalPower:16},{playerId:'p3',totalPower:6},
  ]}).nextState;
  const event=out.abilityRuntime!.responseWindows[0]!.event;
  expect(out.battleResults).toHaveLength(0);
  expect(event).toMatchObject({type:'after_battle_power_calculated',battleParticipantPowers:{p1:12,p2:16,p3:6}});
  expect(()=>evaluateFormula({formulaRef:'target.battleTotalPower',targetRef:'chosen'},out,'p1','source',{}, {},event)).toThrow();
});

it('native effect defeat works on the current battlefield but rejects applying it to a body at a different battlefield',()=>{
  const p=loadAuthoringJson(archive('jeanne'));
  expect(p.report).toEqual([]);
  const s=createSeededGameState({activeSeats:[1,2,3]});
  s.players[0]!.locationId='shinto';s.players[1]!.locationId='shinto';s.players[2]!.locationId='miyama_town';
  initializeAbilityRuntime(s,p);
  const def='servant.jeanne.skill.sc-jeanne-3', ability=p.cards[def]!.abilities.find(a=>a.id==='sc-jeanne-3.red-lotus')!;
  s.cards=[{instanceId:'source',definitionId:def,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}}];
  s.abilityRuntime!.cardState.source={active:true,faceDown:false};
  const ctx={controllerId:'p1',sourceCardId:'source',abilityId:ability.id,variables:{}};
  resolveEffect(s,{...ctx,selections:{participants:['p2']}},ability.effects[0]!);
  expect(s.abilityRuntime!.effectDefeats?.slice(-1)[0]).toMatchObject({battlefieldId:'shinto',targetPlayerIds:['p2']});
  expect(()=>resolveEffect(s,{...ctx,selections:{participants:['p3']}},ability.effects[0]!)).toThrow('Defeat target left the battlefield');
  expect(s.abilityRuntime!.effectDefeats).toHaveLength(1);
});

it('cannot repair an earlier battlefield by introducing a defeat after its winner has been scored',()=>{
  const p=loadAuthoringJson(archive('jeanne'));
  const s=createSeededGameState({activeSeats:[1,2,3]});
  s.round.activePhase='battle';s.eventPlacements=[];s.currentSituationModifiers=[];
  s.players[0]!.locationId='shinto';s.players[1]!.locationId='shinto';
  s.players[2]!.locationId='miyama_town';
  initializeAbilityRuntime(s,p);
  const def='servant.jeanne.skill.sc-jeanne-3', ability=p.cards[def]!.abilities.find(a=>a.id==='sc-jeanne-3.red-lotus')!;
  s.cards=[{instanceId:'source',definitionId:def,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}}];
  s.abilityRuntime!.cardState.source={active:true,faceDown:false};
  const input={battlefieldId:'shinto' as const,participants:[{playerId:'p1',totalPower:6},{playerId:'p2',totalPower:18}]};
  const first=resolveBattlefield(s,input).nextState;
  expect(first.battleResults[0]!.winnerPlayerIds).toEqual(['p2']);
  resolveEffect(first,{controllerId:'p1',sourceCardId:'source',abilityId:ability.id,variables:{},selections:{participants:['p2']}},ability.effects[0]!);
  const later=resolveBattlefield(first,input).nextState;
  expect(later.battleResults).toHaveLength(1);
  expect(later.battleResults[0]!.winnerPlayerIds).toEqual(['p2']);
});
