import {validOrdinaryDrawCallbackState} from '../../src/ability/ordinary-draw-callback-contract';
import {expect,it} from 'vitest';
import {createPostOpeningSession} from '../acceptance/seven-roster-test-helpers';
import {advanceAbilityPhase,initializeActionTurns,cardManaCost,calculateCardPower} from '../../src/ability/interpreter';
import {restoreMatchSession} from '../../src/match-session';
import {ARCUEID_FANTASY,ARCUEID_BLOOD,ARCUEID_MOON,ARCUEID_DECLARE,ARCUEID_RESPONSE} from '../../src/ability/arcueid-contract';
import {ARCUEID_DECLARED,ARCUEID_CLOSED,ARCUEID_DRAWN,ARCUEID_FINISHED,validArcueidHistory} from '../../src/ability/arcueid-abilities';
import type {AbilityCommand} from '../../src/ability/types';

function room(){
 return createPostOpeningSession({seed:20270102,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7'],
 startingMasterIds:['master.arcueid','master.kiritsugu','master.sieg','master.maiya','master.gatou','master.irisviel','master.amakusa'],
 startingServantIds:['servant.shakespeare','servant.billy','servant.medusa','servant.tomoe','servant.gilles','servant.brynhildr','servant.astolfo']});
}
type Room=ReturnType<typeof room>;
function send(m:Room,id:string,cmd:AbilityCommand){const a=m.dispatchPlayerAction(id,cmd);expect(a.ok,JSON.stringify(a.rejection)).toBe(true);return a;}
function phaseIn(m:Room,phase:'action'|'advance'|'battle'){
 const s=m.state;for(const p of s.players){p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':'recon';p.mana=12;}
 s.eventPlacements=[];s.currentSituationModifiers=[];advanceAbilityPhase(s,phase,s.round.roundNumber);s.round.prioritySeat=1;
 if(phase==='action')initializeActionTurns(s);
}
it('opening stock is a unique native physical card, action declaration spends its game use but does not close or draw',()=>{
 let m=room(),s=m.state;
 const fantasy=s.cards.filter(c=>c.definitionId===ARCUEID_FANTASY);
 expect(fantasy).toHaveLength(1);expect(fantasy[0]).toMatchObject({instanceId:'p1-'+ARCUEID_FANTASY,zone:'skill'});
 expect(s.cards.find(c=>c.definitionId===ARCUEID_BLOOD)?.zone).toBe('outside_game');
 expect(validArcueidHistory(s)).toBe(true);
 phaseIn(m,'action');send(m,'p1',{type:'skip_normal_move'});
 const before=s.abilityRuntime!.events.filter(e=>e.type==='visual_deck_draw_committed').length;
 send(m,'p1',{type:'activate_ability',cardInstanceId:fantasy[0]!.instanceId,abilityId:ARCUEID_DECLARE});
 expect(s.abilityRuntime!.events.filter(e=>e.type===ARCUEID_DECLARED)).toHaveLength(1);
 expect(s.abilityRuntime!.events.filter(e=>e.type===ARCUEID_CLOSED)).toHaveLength(0);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='visual_deck_draw_committed')).toHaveLength(before);
 expect(m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:fantasy[0]!.instanceId,abilityId:ARCUEID_DECLARE}).ok).toBe(false);
 m=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));expect(validArcueidHistory(m.state)).toBe(true);
},20000);
it('battle closes and draws actual recipient cards until first Basic joins, not a paid play',()=>{
 const m=room(),s=m.state;phaseIn(m,'action');send(m,'p1',{type:'skip_normal_move'});
 const f=s.cards.find(c=>c.definitionId===ARCUEID_FANTASY)!;
 send(m,'p1',{type:'activate_ability',cardInstanceId:f.instanceId,abilityId:ARCUEID_DECLARE});
 s.round.prioritySeat=2;send(m,'p2',{type:'skip_normal_move'});
 // Bounded fixture: put two actual physical printed basics into the combatant hand before ordinary play.
 const basics=s.cards.filter(c=>c.ownerPlayerId==='p2'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'&&['hand','deck'].includes(c.zone));
 expect(basics.length).toBeGreaterThanOrEqual(3);
 const [target,other,drawn]=basics;for(const c of [target!,other!]){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p2'};}
 for(const c of [target!,other!])send(m,'p2',{type:'stage_attack_card',cardInstanceId:c.instanceId});
 send(m,'p2',{type:'confirm_staged_attack'});
 const nonBasic=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.zone==='deck'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType!=='basic_attack');
 expect(nonBasic).toBeDefined();drawn!.zone='deck';drawn!.visibility={scope:'owner_only',ownerPlayerId:'p2'};
 s.cards.splice(s.cards.indexOf(nonBasic!),1);s.cards.splice(s.cards.indexOf(drawn!),1);s.cards.unshift(nonBasic!,drawn!);
 advanceAbilityPhase(s,'battle',s.round.roundNumber);s.round.prioritySeat=1;
 const mana=s.players.find(p=>p.id==='p2')!.mana,before=s.abilityRuntime!.attackPlayFacts?.length??0;
 send(m,'p1',{type:'activate_ability',cardInstanceId:f.instanceId,abilityId:ARCUEID_RESPONSE});
 const d=s.abilityRuntime!.pendingDecision!;expect(d.candidates).toContain(target!.instanceId);
 send(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[target!.instanceId]});
 expect(s.abilityRuntime!.cardState[target!.instanceId]?.active).toBe(false);
 expect(s.cards.find(c=>c.instanceId===nonBasic!.instanceId)?.zone).toBe('hand');
 expect(s.cards.find(c=>c.instanceId===drawn!.instanceId)?.zone).toBe('attack_area');
 expect(s.abilityRuntime!.cardState[drawn!.instanceId]).toMatchObject({active:true,faceDown:false});
 expect(s.abilityRuntime!.attackPlayFacts?.length??0).toBe(before);
 expect(s.players.find(p=>p.id==='p2')!.mana).toBe(mana);
 expect(s.abilityRuntime!.events.filter(e=>e.type===ARCUEID_DRAWN).map(e=>e.details?.outcome)).toEqual(['retained','joined']);
 expect(s.abilityRuntime!.events.filter(e=>e.type===ARCUEID_FINISHED)).toHaveLength(1);
 expect(validOrdinaryDrawCallbackState(s),JSON.stringify(s.abilityRuntime!.events.filter(e=>e.details?.operation==='arcueid_fantasy_draw'||e.type.includes('arcueid_fantasy')))).toBe(true);
 const restored=restoreMatchSession(JSON.parse(JSON.stringify(m.serializeSession())));
 expect(validArcueidHistory(restored.state)).toBe(true);
 expect(validArcueidHistory(s)).toBe(true);
},30000);
it('Moon Princess takes the same stock, blocks Fantasy, and increases Basic cost and power once',()=>{
 const m=room(),s=m.state;phaseIn(m,'advance');
 const basic=s.cards.find(c=>c.ownerPlayerId==='p1'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
 const cost=cardManaCost(s,basic.instanceId),power=calculateCardPower(s,basic.instanceId,0).value;
 send(m,'p1',{type:'activate_ability',cardInstanceId:'p1-'+ARCUEID_MOON,abilityId:'arcueid.moon'});
 expect(s.cards.filter(c=>c.definitionId===ARCUEID_FANTASY)).toHaveLength(1);
 expect(s.cards.find(c=>c.definitionId===ARCUEID_BLOOD)?.zone).toBe('skill');
 expect(cardManaCost(s,basic.instanceId)).toBe(cost+1);
 expect(calculateCardPower(s,basic.instanceId,0).value).toBe(power+2);
 phaseIn(m,'action');send(m,'p1',{type:'skip_normal_move'});
 expect(m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:'p1-'+ARCUEID_FANTASY,abilityId:ARCUEID_DECLARE}).ok).toBe(false);
 expect(validArcueidHistory(s)).toBe(true);
},20000);

it('normal action Castle requires the actual declaration and eight mana, pays five, and cannot be activated as an action-only card',()=>{
 const m=room(),s=m.state;phaseIn(m,'action');send(m,'p1',{type:'skip_normal_move'});
 const provider=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
 send(m,'p1',{type:'activate_ability',cardInstanceId:provider.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
 const castle=s.cards.find(c=>c.definitionId==='master.arcueid.skill.ascension')!;
 expect(castle.zone).toBe('skill');
 expect(m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:castle.instanceId}).ok).toBe(false);
 const hero=s.players.find(p=>p.id==='p1')!;hero.mana=12;
 send(m,'p1',{type:'activate_ability',cardInstanceId:'p1-'+ARCUEID_FANTASY,abilityId:ARCUEID_DECLARE});
 hero.mana=7;expect(m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:castle.instanceId}).ok).toBe(false);
 hero.mana=8;send(m,'p1',{type:'stage_attack_card',cardInstanceId:castle.instanceId});
 const hand=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&cardManaCost(s,c.instanceId)<=3)!;
 expect(hand).toBeDefined();send(m,'p1',{type:'stage_attack_card',cardInstanceId:hand.instanceId});
 const cost=cardManaCost(s,hand.instanceId);
 send(m,'p1',{type:'confirm_staged_attack'});
 expect(s.cards.find(c=>c.instanceId===castle.instanceId)?.zone).toBe('attack_area');
 expect(s.abilityRuntime!.cardState[castle.instanceId]?.paidManaOnPlay).toBe(5);
 expect(s.players.find(p=>p.id==='p1')!.mana).toBe(8-5-cost);
},30000);
it('real battle victory ends Blood Thirst and takes at most two Mana from an actual participant; no later round penalty',()=>{
 const m=room(),s=m.state;phaseIn(m,'advance');send(m,'p1',{type:'activate_ability',cardInstanceId:'p1-'+ARCUEID_MOON,abilityId:'arcueid.moon'});
 phaseIn(m,'action');send(m,'p1',{type:'skip_normal_move'});
 const played=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower)>0)!;
 expect(played).toBeDefined();send(m,'p1',{type:'stage_attack_card',cardInstanceId:played.instanceId});
 if(m.getPlayerView('p1').legalActions.some(a=>a.type==='confirm_staged_attack'))send(m,'p1',{type:'confirm_staged_attack'});
 s.players.find(p=>p.id==='p2')!.mana=1;
 s.round.activePhase='battle';s.round.prioritySeat=7;
 (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
 expect(m.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toContain('p1');
 const d=s.abilityRuntime!.pendingDecision;
 if(d?.target.id==='arcueid_mana_target')send(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']});
 expect(s.cards.find(c=>c.definitionId===ARCUEID_BLOOD)?.zone).toBe('outside_game');
 expect(s.players.find(p=>p.id==='p2')!.mana).toBe(0);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='arcueid_blood_ended')).toHaveLength(1);
 advanceAbilityPhase(s,'round_end',s.round.roundNumber);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='arcueid_blood_loss')).toHaveLength(0);
},30000);
it('Blood Thirst active at a real round end removes only two VP, once',()=>{
 const m=room(),s=m.state;phaseIn(m,'advance');send(m,'p1',{type:'activate_ability',cardInstanceId:'p1-'+ARCUEID_MOON,abilityId:'arcueid.moon'});
 s.players.find(p=>p.id==='p1')!.vp=5;
 advanceAbilityPhase(s,'round_end',s.round.roundNumber);
 expect(s.players.find(p=>p.id==='p1')!.vp).toBe(3);
 expect(s.abilityRuntime!.events.filter(e=>e.type==='arcueid_blood_loss')).toHaveLength(1);
 advanceAbilityPhase(s,'round_end',s.round.roundNumber);
 expect(s.players.find(p=>p.id==='p1')!.vp).toBe(3);
},20000);
