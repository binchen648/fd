import { describe, expect, it } from 'vitest';
import { createMatchSession } from '../../../../packages/rules/src/match-session';
import { advanceAbilityPhase, initializeActionTurns } from '../../../../packages/rules/src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../../../packages/rules/src/ability/color-token';
import {
  MORIARTY_AMPLIFY_CARD_TARGET,
  MORIARTY_AMPLIFY_SKILL_TARGET,
  MORIARTY_PEN_ABILITY,MORIARTY_PEN_TARGET,MORIARTY_S1,MORIARTY_S3,
} from '../../../../packages/rules/src/ability/moriarty-abilities';
import { finishOpening, playPair } from '../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import { copiedSkillFace } from './copied-skill-face';
import {resolveCardImageUrl} from './fd-asset-registry';
import { projectSevenAuthoringSessionFixture } from './seven-authoring-smoke-fixture';

describe('servant.moriarty V3 client projection', () => {
  it('projects Chinese interactionWindows titles for S1 Amplify card and skill choices without leaking raw IDs', () => {
    const session = createMatchSession({
      seed: 202709,
      preserveRosterOrder: true,
      randomizeInitialSeats: false,
      humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
      startingMasterIds: [
        'master.kiritsugu',
        'master.maiya',
        'master.gatou',
        'master.irisviel',
        'master.olga-marie',
        'master.kayneth',
        'master.waver',
      ],
      startingServantIds: [
        'servant.moriarty',
        'servant.artoriac',
        'servant.medea',
        'servant.achilles',
        'servant.tomoe',
        'servant.kintoki',
        'servant.jeanne',
      ],
    });
    finishOpening(session);
    const s = session.state;
    advanceAbilityPhase(s, 'action', 2);
    s.round.startingSeat = 1;
    s.round.prioritySeat = 2;
    s.eventPlacements = [];
    s.currentSituationModifiers = [];
    s.currentSituationCardId = 'situation.turning_point';
    delete s.currentSituationColorToken;
    Object.assign(((s as unknown as { modeState?: Record<string, unknown> }).modeState ??= {}), { cardPlayForbids: [], closedLocations: [] });
    refreshDerivedCardPlayForbids(s);
    for (const p of s.players) {
      p.locationId = 'miyama_town';
      p.mana = 12;
    }
    initializeActionTurns(s);

    const p1 = s.players[0]!;
    const p2 = s.players[1]!;
    expect(session.dispatchPlayerAction(p2.id, { type: 'skip_normal_move' }).ok).toBe(true);
    const p2Np = s.cards.find(c => c.ownerPlayerId === p2.id && c.definitionId === 'servant.artoriac.skill.sc-artoriac-1')!;
    playPair(session, p2.id, p2Np.instanceId);

    const cardDec = s.abilityRuntime!.pendingDecision!;
    expect(cardDec.target.id).toBe(MORIARTY_AMPLIFY_CARD_TARGET);
    const cardFixture = projectSevenAuthoringSessionFixture(session, p1.id);
    const cardWindow = (cardFixture.interactionWindows ?? []).find(w => w.id === cardDec.id);
    expect(cardWindow).toBeDefined();
    expect(cardWindow!.title).toContain('邪智的魅力');
    expect((cardWindow?.candidates ?? []).length).toBeGreaterThan(0);

    // Opponent p2 and spectator must NOT see Moriarty's private choice window
    const oppFixture = projectSevenAuthoringSessionFixture(session, p2.id);
    expect((oppFixture.interactionWindows ?? []).some(w => w.id === cardDec.id)).toBe(false);
    const spectatorView = session.projectToClientState('spectator:moriarty-audit');
    expect((spectatorView.interactionWindows ?? []).some(w => w.id === cardDec.id)).toBe(false);

    expect(session.dispatchPlayerAction(p1.id, {
      type: 'choose_target',
      decisionId: cardDec.id,
      selectedIds: [cardDec.candidates[0]!],
    }).ok).toBe(true);

    const skillDec = s.abilityRuntime!.pendingDecision!;
    expect(skillDec.target.id).toBe(MORIARTY_AMPLIFY_SKILL_TARGET);
    const skillFixture = projectSevenAuthoringSessionFixture(session, p1.id);
    const skillWindow = (skillFixture.interactionWindows ?? []).find(w => w.id === skillDec.id);
    expect(skillWindow).toBeDefined();
    expect(skillWindow!.title).toContain('邪智的魅力');
    expect((skillWindow?.candidates ?? []).length).toBeGreaterThan(0);

    const chosenBasic=cardDec.candidates[0]!;
    // The selection is still private until the actual attachment move completes.
    for(const viewer of [p2.id,'spectator:moriarty-audit']){
      const pendingView=session.projectToClientState(viewer);
      expect(pendingView.view.cards.some(c=>c.instanceId===chosenBasic)).toBe(false);
      expect(pendingView.interactionWindows.some(w=>w.id===skillDec.id)).toBe(false);
    }
    const donor=s.cards.find(c=>c.ownerPlayerId===p2.id&&c.definitionId==='servant.artoriac.skill.sc-artoriac-2')!;
    expect(skillDec.candidates).toContain(donor.instanceId);
    expect(session.dispatchPlayerAction(p1.id,{type:'choose_target',decisionId:skillDec.id,selectedIds:[donor.instanceId]}).ok).toBe(true);
    const pen=s.cards.find(c=>c.ownerPlayerId===p1.id&&c.definitionId===MORIARTY_S3)!;
    const viewers=[p1.id,p2.id,'spectator:moriarty-audit'];
    const ampDef=s.cards.find(c=>c.instanceId===chosenBasic)!.definitionId;
    for(const viewer of viewers){
      const rows=session.projectToClientState(viewer).view.cards;
      expect(rows.find(c=>c.instanceId===chosenBasic)).toMatchObject({definitionId:ampDef,zone:'attached'});
      expect(rows.find(c=>c.instanceId===donor.instanceId)?.tokens?.some(t=>t.id.startsWith('moriarty-amplify:'))).toBe(true);
      expect(rows.find(c=>c.instanceId===pen.instanceId)?.copiedSkillArtDefinitionId).toBeUndefined();
    }
    s.round.prioritySeat=p1.seat;expect(session.dispatchPlayerAction(p1.id,{type:'skip_normal_move'}).ok).toBe(true);
    playPair(session,p1.id,pen.instanceId);
    if(s.abilityRuntime!.pendingDecision?.target.id===MORIARTY_AMPLIFY_CARD_TARGET){
      const d=s.abilityRuntime!.pendingDecision!;
      expect(session.dispatchPlayerAction(p1.id,{type:'choose_target',decisionId:d.id,selectedIds:[d.candidates[0]!]}).ok).toBe(true);
      const k=s.abilityRuntime!.pendingDecision!,selfS1=s.cards.find(c=>c.ownerPlayerId===p1.id&&c.definitionId===MORIARTY_S1)!;
      expect(session.dispatchPlayerAction(p1.id,{type:'choose_target',decisionId:k.id,selectedIds:[selfS1.instanceId]}).ok).toBe(true);
    }
    expect(session.dispatchPlayerAction(p1.id,{type:'activate_ability',cardInstanceId:pen.instanceId,abilityId:MORIARTY_PEN_ABILITY}).ok).toBe(true);
    const d=s.abilityRuntime!.pendingDecision!;expect(d.target.id).toBe(MORIARTY_PEN_TARGET);expect(d.candidates).toContain(donor.instanceId);
    expect(session.dispatchPlayerAction(p1.id,{type:'choose_target',decisionId:d.id,selectedIds:[donor.instanceId]}).ok).toBe(true);
    for(const viewer of viewers){
      const rows=session.projectToClientState(viewer).view.cards;
      const physical=rows.find(c=>c.instanceId===pen.instanceId)!;
      expect(physical.definitionId).toBe(MORIARTY_S3);
      expect(physical.copiedSkillArtDefinitionId).toBe(donor.definitionId);
      expect(physical.tokens?.some(t=>t.id.startsWith('moriarty-amplify:'))).toBe(true);
      expect(copiedSkillFace(physical,true,true).imageUrl).toBe(resolveCardImageUrl({definitionId:donor.definitionId,cardType:'servant_skill'}));
      expect(copiedSkillFace(physical,false,true)).toEqual({});
      expect(copiedSkillFace(physical,true,false)).toEqual({});
    }
    const fixture=projectSevenAuthoringSessionFixture(session,p1.id);
    expect(fixture.cards.find(c=>c.instanceId===pen.instanceId)?.imageUrl).toBe(resolveCardImageUrl({definitionId:donor.definitionId,cardType:'servant_skill'}));
  });
});
