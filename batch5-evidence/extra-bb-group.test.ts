import {effectDefeatedPlayerIds} from '../packages/rules/src/ability/effect-defeat';
import {it,expect} from 'vitest';
import {groupLocation,groupedAt} from '../packages/rules/src/ability/moon-merge';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
it.each(['shinto','magic_workshop','recon'] as const)('temporary grouping keeps physical positions and clears by round: %s',loc=>{
 const s=createSeededGameState({activeSeats:[1,2]});s.round.activePhase='battle';s.players[0].locationId=loc;s.players[1].locationId='moon_holy_grail';const [a,b]=s.players;
 expect(groupedAt(s,a.locationId,b.locationId!)).toBe(false);
 (s as typeof s & {modeState:Record<string,unknown>}).modeState={moonMerge:{other:loc,round:s.round.roundNumber,source:'test'}};
 expect(groupedAt(s,a.locationId,b.locationId!)).toBe(true);expect(groupLocation(s,loc)).toBe(loc==='shinto'?'shinto':'moon_holy_grail');s.round.activePhase='round_end';
 expect(groupedAt(s,a.locationId,b.locationId!)).toBe(false);s.round.roundNumber++;s.round.activePhase='battle';
 expect(groupedAt(s,a.locationId,b.locationId!)).toBe(false);expect([a.locationId,b.locationId]).toEqual([loc,'moon_holy_grail']);
});

import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,dispatchAbilityCommand} from '../packages/rules/src/ability/interpreter';
import {readFileSync} from 'node:fs';
it('native Cu piercing-heart: across merged fields only, third field excluded and no physical relocation',()=>{
 const j=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.cu.playtest.json',import.meta.url),'utf8')),pack=loadAuthoringJson(j);
 const s=createSeededGameState({activeSeats:[1,2,3],enabledLocationIds:['moon_holy_grail']});s.cards=[];s.players[0].locationId='shinto';s.players[1].locationId='moon_holy_grail';s.players[2].locationId='miyama_town';s.round.activePhase='battle';s.round.prioritySeat=1;initializeAbilityRuntime(s,pack);
 s.cards.push({instanceId:'cu-spear',definitionId:j.cards[0].id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});s.abilityRuntime!.cardState['cu-spear']={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const use=()=>dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'cu-spear',abilityId:'sc-cu-1.pierce-heart'});
 const locationsBefore=s.players.map(p=>p.locationId);expect(use().ok).toBe(false);(s as typeof s & {modeState:Record<string,unknown>}).modeState={moonMerge:{other:'shinto',round:s.round.roundNumber,source:'ccc'}};
 expect(use().rejection).toBeUndefined();const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toEqual(['p2']);expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p3']}).ok).toBe(false);expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']}).rejection).toBeUndefined();expect(s.players.map(p=>p.locationId)).toEqual(locationsBefore);expect(effectDefeatedPlayerIds(s,'shinto')).toEqual(['p2']);
});
