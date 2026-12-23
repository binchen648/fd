import { describe, expect, it } from 'vitest';
import { createMatchSession } from '../../src/match-session';

const FILLER_MASTERS = [
  'master.shinji',
  'master.kiritsugu',
  'master.maiya',
  'master.gatou',
  'master.irisviel',
  'master.olga-marie',
  'master.kayneth',
] as const;

const FILLER_SERVANTS = [
  'servant.drake',
  'servant.achilles',
  'servant.artoria-alt',
  'servant.tomoe',
  'servant.artoriac',
  'servant.ereshkigal',
  'servant.kintoki',
] as const;

function pickSeven(primary: string, pool: readonly string[]): string[] {
  return [primary, ...pool.filter(id => id !== primary).slice(0, 6)];
}

function createActionSession(masterId: string, servantId: string) {
  const session = createMatchSession({
    seed: 20261221,
    humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
    startingMasterIds: pickSeven(masterId, FILLER_MASTERS),
    startingServantIds: pickSeven(servantId, FILLER_SERVANTS),
    preserveRosterOrder: true,
  });
  // Finish any opening round_start choices if present
  for (let i = 0; session.state.round.activePhase === 'round_start' && i < 12; i++) {
    const owner = session.projectToClientState('p1').priorityPlayerId!;
    const actions = session.getPlayerView(owner).legalActions;
    const target = actions.find(a => a.type === 'choose_target');
    const action = target
      ? { type: 'choose_target' as const, decisionId: target.decisionId, selectedIds: target.candidates.slice(0, target.min) }
      : actions.find(a => a.type === 'decline_this_window');
    if (!action) break;
    expect(session.dispatchPlayerAction(owner, action).ok).toBe(true);
  }
  const p1 = session.state.players.find(p => p.id === 'p1')!;
  const p2 = session.state.players.find(p => p.id === 'p2')!;
  session.state.round.activePhase = 'action';
  session.state.round.prioritySeat = p1.seat;
  session.state.eventPlacements = [];
  session.state.currentSituationModifiers = [];
  Object.assign(session.state.modeState as Record<string, unknown>, { cardPlayForbids: [], closedLocations: [] });
  const rt = session.state.abilityRuntime!;
  rt.hostRequests = [];
  rt.responseWindows = [];
  delete rt.pendingDecision;
  p1.locationId = 'miyama_town';
  p2.locationId = 'magic_workshop';
  expect(session.dispatchPlayerAction('p1', { type: 'skip_normal_move' }).ok).toBe(true);
  const getP1 = () => session.state.players.find(p => p.id === 'p1')!;
  return { session, getP1 };
}

function playSkillAndConfirm(session: ReturnType<typeof createMatchSession>, definitionId: string) {
  const skill = session.state.cards.find(c => c.controllerPlayerId === 'p1' && c.definitionId === definitionId)!;
  expect(skill, `skill ${definitionId} should exist`).toBeDefined();
  const def = session.state.abilityRuntime!.pack.cards[skill.definitionId]!;
  if (def.playKind === 'attack' && def.destinationZone === 'attack_area') {
    const stageRes = session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: skill.instanceId });
    if (!stageRes.ok) return stageRes;
    const filler = session.state.cards.find(
      c => c.controllerPlayerId === 'p1' &&
        c.instanceId !== skill.instanceId &&
        session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'basic_attack' &&
        session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost === 0,
    )!;
    expect(filler).toBeDefined();
    filler.zone = 'hand';
    const stage2 = session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: filler.instanceId });
    expect(stage2.ok, JSON.stringify(stage2.rejection)).toBe(true);
    return session.dispatchPlayerAction('p1', { type: 'confirm_staged_attack' });
  }
  return session.dispatchPlayerAction('p1', { type: 'play_card', cardInstanceId: skill.instanceId });
}

describe('Unified 8-mana skill-zone gate', () => {
  it('Kayneth cannot turn Netherworld Protection into an attack by ignoring the mana threshold', () => {
    const { session, getP1 } = createActionSession('master.kayneth', 'servant.ereshkigal');
    getP1().mana = 7;
    expect(playSkillAndConfirm(session, 'servant.ereshkigal.skill.sc-ereshkigal-2').ok).toBe(false);
    expect(getP1().mana).toBe(7);
  });

  it.each([
    { servant: 'servant.artoriac', cardId: 'servant.artoriac.skill.sc-artoriac-1', cost: 3 },
    { servant: 'servant.artoriac', cardId: 'servant.artoriac.skill.sc-artoriac-2', cost: 3 },
    { servant: 'servant.artoriac', cardId: 'servant.artoriac.skill.sc-artoriac-3', cost: 0 },
    { servant: 'servant.ereshkigal', cardId: 'servant.ereshkigal.skill.sc-ereshkigal-1', cost: 3 },
    { servant: 'servant.ereshkigal', cardId: 'servant.ereshkigal.skill.sc-ereshkigal-3', cost: 7 },
    { servant: 'servant.kintoki', cardId: 'servant.kintoki.skill.sc-kintoki-3', cost: 5 },
  ])('Kayneth allows playing $cardId at 7 mana and still deducts actual cost $cost', ({ servant, cardId, cost }) => {
    const { session, getP1 } = createActionSession('master.kayneth', servant);
    getP1().mana = 7;
    const res = playSkillAndConfirm(session, cardId);
    expect(res.ok, `${cardId} rejected at 7 mana: ${JSON.stringify(res.rejection)}`).toBe(true);
    expect(getP1().mana).toBe(7 - cost);
  });

  it.each([
    { servant: 'servant.artoriac', cardId: 'servant.artoriac.skill.sc-artoriac-1', lowMana: 2 },
    { servant: 'servant.ereshkigal', cardId: 'servant.ereshkigal.skill.sc-ereshkigal-3', lowMana: 6 },
    { servant: 'servant.kintoki', cardId: 'servant.kintoki.skill.sc-kintoki-3', lowMana: 4 },
  ])('Kayneth still rejects $cardId when mana ($lowMana) is below its actual cost', ({ servant, cardId, lowMana }) => {
    const { session, getP1 } = createActionSession('master.kayneth', servant);
    getP1().mana = lowMana;
    const skill = session.state.cards.find(c => c.controllerPlayerId === 'p1' && c.definitionId === cardId)!;
    const res = session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: skill.instanceId });
    expect(res.ok).toBe(false);
    const view = session.getPlayerView('p1');
    const diag = view.playDiagnostics?.find(d => d.cardInstanceId === skill.instanceId && !d.faceDown);
    expect(diag?.reasonCode).toBe('insufficient_mana');
  });

  it.each([
    { servant: 'servant.artoriac', cardId: 'servant.artoriac.skill.sc-artoriac-3' },
    { servant: 'servant.ereshkigal', cardId: 'servant.ereshkigal.skill.sc-ereshkigal-1' },
    { servant: 'servant.kintoki', cardId: 'servant.kintoki.skill.sc-kintoki-3' },
  ])('Non-exempt master still rejects $cardId at 7 mana with skill_zone_mana_at_least diagnostic, and allows at 8 mana', ({ servant, cardId }) => {
    const { session, getP1 } = createActionSession('master.shinji', servant);
    getP1().mana = 7;
    const skill = session.state.cards.find(c => c.controllerPlayerId === 'p1' && c.definitionId === cardId)!;
    const lowView = session.getPlayerView('p1');
    const diag = lowView.playDiagnostics?.find(d => d.cardInstanceId === skill.instanceId && !d.faceDown);
    expect(diag?.reasonCode).toBe('skill_zone_mana_at_least');

    const rejected = playSkillAndConfirm(session, cardId);
    expect(rejected.ok).toBe(false);

    getP1().mana = 8;
    const accepted = playSkillAndConfirm(session, cardId);
    expect(accepted.ok, JSON.stringify(accepted.rejection)).toBe(true);
  });

  it('Akiha 10+ bloodlust exemption also allows playing Castoria / Ereshkigal / Kintoki skills at 7 mana', () => {
    const { session, getP1 } = createActionSession('master.akiha', 'servant.artoriac');
    const bloodline = session.state.cards.find(c => c.controllerPlayerId === 'p1' && c.definitionId === 'master.akiha.skill.s3')!;
    expect(bloodline).toBeDefined();
    // Activate Akiha's Bloodline (<5) so master.akiha.skill.s3 is natively face-up
    const actRes = session.dispatchPlayerAction('p1', {
      type: 'activate_ability',
      cardInstanceId: bloodline.instanceId,
      abilityId: 'akiha.s3.low-action',
    });
    expect(actRes.ok, JSON.stringify(actRes.rejection)).toBe(true);

    getP1().mana = 7;
    const skill = session.state.cards.find(c => c.controllerPlayerId === 'p1' && c.definitionId === 'servant.artoriac.skill.sc-artoriac-3')!;
    const setBloodlust = (stacks: number) => {
      const rt = session.state.abilityRuntime!;
      ((rt.structuredPlayerFlagsByPlayer ??= {})['p1'] ??= {})['akiha.bloodlust'] = stacks;
    };
    setBloodlust(9);
    expect(session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: skill.instanceId }).ok).toBe(false);

    setBloodlust(10);
    const res = playSkillAndConfirm(session, 'servant.artoriac.skill.sc-artoriac-3');
    expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
  });

  it('Preserves independent printed mana conditions (Ibaraki sc-ibaraki-2 mana < 8 is NOT exempted by Kayneth)', () => {
    const { session, getP1 } = createActionSession('master.kayneth', 'servant.ibaraki');
    const card = session.state.cards.find(c => c.controllerPlayerId === 'p1' && c.definitionId === 'servant.ibaraki.skill.sc-ibaraki-2')!;
    expect(card).toBeDefined();

    getP1().mana = 8;
    const atEight = session.dispatchPlayerAction('p1', { type: 'stage_attack_card', cardInstanceId: card.instanceId });
    expect(atEight.ok).toBe(false);

    getP1().mana = 7;
    const atSeven = playSkillAndConfirm(session, 'servant.ibaraki.skill.sc-ibaraki-2');
    expect(atSeven.ok, JSON.stringify(atSeven.rejection)).toBe(true);
    expect(getP1().mana).toBe(5);
  });

  it('Runtime gate unifies legacy controller_mana_at_least:8 / min_mana:8 on skill cards while preserving non-8 printed thresholds', () => {
    const { session, getP1 } = createActionSession('master.kayneth', 'servant.drake');
    const skill = session.state.cards.find(
      c => c.controllerPlayerId === 'p1' &&
        c.zone === 'skill' &&
        session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardType === 'servant_skill' &&
        typeof session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost === 'number' &&
        Number(session.state.abilityRuntime!.pack.cards[c.definitionId]?.cardFace.cost) <= 6,
    )!;
    const def = session.state.abilityRuntime!.pack.cards[skill.definitionId]!;

    // Simulate legacy snapshot encoding controller_mana_at_least:8 + min_mana:8
    def.playRequirements = [{ type: 'controller_mana_at_least', value: 8 }];
    def.cardFace.requirements = [{ type: 'min_mana', value: 8 }];
    getP1().mana = 7;
    expect(session.getPlayerView('p1').playDiagnostics?.find(d => d.cardInstanceId === skill.instanceId && !d.faceDown)?.reasonCode).toBeUndefined();

    // Non-8 printed threshold (e.g. controller_mana_at_least: 10) must NOT be exempted by Kayneth
    def.playRequirements = [{ type: 'controller_mana_at_least', value: 10 }];
    def.cardFace.requirements = [];
    getP1().mana = 7;
    expect(session.getPlayerView('p1').playDiagnostics?.find(d => d.cardInstanceId === skill.instanceId && !d.faceDown)?.reasonCode).toBe('play_requirement');
  });
});
