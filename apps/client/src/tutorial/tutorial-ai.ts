import type { AiDecisionInput, AiDecisionResult, AiPolicy } from '@fd/rules/ai';
import type { AbilityCommand } from '@fd/rules/ability-client';

export type TutorialAiMode = 'scene1' | 'scene2' | 'fast_forward';

export interface TutorialAiOptions {
  readonly mode: TutorialAiMode;
  readonly humanPlayerId?: string;
}

/**
 * Pure, rule-faithful gentle AI policy for the local offline tutorial.
 * - Never mutates state or bypasses legalActions.
 * - Never steals Miyama Town's +3 terrain seat before the human deploys.
 * - Never burns command spells or complex optional responses during tutorial beats.
 */
export function createTutorialAiPolicy(options: TutorialAiOptions): AiPolicy {
  const humanId = options.humanPlayerId ?? 'p1';
  const { mode } = options;

  return {
    decide(input: AiDecisionInput): AiDecisionResult {
      const actions = input.view.legalActions;
      if (!actions.length) {
        return { command: { type: 'pass_turn' }, reasonCode: 'tutorial_no_actions' };
      }

      // 1. Always decline optional response windows so AI doesn't interrupt tutorial flow;
      //    if a response window is mandatory (no decline_this_window), resolve it cleanly.
      const decline = actions.find((a) => a.type === 'decline_this_window');
      if (decline) {
        return { command: decline, reasonCode: 'tutorial_decline_response' };
      }
      const mandatoryResponse = actions.find((a) => a.type === 'resolve_response');
      if (mandatoryResponse) {
        return { command: mandatoryResponse, reasonCode: 'tutorial_mandatory_response' };
      }

      // 2. Pending target/option decision: choose minimal valid selection (prefer empty if min === 0)
      const chooseAction = actions.find((a) => a.type === 'choose_target');
      if (chooseAction) {
        const pending = input.view.pendingDecision;
        if (pending) {
          const selectedIds = pending.min === 0 ? [] : pending.candidates.slice(0, pending.min);
          const cmd: AbilityCommand = {
            type: 'choose_target',
            decisionId: pending.id,
            selectedIds,
          };
          return { command: cmd, reasonCode: 'tutorial_minimal_choice' };
        }
        return {
          command: { type: 'choose_target', decisionId: chooseAction.decisionId, selectedIds: [] },
          reasonCode: 'tutorial_default_choice',
        };
      }

      // 3. Outpost deployment: keep Miyama Town's +3 seat free for the human;
      //    in scene2 before R11, fast-forward away from human so human survives cleanly into R11;
      //    in scene2 at R11 (Heavens Cup), deploy to Miyama Town after human so human has an opponent to defeat.
      const effectiveMode: TutorialAiMode =
        mode === 'scene2' && input.matchView.round < 11 ? 'fast_forward' : mode;
      const deployActions = actions.filter(
        (a): a is Extract<AbilityCommand, { type: 'deploy_player' }> => a.type === 'deploy_player',
      );
      if (deployActions.length > 0) {
        const players = input.view.players ?? [];
        const humanDeployed = players.some(
          (p) => p.id === humanId && Boolean(p.locationId),
        );
        const preferredOrder: readonly string[] =
          effectiveMode === 'scene2'
            ? humanDeployed
              ? ['miyama_town', 'magic_workshop']
              : ['magic_workshop', 'miyama_town']
            : effectiveMode === 'fast_forward'
              ? ['magic_workshop', 'shinto', 'recon', 'miyama_town']
              : ['shinto', 'magic_workshop', 'recon', 'miyama_town'];

        // In scene1, let one AI join Miyama Town AFTER human so the player fights a real battle!
        if (effectiveMode === 'scene1' && humanDeployed) {
          const miyamaCount = players.filter(
            (p) => p.locationId === 'miyama_town',
          ).length;
          if (miyamaCount === 1) {
            const miyamaDeploy = deployActions.find((a) => a.locationId === 'miyama_town');
            if (miyamaDeploy) {
              return { command: miyamaDeploy, reasonCode: 'tutorial_scene1_sparring_partner' };
            }
          }
        }

        for (const locId of preferredOrder) {
          const match = deployActions.find((a) => a.locationId === locId);
          if (match) {
            return { command: match, reasonCode: `tutorial_deploy_${locId}` };
          }
        }
        return { command: deployActions[0]!, reasonCode: 'tutorial_deploy_fallback' };
      }

      // 4. Skip normal movement in tutorial so board positions stay readable
      const skipMove = actions.find((a) => a.type === 'skip_normal_move');
      if (skipMove) {
        return { command: skipMove, reasonCode: 'tutorial_skip_move' };
      }

      // 5. Commit staged attack if any is pending
      const confirmStaged = actions.find((a) => a.type === 'confirm_staged_attack');
      if (confirmStaged) {
        return { command: confirmStaged, reasonCode: 'tutorial_confirm_staged' };
      }

      // 6. Complete mandatory regular attack batch in action phase with a 0-mana face-down card
      //    (falling back to any non-additional stage_attack_card if face-down isn't offered).
      const stageActions = actions.filter(
        (a): a is Extract<AbilityCommand, { type: 'stage_attack_card' }> =>
          a.type === 'stage_attack_card',
      );
      const regularFaceDownStage =
        stageActions.find((a) => a.faceDown === true) ?? stageActions[0];
      if (regularFaceDownStage && input.matchView.phase === 'action') {
        return { command: regularFaceDownStage, reasonCode: 'tutorial_gentle_facedown_attack' };
      }

      // 7. Pass turn cleanly when no mandatory window/action remains
      return { command: { type: 'pass_turn' }, reasonCode: 'tutorial_pass_turn' };
    },
  };
}
