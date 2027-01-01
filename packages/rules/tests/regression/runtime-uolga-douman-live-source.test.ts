import { expect, it } from 'vitest';
import { advanceAbilityPhase, getLegalActions, initializeActionTurns } from '../../src/ability/interpreter';
import { createOpponentCloseToOnePersistenceSecret, createOpponentCloseToOnePersistenceScope } from '../../src/ability/opponent-close-to-one-authority';
import { doumanTerrainActivated } from '../../src/ability/uolga-apostle-terrain';
import { choose, createPostOpeningSession, dispatch, humans, type Session } from '../acceptance/seven-roster-test-helpers';

const MASTER='master.u-olga-marie', APOSTLE=MASTER+'.skill.apostle-douman', NP=MASTER+'.skill.np-douman';
const FLUTE='servant.astolfo.skill.sc-astolfo-1', CLOSE='panic-flute-close-to-one';
const player=(m:Session,id:string)=>m.state.players.find(p=>p.id===id)!;
const source=(m:Session,pid:string,def:string)=>m.state.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId===def)!;
function activate(m:Session,pid:string,cardInstanceId:string,abilityId:string){
  m.state.round.prioritySeat=player(m,pid).seat;
  const cmd={type:'activate_ability' as const,cardInstanceId,abilityId};
  expect(getLegalActions(m.state,pid)).toContainEqual(expect.objectContaining(cmd));
  dispatch(m,pid,cmd);
}
function arrangeBasic(m:Session,pid:string,def:string):string {
  const c=m.state.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId===def&&['hand','deck'].includes(c.zone))!;
  expect(c).toBeDefined();
  if(c.zone==='deck'){
    const spare=m.state.cards.find(x=>x.ownerPlayerId===pid&&x.zone==='hand')!;
    expect(spare).toBeDefined();
    spare.zone='deck';c.zone='hand';
    for(const x of [spare,c])x.visibility={scope:'owner_only',ownerPlayerId:pid};
  }
  return c.instanceId;
}
function playPair(m:Session,pid:string,ids:string[]){
  m.state.round.prioritySeat=player(m,pid).seat;
  dispatch(m,pid,{type:'skip_normal_move'});
  for(const cardInstanceId of ids){
    const cmd={type:'stage_attack_card' as const,cardInstanceId,faceDown:false};
    expect(getLegalActions(m.state,pid).some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===cardInstanceId&&!a.faceDown)).toBe(true);
    dispatch(m,pid,cmd);
  }
  dispatch(m,pid,{type:'confirm_staged_attack'});
  for(const instanceId of ids)expect(m.state.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({instanceId,playerId:pid,faceDown:false}));
}

it.each([
  ['apostle',false,3],['apostle',true,0],['np',false,3],['np',true,0],
] as const)('%s physically played Douman only penalizes the actual loser while its source remains live (closed=%s)',(variant,closed,expected)=>{
  const auth={persistenceSecret:createOpponentCloseToOnePersistenceSecret(),persistenceScope:createOpponentCloseToOnePersistenceScope()};
  const m=createPostOpeningSession({ ...auth,seed:21,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.u-olga-marie','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.shakespeare','servant.astolfo','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe'] });
  const s=m.state;
  expect(s.startingAlienGod?.playerId).toBe('p1');
  expect(player(m,'p1').masterCardId).toBe(MASTER);
  expect(player(m,'p1').servantCardId).toBe('servant.shakespeare');
  expect(player(m,'p2').servantCardId).toBe('servant.astolfo');
  Object.assign(s.round,{activePhase:'action',startingSeat:1,prioritySeat:1});
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],currentSituationIsClimax:false,terrainAssignments:{miyama_town:['p1','p2']}});
  for(const p of s.players){p.mana=12;p.vp=20;p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':p.id==='p7'?'recon':'magic_workshop';}
  initializeActionTurns(s);
  if(variant==='np'){
    const role=source(m,'p1','servant.shakespeare.skill.sc-shakespeare-2');
    activate(m,'p1',role.instanceId,'sc-shakespeare-2.role-reversal');
    const apostle=source(m,'p1',APOSTLE);
    expect(s.abilityRuntime!.pendingDecision?.candidates).toContain(apostle.instanceId);
    choose(m,'p1',[apostle.instanceId]);
    const paidSkill=source(m,'p1','servant.shakespeare.skill.sc-shakespeare-1');
    expect(s.abilityRuntime!.pendingDecision?.candidates).toContain(paidSkill.instanceId);
    choose(m,'p1',[paidSkill.instanceId]);
    choose(m,'p1',['finish']);
    expect(source(m,'p1',APOSTLE).zone).toBe('removed_from_game');
    expect(source(m,'p1',NP).zone).toBe('skill');
    expect(source(m,'p1',NP).generatedBy).toBeDefined();
  }
  const douman=source(m,'p1',variant==='np'?NP:APOSTLE);
  expect(douman?.zone).toBe('skill');
  const basic=arrangeBasic(m,'p1','card.carda3'),weak=arrangeBasic(m,'p2','card.cardq1');
  const flute=source(m,'p2',FLUTE);
  const beforeMana=player(m,'p1').mana;
  playPair(m,'p1',[douman.instanceId,basic]);
  expect(player(m,'p1').mana).toBe(beforeMana-3);
  if(variant==='apostle')activate(m,'p1',douman.instanceId,'uolga.douman.terrain');
  expect(doumanTerrainActivated(s,douman.instanceId,'p1')).toBe(true);
  playPair(m,'p2',[flute.instanceId,weak]);
  advanceAbilityPhase(s,'battle',s.round.roundNumber);
  if(closed){
    activate(m,'p2',flute.instanceId,CLOSE);
    expect(s.abilityRuntime!.pendingDecision?.candidates).toContain(douman.instanceId);
    expect(s.abilityRuntime!.pendingDecision?.candidates).toContain(basic);
    choose(m,'p1',[basic]);
    expect(source(m,'p1',douman.definitionId).zone).toBe('skill');
    expect(s.abilityRuntime!.cardState[douman.instanceId]).toMatchObject({active:false,faceDown:false});
    expect(s.abilityRuntime!.cardState[basic]?.active).toBe(true);
    expect(s.abilityRuntime!.events.filter(e=>e.type==='opponent_card_closed_to_one'&&e.cardInstanceId===douman.instanceId)).toHaveLength(1);
  }
  const before=player(m,'p2').vp;
  (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  const result=m.battleHistory.find(b=>b.battlefieldId==='miyama_town')!;
  expect(result.winnerPlayerIds).toEqual(['p1']);
  const abilityId=variant==='np'?'uolga.np-douman.victory':'uolga.douman.victory';
  const awards=s.abilityRuntime!.events.filter(e=>e.sourceCardId===douman.instanceId&&e.abilityId===abilityId&&e.playerId==='p2'&&e.delta===-3);
  expect(awards).toHaveLength(expected?1:0);
  expect(player(m,'p2').vp).toBe(before-expected);
});
