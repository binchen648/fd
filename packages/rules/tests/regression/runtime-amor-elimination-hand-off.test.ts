import { describe, expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import type { AbilityCommand } from '../../src/ability/types';
import { getLegalActions } from '../../src/ability/interpreter';
import { rulerSealMovementLocked } from '../../src/core/rule-overrides';
import { MatchSession, restoreMatchSession } from '../../src/match-session';

const auth={persistenceSecret:'amor-elimination-regression',persistenceScope:'amor-elimination'};
const bindingCard='servant.amor.skill.sc-amor-1';
const goldenArrow='servant.amor.skill.sc-amor-2';
const love='servant.amor.skill.sc-amor-3';
const loveId='sc-amor-3.lords-love';
const servants=['servant.ozymandias','servant.amor','servant.leonidas'];
const masters=['master.alice','master.bazett','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou'];
function send(m:MatchSession,id:string,action:AbilityCommand) {
  const out=m.dispatchPlayerAction(id,action);
  expect(out.ok,JSON.stringify(out.rejection)).toBe(true);
}
function setup(secondCard=love,round=8,holders=['p3','p4']) {
  const others=Object.entries(pack.rules.decks).filter(([id,deck])=>deck.length===12&&!servants.includes(id)).slice(0,4).map(([id])=>id);
  const m=new MatchSession({...auth,seed:17,preserveRosterOrder:true,
    startingMasterIds:masters,startingServantIds:[...servants,...others],humanPlayerIds:masters.map((_,i)=>'p'+(i+1))});
  const s=m.state;
  for (let i=0;i<24;i++) {
    const {pendingDecision:d,responseWindows:[w]}=s.abilityRuntime!;
    if (!d&&!w) break;
    if (d) send(m,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else send(m,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  Object.assign(s.round,{roundNumber:round,activePhase:'action',prioritySeat:2});
  s.eventPlacements=[];s.currentSituationModifiers=[];
  s.modeState={...s.modeState,closedLocations:[],cardPlayForbids:[]};
  for (const p of s.players) {p.locationId='miyama_town';p.mana=12;p.vp=20;}
  send(m,'p2',{type:'skip_normal_move'});
  send(m,'p2',{type:'stage_attack_card',cardInstanceId:'p2-'+bindingCard});
  if (secondCard) send(m,'p2',{type:'stage_attack_card',cardInstanceId:'p2-'+secondCard});
  else send(m,'p2',getLegalActions(s,'p2').find(a=>a.type==='stage_attack_card'&&a.faceDown)!);
  send(m,'p2',{type:'confirm_staged_attack'});
  send(m,'p2',{type:'activate_ability',cardInstanceId:'p2-'+bindingCard,abilityId:'sc-amor-1.ruler-binding'});
  send(m,'p2',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:holders});
  return m;
}
function finish(m:MatchSession,eliminated:string[]) {
  const s=m.state;
  for (const p of s.players) if (eliminated.includes(p.id)) p.vp=7;
  s.round.activePhase='battle';
  // Route through production cleanup and standard VP elimination, not a fabricated ability event.
  (m as unknown as {finishBattleRound():void}).finishBattleRound();
}
function loveChoice(m:MatchSession,holder:string,recipient:string) {
  const d=m.state.abilityRuntime!.pendingDecision!;
  expect(d.context).toMatchObject({abilityId:loveId,event:{playerId:holder}});
  expect(d.candidates).not.toContain(holder);
  expect(d.candidates).not.toContain('p2');
  expect(m.getPlayerView('p3').pendingDecision).toBeUndefined();
  expect(m.projectToClientState('spectator:amor-check').view.pendingDecision).toBeUndefined();
  const wrong={type:'choose_target',decisionId:d.id,selectedIds:['p2']} as const;
  expect(m.dispatchPlayerAction('p2',{...wrong,selectedIds:[...wrong.selectedIds]}).ok).toBe(false);
  send(m,'p2',{type:'choose_target',decisionId:d.id,selectedIds:[recipient]});
}
describe('Amor original Ruler Noble Phantasms',()=>{
  it('offers two different seal effects only for Golden Arrow and moves to Amor before installing the lock',()=>{
    const m=setup(goldenArrow,1), s=m.state;
    s.players.find(p=>p.id==='p3')!.locationId='shinto';
    const seal=s.abilityRuntime!.rulerSealBindings.find(b=>b.boundPlayerId==='p3')!;
    send(m,'p2',{type:'use_ruler_seal_binding',bindingId:seal.id});
    const d=m.getPlayerView('p2').pendingDecision!;
    expect(d).toMatchObject({min:1,max:2});
    expect(m.getPlayerView('p3').pendingDecision).toBeUndefined();
    expect(m.dispatchPlayerAction('p2',{type:'choose_target',decisionId:d.id,selectedIds:['move','move']}).ok).toBe(false);
    expect(s.abilityRuntime!.rulerSealBindings.find(b=>b.id===seal.id)?.spent).toBe(false);
    send(m,'p2',{type:'choose_target',decisionId:d.id,selectedIds:['move','lock_movement']});
    expect(s.players.find(p=>p.id==='p3')!.locationId).toBe('miyama_town');
    expect(rulerSealMovementLocked(s,'p3')).toBe(true);
    expect(s.abilityRuntime!.rulerSealBindings.filter(b=>b.spent).map(b=>b.id)).toEqual([seal.id]);

    const control=setup(love,1);
    control.state.cards.find(c=>c.definitionId===goldenArrow)!.zone='hand';
    const plain=control.state.abilityRuntime!.rulerSealBindings.find(b=>b.boundPlayerId==='p3')!;
    send(control,'p2',{type:'use_ruler_seal_binding',bindingId:plain.id});
    const pending=control.getPlayerView('p2').pendingDecision!;
    expect(pending).toMatchObject({min:1,max:1});
    expect(control.dispatchPlayerAction('p2',{type:'choose_target',decisionId:pending.id,selectedIds:['move','lock_movement']}).ok).toBe(false);
    expect(control.state.abilityRuntime!.rulerSealBindings.find(b=>b.id===plain.id)?.spent).toBe(false);
  });

  it('uses two Seal effects with Golden Arrow unused in the native skill zone, but not the separate combat reward',()=>{
    const m=setup(love,1),s=m.state;
    const arrow=s.cards.find(c=>c.definitionId===goldenArrow)!;
    expect(arrow.zone).toBe('skill');
    expect(s.abilityRuntime!.cardState[arrow.instanceId]?.active).not.toBe(true);
    expect(!s.abilityRuntime!.rulerSealBindings.some(b=>b.spent)).toBe(true);
    const seal=s.abilityRuntime!.rulerSealBindings.find(b=>b.boundPlayerId==='p3')!;
    s.players.find(p=>p.id==='p3')!.locationId='shinto';
    send(m,'p2',{type:'use_ruler_seal_binding',bindingId:seal.id});
    const point=m.getPlayerView('p2').pendingDecision!;
    expect(point.max).toBe(2);
    send(m,'p2',{type:'choose_target',decisionId:point.id,selectedIds:['move','lock_movement']});
    expect(s.players.find(p=>p.id==='p3')!.locationId).toBe('miyama_town');
    expect(rulerSealMovementLocked(s,'p3')).toBe(true);
    expect(arrow.zone).toBe('skill');
    expect(s.abilityRuntime!.cardExposureLedger).toContainEqual(expect.objectContaining({instanceId:arrow.instanceId,scope:'public'}));
    s.round.activePhase='battle';
    expect(getLegalActions(s,'p2').some(a=>a.type==='activate_ability'&&a.abilityId==='sc-amor-2.arm-round-end')).toBe(false);
  });

  it('hands off both eliminated holders from unused native skill zone through signed restore',()=>{
    const m=setup('',8), s=m.state; finish(m,['p3','p4']);
    expect(s.cards.find(c=>c.definitionId===love)?.zone).toBe('skill');
    expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.definitionId===love)).toBe(false);
    const restored=restoreMatchSession(m.serializeSession(),auth);
    loveChoice(restored,'p3','p5');
    loveChoice(restored,'p4','p6');
    expect(restored.state.abilityRuntime!.rulerSealBindings.map(b=>b.boundPlayerId)).toEqual(['p5','p6']);
  });

  it('continues two simultaneous eliminations in order through cleanup and signed restore',()=>{
    const m=setup(); finish(m,['p3','p4']);
    expect(m.state.cards.find(c=>c.definitionId===love)?.zone).toBe('skill');
    expect(m.state.abilityRuntime!.cardState['p2-'+love]?.active).toBe(false);
    expect(m.state.players.filter(p=>p.status==='eliminated').map(p=>p.id)).toEqual(['p3','p4']);
    const restored=restoreMatchSession(m.serializeSession(),auth);
    const before=restored.state.cards.length;
    loveChoice(restored,'p3','p5');
    loveChoice(restored,'p4','p6');
    expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(restored.state.cards).toHaveLength(before);
    expect(restored.state.abilityRuntime!.rulerSealBindings.map(b=>[b.originalBoundPlayerId,b.boundPlayerId]))
      .toEqual([['p3','p5'],['p4','p6']]);
    expect(restored.state.abilityRuntime!.events.filter(e=>e.type==='ruler_seal_transferred').map(e=>e.triggerEventId))
      .toEqual(['any-player-eliminated:8:p3','any-player-eliminated:8:p4']);
  });

  it.each(['already-closed','in-hand','no-unspent-seal','not-eliminated','issuer-also-eliminated'])('does not offer Love: %s',mode=>{
    const m=setup(mode==='in-hand'?'':love,8,mode==='no-unspent-seal'?['p1','p4']:['p3','p4']);
    const s=m.state;
    if (mode==='in-hand') s.cards.find(c=>c.definitionId===love)!.zone='hand';
    if (mode==='already-closed') {
      const physical=s.cards.find(c=>c.definitionId===love)!;
      physical.zone='skill';
      s.abilityRuntime!.cardState[physical.instanceId]!.active=false;
    }
    finish(m,mode==='not-eliminated'?[]:mode==='issuer-also-eliminated'?['p2','p3']:['p3']);
    expect(s.abilityRuntime!.pendingDecision?.context.abilityId).not.toBe(loveId);
    expect(s.abilityRuntime!.events.some(e=>e.type==='ruler_seal_transferred')).toBe(false);
  });
});


it('retains issuer-only live seal use when the original bound seat was eliminated and transferred',()=>{
 const m=setup('',8),s=m.state;finish(m,['p3','p4']);
 loveChoice(m,'p3','p5');loveChoice(m,'p4','p6');
 const restored=restoreMatchSession(m.serializeSession(),auth),r=restored.state.abilityRuntime!;
 const seal=r.rulerSealBindings.find(b=>b.originalBoundPlayerId==='p3')!;
 expect(seal).toMatchObject({issuerPlayerId:'p2',boundPlayerId:'p5',spent:false});
 restored.state.round.activePhase='action';restored.state.round.prioritySeat=2;
 expect(restored.dispatchPlayerAction('p5',{type:'use_ruler_seal_binding',bindingId:seal.id}).ok).toBe(false);
 expect(restored.getPlayerView('p2').legalActions).toContainEqual(expect.objectContaining({type:'use_ruler_seal_binding',bindingId:seal.id}));
 send(restored,'p2',{type:'use_ruler_seal_binding',bindingId:seal.id});
 send(restored,'p2',{type:'choose_target',decisionId:restored.state.abilityRuntime!.pendingDecision!.id,selectedIds:['lock_movement']});
 expect(restored.state.abilityRuntime!.rulerSealBindings.find(b=>b.id===seal.id)?.spent).toBe(true);
});