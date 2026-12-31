import { beforeAll, describe, expect, it } from 'vitest';
import pack from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { MatchSession, restoreMatchSession } from '../../src/match-session';
import { isRedSkillCard } from '../../src/ability/skill-copy-stance';
import {
  advanceAbilityPhase,
  completePlayerActionTurn,
  getLegalActions,
  initializeActionTurns,
  isCanonicalPostScoringCursorForRestore,
  processAbilityEvent,
} from '../../src/ability/interpreter';

const AUTH = {
  persistenceSecret: 'sion-class-skill-aliases-test',
  persistenceScope: 'sion-class-skill-aliases-test',
};
const SEATS = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'];
const MASTERS = [
  'master.sion',
  'master.bazett',
  'master.kayneth',
  'master.kiritsugu',
  'master.maiya',
  'master.gatou',
  'master.shinji',
];

function buildServantRoster(primaryServant: string) {
  const extras = Object.entries(pack.rules.decks)
    .filter(([id, deck]) => deck.length === 12 && id !== primaryServant)
    .slice(0, 6)
    .map(([id]) => id);
  return [primaryServant, ...extras];
}

function createSionSession(primaryServant: string) {
  const session = new MatchSession({
    ...AUTH,
    seed: 20261225,
    startingMasterIds: MASTERS,
    startingServantIds: buildServantRoster(primaryServant),
    humanPlayerIds: SEATS,
    preserveRosterOrder: true,
  });
  for (let i = 0; i < 40; i++) {
    const rt = session.state.abilityRuntime!;
    if (!rt.pendingDecision && rt.responseWindows.length === 0) break;
    const res = rt.pendingDecision
      ? session.dispatchPlayerAction(rt.pendingDecision.controllerId, {
          type: 'choose_target',
          decisionId: rt.pendingDecision.id,
          selectedIds: rt.pendingDecision.candidates.slice(0, rt.pendingDecision.min),
        })
      : session.dispatchPlayerAction(rt.responseWindows[0]!.controllerId, {
          type: 'decline_this_window',
          windowId: rt.responseWindows[0]!.id,
        });
    expect(res.ok).toBe(true);
  }
  // Remove opening Sion training covers so all skill cards are uncovered for direct scenario setup
  const rt = session.state.abilityRuntime!;
  for (const c of session.state.cards) {
    if (rt.cardState[c.instanceId]?.trainingCover) {
      c.zone = 'removed_from_game';
      delete rt.cardState[c.instanceId]!.trainingCover;
    }
  }
  session.state.eventPlacements = [];
  delete session.state.currentSituationCardId;
  session.state.currentSituationModifiers = [];
  if (session.state.modeState) {
    (session.state.modeState as Record<string, unknown>).cardPlayForbids = [];
  }
  return session;
}

describe('Sion EX & New Chaldea class-skill name aliases', () => {
  it('1. Euryale 塞壬之歌 (sc-euryale-2.prelude) recognizes 单独行动, 新迦勒底 单独行动, and 单独行动 EX (master.sion.skill.s7)', () => {
    const session = createSionSession('servant.euryale');
    const state = session.state;
    const actor = state.players.find(p => p.servantCardId === 'servant.euryale')!;
    expect(actor.masterCardId).toBe('master.sion');

    const siren = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.euryale.skill.sc-euryale-2',
    )!;
    const independent = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.euryale.skill.sc-euryale-1',
    )!;
    const skill3 = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.euryale.skill.sc-euryale-3',
    )!;

    // Unlock 单独行动 EX on skill3 and place New Chaldea 单独行动 in skill zone
    skill3.definitionId = 'master.sion.skill.s7';
    skill3.zone = 'skill';
    skill3.visibility = { scope: 'owner_only', ownerPlayerId: actor.id };
    state.abilityRuntime!.cardState[skill3.instanceId] = {
      active: false,
      faceDown: true,
      playedRound: state.round.roundNumber,
    };

    const newChaldeaIndepId = `${actor.id}-new-chaldea-indep`;
    state.cards.push({
      instanceId: newChaldeaIndepId,
      definitionId: 'master.sion.skill.new-chaldea.independent-action',
      ownerPlayerId: actor.id,
      controllerPlayerId: actor.id,
      zone: 'skill',
      visibility: { scope: 'owner_only', ownerPlayerId: actor.id },
    });

    actor.mana = 12;
    advanceAbilityPhase(state, 'advance', 3);
    state.round.prioritySeat = state.players.find(p => p.id !== actor.id)!.seat;

    const activated = session.dispatchPlayerAction(actor.id, {
      type: 'activate_ability',
      cardInstanceId: siren.instanceId,
      abilityId: 'sc-euryale-2.prelude',
    });
    expect(activated.ok, JSON.stringify(activated.rejection)).toBe(true);

    const decision = state.abilityRuntime!.pendingDecision!;
    expect(decision.candidates).toContain(independent.instanceId);
    expect(decision.candidates).toContain(skill3.instanceId);
    expect(decision.candidates).toContain(newChaldeaIndepId);

    const chosen = session.dispatchPlayerAction(actor.id, {
      type: 'choose_target',
      decisionId: decision.id,
      selectedIds: [skill3.instanceId],
    });
    expect(chosen.ok, JSON.stringify(chosen.rejection)).toBe(true);
    expect(state.cards.find(c => c.instanceId === siren.instanceId)!.zone).toBe('attack_area');
    expect(state.cards.find(c => c.instanceId === skill3.instanceId)!.zone).toBe('attack_area');

    // Verify BOTH of 单独行动 EX's active abilities (action + combat) were replaced by the 3-VP action-end reward (+6 VP total),
    // its original combat phase ability is no longer available in battle, and its forced battle-loss -3 VP trigger remains intact.
    const liveActor = state.players.find(p => p.id === actor.id)!;
    liveActor.locationId = 'shinto';
    const vpBefore = liveActor.vp;
    advanceAbilityPhase(state, 'action', 3);
    initializeActionTurns(state);
    state.round.prioritySeat = liveActor.seat;
    const replacements = session
      .getPlayerView(actor.id)
      .legalActions.filter(a => a.type === 'activate_ability' && a.cardInstanceId === skill3.instanceId);
    expect(replacements).toHaveLength(2);
    for (const replacement of replacements) {
      expect(session.dispatchPlayerAction(actor.id, replacement).ok).toBe(true);
    }
    expect(
      session
        .getPlayerView(actor.id)
        .legalActions.some(a => a.type === 'activate_ability' && a.cardInstanceId === skill3.instanceId),
    ).toBe(false);
    completePlayerActionTurn(state, actor.id);
    expect(state.players.find(p => p.id === actor.id)!.vp).toBe(vpBefore + 6);

    // Original combat ability (sion.s7.independent-battle) was replaced and is NOT available in battle,
    // while forced trigger sion.s7.independent-loss (-3 VP on battle loss) is preserved.
    advanceAbilityPhase(state, 'battle', 3);
    state.round.prioritySeat = liveActor.seat;
    expect(
      session
        .getPlayerView(actor.id)
        .legalActions.some(a => a.type === 'activate_ability' && a.cardInstanceId === skill3.instanceId),
    ).toBe(false);
    const rival = state.players.find(p => p.id !== actor.id)!;
    for (const p of state.players) {
      p.locationId = p.id === actor.id || p.id === rival.id ? 'shinto' : 'magic_workshop';
    }
    for (const n of [1, 2, 3]) {
      const atkId = `siren-ex-rival-atk-${n}`;
      state.cards.push({
        instanceId: atkId,
        definitionId: 'basic.strength.5',
        ownerPlayerId: rival.id,
        controllerPlayerId: rival.id,
        zone: 'attack_area',
        visibility: { scope: 'public' },
      });
      state.abilityRuntime!.cardState[atkId] = { active: true, faceDown: false, playedRound: 3 };
    }
    const vpBeforeLoss = state.players.find(p => p.id === actor.id)!.vp;
    (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    const runtime=state.abilityRuntime!;
    const root=runtime.pendingPostBattleEvents![0]!;
    expect(session.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual([rival.id]);
    expect(root.type).toBe('after_battle_result_determined');
    expect(runtime.pendingPostScoringCursor?.rootId).toBe(root.id);
    expect(isCanonicalPostScoringCursorForRestore(state)).toBe(true);
    const blocker=runtime.responseWindows[0]!;
    expect(blocker).toMatchObject({controllerId:rival.id,event:{type:'after_controller_wins_battle'}});
    expect(blocker.choices.length).toBeGreaterThan(0);
    expect(state.players.find(p=>p.id===actor.id)!.vp).toBe(vpBeforeLoss);
    for(let step=0;step<20&&state.abilityRuntime!.responseWindows.length;step++) {
      const w=state.abilityRuntime!.responseWindows[0]!;
      const decline=session.getPlayerView(w.controllerId).legalActions.find(a=>a.type==='decline_this_window'&&a.windowId===w.id)!;
      expect(decline).toBeDefined();
      expect(session.dispatchPlayerAction(w.controllerId,decline).ok).toBe(true);
      if(state.abilityRuntime!.pendingPostScoringCursor||state.abilityRuntime!.pendingPostBattleEvents?.length)
        (session as unknown as { resolveBattlePhase(): void }).resolveBattlePhase();
    }
    expect(state.abilityRuntime!.pendingPostScoringCursor).toBeUndefined();
    expect(state.abilityRuntime!.responseWindows).toHaveLength(0);
    expect(state.abilityRuntime!.pendingPostBattleEvents??[]).toHaveLength(0);
    expect(state.players.find(p => p.id === actor.id)!.vp).toBe(vpBeforeLoss - 3);
    expect(session.logs.filter(l=>l.type==='battle_result_event_dispatched'&&l.message===root.id)).toHaveLength(1);
    // This alias-shape probe intentionally uses a substituted definition; the native signed loss proof is in 1c.
  });

    const setupReplacedEx = (startingServantIds: readonly string[] = buildServantRoster('servant.euryale')) => {
      const session = new MatchSession({
        ...AUTH,
        seed: 20261225,
        startingMasterIds: MASTERS,
        startingServantIds,
        humanPlayerIds: SEATS,
        preserveRosterOrder: true,
      });
      for (let i = 0; i < 40; i++) {
        const rt = session.state.abilityRuntime!;
        if (rt.pendingDecision) {
          const d = rt.pendingDecision;
          const preferSkill3 = d.candidates.find(id =>
            session.state.cards.some(c => c.instanceId === id && c.definitionId === 'servant.euryale.skill.sc-euryale-3'),
          );
          const selectedIds = preferSkill3 ? [preferSkill3] : d.candidates.slice(0, d.min);
          expect(session.dispatchPlayerAction(d.controllerId, { type: 'choose_target', decisionId: d.id, selectedIds }).ok).toBe(true);
        } else if (rt.responseWindows.length > 0) {
          const w = rt.responseWindows[0]!;
          expect(session.dispatchPlayerAction(w.controllerId, { type: 'decline_this_window', windowId: w.id }).ok).toBe(true);
        } else {
          break;
        }
      }
      const state = session.state;
      state.eventPlacements = [];
      delete state.currentSituationCardId;
      state.currentSituationModifiers = [];
      if (state.modeState) {
        (state.modeState as Record<string, unknown>).cardPlayForbids = [];
      }
      const actor = state.players.find(p => p.servantCardId === 'servant.euryale')!;
      const school = state.cards.find(c => c.ownerPlayerId === actor.id && c.definitionId === 'master.sion.skill.s3')!;
      // Remove non-cafeteria training covers so 塞壬之歌 (sc-euryale-2) is uncovered.
      for (const c of state.cards) {
        if (c.instanceId !== school.instanceId && state.abilityRuntime!.cardState[c.instanceId]?.trainingCover) {
          c.zone = 'removed_from_game';
          delete state.abilityRuntime!.cardState[c.instanceId]!.trainingCover;
        }
      }
      const origin = school.generatedBy!;
      const skill3Id = state.abilityRuntime!.cardState[school.instanceId]!.trainingCover!.coveredInstanceId;
      for (let round = 1; round <= 2; round++) {
        advanceAbilityPhase(state, 'battle', round);
        for (const p of state.players) {
          p.locationId = 'shinto';
          p.mana = 5;
        }
        state.round.prioritySeat = actor.seat;
        expect(
          session.dispatchPlayerAction(actor.id, {
            type: 'activate_ability',
            cardInstanceId: school.instanceId,
            abilityId: 'sion.s3.cafeteria',
          }).ok,
        ).toBe(true);
        advanceAbilityPhase(state, 'preparation', round + 1);
        state.round.prioritySeat = actor.seat;
      }
      expect(
        session.dispatchPlayerAction(actor.id, {
          type: 'activate_ability',
          cardInstanceId: origin,
          abilityId: 'sion.s1.train-class-ex',
        }).ok,
      ).toBe(true);
      const skill3 = state.cards.find(c => c.instanceId === skill3Id)!;
      expect(skill3.definitionId).toBe('master.sion.skill.s7');
      const siren = state.cards.find(
        c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.euryale.skill.sc-euryale-2',
      )!;
      state.players.find(p => p.id === actor.id)!.mana = 12;
      advanceAbilityPhase(state, 'advance', 3);
      state.round.prioritySeat = state.players.find(p => p.id !== actor.id)!.seat;
      const preludeRes = session.dispatchPlayerAction(actor.id, {
        type: 'activate_ability',
        cardInstanceId: siren.instanceId,
        abilityId: 'sc-euryale-2.prelude',
      });
      expect(preludeRes.ok, JSON.stringify(preludeRes.rejection)).toBe(true);
      const decision = state.abilityRuntime!.pendingDecision!;
      expect(
        session.dispatchPlayerAction(actor.id, {
          type: 'choose_target',
          decisionId: decision.id,
          selectedIds: [skill3.instanceId],
        }).ok,
      ).toBe(true);
      const liveActor = state.players.find(p => p.id === actor.id)!;
      liveActor.locationId = 'shinto';
      advanceAbilityPhase(state, 'action', 3);
      initializeActionTurns(state);
      state.round.prioritySeat = liveActor.seat;
      return { session, state, actor: liveActor, siren, skill3 };
    };

  it('1b. Multi-slot replacement on 单独行动 EX survives signed restore and enforces per-slot fallback when 塞壬之歌 closes', () => {
    // (a) Signed snapshot restore preserves both declared replacement slots and settles +6 VP at turn end.
    {
      const { session, state, actor, skill3 } = setupReplacedEx();
      const vpBefore = state.players.find(p => p.id === actor.id)!.vp;
      const replacements = session
        .getPlayerView(actor.id)
        .legalActions.filter(a => a.type === 'activate_ability' && a.cardInstanceId === skill3.instanceId);
      expect(replacements).toHaveLength(2);
      for (const replacement of replacements) {
        expect(session.dispatchPlayerAction(actor.id, replacement).ok).toBe(true);
      }
      const restored = restoreMatchSession(session.serializeSession(), AUTH);
      expect(completePlayerActionTurn(restored.state, actor.id).ok).toBe(true);
      expect(restored.state.players.find(p => p.id === actor.id)!.vp).toBe(vpBefore + 6);

    }

    // (b) Closing 塞壬之歌 after declaring only slot 0 invalidates its promise (+0 VP), blocks original action fallback,
    //     and keeps unused original combat ability (sion.s7.independent-battle) available in battle.
    {
      const { session, state, actor, siren, skill3 } = setupReplacedEx();
      const vpBefore = state.players.find(p => p.id === actor.id)!.vp;
      const replacements = session
        .getPlayerView(actor.id)
        .legalActions.filter(a => a.type === 'activate_ability' && a.cardInstanceId === skill3.instanceId);
      expect(replacements).toHaveLength(2);
      expect(session.dispatchPlayerAction(actor.id, replacements[0]!).ok).toBe(true);
      state.abilityRuntime!.cardState[siren.instanceId]!.active = false;
      expect(
        session
          .getPlayerView(actor.id)
          .legalActions.some(a => a.type === 'activate_ability' && a.cardInstanceId === skill3.instanceId),
      ).toBe(false);
      expect(completePlayerActionTurn(state, actor.id).ok).toBe(true);
      expect(state.players.find(p => p.id === actor.id)!.vp).toBe(vpBefore);

      advanceAbilityPhase(state, 'battle', 3);
      state.round.prioritySeat = actor.seat;
      expect(
        session
          .getPlayerView(actor.id)
          .legalActions.some(
            a => a.type === 'activate_ability' && a.cardInstanceId === skill3.instanceId && a.abilityId === 'sion.s7.independent-battle',
          ),
      ).toBe(true);
    }

    // (c) Closing 塞壬之歌 after declaring BOTH slots invalidates both promises (+0 VP) and blocks both original fallbacks.
    {
      const { session, state, actor, siren, skill3 } = setupReplacedEx();
      const vpBefore = state.players.find(p => p.id === actor.id)!.vp;
      const replacements = session
        .getPlayerView(actor.id)
        .legalActions.filter(a => a.type === 'activate_ability' && a.cardInstanceId === skill3.instanceId);
      expect(replacements).toHaveLength(2);
      for (const replacement of replacements) {
        expect(session.dispatchPlayerAction(actor.id, replacement).ok).toBe(true);
      }
      state.abilityRuntime!.cardState[siren.instanceId]!.active = false;
      expect(completePlayerActionTurn(state, actor.id).ok).toBe(true);
      expect(state.players.find(p => p.id === actor.id)!.vp).toBe(vpBefore);

      advanceAbilityPhase(state, 'battle', 3);
      state.round.prioritySeat = actor.seat;
      expect(
        session
          .getPlayerView(actor.id)
          .legalActions.some(a => a.type === 'activate_ability' && a.cardInstanceId === skill3.instanceId),
      ).toBe(false);
    }
  });

  describe('1c. Native trained Independent Action EX late-loss checkpoint',()=>{
    let checkpoint:string, actorId:string, rootId:string, blockerId:string, priorVp:number;
    // Prepare the expensive native training/play journey once for this isolated
    // scenario, keeping its immutable signed checkpoint and default hook budget.
    beforeAll(()=>{
      // The new checkpoint contract uses the exact observed native seats,
      // independent of future production roster additions. Legacy probes keep their old default.
      const {session,state,actor,skill3}=setupReplacedEx(['servant.euryale','servant.artoriac','servant.drake','servant.achilles','servant.artoria-alt','servant.ereshkigal','servant.tomoe']);
      const vpBefore=state.players.find(p=>p.id===actor.id)!.vp;
      const replacements=session.getPlayerView(actor.id).legalActions.filter(a=>a.type==='activate_ability'&&a.cardInstanceId===skill3.instanceId);
      expect(replacements).toHaveLength(2);
      for(const replacement of replacements)expect(session.dispatchPlayerAction(actor.id,replacement).ok).toBe(true);
      expect(completePlayerActionTurn(state,actor.id).ok).toBe(true);
      expect(state.players.find(p=>p.id===actor.id)!.vp).toBe(vpBefore+6);
      const restored=session;
      // Native training and prelude above established the actual Sion EX identity.
      // Use the real rival's attack actions (not the substituted alias-test cards)
      // and retain their native optional victory response before the loss frame.
      const live=restored.state, rival=live.players.find(p=>p.id!==actor.id)!;
      for(const p of live.players)p.locationId=p.id===actor.id||p.id===rival.id?'shinto':'magic_workshop';
      rival.mana=15;live.round.prioritySeat=rival.seat;
      expect(restored.dispatchPlayerAction(rival.id,{type:'skip_normal_move'}).ok).toBe(true);
      const rivalSkill=live.cards.find(c=>c.ownerPlayerId===rival.id&&c.definitionId==='servant.artoriac.skill.sc-artoriac-2')!;
      expect(restored.dispatchPlayerAction(rival.id,{type:'stage_attack_card',cardInstanceId:rivalSkill.instanceId,faceDown:false}).ok).toBe(true);
      const basic=restored.getPlayerView(rival.id).legalActions.find(a=>a.type==='stage_attack_card'&&!a.faceDown&&
        live.cards.some(c=>c.instanceId===a.cardInstanceId&&c.zone==='hand'&&live.abilityRuntime!.pack.cards[c.definitionId]?.cardType==='basic_attack'));
      expect(basic).toBeDefined();
      expect(restored.dispatchPlayerAction(rival.id,basic!).ok).toBe(true);
      expect(restored.dispatchPlayerAction(rival.id,{type:'confirm_staged_attack'}).ok).toBe(true);
      advanceAbilityPhase(live,'battle',3);
      const vpBeforeLoss=live.players.find(p=>p.id===actor.id)!.vp;
      (restored as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
      const root=live.abilityRuntime!.pendingPostBattleEvents![0]!;
      expect(restored.battleHistory.find(b=>b.battlefieldId==='shinto')?.winnerPlayerIds).toEqual([rival.id]);
      expect(live.abilityRuntime!.pendingPostScoringCursor?.rootId).toBe(root.id);
      expect(isCanonicalPostScoringCursorForRestore(live)).toBe(true);
      const blocker=live.abilityRuntime!.responseWindows[0]!;
      expect(blocker).toMatchObject({controllerId:rival.id,event:{type:'after_controller_wins_battle'}});
      expect(blocker.choices.some(c=>/^sc-artoriac-[456]\.unique-passive-luck-on-win$/.test(c.abilityId))).toBe(true);
      expect(live.players.find(p=>p.id===actor.id)!.vp).toBe(vpBeforeLoss);
      checkpoint=JSON.stringify(restored.serializeSession());
      actorId=actor.id;rootId=root.id;blockerId=blocker.id;priorVp=vpBeforeLoss;
    });

    it('applies exactly one delayed loss after the actual winner response and signed resume',()=>{
      const resumed=restoreMatchSession(JSON.parse(checkpoint),AUTH);
      expect(resumed.state.abilityRuntime!.pendingPostScoringCursor?.rootId).toBe(rootId);
      expect(resumed.state.abilityRuntime!.responseWindows[0]?.id).toBe(blockerId);
      expect(resumed.state.players.find(p=>p.id===actorId)!.vp).toBe(priorVp);
      for(let step=0;step<20&&resumed.state.abilityRuntime!.responseWindows.length;step++){
        const w=resumed.state.abilityRuntime!.responseWindows[0]!;
        const decline=resumed.getPlayerView(w.controllerId).legalActions.find(a=>a.type==='decline_this_window'&&a.windowId===w.id)!;
        expect(decline).toBeDefined();
        expect(resumed.dispatchPlayerAction(w.controllerId,decline).ok).toBe(true);
        if(resumed.state.abilityRuntime!.pendingPostScoringCursor||resumed.state.abilityRuntime!.pendingPostBattleEvents?.length)
          (resumed as unknown as {resolveBattlePhase():void}).resolveBattlePhase();
      }
      expect(resumed.state.abilityRuntime!.pendingPostScoringCursor).toBeUndefined();
      expect(resumed.state.abilityRuntime!.responseWindows).toHaveLength(0);
      expect(resumed.state.abilityRuntime!.pendingPostBattleEvents??[]).toHaveLength(0);
      expect(resumed.state.players.find(p=>p.id===actorId)!.vp).toBe(priorVp-3);
      expect(resumed.logs.filter(l=>l.type==='battle_result_event_dispatched'&&l.message===rootId)).toHaveLength(1);
      const settled=restoreMatchSession(resumed.serializeSession(),AUTH);
      expect(settled.state.players.find(p=>p.id===actorId)!.vp).toBe(priorVp-3);
      expect(settled.logs.filter(l=>l.type==='battle_result_event_dispatched'&&l.message===rootId)).toHaveLength(1);
    });
  });

  it('2. Atalanta 神罚的野猪 (sc-atalanta-1) also forbids playing 单独行动 EX and 新迦勒底 单独行动', () => {
    const session = createSionSession('servant.atalanta');
    const state = session.state;
    const actor = state.players.find(p => p.servantCardId === 'servant.atalanta')!;
    actor.locationId = 'shinto';
    actor.mana = 12;

    // Activate 神罚的野猪 (sc-atalanta-1)
    const boar = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.atalanta.skill.sc-atalanta-1',
    )!;
    boar.zone = 'attack_area';
    boar.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[boar.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
    };

    // Transform sc-atalanta-3 into 单独行动 EX (master.sion.skill.s7)
    const exCard = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.atalanta.skill.sc-atalanta-3',
    )!;
    exCard.definitionId = 'master.sion.skill.s7';
    exCard.zone = 'skill';

    const newChaldeaId = `${actor.id}-new-chaldea-indep`;
    state.cards.push({
      instanceId: newChaldeaId,
      definitionId: 'master.sion.skill.new-chaldea.independent-action',
      ownerPlayerId: actor.id,
      controllerPlayerId: actor.id,
      zone: 'skill',
      visibility: { scope: 'owner_only', ownerPlayerId: actor.id },
    });

    advanceAbilityPhase(state, 'action', 2);
    initializeActionTurns(state);
    state.round.prioritySeat = actor.seat;
    expect(session.dispatchPlayerAction(actor.id, { type: 'skip_normal_move' }).ok).toBe(true);

    const legalStageIds = getLegalActions(state, actor.id)
      .filter(a => a.type === 'stage_attack_card')
      .map(a => a.cardInstanceId);
    expect(legalStageIds).not.toContain(exCard.instanceId);
    expect(legalStageIds).not.toContain(newChaldeaId);
  });

  it('3. Hijikata 激烈行进 (sc-hijikata-2.fierce-march) discounts 新迦勒底 狂战士 and 狂战士 EX by 1 mana', () => {
    const session = createSionSession('servant.hijikata');
    const state = session.state;
    const actor = state.players.find(p => p.servantCardId === 'servant.hijikata')!;
    actor.locationId = 'shinto';
    actor.mana = 12;

    advanceAbilityPhase(state, 'action', 2);
    state.round.prioritySeat = actor.seat;

    const marchCard = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.hijikata.skill.sc-hijikata-2',
    )!;
    marchCard.zone = 'attack_area';
    marchCard.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[marchCard.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
    };

    const sionBerserkerId = `${actor.id}-hand-sion-berserker`;
    state.cards.push({
      instanceId: sionBerserkerId,
      definitionId: 'master.sion.skill.new-chaldea.berserker',
      ownerPlayerId: actor.id,
      controllerPlayerId: actor.id,
      zone: 'hand',
      visibility: { scope: 'owner_only', ownerPlayerId: actor.id },
    });

    const freeBasic = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.zone === 'hand' && c.instanceId !== sionBerserkerId && pack.rules.cards[c.definitionId as keyof typeof pack.rules.cards]?.cardFace?.cost === 0,
    )!;
    expect(freeBasic).toBeDefined();

    const liveActor3 = state.players.find(p => p.id === actor.id)!;
    liveActor3.mana = 12;
    const activated = session.dispatchPlayerAction(actor.id, {
      type: 'activate_ability',
      cardInstanceId: marchCard.instanceId,
      abilityId: 'sc-hijikata-2.fierce-march',
    });
    expect(activated.ok, JSON.stringify(activated.rejection)).toBe(true);
    const decision = state.abilityRuntime!.pendingDecision!;
    expect(decision.candidates).toContain(sionBerserkerId);

    const manaBefore = state.players.find(p => p.id === actor.id)!.mana;
    const chosen = session.dispatchPlayerAction(actor.id, {
      type: 'choose_target',
      decisionId: decision.id,
      selectedIds: [sionBerserkerId, freeBasic.instanceId],
    });
    expect(chosen.ok, JSON.stringify(chosen.rejection)).toBe(true);
    // master.sion.skill.new-chaldea.berserker has printed cost 5; discounted by 1 -> 4 mana
    expect(state.players.find(p => p.id === actor.id)!.mana).toBe(manaBefore - 4);
  });

  it('4. Kotarou 风声鹤唳 (sc-kotarou-2.wind-crane) triggers after using 气息遮断 EX (master.sion.skill.s10)', () => {
    const session = createSionSession('servant.kotarou');
    const state = session.state;
    const actor = state.players.find(p => p.servantCardId === 'servant.kotarou')!;
    actor.locationId = 'shinto';

    advanceAbilityPhase(state, 'battle', 2);

    const windCrane = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.kotarou.skill.sc-kotarou-2',
    )!;
    windCrane.zone = 'attack_area';
    windCrane.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[windCrane.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
    };

    const assassinEx = state.cards.find(
      c => c.ownerPlayerId === actor.id && c.definitionId === 'servant.kotarou.skill.sc-kotarou-1',
    )!;
    assassinEx.definitionId = 'master.sion.skill.s10';
    assassinEx.zone = 'attack_area';
    assassinEx.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[assassinEx.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
    };

    // Record usage of 气息遮断 EX's ability (sion.s10.execution) this round
    const rt = state.abilityRuntime!;
    rt.usedAbilities[`${assassinEx.instanceId}:sion.s10.execution`] = state.round.roundNumber;

    const phaseId = `battle-phase:${state.round.roundNumber}`;
    const terminalEvent = {
      id: `${phaseId}:after_battle_ended`,
      type: 'after_battle_ended' as const,
      battlePhaseResolutionId: phaseId,
      battleParticipantIds: [actor.id],
    };
    rt.pendingBattleTerminalEvent = terminalEvent;
    rt.battleTerminalRefundEventId = terminalEvent.id;

    processAbilityEvent(state, terminalEvent);

    expect(state.abilityRuntime!.revealedServants).toContain(actor.id);
    expect(state.abilityRuntime!.cardState[windCrane.instanceId]!.active).toBe(false);
  });

  it('5. Ascended Sion 新迦勒底 单独行动 enforces first-half seat requirement on play and preserves red-skill gate', () => {
    const session = createSionSession('servant.atalanta');
    const state = session.state;
    const runtimePack = state.abilityRuntime!.pack.cards;
    const indepDefId = 'master.sion.skill.new-chaldea.independent-action';
    const indepDef = runtimePack[indepDefId];
    const atalantaDef = runtimePack['servant.atalanta.skill.sc-atalanta-3'];
    expect(isRedSkillCard(indepDef)).toBe(true);
    expect(indepDef?.playRequirements).toEqual(atalantaDef?.playRequirements);

    const actor = state.players.find(p => p.masterCardId === 'master.sion')!;
    actor.locationId = 'shinto';
    actor.mana = 12;

    const newChaldeaIndepId = `${actor.id}-new-chaldea-indep`;
    state.cards.push({
      instanceId: newChaldeaIndepId,
      definitionId: indepDefId,
      ownerPlayerId: actor.id,
      controllerPlayerId: actor.id,
      zone: 'skill',
      visibility: { scope: 'public' },
    });
    state.abilityRuntime!.cardState[newChaldeaIndepId] = {
      active: false,
      faceDown: false,
      playedRound: 0,
    };

    // Second half of turn order (7 active players => first half is indices 0,1,2; actor at seat 1 with startingSeat 4 is index 4 >= 3).
    advanceAbilityPhase(state, 'action', 2);
    state.round.startingSeat = 4;
    state.round.prioritySeat = actor.seat;
    initializeActionTurns(state);
    expect(session.dispatchPlayerAction(actor.id, { type: 'skip_normal_move' }).ok).toBe(true);

    const secondHalfActions = getLegalActions(state, actor.id);
    expect(secondHalfActions.some(a => a.type === 'stage_attack_card' && a.cardInstanceId === newChaldeaIndepId)).toBe(false);
    const before = structuredClone(state);
    const rejected = session.dispatchPlayerAction(actor.id, { type: 'stage_attack_card', cardInstanceId: newChaldeaIndepId });
    expect(rejected.ok).toBe(false);
    expect(rejected.rejection?.code).toBe('play_requirement');
    expect(state).toEqual(before);

    // Positive control: first half of turn order (startingSeat = actor.seat => index 0 < 3) allows face-up play only (red-back skill).
    state.round.startingSeat = actor.seat;
    const firstHalfActions = getLegalActions(state, actor.id);
    expect(firstHalfActions).toContainEqual({ type: 'stage_attack_card', cardInstanceId: newChaldeaIndepId });
    expect(firstHalfActions.some(a => a.type === 'stage_attack_card' && a.cardInstanceId === newChaldeaIndepId && a.faceDown)).toBe(false);
    const faceDownRejected = session.dispatchPlayerAction(actor.id, { type: 'stage_attack_card', cardInstanceId: newChaldeaIndepId, faceDown: true });
    expect(faceDownRejected.ok).toBe(false);
    expect(faceDownRejected.rejection?.code).toBe('illegal_face_down');

    const partner = state.cards.find(c => c.controllerPlayerId === actor.id && c.zone === 'hand')!;
    expect(session.dispatchPlayerAction(actor.id, { type: 'stage_attack_card', cardInstanceId: newChaldeaIndepId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(actor.id, { type: 'stage_attack_card', cardInstanceId: partner.instanceId }).ok).toBe(true);
    expect(session.dispatchPlayerAction(actor.id, { type: 'confirm_staged_attack' }).ok).toBe(true);
    expect(state.cards.find(c => c.instanceId === newChaldeaIndepId)?.zone).toBe('attack_area');

    const vpBefore = actor.vp;
    const gain = session.dispatchPlayerAction(actor.id, {
      type: 'activate_ability',
      cardInstanceId: newChaldeaIndepId,
      abilityId: 'sion.new-chaldea.independent-action.1',
    });
    expect(gain.ok, JSON.stringify(gain.rejection)).toBe(true);
    expect(session.state.players.find(p => p.id === actor.id)!.vp).toBe(vpBefore + 3);
  });
});
