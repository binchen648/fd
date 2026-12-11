import {projectCurrentPlayerPowerBreakdowns} from '../packages/rules/src/core/combat-resolver';
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as rules from '../packages/rules/src/index';
import {createSeededGameState} from '../packages/rules/src/tools/seeded-state';
import type {CardInstance} from '../packages/rules/src/schema/card';

const source='servant.spartacus.skill.sc-spartacus-2';
const raw=JSON.parse(readFileSync(new URL('./servant.spartacus.candidate.json',import.meta.url),'utf8'));
const library=JSON.parse(readFileSync(new URL('../data/generated/fd-playtest-v1.content-library.json',import.meta.url),'utf8'));

function setup(){
  const pack=rules.loadAuthoringJson(raw);
  expect(pack.report).toEqual([]);
  for(const id of ['card.cardb3','card.cardb4']) pack.cards[id]=library.rules.cards[id];
  const s=createSeededGameState({activeSeats:[1,2,3,4]});
  s.eventPlacements=[];
  s.currentSituationModifiers=[];
  s.round.activePhase='action'; s.round.prioritySeat=1;
  s.players[0]!.servantCardId='servant.spartacus';
  s.players[0]!.mana=8;
  for(const [index,p] of s.players.slice(0,4).entries()) p.locationId=index===3?'miyama_town':'shinto';
  const card=(instanceId:string,definitionId:string,playerId:string,zone:CardInstance['zone']):CardInstance=>({
    instanceId,definitionId,ownerPlayerId:playerId,controllerPlayerId:playerId,zone,
    visibility:zone==='attack_area'?{scope:'public'}:{scope:'owner_only',ownerPlayerId:playerId}
  });
  s.cards=[card('roar',source,'p1','skill'),card('p2-attack','card.cardb3','p2','attack_area'),
    card('p3-first','card.cardb3','p3','attack_area'),card('p3-second','card.cardb4','p3','attack_area'),
    card('remote','card.cardb4','p4','attack_area')];
  rules.initializeAbilityRuntime(s,pack);
  for(const c of s.cards.filter(c=>c.zone==='attack_area'))
    s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:s.round.roundNumber};
  return s;
}

it.each(['p2','p3'])('rewards the selected real combat opponent %s, not the winner by default',opponent=>{
  const s=setup();
  expect(rules.dispatchAbilityCommand(s,'p1',{type:'play_card',cardInstanceId:'roar'}).ok).toBe(true);
  expect(s.players[0]!.mana).toBe(5);
  s.round.activePhase='battle';
  const battle=rules.stepGameLoop(s).nextState;
  const choice=rules.projectAbilityState(battle,'p1').pendingDecision!;
  expect(choice).toMatchObject({min:1,max:1,visibility:'owner_only'});
  expect([...choice.candidates].sort()).toEqual(['p2','p3']);
  const interaction=battle.abilityRuntime!.pendingDecision!.interaction!;
  expect(interaction.participantPowers).toMatchObject({p1:4,p2:4,p3:9});
  expect(rules.projectAbilityState(battle,'p2').pendingDecision?.candidates??[]).toEqual([]);
  const before=battle.players[0]!.vp;
  const choose=(actor:string,id:string)=>rules.dispatchAbilityCommand(battle,actor,{type:'choose_target',decisionId:choice.id,selectedIds:[id]});
  expect(choose('p2','p3').ok).toBe(false);
  expect(choose('p1','p4').ok).toBe(false);
  expect(battle.players[0]!.vp).toBe(before);
  expect(choose('p1',opponent).ok).toBe(true);
  expect(battle.players[0]!.vp).toBe(before+(opponent==='p2'?0:1));
  expect(choose('p1',opponent).ok).toBe(false);
});

it('does not offer a reward from the untouched skill zone',()=>{
  const s=setup();
  s.round.activePhase='battle';
  const battle=rules.stepGameLoop(s).nextState;
  expect(battle.abilityRuntime!.pendingDecision).toBeUndefined();
});

it('Rebellion: rejects below the 8-mana skill threshold; at 8, paid play reveals the true name',()=>{
  const s=setup();
  s.cards.find(c=>c.instanceId==='roar')!.definitionId='servant.spartacus.skill.sc-spartacus-3';
  const play=()=>rules.dispatchAbilityCommand(s,'p1',{type:'play_card',cardInstanceId:'roar'});
  s.players[0]!.mana=7;
  expect(play().ok).toBe(false);
  expect(s.players[0]!.mana).toBe(7);
  expect(s.abilityRuntime!.revealedServants).not.toContain('p1');
  s.players[0]!.mana=8;
  expect(play().ok).toBe(true);
  expect(s.players[0]!.mana).toBe(4);
  expect(s.abilityRuntime!.revealedServants).toContain('p1');
});
it.each([2,3] as const)('Rebellion settles actual local normal (seat %s) and Ruler users, once each',(seat)=>{
 const s=setup(),rebel='servant.spartacus.skill.sc-spartacus-3';
 s.cards.find(c=>c.instanceId==='roar')!.definitionId=rebel;
 Object.assign(s.players[0]!,{commandSpells:1});
 const add=(actor:string,id:string,def:string)=>{
   s.abilityRuntime!.pack.cards[def]=library.rules.cards[def];
   s.cards.push({instanceId:id,definitionId:def,ownerPlayerId:actor,controllerPlayerId:actor,zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:actor}});
 };
 const send=(actor:string,cmd:Parameters<typeof rules.dispatchAbilityCommand>[2])=>{
   const result=rules.dispatchAbilityCommand(s,actor,cmd);expect(result.rejection,JSON.stringify(result.rejection)).toBeUndefined();expect(result.ok).toBe(true);
 };
 const activate=(p:string,cardInstanceId:string,abilityId:string)=>send(p,{type:'activate_ability',cardInstanceId,abilityId});
 const choose=(p:string,...selectedIds:string[])=>send(p,{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds});
 send('p1',{type:'play_card',cardInstanceId:'roar'});
 for(const i of [seat,4] as const){ const p='p'+i;
   s.players.find(player=>player.id===p)!.masterCardId='master.gatou'; add(p,p+'-seal','master.gatou.command-spell');s.round.prioritySeat=i;
   activate(p,p+'-seal','command-spell.gain-mana');
 }
 add('p2','p2-grant','servant.jeanne.skill.sc-jeanne-1');add('p2','p2-ruler','servant.oberon.skill.sc-oberon-4');
 s.round.prioritySeat=2;
 activate('p2','p2-grant','sc-jeanne-1.ruler-binding');choose('p2','p1','p3');
 activate('p2','p2-ruler','sc-oberon-4.ruler-seal-use');choose('p2','lock_movement');choose('p2','p3');
 s.round.activePhase='battle';s.round.prioritySeat=1;
 activate('p1','roar','sc-spartacus-3.rebellion');
 const mod=s.abilityRuntime!.ongoingEffects.find(e=>e.abilityId==='sc-spartacus-3.rebellion');
 const bonus=seat===2?4:8; expect(mod?.ruleModifiers[0]?.definition.value).toBe(bonus);
 expect(projectCurrentPlayerPowerBreakdowns(s,['p1']).p1?.effectivePower).toBe(6+bonus);
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'activate_ability',cardInstanceId:'roar',abilityId:'sc-spartacus-3.rebellion'}).ok).toBe(false);
});
it('Unyielding Will snapshots unused seals belonging to engaged distributors; remote distributors, spent tokens and reverse holders do not count',()=>{
 const s=setup(),r=s.abilityRuntime!,id='servant.spartacus.skill.sc-spartacus-1';
 const c=s.cards.find(c=>c.instanceId==='roar')!; c.definitionId=id;
 Object.assign(s.players[1]!,{commandSpells:2});Object.assign(s.players[2]!,{commandSpells:0});
 const base={sourceCardId:'source',grantedRound:1,spent:false};
 r.rulerSealBindings=[
   {...base,id:'local',issuerPlayerId:'p2',boundPlayerId:'p4',abilityId:'sc-jeanne-1.ruler-binding'},
   {...base,id:'remote',issuerPlayerId:'p4',boundPlayerId:'p2',abilityId:'sc-jeanne-1.ruler-binding'},
   {...base,id:'reverse',issuerPlayerId:'p4',boundPlayerId:'p3',abilityId:'sc-kagetora-1.grant-ruler-seal'},
   {...base,id:'spent',issuerPlayerId:'p2',boundPlayerId:'p3',abilityId:'sc-jeanne-1.ruler-binding',spent:true,spentRound:1},
 ];
 expect(rules.dispatchAbilityCommand(s,'p1',{type:'play_card',cardInstanceId:'roar'}).ok).toBe(false);
 const cmd={type:'activate_ability' as const,cardInstanceId:'roar',abilityId:'sc-spartacus-1.unused-seals'};
 expect(rules.dispatchAbilityCommand(s,'p1',cmd).rejection).toBeUndefined();
 expect(projectCurrentPlayerPowerBreakdowns(s,['p1']).p1?.effectivePower).toBe(4);
 expect(rules.dispatchAbilityCommand(s,'p1',cmd).ok).toBe(false);
});
it.each(['p1','p2'] as const)('replaces the ordinary and Ruler choices with +4 for the unique source %s',passiveOwner=>{
 const s=setup();s.cards=[]; const spell='master.gatou.command-spell';
 const add=(actor:string,id:string,def:string)=>{
   if(library.rules.cards[def])s.abilityRuntime!.pack.cards[def]=library.rules.cards[def];
   s.cards.push({instanceId:id,definitionId:def,ownerPlayerId:actor,controllerPlayerId:actor,zone:'skill',visibility:{scope:'owner_only',ownerPlayerId:actor}});
 };
 const owner=s.players.find(p=>p.id===passiveOwner)!;owner.masterCardId='master.gatou';Object.assign(owner,{commandSpells:1});
 add(passiveOwner,'will','servant.spartacus.skill.sc-spartacus-1');add(passiveOwner,'ordinary',spell);
 add('p2','grant','servant.jeanne.skill.sc-jeanne-1');add('p2','ruler','servant.oberon.skill.sc-oberon-4');
 const activate=(p:string,cardInstanceId:string,abilityId:string)=>rules.dispatchAbilityCommand(s,p,{type:'activate_ability',cardInstanceId,abilityId});
 const choose=(p:string,...selectedIds:string[])=>rules.dispatchAbilityCommand(s,p,{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds});
 s.round.prioritySeat=owner.seat;
 const mana=owner.mana;
 expect(activate(passiveOwner,'ordinary','command-spell.gain-mana').ok).toBe(false);
 expect(activate(passiveOwner,'ordinary','command-spell.free-move').ok).toBe(false);
 expect(activate(passiveOwner,'ordinary','command-spell.seal-power').rejection).toBeUndefined();
 expect(s.players.find(p=>p.id===passiveOwner)).toMatchObject({mana,commandSpells:0});
 expect(activate(passiveOwner,'ordinary','command-spell.seal-power').ok).toBe(false);
 s.round.prioritySeat=2;
 expect(activate('p2','grant','sc-jeanne-1.ruler-binding').ok).toBe(true);
 expect(choose('p2','p1','p3').ok).toBe(true);
 expect(activate('p2','ruler','sc-oberon-4.ruler-seal-use').ok).toBe(true);
 const options=s.abilityRuntime!.pendingDecision!.candidates;
 if(passiveOwner==='p2') expect(options).toEqual(['seal_power_plus_four']);
 else expect(options).toEqual(expect.arrayContaining(['lock_movement','seal_power_plus_four']));
 expect(choose('p2','seal_power_plus_four').rejection).toBeUndefined();
 if(passiveOwner==='p1')expect(s.abilityRuntime!.pendingDecision!.candidates).toEqual(['p1']);
 expect(choose('p2','p1').rejection).toBeUndefined();
 expect(s.abilityRuntime!.rulerSealBindings?.filter(b=>b.spent)).toHaveLength(1);
 expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
 expect(projectCurrentPlayerPowerBreakdowns(s,[passiveOwner])[passiveOwner]?.effectivePower).toBe(8);
 expect(s.players.find(p=>p.id==='p1')!.locationId).toBe('shinto');
});
