import { describe, expect, it } from 'vitest';
import { boundCardInfo } from '../../src/ability/binding-cards';
import { advanceAbilityPhase, initializeActionTurns, recordCardExposure, resolveEffect } from '../../src/ability/interpreter';
import { concealServantForRound } from '../../src/ability/owner-self-mechanics';
import { createMatchSession, restoreMatchSession, type MatchSession } from '../../src/match-session';
import type { AbilityCommand } from '../../src/ability/types';
import content from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { referenceSevenMasters, referenceSevenServants, humans } from '../acceptance/seven-roster-test-helpers';

function send(m: MatchSession, pid: string, action: AbilityCommand) {
  const r = m.dispatchPlayerAction(pid, action);
  expect(r.ok, JSON.stringify(r.rejection)).toBe(true);
}
function open(m: MatchSession) {
  for (let n=0;n<50;n++) {
    const {pendingDecision:d,responseWindows:[w]}=m.state.abilityRuntime!;
    if(!d&&!w) return;
    if(d) send(m,d.controllerId,{type:'choose_target',decisionId:d.id,selectedIds:d.candidates.slice(0,d.min)});
    else send(m,w!.controllerId,{type:'decline_this_window',windowId:w!.id});
  }
  throw Error('opening did not clear');
}
function room(masterIds: readonly string[]=referenceSevenMasters, servantIds: readonly string[]=referenceSevenServants, seed=20260907, preserveRosterOrder=true) {
  const m=createMatchSession({seed,preserveRosterOrder,humanPlayerIds:humans,startingMasterIds:masterIds,startingServantIds:servantIds,offlineReplaySnapshots:'none'});
  open(m);return m;
}
function face(m:MatchSession, viewer:string, id:string) {
  return m.getPlayerView(viewer).cards.find(c=>c.instanceId===id)?.definitionId;
}
function inspect(m:MatchSession, viewer:string, id:string, visible:boolean) {
  expect(boundCardInfo(m.state,viewer,id).redacted===true).toBe(!visible);
  expect(Boolean(face(m,viewer,id))).toBe(visible);
}
function action(m:MatchSession,pid:string) {
  const s=m.state,p=s.players.find(x=>x.id===pid)!;
  s.round.activePhase='action';s.round.prioritySeat=p.seat;s.round.startingSeat=p.seat;
  s.eventPlacements=[];s.currentSituationModifiers=[];
  Object.assign(s.modeState!,{cardPlayForbids:[],closedLocations:[]});
  for(const x of s.players){x.locationId='shinto';x.mana=20}
  initializeActionTurns(s);send(m,pid,{type:'skip_normal_move'});
}

describe('current card audience, not historical exposure',()=>{
  it('formal Waver grants only current private hand inspection; completed private topdeck is not a live deck face',()=>{
    let m=room(['master.waver','master.alice','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou']);
    advanceAbilityPhase(m.state,'advance',1);m.state.round.prioritySeat=1;
    const source=m.state.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='master.waver.skill.s3')!;
    send(m,'p1',{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'waver.investigation'});
    let d=m.state.abilityRuntime!.pendingDecision!;
    send(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:['p2']});
    d=m.state.abilityRuntime!.pendingDecision!;
    const id=d.candidates[0]!;
    for(const v of ['p1','p2']) inspect(m,v,id,true);
    for(const v of ['p3','spectator:1']) inspect(m,v,id,false);
    m=restoreMatchSession(m.serializeSession());
    inspect(m,'p1',id,true);
    send(m,'p1',{type:'choose_target',decisionId:d.id,selectedIds:[id]});
    expect(m.state.cards.find(c=>c.instanceId===id)?.zone).toBe('deck');
    expect(m.state.abilityRuntime!.cardExposureLedger).toContainEqual(expect.objectContaining({instanceId:id,scope:'private_viewers',viewerIds:['p1']}));
    for(const v of ['p1','p2','p3','spectator:1']) inspect(m,v,id,false);
  });
  it('real public attack receipt does not grant current private hand, deck or a later dark attack',()=>{
    const m=room(['master.kayneth',...referenceSevenMasters.slice(1)],['servant.skadi',...referenceSevenServants.slice(1)]);
    const s=m.state,p=s.players.find(x=>x.servantCardId==='servant.skadi')!,peer=s.players.find(x=>x.id!==p.id)!;
    const source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.skadi.skill.sc-skadi-1')!;
    action(m,p.id);
    const a=m.getPlayerView(p.id).legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&s.cards.find(c=>c.instanceId===a.cardInstanceId)?.zone==='hand');
    expect(a?.type).toBe('stage_attack_card');if(a?.type!=='stage_attack_card')throw Error('missing attack');
    const id=a.cardInstanceId;send(m,p.id,a);
    const dark=m.getPlayerView(p.id).legalActions.find(a=>a.type==='stage_attack_card'&&a.faceDown);
    if(dark?.type!=='stage_attack_card')throw Error('missing dark buddy');
    send(m,p.id,dark);send(m,p.id,{type:'confirm_staged_attack'});
    expect(s.abilityRuntime!.cardExposureLedger).toContainEqual(expect.objectContaining({instanceId:id,scope:'public'}));
    inspect(m,peer.id,id,true);
    // Controlled common move into hand; real Skadi declaration and shuffle below.
    resolveEffect(s,{sourceCardId:source.instanceId,controllerId:p.id,abilityId:'sc-skadi-1.advance-draw-shuffle-two',selections:{card:[id]},variables:{}},{type:'move_card',target:'card',to:{zone:'hand'}});
    inspect(m,peer.id,id,false);inspect(m,p.id,id,true);
    for(const extra of s.cards.filter(c=>c.ownerPlayerId===p.id&&c.zone==='hand'&&c.instanceId!==id))extra.zone='deck';
    advanceAbilityPhase(s,'advance',s.round.roundNumber+1);s.round.prioritySeat=p.seat;p.mana=10;
    send(m,p.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-skadi-1.advance-draw-shuffle-two'});
    const pick=m.getPlayerView(p.id).pendingDecision!;
    expect(pick.candidates).toContain(id);send(m,p.id,{type:'choose_target',decisionId:pick.id,selectedIds:pick.candidates.slice(0,2)});
    expect(s.cards.find(c=>c.instanceId===id)?.zone).toBe('deck');
    for(const v of [p.id,peer.id,'spectator:1']) inspect(m,v,id,false);
    // Controlled next-round hidden placement of the same entity, old public history intact.
    const c=s.cards.find(c=>c.instanceId===id)!;c.zone='attack_area';c.visibility={scope:'owner_only',ownerPlayerId:p.id};
    s.abilityRuntime!.cardState[id]={active:false,faceDown:true,playedRound:s.round.roundNumber};
    inspect(m,peer.id,id,false);inspect(m,'spectator:1',id,false);
  });
  it('native true-name release grants current skill faces and concealment preserves them, explicit dark wins',()=>{
    let m=room();action(m,'p1');
    const s=m.state,src=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.artoriac.skill.sc-artoriac-1')!;
    const buddy=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')!;
    send(m,'p1',{type:'stage_attack_card',cardInstanceId:src.instanceId,faceDown:false});send(m,'p1',{type:'stage_attack_card',cardInstanceId:buddy.instanceId,faceDown:true});send(m,'p1',{type:'confirm_staged_attack'});
    expect(s.abilityRuntime!.revealedServants).toContain('p1');
    const others=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.zone==='skill'&&c.definitionId.startsWith('servant.artoriac'));
    expect(others.length).toBe(2);
    for(const c of others){expect(c.visibility.scope).toBe('owner_only');for(const v of ['p2','spectator:1'])inspect(m,v,c.instanceId,true);}
    concealServantForRound(s,'p1');m=restoreMatchSession(m.serializeSession());
    for(const c of others)for(const v of ['p2','spectator:1'])inspect(m,v,c.instanceId,true);
    m.state.abilityRuntime!.cardState[others[0]!.instanceId]={active:false,faceDown:true,playedRound:s.round.roundNumber};
    inspect(m,'p2',others[0]!.instanceId,false);inspect(m,'spectator:1',others[0]!.instanceId,false);
  });
  it('actual Sion EX training does not disclose new definition to the old authorized viewer',()=>{
    const partner='servant.robin',servants=Object.entries(content.rules.decks).filter(([id,d])=>id!==partner&&d.length===12).slice(0,6).map(([id])=>id);servants.splice(2,0,partner);
    const m=room(['master.sion','master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel'],servants,17,false);
    const owner=m.state.players.find(p=>p.masterCardId==='master.sion')!,peer=m.state.players.find(x=>x.id!==owner.id)!;
    expect(owner.servantCardId).toBe(partner);
    const pid=owner.id,school=m.state.cards.find(c=>c.ownerPlayerId===pid&&c.definitionId==='master.sion.skill.s3')!;
    const id=m.state.abilityRuntime!.cardState[school.instanceId]!.trainingCover!.coveredInstanceId,origin=school.generatedBy!;
    const old=m.state.cards.find(c=>c.instanceId===id)!.definitionId;
    for(let i=1;i<=2;i++){advanceAbilityPhase(m.state,'battle',i);for(const p of m.state.players){p.locationId='shinto';p.mana=5}m.state.round.prioritySeat=owner.seat;send(m,pid,{type:'activate_ability',cardInstanceId:school.instanceId,abilityId:'sion.s3.cafeteria'});advanceAbilityPhase(m.state,'preparation',i+1);m.state.round.prioritySeat=owner.seat}
    // Controlled previous exposure through the real writer; the class replacement is a real command.
    recordCardExposure(m.state,id,'private_viewers',[peer.id],true);
    send(m,pid,{type:'activate_ability',cardInstanceId:origin,abilityId:'sion.s1.train-class-ex'});
    expect(m.state.cards.find(c=>c.instanceId===id)?.definitionId).toBe('master.sion.skill.s7');
    expect(m.state.abilityRuntime!.cardExposureLedger).toContainEqual(expect.objectContaining({instanceId:id,definitionId:old,scope:'private_viewers'}));
    inspect(m,peer.id,id,false);inspect(m,'spectator:1',id,false);
    // A mismatched old exposure is still not publication if raw dark is false.
    m.state.abilityRuntime!.cardState[id]!.faceDown=false;
    inspect(m,peer.id,id,false);inspect(m,'spectator:1',id,false);
  });
  it('real Okita live hand publication expires without giving a private card permanent authority',()=>{
    let m=room(referenceSevenMasters,['servant.okita',...referenceSevenServants.slice(1)]);
    const s=m.state;
    Object.assign(s.round,{activePhase:'advance',prioritySeat:1});s.eventPlacements=[];s.currentSituationModifiers=[];
    s.modeState={...s.modeState,cardPlayForbids:[]};
    const src=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.definitionId==='servant.okita.skill.sc-okita-3')!;
    const hand=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')!;
    const deck=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck')!;
    inspect(m,'p2',hand.instanceId,false);
    send(m,'p1',{type:'activate_ability',cardInstanceId:src.instanceId,abilityId:'sc-okita-3.oath-haori'});
    for(const v of ['p2','spectator:1']){inspect(m,v,hand.instanceId,true);inspect(m,v,deck.instanceId,false)}
    m=restoreMatchSession(m.serializeSession());
    inspect(m,'p2',hand.instanceId,true);
    // Actual phase settlement expires the reveal; current card remains in own hand.
    advanceAbilityPhase(m.state,'round_end');
    open(m);
    advanceAbilityPhase(m.state,'round_start',m.state.round.roundNumber+1);
    for(const v of ['p2','spectator:1'])inspect(m,v,hand.instanceId,false);
  });
  it('hidden removed is never inspectable, public removal and current authorized discard retain their faces',()=>{
    const m=room();const s=m.state;
    const c=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand')!;
    const id=c.instanceId;c.zone='removed_from_game';c.visibility={scope:'hidden_until_trigger'};
    for(const v of ['p1','p2','spectator:1']) inspect(m,v,id,false);
    c.visibility={scope:'public'};for(const v of ['p1','p2','spectator:1'])inspect(m,v,id,true);
    c.zone='field';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};
    inspect(m,'p1',id,true);inspect(m,'p2',id,false);inspect(m,'spectator:1',id,false);
    c.zone='discard';inspect(m,'p1',id,true);inspect(m,'p2',id,false);s.ruleOverrides={...s.ruleOverrides,viewOpponentDiscardPlayerIds:['p2']};
    inspect(m,'p2',id,true);inspect(m,'p3',id,false);
  });
});
