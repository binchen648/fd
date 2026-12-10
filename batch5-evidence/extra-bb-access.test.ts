import {assignDeploymentTerrain,occupiedTerrainSlots} from '../packages/rules/src/ability/terrain-state';
import {readFileSync} from 'node:fs';
import {it,expect} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {dispatchAbilityCommand,initializeAbilityRuntime,getLegalActions} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {currentDeploymentBonus} from '../packages/rules/src/core/terrain-advantage';
it('existing access composition: pays to enter then leave only if alone; no targeting occupied terrain slot',()=>{
 const j=JSON.parse(readFileSync(new URL('./servant.bb.extra-draft.json',import.meta.url),'utf8')),pack=loadAuthoringJson(j);expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2],enabledLocationIds:[]});s.cards=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;s.players[0].locationId='shinto';s.players[0].mana=2;s.players[1].locationId='miyama_town';initializeAbilityRuntime(s,pack);
 s.cards.push({instanceId:'access',definitionId:j.cards[0].id,zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'},ownerPlayerId:'p1',controllerPlayerId:'p1'});
 const go=(a:string)=>dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'access',abilityId:'bb.access.'+a});
 expect(go('enter').ok).toBe(false);expect(s.locationConfig.enabledLocationIds).not.toContain('moon_holy_grail');expect(s.players[0].mana).toBe(2);
 s.players[0].mana=8;expect(go('enter').rejection).toBeUndefined();expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['moon_holy_grail']}).rejection).toBeUndefined();expect(s.players[0].locationId).toBe('moon_holy_grail');expect(s.players[0].mana).toBe(5);expect(s.locationConfig.enabledLocationIds).toContain('moon_holy_grail');
 s.players[1].locationId='moon_holy_grail';expect(go('leave').ok).toBe(false);s.players[1].locationId='shinto';expect(go('leave').rejection).toBeUndefined();
 const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain('shinto');expect(d.candidates).not.toContain('moon_holy_grail');expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']}).rejection).toBeUndefined();expect(s.players[0].locationId).toBe('shinto');expect(s.players[0].mana).toBe(2);
});
it('opt-in movement retains the prior +4 without taking an occupied slot',()=>{
 const j=JSON.parse(readFileSync(new URL('./servant.bb.extra-draft.json',import.meta.url),'utf8')),pack=loadAuthoringJson(j);expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2],enabledLocationIds:[]});s.cards=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;s.players[0].locationId='shinto';s.players[0].mana=2;s.players[1].locationId='miyama_town';initializeAbilityRuntime(s,pack);
 s.cards.push({instanceId:'access',definitionId:j.cards[0].id,zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:'p1'},ownerPlayerId:'p1',controllerPlayerId:'p1'});
 const go=(a:string)=>dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'access',abilityId:'bb.access.'+a});
 expect(go('enter').ok).toBe(false);expect(s.locationConfig.enabledLocationIds).not.toContain('moon_holy_grail');expect(s.players[0].mana).toBe(2);
 s.players[0].mana=8;expect(go('enter').rejection).toBeUndefined();expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['moon_holy_grail']}).rejection).toBeUndefined();expect(s.players[0].locationId).toBe('moon_holy_grail');expect(s.players[0].mana).toBe(5);expect(s.locationConfig.enabledLocationIds).toContain('moon_holy_grail');
 s.players[1].locationId='moon_holy_grail';expect(go('leave').ok).toBe(false);s.players[1].locationId='shinto';assignDeploymentTerrain(s,'p1','moon_holy_grail',[0]);assignDeploymentTerrain(s,'p2','shinto',[0]);expect(currentDeploymentBonus(s,'p1')).toBe(4);expect(go('leave').rejection).toBeUndefined();
 const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain('shinto');expect(d.candidates).not.toContain('moon_holy_grail');expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['shinto']}).rejection).toBeUndefined();expect(s.players[0].locationId).toBe('shinto');expect(s.players[0].mana).toBe(2);expect(occupiedTerrainSlots(s,'shinto')[0]).toBe('p2');expect(occupiedTerrainSlots(s,'shinto')).not.toContain('p1');expect(currentDeploymentBonus(s,'p1')).toBe(4);
});
