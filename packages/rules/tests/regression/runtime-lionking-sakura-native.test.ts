import { expect,it } from 'vitest';
import { createMatchSession,restoreMatchSession } from '../../src/match-session';
import { advanceAbilityPhase,initializeActionTurns,isDeferredAbilityRuntimeProvenanceValidForRestore,calculateCardPower } from '../../src/ability/interpreter';
import {LIONKING_NP,validLionKingRemovalHistory,validLionKingBlessingHistory} from '../../src/ability/lionking-removal-history';
import {getEffectiveCardAttributes} from '../../src/ability/card-instance-state';
import {getEventPrintedReward} from '../../src/ability/event-printed-reward';
import {readPhysicalEventDeck,writePhysicalEventDeck} from '../../src/ability/borrowed-event-identity';
import {refreshDerivedCardPlayForbids} from '../../src/ability/color-token';
import { SAKURA_CORROSION,SAKURA_CORROSION_ABILITY } from '../../src/ability/sakura-master';
import { finishOpening,humans,dispatch } from '../acceptance/seven-roster-test-helpers';
import { clean } from './roche-draw-test-helpers';

const auth={persistenceSecret:'lionking-sakura-history',persistenceScope:'lionking-sakura-history'};
it.each(['np','roundTable'] as const)('real Sakura corrosion transfers the actual revealed Lion King skill, with its legal current and historical effects (%s)',(kind)=>{
  let room=createMatchSession({...auth,seed:72,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerIds:humans,
    startingMasterIds:['master.sakura','master.kayneth','master.bazett','master.kiritsugu','master.shinji','master.gatou','master.irisviel'],
    startingServantIds:['servant.shakespeare','servant.lionking','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
  finishOpening(room);clean(room);let s=room.state;
  s.round.activePhase='action';s.round.roundNumber=4;s.round.prioritySeat=1;
  for(const p of s.players)p.locationId=p.id==='p1'?'miyama_town':'magic_workshop';
  s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
  s.modeState={...s.modeState,cardPlayForbids:[],closedLocations:[],actionTurns:{version:1,round:4,byPlayer:{p1:{movement:'skipped',regularPlay:'pending'}}}};
  const source=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.shakespeare.skill.sc-shakespeare-2')!;
  dispatch(room,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-shakespeare-2.role-reversal'});
  expect(s.cards.some(c=>c.ownerPlayerId==='p1'&&c.definitionId===SAKURA_CORROSION)).toBe(true);
  const np='p2-'+LIONKING_NP;
  function realPlay(actor:string){
    s.round.prioritySeat=s.players.find(p=>p.id===actor)!.seat;
    s.players.find(p=>p.id===actor)!.locationId='shinto';s.players.find(p=>p.id===actor)!.mana=12;
    initializeActionTurns(s);
    dispatch(room,actor,{type:'skip_normal_move'});
    dispatch(room,actor,{type:'stage_attack_card',cardInstanceId:np,faceDown:false});
    const dark=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&
      s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));
    expect(dark).toBeDefined();dispatch(room,actor,dark!);
    const confirmation=room.getPlayerView(actor).legalActions.find(a=>a.type==='confirm_staged_attack');
    if(!confirmation){const extra=room.getPlayerView(actor).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown&&
      s.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'));expect(extra).toBeDefined();dispatch(room,actor,extra!);}
    dispatch(room,actor,{type:'confirm_staged_attack'});
    clean(room);
    expect(s.abilityRuntime!.cardState[np]).toMatchObject({active:true,faceDown:false,playedRound:s.round.roundNumber});
  }
  realPlay('p2');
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
  const inherited=kind==='np'?np:'p2-servant.lionking.skill.sc-lionking-1';const index=ordered.findIndex(c=>c.instanceId===inherited);expect(index).toBeGreaterThanOrEqual(0);
  dispatch(room,'p1',{type:'choose_target',decisionId:decision.id,selectedIds:[decision.candidates[index]!]});clean(room);
  expect(s.cards.find(c=>c.instanceId===inherited)).toMatchObject({ownerPlayerId:'p1',controllerPlayerId:'p1',zone:'skill'});
  room=restoreMatchSession(room.serializeSession(),auth);s=room.state;
  if(kind==='roundTable'){
    advanceAbilityPhase(s,'advance',9);s.round.prioritySeat=s.players[0]!.seat;s.players[0]!.mana=12;
    expect(s.cards.find(c=>c.instanceId===inherited)?.visibility.scope).toBe('public');
    dispatch(room,'p1',{type:'activate_ability',cardInstanceId:inherited,abilityId:'sc-lionking-1.blessing-of-world-end'});
    expect(validLionKingBlessingHistory(s)).toBe(true);
    advanceAbilityPhase(s,'action',9);s.round.prioritySeat=s.players[0]!.seat;for(const p of s.players)p.locationId=p.id==='p1'?'miyama_town':'magic_workshop';
    const luck=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='basic.luck'&&['hand','deck'].includes(c.zone))!;
    expect(luck).toBeDefined();if(luck.zone==='deck'){luck.zone='hand';luck.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
    initializeActionTurns(s);dispatch(room,'p1',{type:'skip_normal_move'});
    dispatch(room,'p1',{type:'stage_attack_card',cardInstanceId:luck.instanceId});
    for(let i=0;i<2&&!room.getPlayerView('p1').legalActions.some(a=>a.type==='confirm_staged_attack');i++){
      const dark=room.getPlayerView('p1').legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown);expect(dark).toBeDefined();dispatch(room,'p1',dark!);
    }
    dispatch(room,'p1',{type:'confirm_staged_attack'});s.round.activePhase='battle';
    expect(getEffectiveCardAttributes(s,luck.instanceId,'miyama_town')).toEqual(expect.arrayContaining(['\u529b\u91cf','\u8fc5\u6377','\u9b54\u672f','\u5e78\u8fd0','\u5b9d\u5177']));
    expect(calculateCardPower(s,luck.instanceId,-3,'miyama_town').value).toBe(calculateCardPower(s,luck.instanceId,0,'miyama_town').value);
    return;
  }
  const deck=readPhysicalEventDeck(s),pack=s.abilityRuntime!.pack;
  const drawAt=deck.findIndex(row=>getEventPrintedReward(pack,row.eventCardId).kind==='fixed'&&!pack.eventCatalog?.[row.eventCardId]?.returnsToEventDeck&&!pack.eventCatalog?.[row.eventCardId]?.forbiddenAttributes?.length);
  expect(drawAt).toBeGreaterThanOrEqual(0);const draw=deck[drawAt]!;writePhysicalEventDeck(s,[draw,...deck.filter((_,i)=>i!==drawAt)]);
  expect((room as unknown as {startNextRound():boolean}).startNextRound()).toBe(true);
  for(let i=0;i<16&&s.round.activePhase==='round_start';i++){clean(room);room.advanceToNextDecision();}clean(room);
  expect(s.eventPlacements.some(e=>e.eventCardId===draw.eventCardId&&e.locationId==='miyama_town')).toBe(true);
  s.currentSituationCardId='situation.turning_point';s.currentSituationModifiers=[];delete s.currentSituationColorToken;refreshDerivedCardPlayForbids(s);
  advanceAbilityPhase(s,'action',9);realPlay('p1');
  for(const p of s.players)p.locationId=p.id==='p1'||p.id==='p3'?'miyama_town':'magic_workshop';
  s.round.activePhase='battle';(room as unknown as {resolveBattlePhase():void}).resolveBattlePhase();clean(room);
  expect(s.eventOutsideGame).toContain(draw.eventCardId);
  expect(s.abilityRuntime!.events.some(e=>e.type==='lionking_removed_event_vp_updated'&&e.sourceCardId===np&&e.playerId==='p1')).toBe(true);
  const proofs=s.abilityRuntime!.events.filter(e=>e.type==='lionking_formal_play_committed'&&e.sourceCardId===np);
  expect(proofs.map(e=>e.playerId)).toEqual(['p2','p1']);
  room=restoreMatchSession(room.serializeSession(),auth);s=room.state;expect(validLionKingRemovalHistory(s)).toBe(true);
  const old=s.abilityRuntime!.events.find(e=>e.type==='lionking_formal_play_committed'&&e.sourceCardId===np&&e.playerId==='p2')!;
  old.playerId='p3';expect(validLionKingRemovalHistory(s)).toBe(false);
},60000);