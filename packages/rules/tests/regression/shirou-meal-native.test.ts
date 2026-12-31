import {describe,it,expect} from 'vitest';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {getMasterSaintQuartz} from '../../src/core/saint-quartz';
import {advanceAbilityPhase,calculateCardPower} from '../../src/ability/interpreter';
import {automationTargetCandidates} from '../../src/ai/staged-play-continuation';
import {assignDeploymentTerrain} from '../../src/ability/terrain-state';
import {foodCount,mealProtection,validMealHistory,MEAL_MASTER,MEAL_PROCUREMENT,MEAL_MENU,MEAL_ASCENSION} from '../../src/ability/shirou-meal';
import {finishOpening,humans,dispatch,choose,type Session} from '../acceptance/seven-roster-test-helpers';
const auth={persistenceSecret:'meal-native-secret:'+('3'.repeat(64)),persistenceScope:'meal-native-scope:'+('4'.repeat(64))};
function setup(shakespeare=false,ai=false){
 const g=shakespeare?createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:ai?humans.slice(1):humans,manualAiSteps:true,
 startingMasterIds:['master.shirou-meal','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
 startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']}):createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:ai?humans.slice(1):humans,manualAiSteps:true,
 startingMasterIds:['master.shirou-meal','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
 startingServantIds:['servant.artoriac','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(g);g.state.eventPlacements=[];g.state.currentSituationModifiers=[];delete g.state.currentSituationCardId;
 Object.assign(g.state.modeState!,{currentSituationIsClimax:false,closedLocations:[],cardPlayForbids:[]});
 return g;
}
const card=(g:Session,suffix:string)=>g.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===MEAL_MASTER+'.skill.'+suffix)!;
function openAction(g:Session,round:number,situation:string){
 const s=g.state,p=s.players[0]!;
 s.currentSituationCardId=situation;p.locationId='miyama_town';p.mana=16;
 advanceAbilityPhase(s,'action',round);s.round.prioritySeat=p.seat;
 assignDeploymentTerrain(s,'p1','miyama_town',[0,1,2]);
 // This bounded scenario tests action phase procurement rather than normal deployment.
 const skip=g.getPlayerView('p1').legalActions.find(a=>a.type==='skip_normal_move');
 if(skip)dispatch(g,'p1',skip);
}
function collect(g:Session){dispatch(g,'p1',{type:'activate_ability',cardInstanceId:card(g,'s1').instanceId,abilityId:MEAL_PROCUREMENT});}
function menu(g:Session,selection:string){dispatch(g,'p1',{type:'activate_ability',cardInstanceId:card(g,'s2').instanceId,abilityId:MEAL_MENU});choose(g,'p1',[selection]);}
describe('native Shirou Meal admission',()=>{
 it('binds innate skills and correct quartz/printed ascension; actual occupied terrain and current situation grants food once per attribute/round',()=>{
   let g=setup();expect(getMasterSaintQuartz(MEAL_MASTER)).toBe(7);expect(card(g,'s1').zone).toBe('skill');expect(card(g,'s2').zone).toBe('skill');
   expect(g.state.abilityRuntime!.pack.cards[MEAL_MASTER+'.skill.ascension']?.cardFace).toMatchObject({cost:3,basePower:8,attributes:['\u529b\u91cf']});
   openAction(g,1,'situation.furious');collect(g);expect(foodCount(g.state,'p1','meat')).toBe(1);
   expect(g.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:card(g,'s1').instanceId,abilityId:MEAL_PROCUREMENT}).ok).toBe(false);
   g.state.currentSituationCardId='situation.calm_before_storm';collect(g);expect(foodCount(g.state,'p1','vegetable')).toBe(1);
   g.state.currentSituationCardId='situation.perfect_flow';collect(g);expect(foodCount(g.state,'p1','fish')).toBe(1);
   expect(g.getPlayerView('p1').players[0]?.tokens?.some(t=>t.id==='shirou-meal.food.meat')).toBe(true);
   expect(g.getPlayerView('p2').players[0]?.tokens?.some(t=>t.id==='shirou-meal.food.meat')).not.toBe(true);
   const saved=g.serializeSession();g=restoreMatchSession(saved,auth);expect(foodCount(g.state,'p1','meat')).toBe(1);
 },15000);
 it('commits three different food as actual +4 mana and gives non-stacking next ordinary recycle protection',()=>{
   const g=setup();openAction(g,1,'situation.furious');collect(g);g.state.currentSituationCardId='situation.calm_before_storm';collect(g);g.state.currentSituationCardId='situation.perfect_flow';collect(g);
   g.state.players[0]!.mana=5;menu(g,'meat,vegetable,fish');expect(g.state.players[0]!.mana).toBe(9);expect(mealProtection(g.state,'p1')).toBe(true);
   expect(['meat','vegetable','fish'].map(f=>foodCount(g.state,'p1',f as 'meat'|'vegetable'|'fish'))).toEqual([0,0,0]);
   g.state.players[0]!.vp=5;for(const c of g.state.cards)if(c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone))c.zone='discard';
   // Actual production preparation draw entry, not a simulated recycle receipt.
   g.state.round.activePhase='preparation';(g as unknown as {drawToHandLimit:(s:Session['state'],p:string,limit:number)=>boolean}).drawToHandLimit(g.state,'p1',3);
   expect(g.state.players[0]!.vp).toBe(5);expect(mealProtection(g.state,'p1')).toBe(false);
   for(const c of g.state.cards)if(c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone))c.zone='discard';
   (g as unknown as {drawToHandLimit:(s:Session['state'],p:string,limit:number)=>boolean}).drawToHandLimit(g.state,'p1',3);
   expect(g.state.players[0]!.vp).toBe(2);
 },15000);
});

it('reads actual compiled event attributes, denies unauthorized dark source and uses the effective dyed attribute only',()=>{
 const g=setup();openAction(g,1,'situation.turning_point');const s=g.state,cat=s.abilityRuntime!.pack.eventCatalog!;
 const cardIds=Object.keys(cat).filter(x=>x.startsWith('event.'));
 expect(cardIds).toHaveLength(78);expect(cardIds.every(id=>Array.isArray(cat[id]!.mentionedAttackAttributes))).toBe(true);
 const id='event.witch_on_the_holy_night.kuonji_mansion';
 expect(cat[id]!.mentionedAttackAttributes).toEqual(expect.arrayContaining(['\u529b\u91cf','\u8fc5\u6377','\u9b54\u672f']));
 s.eventPlacements=[{eventCardId:id,locationId:'miyama_town',visibility:{scope:'owner_only',ownerPlayerId:'p2'}}];
 expect(g.getPlayerView('p1').legalActions.some(a=>a.type==='activate_ability'&&a.abilityId===MEAL_PROCUREMENT)).toBe(false);
 s.eventPlacements[0]!.visibility.revealedToPlayerIds=['p1'];s.eventPlacements[0]!.colorTokenAttribute='\u9b54\u672f';
 collect(g);expect(foodCount(g.state,'p1','fish')).toBe(1);expect(foodCount(g.state,'p1','meat')).toBe(0);expect(foodCount(g.state,'p1','vegetable')).toBe(0);
},15000);
it('same food grants six total power; mixed 2+1 grants no power or mana, and two meals never stack next recycle protection',()=>{
 const g=setup();for(let r=1;r<=3;r++){openAction(g,r,'situation.furious');collect(g);}
 const before=g.state.players[0]!.mana;menu(g,'meat,meat,meat');expect(g.state.players[0]!.mana).toBe(before);
 expect(g.state.abilityRuntime!.ongoingEffects.filter(e=>e.abilityId===MEAL_MENU&&e.ruleModifiers.some(m=>m.definition.value===6))).toHaveLength(1);
 for(let r=4;r<=5;r++){openAction(g,r,'situation.furious');collect(g);}
 g.state.currentSituationCardId='situation.calm_before_storm';collect(g);
 const m=g.state.players[0]!.mana;menu(g,'meat,meat,vegetable');expect(g.state.players[0]!.mana).toBe(m);expect(mealProtection(g.state,'p1')).toBe(true);
 expect(g.state.abilityRuntime!.ongoingEffects.filter(e=>e.abilityId===MEAL_MENU&&e.ruleModifiers.some(m=>m.definition.value===6)&&e.startRound===5)).toHaveLength(0);
 expect(validMealHistory(g.state)).toBe(true);
 g.state.players[0]!.vp=5;g.state.round.activePhase='preparation';
 for(let i=0;i<2;i++){for(const c of g.state.cards)if(c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone))c.zone='discard';(g as unknown as {drawToHandLimit:(s:Session['state'],p:string,limit:number)=>boolean}).drawToHandLimit(g.state,'p1',3);expect(g.state.players[0]!.vp).toBe(i===0?5:2);}
 const s=structuredClone(g.state);s.abilityRuntime!.structuredPlayerFlagsByPlayer!['p1']!['shirou-meal.food.meat']=99;expect(validMealHistory(s)).toBe(false);
},15000);
it('uses actual Shakespeare unlock, explicit staged food choice and normal mana, current basic power bonus and real round-end top discard',()=>{
 let g=setup(true);openAction(g,1,'situation.turning_point');
 const sh=g.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 dispatch(g,'p1',{type:'activate_ability',cardInstanceId:sh.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 const asc=card(g,'ascension');expect(asc).toBeDefined();expect(asc.zone).toBe('skill');const forged=structuredClone(g.state);forged.cards.find(c=>c.instanceId===asc.instanceId)!.generatedBy='fake';expect(validMealHistory(forged)).toBe(false);
 const stage={type:'stage_attack_card' as const,cardInstanceId:asc.instanceId};
 expect(g.dispatchPlayerAction('p1',stage).ok).toBe(false);
 g.state.currentSituationCardId='situation.furious';collect(g);g.state.currentSituationCardId='situation.calm_before_storm';collect(g);g.state.currentSituationCardId='situation.perfect_flow';collect(g);
 g.state.players[0]!.mana=7;expect(g.dispatchPlayerAction('p1',stage).ok).toBe(false);g.state.players[0]!.mana=16;
 const colorFoods={ '\u529b\u91cf':'meat','\u8fc5\u6377':'vegetable','\u654f\u6377':'vegetable','\u9b54\u672f':'fish'} as const;
 const attack=g.state.cards.find(c=>c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone)&&g.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&(g.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.attributes as string[]).some(a=>a in colorFoods))!;
 expect(attack).toBeDefined();const face=g.state.abilityRuntime!.pack.cards[attack.definitionId]!.cardFace;const color=(face.attributes as string[]).find(x=>x in colorFoods)! as keyof typeof colorFoods;const kept=colorFoods[color];const paid=(['meat','vegetable','fish'] as const).find(f=>f!==kept)!;if(attack.zone==='deck'){attack.zone='hand';attack.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
 const before=g.state.players[0]!.mana;
 dispatch(g,'p1',stage);
 expect(g.getPlayerView('p1').pendingDecision?.candidates).toEqual(expect.arrayContaining(['meat','vegetable','fish','cancel']));
 expect(g.getPlayerView('p2').pendingDecision).toBeUndefined();g=restoreMatchSession(g.serializeSession(),auth);
 const d=g.getPlayerView('p1').pendingDecision!;expect(g.dispatchPlayerAction('p1',{type:'choose_target',decisionId:d.id,selectedIds:['bogus']}).ok).toBe(false);
 choose(g,'p1',[paid]);expect(foodCount(g.state,'p1',paid)).toBe(1);g=restoreMatchSession(g.serializeSession(),auth);
 dispatch(g,'p1',{type:'stage_attack_card',cardInstanceId:attack.instanceId});
 dispatch(g,'p1',{type:'confirm_staged_attack'});
 expect(foodCount(g.state,'p1',paid)).toBe(0);expect(foodCount(g.state,'p1',kept)).toBe(1);
 expect(g.state.players[0]!.mana).toBeLessThan(before);expect(g.state.abilityRuntime!.cardState[asc.instanceId]?.paidManaOnPlay).toBe(3);
 expect(calculateCardPower(g.state,attack.instanceId,0).value).toBe(Number(face.basePower)+1);
 const top=g.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck')!;expect(top).toBeDefined();
 g.state.round.activePhase='cleanup';delete g.state.modeState?.actionTurns;
 advanceAbilityPhase(g.state,'round_end',1);
 expect(g.state.cards.find(c=>c.instanceId===top.instanceId)?.zone).toBe('discard');
},15000);

it('real EMIYA Alter S2 explicit discard-pile shuffle does not consume the paid ordinary-shuffle protection or lose VP',()=>{
 const g=createMatchSession({...auth,seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,manualAiSteps:true,
 startingMasterIds:['master.shirou-meal','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
 startingServantIds:['servant.emiya-alt','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
 finishOpening(g);g.state.eventPlacements=[];g.state.currentSituationModifiers=[];
 Object.assign(g.state.modeState!,{currentSituationIsClimax:false,closedLocations:[],cardPlayForbids:[]});
 openAction(g,1,'situation.furious');collect(g);g.state.currentSituationCardId='situation.calm_before_storm';collect(g);g.state.currentSituationCardId='situation.perfect_flow';collect(g);menu(g,'meat,vegetable,fish');
 g.state.players[0]!.vp=5;g.state.players[0]!.mana=16;g.state.players[1]!.locationId='miyama_town';
 const selected=g.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck'&&g.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 expect(selected).toBeDefined();const attr=(g.state.abilityRuntime!.pack.cards[selected.definitionId]!.cardFace.attributes as string[])[0]!;
 selected.zone='discard';selected.visibility={scope:'owner_only',ownerPlayerId:'p1'};
 const source=g.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.emiya-alt.skill.sc-emiya-alt-2')!;
 dispatch(g,'p1',{type:'stage_attack_card',cardInstanceId:source.instanceId});
 const basic=g.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId!==source.instanceId&&a.faceDown===true);expect(basic).toBeDefined();dispatch(g,'p1',basic!);dispatch(g,'p1',{type:'confirm_staged_attack'});
 advanceAbilityPhase(g.state,'battle',1);g.state.round.prioritySeat=g.state.players[0]!.seat;
 dispatch(g,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-emiya-alt-2.recycle-discard'});
 choose(g,'p1',[attr==='\u654f\u6377'?'\u8fc5\u6377':attr]);choose(g,'p1',['p1']);
 expect(g.state.cards.find(c=>c.instanceId===selected.instanceId)?.zone).toBe('deck');expect(g.state.players[0]!.vp).toBe(5);
 expect(mealProtection(g.state,'p1')).toBe(true);expect(validMealHistory(g.state)).toBe(true);
},15000);

it('already-paid next-shuffle protection is consumed on the actual next ordinary recycle even if Gluttony is no longer active',()=>{
 const g=setup();openAction(g,1,'situation.furious');collect(g);g.state.currentSituationCardId='situation.calm_before_storm';collect(g);g.state.currentSituationCardId='situation.perfect_flow';collect(g);menu(g,'meat,vegetable,fish');
 // Bounded source-lifecycle boundary: the physical innate card remains identifiable but no longer active.
 card(g,'s2').zone='removed_from_game';g.state.players[0]!.vp=5;g.state.round.activePhase='preparation';
 for(const c of g.state.cards)if(c.ownerPlayerId==='p1'&&['hand','deck'].includes(c.zone))c.zone='discard';
 (g as unknown as {drawToHandLimit:(s:Session['state'],p:string,limit:number)=>boolean}).drawToHandLimit(g.state,'p1',3);
 expect(g.state.players[0]!.vp).toBe(5);expect(mealProtection(g.state,'p1')).toBe(false);expect(validMealHistory(g.state)).toBe(true);
},15000);

it('actual AI continues paid meal ascension without removing the human cancel choice',()=>{
 const g=setup(true,true);openAction(g,1,'situation.furious');
 const sh=g.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 dispatch(g,'p1',{type:'activate_ability',cardInstanceId:sh.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 collect(g);
 const asc=card(g,'ascension'),stage={type:'stage_attack_card' as const,cardInstanceId:asc.instanceId};
 dispatch(g,'p1',stage);
 const view=g.getPlayerView('p1'),legal=view.legalActions.find(a=>a.type==='choose_target')!;
 expect(view.pendingDecision?.abilityId).toBe('shirou-meal-food-payment');
 expect(legal.candidates).toEqual(['meat','cancel']);
 choose(g,'p1',['cancel']);
 expect(g.getPlayerView('p1').stagedAttacks??[]).toEqual([]);
 expect(foodCount(g.state,'p1','meat')).toBe(1);
 dispatch(g,'p1',stage);
 const live=g.getPlayerView('p1'),offer=live.legalActions.find(a=>a.type==='choose_target')!;
 expect(automationTargetCandidates(live,offer,'p1')).toEqual(['meat']);
 const before=g.state.players[0]!.mana;
 expect(g.stepAiOnce()).toMatchObject({acted:true,playerId:'p1',actionType:'choose_target'});
 expect(g.getPlayerView('p1').stagedAttacks?.[0]?.cards.some(c=>c.cardInstanceId===asc.instanceId)).toBe(true);
 expect(foodCount(g.state,'p1','meat')).toBe(1);
 const second=g.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.cardInstanceId!==asc.instanceId&&a.faceDown===true);
 expect(second).toBeDefined();dispatch(g,'p1',second!);
 dispatch(g,'p1',{type:'confirm_staged_attack'});
 expect(foodCount(g.state,'p1','meat')).toBe(0);
 expect(g.state.players[0]!.mana).toBe(before-3);
 expect(g.state.abilityRuntime!.cardState[asc.instanceId]?.paidManaOnPlay).toBe(3);
},15000);
