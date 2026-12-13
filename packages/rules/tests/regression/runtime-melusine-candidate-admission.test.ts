import { referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';
import { afterKiritsuguSetup } from '../../src/__tests__/kiritsugu-fixture-opening';
import { expect, it } from 'vitest';
import { initializeActionTurns } from '../../src/ability/interpreter';
import { createMatchSession, restoreMatchSession, type MatchSession } from '../../src/match-session';

const melusine = 'servant.melusine';
const albion = 'servant.albion';
const horizon = 'servant.melusine.skill.sc-melusine-1';
const starfall = 'servant.albion.skill.sc-albion-1';
const roster = [melusine,'servant.artoriac','servant.artoria-alt','servant.achilles','servant.drake','servant.euryale','servant.tomoe'];
const humans = ['p1','p2','p3','p4','p5','p6','p7'];

function clearRoundStart(room: MatchSession) {
  for (let i = 0; i < 14 && room.state.round.activePhase === 'round_start'; i++) {
    const window = room.state.abilityRuntime!.responseWindows[0];
    expect(window).toBeDefined();
    expect(room.dispatchPlayerAction(window!.controllerId,{type:'decline_this_window',windowId:window!.id}).ok).toBe(true);
  }
  expect(room.state.round.activePhase).toBe('preparation');
}
function finishBattle(room: MatchSession) {
  const s = room.state;
  s.round.activePhase = 'battle';
  s.eventPlacements = [];
  s.currentSituationModifiers = [];
  const start = s.round.startingSeat ?? 1;
  const ordered = s.players.filter(p => p.status === 'active')
    .sort((a,b) => Number(a.seat < start)-Number(b.seat < start) || a.seat-b.seat);
  const last = ordered[ordered.length-1]!;
  s.round.prioritySeat = last.seat;
  const result = room.passPriority(last.id);
  expect(result.ok, JSON.stringify(result.rejection)).toBe(true);
}
function nextRound(room: MatchSession) {
  const previous = room.state.round.roundNumber;
  room.runUntilHumanInputOrStop();
  expect(room.state.round.roundNumber).toBe(previous + 1);
  clearRoundStart(room);
}

it('production seven-seat Melusine takes two native losses, transforms once, restores and completes Starfall', () => {
  expect(() => afterKiritsuguSetup(createMatchSession({ startingServantIds:[albion,...roster.slice(1)] }))).toThrow(/unavailable servant/);
  let room = afterKiritsuguSetup(createMatchSession({ seed:20261204, startingMasterIds:referenceSevenMasters, startingServantIds:roster, humanPlayerIds:humans }));
  clearRoundStart(room);
  expect(room.state.players).toHaveLength(7);
  const owner = room.state.players.find(p=>p.servantCardId===melusine)!.id;
  const foe = room.state.players.find(p=>p.id!==owner)!.id;
  const source = room.state.cards.find(c=>c.definitionId===horizon&&c.ownerPlayerId===owner)!.instanceId;
  for(const round of [1,2]){
    const s=room.state;
    expect(s.round.roundNumber).toBe(round);
    for(const peer of s.players) peer.locationId=peer.id===owner||peer.id===foe?'miyama_town':'shinto';
    const enemy=s.cards.find(c=>c.ownerPlayerId===foe && ['deck','hand','discard'].includes(c.zone) &&
      s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack' &&
      Number(s.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.basePower)>0)!;
    expect(enemy).toBeDefined();
    enemy.zone='attack_area';
    enemy.visibility={scope:'public'};
    s.abilityRuntime!.cardState[enemy.instanceId]={active:true,faceDown:false,playedRound:round};
    finishBattle(room);
    room=restoreMatchSession(room.serializeSession());
    const played=room.state.cards.find(c=>c.instanceId===source)!;
    if(round===1){
      expect(played.visibility.scope).toBe('public');
      expect(room.state.players.find(p=>p.id===owner)?.servantCardId).toBe(melusine);
      expect(room.state.abilityRuntime!.revealedServants).not.toContain(owner);
      nextRound(room);
    } else {
      expect(played.zone).toBe('removed_from_game');
      expect(room.state.players.find(p=>p.id===owner)?.servantCardId).toBe(albion);
      expect(room.state.abilityRuntime!.revealedServants).toContain(owner);
      expect(room.state.cards.filter(c=>c.ownerPlayerId===owner&&['deck','hand'].includes(c.zone))).toHaveLength(12);
      const skills=room.state.cards.filter(c=>c.ownerPlayerId===owner&&c.definitionId.startsWith(albion+'.skill.'));
      expect(skills).toHaveLength(3);
      expect(skills.every(c=>c.generatedBy===source)).toBe(true);
    }
  }
  nextRound(room);
  const current=room.state;
  current.round.activePhase='action'; current.round.prioritySeat=current.players.find(p=>p.id===owner)!.seat;
  for(const p of current.players){
    p.locationId=p.id===owner?'magic_workshop':'shinto';
    if(p.id===owner) p.mana=12;
  }
  initializeActionTurns(current);
  expect(room.dispatchPlayerAction(owner,{type:'normal_move',locationId:'recon'}).ok).toBe(true);
  room=restoreMatchSession(room.serializeSession());
  const response=room.getPlayerView(owner).legalActions.find(a=>a.type==='resolve_response')!;
  expect(response).toBeDefined();
  expect(room.dispatchPlayerAction(owner,response).ok).toBe(true);
  const pick=room.getPlayerView(owner).legalActions.find(a=>a.type==='choose_target')!;
  expect(pick.candidates).toContain('magic_workshop');
  expect(pick.candidates).not.toContain('recon');
  expect(room.getPlayerView(foe).legalActions.some(a=>a.type==='choose_target')).toBe(false);
  const baseline=room.state.players.find(p=>p.id===owner)!;
  const mana=baseline.mana, vp=baseline.vp;
  expect(room.dispatchPlayerAction(owner,{type:'choose_target',decisionId:pick.decisionId,selectedIds:['magic_workshop']}).ok).toBe(true);
  expect(room.state.cards.find(c=>c.ownerPlayerId===owner&&c.definitionId===starfall)?.zone).toBe('attack_area');
  const relocated=room.state.players.find(p=>p.id===owner)!;
  expect(relocated).toMatchObject({locationId:'magic_workshop',mana:mana+4,vp:vp+2});
  finishBattle(room);
  expect(room.state.players.find(p=>p.id===owner)!.mana).toBe(mana+4-8);
  const restored=restoreMatchSession(room.serializeSession());
  expect(restored.state.players.find(p=>p.id===owner)).toMatchObject({servantCardId:albion,mana:mana+4-8});
});
