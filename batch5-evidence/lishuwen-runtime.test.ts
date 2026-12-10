import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {dispatchAbilityCommand,initializeAbilityRuntime,advanceAbilityPhase,cardManaCost,calculateCardPower,cardTextSuppressionSource} from '../packages/rules/src/ability/interpreter';
import {MatchSession} from '../packages/rules/src/match-session';
import {initializeActionTurns} from '../packages/rules/src/ability/interpreter';
import {resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
it.each(['active','unplayed','immune','never-triggered'])('Li Shuwen actual scoring uses ceil half of each participant (%s)',mode=>{
 const j=JSON.parse(readFileSync(new URL('./servant.lishuwen.partial.json',import.meta.url),'utf8')),pack=loadAuthoringJson(j);expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2,3,4,5,6]});s.cards=[];s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='battle';s.round.prioritySeat=1;for(const p of s.players)p.locationId=p.id==='p6'?'miyama_town':'shinto';s.players[0]!.servantCardId='servant.lishuwen';
 initializeAbilityRuntime(s,pack);s.cards=[{instanceId:'spear',definitionId:j.cards[0].id,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:mode==='unplayed'?'skill':'attack_area',visibility:{scope:'public'}}];
 s.abilityRuntime!.cardState.spear={active:mode!=='unplayed',faceDown:false,playedRound:s.round.roundNumber};if(mode==='immune')s.abilityRuntime!.effectDefeatImmunityRoundByPlayer={p2:s.round.roundNumber};
 if(mode!=='never-triggered')expect(dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'spear',abilityId:'sc-lishuwen-3.spear'}).ok).toBe(mode!=='unplayed');
 const ids=['p1','p2','p3','p4','p5'],powers=[5,9,10,8,11];
 const result=resolveBattlefield(s,{battlefieldId:'shinto',participants:ids.map((playerId,i)=>({playerId,totalPower:powers[i]!}))});
 const hit=result.nextState.abilityRuntime!.effectDefeats?.flatMap(f=>f.targetPlayerIds).sort()??[];
 expect(hit).toEqual(mode==='active'?['p2','p3']:mode==='immune'?['p3']:[]);
});
it.each([true,false])('Peak doubles real mana and base but not printed or final bonuses, deactivates only actual Baji=%s',activate=>{
 const j=JSON.parse(readFileSync(new URL('./servant.lishuwen.partial.json',import.meta.url),'utf8')),pack=loadAuthoringJson(j);expect(pack.report).toEqual([]);
 const s=createSeededGameState({activeSeats:[1,2]});s.cards=[];s.eventPlacements=[];s.currentSituationModifiers=[];s.players[0].mana=10;
 s.round.activePhase='action';s.round.prioritySeat=1;s.players[0].servantCardId='servant.lishuwen';initializeAbilityRuntime(s,pack);
 for(const [id,n] of [['spear',3],['peak',1],['baji',2]] as const)s.cards.push({instanceId:id,definitionId:'servant.lishuwen.skill.sc-lishuwen-'+n,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill',visibility:{scope:'public'}});
 const cmd=(id:string,a:string)=>dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:id,abilityId:a});
 if(activate){expect(cmd('baji','sc-lishuwen-2.baji').rejection).toBeUndefined();expect(cmd('baji','sc-lishuwen-2.baji').ok).toBe(false);expect(s.players[0].mana).toBe(7);}
 advanceAbilityPhase(s,'advance',s.round.roundNumber+1);s.round.prioritySeat=1;
 expect(cardManaCost(s,'spear')).toBe(3);expect(cmd('peak','sc-lishuwen-1.peak').rejection).toBeUndefined();expect(s.abilityRuntime!.revealedServants).toContain('p1');
 expect(cardManaCost(s,'spear')).toBe(6);expect(cardTextSuppressionSource(s,'baji')?.card.instanceId).toBe('peak');expect(cardTextSuppressionSource(s,'peak')).toBeUndefined();
 const spear=s.cards.find(c=>c.instanceId==='spear')!;spear.zone='attack_area';s.abilityRuntime!.cardState.spear={active:true,faceDown:false};
 (spear as unknown as {powerModifiers:unknown[]}).powerModifiers=[{kind:'add',value:2}];expect(calculateCardPower(s,'spear').value).toBe(12);expect(pack.cards[spear.definitionId].cardFace.basePower).toBe(5);
 advanceAbilityPhase(s,'round_end');expect(s.cards.find(c=>c.instanceId==='peak')?.zone).toBe(activate?'skill':'removed_from_game');
});
it('Baji draws only once before regular play and expires on the owner’s actual defeat',()=>{
 const j=JSON.parse(readFileSync(new URL('./servant.lishuwen.partial.json',import.meta.url),'utf8')),pack=loadAuthoringJson(j),lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards;
 for(const k of ['card.cardb1','card.cardb3'])pack.cards[k]=lib[k];const s=createSeededGameState({activeSeats:[1,2]});
 s.players[0].servantCardId='servant.lishuwen';s.players[0].locationId=s.players[1].locationId='shinto';s.players[0].mana=10;s.eventPlacements=[{locationId:'shinto',eventCardId:'event.waxing_moon_ritual.akasaka',visibility:{scope:'public'},victoryPoints:0}];s.currentSituationModifiers=[];s.cards=[];s.round.activePhase='action';s.round.prioritySeat=1;
 initializeAbilityRuntime(s,pack);initializeActionTurns(s);
 for(const [id,def,zone,p] of [['baji',j.cards[2].id,'skill','p1'],['deck1','card.cardb1','deck','p1'],['deck2','card.cardb1','deck','p1'],['foe','card.cardb3','attack_area','p2']] as const){
  s.cards.push({instanceId:id,definitionId:def,zone,ownerPlayerId:p,controllerPlayerId:p,visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:p}});
  if(id==='foe')s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 const room=new MatchSession({humanPlayerIds:['p1','p2']},false);room.state=s;
 const send=(c:Parameters<typeof dispatchAbilityCommand>[2])=>dispatchAbilityCommand(room.state,'p1',c);
 expect(send({type:'activate_ability',cardInstanceId:'baji',abilityId:'sc-lishuwen-2.baji'}).ok).toBe(true);expect(s.cards.filter(c=>c.zone==='hand')).toHaveLength(0);
 expect(send({type:'skip_normal_move'}).ok).toBe(true);expect(room.state.cards.filter(c=>c.zone==='hand').map(c=>c.instanceId)).toEqual(['deck1']);
 expect(send({type:'stage_attack_card',cardInstanceId:'deck1'}).ok).toBe(true);expect(room.state.cards.find(c=>c.instanceId==='deck2')?.zone).toBe('deck');
 room.state.round.activePhase='battle';(room as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 expect(room.state.log).toContainEqual(expect.objectContaining({type:'battle_scored',payload:expect.objectContaining({winnerPlayerIds:['p2']})}));
 expect(room.state.abilityRuntime!.abilityUsage['li-baji:baji:p1']).toBeUndefined();
});
import {getLegalActions,projectCurrentPlayerPowers} from '../packages/rules/src/index';
it.each(['discard','reveal-remove','wait-for-settlement'])('Jin private optional hand selection and real disposition: %s',route=>{
 const j=JSON.parse(readFileSync(new URL('./servant.lishuwen.partial.json',import.meta.url),'utf8')),pack=loadAuthoringJson(j),lib=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards;pack.cards['card.cardb4']=lib['card.cardb4'];
 const s=createSeededGameState({activeSeats:[1,2]});s.cards=[];s.round.activePhase='action';s.round.prioritySeat=1;s.players[0].servantCardId='servant.lishuwen';s.players[0].mana=9;s.players[0].locationId='shinto';initializeAbilityRuntime(s,pack);initializeActionTurns(s);
 for(const [id,def,z] of [['circle',j.cards[2].id,'skill'],['piece','card.cardb4','deck']] as const)s.cards.push({instanceId:id,definitionId:def,zone:z,ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 const act=(suffix:string)=>dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'circle',abilityId:'sc-lishuwen-2.'+suffix}),choose=(id:string)=>dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:[id]});
 expect(act('baji').ok).toBe(true);expect(dispatchAbilityCommand(s,'p1',{type:'skip_normal_move'}).ok).toBe(true);expect(act('set-jin').rejection).toBeUndefined();
 expect(getLegalActions(s,'p2')).toEqual([]);expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual(['piece']);expect(choose('piece').ok).toBe(true);
 expect(s.cards.find(c=>c.instanceId==='piece')?.visibility.scope).toBe('owner_only');advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 if(route==='wait-for-settlement'){const room=new MatchSession({humanPlayerIds:['p1','p2']},false);room.state=s;(room as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();expect(room.state.abilityRuntime!.pendingDecision?.candidates).toEqual(['discard','reveal-remove']);expect(room.state.log.some(e=>e.type==='battle_scored')).toBe(false);expect(getLegalActions(room.state,'p2')).toEqual([]);expect(choose('discard').ok).toBe(true);return;}
 expect(act('release-jin').rejection).toBeUndefined();expect(choose(route).ok).toBe(true);
 if(route==='discard'){expect(s.abilityRuntime!.pendingDecision).toBeUndefined();expect(s.cards.find(c=>c.instanceId==='piece')?.zone).toBe('discard');}
 else{expect(s.cards.find(c=>c.instanceId==='piece')).toMatchObject({zone:'removed_from_game',visibility:{scope:'public'}});expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual(Array.from({length:11},(_,i)=>String(i-5)));
 const prev=projectCurrentPlayerPowers(s,['p1']).p1!;expect(choose('6').ok).toBe(false);expect(choose('-3').ok).toBe(true);expect(projectCurrentPlayerPowers(s,['p1']).p1).toBe(prev-3);}
});
