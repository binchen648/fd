import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';

it.each([false,true])('Mecha Eli retains its trait and only transforms a distinct later placement; simultaneous=%s',simultaneous=>{
 const raw=JSON.parse(readFileSync(new URL('./servant.mechaeli.candidate.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 const basic=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards['card.cardb1'];
 pack.cards[basic.id]=basic;
 const s=createSeededGameState({activeSeats:[1,2]});
 s.cards=[];s.round.activePhase='action';s.round.prioritySeat=1;
 s.players[0]!.servantCardId='servant.mechaeli';s.players[0]!.locationId=s.players[1]!.locationId='shinto';
 rules.initializeAbilityRuntime(s,pack);
 for(const [id,def] of [['trait','servant.mechaeli.skill.sc-mechaeli-3'],['target',basic.id]]){
   s.cards.push({instanceId:id,definitionId:def,zone:'attack_area',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'public'}});
   s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 }
 const played=(instanceId:string,cardType:string)=>({instanceId,controllerId:'p1',faceDown:false,cardType});
 rules.processAbilityEvent(s,{id:'mechaeli-place',type:'on_card_played',sourceCardId:'target',playerId:'p1',playedCards:[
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

const mechaSkill=(n:number)=>'servant.mechaeli.skill.sc-mechaeli-'+n;
function mechaSetup(four=false){
 const archive=JSON.parse(readFileSync(new URL('./servant.mechaeli.candidate.json',import.meta.url),'utf8'));
 const pack=rules.loadAuthoringJson(archive);
 expect(pack.report).toEqual([]);
 const all=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8')).rules.cards;
 pack.cards['card.cardb1']=all['card.cardb1'];
 const s=createSeededGameState({activeSeats:four?[1,2,3,4]:[1,2,3]});
 s.cards=[];s.round.activePhase='action';s.round.prioritySeat=1;
 s.players[0]!.mana=18;s.players[0]!.servantCardId='servant.mechaeli';
 s.players[0]!.locationId='miyama_town';s.players[1]!.locationId='shinto';s.players[2]!.locationId='shinto';
 rules.initializeAbilityRuntime(s,pack);
 return s;
}
type MechaState=ReturnType<typeof mechaSetup>;
function source(s:MechaState,id:string,definitionId:string,zone:'skill'|'attack_area'|'hand'){
 s.cards.push({instanceId:id,definitionId,zone,ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 if(zone==='attack_area')s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber};
}
function issue(s:MechaState,p:string,cmd:Parameters<typeof rules.dispatchAbilityCommand>[2]){
 expect(rules.dispatchAbilityCommand(s,p,cmd).rejection).toBeUndefined();
}
it('Rocket Punch is a paid optional additional attack, not a third regular slot',()=>{
 const s=mechaSetup();
 source(s,'first','card.cardb1','hand');source(s,'second','card.cardb1','hand');
 source(s,'third','card.cardb1','hand');source(s,'rocket',mechaSkill(1),'skill');
 rules.initializeActionTurns(s);issue(s,'p1',{type:'skip_normal_move'});
 for(const id of ['first','second'])issue(s,'p1',{type:'stage_attack_card',cardInstanceId:id});
 expect(rules.getLegalActions(s,'p1').some(a=>a.type==='stage_attack_card'&&a.cardInstanceId==='third')).toBe(false);
 issue(s,'p1',{type:'stage_attack_card',cardInstanceId:'rocket'});
 issue(s,'p1',{type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.cardState.rocket?.paidManaOnPlay).toBe(2);
 expect(s.abilityRuntime!.playCounters?.attacksDeclaredByPlayer.p1).toBe(2);
 expect(s.cards.find(c=>c.instanceId==='third')?.zone).toBe('hand');
});
it('Steel Sky Witch reveals on committed paid play, not staging',()=>{
 const s=mechaSetup();
 source(s,'np',mechaSkill(2),'skill');source(s,'basic','card.cardb1','hand');
 rules.initializeActionTurns(s);issue(s,'p1',{type:'skip_normal_move'});
 for(const id of ['np','basic'])issue(s,'p1',{type:'stage_attack_card',cardInstanceId:id});
 expect(s.abilityRuntime!.revealedServants).toEqual([]);
 issue(s,'p1',{type:'confirm_staged_attack'});
 expect(s.abilityRuntime!.cardState.np?.paidManaOnPlay).toBe(8);
 expect(rules.calculateCardPower(s,'np').value).toBe(13);
 expect(s.abilityRuntime!.revealedServants).toContain('p1');
});
it('Steel Sky: legal movement adds 2 once and a stationary/join replay cannot add it again',()=>{
 const s=mechaSetup();s.players[1]!.locationId='magic_workshop';s.players[2]!.locationId='shinto';
 s.round.prioritySeat=2;s.round.startingSeat=2;
 source(s,'np',mechaSkill(2),'attack_area');
 const session=new rules.MatchSession({humanPlayerId:'p2',humanPlayerIds:['p1','p2','p3'],restorePackKind:'trusted_authoring_fixture'},false);
 session.state=s;rules.initializeActionTurns(s);
 const power=(st:MechaState)=>rules.projectCurrentPlayerPowers(st,['p1']).p1!;
 const before=power(s);
 expect(session.dispatchPlayerAction('p2',{type:'normal_move',locationId:'miyama_town'}).rejection).toBeUndefined();
 expect(power(session.state)).toBe(before+2);
 const restored=rules.restoreMatchSession(session.serializeSession(),{restorePackKind:'trusted_authoring_fixture'});
 expect(power(restored.state)).toBe(before+2);
 rules.processAbilityEvent(restored.state,{id:'stationary-test',type:'after_controller_enters_location',playerId:'p2',locationId:'miyama_town',locationChanged:false});
 expect(power(restored.state)).toBe(before+2);
});
it.each([[false,false],[false,true],[true,false]] as const)('Steel Sky Witch reward is optional and only for an uncontested win: contested=%s accept=%s',(contested,accept)=>{
 const s=mechaSetup();s.eventPlacements=[];
 source(s,'np',mechaSkill(2),'skill');source(s,'basic','card.cardb1','hand');
 if(contested)s.players[1]!.locationId='miyama_town';
 s.players[2]!.locationId='magic_workshop';
 const session=new rules.MatchSession({humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3']},false);
 session.state=s;
 rules.initializeActionTurns(s);
 for(const cmd of [{type:'skip_normal_move'} as const,
  {type:'stage_attack_card',cardInstanceId:'np'} as const,
  {type:'stage_attack_card',cardInstanceId:'basic'} as const,
  {type:'confirm_staged_attack'} as const])
   expect(session.dispatchPlayerAction('p1',cmd).rejection).toBeUndefined();
 rules.advanceAbilityPhase(s,'battle',s.round.roundNumber);
 s.round.prioritySeat=1;
 const before=s.players[0]!.vp;
 for(const id of ['p1','p2','p3'])expect(session.passPriority(id).ok).toBe(true);
 const view=session.getPlayerView('p1');
 const reward=view.legalActions.find(a=>a.type==='resolve_response'&&a.abilityId==='sc-mechaeli-2.uncontested-win');
 if(contested)expect(reward).toBeUndefined();
 else {
   expect(reward?.type).toBe('resolve_response');
   if(reward?.type!=='resolve_response')throw Error('Missing solo reward choice');
   expect(session.dispatchPlayerAction('p1',accept?reward:{type:'decline_this_window',windowId:reward.windowId}).ok).toBe(true);
 }
 expect(session.runUntilHumanInputOrRoundEnd()).toBe('round_end');
 expect(session.battleHistory.filter(b=>b.battlefieldId==='miyama_town').at(-1)?.winnerPlayerIds).toContain('p1');
 expect(session.state.abilityRuntime!.events.filter(e=>e.abilityId==='sc-mechaeli-2.uncontested-win'&&e.type==='effect_resolved')).toHaveLength(accept?1:0);
 const ordinary=session.state.scoringBreakdown?.find(e=>e.playerId==='p1')?.vpDelta??0;
 expect(session.state.players[0]!.vp-before-ordinary).toBe(accept?4:0);
});

it('Steel Sky counts a legal deployment once despite both location and battlefield notifications',()=>{
 const s=mechaSetup();s.players[1]!.locationId=undefined;s.round.activePhase='advance';s.round.prioritySeat=2;
 source(s,'np',mechaSkill(2),'attack_area');
 const session=new rules.MatchSession({humanPlayerId:'p2',humanPlayerIds:['p1','p2','p3'],restorePackKind:'trusted_authoring_fixture'},false);session.state=s;
 const power=()=>rules.projectCurrentPlayerPowers(session.state,['p1']).p1!;
 const before=power();
 expect(session.legalDeploymentActions('p2')).toContainEqual(expect.objectContaining({type:'deploy_player',locationId:'miyama_town'}));
 expect(session.dispatchPlayerAction('p2',{type:'deploy_player',locationId:'miyama_town'}).rejection).toBeUndefined();
 expect(power()).toBe(before+2);
 expect(session.dispatchPlayerAction('p2',{type:'deploy_player',locationId:'miyama_town'}).rejection).toBeDefined();
 expect(power()).toBe(before+2);
});

it('Bang! uses one shared two-use budget across reversed action and normal battle, moving only the selected later opponent',()=>{
 const s=mechaSetup(true);s.round.startingSeat=1;
 for(const p of s.players.filter(p=>p.status==='active'))p.locationId='miyama_town';
 source(s,'rocket',mechaSkill(1),'attack_area');
 const session=new rules.MatchSession({humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3','p4'],restorePackKind:'trusted_authoring_fixture'},false);
 session.state=s;rules.initializeActionTurns(s);
 const act=(phase:'action'|'combat')=>({type:'activate_ability' as const,cardInstanceId:'rocket',abilityId:'sc-mechaeli-1.bang-'+phase});
 const visible=(phase:'action'|'combat')=>rules.getLegalActions(s,'p1').some(a=>a.type==='activate_ability'&&a.abilityId===act(phase).abilityId);
 const use=(phase:'action'|'combat',id:string)=>{
   expect(session.dispatchPlayerAction('p1',act(phase)).rejection).toBeUndefined();
   const pick=(choice:string)=>{const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(choice);
    expect(session.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:[choice]}).rejection).toBeUndefined();};
   pick(id);const options=s.abilityRuntime!.pendingDecision!.candidates;
   expect(options).not.toContain('miyama_town');const to=options[0]!;pick(to);
   expect(s.players.find(p=>p.id===id)?.locationId).toBe(to);expect(s.players[0]!.locationId).toBe('miyama_town');
 };
 expect(visible('action')).toBe(false);s.abilityRuntime!.cardState.rocket!.reversed=true;
 use('action','p2');rules.advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;s.abilityRuntime!.cardState.rocket!.reversed=false;
 use('combat','p3');
 expect(s.players[3]!.locationId).toBe('miyama_town');expect(visible('combat')).toBe(false);
 expect(session.dispatchPlayerAction('p1',act('combat')).rejection).toBeDefined();
});

it('Vlad confirmed deferred deployment truly happens in the next round; Steel Sky does not count last-round co-location',()=>{
 const s=mechaSetup();s.players[1]!.servantCardId='servant.vlad';s.players[1]!.locationId='miyama_town';source(s,'np',mechaSkill(2),'attack_area');
 const current=s.round.roundNumber,next=current+1;const sourceId='vlad-territory';
 Object.assign(s,{modeState:{...(s as typeof s & {modeState?:object}).modeState,vladDeployments:[{sourceId,playerId:'p2',locationId:'miyama_town',round:current,due:next,confirmed:true}]}});
 const room=new rules.MatchSession({humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3'],restorePackKind:'trusted_authoring_fixture'},false);room.state=s;
 (room as unknown as {startRound(n:number):void}).startRound(next);
 expect(room.state.players.find(p=>p.id==='p2')?.locationId).toBe('miyama_town');
 expect(room.state.players.find(p=>p.id==='p1')?.locationId).toBeUndefined();
 const processed=room.state.abilityRuntime!.processedEvents;
 expect(processed.filter(id=>id==='vlad-deploy-location:'+next+':'+sourceId)).toHaveLength(1);
 expect(processed.filter(id=>id==='vlad-deploy:'+next+':'+sourceId)).toHaveLength(1);
 expect(room.state.abilityRuntime!.events.filter(e=>e.abilityId==='sc-mechaeli-2.deploy-power'&&e.type==='effect_resolved')).toHaveLength(0);
});

it('the active Alter Ego makes the actual subsequent Rocket Punch reversed, without an attribute-choice prompt',()=>{
 const s=mechaSetup();source(s,'trait',mechaSkill(3),'attack_area');source(s,'rocket',mechaSkill(1),'skill');source(s,'basic','card.cardb1','hand');
 const room=new rules.MatchSession({humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3'],restorePackKind:'trusted_authoring_fixture'},false);
 room.state=s;rules.initializeActionTurns(s);
 for(const a of [{type:'skip_normal_move'} as const,{type:'stage_attack_card',cardInstanceId:'rocket'} as const,{type:'stage_attack_card',cardInstanceId:'basic'} as const,{type:'confirm_staged_attack'} as const])
  expect(room.dispatchPlayerAction('p1',a).rejection).toBeUndefined();
 const response=rules.getLegalActions(s,'p1').find(a=>a.type==='resolve_response'&&a.cardInstanceId==='trait');
 expect(response).toBeDefined();expect(room.dispatchPlayerAction('p1',response!).rejection).toBeUndefined();
 expect(s.abilityRuntime!.cardState.rocket?.reversed).toBe(true);expect(s.cards.find(c=>c.instanceId==='trait')?.zone).toBe('skill');
});
