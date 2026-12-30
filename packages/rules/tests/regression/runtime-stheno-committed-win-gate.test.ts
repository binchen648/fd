import { describe, expect, it, vi } from 'vitest';
import { advanceAbilityPhase, initializeActionTurns, getLegalActions, processAbilityEvent, collectTriggeredAbilities, skillCurrentlyFaceUp } from '../../src/ability/interpreter';
import { restoreMatchSession } from '../../src/match-session';
import type { AbilityEvent } from '../../src/ability/types';
import { doHasProcessedEvent } from '../../src/do-incremental-capture';
import { createPostOpeningSession, dispatch, choose, humans, type Session } from '../acceptance/seven-roster-test-helpers';

const STHENO='servant.stheno.skill.sc-stheno-2';
const DECLARE='goddess-smile-win-reward';
const SETTLE=DECLARE+'.settle';
const ASTOLFO='servant.astolfo.skill.sc-astolfo-3';
const CLOSE=ASTOLFO+'.casseur-de-logistille';
const auth={persistenceSecret:'stheno-committed-win-1230',persistenceScope:'stheno-committed-win-1230'};
const card=(m:Session,actor:string,id:string)=>m.state.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===id)!;
const player=(m:Session,actor:string)=>m.state.players.find(p=>p.id===actor)!;
const command=(id:string)=>({type:'activate_ability' as const,cardInstanceId:id,abilityId:DECLARE});
function priority(m:Session,actor:string){m.state.round.prioritySeat=player(m,actor).seat;}
function use(m:Session,actor:string,abilityId:string) {
  const action=getLegalActions(m.state,actor).find(a=>a.type==='activate_ability'&&a.abilityId===abilityId);
  expect(action,abilityId).toBeDefined();
  if(action?.type!=='activate_ability')throw new Error('Missing activation '+abilityId);
  dispatch(m,actor,{type:'activate_ability',cardInstanceId:action.cardInstanceId,abilityId:action.abilityId});
}
function play(m:Session,actor:string,source:string,second?:string) {
  priority(m,actor);
  dispatch(m,actor,{type:'skip_normal_move'});
  const view=()=>m.getPlayerView(actor).legalActions;
  const stage=view().find(a=>a.type==='stage_attack_card'&&a.cardInstanceId===source&&!a.faceDown);
  if(stage?.type!=='stage_attack_card')throw new Error('Missing native source');
  dispatch(m,actor,{type:'stage_attack_card',cardInstanceId:stage.cardInstanceId,faceDown:false});
  const supplement=view().find(a=>a.type==='stage_attack_card'&&(second?a.cardInstanceId===second&&!a.faceDown:a.faceDown));
  if(supplement?.type!=='stage_attack_card')throw new Error('Missing second legal attack');
  dispatch(m,actor,{type:'stage_attack_card',cardInstanceId:supplement.cardInstanceId,faceDown:!!supplement.faceDown});
  dispatch(m,actor,{type:'confirm_staged_attack'});
}
function close(m:Session,sourceId:string){
  const mana=player(m,'p2').mana;
  priority(m,'p2');use(m,'p2',CLOSE);
  expect(m.getPlayerView('p2').pendingDecision?.candidates).toContain(sourceId);
  choose(m,'p2',[sourceId]);
  // Goddess Smile's actual printed cost is zero, thus no volunteer funding.
  expect(m.state.abilityRuntime!.pendingDecision).toBeUndefined();
  expect(m.state.cards.find(c=>c.instanceId===sourceId)?.zone).toBe('skill');
  expect(m.state.abilityRuntime!.cardState[sourceId]).toMatchObject({active:false,faceDown:false});
  expect(skillCurrentlyFaceUp(m.state,m.state.cards.find(c=>c.instanceId===sourceId)!)).toBe(true);
  expect(player(m,'p2').mana).toBe(mana);
}
function setup(losing=false,tied=false){
  const m=createPostOpeningSession({persistenceSecret:auth.persistenceSecret,persistenceScope:auth.persistenceScope,seed:20260904,preserveRosterOrder:true,humanPlayerIds:humans,
    startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
    startingServantIds:['servant.stheno','servant.astolfo','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
  const s=m.state;
  // A bounded legal action-stage fixture: no declaration, attack facts, combat
  // results or power modifiers are injected. All affected cards actually play.
  Object.assign(s.round,{activePhase:'action',prioritySeat:1,startingSeat:1});
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[],terrainAssignments:{miyama_town:['p1','p2']}});
  for(const p of s.players) {p.locationId=p.id==='p1'||p.id==='p2'?'miyama_town':p.id==='p7'?'recon':'magic_workshop';p.mana=20;p.vp=20;}
  const hand=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='hand');
  const base=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId===(tied?'card.carda2':'card.carda3')&&['hand','deck'].includes(c.zone))!;
  expect(base).toBeDefined();
  if(base.zone==='deck'){
    expect(hand.length).toBeGreaterThan(0);
    hand[0]!.zone='deck';base.zone='hand';
    for(const c of [hand[0]!,base])c.visibility={scope:'owner_only',ownerPlayerId:'p1'};
  }
  initializeActionTurns(s);
  const sourceId=card(m,'p1',STHENO).instanceId;
  play(m,'p1',sourceId,base.instanceId);
  // 4 physical basic power + 3 terrain + 2 lawful command-spell power > 7 + 1 terrain.
  // Test settlement receipts independently of the seal's own VP reward.
  if(!losing)use(m,'p1','command-spell.power-victory');
  play(m,'p2',card(m,'p2',ASTOLFO).instanceId);
  expect(s.abilityRuntime!.attackPlayFacts).toContainEqual(expect.objectContaining({instanceId:sourceId,playerId:'p1',round:s.round.roundNumber,faceDown:false}));
  advanceAbilityPhase(s,'battle',s.round.roundNumber);
  priority(m,'p1');
  return {m,sourceId};
}
describe('Stheno later victory reward requires its currently active attack',()=>{
  it.each(['live','never-declared','closed-before-declare','declared-then-closed','closed-and-restored','closed-and-lost','closed-and-tied'] as const)('%s',mode=>{
    let {m,sourceId}=setup(mode==='closed-and-lost',mode==='closed-and-tied');
    if(mode==='closed-before-declare'){
      close(m,sourceId);priority(m,'p1');
      expect(getLegalActions(m.state,'p1')).not.toContainEqual(command(sourceId));
      const before=JSON.stringify(m.state);
      expect(m.dispatchPlayerAction('p1',command(sourceId)).ok).toBe(false);
      expect(JSON.stringify(m.state)).toBe(before);
    } else if(mode!=='never-declared'){
      const before=player(m,'p1').vp;
      use(m,'p1',DECLARE);
      expect(player(m,'p1').vp).toBe(before);
      expect(m.state.abilityRuntime!.usedAbilities[sourceId+':'+DECLARE]).toBe(m.state.round.roundNumber);
      expect(m.state.abilityRuntime!.abilityUsage['phase_action:'+m.state.round.roundNumber+':'+sourceId+':'+DECLARE]).toBe(1);
      if(mode!=='live')close(m,sourceId);
    }
    if(mode==='closed-and-restored'){
      const saved=m.serializeSession();
      expect(saved.deferredRuntimeStateSeal).toBeDefined();
      const altered=structuredClone(saved);
      altered.state.abilityRuntime!.usedAbilities[sourceId+':'+DECLARE]++;
      expect(()=>restoreMatchSession(altered,auth)).toThrow();
      m=restoreMatchSession(saved,auth);
    }
    // Observe the real result before cleanup, regardless of whether its
    // ordinary delayed reward remains eligible. No synthetic result or
    // replacement of production settlement.
    let resultBoundary: {state:Session['state']; event:AbilityEvent} | undefined;
    const runner=m as unknown as {resolveBattlePhase():void;
      resolveAutomatic(state:Session['state'],stage:string,settle:()=>unknown):unknown};
    if(mode==='closed-and-restored'||mode==='live'){
      const original=runner.resolveAutomatic.bind(runner);
      const observer=vi.spyOn(runner,'resolveAutomatic').mockImplementation((state,stage,settle)=>{
        const root=state.abilityRuntime?.pendingPostBattleEvents?.[0];
        const value=original(state,stage,settle);
        if(root?.type==='after_battle_result_determined' && root.battleResult?.winners?.includes('p1') &&
            doHasProcessedEvent(m.state.abilityRuntime!.processedEvents,root.id+':win:p1')){
          resultBoundary={state:structuredClone(m.state),event:{...structuredClone(root),
            id:root.id+':win:p1',type:'after_controller_wins_battle',playerId:'p1'}};
        }
        return value;
      });
      try {runner.resolveBattlePhase();} finally {observer.mockRestore();}
      expect(resultBoundary).toBeDefined();
    } else runner.resolveBattlePhase();
    const result=m.battleHistory.find(b=>b.battlefieldId==='miyama_town')!;
    expect([...result.winnerPlayerIds].sort()).toEqual(mode==='closed-and-tied'?['p1','p2']:[mode==='closed-and-lost'?'p2':'p1']);
    if(mode==='closed-and-tied'){
      // Neither the delayed personal reward nor the continuous distribution
      // passive survives source closure. Both tied winners split the real pool.
      expect(result.competitionVpPool).toBeGreaterThan(1);
      expect(result.baseVpPerWinner).toBe(Math.ceil((result.eventVpPool!+result.competitionVpPool!)/2));
    }
    const receipt=()=>m.state.abilityRuntime!.events.filter(e=>e.type==='victory_points_adjusted'&&e.sourceCardId===sourceId&&e.abilityId===SETTLE&&e.playerId==='p1');
    const eligible=mode==='live';
    expect(receipt().map(e=>e.delta)).toEqual(eligible?[4]:[]);
    expect(m.state.abilityRuntime!.usedAbilities[sourceId+':'+SETTLE]===m.state.round.roundNumber).toBe(eligible);
    if(mode==='closed-and-restored'||mode==='live'){
      m=restoreMatchSession(m.serializeSession(),auth);
      const vp=player(m,'p1').vp;
      const actualEvent=resultBoundary!.event;
      processAbilityEvent(m.state,actualEvent);
      expect(player(m,'p1').vp).toBe(vp);
      expect(receipt().map(e=>e.delta)).toEqual(eligible?[4]:[]);
      // Once already paid, neither a subsequent loss of source nor replay
      // revokes the actual receipt. This read-only result-boundary copy is
      // also the independent live/closed eligibility oracle below.
      // Negative read-only gate contracts use independently cloned actual
      // results, never synthetic declarations as a positive path. Remove
      // only the completed marker to probe each rejected historical claim.
      const eligibleProbe=structuredClone(resultBoundary!.state);
      delete eligibleProbe.abilityRuntime!.usedAbilities[sourceId+':'+SETTLE];
      expect(collectTriggeredAbilities(eligibleProbe,actualEvent).some(a=>a.cardInstanceId===sourceId&&a.abilityId===SETTLE)).toBe(eligible);
      if(eligible){
        // Isolate the current source predicate on an authentic live winning
        // frame before cleanup; the declaration and result remain unchanged.
        for(const loss of ['closed','face-down','removed','discard'] as const){
          const inactive=structuredClone(eligibleProbe);
          const src=inactive.cards.find(c=>c.instanceId===sourceId)!;
          if(loss==='closed'){src.zone='skill';inactive.abilityRuntime!.cardState[sourceId]!.active=false;}
          if(loss==='face-down')inactive.abilityRuntime!.cardState[sourceId]!.faceDown=true;
          if(loss==='removed')src.zone='removed_from_game';
          if(loss==='discard')src.zone='discard';
          expect(collectTriggeredAbilities(inactive,actualEvent).some(a=>a.cardInstanceId===sourceId&&a.abilityId===SETTLE),loss).toBe(false);
        }
        for(const corrupt of ['no-declaration','no-count','wrong-controller','wrong-round','wrong-result','bad-identity','bad-type','bad-shape'] as const){
          const invalid=structuredClone(eligibleProbe),rt=invalid.abilityRuntime!;
          if(corrupt==='no-declaration')delete rt.usedAbilities[sourceId+':'+DECLARE];
          if(corrupt==='no-count')delete rt.abilityUsage['phase_action:'+invalid.round.roundNumber+':'+sourceId+':'+DECLARE];
          if(corrupt==='wrong-controller')invalid.cards.find(c=>c.instanceId===sourceId)!.controllerPlayerId='p2';
          if(corrupt==='wrong-round')invalid.round.roundNumber++;
          if(corrupt==='bad-identity')rt.pack.cards[STHENO]!.id='servant.other.skill.other-red';
          if(corrupt==='bad-type')rt.pack.cards[STHENO]!.cardType='master_skill';
          if(corrupt==='bad-shape')rt.pack.cards[STHENO]!.abilities.find(a=>a.id===SETTLE)!.effects[0]!.amount=5;
          const event=corrupt==='wrong-result'?{...actualEvent,resultId:'unrecorded-result'}:actualEvent;
          expect(collectTriggeredAbilities(invalid,event).some(a=>a.cardInstanceId===sourceId&&a.abilityId===SETTLE),corrupt).toBe(false);
        }
        return;
      }
      for(const corrupt of ['no-declaration','no-count','no-play','wrong-controller','wrong-owner','generated','face-down','removed','wrong-round','wrong-result','bad-identity','bad-type','bad-shape'] as const){
        const probe=structuredClone(resultBoundary!.state);
        const rt=probe.abilityRuntime!, src=probe.cards.find(c=>c.instanceId===sourceId)!;
        delete rt.usedAbilities[sourceId+':'+SETTLE];
        if(corrupt==='no-declaration')delete rt.usedAbilities[sourceId+':'+DECLARE];
        if(corrupt==='no-count')delete rt.abilityUsage['phase_action:'+probe.round.roundNumber+':'+sourceId+':'+DECLARE];
        if(corrupt==='no-play')rt.attackPlayFacts=rt.attackPlayFacts!.filter(f=>f.instanceId!==sourceId);
        if(corrupt==='wrong-controller')src.controllerPlayerId='p2';
        if(corrupt==='wrong-owner')src.ownerPlayerId='p2';
        if(corrupt==='generated')src.generatedBy='copy-provenance';
        if(corrupt==='face-down')rt.cardState[sourceId]!.faceDown=true;
        if(corrupt==='removed')src.zone='removed_from_game';
        if(corrupt==='wrong-round')probe.round.roundNumber++;
        if(corrupt==='bad-identity')rt.pack.cards[STHENO]!.id='servant.other.skill.other-red';
        if(corrupt==='bad-type')rt.pack.cards[STHENO]!.cardType='master_skill';
        if(corrupt==='bad-shape')rt.pack.cards[STHENO]!.abilities.find(a=>a.id===SETTLE)!.effects[0]!.amount=5;
        const event=corrupt==='wrong-result'?{...actualEvent,resultId:'unrecorded-result'}:actualEvent;
        expect(collectTriggeredAbilities(probe,event).some(a=>a.cardInstanceId===sourceId&&a.abilityId===SETTLE),corrupt).toBe(false);
      }
    }
  });
});
