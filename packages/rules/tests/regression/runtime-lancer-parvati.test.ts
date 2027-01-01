import {validParvatiAroundHistory} from '../../src/ability/parvati-around';
import {settleShirouAvalon} from '../../src/ability/shirou-elimination-rescue';
import {parvatiAtEliminationRisk} from '../../src/ability/parvati-elimination';
import { describe, expect, it } from 'vitest';
import {
  createMatchSession,
  restoreMatchSession,
  getLegalActions,
  calculateCardPower,
  projectCurrentPlayerPowers,
} from '../../src/index';
import { roundEndHandLimit, stageRoundEndHandLimit } from '../../src/ability/round-end-hand-limit';
import { hasEffectDefeat } from '../../src/ability/effect-defeat';
import { installRulerSealMovementLock } from '../../src/core/rule-overrides';
import { finishOpening, referenceSevenMasters } from '../acceptance/seven-roster-test-helpers';

function createParvatiSession(seed = 20261230) {
  const session = createMatchSession({
    seed,
    startingMasterIds: [...referenceSevenMasters],
    startingServantIds: [
      'servant.parvati',
      'servant.artoriac',
      'servant.drake',
      'servant.achilles',
      'servant.artoria-alt',
      'servant.ereshkigal',
      'servant.tomoe',
    ],
    humanPlayerId: 'p1',
    humanPlayerIds: ['p1', 'p2', 'p3'],
    preserveRosterOrder: true,
  });
  finishOpening(session);
  return session;
}

const playerOf = (session: ReturnType<typeof createMatchSession>, id: string) =>
  session.state.players.find(pl => pl.id === id)!;

const cardOf = (session: ReturnType<typeof createMatchSession>, id: string) =>
  session.state.cards.find(c => c.instanceId === id)!;

function setActionTurn(session: ReturnType<typeof createMatchSession>, playerId: string, round = 1) {
  const s = session.state;
  const p = playerOf(session, playerId);
  s.round = { roundNumber: round, activePhase: 'action', prioritySeat: p.seat };
  (s as { modeState?: Record<string, unknown> }).modeState = {
    actionTurns: { version: 1, round, byPlayer: { [p.id]: { movement: 'skipped', regularPlay: 'pending' } } },
  };
}

function stageAndConfirmSkill(session: ReturnType<typeof createMatchSession>, playerId: string, skillCardId: string) {
  const stage1 = session.dispatchPlayerAction(playerId, { type: 'stage_attack_card', cardInstanceId: skillCardId, faceDown: false });
  expect(stage1.ok, JSON.stringify(stage1.rejection)).toBe(true);
  if (!getLegalActions(session.state, playerId).some(a => a.type === 'confirm_staged_attack')) {
    const second = getLegalActions(session.state, playerId).find(a => a.type === 'stage_attack_card' && a.faceDown === true && a.cardInstanceId !== skillCardId);
    if (second && second.type === 'stage_attack_card') {
      expect(session.dispatchPlayerAction(playerId, { type: 'stage_attack_card', cardInstanceId: second.cardInstanceId, faceDown: true }).ok).toBe(true);
    }
  }
  const confirm = session.dispatchPlayerAction(playerId, { type: 'confirm_staged_attack' });
  expect(confirm.ok, JSON.stringify(confirm.rejection)).toBe(true);
}

describe('Lancer Batch 2b: Parvati (帕尔瓦蒂)', () => {
  it('cannot grant the extra ordinary refill from a fabricated publication or a physical non-native S1', () => {
    const session=createParvatiSession(105), s=session.state;
    const p=s.players.find(x=>x.servantCardId==='servant.parvati')!;
    const source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.parvati.skill.sc-parvati-1')!;
    const np=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.parvati.skill.sc-parvati-3')!;
    expect(roundEndHandLimit(s,p.id)).toBe(3);
    s.abilityRuntime!.revealedServants.push(p.id);
    expect(roundEndHandLimit(s,p.id)).toBe(3);
    s.abilityRuntime!.revealedServants.pop();
    p.mana=16;p.locationId='miyama_town';setActionTurn(session,p.id,1);
    stageAndConfirmSkill(session,p.id,np.instanceId);
    expect(s.abilityRuntime!.revealedServants).toContain(p.id);
    expect(roundEndHandLimit(s,p.id)).toBe(4);
    const copy=structuredClone(s), exposed=copy.cards.find(c=>c.instanceId===source.instanceId)!;
    exposed.ownerPlayerId=copy.players.find(x=>x.id!==p.id)!.id;
    expect(roundEndHandLimit(copy,p.id)).toBe(3);
  });

  it('never arms Trishula defeat from a naked player counter without its actual three-card effect batch', () => {
    const session=createParvatiSession(106),s=session.state;
    const p=s.players.find(x=>x.servantCardId==='servant.parvati')!;
    const np=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.parvati.skill.sc-parvati-3')!;
    const opponent=s.players.find(x=>x.id!==p.id)!;
    for(const pl of s.players)pl.locationId='magic_workshop';
    p.locationId='miyama_town';opponent.locationId='miyama_town';p.mana=16;setActionTurn(session,p.id,1);
    stageAndConfirmSkill(session,p.id,np.instanceId);
    expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===np.instanceId&&f.playerId===p.id&&!f.faceDown)).toBe(true);
    s.round={roundNumber:1,activePhase:'battle',prioritySeat:p.seat};
    ((s.abilityRuntime!.structuredPlayerFlagsByPlayer??={})[p.id]??={}).parvati_trishula_defeat_round=1;
    expect(session.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:np.instanceId,abilityId:'sc-parvati-3.trishula-defeat'}).ok).toBe(false);
  });
  it('sc-parvati-1 draws 3 and grants +1 hand limit on True Name Release, and elimination-risk boost activates only when the actual next elimination removes the player', () => {
    const session = createParvatiSession(101);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.parvati')!.id;
    const s1Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.parvati.skill.sc-parvati-1')!.instanceId;
    const s3Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.parvati.skill.sc-parvati-3')!.instanceId;

    // Before True Name Release: hand limit is 3
    expect(roundEndHandLimit(session.state, p1Id)).toBe(3);

    // Elimination risk check in Round 8 (keep top 4):
    // Case A: strictly safe 4th place ([10, 9, 8, 7, 5, 4, 3], Parvati = 7) -> blocked
    playerOf(session, p1Id).vp = 7;
    const otherVpsSafe = [10, 9, 8, 5, 4, 3];
    session.state.players.filter(pl => pl.id !== p1Id).forEach((pl, idx) => { pl.vp = otherVpsSafe[idx]!; pl.pseudoVp = 0; });
    setActionTurn(session, p1Id, 8);
    expect(session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s1Id,
      abilityId: 'sc-parvati-1.elimination-boost',
    }).ok).toBe(false);

    // Case A2 (F1-R2): opponent pseudoVp pushes Parvati into elimination risk -> allowed
    const pseudoSession = createParvatiSession(103);
    const pp1 = pseudoSession.state.players.find(p => p.servantCardId === 'servant.parvati')!.id;
    const ps1 = pseudoSession.state.cards.find(c => c.controllerPlayerId === pp1 && c.definitionId === 'servant.parvati.skill.sc-parvati-1')!.instanceId;
    playerOf(pseudoSession, pp1).vp = 7;
    pseudoSession.state.players.filter(pl => pl.id !== pp1).forEach((pl, idx) => { pl.vp = otherVpsSafe[idx]!; pl.pseudoVp = 0; });
    pseudoSession.state.players.filter(pl => pl.id !== pp1)[3]!.pseudoVp = 3; // effective 8 > Parvati 7 -> Parvati is now 5th
    setActionTurn(pseudoSession, pp1, 8);
    expect(pseudoSession.dispatchPlayerAction(pp1, {
      type: 'activate_ability',
      cardInstanceId: ps1,
      abilityId: 'sc-parvati-1.elimination-boost',
    }).ok).toBe(true);

    // Case B: Round 11 (no elimination) -> blocked even at lowest VP
    playerOf(session, p1Id).vp = 0;
    setActionTurn(session, p1Id, 11);
    expect(session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s1Id,
      abilityId: 'sc-parvati-1.elimination-boost',
    }).ok).toBe(false);

    // Case C: tied at 4th/5th cutoff is safe under the actual shared rule (owner 2026-12-31 clarification).
    playerOf(session, p1Id).vp = 6;
    const otherVpsTied = [10, 9, 8, 6, 4, 3];
    session.state.players.filter(pl => pl.id !== p1Id).forEach((pl, idx) => { pl.vp = otherVpsTied[idx]!; });
    setActionTurn(session, p1Id, 8);
    expect(session.dispatchPlayerAction(p1Id,{
      type:'activate_ability',cardInstanceId:s1Id,abilityId:'sc-parvati-1.elimination-boost',
    }).ok).toBe(false);
    playerOf(session,p1Id).vp=5;
    const boost = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s1Id,
      abilityId: 'sc-parvati-1.elimination-boost',
    });
    expect(boost.ok, JSON.stringify(boost.rejection)).toBe(true);

    // Play sc-parvati-3 -> True Name Release triggers Twin Draw (+3 cards) and +1 hand limit (3 -> 4), and attack gets +1 power (3 -> 4)
    playerOf(session, p1Id).mana = 10;
    const handBefore = session.state.cards.filter(c => c.controllerPlayerId === p1Id && c.zone === 'hand').length;
    stageAndConfirmSkill(session, p1Id, s3Id);
    expect(session.state.abilityRuntime!.revealedServants).toContain(p1Id);
    expect(roundEndHandLimit(session.state, p1Id)).toBe(4);
    const handAfter = session.state.cards.filter(c => c.controllerPlayerId === p1Id && c.zone === 'hand').length;
    // Played 1 face-down hand card if staged + drew 3 from Twin Draw -> net >= +2
    expect(handAfter).toBeGreaterThanOrEqual(handBefore + 2);
    expect(calculateCardPower(session.state, s3Id, 0).value).toBe(4);

    // Round-end hand limit allows keeping 4 cards without triggering discard
    const p1Hand = session.state.cards.filter(c => c.controllerPlayerId === p1Id && c.zone === 'hand');
    while (p1Hand.length > 4) p1Hand.pop()!.zone = 'discard';
    while (p1Hand.length < 4) {
      const extra = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.zone === 'deck')!;
      extra.zone = 'hand';
      p1Hand.push(extra);
    }
    session.state.round = { roundNumber: 8, activePhase: 'round_end', prioritySeat: playerOf(session, p1Id).seat };
    expect(stageRoundEndHandLimit(session.state, [playerOf(session, p1Id)])).toBe(false);

    // F2-R2: real startRound auto-refill brings Parvati's hand up to 4 after True Name Release
    const refillSession = createParvatiSession(102);
    const rp1 = refillSession.state.players.find(p => p.servantCardId === 'servant.parvati')!.id;
    const refillS3=refillSession.state.cards.find(c=>c.controllerPlayerId===rp1&&c.definitionId==='servant.parvati.skill.sc-parvati-3')!;
    playerOf(refillSession,rp1).mana=16;playerOf(refillSession,rp1).locationId='miyama_town';setActionTurn(refillSession,rp1,1);
    stageAndConfirmSkill(refillSession,rp1,refillS3.instanceId);
    expect(roundEndHandLimit(refillSession.state,rp1)).toBe(4);
    for (const c of refillSession.state.cards.filter(c => c.controllerPlayerId === rp1 && c.zone === 'hand')) {
      c.zone = 'discard';
    }
    (refillSession as unknown as { startRound(round: number): void }).startRound(2);
    expect(refillSession.state.cards.filter(c => c.controllerPlayerId === rp1 && c.zone === 'hand').length).toBe(4);

    // Battle win with elimination-boost active grants +1 bonus VP
    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    const p2Id = session.state.players.find(p => p.id !== p1Id)!.id;
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'miyama_town';
    const vpBeforeBattle = playerOf(session, p1Id).vp;
    session.state.round = { roundNumber: 8, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    // Won miyama_town: at least +2 contest + 1 elimination-boost = +3 VP
    expect(playerOf(session, p1Id).vp).toBeGreaterThanOrEqual(vpBeforeBattle + 3);
  });

  it('predicts only the actual shared cutoff at the next R8/R9/R10 checkpoint, including pseudo VP and active status',()=>{
    const session=createParvatiSession(107),s=session.state,p=playerOf(session,'p1');
    for(const [round,keep] of [[7,4],[8,4],[9,3],[10,2]] as const){
      s.round.roundNumber=round;
      p.vp=6;p.pseudoVp=0;
      s.players.filter(x=>x.id!==p.id).forEach((x,i)=>{x.vp=i<keep-1?10-i:i===keep-1?6:0;x.pseudoVp=0;});
      expect(parvatiAtEliminationRisk(s,p.id)).toBe(false);
      p.vp=5;expect(parvatiAtEliminationRisk(s,p.id)).toBe(true);
      p.pseudoVp=1;expect(parvatiAtEliminationRisk(s,p.id)).toBe(false);
    }
    p.pseudoVp=0;p.status='eliminated';expect(parvatiAtEliminationRisk(s,p.id)).toBe(false);
    p.status='active';s.round.roundNumber=11;expect(parvatiAtEliminationRisk(s,p.id)).toBe(false);
  });
  it('actual 3X pseudo-VP purchased opening configuration keeps a safe Parvati tied at the real R8 cutoff',()=>{
    const m=createMatchSession({seed:101,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3'],
      startingMasterIds:[...referenceSevenMasters],startingPseudoVpByPlayerId:{p1:1},
      startingServantIds:['servant.parvati','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    finishOpening(m);const p=playerOf(m,'p1');expect(p.pseudoVp).toBe(1);p.vp=5;
    m.state.players.filter(x=>x.id!==p.id).forEach((other,i)=>{other.vp=[10,9,8,6,4,3][i]!;});
    setActionTurn(m,p.id,8);const cmd={type:'activate_ability' as const,cardInstanceId:'p1-servant.parvati.skill.sc-parvati-1',abilityId:'sc-parvati-1.elimination-boost'};
    expect(m.dispatchPlayerAction(p.id,cmd).ok).toBe(false);
    p.vp=4;expect(m.dispatchPlayerAction(p.id,cmd).ok).toBe(true);
  });
  it('does not consume a native automatic first-elimination rescue merely by predicting the Parvati risk',()=>{
    const m=createMatchSession({seed:17,preserveRosterOrder:true,randomizeInitialSeats:false,humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3'],
      startingMasterIds:['master.shirou-emiya','master.waver','master.celenike','master.dan','master.caren','master.bazett','master.fujino'],
      startingServantIds:['servant.parvati','servant.drake','servant.achilles','servant.tomoe','servant.kintoki','servant.jeanne','servant.medea']});
    finishOpening(m);const s=m.state,p=playerOf(m,'p1');
    setActionTurn(m,p.id,8);p.vp=0;p.mana=10;for(const other of s.players.filter(x=>x.id!==p.id))other.vp=10;
    const before=structuredClone(s.abilityRuntime!.usedAbilities);
    expect(parvatiAtEliminationRisk(s,p.id)).toBe(false);expect(s.abilityRuntime!.usedAbilities).toEqual(before);expect(p.mana).toBe(10);
    // The existing authoritative automatic rescue, not the prediction, consumes it at the real round-end boundary.
    s.round.activePhase='round_end';expect(settleShirouAvalon(s,[p.id])).toEqual([]);expect(p.mana).toBe(0);
    setActionTurn(m,p.id,9);expect(parvatiAtEliminationRisk(s,p.id)).toBe(true);
  });
  it('a genuinely recycled same-colour batch cannot restore a narrowed or falsified movement window',()=>{
    const session=createParvatiSession(205),s=session.state;
    const p=s.players.find(x=>x.servantCardId==='servant.parvati')!;
    const source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.parvati.skill.sc-parvati-2')!;
    p.mana=12;p.locationId='miyama_town';setActionTurn(session,p.id,1);
    stageAndConfirmSkill(session,p.id,source.instanceId);
    const drawn=s.abilityRuntime!.pendingDecision!;expect(drawn.target.id).toBe('parvati-imaginary-discard');
    expect(session.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:drawn.id,selectedIds:['keep']}).ok).toBe(true);
    const cards=s.cards.filter(c=>c.ownerPlayerId===p.id&&c.definitionId==='card.carda3');
    expect(cards).toHaveLength(3);for(const c of cards){c.zone='discard';c.visibility={scope:'public'};}
    expect(session.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-parvati-2.imaginary-around'}).ok).toBe(true);
    const d=s.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:d.id,selectedIds:cards.map(c=>c.instanceId)}).ok).toBe(true);
    const move=s.abilityRuntime!.pendingDecision!;
    expect(move.target.id).toBe('parvati-imaginary-move');expect(move.candidates.length).toBeGreaterThan(1);
    expect(cards.every(c=>cardOf(session,c.instanceId).zone==='deck')).toBe(true);
    const rt=s.abilityRuntime!,receipt=rt.events.find(e=>e.type==='parvati_around_recycled')!;
    const oldDetails=receipt.details!,oldKeys=rt.processedEvents;
    const oldMarker='parvati-around:'+JSON.stringify([receipt.playerId,receipt.sourceCardId,receipt.roundNumber,oldDetails]);
    const changed=JSON.parse(oldDetails.attributes!);for(const row of changed)row.attrs=['\u529b\u91cf'];
    receipt.details={...oldDetails,attributes:JSON.stringify(changed)};
    const changedMarker='parvati-around:'+JSON.stringify([receipt.playerId,receipt.sourceCardId,receipt.roundNumber,receipt.details]);
    rt.processedEvents=oldKeys.map(k=>k===oldMarker?changedMarker:k);
    // Even a re-keyed identical branch cannot contradict the frozen independent native move attributes.
    expect(validParvatiAroundHistory(s)).toBe(false);
    expect(()=>restoreMatchSession(session.serializeSession(),{restorePackKind:'production_executable'})).toThrow();
    receipt.details=oldDetails;rt.processedEvents=oldKeys;
    const choices=[...move.candidates];
    move.candidates=choices.slice(0,1);
    expect(()=>restoreMatchSession(session.serializeSession(),{restorePackKind:'production_executable'})).toThrow();
    move.candidates=choices;
    move.context.selections['parvati-discard-basics']=[cards[0]!.instanceId,cards[0]!.instanceId,cards[1]!.instanceId];
    expect(()=>restoreMatchSession(session.serializeSession(),{restorePackKind:'production_executable'})).toThrow();
  });
  it('sc-parvati-2 plays below 8 mana, offers draw+optional discard (surviving restore), and shuffles 3 discard basics for +4 total power or move', () => {
    const session = createParvatiSession(202);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.parvati')!.id;
    const s2Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.parvati.skill.sc-parvati-2')!.instanceId;

    // Low-mana play (< 8 mana): 3 mana -> plays cost 2 cleanly (3 -> 1)
    playerOf(session, p1Id).mana = 3;
    playerOf(session, p1Id).locationId = 'miyama_town';
    setActionTurn(session, p1Id, 1);
    stageAndConfirmSkill(session, p1Id, s2Id);
    expect(playerOf(session, p1Id).mana).toBe(1);

    // On-play trigger opened parvati-imaginary-discard pending decision
    const discDec = session.state.abilityRuntime!.pendingDecision!;
    expect(discDec.target.id).toBe('parvati-imaginary-discard');
    expect(discDec.candidates).toEqual(['keep', 'discard']);
    const drawnCardId = discDec.context.selections['parvati-drawn-card']![0]!;

    // 3-view privacy during parvati-imaginary-discard: drawnName visible to p1, NOT leaked to opponent/spectator
    const p2Id = session.state.players.find(p => p.id !== p1Id)!.id;
    const oppClient = session.projectToClientState(p2Id);
    const specClient = session.projectToClientState('spectator');
    expect(oppClient.interactionWindows.some(w => w.id === discDec.id)).toBe(false);
    expect(specClient.interactionWindows.some(w => w.id === discDec.id)).toBe(false);

    // Pending decision survives serialize/restore
    const restored = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'production_executable',
    });
    expect(restored.state.abilityRuntime?.pendingDecision?.target.id).toBe('parvati-imaginary-discard');

    // Choose 'discard' -> drawn card moves to discard
    expect(session.dispatchPlayerAction(p1Id, { type: 'choose_target', decisionId: discDec.id, selectedIds: ['discard'] }).ok).toBe(true);
    expect(cardOf(session, drawnCardId).zone).toBe('discard');

    // Branch 1: 3 distinct attributes (Strength, Agility, Magic) in discard -> +4 total combat power
    const bCard = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'card.cardb1')!;
    const qCard = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'card.cardq1')!;
    const aCard = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'card.carda3')!;
    for (const c of [bCard, qCard, aCard]) c.zone = 'discard';

    const beforeTotal = projectCurrentPlayerPowers(session.state, [p1Id])[p1Id] ?? 0;
    const act1 = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s2Id,
      abilityId: 'sc-parvati-2.imaginary-around',
    });
    expect(act1.ok, JSON.stringify(act1.rejection)).toBe(true);
    const pick1 = session.state.abilityRuntime!.pendingDecision!;
    expect(session.dispatchPlayerAction(p1Id, {
      type: 'choose_target',
      decisionId: pick1.id,
      selectedIds: [bCard.instanceId, qCard.instanceId, aCard.instanceId],
    }).ok).toBe(true);
    expect([bCard, qCard, aCard].every(c => cardOf(session, c.instanceId).zone === 'deck')).toBe(true);
    expect((projectCurrentPlayerPowers(session.state, [p1Id])[p1Id] ?? 0) - beforeTotal).toBe(4);

    // Branch 2 (fresh session): 3 same-attribute (3x Magic) in discard -> opens move decision to any enabled location
    const session2 = createParvatiSession(203);
    const p1b = session2.state.players.find(p => p.servantCardId === 'servant.parvati')!.id;
    const s2b = session2.state.cards.find(c => c.controllerPlayerId === p1b && c.definitionId === 'servant.parvati.skill.sc-parvati-2')!.instanceId;
    playerOf(session2, p1b).locationId = 'miyama_town';
    playerOf(session2,p1b).mana=12;setActionTurn(session2,p1b,1);stageAndConfirmSkill(session2,p1b,s2b);
    expect(session2.dispatchPlayerAction(p1b,{type:'choose_target',decisionId:session2.state.abilityRuntime!.pendingDecision!.id,selectedIds:['keep']}).ok).toBe(true);

    const threeArts = session2.state.cards.filter(c => c.controllerPlayerId === p1b && c.definitionId === 'card.carda3');
    expect(threeArts).toHaveLength(3);
    for (const c of threeArts) c.zone = 'discard';

    const act2 = session2.dispatchPlayerAction(p1b, {
      type: 'activate_ability',
      cardInstanceId: s2b,
      abilityId: 'sc-parvati-2.imaginary-around',
    });
    expect(act2.ok, JSON.stringify(act2.rejection)).toBe(true);
    const pick2 = session2.state.abilityRuntime!.pendingDecision!;
    expect(session2.dispatchPlayerAction(p1b, {
      type: 'choose_target',
      decisionId: pick2.id,
      selectedIds: threeArts.map(c => c.instanceId),
    }).ok).toBe(true);
    const moveDec = session2.state.abilityRuntime!.pendingDecision!;
    expect(moveDec.target.id).toBe('parvati-imaginary-move');
    expect(moveDec.candidates).toContain('shinto');
    // parvati-imaginary-move survives save/restore
    const restoredMove = restoreMatchSession(JSON.parse(JSON.stringify(session2.serializeSession())), {
      restorePackKind: 'production_executable',
    });
    expect(restoredMove.state.abilityRuntime?.pendingDecision?.target.id).toBe('parvati-imaginary-move');

    expect(session2.dispatchPlayerAction(p1b, {
      type: 'choose_target',
      decisionId: moveDec.id,
      selectedIds: ['shinto'],
    }).ok).toBe(true);
    expect(playerOf(session2, p1b).locationId).toBe('shinto');

    // B1-R2 regression: rulerSealMovementLocked blocks parvati-imaginary-move without opening an unresolvable move decision
    const sessionLock = createParvatiSession(204);
    const lp1 = sessionLock.state.players.find(p => p.servantCardId === 'servant.parvati')!.id;
    const ls2 = sessionLock.state.cards.find(c => c.controllerPlayerId === lp1 && c.definitionId === 'servant.parvati.skill.sc-parvati-2')!.instanceId;
    playerOf(sessionLock, lp1).locationId = 'miyama_town';
    playerOf(sessionLock,lp1).mana=12;setActionTurn(sessionLock,lp1,1);stageAndConfirmSkill(sessionLock,lp1,ls2);
    expect(sessionLock.dispatchPlayerAction(lp1,{type:'choose_target',decisionId:sessionLock.state.abilityRuntime!.pendingDecision!.id,selectedIds:['keep']}).ok).toBe(true);
    installRulerSealMovementLock(sessionLock.state, lp1);
    const lockArts = sessionLock.state.cards.filter(c => c.controllerPlayerId === lp1 && c.definitionId === 'card.carda3');
    for (const c of lockArts) c.zone = 'discard';
    expect(sessionLock.dispatchPlayerAction(lp1, { type: 'activate_ability', cardInstanceId: ls2, abilityId: 'sc-parvati-2.imaginary-around' }).ok).toBe(true);
    const lockPick = sessionLock.state.abilityRuntime!.pendingDecision!;
    expect(sessionLock.dispatchPlayerAction(lp1, { type: 'choose_target', decisionId: lockPick.id, selectedIds: lockArts.map(c => c.instanceId) }).ok).toBe(true);
    expect(sessionLock.state.abilityRuntime?.pendingDecision).toBeUndefined();
    expect(playerOf(sessionLock, lp1).locationId).toBe('miyama_town');
  });

  it.each([
    {branch:'movement',attrs:[['\u529b\u91cf','\u9b54\u672f'],['\u8fc5\u6377','\u9b54\u6cd5'],['\u9b54\u672f']]},
    {branch:'power',attrs:[['\u529b\u91cf','\u7279\u6b8a'],['\u9b54\u672f'],['\u654f\u6377']]},
    {branch:'none',attrs:[['\u529b\u91cf','\u9b54\u672f'],['\u8fc5\u6377','\u9b54\u6cd5'],['\u529b\u91cf','\u654f\u6377']]}
  ])('settles the owner-confirmed multi-attribute $branch with actual discard recycling and a bounded attribute fixture',({branch,attrs})=>{
    const m=createParvatiSession(205),s=m.state,p=s.players.find(x=>x.servantCardId==='servant.parvati')!;
    const source=s.cards.find(c=>c.ownerPlayerId===p.id&&c.definitionId==='servant.parvati.skill.sc-parvati-2')!;
    p.locationId='miyama_town';p.mana=12;setActionTurn(m,p.id);stageAndConfirmSkill(m,p.id,source.instanceId);
    expect(m.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['keep']}).ok).toBe(true);
    const cards=s.cards.filter(c=>c.ownerPlayerId===p.id&&c.definitionId==='card.carda3');expect(cards).toHaveLength(3);
    // Current production has no multi-attribute basic print or discard transformation surviving zone cleanup.
    // Bound only the input attributes; the real native choice, physical moves, modifier and location are not injected.
    cards.forEach((c,i)=>{c.zone='discard';c.visibility={scope:'public'};(s.abilityRuntime!.cardState[c.instanceId]??={}).attributeOverrides=attrs[i]!;});
    const before=projectCurrentPlayerPowers(s,[p.id])[p.id]??0;
    expect(m.dispatchPlayerAction(p.id,{type:'activate_ability',cardInstanceId:source.instanceId,abilityId:'sc-parvati-2.imaginary-around'}).ok).toBe(true);
    expect(m.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:cards.map(c=>c.instanceId)}).ok).toBe(true);
    expect(cards.every(c=>cardOf(m,c.instanceId).zone==='deck')).toBe(true);
    expect(s.abilityRuntime!.events.find(e=>e.type==='parvati_around_recycled')?.details?.branch).toBe(branch);
    expect((projectCurrentPlayerPowers(s,[p.id])[p.id]??0)-before).toBe(branch==='power'?4:0);
    // The bounded injected discard transform is intentionally not a signed replay fixture.
    // Validate the actual post-cleanup authoritative recycle history, then commit the real move.
    expect(validParvatiAroundHistory(s)).toBe(true);
    if(branch==='movement'){
      const move=s.abilityRuntime!.pendingDecision!;expect(move.target.id).toBe('parvati-imaginary-move');expect(move.candidates).toContain('shinto');
      expect(m.dispatchPlayerAction(p.id,{type:'choose_target',decisionId:move.id,selectedIds:['shinto']}).ok).toBe(true);
      expect(playerOf(m,p.id).locationId).toBe('shinto');
    }else expect(s.abilityRuntime!.pendingDecision).toBeUndefined();
  });
  it.each(['before','after'] as const)('actual Astolfo closure %s the battle defeat selection respects the unified live-source and settled-result rule',when=>{
    const m=createMatchSession({seed:20260904,preserveRosterOrder:true,humanPlayerId:'p1',humanPlayerIds:['p1','p2','p3'],
      startingMasterIds:['master.kayneth','master.shinji','master.kiritsugu','master.maiya','master.gatou','master.irisviel','master.olga-marie'],
      startingServantIds:['servant.parvati','servant.astolfo','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']});
    finishOpening(m);const s=m.state,p=playerOf(m,'p1'),op=playerOf(m,'p2');
    s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;
    for(const x of s.players){x.locationId=['p1','p2','p3'].includes(x.id)?'miyama_town':'magic_workshop';x.mana=20;}
    const source='p1-servant.parvati.skill.sc-parvati-3',astolfo='p2-servant.astolfo.skill.sc-astolfo-3';
    // This fixture already removes the opening situation; also remove exactly its cached mode rules.
    const openingMode=(s as {modeState?:Record<string,unknown>}).modeState!;
    const shadow='situation.angra_mainyu_shadow';
    const openingForbids=openingMode.cardPlayForbids as {sourceId?:string}[]|undefined;
    if(openingForbids)openingMode.cardPlayForbids=openingForbids.filter(rule=>rule.sourceId!==shadow);
    if(openingMode.situationPowerSourceId===shadow){delete openingMode.situationPowerSourceId;delete openingMode.situationPowerLocations;}
    // Bound this fixture before either real play. Keep all other committed mode histories.
    const enterFixtureAction=(actor:string)=>{
      const pl=playerOf(m,actor), round=1;
      s.round={roundNumber:round,activePhase:'action',prioritySeat:pl.seat};
      const stateWithMode=s as typeof s & {modeState?:Record<string,unknown>};
      const mode=stateWithMode.modeState??={};
      const previous=mode.actionTurns as {round?:number;byPlayer?:Record<string,unknown>}|undefined;
      mode.actionTurns={version:1,round,byPlayer:{...(previous?.round===round?previous.byPlayer??{}:{}),
        [actor]:{movement:'skipped',regularPlay:'pending'}}};
    };
    const arts=s.cards.filter(c=>c.ownerPlayerId==='p1'&&c.definitionId==='card.carda3');
    expect(arts).toHaveLength(3);
    const artIds=arts.map(c=>c.instanceId);
    for(const c of arts){c.zone='hand';c.visibility={scope:'owner_only',ownerPlayerId:'p1'};}
    // A different basic is the regular dark supplement; never put a played Arts back in hand.
    const extra=s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='hand'&&!artIds.includes(c.instanceId)&&
      s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack')??
      s.cards.find(c=>c.ownerPlayerId==='p1'&&c.zone==='deck'&&!artIds.includes(c.instanceId)&&
        s.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack');
    expect(extra).toBeDefined();
    extra!.zone='hand';extra!.visibility={scope:'owner_only',ownerPlayerId:'p1'};
    enterFixtureAction('p1');
    const staged=m.dispatchPlayerAction('p1',{type:'stage_attack_card',cardInstanceId:source,faceDown:false});
    expect(staged.ok,JSON.stringify(staged.rejection)).toBe(true);
    if(!getLegalActions(s,'p1').some(a=>a.type==='confirm_staged_attack')){
      const second=getLegalActions(s,'p1').find(a=>a.type==='stage_attack_card'&&a.faceDown===true&&
        a.cardInstanceId===extra!.instanceId);
      expect(second).toBeDefined();
      expect(m.dispatchPlayerAction('p1',second!).ok).toBe(true);
    }
    expect(m.dispatchPlayerAction('p1',{type:'confirm_staged_attack'}).ok).toBe(true);
    expect(artIds.every(id=>cardOf(m,id).zone==='hand')).toBe(true);
    expect(m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source,abilityId:'sc-parvati-3.trishula-play'}).ok).toBe(true);
    expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:arts.map(c=>c.instanceId)}).ok).toBe(true);
    enterFixtureAction('p2');stageAndConfirmSkill(m,'p2',astolfo);
    s.round.activePhase='battle';
    if(when==='after'){
      s.round.prioritySeat=p.seat;
      expect(m.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source,abilityId:'sc-parvati-3.trishula-defeat'}).ok).toBe(true);
      expect(m.dispatchPlayerAction('p1',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:['p3']}).ok).toBe(true);
      expect(hasEffectDefeat(s,'p3')).toBe(true);
    }
    s.round.prioritySeat=op.seat;
    for(const other of s.players)if(other.id!=='p2')other.mana=0;
    expect(m.dispatchPlayerAction('p2',{type:'activate_ability',cardInstanceId:astolfo,abilityId:astolfo.slice(3)+'.casseur-de-logistille'}).ok).toBe(true);
    expect(s.abilityRuntime!.pendingDecision?.candidates).toContain(source);
    expect(m.dispatchPlayerAction('p2',{type:'choose_target',decisionId:s.abilityRuntime!.pendingDecision!.id,selectedIds:[source]}).ok).toBe(true);
    for(let i=0;i<7&&s.abilityRuntime!.responseWindows.length;i++){
      const w=s.abilityRuntime!.responseWindows[0]!;expect(m.dispatchPlayerAction(w.controllerId,{type:'decline_this_window',windowId:w.id}).ok).toBe(true);
    }
    expect(cardOf(m,source).zone).toBe('skill');expect(s.abilityRuntime!.cardState[source]).toMatchObject({active:false,faceDown:false});
    s.round.prioritySeat=p.seat;
    const restored=restoreMatchSession(m.serializeSession(),{restorePackKind:'production_executable'});
    expect(restored.dispatchPlayerAction('p1',{type:'activate_ability',cardInstanceId:source,abilityId:'sc-parvati-3.trishula-defeat'}).ok).toBe(false);
    expect(restored.state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(hasEffectDefeat(restored.state,'p2')).toBe(false);
    expect(hasEffectDefeat(restored.state,'p3')).toBe(when==='after');
  });
  it('sc-parvati-3 plays up to 3 hand basic attacks and arms combat opponent defeat ONLY when 3 Magic attacks are played', () => {
    const session = createParvatiSession(303);
    const p1Id = session.state.players.find(p => p.servantCardId === 'servant.parvati')!.id;
    const p2Id = session.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    const s3Id = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'servant.parvati.skill.sc-parvati-3')!.instanceId;

    for (const pl of session.state.players) pl.locationId = 'magic_workshop';
    playerOf(session, p1Id).locationId = 'miyama_town';
    playerOf(session, p2Id).locationId = 'miyama_town';
    playerOf(session, p1Id).mana = 12;

    // Place 3 Magic basic attacks (card.carda3, cost 0 each) into hand
    const threeArts = session.state.cards.filter(c => c.controllerPlayerId === p1Id && c.definitionId === 'card.carda3');
    for (const c of threeArts) c.zone = 'hand';

    setActionTurn(session,p1Id,1);
    stageAndConfirmSkill(session,p1Id,s3Id);
    expect(session.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===s3Id&&f.playerId===p1Id&&!f.faceDown)).toBe(true);
    for(const c of threeArts)c.zone='hand';

    // F2-R2: mana shortfall rejects parvati-trishula-hand transactionally and preserves pendingDecision
    const costQuick = session.state.cards.find(c => c.controllerPlayerId === p1Id && c.definitionId === 'card.cardq4')!;
    const costOther = session.state.cards.find(c =>
      c.controllerPlayerId === p1Id && c.instanceId !== costQuick.instanceId &&
      session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack' &&
      session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost === 1)!;
    costQuick.zone = 'hand';
    costOther.zone = 'hand';
    playerOf(session, p1Id).mana = 1;
    const playAct = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s3Id,
      abilityId: 'sc-parvati-3.trishula-play',
    });
    expect(playAct.ok, JSON.stringify(playAct.rejection)).toBe(true);
    const handDec = session.state.abilityRuntime!.pendingDecision!;
    expect(handDec.target.id).toBe('parvati-trishula-hand');
    const shortfall = session.dispatchPlayerAction(p1Id, {
      type: 'choose_target',
      decisionId: handDec.id,
      selectedIds: [costQuick.instanceId, costOther.instanceId],
    });
    expect(shortfall.ok).toBe(false);
    expect(cardOf(session, costQuick.instanceId).zone).toBe('hand');
    expect(session.state.abilityRuntime?.pendingDecision?.id).toBe(handDec.id);
    // parvati-trishula-hand survives save/restore with the same live mana/candidates
    const restoredHand = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'production_executable',
    });
    expect(restoredHand.state.abilityRuntime?.pendingDecision?.target.id).toBe('parvati-trishula-hand');

    expect(session.dispatchPlayerAction(p1Id, {
      type: 'choose_target',
      decisionId: handDec.id,
      selectedIds: threeArts.map(c => c.instanceId),
    }).ok).toBe(true);
    expect(threeArts.every(c => cardOf(session, c.instanceId).zone === 'attack_area')).toBe(true);
    const r=session.state.abilityRuntime!;
    const history=r.events,keys=r.processedEvents;
    expect(history.filter(e=>e.type==='parvati_trishula_attack_committed')).toHaveLength(3);
    // Removing both the derived magic receipt and its key must still conflict with the real per-card evidence.
    r.events=history.filter(e=>e.type!=='parvati_trishula_magic_batch');
    r.processedEvents=keys.filter(k=>!k.startsWith('parvati-trishula-magic:'));
    expect(()=>restoreMatchSession(session.serializeSession(),{restorePackKind:'production_executable'})).toThrow();
    // Removing every local proof and key must conflict with the independently resolved actual effect.
    r.events=history.filter(e=>!e.type.startsWith('parvati_trishula_'));
    r.processedEvents=keys.filter(k=>!k.startsWith('parvati-trishula-'));
    expect(()=>restoreMatchSession(session.serializeSession(),{restorePackKind:'production_executable'})).toThrow();
    r.events=history;r.processedEvents=keys;
    const actual=history.find(e=>e.type==='parvati_trishula_attack_committed')!,frozen=actual.details!.row;
    actual.details!.row=JSON.stringify({...JSON.parse(frozen!),attributes:['\u529b\u91cf']});
    expect(()=>restoreMatchSession(session.serializeSession(),{restorePackKind:'production_executable'})).toThrow();
    actual.details!.row=frozen!;

    // User 2026-12-30: the later battle action requires a live source; its completed defeat remains settled.

    // Combat phase: trishula-defeat is armed -> defeats engaged opponent p2
    session.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(session, p1Id).seat };
    const defeatAct = session.dispatchPlayerAction(p1Id, {
      type: 'activate_ability',
      cardInstanceId: s3Id,
      abilityId: 'sc-parvati-3.trishula-defeat',
    });
    expect(defeatAct.ok, JSON.stringify(defeatAct.rejection)).toBe(true);
    const oppDec = session.state.abilityRuntime!.pendingDecision!;
    expect(oppDec.candidates).toEqual([p2Id]);
    expect(session.dispatchPlayerAction(p1Id, {
      type: 'choose_target',
      decisionId: oppDec.id,
      selectedIds: [p2Id],
    }).ok).toBe(true);
    expect(hasEffectDefeat(session.state, p2Id)).toBe(true);

    // Cross-card / Restore gate: post-trishula-defeat state MUST pass validEffectDefeatState on save/restore!
    const restoredAfterDefeat = restoreMatchSession(JSON.parse(JSON.stringify(session.serializeSession())), {
      restorePackKind: 'production_executable',
    });
    expect(hasEffectDefeat(restoredAfterDefeat.state, p2Id)).toBe(true);

    // Negative case: playing only 2 Magic + 1 Strength does NOT arm combat defeat
    const sessionNeg = createParvatiSession(304);
    const np1 = sessionNeg.state.players.find(p => p.servantCardId === 'servant.parvati')!.id;
    const np2 = sessionNeg.state.players.find(p => p.servantCardId === 'servant.artoriac')!.id;
    const ns3 = sessionNeg.state.cards.find(c => c.controllerPlayerId === np1 && c.definitionId === 'servant.parvati.skill.sc-parvati-3')!.instanceId;
    for (const pl of sessionNeg.state.players) pl.locationId = 'magic_workshop';
    playerOf(sessionNeg, np1).locationId = 'miyama_town';
    playerOf(sessionNeg, np2).locationId = 'miyama_town';
    playerOf(sessionNeg, np1).mana = 12;
    const twoArts = sessionNeg.state.cards.filter(c => c.controllerPlayerId === np1 && c.definitionId === 'card.carda3').slice(0, 2);
    const oneBuster = sessionNeg.state.cards.find(c => c.controllerPlayerId === np1 && c.definitionId === 'card.cardb1')!;
    for (const c of [...twoArts, oneBuster]) c.zone = 'hand';
    setActionTurn(sessionNeg,np1,1);
    stageAndConfirmSkill(sessionNeg,np1,ns3);
    expect(sessionNeg.state.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===ns3&&f.playerId===np1&&!f.faceDown)).toBe(true);
    for(const c of [...twoArts,oneBuster])c.zone='hand';

    expect(sessionNeg.dispatchPlayerAction(np1, { type: 'activate_ability', cardInstanceId: ns3, abilityId: 'sc-parvati-3.trishula-play' }).ok).toBe(true);
    const negDec = sessionNeg.state.abilityRuntime!.pendingDecision!;
    expect(sessionNeg.dispatchPlayerAction(np1, {
      type: 'choose_target',
      decisionId: negDec.id,
      selectedIds: [...twoArts.map(c => c.instanceId), oneBuster.instanceId],
    }).ok).toBe(true);

    sessionNeg.state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: playerOf(sessionNeg, np1).seat };
    expect(sessionNeg.dispatchPlayerAction(np1, {
      type: 'activate_ability',
      cardInstanceId: ns3,
      abilityId: 'sc-parvati-3.trishula-defeat',
    }).ok).toBe(false);
  });
});
