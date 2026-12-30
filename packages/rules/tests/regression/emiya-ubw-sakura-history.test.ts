import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase,initializeActionTurns,isDeferredAbilityRuntimeProvenanceValidForRestore } from '../../src/ability/interpreter';
import { EMIYA_UBW,EMIYA_UBW_HAND_TARGET } from '../../src/ability/emiya-ubw';
import { SAKURA_CORROSION,SAKURA_CORROSION_ABILITY } from '../../src/ability/sakura-master';
import { finishOpening,humans,dispatch } from '../acceptance/seven-roster-test-helpers';
import { clean } from './roche-draw-test-helpers';

const auth={persistenceSecret:'emiya-sakura-history',persistenceScope:'emiya-sakura-history'};
it('real Sakura corrosion transfers the physical constructed UBW, retaining prior actor and new legal construction proof',()=>{
  let room=createMatchSession({...auth,seed:72,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.sakura','master.kayneth','master.bazett','master.kiritsugu','master.shinji','master.gatou','master.irisviel'],
    startingServantIds:['servant.shakespeare','servant.emiya','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
  finishOpening(room);clean(room);let s=room.state;
  s.round.activePhase='action';s.round.roundNumber=4;s.round.prioritySeat=1;
  for(const p of s.players)p.locationId=p.id==='p1'?'miyama_town':'magic_workshop';
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],actionTurns:{version:1,round:4,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}};
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  dispatch(room,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  expect(s.cards.some(c=>c.ownerPlayerId==='p1'&&c.definitionId===SAKURA_CORROSION)).toBe(true);
  const ubw='p2-'+EMIYA_UBW;
  function realBuild(actor:string){
    s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
    s.players.find(p=>p.id===actor)!.locationId='shinto';s.players.find(p=>p.id===actor)!.mana=12;
    initializeActionTurns(s);
    dispatch(room,actor,{type:'skip_normal_move'});
    dispatch(room,actor,{type:'stage_attack_card',cardInstanceId:ubw,faceDown:false});
    const dark=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&
      s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
    expect(dark).toBeDefined();dispatch(room,actor,dark!);
    const confirmation=room.getPlayerView(actor).legalActions.find(a=>a.type==='confirm_staged_attack');
    if(!confirmation){const extra=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&
      s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));expect(extra).toBeDefined();dispatch(room,actor,extra!);}
    dispatch(room,actor,{type:'confirm_staged_attack'});
    const pending=s.abilityRuntime!.pendingDecision!;expect(pending.target.id).toBe(EMIYA_UBW_HAND_TARGET);
    dispatch(room,actor,{type:'choose_target',decisionId:pending.id,selectedIds:pending.candidates.slice(0,2)});clean(room);
    expect(s.abilityRuntime!.events.some(e=>e.type==='emiya_ubw_hand_built'&&e.sourceCardId===ubw&&e.playerId===actor)).toBe(true);
  }
  realBuild('p2');
  const vp:Record<string,number>={p1:20,p2:0,p3:30,p4:25,p5:22,p6:10,p7:5};
  for(const p of s.players){p.vp=vp[p.id]!;delete p.locationId;}
  // Preserve the genuine R4 play/receipt while letting the shared next-round boundary retire old round facts.
  s.round.activePhase='cleanup';delete s.modeState?.actionTurns;
  advanceAbilityPhase(s,'round_end',8);
  (room as unknown as {finalizeStandardRoundEnd():void}).finalizeStandardRoundEnd();
  expect(s.players.find(p=>p.id==='p2')?.status).toBe('eliminated');
  const w=s.abilityRuntime!.responseWindows.find(w=>w.event.playerId==='p2'&&w.choices.some(c=>c.abilityId===SAKURA_CORROSION_ABILITY))!;
  const choice=w.choices.find(c=>c.abilityId===SAKURA_CORROSION_ABILITY)!;
  dispatch(room,'p1',{type:'resolve_response',windowId:w.id,cardInstanceId:choice.cardInstanceId,abilityId:choice.abilityId});
  const decision=s.abilityRuntime!.pendingDecision!;
  const ordered=s.cards.filter(c=>c.ownerPlayerId==='p2'&&c.zone!=='removed_from_game'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='servant_skill');
  const index=ordered.findIndex(c=>c.instanceId===ubw);expect(index).toBeGreaterThanOrEqual(0);
  dispatch(room,'p1',{type:'choose_target',decisionId:decision.id,selectedIds:[decision.candidates[index]!]});clean(room);
  expect(s.cards.find(c=>c.instanceId===ubw)).toMatchObject({ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill'});
  room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
  advanceAbilityPhase(s,'action',9);realBuild('p1');
  const receipts=s.abilityRuntime!.events.filter(e=>e.type==='emiya_ubw_hand_built'&&e.sourceCardId===ubw);
  expect(receipts.map(e=>e.playerId)).toEqual(['p2','p1']);
  expect(new Set(receipts.map(e=>e.details?.playSequence)).size).toBe(2);
  room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
  expect(isDeferredAbilityRuntimeProvenanceValidForRestore(s)).toBe(true);
  const forged=structuredClone(s);
  const old=forged.abilityRuntime!.events.find(e=>e.type==='emiya_ubw_hand_built'&&e.sourceCardId===ubw&&e.playerId==='p2')!;
  const resolved=forged.abilityRuntime!.events.find(e=>e.type==='effect_resolved'&&e.triggerEventId===old.triggerEventId&&e.abilityId===old.abilityId)!;
  old.playerId='p3';old.visibility='p3';resolved.playerId='p3';
  expect(isDeferredAbilityRuntimeProvenanceValidForRestore(forged)).toBe(false);
},60000);
