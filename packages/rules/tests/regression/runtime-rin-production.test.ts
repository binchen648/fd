import { describe, expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';
import { advanceAbilityPhase, calculateCardPower, processAbilityEvent } from '../../src/ability/interpreter';
import { RIN_GEM_GANDR } from '../../src/ability/rin-gem';
import { RIN, RIN_ASCENSION, RIN_ASCENSION_GAIN_SPENT, RIN_GANDR, RIN_GEM } from '../../src/ability/rin-opening';
import { isAcceptedMasterAscensionUnlockAbility } from '../../src/ability/master-ascension-unlock-capability';
import { finishOpening, referenceSevenMasters, referenceSevenServants, type Session } from '../acceptance/seven-roster-test-helpers';

const auth = { persistenceSecret: 'rin-production-test', persistenceScope: 'rin-production' };
const owner = 'p1';
const getPlayer = (s: Session, id = owner) => s.state.players.find(entry => entry.id === id)!;
const getCard = (s: Session, id: string) => s.state.cards.find(entry => entry.instanceId === id)!;

function start(seed = 81): Session {
  const s = createMatchSession({
    ...auth,
    seed,
    eventPoolId: 'event-set.midsummer',
    humanPlayerId: owner,
    humanPlayerIds: [owner],
    preserveRosterOrder: true,
    manualAiSteps: true,
    autoSkipAiHostDirectives: true,
    startingMasterIds: [RIN, ...referenceSevenMasters.slice(1)],
    startingServantIds: ['servant.shakespeare', ...referenceSevenServants.filter(v => v !== 'servant.shakespeare').slice(0, 6)],
  });
  expect(s.pairings[0]?.master.id).toBe(RIN);
  return s;
}

function goAction(s: Session): void {
  finishOpening(s);
  for (let i = 0; i < 26 && s.state.round.activePhase === 'preparation'; i++) {
    const step = s.stepAiOnce();
    if (!step.acted) {
      expect(s.passPriority(owner).ok).toBe(true);
    }
  }
  const deploy = s.legalDeploymentActions(owner).find(a => a.type === 'deploy_player' && a.locationId === 'shinto');
  expect(deploy).toBeDefined();
  expect(s.dispatchPlayerAction(owner, deploy!).ok).toBe(true);
  s.state.eventPlacements = [];
  s.state.currentSituationModifiers = [];
  advanceAbilityPhase(s.state, 'action');
  s.state.round.prioritySeat = 1;
}

function fireBattleEnded(s: Session, round = s.state.round.roundNumber): void {
  const phaseId = `battle-phase:${round}`;
  s.state.round.activePhase = 'battle';
  for (const pl of s.state.players) if (!pl.locationId) pl.locationId = 'shinto';
  const terminal = {
    id: `${phaseId}:after_battle_ended`,
    type: 'after_battle_ended' as const,
    battlePhaseResolutionId: phaseId,
    battleIds: ['b1'],
    resultIds: ['b1:result'],
    scoringReceiptIds: [`${phaseId}:score:shinto`],
    battleParticipantIds: s.state.players.map(p => p.id),
    battleOutcomes: [{
      battleId: 'b1',
      battlefieldId: 'shinto',
      participantPlayerIds: s.state.players.map(p => p.id),
      winnerPlayerIds: [owner],
      loserPlayerIds: [],
    }],
  };
  s.state.abilityRuntime!.pendingBattleTerminalEvent = terminal;
  processAbilityEvent(s.state, terminal);
}

describe('Rin production mechanics', () => {
  it('plays Gandr from outside_game, removes it from game at round end, and allows another Gem to replay it in climax', () => {
    const s = start(82);
    goAction(s);
    const gem1Id = s.state.cards.find(c => c.definitionId === RIN_GEM && c.ownerPlayerId === owner)!.instanceId;
    const gem2Id = s.state.cards.find(c => c.definitionId === RIN_GEM && c.ownerPlayerId === owner && c.instanceId !== gem1Id)!.instanceId;

    const r1 = s.dispatchPlayerAction(owner, { type: 'activate_ability', cardInstanceId: gem1Id, abilityId: RIN_GEM_GANDR });
    expect(r1.ok, JSON.stringify(r1.rejection)).toBe(true);

    const gandrId = s.state.cards.find(c => c.definitionId === RIN_GANDR && c.ownerPlayerId === owner)!.instanceId;
    expect(getCard(s, gandrId).zone).toBe('attack_area');
    expect(calculateCardPower(s.state, gandrId, 0, 'shinto').value).toBe(1);

    // Normal round quota: second Gem cannot also pick Gandr in round 1.
    const blocked = s.dispatchPlayerAction(owner, { type: 'activate_ability', cardInstanceId: gem2Id, abilityId: RIN_GEM_GANDR });
    expect(blocked.ok).toBe(false);

    // MatchSession round-end cleanup moves Gandr to removed_from_game (which counts as outside_game for other Gems).
    s.state.round.activePhase = 'battle';
    (s as unknown as { finishBattleRound(): void }).finishBattleRound();
    expect(getCard(s, gandrId).zone).toBe('removed_from_game');
    expect(getCard(s, gem1Id).zone).toBe('removed_from_game');

    // In climax round, another Gem can replay Gandr from removed_from_game.
    s.state.round.roundNumber = 9;
    s.state.round.activePhase = 'action';
    s.state.round.prioritySeat = 1;
    const r2 = s.dispatchPlayerAction(owner, { type: 'activate_ability', cardInstanceId: gem2Id, abilityId: RIN_GEM_GANDR });
    expect(r2.ok, JSON.stringify(r2.rejection)).toBe(true);
    expect(getCard(s, gandrId).zone).toBe('attack_area');
  });

  it('deducts 4 mana after round-1 combat ONLY when round-1 command-spell.gain-mana actually gained mana', () => {
    const s = start(83);
    goAction(s);
    const manaBefore = getPlayer(s).mana;
    const sealId = `${owner}-master.rin.command-spell`;
    expect(s.dispatchPlayerAction(owner, { type: 'activate_ability', cardInstanceId: sealId, abilityId: 'command-spell.gain-mana' }).ok).toBe(true);
    expect(getPlayer(s).mana).toBe(manaBefore + 4);
    expect(s.state.abilityRuntime!.usedAbilities['rin-first-round-seal-gained-mana:' + owner]).toBe(1);

    // Set to 3 mana, then after_battle_ended deducts 4 clamped to 0.
    getPlayer(s).mana = 3;
    fireBattleEnded(s, 1);
    expect(getPlayer(s).mana).toBe(0);

    // Negative control: when manaGainBlocked prevents gaining mana, -4 does NOT trigger.
    const sBlocked = start(84);
    goAction(sBlocked);
    const blockedManaBefore = getPlayer(sBlocked).mana;
    sBlocked.state.abilityRuntime!.manaGainBlocked.push(owner);
    expect(sBlocked.dispatchPlayerAction(owner, { type: 'activate_ability', cardInstanceId: `${owner}-master.rin.command-spell`, abilityId: 'command-spell.gain-mana' }).ok).toBe(true);
    expect(getPlayer(sBlocked).mana).toBe(blockedManaBefore);
    fireBattleEnded(sBlocked, 1);
    expect(getPlayer(sBlocked).mana).toBe(blockedManaBefore);
  });

  it('supports Jeweled Sword of Zelretch: +2 magic basic & Gandr power, gains all spent mana, and removes after battle', () => {
    const s = start(85);
    goAction(s);
    const ascId = `master-ascension:${owner}:${RIN_ASCENSION}`;
    const unlockedBy = s.state.cards.find(c =>
      c.ownerPlayerId === owner &&
      s.state.abilityRuntime!.pack.cards[c.definitionId]?.abilities.some(isAcceptedMasterAscensionUnlockAbility),
    )!;
    expect(unlockedBy).toBeDefined();
    s.state.cards.push({
      instanceId: ascId,
      definitionId: RIN_ASCENSION,
      ownerPlayerId: owner,
      controllerPlayerId: owner,
      zone: 'skill',
      visibility: { scope: 'public' },
      generatedBy: unlockedBy.instanceId,
    });
    s.state.abilityRuntime!.cardState[ascId] = { active: false, faceDown: false, playedRound: 1 };

    // Play Gandr via Gem -> gains +2 from Jeweled Sword (1 -> 3).
    const gemId = s.state.cards.find(c => c.definitionId === RIN_GEM && c.ownerPlayerId === owner)!.instanceId;
    expect(s.dispatchPlayerAction(owner, { type: 'activate_ability', cardInstanceId: gemId, abilityId: RIN_GEM_GANDR }).ok).toBe(true);
    const gandrId = s.state.cards.find(c => c.definitionId === RIN_GANDR && c.ownerPlayerId === owner)!.instanceId;
    expect(calculateCardPower(s.state, gandrId, 0, 'shinto').value).toBe(3);

    // Magic basic attack also gets +2 from Jeweled Sword.
    const magicBasic = s.state.cards.find(c => {
      const def = s.state.abilityRuntime!.pack.cards[c.definitionId];
      return c.ownerPlayerId === owner && def?.cardType === 'basic_attack' && def.cardFace.attributes?.includes('魔术');
    })!;
    expect(magicBasic).toBeDefined();
    const baseMagicPower = Number(s.state.abilityRuntime!.pack.cards[magicBasic.definitionId]!.cardFace.basePower);
    magicBasic.zone = 'attack_area';
    magicBasic.visibility = { scope: 'public' };
    s.state.abilityRuntime!.cardState[magicBasic.instanceId] = { active: true, faceDown: false, playedRound: 1 };
    expect(calculateCardPower(s.state, magicBasic.instanceId, 0, 'shinto').value).toBe(baseMagicPower + 2);

    // Unplayed Jeweled Sword in skill zone cannot activate its action ability.
    s.state.abilityRuntime!.manaSpentThisRound = { [owner]: 2, p2: 3 };
    expect(s.dispatchPlayerAction(owner, { type: 'activate_ability', cardInstanceId: ascId, abilityId: RIN_ASCENSION_GAIN_SPENT }).ok).toBe(false);

    // Play Jeweled Sword into attack_area (0 cost, 6 power), then activate action ability and remove after battle.
    getPlayer(s).mana = 8;
    expect(s.dispatchPlayerAction(owner, { type: 'skip_normal_move' }).ok).toBe(true);
    const stageSword = s.dispatchPlayerAction(owner, { type: 'stage_attack_card', cardInstanceId: ascId });
    expect(stageSword.ok, JSON.stringify(stageSword.rejection)).toBe(true);
    const faceDownHand = s.getPlayerView(owner).legalActions.find(a => a.type === 'stage_attack_card' && a.faceDown === true)!;
    expect(faceDownHand).toBeDefined();
    expect(s.dispatchPlayerAction(owner, faceDownHand).ok).toBe(true);
    const playSword = s.dispatchPlayerAction(owner, { type: 'confirm_staged_attack' });
    expect(playSword.ok, JSON.stringify(playSword.rejection)).toBe(true);
    expect(getCard(s, ascId).zone).toBe('attack_area');
    expect(calculateCardPower(s.state, ascId, 0, 'shinto').value).toBe(6);

    // Action ability gains all mana spent this round across all players once active in attack_area.
    getPlayer(s).mana = 5;
    s.state.abilityRuntime!.manaSpentThisRound = { [owner]: 2, p2: 3 };
    const manaBefore = getPlayer(s).mana;
    const gainRes = s.dispatchPlayerAction(owner, { type: 'activate_ability', cardInstanceId: ascId, abilityId: RIN_ASCENSION_GAIN_SPENT });
    expect(gainRes.ok, JSON.stringify(gainRes.rejection)).toBe(true);
    expect(getPlayer(s).mana).toBe(manaBefore + 5);

    fireBattleEnded(s, 1);
    expect(getCard(s, ascId).zone).toBe('removed_from_game');
  });
});
