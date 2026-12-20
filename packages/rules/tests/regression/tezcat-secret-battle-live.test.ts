import { referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';
import { afterRoomKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import approvedMarker from '../fixtures/tezcat-secret-battle-approved-marker.json';
import { describe, expect, it } from 'vitest';
import { createMatchRoom, restoreMatchRoom } from '../../src/match-room';
import { loadAuthoringJson } from '../../src/ability/loader';
import { initializeActionTurns } from '../../src/ability/interpreter';
import type { MatchRoom } from '../../src/match-room';
import type { MatchSession } from '../../src/match-session';
import { getEnabledLocations } from '../../src/core/map-engine';
import type { CardInstance } from '../../src/schema/card';
import type { LocationId } from '../../src/schema/location';
import { isTezcatS2SessionSource, TEZCAT_S2_ABILITY_ID, TEZCAT_S2_APPROVED_PRINT, TEZCAT_S2_SOURCE_ID } from '../../src/ability/tezcat-secret-battle-plan';

const session = (room: MatchRoom) => (room as unknown as { session: MatchSession }).session;
const sourceId='tezcat-test:lawful-source';
const p1Top='tezcat-test:owner-top';
const p2Top='tezcat-test:opponent-top';
const p1Extra='tezcat-test:owner-next';
const p2Extra='tezcat-test:opponent-next';
const p1Third='tezcat-test:owner-third';
const p2Third='tezcat-test:opponent-third';
const forbiddenDiscard='tezcat-test:discard-never-refill';
const nurS1Id = 'servant.nursery.skill.sc-nursery-1';
const nurRestartAbilityId = `${nurS1Id}.restart-round-on-defeat`;
// Same narrow authored source as the dedicated Nursery Runtime regression. No restart mock.
function nurseryRestartArchive() {
  const common = {
    cost: [],
    creates: [],
    lifecycle: {},
    responseWindow: {},
    limit: {},
    visibility: {},
    execution: { mode: 'automatic' },
  };
  return {
    schemaVersion: 'fd-card-authoring-v1',
    id: 'servant.nursery.s1.restart.fixture',
    name: 'Nursery Rhyme S1 Restart Fixture',
    class: 'Caster',
    cards: [
      {
        id: nurS1Id,
        name: '永久少女·机关帝国',
        cardType: 'servant_skill',
        owner: { type: 'servant', id: 'servant.nursery' },
        printedText: '【真名解放】 <每局游戏限一次> 残留：当你即将战败时，关闭此牌和场上所有的非残留攻击，然后将所有玩家从桌面移除游戏并从准备阶段开始重新进行本回合。',
        cardFace: { typeLabel: '魔术/宝具', attributes: ['魔术', '宝具'], cost: 5, basePower: 2 },
        playTiming: { phase: 'action', window: 'controller_play_card_window' },
        playRequirements: [],
        abilities: [
          {
            ...common,
            id: nurRestartAbilityId,
            kind: 'forced_trigger',
            printedClause: '残留：当你即将战败时，关闭此牌和场上所有的非残留攻击，然后将所有玩家从桌面移除游戏并从准备阶段开始重新进行本回合。',
            activation: { trigger: 'before_controller_loses_battle', requiresSourceState: 'active' },
            lifecycle: { duration: 'while_active', starts: 'immediate', cleanup: 'remain_active' },
            conditions: [],
            targets: [],
            effects: [{ type: 'restart_round_from_preparation' }],
            ruleModifiers: [],
            limit: { type: 'per_game', uses: 1, scope: 'this_card' },
            visibility: { revealTiming: 'on_use_declared' },
          },
        ],
      },
    ],
  };
}
function open(tie=false, legacy=false, many=false, round=1, starter=1, restart: 'earlier'|'committed'|undefined=undefined, nativeDraw=false, delayedCombat=false, solo: boolean | "workshop"=false, drake?: "enter" | "leave") {
  const room=createMatchRoom({roomId: 'tezcat-tested-' + (tie?'tie':'winner') + (legacy?'-legacy':'') + (many?'-many':''), seed:20261204,
    startingMasterIds:referenceSevenMasters,startingServantIds:referenceSevenServants,hostClientId:'host', restorePackKind:'trusted_authoring_fixture'});
  const active= many ? ['p1','p2','p3','p4','p5'] : restart==='earlier'? ['p1','p2','p3','p4'] : ['p1','p2','p3'];
  const creds = [...active,'watch'].map((name) => room.joinRoom({clientId:name,displayName:name,role:name==='watch'?'spectator':'player'}));
  for(let i=1;i<=active.length;i++)room.selectSeat('p'+i,i);
  room.startMatch('host');
  afterRoomKiritsuguSetup(room);
  for(let step=0; session(room).state.round.activePhase==='round_start' && step<12; step++){
    const w=session(room).state.abilityRuntime!.responseWindows[0];
    expect(w).toBeDefined();
    expect(room.dispatchClientCommand(w!.controllerId,{type:'decline_this_window',windowId:w!.id}).ok).toBe(true);
  }
  expect(session(room).state.round.activePhase).toBe('preparation');
  const s=session(room).state;
  const archive=structuredClone(approvedMarker);
  expect(archive.cards[0]!.abilities[0]!.printedClause).toBe(TEZCAT_S2_APPROVED_PRINT);
  if(legacy)archive.cards[0]!.abilities[0]!.id='sc-tezcat-2.battlefield-offer';
  const pack=loadAuthoringJson(archive);
  expect(pack.report).toEqual([]);
  expect(isTezcatS2SessionSource(pack.cards[TEZCAT_S2_SOURCE_ID]),JSON.stringify(pack.cards[TEZCAT_S2_SOURCE_ID])).toBe(!legacy);
  // Scoped fixture: actual compiled production rules and room transport; only the new print
  // declaration, starting locations, readiness, and exact physical attack/deck placement are seeded.
  Object.assign(s.abilityRuntime!.pack.cards,pack.cards);
  for (const c of s.cards) if(c.zone==='deck'&&['p1','p2'].includes(c.ownerPlayerId)){
    c.zone='removed_from_game'; c.visibility={scope:'public'};
  }
  s.eventPlacements=[]; s.currentSituationModifiers=[]; s.battleResults=[];
  s.players.forEach((p,i) => {p.status=i<active.length?'active':'eliminated';p.vp=10;
    if(i<(many?5:2))p.locationId='miyama_town';else if(i===2)p.locationId='magic_workshop';else delete p.locationId;});
  const put = (instanceId:string,ownerPlayerId:string,definitionId:string,zone:CardInstance['zone'])=>{
    expect(s.abilityRuntime!.pack.cards[definitionId]).toBeDefined();
    s.cards.push({instanceId,definitionId,zone,ownerPlayerId,controllerPlayerId:ownerPlayerId,
      visibility:['attack_area','discard'].includes(zone)?{scope:'public'}:{scope:'owner_only',ownerPlayerId}});
    if(zone==='attack_area')s.abilityRuntime!.cardState[instanceId]={active:true,faceDown:false,playedRound:1};
  };
  put(sourceId,'p1',TEZCAT_S2_SOURCE_ID,'attack_area');
  put(p1Top,'p1',tie?'basic.strength.2':'basic.strength.5','deck');
  put(p2Top,'p2','basic.strength.2','deck');
  if(round===3){
    put(p1Extra,'p1','basic.strength.2','deck'); put(p2Extra,'p2','basic.strength.2','deck');
    put(p1Third,'p1','basic.strength.2','deck'); put(p2Third,'p2','basic.strength.2','deck');
  }
  put(forbiddenDiscard,'p2','basic.strength.5','discard');
  if(tie)put('tezcat-test:prior-opponent-attack','p2','basic.strength.5','attack_area');
  if(nativeDraw) {
    put('tezcat-test:stheno-source','p2','servant.stheno.skill.sc-stheno-3','field');
    s.cards.at(-1)!.visibility={scope:'public'};
    s.abilityRuntime!.cardState['tezcat-test:stheno-source']={active:true,faceDown:false,playedRound:round};
    put('tezcat-test:stheno-luck','p2','basic.luck','hand');
    put('tezcat-test:stheno-target','p1','basic.strength.2','attack_area');
  }
  let tezcatBattlefield='miyama_town';
  if(restart) {
    const fields=getEnabledLocations(s.map,s.locationConfig).filter(l=>l.tags.includes('battlefield')||l.rewardHooks.includes('battle_rewards'));
    const start=fields[0]!.id;
    const later=fields[1]!.id;
    const [loser, winner]=restart==='earlier'?['p3','p4']:['p2','p1'];
    if(restart==='earlier') {
      tezcatBattlefield=later;
      for(const p of s.players.filter(p=>['p1','p2','p3','p4'].includes(p.id)))p.locationId=['p1','p2'].includes(p.id)?later:start;
    }
    const nur=loadAuthoringJson(nurseryRestartArchive());
    expect(nur.report).toEqual([]);
    Object.assign(s.abilityRuntime!.pack.cards,nur.cards);
    put('tezcat-test:nursery-native-restart',loser,'servant.nursery.skill.sc-nursery-1','attack_area');
    put('tezcat-test:nursery-opponent-strength',winner,'basic.strength.5','attack_area');
  }
  if(solo)s.players.find(p=>p.id==='p2')!.locationId=solo==='workshop'?'shinto':'magic_workshop';
  if(solo==='workshop'){
    s.players.find(p=>p.id==='p1')!.locationId='magic_workshop';
    s.players.find(p=>p.id==='p3')!.locationId='recon';
  }
  if(drake) {
    if(drake==='enter')s.players.find(p=>p.id==='p2')!.locationId='shinto';
    put('tezcat-test:drake-combat-move','p2','servant.drake.skill.sc-drake-2','attack_area');
  }
  if(delayedCombat) {
    s.players.find(p=>p.id==='p3')!.locationId='miyama_town';
    put('tezcat-test:stheno-presence','p3','servant.stheno.skill.sc-stheno-1','attack_area');
  }
  s.round={roundNumber:round,activePhase:'battle',startingSeat:starter,prioritySeat:starter};
  // Old opening response state is unrelated to this later bounded battle fixture.
  delete s.abilityRuntime!.pendingDecision; s.abilityRuntime!.responseWindows=[];
  initializeActionTurns(s);
  expect(session(room).runUntilHumanInputOrStop()).toBe('human_input');
  if (!legacy && starter===1 && solo!=='workshop') activateCharm(room);
  return {room,creds,tezcatBattlefield};
}
function activateCharm(room: MatchRoom) {
  expect(room.getProjection('p1').match?.view.pendingDecision).toBeUndefined();
  expect(room.dispatchClientCommand('p1',{
    type:'activate_ability',cardInstanceId:sourceId,abilityId:TEZCAT_S2_ABILITY_ID
  }).ok).toBe(true);
}
function finishCombat(room: MatchRoom, stopOnBlock = false) {
  for(let step=0;session(room).state.round.activePhase==='battle'&&step<8;step++) {
    const state=session(room).state;
    const priority=state.players.find(p=>p.seat===state.round.prioritySeat)!;
    const pass=room.endClientTurn(priority.id); expect(pass.ok, JSON.stringify({why:pass.rejection, seat:priority.id, block:(session(room).state as any).modeState?.tezcatS2Private?.blocker})).toBe(true);
    if(stopOnBlock && session(room).stopReason==='backend_rejection')return;
  }
}
function nativeBattleScoring(match:MatchSession,p:string):number {
 const row=match.state.log.find(x=>x.type==='battle_scored'&&x.message==='scored:miyama_town')?.payload?.scoringBreakdown;
 return (Array.isArray(row)?row.find(x=>x.playerId===p)?.vpDelta:0) ?? 0;
}
function choose(room:MatchRoom,p:string,x:number, override?:string) {
  const decisionId=override ?? room.getProjection(p).match?.view.pendingDecision?.id;
  expect(decisionId).toBeTruthy();
  return room.dispatchClientCommand(p,{type:'choose_target',decisionId:decisionId!,selectedIds:['tezcat-x:'+x]});
}

describe('approved Tezcat S2 Session-owned battle settlement, without admission',()=>{
  it('preserves choice privacy and authentic rejoin, spends only after all, refunds/removes winner and returns opponent exact instance',()=>{
    const {room,creds}=open();
    expect(session(room).state.round.prioritySeat).toBe(1);
    expect(session(room).battleHistory).toEqual([]);
    expect(room.endClientTurn('p1').ok).toBe(false);
    const a=room.getProjection('p1').match!;
    const b=room.getProjection('p2').match!;
    const observer=room.getProjection('watch').match!;
    expect(a.view.pendingDecision?.candidates).toEqual(['tezcat-x:0','tezcat-x:1']);
    expect(b.view.pendingDecision?.candidates).toEqual(['tezcat-x:0','tezcat-x:1']);
    expect(a.interactionWindows[0]).toMatchObject({abilityId:TEZCAT_S2_ABILITY_ID,visibility:'owner_only'});
    expect(observer.view.legalActions).toEqual([]);
    expect(observer.interactionWindows).toEqual([]);
    for(const p of ['p1','p2','p3','watch']){
      const j=JSON.stringify(room.getProjection(p));
      if(p!=='p1')expect(j).not.toContain(p1Top);
      if(p!=='p2')expect(j).not.toContain(p2Top);
    }
    const checksum=room.serializeRoom();
    expect(choose(room,'p1',2).ok).toBe(false);
    expect(choose(room,'p3',0,a.view.pendingDecision!.id).ok).toBe(false);
    expect(()=>choose(room,'watch',0,a.view.pendingDecision!.id)).toThrow('Client does not control a seat');
    expect(room.serializeRoom()).toEqual(checksum);
    const spectatorBefore=room.getProjection('watch'); const nonparticipantBefore=room.getProjection('p3');
    expect(choose(room,'p1',1)).toMatchObject({ok:true,events:[]});
    expect(room.getProjection('watch')).toEqual(spectatorBefore);
    expect(room.getProjection('p3')).toEqual(nonparticipantBefore);
    expect(room.getProjection('p2').match).toEqual(b);
    const rejectedBefore=room.serializeRoom();
    expect(choose(room,'p1',1,a.view.pendingDecision!.id).ok).toBe(false);
    expect(room.serializeRoom()).toEqual(rejectedBefore);
    expect(session(room).state.players.find(p=>p.id==='p1')!.vp).toBe(10);
    expect(session(room).state.cards.find(c=>c.instanceId===p1Top)!.zone).toBe('deck');
    expect(room.getProjection('p2').match!.view.pendingDecision?.candidates).toEqual(['tezcat-x:0','tezcat-x:1']);
    expect(JSON.stringify(room.getProjection('watch'))).not.toContain('tezcat-x:1');
    const saved=JSON.parse(JSON.stringify(room.serializeRoom()));
    const restored=restoreMatchRoom(saved,{...room.getPersistenceContext(),restorePackKind:'trusted_authoring_fixture'});
    restored.disconnect('p2'); restored.reconnect(creds[1]!.reconnectToken);
    expect(choose(restored,'p1',1,a.view.pendingDecision!.id).ok).toBe(false);
    expect(choose(restored,'p2',1)).toMatchObject({ok:true,events:[]});
    expect(session(restored).state.round.prioritySeat).toBe(1);
    expect(session(restored).state.players.find(p=>p.id==='p1')!.vp).toBe(10);
    expect(session(restored).battleHistory).toEqual([]);
    finishCombat(restored);
    const match=session(restored);
    const result=match.battleHistory.find(x=>x.battlefieldId==='miyama_town')!;
    expect(result.winnerPlayerIds).toEqual(['p1']);
    expect(result.participantBreakdowns.find(row=>row.playerId==='p1')!.effectivePower).toBe(10);
    expect(match.state.cards.find(c=>c.instanceId===p1Top)!.zone).toBe('removed_from_game');
    expect(['deck','hand']).toContain(match.state.cards.find(c=>c.instanceId===p2Top)!.zone);
    expect(match.state.cards.find(c=>c.instanceId===forbiddenDiscard)!.zone).toBe('discard');
    expect(match.state.players.find(p=>p.id==='p1')!.vp).toBe(10+nativeBattleScoring(match,'p1'));
    expect(match.state.players.find(p=>p.id==='p2')!.vp).toBe(9+nativeBattleScoring(match,'p2'));
  });

  it('uses the printed battle, not only engaged combat, when Tezcat is alone at a battlefield',()=>{
    const {room}=open(false,false,false,1,1,undefined,false,false,true);
    const owner=room.getProjection('p1').match!.view.pendingDecision;
    expect(owner).toBeDefined();
    expect(room.getProjection('p2').match?.view.pendingDecision).toBeUndefined();
    expect(room.getProjection('watch').match?.view.pendingDecision).toBeUndefined();
    const restored=restoreMatchRoom(room.serializeRoom(),{...room.getPersistenceContext(),restorePackKind:'trusted_authoring_fixture'});
    expect(choose(restored,'p1',1).ok).toBe(true);
    expect(session(restored).state.players.find(p=>p.id==='p1')!.vp).toBe(10);
    expect(session(restored).state.cards.find(c=>c.instanceId===p1Top)?.zone).toBe('deck');
    finishCombat(restored);
    const evaluated=session(restored);
    expect(evaluated.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.winnerPlayerIds).toEqual(['p1']);
    expect(evaluated.state.cards.find(c=>c.instanceId===p1Top)?.zone).toBe('removed_from_game');
    expect(evaluated.state.cards.find(c=>c.instanceId===p2Top)?.zone).toBe('deck');
    expect(evaluated.battleHistory.find(b=>b.battlefieldId==='miyama_town')?.competitionVpPool??0).toBe(0);
    const baseline=open(false,false,false,1,1,undefined,false,false,true).room;
    expect(choose(baseline,'p1',0).ok).toBe(true);
    finishCombat(baseline);
    expect(evaluated.state.players.find(p=>p.id==='p1')!.vp).toBe(session(baseline).state.players.find(p=>p.id==='p1')!.vp);
  });

  it('does not offer Tezcat secret choices in the workshop even with an active exact source',()=>{
    const {room}=open(false,false,false,1,1,undefined,false,false,'workshop');
    expect(room.getProjection('p1').match!.view.pendingDecision).toBeUndefined();
    finishCombat(room);
    expect(session(room).stopReason).not.toBe('backend_rejection');
    expect(session(room).state.cards.find(c=>c.instanceId===p1Top)?.zone).toBe('deck');
  });

  it('keeps both exact instances in their owners’ decks on tie, refunds neither',()=>{
    const {room}=open(true);
    expect(choose(room,'p2',1).ok).toBe(true);
    expect(choose(room,'p1',1).ok).toBe(true);
    finishCombat(room);
    const match=session(room);
    const result=match.battleHistory.find(x=>x.battlefieldId==='miyama_town')!;
    expect(result.winnerPlayerIds.sort()).toEqual(['p1','p2']);
    for(const [id,p] of [[p1Top,'p1'],[p2Top,'p2']] as const) {
      const c=match.state.cards.find(entry=>entry.instanceId===id)!;
      expect(['deck','hand']).toContain(c.zone);
      expect(c.ownerPlayerId).toBe(p);
      expect(match.state.players.find(x=>x.id===p)!.vp).toBe(9+nativeBattleScoring(match,p));
    }
  });

  it.each([
    {shrinking:'p1', remainingCards:2},
    {shrinking:'p2', remainingCards:2},
    {shrinking:'p1', remainingCards:0},
    {shrinking:'p2', remainingCards:0},
  ])('keeps X=3 for $shrinking and joins $remainingCards actual top cards without discard refill', ({shrinking, remainingCards}) => {
    const {room}=open(false,false,false,3);
    const owner=shrinking==='p1';
    const shrinkingCards=owner?[p1Top,p1Extra,p1Third]:[p2Top,p2Extra,p2Third];
    const other=owner?'p2':'p1';
    const ticket=room.getProjection(shrinking).match!.view.pendingDecision!.id;
    expect(choose(room,shrinking,3)).toMatchObject({ok:true,events:[]});
    expect(choose(room,shrinking,1,ticket).ok).toBe(false);
    expect(choose(room,other,0)).toMatchObject({ok:true,events:[]});
    expect(session(room).state.players.find(p=>p.id===shrinking)!.vp).toBe(10);
    expect(room.endClientTurn('p1').ok).toBe(true); // native public revision and priority advance
    const state=session(room).state;
    for(const id of shrinkingCards.slice(0,3-remainingCards)) {
      const draw=state.cards.find(c=>c.instanceId===id)!;
      draw.zone='hand';
    }
    const saved=JSON.parse(JSON.stringify(room.serializeRoom()));
    const restored=restoreMatchRoom(saved,{...room.getPersistenceContext(),restorePackKind:'trusted_authoring_fixture'});
    expect(choose(restored,shrinking,1,ticket).ok).toBe(false);
    expect(restored.getProjection(shrinking).match!.view.pendingDecision).toBeUndefined();
    finishCombat(restored);
    const match=session(restored);
    const result=match.battleHistory.find(x=>x.battlefieldId==='miyama_town')!;
    expect(result.winnerPlayerIds).toEqual(['p1']);
    expect(result.participantBreakdowns.find(r=>r.playerId===shrinking)!.effectivePower).toBe((owner?5:0)+2*remainingCards);
    for(const id of shrinkingCards.slice(3-remainingCards)) {
      const zone=match.state.cards.find(c=>c.instanceId===id)!.zone;
      if(owner)expect(zone).toBe('removed_from_game');
      else expect(['deck','hand']).toContain(zone);
    }
    expect(match.state.cards.find(c=>c.instanceId===forbiddenDiscard)!.zone).toBe('discard');
    expect(match.state.players.find(p=>p.id===shrinking)!.vp).toBe((owner?10:7)+nativeBattleScoring(match,shrinking));
  });

  function useNativeStheno(room:MatchRoom,target:string) {
    expect(room.endClientTurn('p1').ok).toBe(true);
    expect(session(room).state.round.prioritySeat).toBe(2);
    const activate={type:'activate_ability',cardInstanceId:'tezcat-test:stheno-source',abilityId:'sc-stheno-3.goddess-conceit'} as const;
    expect(room.dispatchClientCommand('p2',activate).ok).toBe(true);
    function select(playerId:string, selectedIds:string[]) {
      const d=room.getProjection(playerId).match!.view.pendingDecision;
      expect(d).toBeDefined();
      expect(room.dispatchClientCommand(playerId,{type:'choose_target',decisionId:d!.id,selectedIds}).ok).toBe(true);
    }
    const first=room.getProjection('p2').match!.view.pendingDecision!;
    if(first.candidates.includes('tezcat-test:stheno-luck'))select('p2',['tezcat-test:stheno-luck']);
    select('p2',[target]);
    expect(room.getProjection('p1').match!.view.pendingDecision?.candidates).toContain(p1Top);
    select('p1',[]); // decline playing the actual draw
    expect(session(room).state.cards.find(c=>c.instanceId===p1Top)!.zone).toBe('hand');
  }

  it('authentically joins only two when native Stheno combat actually draws a confirmed seat’s first card',()=>{
    const {room}=open(false,false,false,3,1,undefined,true);
    expect(choose(room,'p1',3).ok).toBe(true);
    expect(choose(room,'p2',0).ok).toBe(true);
    useNativeStheno(room,'tezcat-test:stheno-target');
    const restored=restoreMatchRoom(JSON.parse(JSON.stringify(room.serializeRoom())),{...room.getPersistenceContext(),restorePackKind:'trusted_authoring_fixture'});
    finishCombat(restored);
    const match=session(restored);
    const native=match.battleHistory.find(b=>b.battlefieldId==='miyama_town')!;
    expect(native.winnerPlayerIds).toEqual(['p1']);
    expect(native.participantBreakdowns.find(b=>b.playerId==='p1')!.effectivePower).toBe(9);
    for(const id of [p1Extra,p1Third])expect(match.state.cards.find(c=>c.instanceId===id)!.zone).toBe('removed_from_game');
    expect(match.state.cards.find(c=>c.instanceId===p1Top)!.zone).toBe('hand');
    expect(match.state.players.find(p=>p.id==='p1')!.vp).toBe(10+nativeBattleScoring(match,'p1'));
  });

  it('cancels only the unapplied choice when native Stheno closes the exact Tezcat source, then finishes with no charges',()=>{
    const {room}=open(false,false,false,3,1,undefined,true);
    const abandoned=room.getProjection('p1').match!.view.pendingDecision!.id;
    expect(choose(room,'p1',3).ok).toBe(true);
    expect(choose(room,'p2',1).ok).toBe(true);
    useNativeStheno(room,sourceId);
    finishCombat(room);
    const match=session(room);
    expect(match.state.abilityRuntime!.cardState[sourceId]!.active).toBe(false);
    const native=match.battleHistory.find(b=>b.battlefieldId==='miyama_town')!;
    expect(native.participantBreakdowns.find(b=>b.playerId==='p1')!.effectivePower).toBe(2);
    expect(native.participantBreakdowns.find(b=>b.playerId==='p2')!.effectivePower).toBe(4); // existing active Stheno only
    for(const p of ['p1','p2'])expect(match.state.players.find(x=>x.id===p)!.vp).toBe(10+nativeBattleScoring(match,p));
    for(const id of [p1Extra,p1Third,p2Top,p2Extra,p2Third])
      expect(['deck','hand']).toContain(match.state.cards.find(c=>c.instanceId===id)!.zone);
    expect(room.getProjection('watch').match!.rejection?.code).not.toBe('battle_rules_conflict');
    expect(choose(room,'p1',1,abandoned).ok).toBe(false);
  });

  it.each(['enter','leave'] as const)('reconciles private choices after native Drake combat movement (%s)', mode=>{
    const {room}=open(false,false,false,1,1,undefined,false,false,false,mode);
    const oldTicket=room.getProjection('p1').match!.view.pendingDecision!.id;
    expect(choose(room,'p1',1).ok).toBe(true);
    if(mode==='leave')expect(choose(room,'p2',1).ok).toBe(true);
    else expect(room.getProjection('p2').match!.view.pendingDecision).toBeUndefined();
    const passed=room.endClientTurn('p1');
    expect(passed.ok,JSON.stringify(passed)).toBe(true);
    expect(session(room).state.round.prioritySeat).toBe(2);
    const move=room.dispatchClientCommand('p2',{type:'activate_ability',cardInstanceId:'tezcat-test:drake-combat-move',
      abilityId:'sc-drake-2.reward-and-move'});
    expect(move.ok,JSON.stringify(move)).toBe(true);
    const decision=room.getProjection('p2').match!.view.pendingDecision!;
    const destination=mode==='enter'?'miyama_town':'shinto';
    expect(decision.candidates).toContain(destination);
    const moved=room.dispatchClientCommand('p2',{type:'choose_target',decisionId:decision.id,selectedIds:[destination]});
    expect(moved.ok,JSON.stringify(moved)).toBe(true);
    expect(session(room).state.players.find(p=>p.id==='p2')!.locationId).toBe(destination);
    let resumed=room;
    if(mode==='enter'){
      for(let i=0;i<7&&!room.getProjection('p2').match!.view.pendingDecision;i++){
        const state=session(room).state;
        const p=state.players.find(p=>p.seat===state.round.prioritySeat)!;
        const pass=room.endClientTurn(p.id); expect(pass.ok, JSON.stringify({why:pass.rejection, seat:p.id, block:(session(room).state as any).modeState?.tezcatS2Private?.blocker})).toBe(true);
      }
      const extra=room.getProjection('p2').match!.view.pendingDecision!;
      expect(extra.candidates).toContain('tezcat-x:1');
      expect(extra.id).not.toBe(oldTicket);
      expect(room.getProjection('p1').match!.view.pendingDecision).toBeUndefined();
      expect(room.getProjection('watch').match!.view.pendingDecision).toBeUndefined();
      expect(session(room).state.players.find(p=>p.id==='p1')!.vp).toBe(10);
      expect(session(room).state.cards.find(c=>c.instanceId===p1Top)!.zone).toBe('deck');
      resumed=restoreMatchRoom(room.serializeRoom(),{...room.getPersistenceContext(),restorePackKind:'trusted_authoring_fixture'});
      expect(choose(resumed,'p2',0,oldTicket).ok).toBe(false);
      expect(choose(resumed,'p1',0,extra.id).ok).toBe(false);
      expect(choose(resumed,'p2',1).ok).toBe(true);
    } else finishCombat(resumed);
    const match=session(resumed);
    expect(match.stopReason).not.toBe('backend_rejection');
    const battle=match.battleHistory.find(b=>b.battlefieldId==='miyama_town')!;
    expect(battle.winnerPlayerIds).toEqual([mode==='leave'?'p1':'p2']);
    expect(battle.participantBreakdowns.find(p=>p.playerId==='p1')!.basePower).toBe(10);
    expect(match.state.cards.find(c=>c.instanceId===p1Top)!.zone).toBe(mode==='leave'?'removed_from_game':'deck');
    expect(match.state.cards.find(c=>c.instanceId===p2Top)!.zone).toBe(mode==='leave'?'deck':'removed_from_game');
    if(mode==='leave')expect(match.state.players.find(p=>p.id==='p2')!.vp).toBeGreaterThanOrEqual(10);
    else{
      expect(match.state.players.find(p=>p.id==='p1')!.vp).toBe(9+nativeBattleScoring(match,'p1'));
      expect(match.state.players.find(p=>p.id==='p2')!.vp).toBe(10+nativeBattleScoring(match,'p2'));
    }
    expect(choose(resumed,'p1',1,oldTicket).ok).toBe(false);
  });

  it('waits for the Tezcat owner after actual earlier combat seats, then resumes only that seat',()=>{
    const {room}=open(false,false,false,1,2);
    expect(session(room).state.round.prioritySeat).toBe(2);
    expect(room.getProjection('p2').match!.view.pendingDecision).toBeUndefined();
    expect(room.endClientTurn('p2').ok).toBe(true);
    expect(session(room).state.round.prioritySeat).toBe(3);
    expect(room.getProjection('p1').match!.view.pendingDecision).toBeUndefined();
    expect(room.endClientTurn('p3').ok).toBe(true);
    expect(session(room).state.round.prioritySeat).toBe(1);
    activateCharm(room);
    expect(room.getProjection('p1').match!.view.pendingDecision).toBeDefined();
    expect(choose(room,'p1',1).ok).toBe(true);
    expect(choose(room,'p2',1).ok).toBe(true);
    expect(session(room).state.round.prioritySeat).toBe(1);
    expect(session(room).battleHistory).toEqual([]);
    expect(room.endClientTurn('p1').ok).toBe(true);
    expect(session(room).battleHistory.find(b=>b.battlefieldId==='miyama_town')).toBeDefined();
  });

  it.each([
    ['p1',2,3],['p2',2,3],['p2',0,3],['p2',2,1],
  ] as const)('keeps X=3 but caps actual debit for %s at %s VP with %s live cards', (payer,balance,deckSize)=>{
    const {room}=open(false,false,false,3);
    const ticket=room.getProjection(payer).match!.view.pendingDecision!.id;
    expect(choose(room,'p1',payer==='p1'?3:1).ok).toBe(true);
    expect(choose(room,'p2',payer==='p2'?3:1).ok).toBe(true);
    const state=session(room).state;
    const payerCards=payer==='p1'?[p1Top,p1Extra,p1Third]:[p2Top,p2Extra,p2Third];
    state.players.find(p=>p.id===payer)!.vp=balance;
    // Simulate live VP depletion after the authenticated choice; keep X unchanged.
    for(const id of payerCards.slice(deckSize)){
      const card=state.cards.find(c=>c.instanceId===id)!;
      card.zone='hand';card.visibility={scope:'owner_only',ownerPlayerId:payer};
    }
    const restored=restoreMatchRoom(room.serializeRoom(),{...room.getPersistenceContext(),restorePackKind:'trusted_authoring_fixture'});
    expect(choose(restored,payer,3,ticket)).toMatchObject({ok:false});
    expect(restored.getProjection('watch').match?.view.pendingDecision).toBeUndefined();
    finishCombat(restored);
    const match=session(restored);
    expect(match.stopReason).not.toBe('backend_rejection');
    const battle=match.battleHistory.find(b=>b.battlefieldId==='miyama_town')!;
    expect(battle.winnerPlayerIds).toEqual(['p1']);
    const joined=battle.participantBreakdowns.find(p=>p.playerId===payer)!;
    const expected=payerCards.slice(0,Math.min(balance,deckSize));
    const zone=(id:string)=>match.state.cards.find(c=>c.instanceId===id)?.zone;
    if(payer==='p1'){
      for(const id of expected)expect(zone(id)).toBe('removed_from_game');
      expect(zone(p1Third)).toBe('deck');
      expect(match.state.players.find(p=>p.id===payer)!.vp).toBe(balance+nativeBattleScoring(match,payer));
      expect(match.state.players.find(p=>p.id==='p2')!.vp).toBe(9+nativeBattleScoring(match,'p2'));
    }else{
      // Three distinct basic cards from the fixture have 2 power each;
      // the registered battle breakdown must include exactly the cards paid for.
      expect(joined.basePower).toBe(expected.length*2);
      expect(zone(p1Top)).toBe('removed_from_game');
      expect(match.state.players.find(p=>p.id===payer)!.vp).toBe(nativeBattleScoring(match,payer));
    }
    expect(zone(forbiddenDiscard)).not.toBe('removed_from_game');
    expect(JSON.stringify(restored.getProjection('watch'))).not.toContain('tezcat-x:3');
  });

  it('fails closed for a disputed controller change, before moving or debiting any chosen rows',()=>{
    const {room}=open();
    expect(choose(room,'p1',1).ok).toBe(true);
    expect(choose(room,'p2',1).ok).toBe(true);
    const s=session(room).state;
    s.cards.find(c=>c.instanceId===sourceId)!.controllerPlayerId='p2';
    finishCombat(room,true);
    expect(session(room).stopReason).toBe('backend_rejection');
    expect(session(room).battleHistory).toEqual([]);
    expect(session(room).state.cards.find(c=>c.instanceId===p1Top)!.zone).toBe('deck');
    expect(session(room).state.players.find(p=>p.id==='p1')!.vp).toBe(10);
    expect(JSON.stringify(room.getProjection('watch'))).not.toContain('tezcat-x:1');
  });

  it('clears untouched Tezcat choices when actual Nursery loss restarts an earlier battlefield, then can fight the same round',()=>{
    const {room,tezcatBattlefield}=open(false,false,false,1,1,'earlier');
    const ticket=room.getProjection('p1').match!.view.pendingDecision!.id;
    expect(choose(room,'p1',1).ok).toBe(true);
    expect(choose(room,'p2',1).ok).toBe(true);
    finishCombat(room,true);
    const match=session(room);
    expect(match.state.round).toMatchObject({roundNumber:1,activePhase:'preparation'});
    expect(match.state.abilityRuntime!.events).toContainEqual(expect.objectContaining({type:'round_restarted_from_preparation',playerId:'p3'}));
    expect(match.stopReason).toBe('human_input');
    expect(match.state.players.find(p=>p.id==='p1')!.vp).toBe(10);
    expect(match.state.players.find(p=>p.id==='p2')!.vp).toBe(10);
    expect(match.state.cards.find(c=>c.instanceId===p1Top)!.zone).toBe('deck');
    expect(match.state.cards.find(c=>c.instanceId===p2Top)!.zone).toBe('deck');
    expect(match.state).not.toHaveProperty('modeState.tezcatS2Private');
    const restored=restoreMatchRoom(JSON.parse(JSON.stringify(room.serializeRoom())),{...room.getPersistenceContext(),restorePackKind:'trusted_authoring_fixture'});
    expect(choose(restored,'p1',1,ticket).ok).toBe(false);
    // Seed the next combat entry: preparation/deployment/action are an existing separate path.
    const again=session(restored).state;
    for(const p of again.players.filter(p=>['p1','p2'].includes(p.id)))p.locationId=tezcatBattlefield as LocationId;
    again.round={roundNumber:1,activePhase:'battle',prioritySeat:1,startingSeat:1};
    initializeActionTurns(again);
    finishCombat(restored);
    expect(session(restored).battleHistory.some(b=>b.battlefieldId===tezcatBattlefield)).toBe(true);
  });

  it('retains the exact paid X and lets native Nursery close joined cards before restarting the same round',()=>{
    const {room,tezcatBattlefield}=open(false,false,false,3,1,'committed');
    const oldTicket=room.getProjection('p1').match!.view.pendingDecision!.id;
    expect(choose(room,'p1',3).ok).toBe(true);
    expect(choose(room,'p2',1).ok).toBe(true);
    finishCombat(room);
    const match=session(room);
    expect(match.stopReason).toBe('human_input');
    expect(match.state.round).toMatchObject({roundNumber:3,activePhase:'preparation'});
    const receipts=match.state.abilityRuntime!.events.filter(x=>x.type==='round_restarted_from_preparation');
    expect(receipts).toEqual([expect.objectContaining({playerId:'p2',sourceCardId:'tezcat-test:nursery-native-restart'})]);
    expect(match.state.cards.find(c=>c.instanceId==='tezcat-test:nursery-native-restart')!.zone).toBe('skill');
    for(const id of [p1Top,p1Extra,p1Third,p2Top]) {
      expect(match.state.cards.find(c=>c.instanceId===id)!.zone).toBe('discard');
      expect(match.state.abilityRuntime!.cardState[id]!.active).toBe(false);
    }
    expect(match.state.cards.find(c=>c.instanceId===forbiddenDiscard)!.zone).toBe('discard');
    for(const id of [p2Extra,p2Third])expect(match.state.cards.find(c=>c.instanceId===id)!.zone).toBe('deck');
    expect(match.state).not.toHaveProperty('modeState.tezcatS2Private');
    for(const p of ['p1','p2'])expect(match.state.players.find(x=>x.id===p)!.vp).toBe(p==='p1'?7:9);
    expect(match.battleHistory).toEqual([]);
    const spectator=room.getProjection('watch').match!;
    expect(spectator.interactionWindows).toEqual([]);
    expect(spectator.rejection?.code).not.toBe('battle_rules_conflict');
    expect(spectator.logs.filter(l=>l.type==='round_restarted')).toHaveLength(1);
    expect(spectator.logs.some(l=>l.type==='battle_resolved')).toBe(false);
    const postRestart=spectator.replay.at(-1)!;
    expect(postRestart).toMatchObject({round:3,phase:'preparation'});
    const restored=restoreMatchRoom(JSON.parse(JSON.stringify(room.serializeRoom())),{...room.getPersistenceContext(),restorePackKind:'trusted_authoring_fixture'});
    expect(choose(restored,'p1',1,oldTicket).ok).toBe(false);
    expect(()=>restored.restoreToReplayCheckpoint('p2',postRestart.id)).toThrow();
    expect(restored.restoreToReplayCheckpoint('host',postRestart.id)).toBe(true);
    for(const p of ['p1','p2'])expect(session(restored).state.players.find(x=>x.id===p)!.vp).toBe(p==='p1'?7:9);
    // Re-enter a fresh combat in the same numbered round; use native priority/settlement.
    const again=session(restored).state;
    for(const p of again.players.filter(p=>['p1','p2'].includes(p.id)))p.locationId=tezcatBattlefield as LocationId;
    again.round={roundNumber:3,activePhase:'battle',prioritySeat:1,startingSeat:1};
    initializeActionTurns(again);
    finishCombat(restored);
    const after=session(restored);
    expect(after.battleHistory.find(b=>b.battlefieldId===tezcatBattlefield)).toBeDefined();
    expect(after.state.abilityRuntime!.events.filter(x=>x.type==='round_restarted_from_preparation')).toHaveLength(1);
    for(const p of ['p1','p2'])expect(after.state.players.find(x=>x.id===p)!.vp).toBe((p==='p1'?7:9)+nativeBattleScoring(after,p));
  });

  it.each([false,true])('keeps public results provisional during Stheno response, then publishes exactly once unless Nursery restarts (%s)',restart=>{
    const {room}=open(false,false,false,1,1,restart?'committed':undefined,false,true);
    for(const [player,x] of [['p1',1],['p2',0],['p3',0]] as const)expect(choose(room,player,x).ok).toBe(true);
    for(const p of ['p1','p2','p3'])expect(room.endClientTurn(p).ok).toBe(true);
    const pendingOwner=room.getProjection('p3').match!;
    const window=pendingOwner.view.responseWindow!;
    expect(window).toBeDefined();
    expect(pendingOwner.view.legalActions.some(c=>c.type==='resolve_response'&&c.abilityId==='sc-stheno-1.presence-concealment')).toBe(true);
    const publicResultLogs=(r:MatchRoom)=>r.getProjection('watch').match!.logs.filter(l=>l.type==='battle_resolved'&&l.round===1&&l.message==='miyama_town');
    expect(publicResultLogs(room)).toEqual([]);
    expect(room.getProjection('watch').match!.battleBreakdowns).toEqual([]);
    const restored=restoreMatchRoom(JSON.parse(JSON.stringify(room.serializeRoom())),{...room.getPersistenceContext(),restorePackKind:'trusted_authoring_fixture'});
    expect(restored.getProjection('p3').match!.view.responseWindow?.id).toBe(window.id);
    expect(restored.dispatchClientCommand('p3',{type:'decline_this_window',windowId:window.id}).ok).toBe(true);
    if(restart) {
      expect(session(restored).state.round).toMatchObject({roundNumber:1,activePhase:'preparation'});
      expect(session(restored).state.abilityRuntime!.events.some(e=>e.type==='round_restarted_from_preparation')).toBe(true);
      expect(publicResultLogs(restored)).toEqual([]);
      expect(restored.getProjection('watch').match!.battleBreakdowns).toEqual([]);
    } else {
      expect(publicResultLogs(restored)).toHaveLength(1);
      expect(restored.getProjection('watch').match!.battleBreakdowns.filter(b=>b.battlefieldId==='miyama_town')).toHaveLength(1);
    }
  });

  it('does not hit state-loop detection after private choices from five actual human participants',()=>{
    const {room}=open(false,false,true);
    for(const p of ['p1','p2','p3','p4']){
      expect(choose(room,p,0).ok).toBe(true);
      expect(session(room).stopReason).toBe('human_input');
      expect(room.getProjection('p5').match?.view.pendingDecision).toBeDefined();
    }
    expect(choose(room,'p5',0).ok).toBe(true);
    finishCombat(room);
    expect(session(room).battleHistory.find(x=>x.battlefieldId==='miyama_town')).toBeDefined();
  });

  it('host rewind from a pending authenticated boundary clears choices and invalidates the abandoned ticket',()=>{
    const {room}=open();
    const oldTicket=room.getProjection('p1').match!.view.pendingDecision!.id;
    expect(choose(room,'p1',1).ok).toBe(true);
    const saved=JSON.parse(JSON.stringify(room.serializeRoom()));
    const restored=restoreMatchRoom(saved,{...room.getPersistenceContext(),restorePackKind:'trusted_authoring_fixture'});
    const preWindow=restored.getProjection('watch').match!.replay.at(-1)!;
    expect(JSON.stringify(saved.session.replaySnapshots)).not.toContain('tezcatS2Private');
    expect(restored.restoreToReplayCheckpoint('host',preWindow.id)).toBe(true);
    expect(restored.getProjection('p1').match?.view.pendingDecision).toBeUndefined();
    expect(session(restored).runUntilHumanInputOrStop()).toBe('human_input');
    const next=restored.getProjection('p1').match!.view.pendingDecision!;
    expect(next.id).not.toBe(oldTicket);
    const before=restored.serializeRoom();
    expect(choose(restored,'p1',1,oldTicket).ok).toBe(false);
    expect(restored.serializeRoom()).toEqual(before);
    expect(choose(restored,'p1',0).ok).toBe(true);
  });

  it('does not route the historical action offer into the confirmed card’s Session consumer',()=>{
    const {room}=open(false,true);
    finishCombat(room);
    expect(room.getProjection('p1').match!.interactionWindows.some(x=>x.abilityId===TEZCAT_S2_ABILITY_ID)).toBe(false);
    expect(session(room).battleHistory.find(x=>x.battlefieldId==='miyama_town')).toBeDefined();
  });
});
