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
it('fire gives each regular attack +X, not Shuten’s real appended attack in the same declaration; restored score is unchanged',()=>{
 const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'musashi-fire-pair',humanPlayerIds:['p1','p2','p3']};
 const play=(mask:number)=>{
  const s=setup(20),r=s.abilityRuntime!,m=new MatchSession(cfg,false);m.state=s;
  const source=JSON.parse(readFileSync(new URL('../data/authoring/servants/servant.shuten.playtest.json',import.meta.url),'utf8'));
  const shuten=loadAuthoringJson(source);
  expect(shuten.report).toEqual([]);
  const id='servant.shuten.skill.sc-shuten-2';
  r.pack.cards[id]=shuten.cards[id]!;
  r.structuredPlayerFlagsByPlayer={p1:{musashiWheelMask:mask}};
  s.cards.push(make('wheel','servant.musashi.skill.sc-musashi-six-wheels','skill'),make('added',id,'skill'));
  const act=(q:Parameters<typeof dispatchAbilityCommand>[2])=>expect(m.dispatchPlayerAction('p1',q).rejection,JSON.stringify(q)).toBeUndefined();
  act({type:'skip_normal_move'});
  expect(m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:'added'}).ok).toBe(false);
  for(const cardInstanceId of ['other','other-2','added'])act({type:'stage_attack_card',cardInstanceId});
  act({type:'confirm_staged_attack'});
  const powers=(state:typeof s)=>['other','other-2','added'].map(i=>calculateCardPower(state,i).value);
  for(const k of ['other','other-2','added']){const c=s.cards.find(x=>x.instanceId===k)!;const def=s.abilityRuntime!.pack.cards[c.definitionId]!;expect(def.cardFace.basePower).toBe(k==='other'?4:5);expect(s.abilityRuntime!.cardState[k]?.reactionMovementBasePowerDoubled).not.toBe(true);}
  expect(s.cards.find(c=>c.instanceId==='added')?.zone).toBe('attack_area');
  expect(powers(restoreMatchSession(m.serializeSession(),cfg).state)).toEqual(powers(s));
  return powers(s);
 };
 const baseline=play(1),withFire=play(9);
 expect(withFire.map((n,i)=>n-baseline[i]!)).toEqual([2,2,0]);
});

it('earth is one live base terrain bonus for equal base Power, before Remote Operation, removed when the last pair closes',()=>{
 const s=setup(20),r=s.abilityRuntime!;
 for(const id of ['card.cardq3','card.carda3','basic.preparation'])r.pack.cards[id]=library.rules.cards[id];
 const closer={id:'fixture.musashi-close',name:'test close',cardType:'servant_skill',owner:raw.cards[0].owner,
  printedText:'test',cardFace:{typeLabel:'被动',attributes:[]},playTiming:{mode:'ability_only'},
  abilities:['card.cardb3','card.cardq3'].map((id,i)=>({id:'fixture.close-'+i,kind:'phase_action',printedClause:'test',activation:{phase:'action',opens:'controller_action_window'},
   effects:[{type:'close_cards',cardIds:[id],selection:'all'}],execution:{mode:'automatic'}}))};
 const cp=loadAuthoringJson({...raw,cards:[closer]});expect(cp.report).toEqual([]);r.pack.cards[closer.id]=cp.cards[closer.id]!;
 s.cards.push(make('wheel','servant.musashi.skill.sc-musashi-six-wheels','skill'),make('quick','card.cardq3','hand'),make('closer',closer.id,'skill'));
 r.structuredPlayerFlagsByPlayer={p1:{musashiWheelMask:5}};
 const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'musashi-earth',humanPlayerIds:['p1','p2','p3']};
 const m=new MatchSession(cfg,false);m.state=s;
 const send=(q:Parameters<typeof dispatchAbilityCommand>[2])=>expect(m.dispatchPlayerAction('p1',q).rejection,JSON.stringify(q)).toBeUndefined();
 const terrain=()=>terrainBonusAt(m.state,'shinto','p1',-1)??0;
 expect(terrain()).toBe(0);
 send({type:'skip_normal_move'});
 for(const id of ['other','quick'])send({type:'stage_attack_card',cardInstanceId:id});
 send({type:'confirm_staged_attack'});
 expect(terrain()).toBe(2);
 expect(terrainBonusAt(m.state,'miyama_town','p1',-1)??0).toBe(0);
 const active=(id:string,def:string)=>{m.state.cards.push(make(id,def,'attack_area'));m.state.abilityRuntime!.cardState[id]={active:true,faceDown:false,playedRound:m.state.round.roundNumber};};
 active('third','card.carda3');expect(terrain()).toBe(2);
 active('remote','basic.preparation');expect(terrain()).toBe(2);
 send({type:'activate_ability',cardInstanceId:'remote',abilityId:'basic.preparation.ranged-operation'});
 expect(terrain()).toBe(4);
 send({type:'activate_ability',cardInstanceId:'closer',abilityId:'fixture.close-0'});
 expect(m.state.abilityRuntime!.cardState.other?.active).toBe(false);expect(terrain()).toBe(4);
 send({type:'activate_ability',cardInstanceId:'closer',abilityId:'fixture.close-1'});
 expect(m.state.abilityRuntime!.cardState.quick?.active).toBe(false);expect(terrain()).toBe(0);
});
