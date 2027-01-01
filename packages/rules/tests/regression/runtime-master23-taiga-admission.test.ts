import { it } from 'vitest';
import assert from 'node:assert/strict';
import library from '../../../../data/generated/fd-playtest-v1.content-library.json';
import * as rt from '../../src/match-session';
import * as rules from '../../src/index';
import { workshopActive } from '../../src/ability/taiga-stamps';
it('ordinary Taiga: grants the earned stamps, pays once per grant and settles her physical workshop at the actual situation mana', () => {
    const raw = { id: 'master.taiga' }, pack = library.rules, sourceId = 'servant.shakespeare.skill.sc-shakespeare-2', ability = 'sc-shakespeare-2.role-reversal';
    const masters = Object.values(pack.characters).filter(c => c.kind === 'master' && c.id !== raw.id).slice(0, 6).map(c => c.id).concat(raw.id);
    const sids = ['servant.shakespeare', ...Object.values(pack.characters).filter(c => c.kind === 'servant' && c.id !== 'servant.shakespeare' && pack.decks[c.id]?.length === 12).slice(0, 6).map(c => c.id)];
    let session;
    for (let o = 0; o < 7; o++) {
        session = rt.createMatchSession({ seed: 120410, startingMasterIds: masters, startingServantIds: [...sids.slice(o), ...sids.slice(0, o)], humanPlayerIds: masters.map((_, i) => 'p' + (i + 1)) });
        if (session.state.players.some(p => p.masterCardId === raw.id && p.servantCardId === 'servant.shakespeare'))
            break;
    }
    for (let i = 0; i < 30; i++) {
        const r = session.state.abilityRuntime, d = r.pendingDecision, w = r.responseWindows[0];
        if (!d && !w)
            break;
        const z = d ? session.dispatchPlayerAction(d.controllerId, { type: "choose_target", decisionId: d.id, selectedIds: d.candidates.slice(0, d.min) }) : session.dispatchPlayerAction(w.controllerId, { type: "decline_this_window", windowId: w.id });
        assert.ok(z.ok, JSON.stringify(z.rejection));
    }
    const owner = session.state.players.find(p => p.masterCardId === raw.id);
    assert.ok(owner);
    const pid = owner.id;
    const s = session.state;
    const ledger = s.abilityRuntime.events.filter(e => e.type.includes('mana') && [e.playerId, e.controllerId].includes(pid));
    assert.ok(ledger.some(e => e.abilityId === 'taiga.helper.initial-mana' && e.after === 3));
    const src = s.cards.find(c => c.definitionId === sourceId && c.controllerPlayerId === pid);
    const phase = s.round;
    phase.activePhase = 'action';
    phase.prioritySeat = owner.seat;
    const grant = session.dispatchPlayerAction(pid, { type: 'activate_ability', cardInstanceId: src.instanceId, abilityId: ability });
    assert.ok(grant.ok, JSON.stringify(grant));
    // The committed grant replaces the player objects; fund the current player.
    s.players.find(p => p.id === pid)!.mana = 12;
    const gained = s.cards.find(c => c.definitionId === raw.id + '.skill.ascension');
    s.modeState = { ...s.modeState, cardPlayForbids: [], closedLocations: [], actionTurns: { version: 1, round: phase.roundNumber, byPlayer: { [pid]: { movement: 'skipped', regularPlay: 'pending' } } } };
    assert.equal(workshopActive(s, 'magic_workshop'), false);
    const handAttack = s.cards.find(c => c.controllerPlayerId === pid && c.zone === 'hand');
    assert.ok(handAttack);
    const staged = session.dispatchPlayerAction(pid, { type: 'stage_attack_card', cardInstanceId: gained.instanceId, faceDown: false });
    assert.ok(staged.ok, JSON.stringify(staged.rejection));
    assert.ok(session.dispatchPlayerAction(pid, { type: 'stage_attack_card', cardInstanceId: handAttack.instanceId, faceDown: false }).ok);
    const paid = session.dispatchPlayerAction(pid, { type: 'confirm_staged_attack' });
    assert.ok(paid.ok, JSON.stringify(paid));
    const opp = s.players.find(p => p.id !== pid), second = s.players.find(p => p.id !== pid && p.id !== opp.id);
    for (const p of s.players)
        p.locationId = 'recon';
    for (const p of [s.players.find(p => p.id === pid), opp, second])
        p.locationId = 'magic_workshop';
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    // Retain the actual same-round basic-play history and its existing processed-event receipts.
    const seiBasicHistory = structuredClone(s.modeState!.seiBasicHistory);
    assert.equal((seiBasicHistory as {current:{round:number;rows:unknown[]}}).current.round, s.round.roundNumber);
    assert.equal((seiBasicHistory as {current:{round:number;rows:unknown[]}}).current.rows.length, 1);
    s.modeState = { seiBasicHistory };
    const card = Object.values(pack.cards).find(c => c.cardType === 'basic_attack' && c.cardFace.basePower === 5);
    for (let i = 0; i < 3; i++) {
        let instanceId = 'test-winning-attack-' + i;
        s.cards.push({ instanceId, definitionId: card.id, ownerPlayerId: pid, controllerPlayerId: pid, zone: 'attack_area', visibility: { scope: 'public' } });
        s.abilityRuntime.cardState[instanceId] = { active: true, faceDown: false, playedRound: s.round.roundNumber };
    }
    s.abilityRuntime.structuredPlayerFlagsByPlayer ??= {};
    s.abilityRuntime.structuredPlayerFlagsByPlayer[opp.id] = { taigaTigerStampCount: 3 };
    const asc = s.cards.find(c => c.definitionId === 'master.taiga.skill.ascension');
    assert.ok(asc);
    const W = { workshopActive };
    assert.equal(asc.zone, 'attack_area');
    assert.equal(W.workshopActive(s, 'magic_workshop'), true);
    assert.equal(W.workshopActive(s, 'recon'), false);
    s.currentSituationCardId = 'situation.heavens_cup';
    const vp = s.players.find(p => p.id === pid)!.vp;
    s.round.activePhase = 'battle';
    s.round.prioritySeat = 7;
    const res = session.passPriority('p7');
    assert.ok(res.ok, JSON.stringify(res));
    const row = Object.values(s.abilityRuntime.trustedBattleResultSnapshots ?? {}).find(r => r.winners.includes(pid) && r.loserIds.includes(opp.id));
    assert.ok(row);
    assert.deepEqual([...row.loserIds].sort(), [opp.id, second.id].sort());
    assert.equal(s.abilityRuntime.structuredPlayerFlagsByPlayer[opp.id].taigaTigerStampCount, 4);
    assert.equal(s.abilityRuntime.structuredPlayerFlagsByPlayer[second.id].taigaTigerStampCount, 1);
    assert.equal(session.state.players.find(p => p.id === pid).vp - vp, 8);
    assert.ok(session.state.abilityRuntime.cardExposureLedger.some(e=>e.scope==='public' && e.definitionId==='master.taiga.skill.s1a'));
    assert.equal(session.battleHistory.at(-1).eventVpPool, 0);
    assert.equal(session.battleHistory.at(-1).competitionVpPool, 6);
    assert.equal(s.eventPlacements.length, 0);
    const saved = JSON.parse(JSON.stringify(session.serializeSession()));
    const restored = rt.restoreMatchSession(saved);
    assert.deepEqual(restored.state.modeState!.seiBasicHistory, seiBasicHistory);
    assert.equal(restored.state.abilityRuntime.structuredPlayerFlagsByPlayer[opp.id].taigaTigerStampCount, 4);
    assert.equal(restored.state.players.find(p => p.id === pid).vp, vp + 8);
    const before = JSON.stringify(restored.state.abilityRuntime.structuredPlayerFlagsByPlayer);
    rules.processAbilityEvent(restored.state, { id: row.resultId, type: 'after_battle_result_determined', battleId: row.battleId, battlePhaseResolutionId: row.battlePhaseResolutionId, battlefieldId: row.battlefieldId, battleResult: row });
    assert.equal(JSON.stringify(restored.state.abilityRuntime.structuredPlayerFlagsByPlayer), before);
    assert.equal(restored.state.players.find(p => p.id === pid).vp, vp + 8);
});
