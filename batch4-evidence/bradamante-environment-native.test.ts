import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime} from '../packages/rules/src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {deriveBattleParticipantsFromState,projectCurrentPlayerPowerBreakdowns,resolveBattlefield} from '../packages/rules/src/core/combat-resolver';

const shieldId='servant.bradamante.skill.sc-bradamante-3';
const ability={
 id:'sc-bradamante-3.prevent-positive-environment',kind:'passive',
 printedClause:'被动/战斗阶段：你的交战对手控制的攻击若与你控制的基础攻击属性相同，该攻击威力无法被局势牌和事件牌增加。',
 activation:{requiresSourceState:'active'},effects:[{type:'prevent_positive_environment_attack_power'}],
 execution:{mode:'automatic',allowedOperations:[]},
};
const def=(id:string,cardType:string,attributes:string[],basePower:number,abilities:unknown[]=[])=>({
 id,name:id,cardType,cardFace:{cost:0,basePower,attributes},
 playTiming:{phase:'action',window:'controller_play_card_window'},abilities,
});
const archive=(shield=def(shieldId,'servant_skill',['宝具'],9,[ability]))=>({
 schemaVersion:'fd-card-authoring-v1',id:'servant.bradamante',name:'布拉达曼特',
 cards:[shield,def('fixture.bra-strength','basic_attack',['力量'],3),
  def('fixture.bra-mage','basic_attack',['魔术'],2),def('fixture.bra-nonbasic','servant_skill',['力量'],3)],
});
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'b4-bradamante-environment',persistenceScope:'b4:shield-environment'};
function setup(){
 const match=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=match.state, base=s.abilityRuntime!.pack, loaded=loadAuthoringJson(archive());
 expect(loaded.report).toEqual([]);
 s.round={roundNumber:1,activePhase:'battle',prioritySeat:1};
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.players.forEach((p,i)=>p.locationId=i<2?'shinto':i===2?'miyama_town':'magic_workshop');
 const physical=(id:string,definitionId:string,p:string)=>({instanceId:id,definitionId,ownerPlayerId:p,
  controllerPlayerId:p,zone:'attack_area' as const,visibility:{scope:'public' as const}});
 s.cards=s.cards.filter(c=>!['attack_area','field'].includes(c.zone));
 const fixture=[
  physical('shield',shieldId,'p1'),physical('self-strength','fixture.bra-strength','p1'),
  physical('enemy-strength','fixture.bra-strength','p2'),physical('enemy-mage','fixture.bra-mage','p2'),
  physical('remote-strength','fixture.bra-strength','p3'),
 ];
 s.cards.push(...fixture);
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 for(const c of fixture) s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:1};
 s.currentSituationModifiers=[
  {sourceId:'situation-positive',targetTag:'力量',value:3},
  {sourceId:'situation-negative',targetTag:'力量',value:-2},
 ];
 s.eventPlacements=[{eventCardId:Object.keys(s.abilityRuntime!.pack.eventRules??{})[0]??'event.waxing_moon_ritual.keian_ceremony',
  locationId:'shinto',visibility:{scope:'public'},battleModifiers:[
   {sourceId:'event-strength',targetTag:'力量',value:4},{sourceId:'event-mage',targetTag:'魔术',value:6},
  ]}];
 s.battleSkillEffects=[{sourceCardDefinitionId:'fixture.buff',ownerPlayerId:'p2',skillId:'fixture.buff',
  combatModifiers:[{sourceId:'skill-strength',targetTag:'力量',value:5}]}];
 return match;
}
type State=ReturnType<typeof setup>['state'];
const attacker=(s:State,id:string)=>deriveBattleParticipantsFromState(s,'shinto',['p2'])[0]!.attackCards!.find(c=>c.instanceId===id)!.power;
const row=(s:State,p:string)=>projectCurrentPlayerPowerBreakdowns(s,[p])[p]!;
const values=(r:ReturnType<typeof row>)=>Object.fromEntries(r.modifiers.filter(m=>/^(situation-|event-|skill-)/.test(m.label))
 .map(m=>[m.label.replace(/\.reversed$/,''),m.value]));
it('only the exact passive is admitted',()=>{
 expect(loadAuthoringJson(archive()).report).toEqual([]);
 for(const invalid of [
   def('fixture.wrong-shield','servant_skill',['宝具'],9,[ability]),
   def(shieldId,'servant_skill',['宝具'],9,[{...ability,activation:{}}]),
  ]) expect(loadAuthoringJson(archive(invalid)).report).toContainEqual(expect.objectContaining({path:'effects'}));
});
it('filters only positive environment amounts on the matching attack, in both preview and final battle',()=>{
 const m=setup(),s=m.state;
 expect([attacker(s,'enemy-strength'),attacker(s,'enemy-mage')]).toEqual([1,8]);
 expect(values(row(s,'p2'))).toEqual({'situation-negative.力量':-2,'event-mage.魔术':6,'skill-strength.力量':5});
 expect(values(row(s,'p1'))).toMatchObject({'situation-positive.力量':3,'event-strength.力量':4});
 expect(values(row(s,'p3'))).toMatchObject({'situation-positive.力量':3});
 const resolved=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState;
 const result=resolved.battleResults.find(b=>b.battlefieldId==='shinto')!.participantBreakdowns!.find(b=>b.playerId==='p2')!;
 expect(result.effectivePower).toBe(row(s,'p2').effectivePower);
 expect(result.modifiers.some(m=>Object.prototype.hasOwnProperty.call(m,'attackInstanceId'))).toBe(false);
});
it('evaluates the signed value after reversal and leaves unfavorable results alone',()=>{
 const s=setup().state;
 (s.modeState as Record<string,unknown>).reversedModifierLocations=[{locationId:'shinto',exemptPlayers:['p1']}];
 expect([attacker(s,'enemy-strength'),attacker(s,'enemy-mage')]).toEqual([-4,-4]);
 expect(values(row(s,'p2'))).toMatchObject({'situation-positive.力量':-3,'event-strength.力量':-4,'event-mage.魔术':-6,'skill-strength.力量':5});
 expect(values(row(s,'p2'))).not.toHaveProperty(['situation-negative.力量']);
});
it.each(['closed shield','dark basic','nonbasic','separate field','action phase'])('does not suppress with %s',(reason)=>{
 const s=setup().state;
 const basic=s.cards.find(c=>c.instanceId==='self-strength')!;
 if(reason==='closed shield') s.abilityRuntime!.cardState.shield!.active=false;
 if(reason==='dark basic') s.abilityRuntime!.cardState[basic.instanceId]!.faceDown=true;
 if(reason==='nonbasic') basic.definitionId='fixture.bra-nonbasic';
 if(reason==='separate field') s.players[0]!.locationId='miyama_town';
 if(reason==='action phase') s.round.activePhase='action';
 expect([attacker(s,'enemy-strength'),attacker(s,'enemy-mage')]).toEqual([8,8]);
});
it('matches current attributes; a dual attribute attack is filtered as a whole only when it overlaps',()=>{
 const s=setup().state, cs=s.abilityRuntime!.cardState['enemy-mage']!;
 cs.attributeOverrides=['力量','魔术'];cs.attributeOverrideExpiresAtRound=1;
 expect([attacker(s,'enemy-strength'),attacker(s,'enemy-mage')]).toEqual([1,0]);
 expect(values(row(s,'p2'))).not.toHaveProperty(['event-mage.魔术']);
 expect(row(s,'p2').modifiers.filter(m=>m.label==='situation-negative.力量')).toHaveLength(2);
});
it('restores the live passive without storing synthetic suppression rows',()=>{
 const m=setup();
 // Keep the authoritative save fixture to native cards/state; external aggregate rows are tested separately above.
 m.state.battleSkillEffects=[];
 const e=m.state.eventPlacements[0]!;
 e.eventCardId='event.waxing_moon_ritual.keian_ceremony';
 const s=restoreMatchSession(m.serializeSession(),cfg).state;
 expect([attacker(s,'enemy-strength'),attacker(s,'enemy-mage')]).toEqual([1,8]);
});
