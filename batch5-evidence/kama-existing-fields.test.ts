import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';

import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,dispatchAbilityCommand,getLegalActions,getReachableLocationsAlongArrows,advanceAbilityPhase,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {getTotalPowerBreakdowns,resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
const def='servant.kama.skill.sc-kama-3', aid='sc-kama-3.presence-concealment';
const source='b5-kama';
function setup(){
 const raw=JSON.parse(readFileSync(new URL('./servant.kama.partial.json',import.meta.url),'utf8'));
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
it.each([true,false])('the actual Kama class card handles tied leaders before scoring; activate=%s',(activate)=>{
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

it('keeps the printed Noble Phantasm and reveals only on a committed play',()=>{
 const s=setup();
 s.cards=[];s.round.activePhase='action';s.players[0]!.mana=12;
 const pack=s.abilityRuntime!.pack;
 const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 pack.cards['card.cardb1']=library.rules.cards['card.cardb1'];
 const raw=JSON.parse(readFileSync(new URL('./servant.kama.partial.json',import.meta.url),'utf8'));
 const npId=raw.cards.find((c:{id:string})=>c.id.endsWith('sc-kama-2')).id;
 expect(pack.cards[npId]!.cardFace).toMatchObject({cost:3,basePower:4,attributes:['魔术','宝具']});
 s.cards.push({instanceId:'np',definitionId:npId,zone:'skill',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
  {instanceId:'hand',definitionId:'card.cardb1',zone:'hand',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 initializeActionTurns(s);
 const command=(a:Parameters<typeof dispatchAbilityCommand>[2])=>expect(dispatchAbilityCommand(s,'p1',a).rejection).toBeUndefined();
 command({type:'skip_normal_move'});
 command({type:'stage_attack_card',cardInstanceId:'np'});
 command({type:'stage_attack_card',cardInstanceId:'hand'});
 expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
 command({type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
});

const form='servant.kama.skill.sc-kama-1', desire='servant.kama.skill.sc-kama-2';
const openForm={type:'activate_ability' as const,cardInstanceId:'form',abilityId:'sc-kama-1.formless'};
const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'kama-batch5',humanPlayerIds:['p1','p2','p3']} as const;
type State=ReturnType<typeof setup>;
function place(s:State,id:string,definitionId:string){
 s.cards.push({instanceId:id,definitionId,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
}
function actionSetup(){
 const s=setup();s.cards=[];s.round.activePhase='action';s.players[0]!.servantCardId='servant.kama';
 s.players[0]!.mana=8;s.players[1]!.mana=1;s.players[2]!.mana=5;s.players[2]!.locationId='magic_workshop';
 place(s,'form',form);initializeActionTurns(s);return s;
}
function send(s:State,cmd:Parameters<typeof dispatchAbilityCommand>[2]){
 const res=dispatchAbilityCommand(s,'p1',cmd);expect(res.rejection,JSON.stringify(res.rejection)).toBeUndefined();
}
function pending(s:State){return s.abilityRuntime!.pendingDecision!;}
function pick(s:State,...ids:string[]){return {type:'choose_target' as const,decisionId:pending(s).id,selectedIds:ids};}
function menu(s:State){send(s,openForm);return pending(s).candidates;}
function bonus(s:State){return getTotalPowerBreakdowns(s,{playerId:'p1',totalPower:0}).reduce((sum,x)=>sum+x.value,0);}
function requestSaved(s:State){
 const m=new MatchSession({...cfg,humanPlayerIds:[...cfg.humanPlayerIds]},false);m.state=s;
 return restoreMatchSession(m.serializeSession(),cfg).state;
}
it('offers one option per round, remembers committed choices and resets only upon physical closing',()=>{
 const first=actionSetup();
 expect(menu(first)).toEqual(['power','move','mana','close']);
 const s=requestSaved(first);send(s,pick(s,'power'));
 expect(bonus(s)).toBe(3);
 expect(dispatchAbilityCommand(s,'p1',openForm).ok).toBe(false);
 advanceAbilityPhase(s,'round_end');advanceAbilityPhase(s,'action',2);
 expect(bonus(s)).toBe(0);
 expect(menu(s)).toEqual(['move','mana','close']);
 expect(dispatchAbilityCommand(s,'p1',pick(s,'power')).ok).toBe(false);
 send(s,pick(s,'mana'));expect(s.players.slice(0,3).map(p=>p.mana)).toEqual([6,0,5]);
 advanceAbilityPhase(s,'action',3);expect(menu(s)).toEqual(['move','close']);
 send(s,pick(s,'close'));expect(s.cards.find(c=>c.instanceId==='form')?.zone).toBe('skill');
 expect(s.abilityRuntime!.cardState.form?.values).toBeUndefined();
 advanceAbilityPhase(s,'action',4);
 s.cards.find(c=>c.instanceId==='form')!.zone='attack_area';s.abilityRuntime!.cardState.form!.active=true;
 expect(menu(s)).toEqual(['power','move','mana','close']);
});
it('preserves optional arrow movement and its selected branch across signed restore',()=>{
 const first=actionSetup();menu(first);send(first,pick(first,'move'));
 const orig=first.players[0]!.locationId!,q=pending(first);
 expect(q.min).toBe(0);expect(q.max).toBe(1);expect(q.candidates.length).toBeGreaterThan(0);
 const reachable=getReachableLocationsAlongArrows(first,orig,2,'p1');
 expect(q.candidates.every(id=>id!==orig&&reachable.includes(id as never))).toBe(true);
 const s=requestSaved(first);expect(dispatchAbilityCommand(s,'p1',pick(s,orig)).ok).toBe(false);
 send(s,pick(s,q.candidates[0]!));expect(s.players[0]!.locationId).toBe(q.candidates[0]);
 advanceAbilityPhase(s,'action',2);expect(menu(s)).not.toContain('move');
});
function enter(s:State,actor:string,loc:State['players'][number]['locationId'],changed=true,id='test-entry-'+actor){
 s.players.find(p=>p.id===actor)!.locationId=loc;
 processAbilityEvent(s,{id,type:'after_controller_enters_location',playerId:actor,locationId:loc,locationChanged:changed});
}
it('steals only from actual entrants and closes this round after a signed restore',()=>{
 const s=actionSetup();place(s,'desire',desire);
 s.players[0]!.vp=0;s.players[1]!.vp=3;s.players[2]!.vp=2;
 enter(s,'p2','shinto',false,'stay');enter(s,'p2','magic_workshop',true,'workshop');
 enter(s,'p2','shinto',true,'same');enter(s,'p3','recon',false,'stale');
 expect(s.players.slice(0,3).map(p=>p.vp)).toEqual([0,3,2]);
 enter(s,'p2','recon',true,'qualifying');enter(s,'p2','recon',true,'qualifying');
 expect(s.players.slice(0,3).map(p=>p.vp)).toEqual([1,2,2]);expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 const saved=requestSaved(s);enter(saved,'p3','miyama_town',true,'another');
 expect(saved.players.slice(0,3).map(p=>p.vp)).toEqual([2,2,1]);
 expect(saved.cards.find(c=>c.instanceId==='desire')?.zone).toBe('attack_area');
 advanceAbilityPhase(saved,'round_end');expect(saved.cards.find(c=>c.instanceId==='desire')?.zone).toBe('skill');
 expect(saved.abilityRuntime!.cardState.desire?.values).toBeUndefined();
});
it('does not schedule close without qualified entry while the owner is in a battlefield',()=>{
 const s=actionSetup();place(s,'desire',desire);s.players[0]!.locationId='magic_workshop';s.players[1]!.vp=3;
 enter(s,'p2','recon',true);advanceAbilityPhase(s,'round_end');
 expect(s.cards.find(c=>c.instanceId==='desire')?.zone).toBe('attack_area');expect(s.players[1]!.vp).toBe(3);
});

it('the actual normal move command emits the entry that debits the mover',()=>{
 const s=actionSetup();place(s,'desire',desire);
 s.round.prioritySeat=2;s.players[1]!.mana=12;s.players[1]!.locationId='magic_workshop';
 s.players[0]!.vp=0;s.players[1]!.vp=3;
 const dest=getLegalActions(s,'p2').find(a=>a.type==='normal_move'&&a.locationId!=='shinto'&&a.locationId!=='magic_workshop');
 expect(dest).toBeDefined();
 const result=dispatchAbilityCommand(s,'p2',dest!);expect(result.rejection).toBeUndefined();
 expect(s.players.slice(0,2).map(p=>p.vp)).toEqual([1,2]);
});
it('recognizes a matching deployment and never treats a mismatching deployment event as an entrant',()=>{
 const s=actionSetup();s.round.activePhase='advance';place(s,'desire',desire);
 s.players[0]!.vp=0;s.players[1]!.vp=2;s.players[1]!.locationId='recon';
 processAbilityEvent(s,{id:'fake-deployment',type:'after_player_deployed_to_location',playerId:'p2',locationId:'recon'});
 expect(s.players[1]!.vp).toBe(2);
 processAbilityEvent(s,{id:'deploy-location:1:p2',type:'after_player_deployed_to_location',playerId:'p2',locationId:'recon'});
 expect(s.players.slice(0,2).map(p=>p.vp)).toEqual([1,1]);
});
