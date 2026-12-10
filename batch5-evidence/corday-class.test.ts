
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,dispatchAbilityCommand,getLegalActions} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
const def='servant.corday.skill.sc-corday-1', aid='sc-corday-1.presence-concealment';
const source='b5-corday';
function setup(){
 const raw=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.corday.json',import.meta.url),'utf8'));
 const pack=loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.cards=[];s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='battle';s.round.prioritySeat=1;
 for(const p of s.players.slice(0,3)) p.locationId='shinto';
 initializeAbilityRuntime(s,pack);
 s.cards.push({instanceId:source,definitionId:def,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState[source]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 return s;
}
const fight=(s:ReturnType<typeof setup>,powers:number[])=>resolveBattlefield(s,{battlefieldId:'shinto',
 participants:powers.map((totalPower,i)=>({playerId:'p'+(i+1),totalPower}))}).nextState;
it.each([true,false])('the actual Corday class card handles tied leaders before scoring; activate=%s',(activate)=>{
 const first=fight(setup(),[5,10,10]);
 expect(first.battleResults).toHaveLength(0);
 const action=getLegalActions(first,'p1').find(a=>activate?a.type==='resolve_response'&&a.abilityId===aid&&a.cardInstanceId===source:a.type==='decline_this_window');
 expect(action).toBeDefined();
 expect(dispatchAbilityCommand(first,'p1',action!).ok).toBe(true);
 const after=fight(first,[5,10,10]);
 expect(after.battleResults[0]?.winnerPlayerIds).toEqual(activate?['p1']:['p2','p3']);
});
it.each([[6,11], [5,8,11], [10,5,10]])('does not offer assassination without three players or strict-second standing: %j', (...powers)=>{
 const out=fight(setup(),powers);
 expect(getLegalActions(out,'p1').some(a=>a.type==='resolve_response'&&a.abilityId===aid)).toBe(false);
});
