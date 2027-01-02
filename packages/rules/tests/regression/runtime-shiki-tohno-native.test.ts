import {expect,it} from 'vitest';
import {createPostOpeningSession,humans,dispatch,playPair,activate,choose} from '../acceptance/seven-roster-test-helpers';
import {advanceAbilityPhase,initializeActionTurns} from '../../src/ability/interpreter';
import {commitVictoryPoints} from '../../src/core/victory-point-transaction';
import {settleReconRewardsAtPowerSettlement,applyOccupiedLocationRewards} from '../../src/core/scoring-resolver';
import {tohnoForm,tohnoRights,tohnoInvasion,validTohnoHistory} from '../../src/ability/shiki-tohno-native';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {restoreMatchSession} from '../../src/match-session';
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
 const {m,s,actor,p}=fixture();p.vp=0;
 for(const q of s.players)q.locationId=q.id===actor?'recon':'miyama_town';
 for(let round=1;round<=7;round++){s.round={roundNumber:round,activePhase:'battle',prioritySeat:1};settleReconRewardsAtPowerSettlement(s);}
 expect(p.vp).toBe(14);expect(tohnoRights(s,actor)).toBe(14);expect(tohnoForm(s,actor)).toBe('demon');
 expect(s.cards.find(c=>c.definitionId==='master.shiki-tohno.skill.demon')?.zone).toBe('skill');
 commitVictoryPoints(s,{playerId:actor,after:3,semantic:'cost'});
 commitVictoryPoints(s,{playerId:actor,after:20,semantic:'ability'});
 expect(tohnoForm(s,actor)).toBe('demon');expect(tohnoRights(s,actor)).toBe(14);
 expect(validTohnoHistory(s)).toBe(true);
 expect(validTohnoHistory(restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession()))).state)).toBe(true);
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

function readyCommunion(){
 const f=fixture(),{m,s,p,actor,invasion}=f;p.vp=5;p.mana=12;p.locationId='miyama_town';
 for(const q of s.players.filter(q=>q.id!==actor))q.locationId=q.id==='p2'?'miyama_town':'recon';
 advanceAbilityPhase(s,'action',s.round.roundNumber);s.round.startingSeat=1;s.round.prioritySeat=1;initializeActionTurns(s);
 dispatch(m,actor,{type:'skip_normal_move'});
 const basic=s.cards.filter(c=>c.ownerPlayerId===actor&&['hand','deck'].includes(c.zone)&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost===0).slice(0,2);
 for(const c of basic){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:actor};dispatch(m,actor,{type:'stage_attack_card',cardInstanceId:c.instanceId});}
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
},20000);
