import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import {loadAuthoringJson} from '../packages/rules/src/ability/loader';
import {evaluateFormula,initializeAbilityRuntime,initializeActionTurns} from '../packages/rules/src/ability/interpreter';
import {createMatchSession,restoreMatchSession} from '../packages/rules/src/match-session';

const hero='servant.donquixote', lance=hero+'.skill.sc-donquixote-1';
const id='sc-donquixote-1.charge';
const cfg={restorePackKind:'trusted_authoring_fixture' as const,persistenceSecret:'batch4-don-charge',persistenceScope:'batch4:don-charge'};
const archive=JSON.parse(readFileSync(new URL('./donquixote-charge.partial.json',import.meta.url),'utf8'));
const competition={var:'controller.location_competition_vp'};
function setup(location:string,crowded=false,inSkill=false){
 const m=createMatchSession({...cfg,seed:20261206,humanPlayerIds:['p1','p2','p3','p4','p5','p6','p7']});
 const s=m.state,base=s.abilityRuntime!.pack,loaded=loadAuthoringJson(archive);
 expect(loaded.report).toEqual([]);
 s.round={roundNumber:1,activePhase:'action',prioritySeat:1,startingSeat:1};
 s.modeState={};s.eventPlacements=[];s.currentSituationModifiers=[];
 s.players.forEach((p,i)=>{p.locationId=(i===0||(i===1&&crowded)?location:'magic_workshop') as typeof p.locationId;});
 s.players[0]!.servantCardId=hero;
 s.cards=[{instanceId:'lance',definitionId:lance,ownerPlayerId:'p1',controllerPlayerId:'p1',zone:inSkill?'skill':'attack_area',visibility:{scope:'public'}},
  ...(inSkill?[{instanceId:'pair',definitionId:'basic.luck',ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'hand',
    visibility:{scope:'owner_only' as const,ownerPlayerId:'p1'}}]:[])];
 s.players[0]!.mana=8;
 delete s.abilityRuntime;
 initializeAbilityRuntime(s,{...base,cards:{...base.cards,...loaded.cards},characters:{...base.characters,...loaded.characters}});
 if(!inSkill)s.abilityRuntime!.cardState.lance={active:true,faceDown:false,playedRound:1};
 initializeActionTurns(s);
 return m;
}
function charge(m:ReturnType<typeof setup>,owner='p1'){
 return m.dispatchPlayerAction(owner,{type:'activate_ability',cardInstanceId:'lance',abilityId:id});
}
it.each([['miyama_town',2],['shinto',3]] as const)('standard battlefields can pay their printed solo competition VP through existing fields (%s)',(field,vp)=>{
 let m=setup(field);
 const current=m.state.players[0]!.vp;
 const result=charge(m);
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(m.state.players[0]!.vp).toBe(current+vp);
 m=restoreMatchSession(m.serializeSession(),cfg);
 expect(m.state.players[0]!.vp).toBe(current+vp);
 expect(charge(m).ok).toBe(false);
});
it('existing solo condition rejects a second active occupant, an ineligible location and the wrong controller',()=>{
 expect(charge(setup('miyama_town',true)).ok).toBe(false);
 expect(charge(setup('magic_workshop')).ok).toBe(false);
 expect(charge(setup('shinto'),'p2').ok).toBe(false);
});

it('reads a changed current-map value, not event/location VP or caller variables',()=>{
 const m=setup('shinto');
 const location=m.state.map.locations.find(l=>l.id==='shinto')!;
 location.vpRewardRules={...location.vpRewardRules,competition:7,battle:99,location:10};
 const current=m.state.players[0]!.vp;
 expect(evaluateFormula(competition,m.state,'p1','lance',{'controller.location_competition_vp':88}).value).toBe(7);
 const result=charge(m);
 expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
 expect(m.state.players[0]!.vp).toBe(current+7);
});

it('takes the enabled optional battlefield value, but not an unenabled one',()=>{
 const m=setup('moon_holy_grail');
 const location=m.state.map.locations.find(l=>l.id==='moon_holy_grail')!;
 location.enabledByDefault=false;
 location.rewardHooks=[...location.rewardHooks.filter(h=>h!=='competition_rewards'),'competition_rewards'];
 location.tags=[...new Set([...location.tags,'battlefield'])];
 location.vpRewardRules={...location.vpRewardRules,competition:6};
 m.state.locationConfig.enabledLocationIds=m.state.locationConfig.enabledLocationIds.filter(id=>id!==location.id);
 expect(charge(m).ok).toBe(false);
 m.state.locationConfig.enabledLocationIds.push(location.id);
 const before=m.state.players[0]!.vp;
 expect(charge(m).ok).toBe(true);
 expect(m.state.players[0]!.vp).toBe(before+6);
});

it('closed field, zero amount or missing competition hook cannot award VP',()=>{
 const closed=setup('shinto');
 closed.state.modeState={...closed.state.modeState,closedLocations:['shinto']};
 expect(charge(closed).ok).toBe(false);
 const zero=setup('shinto');
 zero.state.map.locations.find(l=>l.id==='shinto')!.vpRewardRules={competition:0};
 expect(charge(zero).ok).toBe(false);
 const absent=setup('shinto');
 const location=absent.state.map.locations.find(l=>l.id==='shinto')!;
 location.rewardHooks=location.rewardHooks.filter(h=>h!=='competition_rewards');
 expect(charge(absent).ok).toBe(false);
});

it('paid native action sequence preserves the 0/6 printed card, real reveal and activation boundary',()=>{
 const m=setup('shinto',false,true);
 expect(charge(m).ok).toBe(false);
 const act=(cmd:Parameters<typeof m.dispatchPlayerAction>[1])=>{
  const x=m.dispatchPlayerAction('p1',cmd); expect(x.ok,JSON.stringify(x.rejection)).toBe(true);
 };
 act({type:'skip_normal_move'});
 act({type:'stage_attack_card',cardInstanceId:'lance'});
 act({type:'stage_attack_card',cardInstanceId:'pair'});
 act({type:'confirm_staged_attack'});
 expect(m.state.abilityRuntime!.revealedServants).toContain('p1');
 expect(m.state.cards.find(c=>c.instanceId==='lance')?.zone).toBe('attack_area');
 const current=m.state.players[0]!.vp;
 expect(charge(m).ok).toBe(true);
 expect(m.state.players[0]!.vp).toBe(current+3);
});
