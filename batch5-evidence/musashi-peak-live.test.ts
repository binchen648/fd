import {terrainBonusAt} from '../packages/rules/src/core/terrain-advantage';
import {installStatus} from '../packages/rules/src/ability/status';
import {MatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {getEffectiveCardAttributes} from '../packages/rules/src/ability/card-instance-state';
import {getLegalActions,calculateCardPower,dispatchAbilityCommand,initializeAbilityRuntime,initializeActionTurns,processAbilityEvent} from '../packages/rules/src/ability/interpreter';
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
it('Peak grants actual base-5 attacks only: two targets share one paid use; base alone doubles, no removal or canonical mutation',()=>{
 const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'peak',humanPlayerIds:['p1','p2','p3']};
 const s=setup(20),r=s.abilityRuntime!;s.cards.push(make('second-five','card.cardb4','hand'),make('tengen',raw.cards[1].id,'skill'));
 r.structuredPlayerFlagsByPlayer={p1:{tengenFace:2}};
 let m=new MatchSession(cfg,false);m.state=s;
 const use=(id:string)=>({type:'activate_ability',cardInstanceId:id,abilityId:'musashi.granted-peak'} as const);
 const act=(q:Parameters<typeof dispatchAbilityCommand>[2])=>{const out=m.dispatchPlayerAction('p1',q);expect(out.ok,JSON.stringify([q,out.rejection])).toBe(true);};
 act({type:'skip_normal_move'});for(const id of ['other-2','second-five'])act({type:'stage_attack_card',cardInstanceId:id});act({type:'confirm_staged_attack'});
 const mana=m.state.players[0]!.mana;
 act(use('other-2'));m=restoreMatchSession(m.serializeSession(),cfg);
 expect(m.state.players[0]!.mana).toBe(mana-2);expect(calculateCardPower(m.state,'other-2').value).toBe(10);expect(calculateCardPower(m.state,'second-five').value).toBe(5);
 expect(m.dispatchPlayerAction('p1',use('second-five')).ok).toBe(false);expect(m.state.abilityRuntime!.pack.cards['card.cardb4']!.cardFace.basePower).toBe(5);
 expect(m.state.abilityRuntime!.cardState['other-2']!.removeAfterBattleRound).toBeUndefined();
});
it('Mastery is a paid effect play after ordinary play and does not spend Peak; rejects wrong face, insufficient mana, duplicate across cards',()=>{
 const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'mastery',humanPlayerIds:['p1','p2','p3']},s=setup(20),r=s.abilityRuntime!;
 r.pack.cards['card.cardb1']=library.rules.cards['card.cardb1'];
 s.cards.push(make('two','card.cardb1','hand'),make('two2','card.cardb1','hand'),make('tengen',raw.cards[1].id,'skill'));
 r.structuredPlayerFlagsByPlayer={p1:{tengenFace:2}};
 let m=new MatchSession(cfg,false);m.state=s;
 const use=(id:string,abilityId='musashi.granted-mastery')=>({type:'activate_ability',cardInstanceId:id,abilityId} as const);
 const act=(q:Parameters<typeof dispatchAbilityCommand>[2])=>{const out=m.dispatchPlayerAction('p1',q);expect(out.ok,JSON.stringify([q,out.rejection])).toBe(true);};
 act({type:'skip_normal_move'});for(const id of ['other','other-2'])act({type:'stage_attack_card',cardInstanceId:id});act({type:'confirm_staged_attack'});
 expect(m.dispatchPlayerAction('p1',use('two')).ok).toBe(false);
 m.state.abilityRuntime!.structuredPlayerFlagsByPlayer!.p1!.musashiWheelMask=31;m.state.players[0]!.mana=1;
 expect(m.dispatchPlayerAction('p1',use('two')).ok).toBe(false);expect(m.state.cards.find(c=>c.instanceId==='two')!.zone).toBe('hand');
 m.state.players[0]!.mana=4;act(use('two'));m=restoreMatchSession(m.serializeSession(),cfg);
 expect(m.state.cards.find(c=>c.instanceId==='two')!.zone).toBe('attack_area');expect(m.state.players[0]!.mana).toBe(2);expect(m.dispatchPlayerAction('p1',use('two2')).ok).toBe(false);
 act(use('other-2','musashi.granted-peak'));expect(m.state.players[0]!.mana).toBe(0);
});
