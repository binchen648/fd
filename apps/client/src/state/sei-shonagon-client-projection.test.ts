import { describe, expect, it } from 'vitest';
import { createMatchSession } from '../../../../packages/rules/src/match-session';
import { advanceAbilityPhase, initializeActionTurns, getLegalActions } from '../../../../packages/rules/src/ability/interpreter';
import { refreshDerivedCardPlayForbids } from '../../../../packages/rules/src/ability/color-token';
import { SEI_INHERIT_ABILITY_TARGET, SEI_S1 } from '../../../../packages/rules/src/ability/sei-shonagon-abilities';
import { finishOpening, humans } from '../../../../packages/rules/tests/acceptance/seven-roster-test-helpers';
import { projectSevenAuthoringSessionFixture } from './seven-authoring-smoke-fixture';

describe('servant.sei-shonagon V3 client projection', () => {
  it('projects inherited basic phase_action on active Spring Trees into V3 availableActions and dispatches it cleanly', () => {
    const session = createMatchSession({
      seed: 20261331,
      preserveRosterOrder: true,
      randomizeInitialSeats: false,
      startingMasterIds: ['master.shinji', 'master.kiritsugu', 'master.kayneth', 'master.maiya', 'master.gatou', 'master.irisviel', 'master.waver'],
      startingServantIds: ['servant.sei-shonagon', 'servant.billy', 'servant.medusa', 'servant.tomoe', 'servant.gilles', 'servant.brynhildr', 'servant.astolfo'],
      humanPlayerIds: humans,
    });
    finishOpening(session);
    const s = session.state;
    const actor=s.players[0]!.id,seat=s.players[0]!.seat;
    s.abilityRuntime!.responseWindows=[];
    s.eventPlacements=[];s.currentSituationModifiers=[];delete s.currentSituationCardId;delete s.currentSituationColorToken;
    Object.assign((s as typeof s & {modeState:Record<string,unknown>}).modeState,{cardPlayForbids:[],closedLocations:[]});refreshDerivedCardPlayForbids(s);
    s.players[0]!.locationId='miyama_town';s.players[1]!.locationId='miyama_town';s.players[0]!.mana=12;
    advanceAbilityPhase(s,'action',1);s.round.prioritySeat=seat;s.round.startingSeat=seat;initializeActionTurns(s);
    const perform=(cmd:Parameters<typeof session.dispatchPlayerAction>[1])=>{
      const result=session.dispatchPlayerAction(actor,cmd);expect(result.ok,JSON.stringify(result.rejection)).toBe(true);
    };
    const pair=(source:string)=>{
      perform({type:'skip_normal_move'});perform({type:'stage_attack_card',cardInstanceId:source,faceDown:false});
      const supplement=getLegalActions(s,actor).find(a=>a.type==='stage_attack_card'&&a.faceDown);
      expect(supplement).toBeDefined();if(supplement?.type!=='stage_attack_card')throw new Error('Expected a staged attack');perform(supplement);perform({type:'confirm_staged_attack'});
    };
    const luck=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId==='basic.luck')!;
    expect(luck).toBeDefined();luck.zone='hand';luck.visibility={scope:'owner_only',ownerPlayerId:actor};
    pair(luck.instanceId);
    expect(s.abilityRuntime!.attackPlayFacts?.some(f=>f.instanceId===luck.instanceId&&f.playerId===actor&&!f.faceDown)).toBe(true);
    advanceAbilityPhase(s,'action',2);s.round.prioritySeat=seat;s.round.startingSeat=seat;initializeActionTurns(s);s.players[0]!.mana=12;
    const s1=s.cards.find(c=>c.ownerPlayerId===actor&&c.definitionId===SEI_S1)!;
    pair(s1.instanceId);
    const pending=s.abilityRuntime!.pendingDecision!;
    expect(pending.target.id).toBe(SEI_INHERIT_ABILITY_TARGET);
    const offered=session.projectToClientState(actor).interactionWindows.find(w=>w.id===pending.id);
    expect(offered?.title).toContain('尊酒重文');
    const luckLabel=offered?.candidates?.find(c=>c.id==='basic.luck::basic.luck.immune-to-defeat')?.label;
    expect(luckLabel).toContain('幸运');
    expect(luckLabel).not.toContain('::');
    expect(luckLabel).not.toContain('basic.luck');
    for(const viewer of [s.players[1]!.id,'spectator']){
      expect(session.projectToClientState(viewer).interactionWindows.some(w=>w.id===pending.id)).toBe(false);
    }
    perform({type:'choose_target',decisionId:pending.id,selectedIds:['basic.luck::basic.luck.immune-to-defeat']});
    advanceAbilityPhase(s,'battle',2);s.round.prioritySeat=seat;
    const fixture = projectSevenAuthoringSessionFixture(session, actor);
    const inheritedAction = fixture.availableActions.find(
      a => a.sourceCardInstanceId === s1.instanceId && a.abilityId === 'basic.luck.immune-to-defeat',
    );
    expect(inheritedAction).toBeDefined();
    expect(inheritedAction!.backendCommand).toEqual({
      type: 'activate_ability',
      cardInstanceId: s1.instanceId,
      abilityId: 'basic.luck.immune-to-defeat',
    });
    perform(inheritedAction!.backendCommand!);
    expect(s.abilityRuntime!.ongoingEffects.some(e=>e.sourceCardId===s1.instanceId&&e.ruleModifiers.some(m=>m.definition.rule==='immune_to_defeat'))).toBe(true);
  });
});
