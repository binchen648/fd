import {terrainBonusAt} from '../packages/rules/src/core/terrain-advantage';
import {installStatus} from '../packages/rules/src/ability/status';
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {getEffectiveCardAttributes} from '../packages/rules/src/ability/card-instance-state';
import {advanceAbilityPhase,getLegalActions,calculateCardPower,dispatchAbilityCommand,initializeAbilityRuntime,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import {getTotalPowerBreakdowns,resolveBattlefield} from '../packages/rules/src/core/combat-resolver';
import type {CardInstance} from '../packages/rules/src/schema/card';

const raw=JSON.parse(readFileSync(new URL('./servant.musashi.candidate.json',import.meta.url),'utf8'));
const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));
const make=(instanceId:string,definitionId:string,zone:CardInstance['zone']):CardInstance=>({
 instanceId,definitionId,zone,ownerPlayerId:'p1',controllerPlayerId:'p1',visibility:{scope:'owner_only',ownerPlayerId:'p1'}
});
function setup(mana:number){
 const pack=loadAuthoringJson(raw);
 expect(pack.report).toEqual([]);
 for(const id of ['card.cardb3','card.cardb4']) pack.cards[id]=library.rules.cards[id];
 const s=createSeededGameState({activeSeats:[1,2,3]});
 s.cards=[make('np',raw.cards[0].id,'skill'),make('other','card.cardb3','hand'),make('other-2','card.cardb4','hand'),make('other-3','card.cardb3','hand')];
 s.eventPlacements=[];s.currentSituationModifiers=[];s.round.activePhase='action';s.round.prioritySeat=1;
 for(const p of s.players.slice(0,3)){p.locationId='shinto';p.mana=10;}
 s.players[0]!.servantCardId='servant.musashi';s.players[0]!.mana=mana;
 initializeAbilityRuntime(s,pack);initializeActionTurns(s);
 return s;
}
it.each(['live','public discard'])('wind selects a real public %s play, charges one, fixes copy alone at 1 and expires it',scenario=>{
 const s=setup(20),r=s.abilityRuntime!,cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'wind-wheel',humanPlayerIds:['p1','p2','p3']};
 s.players[0]!.servantCardId='servant.saber';s.players[1]!.servantCardId='servant.musashi';
 s.cards.push({...make('wheel',raw.cards[2].id,'skill'),ownerPlayerId:'p2',controllerPlayerId:'p2',visibility:{scope:'owner_only',ownerPlayerId:'p2'}});
 r.structuredPlayerFlagsByPlayer={p2:{musashiWheelMask:scenario==='live'?3:2}};
 for(const id of ['own','own-2']){
  s.cards.push({...make(id,id==='own'?'card.cardb3':'card.cardb4','hand'),ownerPlayerId:'p2',controllerPlayerId:'p2',visibility:{scope:'owner_only',ownerPlayerId:'p2'}});
 }
 let m=new MatchSession(cfg,false);m.state=s;
 const act=(p:string,q:Parameters<typeof dispatchAbilityCommand>[2])=>{const out=m.dispatchPlayerAction(p,q);expect(out.ok,JSON.stringify([q,out.rejection])).toBe(true);};
 act('p1',{type:'skip_normal_move'});for(const id of ['other','other-2'])act('p1',{type:'stage_attack_card',cardInstanceId:id});act('p1',{type:'confirm_staged_attack'});
 m.passPriority('p1');expect(m.state.round.prioritySeat).toBe(2);
 act('p2',{type:'skip_normal_move'});
 const use={type:'activate_ability',abilityId:'sc-musashi-six-wheels.wind',cardInstanceId:'wheel'} as const;
 const initial=m.state.players[1]!.mana;
 expect(m.dispatchPlayerAction('p2',use).ok).toBe(false);
 expect(m.state.players[1]!.mana).toBe(initial);
 for(const id of ['own','own-2'])act('p2',{type:'stage_attack_card',cardInstanceId:id});
 act('p2',{type:'confirm_staged_attack'});
 if(scenario==='public discard'){
  m.state.cards.find(c=>c.instanceId==='own')!.zone='discard';m.state.abilityRuntime!.cardState.own!.active=false;
  const hidden=m.state.cards.find(c=>c.instanceId==='own-2')!;hidden.zone='hand';hidden.visibility={scope:'owner_only',ownerPlayerId:'p2'};
 }
 const mana=m.state.players[1]!.mana;act('p2',use);
 const d=m.getPlayerView('p2').pendingDecision!;expect(d.candidates.sort()).toEqual(scenario==='live'?['own','own-2']:['own']);
 expect(m.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:['other']}).ok).toBe(false);
 expect(m.state.cards.some(c=>c.generatedBy==='wheel')).toBe(false);
 m=restoreMatchSession(m.serializeSession(),cfg);act('p2',{type:'choose_target',decisionId:d.id,selectedIds:['own']});
 m=restoreMatchSession(m.serializeSession(),cfg);const copy=m.state.cards.find(c=>c.generatedBy==='wheel')!;
 expect(copy.controllerPlayerId).toBe('p2');expect(m.state.abilityRuntime!.cardState[copy.instanceId]!.temporaryAttack!.basePower).toBe(1);
 expect(calculateCardPower(m.state,copy.instanceId).value).toBe(1);expect(calculateCardPower(m.state,'own').value).toBe(4);
 expect(m.state.players[1]!.mana).toBe(mana-1);
 if(scenario==='live'){act('p2',use);const next=m.getPlayerView('p2').pendingDecision!;act('p2',{type:'choose_target',decisionId:next.id,selectedIds:['own-2']});expect(m.state.players[1]!.mana).toBe(mana-2);}
 expect(m.dispatchPlayerAction('p2',use).ok).toBe(false);
 advanceAbilityPhase(m.state,'round_end',m.state.round.roundNumber);expect(m.state.cards.some(c=>c.instanceId===copy.instanceId)).toBe(false);
});