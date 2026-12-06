
import { beforeEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import * as rules from '../packages/rules/src/index';
import { createSeededGameState } from '../packages/rules/src/tools/seeded-state';
import type { GameState } from '../packages/rules/src/schema/game';
const owner='servant.medusa', source='eyes', eyes=owner+'.skill.sc-medusa-2', ability='sc-medusa-2.petrifying-mystic-eyes';
const special='probe.medusa.special', swift='probe.medusa.swift', join='probe.medusa.join';
const makeAttack=(id:string,attr:string)=>({id,name:id,cardType:'servant_attack',owner:{type:'servant',id:owner},
 cardFace:{typeLabel:attr,attributes:[attr],cost:0,basePower:2},playTiming:{phase:'action',window:'controller_play_card_window'},abilities:[]});
function setup(){
 const archive=JSON.parse(readFileSync('batch3-evidence/medusa-original-eyes-probe.json','utf8'));
 archive.cards.push(makeAttack(special,'特殊'),makeAttack(swift,'迅捷'),{...makeAttack(join,'魔术'),abilities:[{
  id:'probe.join',kind:'phase_action',printedClause:'test only',activation:{phase:'action',opens:'controller_action_window'},
  conditions:[{type:'source_active'}],execution:{mode:'automatic',allowedOperations:[]},
  effects:[{type:'create_temporary_attack',count:1,basePower:2,cardId:special,attribute:'特殊',basic:false}]
 }]});
 const pack=rules.loadAuthoringJson(archive);
 expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2,3,4,5,6,7]});
 s.cards=[];s.round.activePhase='action';
 s.players[0]!.servantCardId=owner;
 for(const p of s.players) {p.locationId=p.id==='p1'||p.id==='p2'?'shinto':'miyama_town';p.mana=12;}
 rules.initializeAbilityRuntime(s,pack,{seed:54});
 add(s,source,eyes,'p1','skill');
 return s;
}
function add(s:GameState,id:string,definitionId:string,p:string,zone:'hand'|'skill'='hand'){
 s.cards.push({instanceId:id,definitionId,ownerPlayerId:p,controllerPlayerId:p,zone,visibility:{scope:'owner_only',ownerPlayerId:p}});
}
function priority(s:GameState,p:string){s.round.prioritySeat=s.players.find(x=>x.id===p)!.seat;}
function play(s:GameState,p:string,id:string,faceDown=false){
 priority(s,p);const result=rules.dispatchAbilityCommand(s,p,{type:'play_card',cardInstanceId:id,faceDown});
 expect(result.ok,result.ok?'':JSON.stringify(result.rejection)).toBe(true);
}
function cast(s:GameState){
 play(s,'p1',source);
 expect(s.players[0]!.mana).toBe(8);
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
 activate(s,'p1',source,ability);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='servant_package_revealed'&&e.playerId==='p1')).toHaveLength(1);
 expect(s.abilityRuntime!.pendingPreBattleDefeats??[]).toEqual([]);
}
function activate(s:GameState,p:string,id:string,a:string){
 priority(s,p);
 const result=rules.dispatchAbilityCommand(s,p,{type:'activate_ability',cardInstanceId:id,abilityId:a});
 expect(result.ok,result.ok?'':JSON.stringify(result.rejection)).toBe(true);
}
function begin(s:GameState){
 rules.advanceAbilityPhase(s,'battle');
 return s.abilityRuntime!.pendingPreBattleDefeats?.flatMap(e=>e.targetPlayerIds).sort()??[];
}
describe('original Medusa — native delayed actual opposition and Special history',()=>{
 let s:GameState;
 beforeEach(()=>{s=setup();});
 it('pays printed 4, reveals real name, then resolves only players actually present at the start of combat',()=>{
  cast(s);
  s.players.find(p=>p.id==='p2')!.locationId='miyama_town';
  s.players.find(p=>p.id==='p3')!.locationId='shinto';
  expect(begin(s)).toEqual(['p3']);
  const settled=rules.resolveBattlefield(s,{battlefieldId:'shinto'}).nextState;
  expect(settled.battleResults.at(-1)?.excludedPlayerIds).toEqual(['p3']);
  expect(settled.abilityRuntime!.pendingPreBattleDefeats).toEqual([]);
 });
 it('a late face-up Special persists in history after leaving; Swift and a covered Special do not qualify',()=>{
  cast(s);
  s.players.find(p=>p.id==='p3')!.locationId='shinto';
  s.players.find(p=>p.id==='p4')!.locationId='shinto';
  add(s,'special-p2',special,'p2');play(s,'p2','special-p2');
  s.cards.find(c=>c.instanceId==='special-p2')!.zone='discard';
  add(s,'quick-p3',swift,'p3');play(s,'p3','quick-p3');
  add(s,'hidden-p4',special,'p4');play(s,'p4','hidden-p4',true);
  expect(begin(s)).toEqual(['p3','p4']);
 });
 it('a Special created directly into attack area protects its receiver without being an actual play',()=>{
  cast(s);
  add(s,'p2-join',join,'p2');play(s,'p2','p2-join');activate(s,'p2','p2-join','probe.join');
  const joined=s.cards.find(c=>c.controllerPlayerId==='p2'&&s.abilityRuntime!.cardState[c.instanceId]?.temporaryAttack)!;
  expect(joined?.zone).toBe('attack_area');
  expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===joined.instanceId)).toBe(false);
  expect(begin(s)).toEqual([]);
 });
 it('drops special history and pending declarations from the previous round',()=>{
  cast(s);
  add(s,'p2-special',special,'p2');play(s,'p2','p2-special');
  rules.advanceAbilityPhase(s,'round_start',s.round.roundNumber+1);
  rules.advanceAbilityPhase(s,'action');
  const c=s.cards.find(x=>x.instanceId===source)!;c.zone='skill';
  s.players[0]!.mana=12;cast(s);
  expect(begin(s)).toEqual(['p2']);
 });
});
