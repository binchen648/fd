
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {isRulerSealBindingSemantic,isRulerSealUseSemantic,unspentRulerSealBindings} from '../packages/rules/src/ability/ruler-seal';
import {advanceAbilityPhase,dispatchAbilityCommand,getLegalActions,initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {afterKiritsuguSetup} from '../packages/rules/src/__tests__/kiritsugu-fixture-opening';
import {rulerSealMovementLocked} from '../packages/rules/src/core/rule-overrides';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';

const biten=JSON.parse(readFileSync(new URL('./kagetora-biten.partial.json',import.meta.url),'utf8'));
const printed=JSON.parse(readFileSync(new URL('./kagetora-bishamonten.partial.json',import.meta.url),'utf8'));
const parent={
 id:'seal-probe-grant',kind:'phase_action',printedClause:'Existing shared Ruler grant, probe only',
 activation:{phase:'action',opens:'controller_action_window'},
 targets:[{id:'bound_players',type:'player',count:{min:2,max:2},
  constraints:[{type:'not_controller'},{type:'least_ruler_binding_count'}]}],
 effects:[{type:'grant_ruler_seals',target:'bound_players'},{type:'ruler_copy_steal_guard',policy:'forbid_source_and_effects'}],
 limit:{type:'per_game',uses:3,scope:'this_card'},execution:{mode:'automatic',allowedOperations:[]},
};
const use={
 id:'seal-probe-use',kind:'phase_action',printedClause:'Existing shared Ruler use, probe only',
 activation:{phase:'action',opens:'controller_action_window'},
 targets:[{id:'ruler_seal_option',type:'choice',count:{min:1,max:1},options:['move','lock_movement','free_play_reward'].map(id=>({id}))},
 {id:'bound_player',type:'player',count:{min:1,max:1},constraints:[{type:'bound_by_controller_ruler_seal'}]}],
 effects:[{type:'use_ruler_seal',target:'bound_player',option:'ruler_seal_option',moveDestinations:['miyama_town','shinto'],rewardVp:2}],
 execution:{mode:'automatic',allowedOperations:[]},
};
const card=(id:string,abilities:unknown[])=>({id,name:id,cardType:'servant_skill',
 cardFace:{cost:0,basePower:0,attributes:[]},playTiming:{phase:'action',window:'controller_play_card_window'},abilities});
const load=(a=parent)=>loadAuthoringJson({schemaVersion:'fd-card-authoring-v1',id:'fixture.kage-seals',name:'seal probe',
 cards:[card('fixture.seal-grant',[a]),card('fixture.seal-use',[use])]});
it('the existing shared binding accepts only the two-target action template, not a battle-terminal singleton',()=>{
 const exact=load();expect(exact.report).toEqual([]);
 expect(isRulerSealBindingSemantic(exact.cards['fixture.seal-grant']!.abilities[0]!)).toBe(true);
 expect(isRulerSealUseSemantic(exact.cards['fixture.seal-use']!.abilities[0]!)).toBe(true);
 const singleton=structuredClone(parent);singleton.targets[0]!.count={min:1,max:1};
 const terminal={...singleton,kind:'forced_trigger',activation:{phase:'battle',opens:'after_battle_ended',trigger:'after_battle_ended'}};
 for(const trial of [singleton,terminal])
  expect(load(trial).report).toContainEqual(expect.objectContaining({path:'rulerSeal.gateway'}));
 expect(loadAuthoringJson(printed).report).toEqual([]);
});
it('real old grant lets the grantor command the recipient, not the holder command Kagetora',()=>{
 const s=createSeededGameState({activeSeats:[1,2,3,4]});s.round.activePhase='action';s.round.prioritySeat=1;
 s.cards=[
  {instanceId:'grant',definitionId:'fixture.seal-grant',zone:'skill',ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}},
  ...['p1','p2'].map(p=>({instanceId:'use-'+p,definitionId:'fixture.seal-use',zone:'skill',ownerPlayerId:p,controllerPlayerId:p,visibility:{scope:'owner_only' as const,ownerPlayerId:p}})),
 ];
 initializeAbilityRuntime(s,load());
 expect(dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'grant',abilityId:parent.id}).ok).toBe(true);
 const choose=(p:string,selectedIds:string[])=>dispatchAbilityCommand(s,p,{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds});
 expect(choose('p1',['p2','p3']).ok).toBe(true);
 expect(unspentRulerSealBindings(s,'p1','p2')).toHaveLength(1);
 expect(unspentRulerSealBindings(s,'p2','p1')).toHaveLength(0);
 expect(getLegalActions(s,'p1')).toContainEqual(expect.objectContaining({type:'activate_ability',abilityId:use.id}));
 s.round.prioritySeat=2;
 expect(getLegalActions(s,'p2')).not.toContainEqual(expect.objectContaining({type:'activate_ability',abilityId:use.id}));
});
it('actual native terminal facts supply genuine losses even at a different battlefield and survive signed restore',()=>{
 const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'b4-kage-seal-fact',persistenceScope:'b4:kage-seal'};
 const m=afterKiritsuguSetup(createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']}));
 const s=m.state,pack=s.abilityRuntime!.pack;
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 delete s.abilityRuntime;initializeAbilityRuntime(s,pack);
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 s.players.forEach(p=>{p.locationId='magic_workshop';});
 s.players[0]!.locationId='shinto';s.players[1]!.locationId='miyama_town';s.players[2]!.locationId='miyama_town';
 s.cards.push({instanceId:'fixture-p2-attack',definitionId:'card.cardb2',zone:'attack_area',
  ownerPlayerId:'p2',controllerPlayerId:'p2',visibility:{scope:'public'}});
 s.abilityRuntime!.cardState['fixture-p2-attack']={active:true,faceDown:false,playedRound:1};
 advanceAbilityPhase(s,'battle');
 for(let i=0;i<28&&m.state.round.activePhase==='battle';i++){
  const r=m.passPriority(m.projectToClientState().priorityPlayerId!);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 }
 const r=m.state.abilityRuntime!,results=Object.values(r.trustedBattleResultSnapshots??{});
 expect(r.processedEvents).toContain('battle-phase:1:after_battle_ended');
 expect(results.find(b=>b.battlefieldId==='shinto')?.loserIds).toEqual([]);
 expect(results.find(b=>b.battlefieldId==='miyama_town')?.loserIds).toEqual(['p3']);
 const after=restoreMatchSession(m.serializeSession(),cfg);
 expect(after.state.abilityRuntime!.trustedBattleResultSnapshots).toEqual(r.trustedBattleResultSnapshots);
 expect(after.state.abilityRuntime!.rulerSealBindings).toEqual([]);
});


const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'b4-kagetora-ruler-seal',persistenceScope:'b4:bishamonten'};
const seats=['p1','p2','p3','p4','p5','p6','p7'];
const setup=(played=true,withShare=false)=>{
 const m=afterKiritsuguSetup(createMatchSession({...cfg,seed:20261206,humanPlayerIds:seats}));
 const s=m.state,base=s.abilityRuntime!.pack,loaded=loadAuthoringJson(withShare ? {...printed,cards:[...printed.cards,...biten.cards,
  {...card('fixture.kage-pay-five',[]),cardType:'basic_attack',cardFace:{cost:5,basePower:3,attributes:['力量']}},
  {...card('fixture.kage-pay-two',[]),cardType:'basic_attack',cardFace:{cost:2,basePower:2,attributes:['力量']}},
 ]} : printed);
 expect(loaded.report).toEqual([]);
 expect(Object.keys(loaded.cards)).toContain('servant.kagetora.extra.ruler-seal');
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 s.players.forEach(p=>{p.locationId='magic_workshop';});
 s.players[0]!.servantCardId=printed.id;s.players[0]!.mana=15;
 s.players[0]!.locationId='shinto';s.players[1]!.locationId='miyama_town';s.players[2]!.locationId='miyama_town';
 s.cards=s.cards.filter(c=>!['attack_area','field'].includes(c.zone));
 const add=(instanceId:string,definitionId:string,owner:string,zone:'hand'|'skill'|'attack_area'|'deck')=>
  s.cards.push({instanceId,definitionId,zone,ownerPlayerId:owner,controllerPlayerId:owner,
   visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:owner}});
 add('bishamonten',printed.cards[0].id,'p1','skill');
 add('bishamonten-pair','card.cardb2','p1','hand');
 add('other-battle-attack','card.cardb2','p2','attack_area');
 add('free-attack','card.cardb2','p1','hand');
 if(withShare) {
  add('biten-sharer',biten.cards[0].id,'p1','skill');
  add('cost-five','fixture.kage-pay-five','p1','deck');
  add('cost-two','fixture.kage-pay-two','p1','deck');
 }
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 initializeActionTurns(s);
 s.abilityRuntime!.cardState['other-battle-attack']={active:true,faceDown:false,playedRound:1};
 if(played){
  good(m,'p1',{type:'skip_normal_move'});
  good(m,'p1',{type:'stage_attack_card',cardInstanceId:'bishamonten'});
  good(m,'p1',{type:'stage_attack_card',cardInstanceId:'bishamonten-pair'});
  good(m,'p1',{type:'confirm_staged_attack'});
  expect(s.cards.find(c=>c.instanceId==='bishamonten')?.zone).toBe('attack_area');
 }
 runBattle(m);
 return m;
};
type Match=ReturnType<typeof createMatchSession>;
const good=(m:Match,actor:string,action:Parameters<Match['dispatchPlayerAction']>[1])=>{
 const got=m.dispatchPlayerAction(actor,action);
 expect(got.ok,JSON.stringify(got.rejection)).toBe(true);
};
const runBattle=(m:Match)=>{
 advanceAbilityPhase(m.state,'battle');
 for(let i=0;i<28&&m.state.round.activePhase==='battle'&&!m.state.abilityRuntime!.pendingDecision;i++){
  const r=m.passPriority(m.projectToClientState().priorityPlayerId!);expect(r.ok,JSON.stringify(r.rejection)).toBe(true);
 }
};
const decision=(m:Match)=>m.state.abilityRuntime!.pendingDecision!;
const choose=(m:Match,actor:string,ids:string[])=>good(m,actor,
 {type:'choose_target',decisionId:decision(m).id,selectedIds:ids});
function granted(withShare=false){
 let m=setup(true,withShare);
 const d=decision(m);
 expect(d?.target.id).toBe('seal_recipient');
 expect(d.candidates).toEqual(['p3']);
 const before=m.state.players[0]!.vp;
 m=restoreMatchSession(m.serializeSession(),cfg);
 for(const [actor,selectedIds] of [['p1',['p2']],['p1',['p1']],['p2',['p3']]] as const){
  expect(m.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[...selectedIds]}).ok).toBe(false);
 }
 expect(m.state.players[0]!.vp).toBe(before);
 choose(m,'p1',['p3']);
 expect(m.state.players[0]!.vp).toBe(before+1);
 expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['p3']}).ok).toBe(false);
 expect(m.state.abilityRuntime!.rulerSealBindings).toEqual([expect.objectContaining({
  issuerPlayerId:'p3',boundPlayerId:'p1',sourceCardId:'bishamonten',grantedRound:1,spent:false})]);
 return restoreMatchSession(m.serializeSession(),cfg);
}
it('unplayed Bishamonten does not issue a seal',()=>{
 const m=setup(false);
 expect(m.state.abilityRuntime!.rulerSealBindings).toEqual([]);
 expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
});
it('played Bishamonten grants to a proved loser and awards exactly one VP across restores',()=>{
 const m=granted();
 expect(m.state.cards.filter(c=>c.definitionId==='servant.kagetora.extra.ruler-seal')).toMatchObject([
  {ownerPlayerId:'p3',controllerPlayerId:'p3',zone:'skill',generatedBy:'bishamonten'}]);
});
function option(m:Match,branch:string){
 advanceAbilityPhase(m.state,'action',2);
 m.state.round.prioritySeat=1;
 initializeActionTurns(m.state);
 const seal=m.state.cards.find(c=>c.definitionId==='servant.kagetora.extra.ruler-seal')!;
 const activate={type:'activate_ability' as const,cardInstanceId:seal.instanceId,abilityId:'sc-kagetora-seal.use'};
 for(const actor of ['p1','p2','p3']) expect(m.dispatchPlayerAction(actor,activate).ok).toBe(false);
 m.state.round.prioritySeat=3;
 initializeActionTurns(m.state);
 expect(getLegalActions(m.state,'p3')).toContainEqual(expect.objectContaining(activate));
 good(m,'p3',activate);
 choose(m,'p3',[branch]);
 if(decision(m)?.target.id==='bound_player'){
  expect(decision(m).candidates).toEqual(['p1']);
  choose(m,'p3',['p1']);
 }
 expect(m.state.abilityRuntime!.rulerSealBindings[0]).toMatchObject({spent:true,spentRound:2});
 return activate;
}
it('recipient alone can move Kagetora with the native destination choice',()=>{
 let m=granted(); const activate=option(m,'move');
 expect(decision(m).controllerId).toBe('p3');
 expect(decision(m).candidates).toEqual(['miyama_town']);
 m=restoreMatchSession(m.serializeSession(),cfg);
 choose(m,'p3',['miyama_town']);
 expect(m.state.players[0]!.locationId).toBe('miyama_town');
 expect(m.dispatchPlayerAction('p3',activate).ok).toBe(false);
});
it('recipient can lock Kagetora, not themselves, until round end',()=>{
 const m=granted(); const activate=option(m,'lock_movement');
 expect(m.state.abilityRuntime!.events).toContainEqual(expect.objectContaining({
  type:'ruler_seal_spent',controllerId:'p3',playerId:'p1'}));
 expect(m.dispatchPlayerAction('p3',activate).ok).toBe(false);
 expect(rulerSealMovementLocked(m.state,'p1')).toBe(true);
 expect(rulerSealMovementLocked(m.state,'p3')).toBe(false);
 advanceAbilityPhase(m.state,'action',3);
 expect(rulerSealMovementLocked(m.state,'p1')).toBe(false);
});
it.each([false,true])('seal free play preserves holder reward on Kagetora win (plays: %s)',play=>{
 let m=granted(); option(m,'free_play_reward');
 expect(decision(m).controllerId).toBe('p1');
 m=restoreMatchSession(m.serializeSession(),cfg);
 const mana=m.state.players[0]!.mana;
 choose(m,'p1',play?['free-attack']:[]);
 expect(m.state.players[0]!.mana).toBe(mana);
 if(play) expect(m.state.cards.find(c=>c.instanceId==='free-attack')?.zone).toBe('attack_area');
 expect(m.state.abilityRuntime!.pendingRulerSealRewards).toMatchObject([{issuerPlayerId:'p3',boundPlayerId:'p1',rewardVp:2}]);
 runBattle(m);
 const r=m.state.abilityRuntime!;
 expect(r.events.filter(e=>e.type==='victory_points_adjusted'&&e.abilityId==='sc-kagetora-seal.use'))
  .toEqual([expect.objectContaining({playerId:'p3',delta:2})]);
 expect(r.pendingRulerSealRewards).toEqual([]);
});

it('an issued seal remains tied to Kagetora if the original skill changes controller later',()=>{
 let m=granted();
 const source=m.state.cards.find(c=>c.instanceId==='bishamonten')!;
 source.controllerPlayerId='p4';
 m=restoreMatchSession(m.serializeSession(),cfg);
 option(m,'lock_movement');
 expect(rulerSealMovementLocked(m.state,'p1')).toBe(true);
 expect(rulerSealMovementLocked(m.state,'p4')).toBe(false);
});


function manaSetup(mana:number,other=8,withTwo=true){
 const m=granted(true);
 advanceAbilityPhase(m.state,'action',2);
 const s=m.state;
 s.round.prioritySeat=1;
 initializeActionTurns(s);
 s.players[0]!.mana=mana;s.players[2]!.mana=other;
 s.cards=s.cards.filter(c=>c.controllerPlayerId!=='p1'||c.zone!=='hand');
 for(const c of s.cards) if(c.instanceId==='cost-five'||withTwo&&c.instanceId==='cost-two') c.zone='hand';
 return m;
}
function stagePayment(m:Match,two=true){
 good(m,'p1',{type:'skip_normal_move'});
 good(m,'p1',{type:'stage_attack_card',cardInstanceId:'cost-five'});
 if(two) good(m,'p1',{type:'stage_attack_card',cardInstanceId:'cost-two'});
 good(m,'p1',{type:'confirm_staged_attack'});
}
function money(m:Match){return [m.state.players[0]!.mana,m.state.players[2]!.mana];}
it('shares a rounded 5-mana attack in the real regular batch, leaves the seal, and restores the choice',()=>{
 let m=manaSetup(5);stagePayment(m);
 let d=decision(m);
 expect(d?.target).toMatchObject({id:'biten_attack_mana_payer',cardInstanceId:'cost-five',cost:5});
 expect(d.candidates).toEqual(['p3','自行支付','取消出牌']);
 expect(m.projectAbilityView('p3').pendingDecision).toBeUndefined();
 expect(money(m)).toEqual([5,8]);
 m=restoreMatchSession(m.serializeSession(),cfg);d=decision(m);
 const wrong=(actor:string,id:string)=>m.dispatchPlayerAction(actor,{type:'choose_target',decisionId:d.id,selectedIds:[id]});
 expect(wrong('p3','p3').ok).toBe(false);
 expect(wrong('p1','p2').ok).toBe(false);
 m.state.players[2]!.mana=7;
 expect(wrong('p1','p3').ok).toBe(false);
 expect(money(m)).toEqual([5,7]);
 m.state.players[2]!.mana=8;
 m.state.players[0]!.mana=2;
 expect(wrong('p1','p3').ok).toBe(false);
 expect(money(m)).toEqual([2,8]);
 expect(m.state.cards.find(c=>c.instanceId==='cost-five')?.zone).toBe('hand');
 m.state.players[0]!.mana=5;
 expect(money(m)).toEqual([5,8]);
 choose(m,'p1',['p3']);
 expect(money(m)).toEqual([0,6]);
 expect(m.state.abilityRuntime!.cardState['cost-five']?.paidManaOnPlay).toBe(3);
 expect(m.state.abilityRuntime!.cardState['cost-two']?.paidManaOnPlay).toBe(2);
 expect(m.state.abilityRuntime!.rulerSealBindings[0]!.spent).toBe(false);
 expect(m.state.abilityRuntime!.events.filter(e=>e.type==='attack_mana_shared')).toMatchObject([
  {playerId:'p3',controllerId:'p1',cardInstanceId:'cost-five',delta:-2}]);
 expect(wrong('p1','p3').ok).toBe(false);
 expect(money(restoreMatchSession(m.serializeSession(),cfg))).toEqual([0,6]);
},15000); // Multiple authenticated replay restorations in this integration case.
it.each([['自行支付',[0,8]],['取消出牌',[7,8]]] as const)('can choose %s without deducting from another player',(option,expected)=>{
 const m=manaSetup(7);stagePayment(m);
 expect(money(m)).toEqual([7,8]);
 choose(m,'p1',[option]);
 if(option==='自行支付') choose(m,'p1',[option]);
 expect(money(m)).toEqual(expected);
 expect(m.state.cards.find(c=>c.instanceId==='cost-five')?.zone).toBe(option==='自行支付'?'attack_area':'hand');
});
it('no payment prompt when the holder is below eight',()=>{
 const short=manaSetup(7,7);stagePayment(short);
 expect(decision(short)).toBeUndefined();
 expect(money(short)).toEqual([0,7]);
});
it.each(['明置','暗置'])('move-triggered extra attack charges only for face-up: %s',face=>{
 let m=manaSetup(8,8,false);
 const move=getLegalActions(m.state,'p1').find(a=>a.type==='normal_move'&&a.locationId==='recon')!;
 expect(move).toBeDefined();
 good(m,'p1',{type:'normal_move',locationId:'recon'});
 const window=m.state.abilityRuntime!.responseWindows.find(w=>w.choices.some(c=>c.abilityId==='sc-kagetora-2.after-move'))!;
 const response=window.choices.find(c=>c.abilityId==='sc-kagetora-2.after-move')!;
 good(m,'p1',{type:'resolve_response',windowId:window.id,cardInstanceId:response.cardInstanceId,abilityId:response.abilityId});
 choose(m,'p1',['cost-five']);
 expect(decision(m).candidates).toContain('明置');
 const before=money(m);
 choose(m,'p1',[face]);
 expect(money(m)).toEqual(before);
 if(face==='暗置'){
  expect(decision(m)).toBeUndefined();
  expect(m.state.abilityRuntime!.cardState['cost-five']?.faceDown).toBe(true);
  return;
 }
 expect(decision(m).target.id).toBe('biten_attack_mana_payer');
 m=restoreMatchSession(m.serializeSession(),cfg);
 choose(m,'p1',['p3']);
 expect(money(m)).toEqual([before[0]!-3,before[1]!-2]);
 expect(m.state.cards.find(c=>c.instanceId==='cost-five')?.zone).toBe('attack_area');
});

it('can share the separately charged power-at-most-three attack after Biten itself is paid',()=>{
 let m=manaSetup(11);
 good(m,'p1',{type:'skip_normal_move'});
 // Keep one regular hand attack alongside the printed skill; the next attack must come from its effect.
 m.state.cards.find(c=>c.instanceId==='cost-five')!.zone='deck';
 good(m,'p1',{type:'stage_attack_card',cardInstanceId:'biten-sharer'});
 good(m,'p1',{type:'stage_attack_card',cardInstanceId:'cost-two'});
 // The second attack becomes legal via the live quote after the normal batch, not a free join.
 m.state.cards.find(c=>c.instanceId==='cost-five')!.zone='hand';
 // Leave the costly attack out of the normal hand batch requirement using a spare hand card.
 m.state.cards.push({instanceId:'extra-hand',definitionId:'fixture.kage-pay-two',zone:'hand',
  ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}});
 good(m,'p1',{type:'confirm_staged_attack'});
 choose(m,'p1',['自行支付']);
 choose(m,'p1',['自行支付']);
 expect(money(m)).toEqual([3,8]);
 expect(decision(m)?.candidates).toContain('cost-five');
 choose(m,'p1',['cost-five']);
 expect(decision(m)?.target.id).toBe('biten_attack_mana_payer');
 m=restoreMatchSession(m.serializeSession(),cfg);
 choose(m,'p1',['p3']);
 expect(money(m)).toEqual([0,6]);
 expect(m.state.cards.find(c=>c.instanceId==='cost-five')?.zone).toBe('attack_area');
});
