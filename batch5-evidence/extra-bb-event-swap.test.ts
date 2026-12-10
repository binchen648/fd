import {moonEventEffectLocation,expireLocalizedMoonEvent} from '../packages/rules/src/ability/moon-event-locality';
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,dispatchAbilityCommand,getLegalActions} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
it('the named attack cannot open Moon, but swaps only the two selected event placements without exposing their names',()=>{
 const j=JSON.parse(readFileSync(new URL('./servant.bb.extra-draft.json',import.meta.url),'utf8')),pack=loadAuthoringJson(j);expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2]});s.cards=[];s.players[0].locationId='shinto';s.round.activePhase='action';s.round.prioritySeat=1;initializeAbilityRuntime(s,pack);
 s.eventPlacements=[{locationId:'shinto',eventCardId:'secret-a',visibility:{scope:'hidden_until_trigger'},victoryPoints:4},{locationId:'shinto',eventCardId:'open-b',visibility:{scope:'public'},victoryPoints:2},{locationId:'moon_holy_grail',eventCardId:'secret-c',visibility:{scope:'hidden_until_trigger'},victoryPoints:1}];
 s.cards.push({instanceId:'moon',definitionId:j.cards[3].id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});s.abilityRuntime!.cardState.moon={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const use=()=>dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'moon',abilityId:'bb.moon.exchange'});
 expect(use().ok).toBe(false);expect(s.locationConfig.enabledLocationIds).not.toContain('moon_holy_grail');s.locationConfig.enabledLocationIds.push('moon_holy_grail');expect(use().rejection).toBeUndefined();const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toEqual(['event-slots:0:2','event-slots:1:2']);expect(getLegalActions(s,'p2')).toEqual([]);
 const choose=(token:string)=>dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[token]});expect(choose('event-slots:0:1').ok).toBe(false);expect(choose('event-slots:0:2').ok).toBe(true);expect(s.eventPlacements.map(e=>[e.eventCardId,e.locationId,e.victoryPoints,e.visibility.scope])).toEqual([['secret-a','moon_holy_grail',4,'hidden_until_trigger'],['open-b','shinto',2,'public'],['secret-c','shinto',1,'hidden_until_trigger']]);
});
it('discarding from hand localizes actual Moon event power; battle end discards current Moon occupant, not old occupant',()=>{
 const j=JSON.parse(readFileSync(new URL('./servant.bb.extra-draft.json',import.meta.url),'utf8')),pack=loadAuthoringJson(j);expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2]});s.cards=[];s.players[0].locationId='shinto';s.round.activePhase='action';s.round.prioritySeat=1;initializeAbilityRuntime(s,pack);
 s.eventPlacements=[{locationId:'shinto',eventCardId:'secret-a',visibility:{scope:'hidden_until_trigger'},victoryPoints:4},{locationId:'shinto',eventCardId:'open-b',visibility:{scope:'public'},victoryPoints:2},{locationId:'moon_holy_grail',eventCardId:'secret-c',visibility:{scope:'hidden_until_trigger'},victoryPoints:1}];
 s.cards.push({instanceId:'moon',definitionId:j.cards[3].id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'attack_area',visibility:{scope:'public'}});s.abilityRuntime!.cardState.moon={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const use=()=>dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'moon',abilityId:'bb.moon.exchange'});
 s.locationConfig.enabledLocationIds.push('moon_holy_grail');s.cards.push({instanceId:'spent',definitionId:j.cards[3].id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 expect(dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'spent',abilityId:'bb.moon.localize'}).rejection).toBeUndefined();expect(s.cards.find(c=>c.instanceId==='spent')?.zone).toBe('discard');
 expect(moonEventEffectLocation(s,'moon_holy_grail')).toBe('shinto');expect(s.eventPlacements[2]?.locationId).toBe('moon_holy_grail');
 expect(use().rejection).toBeUndefined();const d=s.abilityRuntime!.pendingDecision!;expect(dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['event-slots:0:2']}).ok).toBe(true);
 expireLocalizedMoonEvent(s);expect(s.eventDiscardPile?.filter(e=>e.eventCardId==='secret-a')).toHaveLength(1);expect(s.eventPlacements.find(e=>e.eventCardId==='secret-c')?.locationId).toBe('shinto');expireLocalizedMoonEvent(s);expect(s.eventDiscardPile?.filter(e=>e.eventCardId==='secret-a')).toHaveLength(1);
});
