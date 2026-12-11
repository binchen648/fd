import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {dispatchAbilityCommand,getLegalActions,initializeAbilityRuntime,advanceAbilityPhase} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
function setup(){
 const raw=JSON.parse(readFileSync(new URL('./servant.ushiwakamaru.partial.json',import.meta.url),'utf8')),lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards;
 const pack=loadAuthoringJson(raw);expect(pack.report).toEqual([]);for(const id of ['card.cardb1','card.cardb5'])pack.cards[id]=lib[id];
 const s=createSeededGameState({activeSeats:[1,2,3]});s.round.activePhase='action';s.round.prioritySeat=1;s.cards=[];s.eventPlacements=[];s.currentSituationModifiers=[];
 s.players[0].servantCardId='servant.ushiwakamaru';s.players[0].locationId='shinto';s.players[1].locationId='miyama_town';s.players[2].locationId='recon';initializeAbilityRuntime(s,pack);
 for(const [id,k,p] of [['ships',raw.cards[0].id,'p1'],['foe','card.cardb1','p2']]){s.cards.push({instanceId:id,definitionId:k,ownerPlayerId:p,controllerPlayerId:p,zone:'attack_area',visibility:{scope:'public'}});s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};}return s;
}
const act=(cardInstanceId:string,abilityId:string)=>({type:'activate_ability' as const,cardInstanceId,abilityId});
it.each(['higher','equal','lower'])('actual Eight Ships compares action powers and atomically redeploys: %s',mode=>{
 const s=setup();if(mode!=='higher')(s.cards.find(c=>c.instanceId==='foe') as unknown as {powerModifiers:unknown[]}).powerModifiers=[{kind:'add',value:mode==='equal'?4:8}];
 const before=s.players.slice(0,2).map(p=>p.locationId);const cmd=act('ships','sc-ushiwakamaru-1.exchange');
 expect(dispatchAbilityCommand(s,'p1',cmd).rejection).toBeUndefined();const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toEqual(['p2','p3']);
 expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']}).rejection).toBeUndefined();expect(s.players.slice(0,2).map(p=>p.locationId)).toEqual(mode==='higher'?before.reverse():before);
 expect(s.players[2].locationId).toBe('recon');
});
it.each([true,false])('Castle grants only unused Ushiwakamaru action abilities in combat: already used=%s',used=>{
 const s=setup();const cmd=act('ships','sc-ushiwakamaru-1.exchange');if(used){expect(dispatchAbilityCommand(s,'p1',cmd).ok).toBe(true);expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['p2']}).ok).toBe(true);}
 s.cards.push({instanceId:'castle',definitionId:'servant.ushiwakamaru.skill.sc-ushiwakamaru-2',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});s.abilityRuntime!.cardState.castle={active:true,playedRound:s.round.roundNumber,faceDown:false};
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;expect(getLegalActions(s,'p1')).not.toContainEqual(cmd);
 expect(dispatchAbilityCommand(s,'p1',act('castle','sc-ushiwakamaru-2.castle')).rejection).toBeUndefined();expect(dispatchAbilityCommand(s,'p1',cmd).ok).toBe(!used);
});
it('Castle repeat uses successful instance/controller/round provenance, never the unfinished, failed, other player or itself',()=>{
 const s=setup();const ships=act('ships','sc-ushiwakamaru-1.exchange'),repeat=act('castle','sc-ushiwakamaru-2.replay');
 s.cards.push({instanceId:'castle',definitionId:'servant.ushiwakamaru.skill.sc-ushiwakamaru-2',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState.castle={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const rs=s.abilityRuntime!,key='castle-used:'+JSON.stringify(['p1','ships',ships.abilityId]),useKey='phase_action:'+s.round.roundNumber+':ships:'+ships.abilityId;
 expect(rs.abilityUsage[key]).toBeUndefined();expect(dispatchAbilityCommand(s,'p1',ships).ok).toBe(true);
 expect(s.abilityRuntime!.abilityUsage[key]).toBeUndefined();let d=s.abilityRuntime!.pendingDecision!;
 expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p1']}).ok).toBe(false);expect(s.abilityRuntime!.abilityUsage[key]).toBeUndefined();
 expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']}).ok).toBe(true);expect(s.abilityRuntime!.abilityUsage[key]).toBe(s.round.roundNumber);
 // A different controller's successful receipt is not interchangeable with this instance.
 s.abilityRuntime!.abilityUsage['castle-used:'+JSON.stringify(['p2','foe','not-mine'])]=s.round.roundNumber;
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;expect(dispatchAbilityCommand(s,'p1',repeat).rejection).toBeUndefined();
 d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toEqual([JSON.stringify(['ships',ships.abilityId])]);expect(getLegalActions(s,'p2')).toEqual([]);
 expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[JSON.stringify(['castle',repeat.abilityId])]}).ok).toBe(false);
 expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[d.candidates[0]!]}).rejection).toBeUndefined();
 d=s.abilityRuntime!.pendingDecision!;expect(d.context.abilityId).toBe(ships.abilityId);expect(d.candidates).toEqual(['p2','p3']);
 expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p3']}).rejection).toBeUndefined();
 expect(s.players[0].locationId).toBe('recon');expect(s.abilityRuntime!.abilityUsage[useKey]).toBe(1);expect(dispatchAbilityCommand(s,'p1',repeat).ok).toBe(false);
 advanceAbilityPhase(s,'battle',s.round.roundNumber+1);s.round.prioritySeat=1;expect(dispatchAbilityCommand(s,'p1',repeat).ok).toBe(false);
});
