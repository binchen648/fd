import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compileLoadedPlaytestPack, loadPlaytestContentPack } from '../../../content/src/index';
import { compileExecutableCardPack } from '../../src/ability/executable-card-pack';
import { loadAuthoringJson } from '../../src/ability/loader';
import { createMatchSession } from '../../src/match-session';
import { dispatchAbilityCommand, getLegalActions, initializeActionTurns } from '../../src/ability/interpreter';

const abilityOnlyCards = [
  { role: 'achilles', cardId: 'servant.achilles.skill.sc-achilles-1' },
  { role: 'billy', cardId: 'servant.billy.skill.sc-billy-1' },
  { role: 'hokusai', cardId: 'servant.hokusai.skill.sc-hokusai-1' },
  { role: 'ibaraki', cardId: 'servant.ibaraki.skill.sc-ibaraki-1' },
  { role: 'ozymandias', cardId: 'servant.ozymandias.skill.sc-ozymandias-1' },
  { role: 'suzuka', cardId: 'servant.suzuka.skill.sc-suzuka-1' },
  { role: 'xiangyu', cardId: 'servant.xiangyu.skill.sc-xiangyu-1' },
  { role: 'xiangyu', cardId: 'servant.xiangyu.skill.sc-xiangyu-2' },
] as const;

describe('B-line production fix: 8 ability_only cards + Billy S1 & Barghest S1 passive requiresSourceState removal', () => {
  it.each(abilityOnlyCards)('registers $cardId as ability_only without pseudo 0/0 cost/basePower or 8-mana playRequirements', ({ role, cardId }) => {
    const archive = JSON.parse(readFileSync(`data/authoring/servants/servant.${role}.json`, 'utf8'));
    const loaded = loadAuthoringJson(archive);
    expect(loaded.report).toEqual([]);
    const card = archive.cards.find((c: { id: string }) => c.id === cardId);
    expect(card).toBeDefined();
    expect(card.playTiming).toEqual({ mode: 'ability_only' });
    expect(card.playRequirements).toEqual([]);
    expect(card.cardFace.cost).toBeUndefined();
    expect(card.cardFace.basePower).toBeUndefined();
  });

  it('compiles all 8 ability_only cards into production pack and rejects normal attack staging in MatchSession', () => {
    const pack = loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() });
    const { library } = compileLoadedPlaytestPack(pack);
    const executable = compileExecutableCardPack(library);

    for (const { cardId } of abilityOnlyCards) {
      expect(executable.cards[cardId]?.playKind).toBe('ability_only');
      expect(executable.cards[cardId]?.destinationZone).toBe('field');
    }

    const session = createMatchSession({
      startingServantIds: ['achilles', 'billy', 'hokusai', 'ibaraki', 'ozymandias', 'suzuka', 'xiangyu'].map(s => `servant.${s}`),
      humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
      seed: 20261201,
    });
    const state = session.state;
    state.round = { roundNumber: 1, activePhase: 'action', prioritySeat: 1 };
    for (const p of state.players) p.mana = 12;

    for (const { cardId } of abilityOnlyCards) {
      const source = state.cards.find(c => c.definitionId === cardId)!;
      const actor = source.controllerPlayerId;
      state.turn = { activePlayerId: actor, currentTurnOrder: state.players.map(p => p.id) } as never;
      state.modeState = { actionTurns: { version: 1, round: 1, byPlayer: { [actor]: { movement: 'moved', regularPlay: 'pending' } } } };
      const stage = session.dispatchPlayerAction(actor, { type: 'stage_attack_card', cardInstanceId: source.instanceId });
      expect(stage.ok, `${cardId} should not stage as normal attack`).toBe(false);
    }
  });

  it('allows Billy S1 from the skill zone only when an actually played Billy skill can be closed', () => {
    const archive = JSON.parse(readFileSync('data/authoring/servants/servant.billy.json', 'utf8'));
    const s1 = archive.cards.find((c: { id: string }) => c.id === 'servant.billy.skill.sc-billy-1');
    const ability = s1.abilities.find((a: { id: string }) => a.id === 'servant.billy.skill.sc-billy-1.close-skills-and-activate-hidden-agility');
    expect(ability.activation.requiresSourceState).toBeUndefined();

    const pack = loadPlaytestContentPack('data/packs/fd-playtest-v1/pack.json', { workspaceRoot: process.cwd() });
    const executable = compileExecutableCardPack(compileLoadedPlaytestPack(pack).library);
    const session = createMatchSession({
      // Seed 20261201: exact successful main roster, independent of catalog admissions.
      startingMasterIds: ['master.kayneth','master.bazett','master.zouken','master.sion','master.ryuunosuke','master.caren','master.amakusa'],
      startingServantIds: ['servant.achilles','servant.billy','servant.ozymandias','servant.xiangyu','servant.suzuka','servant.hokusai','servant.ibaraki'],
      preserveRosterOrder: true, randomizeInitialSeats: false,
      humanPlayerIds: ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'],
      seed: 20261201,
    });
    const state = session.state;
    state.abilityRuntime!.pack = executable;
    state.modeState = {};
    state.abilityRuntime!.hostRequests = [];
    state.abilityRuntime!.responseWindows = [];
    delete state.abilityRuntime!.pendingDecision;
    const billyCard = state.cards.find(c => c.definitionId === 'servant.billy.skill.sc-billy-1')!;
    const pId = billyCard.controllerPlayerId;
    const player = state.players.find(p => p.id === pId)!;
    player.locationId = 'shinto';
    player.mana = 10;
    state.round = { roundNumber: 1, activePhase: 'battle', prioritySeat: player.seat };
    const agilityId = 'test-billy-agility-2';
    state.cards.push({
      instanceId: agilityId,
      definitionId: 'basic.agility.2',
      ownerPlayerId: pId,
      controllerPlayerId: pId,
      zone: 'attack_area',
      visibility: { scope: 'public' },
    });
    state.abilityRuntime!.cardState[agilityId] = { active: false, faceDown: true };

    const declaration = {
      type: 'activate_ability' as const, cardInstanceId: billyCard.instanceId,
      abilityId: 'servant.billy.skill.sc-billy-1.close-skills-and-activate-hidden-agility',
    };
    expect(getLegalActions(state,pId)).not.toContainEqual(expect.objectContaining(declaration));
    expect(dispatchAbilityCommand(state,pId,declaration).ok).toBe(false);
    expect(state.abilityRuntime!.pendingDecision).toBeUndefined();
    expect(state.abilityRuntime!.cardState[agilityId]).toMatchObject({active:false,faceDown:true});
    expect(player.mana).toBe(10);

    // Pay for a real face-up S2 play; S1 itself remains ability-only.
    const second = state.cards.find(c => c.definitionId==='servant.billy.skill.sc-billy-2' && c.controllerPlayerId===pId)!;
    const agility = state.cards.find(c => c.instanceId===agilityId)!;
    agility.zone='hand'; agility.visibility={scope:'owner_only',ownerPlayerId:pId};
    state.abilityRuntime!.cardState[agilityId]={active:false,faceDown:false,playedRound:0};
    state.eventPlacements=[];
    state.currentSituationModifiers=[];
    state.round.activePhase='action';
    initializeActionTurns(state);
    for (const command of [
      {type:'skip_normal_move' as const},
      {type:'stage_attack_card' as const,cardInstanceId:second.instanceId,faceDown:false},
      {type:'stage_attack_card' as const,cardInstanceId:agilityId,faceDown:true},
      {type:'confirm_staged_attack' as const},
    ]) {
      const result=dispatchAbilityCommand(state,pId,command);
      expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
    }
    expect(state.cards.find(c=>c.instanceId===second.instanceId)?.zone).toBe('attack_area');
    expect(state.cards.find(c=>c.instanceId===billyCard.instanceId)?.zone).toBe('skill');
    expect(state.abilityRuntime!.cardState[second.instanceId]).toMatchObject({active:true,faceDown:false});
    state.round.activePhase='battle';
    state.round.prioritySeat=player.seat;
    expect(getLegalActions(state,pId)).toContainEqual(expect.objectContaining(declaration));
    const res = dispatchAbilityCommand(state,pId,declaration);
    expect(res.ok, JSON.stringify(res.rejection)).toBe(true);
    const d1 = state.abilityRuntime!.pendingDecision!;
    expect(d1).toBeDefined();
    expect(dispatchAbilityCommand(state, pId, { type: 'choose_target', decisionId: d1.id, selectedIds: ['up_to_2_free'] }).ok).toBe(true);
    const d2 = state.abilityRuntime!.pendingDecision!;
    expect(d2).toBeDefined();
    expect(dispatchAbilityCommand(state, pId, { type: 'choose_target', decisionId: d2.id, selectedIds: [agilityId] }).ok).toBe(true);
    expect(state.abilityRuntime!.cardState[agilityId]?.active).toBe(true);
    expect(state.cards.find(c=>c.instanceId===second.instanceId)?.zone).toBe('skill');
    expect(state.abilityRuntime!.cardState[second.instanceId]?.active).toBe(false);
  });

  it('removes requiresSourceState:active from Barghest S1 homeland-bound passive while keeping wild-rule combat active requirement', () => {
    const archive = JSON.parse(readFileSync('data/authoring/servants/servant.barghest.json', 'utf8'));
    const s1 = archive.cards.find((c: { id: string }) => c.id === 'servant.barghest.skill.sc-barghest-1');
    const homeland = s1.abilities.find((a: { id: string }) => a.id === 'servant.barghest.skill.sc-barghest-1.homeland-bound');
    const wildRule = s1.abilities.find((a: { id: string }) => a.id === 'servant.barghest.skill.sc-barghest-1.wild-rule');
    expect(homeland.activation.requiresSourceState).toBeUndefined();
    expect(wildRule.activation.requiresSourceState).toBe('active');
  });
});
