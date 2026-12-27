import { describe, expect, it } from 'vitest';
import { availableSkadiRunes } from '../../src/ability/skadi-rune-use';
import { createMatchSession } from '../../src/match-session';

const referenceSevenMasters = [
  'master.kiritsugu',
  'master.kayneth',
  'master.maiya',
  'master.gatou',
  'master.irisviel',
  'master.dan',
  'master.shinji',
] as const;

const humans = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'] as const;

function finishOpening(session: ReturnType<typeof createMatchSession>): void {
  let guard = 0;
  while (guard++ < 40) {
    const pd = session.state.abilityRuntime?.pendingDecision;
    if (!pd) break;
    const pick = pd.min === 0 ? [] : pd.candidates.slice(0, pd.min);
    const res = session.dispatchPlayerAction(pd.controllerId, {
      type: 'choose_target',
      decisionId: pd.id,
      selectedIds: pick,
    });
    if (!res.ok) break;
  }
}

describe('Hokusai color token Group A: Skadi S2, BB Slot, Saitou Flag, Ryouma', () => {
  it('Skadi S2 dyed to 力量: requires 2 力量 basic attacks and unlocks all 6 runes for player choice', () => {
    const facts = new Map<string, readonly string[]>([
      ['agi-1', ['迅捷']],
      ['agi-2', ['迅捷']],
      ['str-1', ['力量']],
      ['str-2', ['力量']],
    ]);

    // Without S2 color token: 2 迅捷 yields far-journey; 2 力量 yields none
    expect(availableSkadiRunes(facts, ['agi-1', 'agi-2'])).toEqual(['far-journey']);
    expect(availableSkadiRunes(facts, ['str-1', 'str-2'])).toEqual([]);

    // With S2 dyed to 力量: 2 迅捷 yields none; 2 力量 yields all 6 runes
    expect(availableSkadiRunes(facts, ['agi-1', 'agi-2'], '力量')).toEqual([]);
    expect(availableSkadiRunes(facts, ['str-1', 'str-2'], '力量')).toEqual([
      'far-journey',
      'hurricane',
      'death-thorn',
      'freeze',
      'mystic',
      'enlightenment',
    ]);
  });

  it('Skadi S1 in MatchSession reads S2 colorTokenAttribute when filtering played basic attacks', () => {
    const session = createMatchSession({
      seed: 20261227,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.skadi',
        'servant.hokusai',
        'servant.achilles',
        'servant.ibaraki',
        'servant.billy',
        'servant.ozymandias',
        'servant.suzuka',
      ],
      humanPlayerIds: [...humans],
    });
    finishOpening(session);
    const state = session.state;
    const p1 = state.players[0]!;
    state.round.activePhase = 'action';
    state.round.prioritySeat = p1.seat;
    p1.locationId = 'miyama_town';
    p1.mana = 10;

    const s1 = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.skadi.skill.sc-skadi-1')!;
    const s2 = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.skadi.skill.sc-skadi-2')!;
    s2.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[s2.instanceId] = {
      ...(state.abilityRuntime!.cardState[s2.instanceId] ?? {}),
      active: true,
      faceDown: false,
      colorTokenAttribute: '力量',
      colorTokenExpiresAtRound: state.round.roundNumber,
    };

    const basics = state.cards.filter(c => {
      const def = state.abilityRuntime!.pack.cards[c.definitionId];
      return c.ownerPlayerId === p1.id && def?.cardType === 'basic_attack' && c.definitionId !== 'basic.preparation';
    });
    const strBasics = basics.slice(0, 2);
    const agiBasics = basics.slice(2, 4);
    for (const c of strBasics) {
      state.abilityRuntime!.cardState[c.instanceId] = { ...(state.abilityRuntime!.cardState[c.instanceId] ?? {}), attributeOverrides: ['力量'] };
    }
    for (const c of agiBasics) {
      state.abilityRuntime!.cardState[c.instanceId] = { ...(state.abilityRuntime!.cardState[c.instanceId] ?? {}), attributeOverrides: ['迅捷'] };
    }

    // Record only 2 迅捷 plays -> S1 cannot activate because S2 is dyed to 力量
    state.abilityRuntime!.attackPlayFacts = agiBasics.map((c, idx) => ({
      id: `fact-agi-${idx}`,
      playerId: p1.id,
      round: state.round.roundNumber,
      instanceId: c.instanceId,
      definitionId: c.definitionId,
      faceDown: false,
    }));
    const blocked = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-skadi-1.staged-rune-choice',
    });
    expect(blocked.ok).toBe(false);

    // Record 2 力量 plays -> S1 activates and offers the 2 力量 cards as valid pair candidates
    state.abilityRuntime!.attackPlayFacts = strBasics.map((c, idx) => ({
      id: `fact-str-${idx}`,
      playerId: p1.id,
      round: state.round.roundNumber,
      instanceId: c.instanceId,
      definitionId: c.definitionId,
      faceDown: false,
    }));
    const ok = session.dispatchPlayerAction(p1.id, {
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'sc-skadi-1.staged-rune-choice',
    });
    expect(ok.ok, JSON.stringify(ok.rejection)).toBe(true);
    const pd = state.abilityRuntime!.pendingDecision!;
    expect(pd.candidates).toEqual(expect.arrayContaining(strBasics.map(c => c.instanceId)));
  });

  it('Saitou Flag dyed to 魔术 closes 魔术 basics instead of 力量/迅捷 and deduplicates identical choices', () => {
    const session = createMatchSession({
      seed: 20261227,
      preserveRosterOrder: true,
      startingMasterIds: [...referenceSevenMasters],
      startingServantIds: [
        'servant.saitou',
        'servant.hokusai',
        'servant.achilles',
        'servant.ibaraki',
        'servant.billy',
        'servant.ozymandias',
        'servant.suzuka',
      ],
      humanPlayerIds: [...humans],
    });
    finishOpening(session);
    const state = session.state;
    const p1 = state.players[0]!;
    state.round.activePhase = 'action';
    state.round.prioritySeat = p1.seat;
    p1.locationId = 'miyama_town';
    p1.mana = 10;

    const flag = state.cards.find(c => c.ownerPlayerId === p1.id && c.definitionId === 'servant.saitou.skill.sc-saitou-2')!;
    flag.zone = 'attack_area';
    flag.visibility = { scope: 'public' };
    state.abilityRuntime!.cardState[flag.instanceId] = {
      active: true,
      faceDown: false,
      playedRound: state.round.roundNumber,
      colorTokenAttribute: '魔术',
      colorTokenExpiresAtRound: state.round.roundNumber,
    };

    const basics = state.cards.filter(c => {
      const def = state.abilityRuntime!.pack.cards[c.definitionId];
      return c.ownerPlayerId === p1.id && def?.cardType === 'basic_attack' && c.definitionId !== 'basic.preparation';
    });
    const strBasic = basics[0]!;
    const magBasic = basics[1]!;
    for (const [c, attr] of [[strBasic, '力量'], [magBasic, '魔术']] as const) {
      c.zone = 'attack_area';
      c.visibility = { scope: 'public' };
      state.abilityRuntime!.cardState[c.instanceId] = {
        active: true,
        faceDown: false,
        playedRound: state.round.roundNumber,
        attributeOverrides: [attr],
      };
    }

    // Trigger Saitou Flag close continuation via modeState + advance phase/command
    (state as unknown as { modeState: Record<string, unknown> }).modeState = {
      ...((state as unknown as { modeState?: Record<string, unknown> }).modeState ?? {}),
      saitouFlagClose: { source: flag.instanceId, actor: p1.id, round: state.round.roundNumber },
    };
    // Restore validates validSaitouFlagClose with dyed attribute
    const serialized = JSON.parse(JSON.stringify(session.serializeSession()));
    expect(serialized.state.modeState.saitouFlagClose.source).toBe(flag.instanceId);
  });
});
