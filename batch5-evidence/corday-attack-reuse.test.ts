
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {initializeAbilityRuntime,dispatchAbilityCommand,getLegalActions,cardManaCost} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';

it('reuses paid extra play for several own basic Special cards, excluding an ordinary non-Special and an opposing card',()=>{
 const raw=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.corday.playtest.json',import.meta.url),'utf8'));
 const pack=loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 const lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
 for(const id of ['basic.preparation','basic.surveil','basic.luck','card.cardb4']) pack.cards[id]=lib.rules.cards[id];
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players.slice(0,3)){p.locationId='shinto';p.mana=20;}
 initializeAbilityRuntime(s,pack);
 const source='b5-corday-np',aid='sc-corday-3.play-basic-special';
 const add=(instanceId:string,definitionId:string,ownerPlayerId='p1',zone:'hand'|'attack_area'='hand')=>({
   instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,
   visibility:zone==='hand'?{scope:'owner_only' as const,ownerPlayerId}:{scope:'public' as const}});
 s.cards=[add(source,'servant.corday.skill.sc-corday-3','p1','attack_area'),add('surveil','basic.surveil'),
   add('ready','basic.preparation'),add('luck','basic.luck'),add('regular','card.cardb4'),add('remote','basic.luck','p2')];
 s.abilityRuntime!.cardState[source]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const cmd={type:'activate_ability' as const,cardInstanceId:source,abilityId:aid};
 expect(getLegalActions(s,'p1')).toContainEqual(cmd);
 expect(dispatchAbilityCommand(s,'p1',cmd).ok).toBe(true);
 const pending=s.abilityRuntime!.pendingDecision!;
 expect(pending.candidates.sort()).toEqual(['luck','ready','surveil']);
 const choose=(selectedIds:string[])=>dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:pending.id,selectedIds});
 expect(choose(['regular']).ok).toBe(false);
 expect(choose(['remote']).ok).toBe(false);
 const wanted=['luck','ready','surveil'],quoted=wanted.reduce((sum,id)=>sum+cardManaCost(s,id),0);
 expect(choose(wanted).ok).toBe(true);
 expect(s.players[0]!.mana).toBe(20-quoted);
 expect(s.cards.filter(c=>wanted.includes(c.instanceId)).map(c=>c.zone)).toEqual(['attack_area','attack_area','attack_area']);
});
