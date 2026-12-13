import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';

it.each([false,true])('Okita Alter retains its trait and only transforms a distinct later placement; simultaneous=%s',simultaneous=>{
 const raw=JSON.parse(readFileSync(new URL('./servant.okita-alt.candidate.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 const basic=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards['card.cardb1'];
 pack.cards[basic.id]=basic;
 const s=createSeededGameState({activeSeats:[1,2]});
 s.cards=[];s.round.activePhase='action';s.round.prioritySeat=1;
 s.players[0]!.servantCardId='servant.okita-alt';s.players[0]!.locationId=s.players[1]!.locationId='shinto';
 rules.initializeAbilityRuntime(s,pack);
 for(const [id,def] of [['trait','servant.okita-alt.skill.sc-okita-alt-1'],['target',basic.id]]){
   s.cards.push({instanceId:id,definitionId:def,zone:'attack_area',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'public'}});
   s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 const played=(instanceId:string,cardType:string)=>({instanceId,controllerId:'p1',faceDown:false,cardType});
 rules.processAbilityEvent(s,{id:'okita-alt-place',type:'on_card_played',sourceCardId:'target',playerId:'p1',playedCards:[
   played('target','basic_attack'),...(simultaneous?[played('trait','servant_skill')]:[])
 ]});
 const response=rules.getLegalActions(s,'p1').find(a=>a.type==='resolve_response'&&a.cardInstanceId==='trait');
 expect(!!response).toBe(!simultaneous);
 if(!response)return;
 expect(rules.dispatchAbilityCommand(s,'p1',response).rejection).toBeUndefined();
 const choice=s.abilityRuntime!.pendingDecision!;
 expect(choice.candidates).toEqual(['力量','迅捷','魔术']);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:choice.id,selectedIds:['迅捷','魔术']}).rejection).toBeUndefined();
 expect(rules.getEffectiveCardAttributes(s,'target')).toEqual(['迅捷','魔术']);
 expect(s.cards.find(c=>c.instanceId==='trait')?.zone).toBe('skill');
});

function setupNp(mana=2, firstPlay=false){
 const raw=JSON.parse(readFileSync(new URL('./servant.okita-alt.candidate.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 const basic=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards['card.cardb1'];
 pack.cards[basic.id]=basic;
 const s=createSeededGameState({activeSeats:[1,2]});
 s.cards=[];s.round.activePhase='action';s.round.prioritySeat=1;
 s.players[0]!.mana=mana;s.players[0]!.servantCardId='servant.okita-alt';s.players[0]!.locationId=s.players[1]!.locationId='shinto';
 rules.initializeAbilityRuntime(s,pack);
 for(const [id,def,zone,owner] of [
  ['np','servant.okita-alt.skill.sc-okita-alt-3',firstPlay?'skill':'attack_area','p1'],
  ['other','servant.okita-alt.skill.sc-okita-alt-1','skill','p1'],
  ['d1',basic.id,'discard','p1'],['d2',basic.id,'discard','p1'],['d3',basic.id,'discard','p1'],
  ['skill-in-discard','servant.okita-alt.skill.sc-okita-alt-1','discard','p1'],['theirs',basic.id,'discard','p2'],
  ['hand',basic.id,'hand','p1'],
 ] as const)s.cards.push({instanceId:id,definitionId:def,zone,ownerPlayerId:owner,controllerPlayerId:owner,visibility:{scope:'owner_only',ownerPlayerId:owner}});
 if(!firstPlay)s.abilityRuntime!.cardState.np={active:true,faceDown:false,playedRound:s.round.roundNumber};
 rules.initializeActionTurns(s);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'skip_normal_move'}).rejection).toBeUndefined();
 return s;
}
it.each([1,2])('exempts only this Noble Phantasm from the skill-zone minimum, mana=%s',mana=>{
 const s=setupNp(mana,true), l=rules.getLegalActions(s,'p1');
 const npAction=l.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId==='np'&&!a.faceDown);
 expect(!!npAction).toBe(mana===2);
 expect(l.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId==='other')).toBe(false);
 if(npAction){
  for(const a of [npAction,{type:'stage_attack_card' as const,cardInstanceId:'hand'},{type:'confirm_staged_attack' as const}])
   expect(rules.dispatchAbilityCommand(s,'p1',a).rejection).toBeUndefined();
  expect(s.players[0]!.mana).toBe(0);
  expect(s.abilityRuntime!.revealedServants).toContain('p1');
 }
});
it('shuffles only two chosen basic attacks from the controller discard pile',()=>{
 const s=setupNp();
 const cmd={type:'activate_ability' as const,cardInstanceId:'np',abilityId:'sc-okita-alt-3.return-two'};
 expect(rules.dispatchAbilityCommand(s,'p1',cmd).rejection).toBeUndefined();
 const q=s.abilityRuntime!.pendingDecision!;
 expect(q.candidates).toEqual(['d1','d2','d3']);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'choose_target',decisionId:q.id,selectedIds:['d1','d3']}).rejection).toBeUndefined();
 expect(s.cards.filter(c=>c.zone==='deck').map(c=>c.instanceId).sort()).toEqual(['d1','d3']);
 expect(s.cards.filter(c=>c.zone==='discard').map(c=>c.instanceId)).toEqual(['d2','skill-in-discard','theirs']);
});
it.each([0,1,2])('reversed purgatory counts only actually removed own cards: %s',n=>{
 const s=setupNp();
 const keep=['d1','d2'].slice(0,n);
 s.cards=s.cards.filter(c=>c.zone!=='discard'||c.ownerPlayerId!=='p1'||keep.includes(c.instanceId));
 const cmd={type:'activate_ability' as const,cardInstanceId:'np',abilityId:'sc-okita-alt-3.purgatory'};
 expect(rules.getLegalActions(s,'p1')).not.toContainEqual(cmd);
 s.abilityRuntime!.cardState.np!.reversed=true;
 expect(rules.dispatchAbilityCommand(s,'p1',cmd).rejection).toBeUndefined();
 expect(s.cards.filter(c=>c.zone==='removed_from_game').map(c=>c.instanceId)).toEqual(keep);
 expect(s.cards.find(c=>c.instanceId==='theirs')?.zone).toBe('discard');
 expect(rules.calculateCardPower(s,'np').value).toBe(n===2?14:6);
});

it.each(['mismatch','defeat','empty','recycle','keep'] as const)('boundless pays on play and joins only matching physical attacks: %s',mode=>{
 const s=setupNp(8,true);
 const rt=s.abilityRuntime!, raw=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards;
 s.cards=s.cards.filter(c=>c.instanceId==='hand');
 s.cards.find(c=>c.instanceId==='hand')!.definitionId=mode==='defeat'?'card.cardb5':'card.cardb1';
 for(const key of ['card.cardq1','card.carda1','card.cardb5'])rt.pack.cards[key]=raw[key];
 function put(id:string,definitionId:string,zone:'skill'|'deck'|'discard'){
 s.cards.push({instanceId:id,definitionId,zone,ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 }
 put('source','servant.okita-alt.skill.sc-okita-alt-2','skill');
 if(mode!=='empty'){put('first','card.cardq1',(mode==='recycle'||mode==='keep')?'discard':'deck');if(mode==='keep'){const provider=Object.values(raw).find((x:any)=>x.abilities.some((a:any)=>a.effects.some((e:any)=>e.type==='automatic_recycle_keep_gain_counter'))) as any;rt.pack.cards[provider.id]=provider;put('keep-provider',provider.id,'skill');put('kept','card.carda1','discard');}else if(mode!=='recycle'){put('second','card.carda1','deck');put('third','card.cardq1','deck');}}
 const act={type:'activate_ability' as const,cardInstanceId:'source',abilityId:'sc-okita-alt-2.boundless'};
 expect(rules.getLegalActions(s,'p1')).not.toContainEqual(act);
 for(const id of ['source','hand'])expect(rules.dispatchAbilityCommand(s,'p1',{type:'stage_attack_card',cardInstanceId:id}).rejection).toBeUndefined();
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'confirm_staged_attack'}).rejection).toBeUndefined();
 const before=s.players[0]!.mana;
 expect(before).toBe(mode==='defeat'?1:4);
 expect(rules.dispatchAbilityCommand(s,'p1',act).rejection).toBeUndefined();
 if(mode==='keep'){const d=s.abilityRuntime!.pendingDecision!;expect(d.interaction?.kind).toBe('automatic_recycle_keep_v1');expect(s.players[0]!.mana).toBe(before);const saved=structuredClone(s);const resume={type:'choose_target' as const,decisionId:d.id,selectedIds:['kept']};for(const state of [s,saved]){expect(rules.dispatchAbilityCommand(state,'p1',resume).rejection).toBeUndefined();expect(state.cards.find(c=>c.instanceId==='first')?.zone).toBe('attack_area');expect(state.players[0]!.mana).toBe(before-1);const again=state.abilityRuntime!.pendingDecision!;expect(again.candidates).toEqual(['kept']);expect(rules.dispatchAbilityCommand(state,'p1',{type:'choose_target',decisionId:again.id,selectedIds:[]}).rejection).toBeUndefined();expect(state.cards.find(c=>c.instanceId==='kept')?.zone).toBe('discard');expect(state.abilityRuntime!.pendingDecision).toBeUndefined();expect(state.players[0]!.mana).toBe(before-1);expect(rules.dispatchAbilityCommand(state,'p1',resume).rejection).toBeDefined();}return;}
 const zone=(id:string)=>s.cards.find(c=>c.instanceId===id)?.zone;
 if(mode==='empty'){expect(s.players[0]!.mana).toBe(before);return;}
 expect(zone('first')).toBe('attack_area');expect(s.players[0]!.mana).toBe(before-1);
 if(mode==='recycle')return;
 expect(zone('third')).toBe('deck');
 expect(zone('second')).toBe(mode==='defeat'?'deck':'discard');
 expect((s.abilityRuntime!.effectDefeats??[]).some(d=>d.targetPlayerIds.includes('p1'))).toBe(mode==='defeat');
});
