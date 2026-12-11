import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime} from '../packages/rules/src/ability/interpreter';
import {MatchSession} from '../packages/rules/src/match-session';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';

function finishTrackedBattle(track:boolean){
 const pack=loadAuthoringJson(JSON.parse(readFileSync(new URL('./servant.hassanhf.partial.json',import.meta.url),'utf8')));
 expect(pack.report.filter(x=>x.cardId.endsWith('sc-hassanhf-1'))).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2,3,4]});
 s.cards=[];
 const eventCardId='event.waxing_moon_ritual.akasaka';
 s.eventPlacements=[{locationId:'shinto',eventCardId,visibility:{scope:'public'},victoryPoints:0},
   {locationId:'miyama_town',eventCardId,visibility:{scope:'public'},victoryPoints:0}];
 s.currentSituationModifiers=[];
 s.round.activePhase='action';
 s.round.prioritySeat=1;
 for(const p of s.players.slice(0,3)) p.locationId='shinto';
 s.players[3]!.locationId='miyama_town';
 initializeAbilityRuntime(s,pack);
 const instanceId='hassan-tracker';
 s.cards.push({instanceId,definitionId:'servant.hassanhf.skill.sc-hassanhf-1',ownerPlayerId:'p1',
  controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 pack.cards['card.cardb3']=library.rules.cards['card.cardb3'];
 s.cards.push({instanceId:'foe-attack',definitionId:'card.cardb3',ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'attack_area',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState['foe-attack']={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const session=new MatchSession({humanPlayerIds:['p1','p2','p3','p4']},false);
 session.state=s;
 const marked=(target:string)=>session.state.abilityRuntime!.abilityUsage[JSON.stringify(['hassan:tracking',instanceId,'p1',target])];
 if(track){
 const cmd=session.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:instanceId,abilityId:'sc-hassanhf-1.track'});
 expect(cmd.ok,JSON.stringify(cmd)).toBe(true);
 expect([marked('p2'),marked('p3'),marked('p4')]).toEqual([1,1,undefined]);
 }
 session.state.players[2]!.locationId='miyama_town';
 session.state.round.activePhase='battle';
 const before=session.state.players[0]!.vp;
 const finish=()=> (session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 finish();
 expect(session.state.log).toContainEqual(expect.objectContaining({type:'battle_scored',message:'scored:shinto',payload:expect.objectContaining({winnerPlayerIds:['p1']})}));
 expect([marked('p2'),marked('p3')]).toEqual([undefined,track?1:undefined]);
 return session.state.players[0]!.vp-before;
}
it('awards tracking before clearing only the same-battle marks',()=>{
 expect(finishTrackedBattle(true)-finishTrackedBattle(false)).toBe(2);
});
