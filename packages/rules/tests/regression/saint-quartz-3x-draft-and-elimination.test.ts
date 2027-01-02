import { describe, expect, it } from 'vitest';
import contentLibrary from '../../../../data/generated/fd-playtest-v1.content-library.json';
import { activeBottomVpRank } from '../../src/ability/event-reward-routing';
import { resolveStandardRoundEnd } from '../../src/core/elimination-resolver';
import {
  emptySaintQuartzPurchases,
  getMasterSaintQuartz,
  MASTER_SAINT_QUARTZ_RATING,
  nextSaintQuartzOptionCost,
} from '../../src/core/saint-quartz';
import { createMatchRoom, restoreMatchRoom } from '../../src/match-room';
import { createMatchSession } from '../../src/match-session';
import { createSeededGameState } from '../../src/tools/seeded-state';
import { draftOfferingMaster, humans, referenceSevenMasters, referenceSevenServants } from '../acceptance/seven-roster-test-helpers';

describe('3X Saint Quartz draft & pseudo-VP elimination', () => {
  it('covers every production master with the exact owner-specified ratings', () => {
    const productionMasterIds = contentLibrary.masters.map((m) => m.id).sort();
    expect(Object.keys(MASTER_SAINT_QUARTZ_RATING).sort()).toEqual(productionMasterIds);
    expect(new Set(productionMasterIds).size).toBe(productionMasterIds.length);
    expect(getMasterSaintQuartz('master.taiga')).toBe(10);
    expect(getMasterSaintQuartz('master.shinji')).toBe(0);
    expect(getMasterSaintQuartz('master.kayneth')).toBe(2);
    expect(getMasterSaintQuartz('master.alice')).toBe(7);
    expect(getMasterSaintQuartz('master.shirou-emiya')).toBe(4);
    expect(getMasterSaintQuartz('master.kuzuki')).toBe(6);
    expect(getMasterSaintQuartz('master.tokiomi')).toBe(1);
    expect(getMasterSaintQuartz('master.leonardo')).toBe(5);
    expect(getMasterSaintQuartz('master.shiki-ryougi')).toBe(3);
    expect(getMasterSaintQuartz('master.jinako')).toBe(6);
    expect(getMasterSaintQuartz('master.kirei')).toBe(3);
    expect(getMasterSaintQuartz('master.julius')).toBe(4);
    expect(getMasterSaintQuartz('master.rani')).toBe(3);
    expect(getMasterSaintQuartz('master.arcueid')).toBe(4);
    expect(getMasterSaintQuartz('master.unknown-fallback')).toBe(4);
  });

  it('awards Kuzuki six Saint Quartz when a player locks him in a real 3X draft', () => {
    const room = draftOfferingMaster('master.kuzuki');
    expect(room.getProjection('host').draft!.myDraft!.masterChoices).toContain('master.kuzuki');
    room.pickDraftMaster('host', 'master.kuzuki');
    expect(room.getProjection('host').draft!.myDraft).toMatchObject({
      lockedMasterId: 'master.kuzuki',
      saintQuartz: 6,
    });
    room.buySaintQuartzOption('host', 'extra_mana');
    expect(room.getProjection('host').draft!.myDraft!.saintQuartz).toBe(5);
  });

  it('awards Leonardo five Saint Quartz when a player locks him in a real 3X draft', () => {
    const room = draftOfferingMaster('master.leonardo');
    expect(room.getProjection('host').draft!.myDraft!.masterChoices).toContain('master.leonardo');
    room.pickDraftMaster('host', 'master.leonardo');
    expect(room.getProjection('host').draft!.myDraft).toMatchObject({ lockedMasterId: 'master.leonardo', saintQuartz: 5 });
    room.buySaintQuartzOption('host', 'extra_mana');
    expect(room.getProjection('host').draft!.myDraft!.saintQuartz).toBe(4);
  });

  it('awards Tokiomi one Saint Quartz when a player locks him in a real 3X draft', () => {
    const room = draftOfferingMaster('master.tokiomi');
    expect(room.getProjection('host').draft!.myDraft!.masterChoices).toContain('master.tokiomi');
    room.pickDraftMaster('host', 'master.tokiomi');
    expect(room.getProjection('host').draft!.myDraft).toMatchObject({
      lockedMasterId: 'master.tokiomi',
      saintQuartz: 1,
    });
    room.buySaintQuartzOption('host', 'extra_mana');
    expect(room.getProjection('host').draft!.myDraft!.saintQuartz).toBe(0);
    const before = room.serializeRoom();
    expect(() => room.buySaintQuartzOption('host', 'extra_mana')).toThrow(/Insufficient Saint Quartz/);
    expect(room.serializeRoom()).toEqual(before);
  });

  it('awards Ryougi three Saint Quartz through a real 3X draft',()=>{
    const id='master.shiki-ryougi',room=draftOfferingMaster(id);
    expect(room.getProjection('host').draft!.myDraft!.masterChoices).toContain(id);
    room.pickDraftMaster('host',id);
    expect(room.getProjection('host').draft!.myDraft).toMatchObject({lockedMasterId:id,saintQuartz:3});
    room.buySaintQuartzOption('host','extra_mana');
    expect(room.getProjection('host').draft!.myDraft!.saintQuartz).toBe(2);
    room.buySaintQuartzOption('host','extra_mana');
    expect(room.getProjection('host').draft!.myDraft!.saintQuartz).toBe(0);
});

  it('awards Jinako six Saint Quartz when actually offered and locked in 3X',()=>{
    const room=draftOfferingMaster('master.jinako');
    expect(room.getProjection('host').draft!.myDraft!.masterChoices).toContain('master.jinako');
    room.pickDraftMaster('host','master.jinako');
    expect(room.getProjection('host').draft!.myDraft).toMatchObject({lockedMasterId:'master.jinako',saintQuartz:6});
    room.buySaintQuartzOption('host','extra_mana');
    expect(room.getProjection('host').draft!.myDraft!.saintQuartz).toBe(5);
  });

  it('awards Kirei three Saint Quartz when actually offered and locked in 3X',()=>{
    const room=draftOfferingMaster('master.kirei');
    expect(room.getProjection('host').draft!.myDraft!.masterChoices).toContain('master.kirei');
    room.pickDraftMaster('host','master.kirei');
    expect(room.getProjection('host').draft!.myDraft).toMatchObject({lockedMasterId:'master.kirei',saintQuartz:3});
    room.buySaintQuartzOption('host','extra_mana');
    expect(room.getProjection('host').draft!.myDraft!.saintQuartz).toBe(2);
  });
  it('awards Julius four Saint Quartz in a real 3X draft and charges the exact purchase costs',()=>{
    const room=draftOfferingMaster('master.julius');
    expect(room.getProjection('host').draft!.myDraft!.masterChoices).toContain('master.julius');
    room.pickDraftMaster('host','master.julius');
    expect(room.getProjection('host').draft!.myDraft).toMatchObject({lockedMasterId:'master.julius',saintQuartz:4});
    room.buySaintQuartzOption('host','extra_mana');
    expect(room.getProjection('host').draft!.myDraft!.saintQuartz).toBe(3);
    room.buySaintQuartzOption('host','extra_mana');
    expect(room.getProjection('host').draft!.myDraft!.saintQuartz).toBe(1);
  });
  it('keeps classic mode intact and rejects Saint Quartz purchases in classic mode', () => {
    const room = createMatchRoom({ seed: 20261227, hostClientId: 'host', emptySeats: true });
    room.manageBotSeat('host', 'fill_all');
    room.startDraft('host', { servantChoiceCount: 4 });
    const draft = room.getProjection('host').draft!;
    expect(draft.mode).toBeUndefined();
    expect(draft.servantChoiceCount).toBe(4);
    expect(draft.myDraft!.servantChoices).toHaveLength(4);
    room.pickDraftMaster('host', draft.myDraft!.masterChoices[0]!);
    expect(() => room.buySaintQuartzOption('host', 'extra_mana')).toThrow(/3X/);
  });

  it('runs saint_quartz_3x draft: 3-pick-1 master, 1 initial servant, incremental 1/2/3 pricing, restore & launch', () => {
    const room = createMatchRoom({ seed: 20261227, hostClientId: 'host', emptySeats: true });
    room.joinRoom({ clientId: 'spectator', displayName: 'Watch', role: 'spectator' });
    room.manageBotSeat('host', 'fill_all');
    room.startDraft('host', { mode: 'saint_quartz_3x' });

    const initialProj = room.getProjection('host').draft!;
    expect(initialProj.mode).toBe('saint_quartz_3x');
    expect(initialProj.masterChoiceCount).toBe(3);
    expect(initialProj.servantChoiceCount).toBe(1);
    expect(initialProj.myDraft!.masterChoices).toHaveLength(3);
    expect(initialProj.myDraft!.servantChoices).toHaveLength(1);
    // Spectator/other views do not leak private myDraft
    expect(room.getProjection('spectator').draft?.myDraft).toBeNull();

    // Pick master (prefer one with >= 4 quartz if present, else first)
    const pickedMaster =
      initialProj.myDraft!.masterChoices.find((id) => getMasterSaintQuartz(id) >= 4) ??
      initialProj.myDraft!.masterChoices[0]!;
    const expectedQuartz = getMasterSaintQuartz(pickedMaster);
    room.pickDraftMaster('host', pickedMaster);

    const afterMaster = room.getProjection('host').draft!.myDraft!;
    expect(afterMaster.stage).toBe('pick_servant');
    expect(afterMaster.saintQuartz).toBe(expectedQuartz);
    expect(afterMaster.purchased).toEqual(emptySaintQuartzPurchases());

    // Pricing helper checks
    expect(nextSaintQuartzOptionCost(emptySaintQuartzPurchases(), 'extra_servant')).toBe(1);

    // Buy extra_servant (cost 1) if affordable, then extra_mana (cost 1), then pseudo_vp (cost 1)
    let spent = 0;
    const seenServants = new Set(afterMaster.servantChoices);
    if (expectedQuartz - spent >= 1) {
      room.buySaintQuartzOption('host', 'extra_servant');
      spent += 1;
      const d = room.getProjection('host').draft!.myDraft!;
      expect(d.servantChoices).toHaveLength(2);
      expect(seenServants.has(d.servantChoices[1]!)).toBe(false);
      seenServants.add(d.servantChoices[1]!);
      expect(d.saintQuartz).toBe(expectedQuartz - spent);
      expect(d.purchased!.extra_servant).toBe(1);
    }
    if (expectedQuartz - spent >= 1) {
      room.buySaintQuartzOption('host', 'extra_mana');
      spent += 1;
    }
    if (expectedQuartz - spent >= 1) {
      room.buySaintQuartzOption('host', 'pseudo_vp');
      spent += 1;
    }
    // Verify incremental cost: buying extra_mana a second time costs 2
    const beforeSecondMana = room.getProjection('host').draft!.myDraft!;
    if ((beforeSecondMana.saintQuartz ?? 0) < 2) {
      expect(() => room.buySaintQuartzOption('host', 'extra_mana')).toThrow(/Insufficient Saint Quartz/);
    } else {
      room.buySaintQuartzOption('host', 'extra_mana');
      expect(room.getProjection('host').draft!.myDraft!.purchased!.extra_mana).toBe(2);
    }

    // Serialize & restore mid-draft
    const restored = restoreMatchRoom(room.serializeRoom());
    const restoredDraft = restored.getProjection('host').draft!.myDraft!;
    expect(restoredDraft.saintQuartz).toBe(room.getProjection('host').draft!.myDraft!.saintQuartz);
    expect(restoredDraft.purchased).toEqual(room.getProjection('host').draft!.myDraft!.purchased);
    expect(restoredDraft.servantChoices).toEqual(room.getProjection('host').draft!.myDraft!.servantChoices);

    const expectedBonusMana = restoredDraft.purchased!.extra_mana;
    const expectedPseudoVp = restoredDraft.purchased!.pseudo_vp;

    // Lock final servant -> starts match (AI seats already locked)
    restored.pickDraftServant('host', restoredDraft.servantChoices[0]!);
    expect(restored.status).toBe('running');
    const hostView = restored.session!.getPlayerView('p1');
    const hostPlayer = hostView.players.find((p) => p.id === 'p1')!;
    if (expectedPseudoVp > 0) {
      expect(hostPlayer.pseudoVp).toBe(expectedPseudoVp);
    } else {
      expect(hostPlayer.pseudoVp).toBeUndefined();
    }
    expect(restored.session!.state.players.find((p) => p.id === 'p1')!.mana).toBeGreaterThanOrEqual(4 + expectedBonusMana);
  });

  it('pseudoVp prevents climax elimination on ties (同分皆晋级) without affecting Round 11 winner or in-game VP rank', () => {
    // Round 9 keeps 3 players: p1(25), p2(22), p3(20), p4(19), p5(18 + 1 pseudoVp = 19)
    //Wait: keep=3 at round 9 -> top 3 are p1(25), p2(22), p3(20). Let's test Round 8 (keeps 4):
    // p1(25), p2(22), p3(20), p4(19), p5(18 + 1 pseudoVp = 19), p6(17), p7(10)
    const playersWithPseudo = [
      { id: 'p1', vp: 25, status: 'active' as const },
      { id: 'p2', vp: 22, status: 'active' as const },
      { id: 'p3', vp: 20, status: 'active' as const },
      { id: 'p4', vp: 19, status: 'active' as const },
      { id: 'p5', vp: 18, pseudoVp: 1, status: 'active' as const },
      { id: 'p6', vp: 17, status: 'active' as const },
      { id: 'p7', vp: 10, status: 'active' as const },
    ];
    const r8 = resolveStandardRoundEnd(playersWithPseudo, 8);
    expect(r8.cutoffVp).toBe(19);
    // p5 ties p4 at 19 -> both survive; only p6 and p7 are eliminated
    expect(r8.eliminatedPlayerIds).toEqual(['p6', 'p7']);

    // Without pseudoVp, p5 (18) < 19 is eliminated
    const withoutPseudo = playersWithPseudo.map(({ pseudoVp: _, ...rest }) => rest);
    const r8NoPseudo = resolveStandardRoundEnd(withoutPseudo, 8);
    expect(r8NoPseudo.eliminatedPlayerIds).toEqual(['p5', 'p6', 'p7']);

    // Round 11 final winner ignores pseudoVp (strictly real vp)
    const r11 = resolveStandardRoundEnd(
      [
        { id: 'p1', vp: 20, status: 'active' },
        { id: 'p2', vp: 19, pseudoVp: 5, status: 'active' },
      ],
      11,
    );
    expect(r11.outcome).toEqual({
      kind: 'winner',
      round: 11,
      winnerPlayerId: 'p1',
      tiedTopPlayerIds: ['p1'],
      reason: 'highest_vp',
    });

    // In-game event VP ranking (activeBottomVpRank) ignores pseudoVp
    const state = createSeededGameState({ activeSeats: [1, 2, 3] });
    state.players[0]!.vp = 18;
    state.players[0]!.pseudoVp = 10;
    state.players[1]!.vp = 19;
    state.players[2]!.vp = 25;
    expect(activeBottomVpRank(state, 'p1')).toBe(1);
    expect(activeBottomVpRank(state, 'p2')).toBe(2);
  });

  it('applies startingBonusManaByPlayerId on top of master opening mana (e.g. Shirou 2 + bonus 2 = 4)', () => {
    const otherMasters = referenceSevenMasters.filter((m) => m !== 'master.shirou-emiya').slice(0, 6);
    const session = createMatchSession({
      seed: 20261227,
      humanPlayerIds: humans,
      preserveRosterOrder: true,
      startingMasterIds: ['master.shirou-emiya', ...otherMasters],
      startingServantIds: [...referenceSevenServants],
      startingBonusManaByPlayerId: { p1: 2 },
      startingPseudoVpByPlayerId: { p1: 1 },
    });
    const p1 = session.state.players.find((p) => p.id === 'p1')!;
    // Shirou starts with 2 mana at game_start, plus 2 bonus mana = 4
    expect(p1.mana).toBe(4);
    expect(p1.pseudoVp).toBe(1);
  });
});
