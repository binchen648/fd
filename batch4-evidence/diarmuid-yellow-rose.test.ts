import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';
import {advanceAbilityPhase,initializeAbilityRuntime,initializeActionTurns,validBattleLoserSetAsideSkills} from '../packages/rules/src/ability/interpreter';

const raw=JSON.parse(readFileSync(new URL('./servant.diarmuid.pilot.json',import.meta.url),'utf8'));
const yellow=raw.cards.find((c:{id:string})=>c.id.endsWith('sc-diarmuid-1'));
const red=raw.cards.find((c:{id:string})=>c.id.endsWith('sc-diarmuid-2'));
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-yellow-rose-test',persistenceScope:'batch4:yellow-rose'};
const seats=['p1','p2','p3','p4','p5','p6','p7'];

function setup({direct=true,loses=false,noEligible=false,join=true}={}){
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:seats});
 const s=m.state,base=s.abilityRuntime!.pack;
 s.modeState={}; s.eventPlacements=[];s.currentSituationModifiers=[];
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1};
 s.players.forEach((p,i)=>{p.mana=20;p.locationId=i<3?'shinto':'miyama_town';});
 s.players[0]!.servantCardId=raw.id;
 const loaded=loadAuthoringJson(raw);
 expect(loaded.report).toEqual([]);
 s.cards=[];
 const add=(instanceId:string,definitionId:string,ownerPlayerId:string,zone:string)=>s.cards.push({
   instanceId,definitionId,ownerPlayerId,controllerPlayerId:ownerPlayerId,zone,
   visibility:zone==='attack_area'||zone==='removed_from_game'?{scope:'public'}:{scope:'owner_only',ownerPlayerId},
 });
 add('yellow',yellow.id,'p1','skill');
 add('red',red.id,'p1','skill');
 add('companion','card.cardq1','p1','hand');
 const skill='servant.edison.skill.sc-edison-3';
 for(const p of seats.slice(1,4)){
  if(p!=='p3'||!noEligible){add(p+'-s1',skill,p,'skill');add(p+'-s2',skill,p,'skill');}
  add(p+'-prior-removed',skill,p,'removed_from_game');
  add(p+'-master','master.sakura.skill.sc-sakura-1',p,'skill');
 }
 add('p2-attack','card.cardb4','p2','attack_area');
 add('p3-attack','card.cardb1','p3','attack_area');
 if(loses) for(const i of [1,2,3,4,5])add('p2-extra-'+i,'card.cardb4','p2','attack_area');
 // Use a canonical master skill definition if the fixture's preferred id is absent.
 const md=Object.values(base.cards).find(c=>c.cardType==='master_skill')!.id;
 for(const c of s.cards.filter(c=>c.instanceId.endsWith('-master')))c.definitionId=md;
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 for(const c of s.cards.filter(c=>c.zone==='attack_area'))s.abilityRuntime!.cardState[c.instanceId]={active:true,faceDown:false,playedRound:1};
 initializeActionTurns(s);
 const must=(action:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const got=m.dispatchPlayerAction('p1',action);expect(got.ok,JSON.stringify(got.rejection)).toBe(true);
 };
 must({type:'skip_normal_move'});
 must({type:'stage_attack_card',cardInstanceId:direct?'yellow':'red'});
 must({type:'stage_attack_card',cardInstanceId:'companion'});
 must({type:'confirm_staged_attack'});
 advanceAbilityPhase(s,'battle');s.round.prioritySeat=1;
 if(!direct&&join)must({type:'activate_ability',cardInstanceId:'red',abilityId:'sc-diarmuid-2.pay-close-add-yellow'});
 for(let i=0;i<25&&m.state.round.activePhase==='battle';i++){
  const got=m.passPriority(m.projectToClientState().priorityPlayerId);
  expect(got.ok,JSON.stringify(got.rejection)).toBe(true);
 }
 const actual=Object.values(m.state.abilityRuntime!.trustedBattleResultSnapshots??{}).find(r=>r.battlefieldId==='shinto');
 expect(actual?.winners).toContain(loses?'p2':'p1');
 return m;
}
function removed(m:ReturnType<typeof setup>,owner:string){
 return m.state.cards.filter(c=>c.ownerPlayerId===owner&&c.zone==='removed_from_game'&&/-s[12]$/.test(c.instanceId));
}

it.each([true,false])('sets aside one own inactive skill per actual loser; direct Yellow vs Red handoff (%s)',direct=>{
 const m=setup({direct});
 for(const p of ['p2','p3'])expect(removed(m,p)).toHaveLength(1);
 expect(removed(m,'p4')).toHaveLength(0);
 expect(m.state.cards.filter(c=>c.instanceId.endsWith('-master')).every(c=>c.zone==='skill')).toBe(true);
});
it('does not set aside cards on Diarmuid’s battle defeat, and skips a loser with no eligible skill',()=>{
 const loss=setup({loses:true});
 for(const p of ['p2','p3'])expect(removed(loss,p)).toHaveLength(0);
 const short=setup({noEligible:true});
 expect(removed(short,'p2')).toHaveLength(1);
 expect(removed(short,'p3')).toHaveLength(0);
});
it('returns only recorded physical cards on a later genuine elimination, not another player’s elimination or ordinary cleanup',()=>{
 const m=setup();
 const selected=['p2','p3'].flatMap(p=>removed(m,p).map(c=>c.instanceId));
 expect(selected).toHaveLength(2);
 const reserve=(life:ReturnType<typeof setup>,round:number,vps:number[])=>{
  life.state.players.forEach((p,i)=>{p.vp=vps[i]!;});
  advanceAbilityPhase(life.state,'round_end',round);
  expect(life.runUntilHumanInputOrRoundEnd()).toBe('round_end');
 };
 const restored=restoreMatchSession(m.serializeSession(),cfg);
 reserve(restored,8,[17,17,16,13,5,4,3]);
 expect(restored.state.players[0]?.status).toBe('active');
 expect(restored.state.players[6]?.status).toBe('eliminated');
 expect(selected.every(id=>restored.state.cards.find(c=>c.instanceId===id)?.zone==='removed_from_game')).toBe(true);
 expect(validBattleLoserSetAsideSkills(restored.state)).toBe(true);
 expect(restored.state.cards.find(c=>c.instanceId==='yellow')?.zone).toBe('skill');
 const later=restoreMatchSession(restored.serializeSession(),cfg);
 reserve(later,9,[0,20,19,18,4,3,2]);
 expect(later.state.players[0]?.status).toBe('eliminated');
 for(const id of selected){
  const c=later.state.cards.find(c=>c.instanceId===id)!;
  expect(c.zone).toBe('skill');
  expect(c.controllerPlayerId).toBe(c.ownerPlayerId);
  expect(c.visibility).toEqual({scope:'owner_only',ownerPlayerId:c.ownerPlayerId});
 }
 expect(later.state.cards.filter(c=>c.instanceId.endsWith('-prior-removed')).every(c=>c.zone==='removed_from_game')).toBe(true);
 const final=restoreMatchSession(later.serializeSession(),cfg);
 final.runUntilHumanInputOrRoundEnd();
 expect(final.state.cards.filter(c=>selected.includes(c.instanceId)&&c.zone==='skill')).toHaveLength(2);
 expect(final.state.abilityRuntime!.events.filter(e=>e.type==='battle_loser_skill_returned')).toHaveLength(2);
});

it('rejects the new scope under the wrong trigger or a pooled count',()=>{
 for(const changed of ['wrong-trigger','wrong-count','wrong-lifecycle']){
  const draft=structuredClone(raw);
  const a=draft.cards[0].abilities.find((x:{id:string})=>x.id==='sc-diarmuid-1.set-aside');
  if(changed==='wrong-trigger')a.activation.trigger='after_controller_loses_battle';
  if(changed==='wrong-count')a.effects[0].count=2;
  if(changed==='wrong-lifecycle')a.effects[0].returnWhen='round_end';
  expect(loadAuthoringJson(draft).report.some(r=>r.abilityId===a.id&&r.status==='unsupported')).toBe(true);
 }
});

it('does not remove anything if Red was played but Yellow never joined; duplicate physical records are invalid',()=>{
 const unplayed=setup({direct:false,join:false});
 expect(removed(unplayed,'p2')).toHaveLength(0);
 expect(removed(unplayed,'p3')).toHaveLength(0);
 const settled=setup();
 const invalid=structuredClone(settled.state);
 const rows=invalid.abilityRuntime!.battleLoserSetAsideSkills!;
 rows.push({...rows[0]!});
 expect(validBattleLoserSetAsideSkills(invalid)).toBe(false);
 rows.pop();
 rows[0]!.targetCardId=rows[0]!.originalOwnerId+'-prior-removed';
 expect(validBattleLoserSetAsideSkills(invalid)).toBe(false);
});
