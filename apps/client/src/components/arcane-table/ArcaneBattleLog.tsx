import type {
  ClientReplayCheckpoint,
  PlaytestClientFixture,
} from '../../state/playtest-fixture-loader';

export interface ArcaneBattleLogProps {
  logs: NonNullable<PlaytestClientFixture['logs']>;
  replay: ClientReplayCheckpoint[];
  outcome?: PlaytestClientFixture['outcome'];
  finalRanking: NonNullable<PlaytestClientFixture['finalRanking']>;
  playersById: ReadonlyMap<string, PlaytestClientFixture['players'][number]>;
  onRestoreReplay: (checkpointId: string) => void;
}

export function ArcaneBattleLog({
  logs,
  replay,
  outcome,
  finalRanking,
  playersById,
  onRestoreReplay,
}: ArcaneBattleLogProps) {
  return (
    <>
      {logs.length || replay.length ? (
        <section className='session-log' aria-label='日志与回放'>
          <header>
            <span>REPLAY</span>
            <strong>{replay[replay.length - 1]?.label ?? 'checkpoint'}</strong>
          </header>
          {logs.slice(-4).map((entry) => (
            <p key={entry.id}>
              <b>{entry.type}</b>
              {entry.message}
            </p>
          ))}
          <div className='session-log__checkpoints'>
            {replay.slice(-5).map((entry) => (
              <button
                type='button'
                key={entry.id}
                onClick={() => onRestoreReplay(entry.id)}
              >
                {entry.round}.{entry.revision} {entry.label}
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {outcome ? (
        <section className='outcome-banner' aria-label='正式对局结果'>
          <strong>
            {outcome.kind === 'winner' ? '圣杯战争胜者' : outcome.kind === 'co_winners' ? '共同获胜' : '圣杯溢出：全员失败'}
          </strong>
          {outcome.kind === 'winner' ? (
            <p>
              {playersById.get(outcome.winnerPlayerId)?.name ??
                outcome.winnerPlayerId}
            </p>
          ) : outcome.kind === 'co_winners' ? (
            <p>{outcome.winnerPlayerIds.map(id => playersById.get(id)?.name ?? id).join('、')}</p>
          ) : null}
          <p>
            {outcome.reason === 'iliya_heavens_cup' ? '天之杯：未淘汰玩家共同获胜' : outcome.reason === 'fou_shared_victory'
              ? '复活吧，我的爱人：羁绑的玩家共同获胜' : outcome.reason === 'highest_vp'
              ? '第11回合最高战果'
              : outcome.reason === 'alien_fantasy_tree'
                ? '空想树：异星神赢得争夺战'
                : outcome.reason === 'morgan_ideal'
                ? '摩根以「止境」移除第七张宝具牌'
                : outcome.reason === 'miyama_tiebreak'
                  ? '最高战果同分，由本回合深山町胜利破平'
                  : outcome.reason === 'no_eligible_player'
                    ? '没有符合条件的存活玩家'
                    : '最高战果同分，深山町未能唯一破平'}
          </p>
        </section>
      ) : null}

      {finalRanking.length ? (
        <section className='final-ranking' aria-label='最终排名'>
          <header>
            <span>RANKING</span>
            <strong>最终结算</strong>
          </header>
          {finalRanking.slice(0, 7).map((entry) => {
            const rankedPlayer = playersById.get(entry.playerId);
            return (
              <p key={entry.playerId}>
                <b>#{entry.rank}</b>
                <span>{rankedPlayer?.name ?? entry.playerId}</span>
                <small>
                  {entry.vp} 战果
                </small>
              </p>
            );
          })}
        </section>
      ) : null}
    </>
  );
}
