import { useLayoutEffect, useState, type Dispatch, type SetStateAction } from 'react';
import type { MatchRoom, MatchRoomProjection } from '@fd/rules/match-room';

type Speed = 0 | 1 | 2;
type Frame = {
  revision: number;
  before: number;
  playerId?: string;
  action?: string;
  stopped?: boolean;
  error?: boolean;
};

const publicLabels: Record<string, string> = {
  deploy_player: '部署', normal_move: '移动', skip_normal_move: '留在原地',
  stage_attack_card: '准备出牌', confirm_staged_attack: '已提交出牌',
  play_card: '已提交出牌', pass_turn: '结束行动',
};

export function soloCue(frame: Frame | undefined, projection: MatchRoomProjection) {
  if (!frame) return;
  if (frame.error) return { label: 'AI 已暂停：当前操作无法继续' };
  if (frame.stopped) return;
  // The command alone may open a shared payment choice. Only a fresh public
  // play receipt proves that cards actually went through, even after a choice.
  const played = projection.match?.recentVisualEvents?.find(event =>
    event.seq > frame.before && event.kind === 'card_played' && event.actorPlayerId &&
    projection.seats.some(seat => seat.playerId === event.actorPlayerId && seat.controller === 'ai'));
  const actor = played?.actorPlayerId ?? frame.playerId;
  const label = played ? (frame.action === 'play_card' ? '打出卡牌' : '确认出牌') : publicLabels[frame.action ?? ''];
  if (!actor || !label) return;
  return { label: 'AI ' + actor.toUpperCase() + ' · ' + label, confirmed: played?.actorPlayerId };
}

// One painted state, then a dwell, then at most one command. Hidden tabs lose
// their timer; returning to the table starts the same full beat, never a burst.
export function scheduleSoloStep(delay: number, advance: () => void) {
  let frame = 0;
  let timer = 0;
  function cancel() {
    window.cancelAnimationFrame(frame);
    window.clearTimeout(timer);
  }
  function schedule() {
    cancel();
    if (document.hidden) return;
    frame = window.requestAnimationFrame(() => {
      frame = window.requestAnimationFrame(() => {
        timer = window.setTimeout(() => {
          if (document.hidden) return;
          document.removeEventListener('visibilitychange', schedule);
          advance();
        }, delay);
      });
    });
  }
  document.addEventListener('visibilitychange', schedule);
  schedule();
  return () => {
    cancel();
    document.removeEventListener('visibilitychange', schedule);
  };
}

export function useSoloPlayback(
  room: MatchRoom | null, projection: MatchRoomProjection, revision: number,
  setRevision: Dispatch<SetStateAction<number>>, speed: Speed,
) {
  const [last, setLast] = useState<Frame>();
  const frame = last?.revision === revision ? last : undefined;
  const cue = soloCue(frame, projection);
  // Fast mode can skip thinking time, not another player's committed play.
  const delay = cue?.confirmed ? [520, 1400, 800][speed]!
    : frame?.action === 'stage_attack_card' ? [60, 480, 240][speed]!
    : [0, 430, 215][speed]!;
  useLayoutEffect(() => {
    if (!room || room.status !== 'running' || frame?.stopped) return;
    return scheduleSoloStep(delay, () => {
      const before = projection.match?.latestVisualEventSeq ?? 0;
      const step = room.stepSoloAi(room.hostClientId);
      const refresh = step.acted || step.pauseReason === 'match_complete';
      setLast({
        revision: refresh ? revision + 1 : revision, before,
        playerId: step.playerId, action: step.actionType, stopped: !step.acted,
        error: step.pauseReason === 'backend_rejection' || step.pauseReason === 'no_legal_action' ||
          step.pauseReason === 'state_loop',
      });
      if (refresh) setRevision(v => v + 1);
    });
  }, [room, projection, revision, setRevision, delay, frame?.stopped]);
  return cue;
}
