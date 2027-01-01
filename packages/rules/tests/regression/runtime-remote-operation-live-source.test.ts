import { expect, it } from 'vitest';
import { advanceAbilityPhase, getLegalActions, initializeActionTurns } from '../../src/ability/interpreter';
import { createOpponentCloseToOnePersistenceSecret, createOpponentCloseToOnePersistenceScope } from '../../src/ability/opponent-close-to-one-authority';
import { restoreMatchSession } from '../../src/match-session';
import { choose, createPostOpeningSession, dispatch, humans, type Session } from '../acceptance/seven-roster-test-helpers';

const REMOTE='basic.preparation', DECLARE=REMOTE+'.win-bonus', TERRAIN=REMOTE+'.ranged-operation';
const FLUTE='servant.astolfo.skill.sc-astolfo-1';
const CLOSE='panic-flute-close-to-one';
const auth={persistenceSecret:createOpponentCloseToOnePersistenceSecret(),persistenceScope:createOpponentCloseToOnePersistenceScope()};
const player=(m:Session,id:string)=>m.state.players.find(p=>p.id===id)!;
function priority(m:Session,id:string){m.state.round.prioritySeat=player(m,id).seat;}
function activate(m:Session,id:string,source:string,abilityId:string){
  priority(m,id);
  const cmd={type:'activate_ability' as const,cardInstanceId:source,abilityId};
  expect(getLegalActions(m.state,id)).toContainEqual(expect.objectContaining(cmd));
  dispatch(m,id,cmd);
}
function arrangedHand(m:Session,actor:string,definitions:string[]){
  const s=m.state, selected:string[]=[];
  for(const def of definitions){
    const chosen=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===def&&
      ['hand','deck'].includes(c.zone)&&!selected.includes(c.instanceId))!;
    expect(chosen).toBeDefined();
    selected.push(chosen.instanceId);
  }
  for(const id of selected){
    const card=s.cards.find(c=>c.instanceId===id)!;
    if(card.zone==='deck'){
      const spare=s.cards.find(c=>c.ownerPlayerId===actor&&c.zone==='hand'&&!selected.includes(c.instanceId))!;
      expect(spare).toBeDefined();
      spare.zone='deck';card.zone='hand';
      for(const c of [spare,card])c.visibility={scope:'owner_only',ownerPlayerId:actor};
    }
  }
  return selected;
}
function play(m:Session,id:string,ids:string[]){
  priority(m,id);
  dispatch(m,id,{type:'skip_normal_move'});
  for(const cardInstanceId of ids){
    const cmd={type:'stage_attack_card' as const,cardInstanceId,faceDown:false};
    expect(m.getPlayerView(id).legalActions.some(a=>a.type==='stage_attack_card'&&a.cardInstanceId===cardInstanceId&&!a.faceDown)).toBe(true);
    dispatch(m,id,cmd);
  }
  dispatch(m,id,{type:'confirm_staged_attack'});
  for(const instanceId of ids)expect(m.state.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({instanceId,playerId:id,faceDown:false}));
}

it.each([[1,false,2],[1,true,0],[2,false,4],[2,true,2]] as const)(
  '%i played Remote Operations, real close=%s yields %i VP bonus', (count,closed,expected)=>{
  let m=createPostOpeningSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,
    seed:20260904,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.stheno','servant.astolfo','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
  const s=m.state;
  Object.assign(s.round,{activePhase:'action',startingSeat:1,prioritySeat:1});
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],currentSituationIsClimax:false,terrainAssignments:{miyama_town:['p1','p2']}});
  for(const p of s.players){p.mana=20;p.vp=20;p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':p.id==='p7'?'recon':'magic_workshop';}
  const pair=arrangedHand(m,'p1',[REMOTE,count===2?REMOTE:'card.carda3']);
  const remotes=pair.slice(0,count);
  const flute=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId===FLUTE)!.instanceId;
  const weak=arrangedHand(m,'p2',['card.cardq1'])[0]!;
  initializeActionTurns(s);
  play(m,'p1',pair);
  for(const id of remotes)activate(m,'p1',id,TERRAIN);
  play(m,'p2',[flute,weak]);
  advanceAbilityPhase(s,'battle',s.round.roundNumber);
  for(const id of remotes)activate(m,'p1',id,DECLARE);
  if(closed){
    activate(m,'p2',flute,CLOSE);
    const d=s.abilityRuntime!.pendingDecision!;
    expect(d).toMatchObject({controllerId:'p1',target:{id:'frozen_non_residual_attack_to_keep'}});
    expect([...d.candidates].sort()).toEqual([...pair].sort());
    choose(m,'p1',[pair[1]!]);
    expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
    // Closing a basic is a real dark inactive attack in the same physical
    // area, not a duplicate or a removed history record.
    expect(s.cards.find(c=>c.instanceId===pair[0])?.zone).toBe('attack_area');
    expect(s.abilityRuntime!.cardState[pair[0]!]).toMatchObject({active:false,faceDown:true});
    expect(s.abilityRuntime!.cardState[pair[1]!]).toMatchObject({active:true,faceDown:false});
    expect(s.abilityRuntime!.usedAbilities[pair[0]+':'+DECLARE]).toBe(s.round.roundNumber);
  }
  m=restoreMatchSession(m.serializeSession(),auth);
  (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  const result=m.battleHistory.find(b=>b.battlefieldId==='miyama_town')!;
  expect(result.winnerPlayerIds).toEqual(['p1']);
  const bonus=result.vpAdjustments?.filter(row=>row.playerId==='p1'&&row.label==='basic.preparation.win_bonus').map(row=>row.delta)??[];
  expect(bonus).toEqual(expected?[expected]:[]);
  const before=player(m,'p1').vp,history=structuredClone(m.battleHistory);
  m=restoreMatchSession(m.serializeSession(),auth);
  expect(player(m,'p1').vp).toBe(before);
  expect(m.battleHistory).toEqual(history);
});

it.each([false,true])('retires a genuinely armed Medusa pending defeat only when Astolfo closes that source before battlefield settlement (closed=%s)',closed=>{
  let m=createPostOpeningSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,
    seed:20260904,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.medusa','servant.astolfo','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
  const s=m.state;
  Object.assign(s.round,{activePhase:'action',startingSeat:1,prioritySeat:1});
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],currentSituationIsClimax:false,terrainAssignments:{miyama_town:['p2','p1']}});
  for(const p of s.players){p.mana=20;p.vp=20;p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':p.id==='p7'?'recon':'magic_workshop';}
  const eyes=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.medusa.skill.sc-medusa-2')!.instanceId;
  const basic=arrangedHand(m,'p1',['card.cardb1'])[0]!;
  const flute=s.cards.find(c=>c.ownerPlayerId==='p2'&&c.definitionId===FLUTE)!.instanceId;
  const other=arrangedHand(m,'p2',['card.cardb2'])[0]!;
  initializeActionTurns(s);
  play(m,'p1',[eyes,basic]);
  activate(m,'p1',eyes,'sc-medusa-2.petrifying-mystic-eyes');
  play(m,'p2',[flute,other]);
  advanceAbilityPhase(s,'battle',s.round.roundNumber);
  expect(s.abilityRuntime!.pendingPreBattleDefeats).toContainEqual(expect.objectContaining({sourceCardId:eyes,targetPlayerIds:['p2']}));
  if(closed){
    activate(m,'p2',flute,CLOSE);
    choose(m,'p1',[basic]);
    expect(s.cards.find(c=>c.instanceId===eyes)?.zone).toBe('skill');
    expect(s.abilityRuntime!.cardState[eyes]?.active).toBe(false);
    expect(s.abilityRuntime!.events.filter(e=>e.type==='opponent_card_closed_to_one'&&e.cardInstanceId===eyes)).toHaveLength(1);
    const journal=(viewer:string)=>m.projectToClientState(viewer).logs.flatMap(log=>Array.isArray(log.payload?.tableJournal)?log.payload.tableJournal:[]);
    for(const viewer of ['p1','p2','spectator:medusa']){
      const rows=journal(viewer).filter(row=>row.actor==='p2'&&row.source===flute&&row.players?.includes('p1'));
      expect(rows).toHaveLength(1);
      expect(JSON.stringify(rows)).not.toMatch(/selectedIds|candidates|pendingPreBattleDefeats/);
    }
  }
  expect(s.abilityRuntime!.pendingPreBattleDefeats?.some(e=>e.sourceCardId===eyes)).toBe(!closed);
  m=restoreMatchSession(m.serializeSession(),auth);
  expect(m.state.abilityRuntime!.pendingPreBattleDefeats?.some(e=>e.sourceCardId===eyes)).toBe(!closed);
  (m as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
  const result=m.battleHistory.find(x=>x.battlefieldId==='miyama_town')!;
  expect(result.participantBreakdowns!.find(x=>x.playerId==='p2')?.effectivePower).toBe(7);
  expect(result.winnerPlayerIds).toEqual([closed?'p2':'p1']);
  const history=structuredClone(m.battleHistory);
  m=restoreMatchSession(m.serializeSession(),auth);
  expect(m.battleHistory).toEqual(history);
});
