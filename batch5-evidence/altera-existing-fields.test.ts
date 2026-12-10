import {isCardCloseForbidden} from '../packages/rules/src/ability/card-close-forbid';
import {getTotalPowerBreakdowns} from '../packages/rules/src/core/combat-resolver';
import {resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {advanceAbilityPhase,cardManaCost,initializeActionTurns,getLegalActions as legalActions,isDeferredAbilityRuntimeProvenanceValidForRestore} from '../packages/rules/src/ability/interpreter';
import {civilizationRuin} from '../packages/rules/src/ability/altera-tear';
import {getLegalActions} from '../packages/rules/src/ability/interpreter';
import {stepGameLoop} from '../packages/rules/src/index';
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {calculateCardPower,dispatchAbilityCommand,initializeAbilityRuntime} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import type {CardInstance} from '../packages/rules/src/schema/card';

const raw=JSON.parse(readFileSync(new URL('./servant.altera.candidate.json',import.meta.url),'utf8'));
const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
const run=(id:string,abilityId:string)=>({type:'activate_ability' as const,cardInstanceId:id,abilityId});
function physical(instanceId:string,definitionId:string,zone:CardInstance['zone'],id='p1'):CardInstance{
 return {instanceId,definitionId,zone,ownerPlayerId:id,controllerPlayerId:id,
   visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:id}};
}
function setup(){
 const pack=loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 for (const id of ['card.carda2','card.cardb3']) pack.cards[id]=library.rules.cards[id];
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.cards=[];s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round.activePhase='advance';s.round.prioritySeat=1;
 for(const p of s.players.slice(0,3)){p.locationId='shinto';p.mana=10;}
 s.players[0]!.servantCardId='servant.altera';
 initializeAbilityRuntime(s,pack);
 return s;
}

it('uses the existing Saber resistance only on same-field magecraft attacks',()=>{
 const s=setup();
 s.round.activePhase='battle';
 const source=physical('class',raw.cards[0].id,'attack_area');
 s.cards=[source,physical('mage','card.carda2','attack_area','p2'),physical('strength','card.cardb3','attack_area','p2'),
   physical('own','card.carda2','attack_area'),physical('remote','card.carda2','attack_area','p3')];
 s.players[2]!.locationId='miyama_town';
 for(const c of s.cards) s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
 const cmd=run('class','sc-altera-3.magic-resistance'), mana=s.players[0]!.mana;
 expect(calculateCardPower(s,'mage').value).toBe(3);
 expect(dispatchAbilityCommand(s,'p1',cmd).ok).toBe(true);
 expect(s.players[0]!.mana).toBe(mana);
 for(const [id,power] of [['mage',0],['strength',4],['own',3],['remote',3]] as const) expect(calculateCardPower(s,id).value).toBe(power);
});


it.each([
 [2,5,9,'played',0],
 [4,4,9,'played',2],
 [3,1,9,'played',1],
 [5,1,9,'only-added',0],
 [5,1,9,'passed',0],
] as const)('settles bloom against this battle using real payments (%s/%s, remote %s, %s)',(own,foe,far,mode,reward)=>{
 const s=setup();
 s.round.activePhase='action';
 s.players[2]!.locationId='miyama_town';
 s.cards=[physical('class',raw.cards[0].id,'skill')];
 const r=s.abilityRuntime!;
 // Use plain NP attacks so the only post-battle response is the real authored class skill.
 for(const [id,p,cost] of [['own','p1',own],['foe','p2',foe],['far','p3',far]] as const){
   const np='servant.fixture.skill.'+id;
   r.pack.cards[np]={...r.pack.cards[raw.cards[0].id]!,id:np,name:id,
     cardFace:{cost,basePower:4,attributes:['宝具']},playRequirements:[],abilities:[]};
   const added=id==='own'&&mode==='only-added';
   s.cards.push(physical(id,np,added?'attack_area':'hand',p));
   if(added)r.cardState[id]={active:true,faceDown:false,playedRound:s.round.roundNumber,paidManaOnPlay:cost};
 }
 for(const [id,p,cost,seat] of [['own','p1',own,1],['foe','p2',foe,2],['far','p3',far,3]] as const){
   if(id==='own'&&mode==='only-added')continue;
   s.round.prioritySeat=seat;
   expect(dispatchAbilityCommand(s,p,{type:'play_card',cardInstanceId:id}).rejection).toBeUndefined();
   expect(s.players[seat-1]!.mana).toBe(10-cost);
   expect(s.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({instanceId:id,playerId:p}));
 }
 s.round.activePhase='battle'; s.round.prioritySeat=1;
 const battle=stepGameLoop(s).nextState;
 const before=battle.players[0]!.vp;
 const abilityId='sc-altera-3.noble-bloom';
 const win=battle.abilityRuntime!.responseWindows.find(w=>w.choices.some(c=>c.abilityId===abilityId));
 if(!reward && mode!=='passed') {
   expect(win).toBeUndefined();
   return;
 }
 expect(win).toBeDefined();
 const cmd={type:'resolve_response' as const,windowId:win!.id,cardInstanceId:'class',abilityId};
 if(mode==='passed'){
   expect(dispatchAbilityCommand(battle,'p1',{type:'decline_this_window',windowId:win!.id}).rejection).toBeUndefined();
 } else {
   expect(dispatchAbilityCommand(battle,'p1',cmd).rejection).toBeUndefined();
 }
 expect(battle.players[0]!.vp).toBe(before+reward);
 expect(dispatchAbilityCommand(battle,'p1',cmd).ok).toBe(false);
 expect(battle.players[0]!.vp).toBe(before+reward);
});


const swordEvidence=JSON.parse(readFileSync(new URL('./altera-original-evidence.json',import.meta.url),'utf8')).skills;
const sword=swordEvidence[0], tear=swordEvidence[1];
const placement='sc-altera-1.place-tear';
const swordProbe=()=>({draft:structuredClone(raw),pack:loadAuthoringJson(raw)});

function orbitalFixture(){
 const s=setup();
 s.round.activePhase='action';
 s.players[0]!.mana=30;
 s.players[2]!.locationId='miyama_town';
 s.cards=[physical('sword',sword.id,'hand'),physical('tear',tear.id,'skill'),physical('foe','card.cardb3','attack_area','p2')];
 s.abilityRuntime!.cardState.foe={active:true,faceDown:false,playedRound:s.round.roundNumber};
 return s;
}
function anchored(s=orbitalFixture()){
 expect(dispatchAbilityCommand(s,'p1',{type:'play_card',cardInstanceId:'sword'}).rejection).toBeUndefined();
 s.round.activePhase='battle';
 expect(legalActions(s,'p1')).toContainEqual(run('sword',placement));
 expect(dispatchAbilityCommand(s,'p1',run('sword',placement)).rejection).toBeUndefined();
 expect(s.abilityRuntime!.cardState.tear).toMatchObject({boardLocationId:'shinto',playedRound:1});
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(true);
 const misplaced=structuredClone(s); misplaced.abilityRuntime!.cardState.tear!.boardLocationId='miyama_town';
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(misplaced)).toBe(false);
 expect(s.cards.find(c=>c.instanceId==='tear')).toMatchObject({zone:'field',visibility:{scope:'public'}});
 expect(dispatchAbilityCommand(s,'p1',run('sword',placement)).ok).toBe(false);
 return s;
}

it('preserves the printed 12/15 on Tear while the ordinary play command refuses it',()=>{
 const {pack}=swordProbe();
 expect(pack.report).toEqual([]);
 expect(pack.cards[tear.id]?.cardFace).toMatchObject({cost:12,basePower:15,attributes:['宝具']});
 const s=orbitalFixture(), play={type:'play_card' as const,cardInstanceId:'tear'};
 expect(getLegalActions(s,'p1')).not.toContainEqual(play);
 expect(dispatchAbilityCommand(s,'p1',play).rejection?.code).toBe('activation_only');
 expect(s.cards.find(c=>c.instanceId==='tear')?.zone).toBe('skill');
 expect(s.players[0]?.mana).toBe(30);
});

it('anchors Tear without counting a placement-round attack, and does not fire in a different battlefield',()=>{
 const first=stepGameLoop(anchored()).nextState;
 expect(first.cards.find(c=>c.instanceId==='tear')?.zone).toBe('field');
 expect(first.abilityRuntime!.events.some(e=>e.type==='altera_orbital_strike_entered')).toBe(false);
 const later=anchored();
 advanceAbilityPhase(later,'combat',2);
 later.round.activePhase='battle';
 later.players[0]!.locationId='miyama_town';
 const result=stepGameLoop(later).nextState;
 expect(result.cards.find(c=>c.instanceId==='tear')?.zone).toBe('field');
 expect(result.abilityRuntime!.events.some(e=>e.type==='altera_orbital_strike_entered')).toBe(false);
});

it('joins the later real battle unpaid, reveals true name, replaces that site, and keeps the ruin through cleanup',()=>{
 const s=anchored();
 const mana=s.players[0]!.mana;
 advanceAbilityPhase(s,'combat',2);
 s.round.activePhase='battle';
 const ordinary='event.waxing_moon_ritual.akasaka';
 s.eventPlacements=[{locationId:'shinto',eventCardId:ordinary,visibility:{scope:'public'},victoryPoints:0},
   {locationId:'miyama_town',eventCardId:ordinary,visibility:{scope:'public'},victoryPoints:0}];
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'altera-orbital'} as const;
 const session=new MatchSession(cfg,false);
 session.state=s;
 (session as unknown as {resolveBattlePhase:()=>void}).resolveBattlePhase();
 const battle=session.state;
 expect(battle.log).toContainEqual(expect.objectContaining({type:'battle_scored',message:'scored:shinto',payload:expect.objectContaining({winnerPlayerIds:['p1']})}));
 expect(battle.abilityRuntime!.revealedServants).toContain('p1');
 expect(battle.players[0]!.mana).toBe(mana);
 expect(battle.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId==='tear')??false).toBe(false);
 expect(battle.abilityRuntime!.events.filter(e=>e.type==='altera_orbital_strike_entered')).toHaveLength(1);
 expect(battle.cards.find(c=>c.instanceId==='tear')?.zone).toBe('removed_from_game');
 const ruin=battle.eventPlacements.find(p=>p.locationId==='shinto')!;
 expect(civilizationRuin(ruin.eventCardId)).toBeDefined();
 expect(ruin).toMatchObject({visibility:{scope:'public'},victoryPoints:4});
 expect(isDeferredAbilityRuntimeProvenanceValidForRestore(battle)).toBe(true);
 expect(session.state.eventPlacements).toEqual([ruin]);
 expect(session.state.eventDiscardPile?.filter(x=>x.eventCardId===ordinary)).toHaveLength(2);
 const resumed=restoreMatchSession(session.serializeSession(),cfg);
 expect(resumed.state.eventPlacements).toEqual([ruin]);
 (resumed as unknown as {startRound:(round:number)=>void}).startRound(3);
 expect(resumed.state.eventPlacements.filter(e=>e.locationId==='shinto')).toEqual([ruin]);

});

it('the power-reduction field is not yet action-phase, all-attack protection',()=>{
 const {draft}=swordProbe();
 const source=draft.cards.find((c:any)=>c.id===sword.id);
 source.abilities.push({id:'sc-altera-1.protection-probe',kind:'phase_action',printedClause:sword.printedText.split('\n')[1],
   activation:{phase:'action',opens:'controller_action_window',requiresSourceState:'active'},
   execution:{mode:'automatic'},ruleModifiers:[{rule:'opponent_power_reduction',operation:'forbid',
   scope:{subject:'controller',powerRule:'attack.currentPower'},lifecycle:{duration:'this_round'}}]});
 expect(loadAuthoringJson(draft).report).toContainEqual(expect.objectContaining({
   abilityId:'sc-altera-1.protection-probe',reason:'Unsupported opponent power reduction protection'}));
});


it.each([
 ['harbor','力量'],['city','迅捷'],['temple','魔术']
] as const)('Ruins %s only buff matching attacks with printed basic power at least 5',(kind,tag)=>{
 const s=setup();
 s.round.activePhase='battle';
 const r=s.abilityRuntime!, id='event.civilization-ruins.'+kind;
 s.eventPlacements=[{locationId:'shinto',eventCardId:id,visibility:{scope:'public'},victoryPoints:4}];
 const base=r.pack.cards['card.cardb3']!;
 for(const [suffix,printed,attr,p] of [['low',4,tag,'p1'],['high',5,tag,'p1'],['wrong',6,'宝具','p2']] as const){
   const key='card.fixture.'+suffix;
   r.pack.cards[key]={...base,id:key,cardFace:{cost:0,basePower:printed,attributes:[attr]}};
   s.cards.push(physical(suffix,key,'attack_area',p));
   r.cardState[suffix]={active:true,faceDown:false,playedRound:1};
 }
 const battle=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState.battleResults.at(-1)!;
 expect(battle.eventVpPool).toBe(4);
 const owners=battle.participantBreakdowns;
 expect(owners.find(e=>e.playerId==='p1')?.modifiers.filter(m=>m.payload?.sourceId===id).map(m=>m.value)).toEqual([4]);
 expect(owners.find(e=>e.playerId==='p2')?.modifiers.filter(m=>m.payload?.sourceId===id)).toEqual([]);
});


const discountId='sc-altera-1.current-event-discount';
function discountFixture(){
 const s=setup();
 s.round.activePhase='action';
 s.cards=[physical('sword',sword.id,'skill'),physical('class',raw.cards[0].id,'hand'),
   physical('basic','card.cardb3','hand'),physical('opponent-skill',raw.cards[0].id,'hand','p2')];
 const id='event.waxing_moon_ritual.akasaka';
 s.eventPlacements=[
   {eventCardId:id,locationId:'shinto',visibility:{scope:'public'},victoryPoints:2,challengedByPlayerIds:['p2']},
   {eventCardId:id,locationId:'shinto',visibility:{scope:'public'},victoryPoints:4},
   {eventCardId:id,locationId:'shinto',visibility:{scope:'hidden_until_trigger'},victoryPoints:20},
   {eventCardId:id,locationId:'miyama_town',visibility:{scope:'public'},victoryPoints:9},
 ];
 return s;
}

it('discounts only native skills by the single greatest current public local event, and charges the actual reduced amount',()=>{
 const s=discountFixture(), command=run('sword',discountId);
 expect(cardManaCost(s,'sword')).toBe(10);
 expect(getLegalActions(s,'p1')).toContainEqual(command);
 expect(dispatchAbilityCommand(s,'p1',command).rejection).toBeUndefined();
 expect(s.cards.find(c=>c.instanceId==='sword')?.zone).toBe('skill');
 expect(cardManaCost(s,'sword')).toBe(5);
 expect(cardManaCost(s,'class')).toBe(0);
 expect(cardManaCost(s,'basic')).toBe(Number(library.rules.cards['card.cardb3'].cardFace.cost));
 expect(cardManaCost(s,'opponent-skill')).toBe(3);
 expect(dispatchAbilityCommand(s,'p1',command).ok).toBe(false);
 s.players[0]!.mana=7;
 expect(dispatchAbilityCommand(s,'p1',{type:'play_card',cardInstanceId:'sword'}).ok).toBe(false);
 expect(s.players[0]!.mana).toBe(7);
 s.players[0]!.mana=8;
 expect(dispatchAbilityCommand(s,'p1',{type:'play_card',cardInstanceId:'sword'}).rejection).toBeUndefined();
 expect(s.players[0]!.mana).toBe(3);
 expect(s.abilityRuntime!.cardState.sword!.paidManaOnPlay).toBe(5);
});

it('updates the quote when an event changes or the player changes location, and expires outside action',()=>{
 const s=discountFixture();
 expect(dispatchAbilityCommand(s,'p1',run('sword',discountId)).ok).toBe(true);
 delete s.eventPlacements[0]!.challengedByPlayerIds;
 expect(cardManaCost(s,'sword')).toBe(6);
 s.players[0]!.locationId='miyama_town';
 expect(cardManaCost(s,'sword')).toBe(1);
 s.players[0]!.locationId='magic_workshop';
 expect(cardManaCost(s,'sword')).toBe(10);
 s.players[0]!.locationId='shinto';
 advanceAbilityPhase(s,'battle',1);
 expect(cardManaCost(s,'sword')).toBe(10);
 advanceAbilityPhase(s,'action',2);
 expect(cardManaCost(s,'sword')).toBe(10);
});

it('keeps one declaration across a signed save and rejects a mismatched dynamic cost definition',()=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'altera-discount-test'} as const;
 const m=new MatchSession(cfg,false), s=m.state=discountFixture();
 // Synthetic revealed events here have no real challenge receipt; the paid test above checks the challenge path.
 delete s.eventPlacements[0]!.challengedByPlayerIds;
 initializeActionTurns(s);
 expect(dispatchAbilityCommand(s,'p1',{type:'skip_normal_move'}).ok).toBe(true);
 expect(dispatchAbilityCommand(s,'p1',run('sword',discountId)).ok).toBe(true);
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 expect(cardManaCost(restored.state,'sword')).toBe(6);
 expect(dispatchAbilityCommand(restored.state,'p1',run('sword',discountId)).ok).toBe(false);
 const wrong=structuredClone(raw);
 const ability=wrong.cards.find((c:any)=>c.id===sword.id).abilities.find((a:any)=>a.id===discountId);
 ability.ruleModifiers[0].scope.subject='all_players';
 expect(loadAuthoringJson(wrong).report).toContainEqual(expect.objectContaining({abilityId:discountId,reason:'Unsupported Altera current-event cost discount'}));
});


const ward='sc-altera-1.attack-protection';
function wardFixture(){
 const s=orbitalFixture();
 expect(dispatchAbilityCommand(s,'p1',{type:'play_card',cardInstanceId:'sword'}).ok).toBe(true);
 s.cards.push(physical('own','card.carda2','attack_area'),physical('support',raw.cards[0].id,'field'));
 const r=s.abilityRuntime!;
 r.cardState.own={active:true,faceDown:false,playedRound:1};
 r.cardState.support={active:true,faceDown:false,playedRound:1};
 return s;
}

it('blocks real close commands from own and opposing abilities, but not a support card or ordinary cleanup',()=>{
 const s=wardFixture();
 const key='servant.fixture.skill.ward-close';
 const pack=loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'servant.fixture',name:'close',cards:[{
   id:key,name:'close',cardType:'servant_skill',printedText:'战斗阶段：关闭场上一张牌。',cardFace:{cost:1,basePower:1,attributes:['特殊']},
   playTiming:{phase:'action',window:'controller_play_card_window'},abilities:[{
     id:'test-close-opponent',kind:'phase_action',printedClause:'战斗阶段：关闭对手一张攻击。',
     activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},
     targets:[{id:'target',type:'card_instance',scope:{controller:'engaged_opponents_same_battlefield',zone:'attack_area'},count:{min:0,max:1}}],
     effects:[{type:'close_cards',target:'target'}],execution:{mode:'automatic'},
   },{
     id:'test-close-own',kind:'phase_action',printedClause:'战斗阶段：关闭自己的指定牌。',
     activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},
     effects:[{type:'close_cards',selection:'all',cardIds:['card.carda2',raw.cards[0].id]}],execution:{mode:'automatic'},
   }]
 }]});
 expect(pack.report).toEqual([]);
 s.abilityRuntime!.pack.cards[key]=pack.cards[key]!;
 for(const [id,owner] of [['own-effect','p1'],['opposing-effect','p2']] as const) {
   s.cards.push(physical(id,key,'field',owner));
   s.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:1};
 }
 expect(isCardCloseForbidden(s,'own','p1')).toBe(false);
 expect(dispatchAbilityCommand(s,'p1',run('sword',ward)).rejection).toBeUndefined();
 s.round.activePhase='battle';
 expect(isCardCloseForbidden(s,'sword','p2')).toBe(true);
 const own=structuredClone(s);
 expect(dispatchAbilityCommand(own,'p1',run('own-effect','test-close-own')).rejection).toBeUndefined();
 expect(own.cards.find(c=>c.instanceId==='support')?.zone).toBe('skill');
 expect(own.abilityRuntime!.cardState.own?.active).toBe(true);
 const opponent=structuredClone(s);
 opponent.round.prioritySeat=2;
 expect(dispatchAbilityCommand(opponent,'p2',run('opposing-effect','test-close-opponent')).rejection).toBeUndefined();
 expect(opponent.abilityRuntime!.pendingDecision?.candidates??[]).not.toContain('own');
 expect(opponent.abilityRuntime!.cardState.own?.active).toBe(true);
 const noWard=structuredClone(s);
 noWard.round.prioritySeat=2;
 noWard.abilityRuntime!.ongoingEffects=[];
 expect(dispatchAbilityCommand(noWard,'p2',run('opposing-effect','test-close-opponent')).rejection).toBeUndefined();
 const decision=noWard.abilityRuntime!.pendingDecision!;
 expect(decision.candidates).toContain('own');
 expect(dispatchAbilityCommand(noWard,'p2',{type:'choose_target',decisionId:decision.id,selectedIds:['own']}).ok).toBe(true);
 expect(noWard.abilityRuntime!.cardState.own?.active).toBe(false);
 const session=new MatchSession({},false);
 session.state=s;
 (session as unknown as {discardRoundSituationAndEvents:()=>void}).discardRoundSituationAndEvents();
 expect(session.state.cards.find(c=>c.instanceId==='own')?.zone).toBe('discard');
});

it('blocks both players’ per-card reductions and not gains or total-power penalties',()=>{
 const s=wardFixture();
 const r=s.abilityRuntime!;
 const prefix='servant.fixture.skill.ward-power-';
 for(const [id,owner] of [['ours','p1'],['theirs','p2']] as const){
   const key=prefix+id;
   const loaded=loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'servant.fixture',name:'Power',cards:[{
     id:key,name:id,cardType:'servant_skill',cardFace:{cost:1,basePower:1,attributes:['特殊']},
     playTiming:{phase:'action',window:'controller_play_card_window'},abilities:[{
       id:'power-'+id,kind:'phase_action',activation:{phase:'combat',opens:'controller_combat_action_window',requiresSourceState:'active'},
       lifecycle:{duration:'this_round'},ruleModifiers:[
         {rule:'attack.currentPower',operation:'add',value:-2,scope:{subject:'all_players',object:'attack_card'}},
         {rule:'attack.currentPower',operation:'add',value:1,scope:{subject:'all_players',object:'attack_card'}},
         {rule:'battle.totalPower',operation:'add',value:-2,scope:{subject:'all_players'}}],execution:{mode:'automatic'}
     }]
   }]});
   expect(loaded.report).toEqual([]);
   r.pack.cards[key]=loaded.cards[key]!;
   s.cards.push(physical(id,key,'field',owner));
   r.cardState[id]={active:true,faceDown:false,playedRound:1};
 }
 expect(dispatchAbilityCommand(s,'p1',run('sword',ward)).ok).toBe(true);
 s.round.activePhase='battle';
 expect(dispatchAbilityCommand(s,'p1',run('ours','power-ours')).rejection).toBeUndefined();
 s.round.prioritySeat=2;
 expect(dispatchAbilityCommand(s,'p2',run('theirs','power-theirs')).rejection).toBeUndefined();
 expect(calculateCardPower(s,'own').value).toBe(5);
 expect(calculateCardPower(s,'foe').value).toBe(2);
 expect(getTotalPowerBreakdowns(s,{playerId:'p1',totalPower:5}).map(x=>x.value)).toEqual([-2,-2]);
 // Face-up environmental abilities can lower individual attack power but not protected attacks.
 s.currentSituationModifiers=[{sourceId:'fixture.situation',targetTag:'魔术',value:-9,condition:'has_attribute'}];
 const result=resolveBattlefield(s,{battlefieldId:'shinto'}).nextState.battleResults.at(-1)!;
 expect(result.participantBreakdowns.find(p=>p.playerId==='p1')!.modifiers.some(m=>m.payload?.sourceId==='fixture.situation')).toBe(false);
 advanceAbilityPhase(s,'action',2);
 expect(isCardCloseForbidden(s,'own','p2')).toBe(false);
});


it('retains attack protection across a signed save, protects future attacks, and does not extend to round two',()=>{
 const cfg={restorePackKind:'trusted_authoring_fixture',persistenceSecret:'altera-attack-protection-test'} as const;
 const m=new MatchSession(cfg,false),s=m.state=wardFixture();
 initializeActionTurns(s);
 expect(dispatchAbilityCommand(s,'p1',{type:'skip_normal_move'}).ok).toBe(true);
 expect(dispatchAbilityCommand(s,'p1',run('sword',ward)).rejection).toBeUndefined();
 const saved=restoreMatchSession(m.serializeSession(),cfg).state;
 expect(isCardCloseForbidden(saved,'own','p1')).toBe(true);
 saved.cards.push(physical('later','card.carda2','attack_area'));
 saved.abilityRuntime!.cardState.later={active:true,faceDown:false,playedRound:1};
 expect(isCardCloseForbidden(saved,'later','p2')).toBe(true);
 advanceAbilityPhase(saved,'action',2);
 expect(isCardCloseForbidden(saved,'later','p2')).toBe(false);
});
