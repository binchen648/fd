import {expect,it} from 'vitest';
import {createPostOpeningSession,humans,dispatch,playPair,activate,choose,finishOpening} from '../acceptance/seven-roster-test-helpers';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {commitVictoryPoints} from '../../src/core/victory-point-transaction';
import {settleReconRewardsAtPowerSettlement,applyOccupiedLocationRewards,applyBattleScoring} from '../../src/core/scoring-resolver';
import {tohnoForm,tohnoRights,tohnoInvasion,validTohnoHistory} from '../../src/ability/shiki-tohno-native';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {createMatchSession,restoreMatchSession} from '../../src/match-session';
import {getMasterSaintQuartz} from '../../src/core/saint-quartz';
import {projectCurrentPlayerPowerBreakdowns,resolveBattlefield} from '../../src/core/combat-resolver';
function fixture(){
 const m=createPostOpeningSession({seed:20270102,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
 startingMasterIds:['master.shiki-tohno','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
 startingServantIds:['servant.shakespeare','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 const s=m.state,actor='p1',p=s.players.find(x=>x.id===actor)!;
 const invasion=s.cards.find(c=>c.definitionId==='master.shiki-tohno.skill.invasion')!;
 expect(tohnoInvasion(s,actor,invasion)).toBe(true);expect(invasion.zone).toBe('skill');
 s.eventPlacements=[];s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[]});
 return {m,s,actor,p,invasion};
}
it('ordinary adopted recon rewards count actual Control Rights; first crossing selects Demon exactly once',()=>{
 const {m,s,actor,p}=fixture();expect(getMasterSaintQuartz('master.shiki-tohno')).toBe(4);p.vp=0;
 for(const q of s.players)q.locationId=q.id===actor?'recon':'miyama_town';
 for(let round=1;round<=7;round++){s.round={roundNumber:round,activePhase:'battle',prioritySeat:1};settleReconRewardsAtPowerSettlement(s);}
 expect(p.vp).toBe(14);expect(tohnoRights(s,actor)).toBe(14);expect(tohnoForm(s,actor)).toBe('demon');
 expect(s.cards.find(c=>c.definitionId==='master.shiki-tohno.skill.demon')?.zone).toBe('skill');
 commitVictoryPoints(s,{playerId:actor,after:3,semantic:'cost'});
 commitVictoryPoints(s,{playerId:actor,after:20,semantic:'ability'});
 expect(tohnoForm(s,actor)).toBe('demon');expect(tohnoRights(s,actor)).toBe(14);
 expect(validTohnoHistory(s)).toBe(true);
 expect(validTohnoHistory(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession()))).state)).toBe(true);
 const bad=structuredClone(s);bad.abilityRuntime!.events=bad.abilityRuntime!.events.filter(e=>!(e.type==='recon_reward_scored'&&e.playerId===actor));
 expect(validTohnoHistory(bad)).toBe(false);
},20000);
it('an actual non-qualifying threshold crossing yields Serpent and never earns more rights',()=>{
 const {m,s,p,actor,invasion}=fixture();p.vp=12;
 commitVictoryPoints(s,{playerId:actor,after:13,semantic:'ability',sourceCardId:p.id+'-master.shiki-tohno.command-spell',abilityId:'command-spell.victory-vp'});
 expect(tohnoRights(s,actor)).toBe(0);expect(tohnoForm(s,actor)).toBe('serpent');
 p.locationId='recon';s.round.activePhase='battle';settleReconRewardsAtPowerSettlement(s);
 expect(tohnoRights(s,actor)).toBe(0);expect(getEffectiveCardAttributes(s,invasion.instanceId)).toContain('\u9b54\u672f');
 expect(validTohnoHistory(s)).toBe(true);
},20000);
it('speculative occupied-location scoring leaves original runtime and physical form untouched until adoption',()=>{
 const {s,p,actor}=fixture();p.locationId='recon';p.vp=12;
 const result=applyOccupiedLocationRewards(s);
 expect(s.players.find(q=>q.id===actor)?.vp).toBe(12);expect(tohnoForm(s,actor)).toBeUndefined();
 expect(result.nextState.players.find(q=>q.id===actor)?.vp).toBeGreaterThanOrEqual(13);
 expect(tohnoForm(result.nextState,actor)).toBe('serpent');
 expect(result.nextState.cards.find(c=>c.definitionId==='master.shiki-tohno.skill.serpent')?.zone).toBe('skill');
 expect(s.cards.find(c=>c.definitionId==='master.shiki-tohno.skill.serpent')?.zone).toBe('outside_game');
},20000);

it.each(['original','empty','demon','serpent'] as const)('native Invasion is an actual required additional play with correct real VP and mana cost (%s)',form=>{
 const {m,s,p,actor,invasion}=fixture();
 if(form==='demon'){p.vp=0;for(const q of s.players)q.locationId=q.id===actor?'recon':'miyama_town';for(let round=1;round<=7;round++){s.round={roundNumber:round,activePhase:'battle',prioritySeat:1};settleReconRewardsAtPowerSettlement(s);}}
 else if(form==='serpent'){p.vp=12;commitVictoryPoints(s,{playerId:actor,after:13,semantic:'ability'});}
 else p.vp=form==='empty'?0:2;
 p.locationId='miyama_town';p.mana=form==='serpent'?4:12;
 for(const q of s.players.filter(q=>q.id!==actor))q.locationId='recon';
 advanceAbilityPhase(s,'action',s.round.roundNumber);s.round.startingSeat=1;s.round.prioritySeat=1;initializeActionTurns(s);
 dispatch(m,actor,{type:'skip_normal_move'});
 const basic=s.cards.filter(c=>c.ownerPlayerId===actor&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost===0).slice(0,2);
 expect(basic).toHaveLength(2);for(const c of basic){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:actor};}
 expect(m.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:invasion.instanceId}).ok).toBe(false);
 for(const c of basic)dispatch(m,actor,{type:'stage_attack_card',cardInstanceId:c.instanceId});
 const vp=s.players.find(q=>q.id===actor)!.vp,mana=s.players.find(q=>q.id===actor)!.mana;
 if(form==='empty'){
   expect(m.dispatchPlayerAction(actor,{type:'stage_attack_card',cardInstanceId:invasion.instanceId}).ok).toBe(false);
   expect(s.players.find(q=>q.id===actor)!.vp).toBe(vp);expect(s.players.find(q=>q.id===actor)!.mana).toBe(mana);return;
 }
 dispatch(m,actor,{type:'stage_attack_card',cardInstanceId:invasion.instanceId});
 dispatch(m,actor,{type:'confirm_staged_attack'});
 expect(s.cards.find(c=>c.instanceId===invasion.instanceId)?.zone).toBe('attack_area');
 expect(s.players.find(q=>q.id===actor)!.vp).toBe(vp-(form==='demon'?0:1));
 expect(s.players.find(q=>q.id===actor)!.mana).toBe(mana-1);
},20000);

function readyCommunion(demon=false,darkBasic=false){
 const f=fixture(),{m,s,p,actor,invasion}=f;
 if(demon){
   p.vp=0;for(const q of s.players)q.locationId=q.id===actor?'recon':'miyama_town';
   for(let round=1;round<=7;round++){s.round={roundNumber:round,activePhase:'battle',prioritySeat:1};settleReconRewardsAtPowerSettlement(s);}
   expect(tohnoForm(s,actor)).toBe('demon');
 }else p.vp=5;
 p.mana=12;p.locationId='miyama_town';
 for(const q of s.players.filter(q=>q.id!==actor))q.locationId=q.id==='p2'?'miyama_town':'recon';
 advanceAbilityPhase(s,'action',s.round.roundNumber);s.round.startingSeat=1;s.round.prioritySeat=1;initializeActionTurns(s);
 dispatch(m,actor,{type:'skip_normal_move'});
 const basic=s.cards.filter(c=>c.ownerPlayerId===actor&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost===0).slice(0,2);
 for(const [i,c] of basic.entries()){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:actor};dispatch(m,actor,{type:'stage_attack_card',cardInstanceId:c.instanceId,...(darkBasic&&i===0?{faceDown:true}:{})});}
 dispatch(m,actor,{type:'stage_attack_card',cardInstanceId:invasion.instanceId});
 dispatch(m,actor,{type:'confirm_staged_attack'});
 advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=1;
 return f;
}
it('real Communion selects an actual opponent and randomly reveals at most three original discard cards',()=>{
 const {m,s,actor,invasion}=readyCommunion();
 const pool=s.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='deck').slice(0,5);
 expect(pool.length).toBeGreaterThan(3);
 for(const c of pool){c.zone='discard';c.visibility={scope:'public'};}
 activate(m,actor,invasion.instanceId,'shiki-tohno.communion');
 expect(m.getPlayerView(actor).pendingDecision!.candidates).toEqual(['p2']);
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
 expect(restored.getPlayerView(actor).pendingDecision!.candidates).toEqual(['p2']);
 choose(m,actor,['p2']);
 const sample=s.abilityRuntime!.events.find(e=>e.type==='tohno_communion_sample')!;
 expect(sample.revealedCards).toHaveLength(3);
 expect(new Set(sample.revealedCards!.map(c=>c.instanceId)).size).toBe(3);
 expect(sample.revealedCards!.every(c=>pool.some(p=>p.instanceId===c.instanceId))).toBe(true);
 expect(pool.every(c=>s.cards.find(p=>p.instanceId===c.instanceId)?.zone==='discard')).toBe(true);
},20000);

it.each(['hand','attack_area','decline'] as const)('Communion physically exchanges a basic attack without formal play (%s)',zone=>{
 const {m,s,actor,invasion}=readyCommunion();
 const pool=s.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='deck'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
 expect(pool).toHaveLength(2);
 for(const c of pool){c.zone='discard';c.visibility={scope:'public'};}
 const own=zone==='hand'?s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='deck'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!:
  s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='attack_area'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 expect(own).toBeDefined();if(zone==='hand'){own.zone='hand';own.visibility={scope:'owner_only',ownerPlayerId:actor};}
 const ownId=own.instanceId,inId=pool[0]!.instanceId;
 activate(m,actor,invasion.instanceId,'shiki-tohno.communion');choose(m,actor,['p2']);
 expect(m.getPlayerView(actor).pendingDecision!.candidates).toContain(inId);
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
 expect(restored.getPlayerView(actor).pendingDecision!.candidates).toContain(inId);
 if(zone==='decline'){choose(m,actor,[]);expect(s.cards.find(c=>c.instanceId===inId)?.ownerPlayerId).toBe('p2');return;}
 const active=s.abilityRuntime!.cardState[ownId]?.active;
 choose(m,actor,[inId]);expect(m.getPlayerView(actor).pendingDecision!.candidates).toContain(ownId);
 choose(m,actor,[ownId]);
 expect(s.cards.find(c=>c.instanceId===ownId)).toMatchObject({ownerPlayerId:'p2',controllerPlayerId:'p2',zone:'discard'});
 expect(s.cards.find(c=>c.instanceId===inId)).toMatchObject({ownerPlayerId:actor,controllerPlayerId:actor,zone});
 expect(s.abilityRuntime!.attackPlayFacts?.some(x=>x.instanceId===inId)).not.toBe(true);
 if(zone==='attack_area')expect(s.abilityRuntime!.cardState[inId]?.active).toBe(active);
 expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())))).not.toThrow();
 const bad=structuredClone(s);
 bad.abilityRuntime!.events=bad.abilityRuntime!.events.filter(e=>e.type!=='tohno_communion_finished');
 expect(validTohnoHistory(bad)).toBe(false);
},20000);

it.each([true,false])('Demon Communion steals only from a strictly richer opponent on actual reveal, even when declining exchange (%s)',richer=>{
 const {m,s,actor,invasion}=readyCommunion(true);
 const p=s.players.find(q=>q.id===actor)!,opp=s.players.find(q=>q.id==='p2')!;
 opp.vp=p.vp+(richer?5:0);
 const ownBefore=p.vp,opBefore=opp.vp,rights=tohnoRights(s,actor);
 const pool=s.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='deck'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack').slice(0,2);
 for(const c of pool){c.zone='discard';c.visibility={scope:'public'};}
 activate(m,actor,invasion.instanceId,'shiki-tohno.communion');choose(m,actor,['p2']);
 expect(s.players.find(q=>q.id===actor)?.vp).toBe(ownBefore+(richer?2:0));expect(s.players.find(q=>q.id==='p2')?.vp).toBe(opBefore-(richer?2:0));
 expect(tohnoRights(s,actor)).toBe(rights);
 const sample=s.abilityRuntime!.events.find(e=>e.type==='tohno_communion_sample')!;
 const payments=s.abilityRuntime!.events.filter(e=>e.resultId===sample.resultId&&e.abilityId==='shiki-tohno.spirit-of-vengeance');
 expect(payments.map(e=>e.delta)).toEqual(richer?[-2,2]:[]);
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
 expect(restored.getPlayerView(actor).pendingDecision!.candidates).toEqual(m.getPlayerView(actor).pendingDecision!.candidates);
 choose(m,actor,[]);
 expect(s.players.find(q=>q.id===actor)?.vp).toBe(ownBefore+(richer?2:0));expect(s.players.find(q=>q.id==='p2')?.vp).toBe(opBefore-(richer?2:0));
},20000);

it('genuine Shakespeare ascension awards Control Rights next logical round and then permanently fixes total power at zero',()=>{
 const {m,s,actor,p}=fixture();p.vp=0;p.locationId='recon';s.round.activePhase='battle';
 for(const q of s.players.filter(q=>q.id!==actor))q.locationId='miyama_town';
 settleReconRewardsAtPowerSettlement(s);
 const rights=tohnoRights(s,actor);expect(rights).toBe(2);
 p.locationId='miyama_town';p.mana=16;
 advanceAbilityPhase(s,'action',s.round.roundNumber);s.round.startingSeat=1;s.round.prioritySeat=1;initializeActionTurns(s);
 dispatch(m,actor,{type:'skip_normal_move'});
 const source=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 activate(m,actor,source.instanceId,'sc-shakespeare-2.role-reversal');
 const before=s.players.find(q=>q.id===actor)!.vp;
 expect(s.abilityRuntime!.events.filter(e=>e.type==='tohno_regret_scheduled')).toHaveLength(1);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='tohno_regret_settled')).toHaveLength(0);
 const next=s.round.roundNumber+1;
 advanceAbilityPhase(s,'round_start',next);
 expect(s.players.find(q=>q.id===actor)!.vp).toBe(before+rights);expect(tohnoRights(s,actor)).toBe(rights);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='tohno_regret_settled')).toHaveLength(1);
 advanceAbilityPhase(s,'round_start',next);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='tohno_regret_settled')).toHaveLength(1);
 const actorNow=s.players.find(q=>q.id===actor)!;actorNow.locationId='miyama_town';actorNow.mana=16;
 advanceAbilityPhase(s,'action',next);s.round.startingSeat=1;s.round.prioritySeat=1;initializeActionTurns(s);
 dispatch(m,actor,{type:'skip_normal_move'});
 const attacks=s.cards.filter(c=>c.ownerPlayerId===actor&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]!.cardFace.cost===0).slice(0,2);
 expect(attacks).toHaveLength(2);
 for(const c of attacks){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:actor};dispatch(m,actor,{type:'stage_attack_card',cardInstanceId:c.instanceId});}
 dispatch(m,actor,{type:'confirm_staged_attack'});advanceAbilityPhase(s,'battle',next);
 const power=projectCurrentPlayerPowerBreakdowns(s,[actor])[actor]!;
 expect(power.basePower).toBeGreaterThan(0);expect(power.effectivePower).toBe(0);
 expect(power.modifiers.some(row=>row.label==='\u5f97\u4e0d\u507f\u5931')).toBe(true);
 expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())))).not.toThrow();
 const bad=structuredClone(s);
 bad.abilityRuntime!.events=bad.abilityRuntime!.events.filter(e=>e.type!=='tohno_regret_settled');
 bad.abilityRuntime!.processedEvents=bad.abilityRuntime!.processedEvents.filter(key=>!key.startsWith('tohno-regret:')||!key.includes('tohno_regret_settled'));
 expect(validTohnoHistory(bad)).toBe(false);
},20000);

it('Demon real reveal respects the zero VP floor, and does not open or steal without a discard',()=>{
 const {m,s,actor,invasion}=readyCommunion(true);
 commitVictoryPoints(s,{playerId:actor,after:0,semantic:'cost'});
 const target=s.players.find(q=>q.id==='p2')!;target.vp=1;
 const before=s.abilityRuntime!.events.length;
 expect(s.cards.some(c=>c.ownerPlayerId==='p2'&&c.zone==='discard')).toBe(false);
 expect(m.dispatchPlayerAction(actor,{type:'activate_ability',cardInstanceId:invasion.instanceId,abilityId:'shiki-tohno.communion'}).ok).toBe(false);
 expect(s.abilityRuntime!.events.length).toBe(before);
 const c=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='deck'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 c.zone='discard';c.visibility={scope:'public'};
 activate(m,actor,invasion.instanceId,'shiki-tohno.communion');choose(m,actor,['p2']);
 expect(s.players.find(q=>q.id===actor)?.vp).toBe(1);expect(s.players.find(q=>q.id==='p2')?.vp).toBe(0);
 expect(validTohnoHistory(s)).toBe(true);
},20000);

it('real battle resolution counts the actual normal public event reward pool, never a second owner skill award',()=>{
 const {s,actor}=readyCommunion();
 s.eventPlacements=[{eventCardId:'event.moon_holy_grail.last_laugh',locationId:'miyama_town',ruleInstanceId:'event-rule:1',
   visibility:{scope:'public'},battleModifiers:[],victoryPoints:4}];
 const old=s.players.find(q=>q.id===actor)!.vp;
 const resolved=resolveBattlefield(s,{battlefieldId:'miyama_town'}).nextState;
 const result=resolved.battleResults[resolved.battleResults.length-1]!;
 expect(result.winnerPlayerIds).toContain(actor);
 expect(result.eventVpPool).toBe(4);
 const scored=applyBattleScoring(resolved).nextState;
 expect(scored.players.find(q=>q.id===actor)!.vp-old).toBeGreaterThanOrEqual(4);
 expect(tohnoRights(scored,actor)).toBe(scored.players.find(q=>q.id===actor)!.vp-old);
 const rights=tohnoRights(scored,actor);
 commitVictoryPoints(scored,{playerId:actor,after:scored.players.find(q=>q.id===actor)!.vp+4,semantic:'ability',
   sourceCardId:actor+'-master.shiki-tohno.command-spell',abilityId:'command-spell.victory-vp'});
 expect(tohnoRights(scored,actor)).toBe(rights);
 expect(validTohnoHistory(scored)).toBe(true);
},20000);

it('Ivan Beast Form halves a real same-battlefield win before Tohno records exact Control Rights',()=>{
 const m=createMatchSession({seed:20270102,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
   startingMasterIds:['master.shiki-tohno','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
   startingServantIds:['servant.shakespeare','servant.ivan','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe','servant.kintoki']});
 finishOpening(m);
 const s=m.state,actor='p1',p=s.players.find(q=>q.id===actor)!;
 p.vp=0;p.mana=12;
 for(const q of s.players)q.locationId=q.id===actor||q.id==='p2'?'miyama_town':'magic_workshop';
 s.eventPlacements=[{eventCardId:'event.moon_holy_grail.inspiration',locationId:'miyama_town',ruleInstanceId:'event-rule:1',
   visibility:{scope:'public'},battleModifiers:[],victoryPoints:3}];
 s.currentSituationModifiers=[];s.currentSituationCardId='situation.turning_point';delete s.currentSituationColorToken;
 Object.assign(s.modeState!,{closedLocations:[],cardPlayForbids:[]});
 advanceAbilityPhase(s,'action',1);s.round.startingSeat=1;s.round.prioritySeat=1;initializeActionTurns(s);
 dispatch(m,actor,{type:'skip_normal_move'});
 const attack=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&
   Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower)>0)!;
 expect(attack).toBeDefined();playPair(m,actor,attack.instanceId);
 expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===attack.instanceId&&f.playerId===actor)).toBe(true);
 advanceAbilityPhase(s,'battle',1);s.round.prioritySeat=1;
 const beast=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId==='servant.ivan.skill.sc-ivan-2')!;
 expect(beast.visibility.scope).not.toBe('public');
 const resolved=resolveBattlefield(s,{battlefieldId:'miyama_town'}).nextState;
 const result=resolved.battleResults[resolved.battleResults.length-1]!;
 expect(result.winnerPlayerIds).toEqual([actor]);expect(result.eventVpPool).toBe(3);expect(result.competitionVpPool).toBe(2);
 const scored=applyBattleScoring(resolved).nextState;
 expect(scored.cards.find(c=>c.instanceId===beast.instanceId)?.visibility.scope).toBe('public');
 expect(scored.players.find(q=>q.id===actor)?.vp).toBe(3);
 expect(tohnoRights(scored,actor)).toBe(3);expect(validTohnoHistory(scored)).toBe(true);
},20000);
it('Control Rights are public exact tokens for the controller, opponent, and spectator',()=>{
 const {m,s,p,actor}=fixture();p.vp=0;for(const q of s.players)q.locationId=q.id===actor?'recon':'miyama_town';
 s.round.activePhase='battle';settleReconRewardsAtPowerSettlement(s);
 for(const viewer of [actor,'p2','spectator:tohno']){
   const projected=m.projectToClientState(viewer).view.players.find(q=>q.id===actor)!;
   expect(projected.tokens?.find(t=>t.id==='tohno.control-rights')).toMatchObject({labelZh:'\u652f\u914d\u6743',stacks:2,visibility:'public'});
 }
},20000);
it('Communion publishes only actual sampled physical cards and a redacted exchange fact to all three audiences',()=>{
 const {m,s,actor,invasion}=readyCommunion();
 const pool=s.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone==='deck').slice(0,5);
 for(const c of pool){c.zone='discard';c.visibility={scope:'public'};}
 const own=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='deck'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 own.zone='hand';own.visibility={scope:'owner_only',ownerPlayerId:actor};
 const viewers=[actor,'p2','spectator:tohno'],baselines=viewers.map(v=>m.projectToClientState(v).logs.length);
 activate(m,actor,invasion.instanceId,'shiki-tohno.communion');const result=choose(m,actor,['p2']);
 const sample=s.abilityRuntime!.events.find(e=>e.type==='tohno_communion_sample')!;
 expect(sample.revealedCards).toHaveLength(3);
 expect(result.events.find(e=>e.type==='tohno_communion_sample')?.details?.pool).toBeUndefined();
 const inId=m.getPlayerView(actor).pendingDecision!.candidates[0]!;
 choose(m,actor,[inId]);const done=choose(m,actor,[own.instanceId]);
 const event=done.events.find(e=>e.type==='tohno_communion_finished')!;
 expect(event?.details).toMatchObject({exchanged:'true'});expect(event.details?.outgoing).toBeUndefined();
 const actual=s.abilityRuntime!.events.find(e=>e.type==='tohno_communion_finished')!;
 expect(actual.details?.outgoing).toBe(own.instanceId);expect(JSON.parse(sample.details!.pool!)).toHaveLength(5);
 expect(validTohnoHistory(s)).toBe(true);
 expect(()=>restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())))).not.toThrow();
 for(let i=0;i<viewers.length;i++){
   const logs=m.projectToClientState(viewers[i]!).logs.slice(baselines[i]);
   const events=logs.flatMap(l=>Array.isArray(l.payload?.events)?l.payload.events:[]);
   const publicSample=events.find(e=>e.type==='tohno_communion_sample');
   expect(publicSample?.revealedCards).toEqual(sample.revealedCards);expect(publicSample?.details?.pool).toBeUndefined();
   const exchange=events.find(e=>e.type==='tohno_communion_finished');
   expect(exchange?.details?.exchanged).toBe('true');expect(exchange?.details?.outgoing).toBeUndefined();
   if(viewers[i]!==actor){
      expect(logs.some(l=>JSON.stringify(l.payload?.command??{}).includes(own.instanceId))).toBe(false);
   }
 }
},20000);

it('real dark basic exchange keeps the incoming physical card dark, and rejects forged historical orientation',()=>{
 const {m,s,actor,invasion}=readyCommunion(false,true);
 const outgoing=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='attack_area'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.cardState[c.instanceId]?.faceDown)!;
 expect(outgoing).toBeDefined();
 const incoming=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='deck'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 incoming.zone='discard';incoming.visibility={scope:'public'};
 activate(m,actor,invasion.instanceId,'shiki-tohno.communion');choose(m,actor,['p2']);choose(m,actor,[incoming.instanceId]);choose(m,actor,[outgoing.instanceId]);
 const physical=s.cards.find(c=>c.instanceId===incoming.instanceId)!;
 expect(physical).toMatchObject({zone:'attack_area',ownerPlayerId:actor,visibility:{scope:'owner_only',ownerPlayerId:actor}});
 expect(s.abilityRuntime!.cardState[physical.instanceId]).toMatchObject({active:false,faceDown:true});
 const receipt=s.abilityRuntime!.events.find(e=>e.type==='tohno_communion_finished')!;
 expect(receipt.details?.priorOrientation).toBe('dark');
 expect(validTohnoHistory(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession()))).state)).toBe(true);
 for(const value of [undefined,'face_up','invalid']){
   const bad=structuredClone(s),row=bad.abilityRuntime!.events.find(e=>e.type==='tohno_communion_finished')!;
   const old='tohno-communion:'+JSON.stringify(row);
   if(value===undefined)delete row.details!.priorOrientation;else row.details!.priorOrientation=value;
   bad.abilityRuntime!.processedEvents=bad.abilityRuntime!.processedEvents.map(k=>k===old?'tohno-communion:'+JSON.stringify(row):k);
   expect(validTohnoHistory(bad)).toBe(false);
 }
},20000);
