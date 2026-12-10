import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {dispatchAbilityCommand,initializeAbilityRuntime} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {getEnabledLocations} from '../packages/rules/src/core/map-engine';
it('a structured optional-location reference commits only after the actual skill decision, never from wording, a rejected target, or preview',()=>{
 const j=JSON.parse(readFileSync(new URL('./servant.ushiwakamaru.candidate.json',import.meta.url),'utf8'));
 j.cards[0].referencedOptionalLocations=['moon_holy_grail'];const pack=loadAuthoringJson(j);expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2],enabledLocationIds:[]});s.cards=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;s.players[0].locationId='shinto';s.players[1].locationId='miyama_town';initializeAbilityRuntime(s,pack);
 s.cards.push({instanceId:'fixture',definitionId:j.cards[0].id,zone:'attack_area',visibility:{scope:'public'},ownerPlayerId:'p1',controllerPlayerId:'p1'});s.abilityRuntime!.cardState.fixture={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const enabled=()=>getEnabledLocations(s.map,s.locationConfig).some(l=>l.id==='moon_holy_grail');expect(enabled()).toBe(false);
 expect(dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'fixture',abilityId:'sc-ushiwakamaru-1.exchange'}).ok).toBe(true);expect(enabled()).toBe(false);
 const d=s.abilityRuntime!.pendingDecision!,cmd=(id:string)=>({type:'choose_target' as const,decisionId:d.id,selectedIds:[id]});
 expect(dispatchAbilityCommand(s,'p1',cmd('p1')).ok).toBe(false);expect(enabled()).toBe(false);
 expect(dispatchAbilityCommand(s,'p1',cmd('p2')).ok).toBe(true);expect(enabled()).toBe(true);
 expect(dispatchAbilityCommand(s,'p1',cmd('p2')).ok).toBe(false);expect(s.locationConfig.enabledLocationIds.filter(v=>v==='moon_holy_grail')).toHaveLength(1);
});
