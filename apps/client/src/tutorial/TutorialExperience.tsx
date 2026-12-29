import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { MatchRoomProjection } from '@fd/rules/match-room';
import { V3SessionTable } from '../prototype/v3/V3SessionTable';
import { TutorialRoomSession } from './tutorial-room-session';
import { TutorialSpotlightOverlay } from './TutorialSpotlightOverlay';
import {
  TUTORIAL_HUMAN_PLAYER_ID,
  TUTORIAL_STRENGTH_DEF_IDS,
} from './tutorial-scenarios';
import {
  getTutorialStepDef,
  TUTORIAL_STORAGE_BANNER_DISMISSED_KEY,
  TUTORIAL_STORAGE_COMPLETED_KEY,
  type TutorialStepId,
} from './tutorial-steps';

export interface TutorialExperienceProps {
  readonly onExitToLobby: () => void;
}

function markTutorialStorage(completed: boolean): void {
  try {
    localStorage.setItem(TUTORIAL_STORAGE_BANNER_DISMISSED_KEY, '1');
    if (completed) localStorage.setItem(TUTORIAL_STORAGE_COMPLETED_KEY, '1');
  } catch {
    // Ignore restricted storage environments
  }
}

/**
 * Lazy-loaded top-level 2-act tutorial host wrapping the real V3SessionTable.
 * - Keeps V3SessionTable mounted across normal steps, rotations, and inspector toggles.
 * - Smoothly swaps session state during the Scene 1 -> Scene 2 intermission card.
 */
export const TutorialExperience: React.FC<TutorialExperienceProps> = ({ onExitToLobby }) => {
  const [stepId, setStepId] = useState<TutorialStepId>('1.1_welcome');
  const [guardrailHint, setGuardrailHint] = useState<string | null>(null);
  const [scene2Loading, setScene2Loading] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);
  const stepRef = useRef<TutorialStepId>(stepId);
  stepRef.current = stepId;

  const sessionRef = useRef<TutorialRoomSession | null>(null);
  const [projection, setProjection] = useState<MatchRoomProjection | null>(null);

  const syncAutoProgress = useCallback((nextProj: MatchRoomProjection) => {
    const match = nextProj.match;
    if (!match) return;
    const cur = stepRef.current;
    const p1 = match.view.players.find((p) => p.id === TUTORIAL_HUMAN_PLAYER_ID);

    if (cur === '1.3_outpost_deploy' && p1?.locationId === 'miyama_town' && match.phase === 'action') {
      setGuardrailHint(null);
      setStepId('1.4_action_play_strength');
      return;
    }

    if (cur === '1.4_action_play_strength') {
      const hasCommittedStrength = match.view.cards.some(
        (c) =>
          c.ownerPlayerId === TUTORIAL_HUMAN_PLAYER_ID &&
          c.definitionId !== undefined &&
          TUTORIAL_STRENGTH_DEF_IDS.has(c.definitionId) &&
          c.zone === 'attack_area',
      );
      if (hasCommittedStrength) {
        setGuardrailHint(null);
        setStepId('1.5_action_end_turn');
      }
      return;
    }

    if (cur === '2.4_climax_miyama_events_deploy' && p1?.locationId === 'miyama_town' && match.phase === 'action') {
      setGuardrailHint(null);
      setStepId('2.5_climax_play_excalibur');
    }
  }, []);

  useEffect(() => {
    const tutorialSession = new TutorialRoomSession({
      getStepId: () => stepRef.current,
      onGuardrailBlocked: (reasonZh) => setGuardrailHint(reasonZh),
      onScene1BattleSettled: () => {
        setGuardrailHint(null);
        setStepId('1.6_battle_power_and_vp');
      },
      onScene2Victory: () => {
        markTutorialStorage(true);
        setGuardrailHint(null);
        setStepId('2.6_victory_celebration');
      },
      onStateSync: (proj) => {
        setProjection(proj);
        syncAutoProgress(proj);
      },
    });
    sessionRef.current = tutorialSession;
    setProjection(tutorialSession.projection);
    void tutorialSession.connect();

    return () => {
      tutorialSession.destroy();
      if (sessionRef.current === tutorialSession) {
        sessionRef.current = null;
      }
    };
  }, [replayNonce, syncAutoProgress]);

  const handleManualNext = useCallback(async () => {
    setGuardrailHint(null);
    const session = sessionRef.current;
    if (!session) return;

    switch (stepRef.current) {
      case '1.1_welcome':
        setStepId('1.2_non_climax_situation');
        return;
      case '1.2_non_climax_situation':
        session.advancePreparationIfNeeded();
        setStepId('1.3_outpost_deploy');
        return;
      case '1.6_battle_power_and_vp':
        setStepId('intermission');
        return;
      case 'intermission':
        setScene2Loading(true);
        try {
          await session.enterScene2Climax();
          setStepId('2.1_climax_heavens_cup');
        } finally {
          setScene2Loading(false);
        }
        return;
      case '2.1_climax_heavens_cup':
        session.advancePreparationIfNeeded();
        setStepId('2.2_climax_workshop_limit');
        return;
      case '2.2_climax_workshop_limit':
        setStepId('2.3_climax_closed_locations');
        return;
      case '2.3_climax_closed_locations':
        setStepId('2.4_climax_miyama_events_deploy');
        return;
      default:
        return;
    }
  }, []);

  const handleSkipOrFinish = useCallback(() => {
    markTutorialStorage(stepRef.current === '2.6_victory_celebration');
    onExitToLobby();
  }, [onExitToLobby]);

  const handleReplay = useCallback(() => {
    setGuardrailHint(null);
    setStepId('1.1_welcome');
    setReplayNonce((n) => n + 1);
  }, []);

  const stepDef = getTutorialStepDef(stepId);
  const activeSession = sessionRef.current;

  return (
    <div
      className="fd-peri-play-host"
      data-tutorial-mode="true"
      style={{ position: 'relative', width: '100%', height: '100%' }}
    >
      {projection && activeSession && (
        <V3SessionTable
          roomSession={activeSession}
          sessionProjection={projection}
          freshDeal={false}
          sandboxMode={false}
          onBackToLobby={handleSkipOrFinish}
        />
      )}
      <TutorialSpotlightOverlay
        step={stepDef}
        guardrailHint={guardrailHint}
        scene2Loading={scene2Loading}
        onManualNext={() => void handleManualNext()}
        onResetStepView={() => setGuardrailHint(null)}
        onSkipTutorial={handleSkipOrFinish}
        onReplayTutorial={handleReplay}
      />
    </div>
  );
};

export default TutorialExperience;
