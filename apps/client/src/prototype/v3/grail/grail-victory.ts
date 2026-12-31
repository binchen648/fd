/**
 * Grail victory ceremony — pure, observational resolver.
 *
 * Reads ONLY authoritative end-of-match data (`outcome` + `finalRanking`) and the
 * already-public seat roster. It never infers a winner from VP, so a Morgan /
 * Excalibur / co-winner / grail-overflow ending is shown exactly as the Runtime
 * decided it.
 */

export type GrailOutcomeKind = 'winner' | 'co_winners' | 'grail_overflow';

/** Loose view of the Runtime outcome union (Standard | Morgan | Iliya/Fou co-winners). */
export interface GrailOutcomeLike {
  kind: string;
  reason?: string;
  round?: number;
  winnerPlayerId?: string;
  winnerPlayerIds?: readonly string[];
  tiedTopPlayerIds?: readonly string[];
}

export interface GrailRankingEntry {
  playerId: string;
  seat: number;
  vp: number;
  rank: number;
}

export interface GrailSeatInfo {
  id: string;
  masterName: string;
  servantName?: string;
  servantRevealed?: boolean;
  masterImageUrl?: string;
  servantImageUrl?: string;
  isSelf: boolean;
  /** Display label (nickname / "你" / seat label). */
  name: string;
}

export interface GrailStanding {
  playerId: string;
  seat: number;
  vp: number;
  rank: number;
  isWinner: boolean;
  isSelf: boolean;
  label: string;
  masterName: string;
}

export interface GrailWinner {
  playerId: string;
  label: string;
  masterName: string;
  /** Only present once the Servant identity is public (true name is never leaked). */
  servantName?: string;
  imageUrl?: string;
  vp?: number;
  isSelf: boolean;
}

export interface GrailCeremony {
  kind: GrailOutcomeKind;
  round: number;
  winners: GrailWinner[];
  tiedTopLabels: string[];
  /** Headline, e.g. "圣杯归属 · 丹·布拉克莫尔 捧杯". */
  headlineZh: string;
  /** Short reason chip, e.g. "第 11 回合 · 战果最高". */
  reasonZh: string;
  viewerWon: boolean;
  standings: GrailStanding[];
}

const REASON_LABELS: Record<string, string> = {
  highest_vp: '战果最高',
  miyama_tiebreak: '深山町裁定胜出',
  morgan_ideal: '摩根 · 理想乡达成',
  saber_excalibur: '誓约胜利之剑 · 终局胜出',
  lionking_rhongomyniad: '闪耀于终焉之枪 · 不可阻止胜利',
  alien_fantasy_tree: '空想树 · 异星神战场获胜',
  iliya_heavens_cup: '伊莉雅 · 天之杯共同胜利',
  fou_shared_victory: '福 · 共享胜利',
  unresolved_tie: '顶端平局无法裁定',
  no_eligible_player: '无人具备捧杯资格',
};

function readWinnerIds(outcome: GrailOutcomeLike): string[] {
  if (outcome.kind === 'winner' && typeof outcome.winnerPlayerId === 'string') return [outcome.winnerPlayerId];
  if (outcome.kind === 'co_winners' && Array.isArray(outcome.winnerPlayerIds)) {
    return [...new Set(outcome.winnerPlayerIds.filter((id): id is string => typeof id === 'string'))];
  }
  return [];
}

export function resolveGrailCeremony(input: {
  outcome: GrailOutcomeLike | undefined | null;
  finalRanking?: readonly GrailRankingEntry[];
  seats: readonly GrailSeatInfo[];
  viewerId?: string;
}): GrailCeremony | null {
  const { outcome, seats, viewerId } = input;
  if (!outcome || (outcome.kind !== 'winner' && outcome.kind !== 'co_winners' && outcome.kind !== 'grail_overflow')) {
    return null;
  }
  const seatById = new Map(seats.map((seat) => [seat.id, seat] as const));
  const ranking = [...(input.finalRanking ?? [])].sort((a, b) => a.rank - b.rank || b.vp - a.vp || a.seat - b.seat);
  const vpById = new Map(ranking.map((entry) => [entry.playerId, entry.vp] as const));
  const winnerIds = readWinnerIds(outcome);
  const winnerSet = new Set(winnerIds);
  const kind = outcome.kind as GrailOutcomeKind;

  const labelOf = (id: string) => seatById.get(id)?.name ?? id;
  const winners: GrailWinner[] = winnerIds.map((id) => {
    const seat = seatById.get(id);
    const showServant = seat?.servantRevealed === true && seat.servantName;
    const vp = vpById.get(id);
    return {
      playerId: id,
      label: labelOf(id),
      masterName: seat?.masterName ?? id,
      ...(showServant ? { servantName: seat!.servantName } : {}),
      ...((showServant && seat?.servantImageUrl) || seat?.masterImageUrl
        ? { imageUrl: (showServant && seat?.servantImageUrl) || seat?.masterImageUrl }
        : {}),
      ...(vp !== undefined ? { vp } : {}),
      isSelf: seat?.isSelf === true || id === viewerId,
    };
  });

  const round = typeof outcome.round === 'number' ? outcome.round : 11;
  const reasonKey = outcome.reason ?? '';
  const reasonText = REASON_LABELS[reasonKey] ?? (kind === 'grail_overflow' ? '圣杯溢出' : '终局裁定');
  const tiedTopLabels = (outcome.tiedTopPlayerIds ?? []).map(labelOf);

  let headlineZh: string;
  if (kind === 'grail_overflow') headlineZh = '圣杯溢出 · 无人捧杯';
  else if (winners.length === 1) headlineZh = `圣杯归属 · ${winners[0]!.label} 捧杯`;
  else headlineZh = `圣杯共鸣 · ${winners.map((w) => w.label).join('、')} 共同捧杯`;

  const standings: GrailStanding[] = ranking.map((entry) => {
    const seat = seatById.get(entry.playerId);
    return {
      playerId: entry.playerId,
      seat: entry.seat,
      vp: entry.vp,
      rank: entry.rank,
      isWinner: winnerSet.has(entry.playerId),
      isSelf: seat?.isSelf === true || entry.playerId === viewerId,
      label: labelOf(entry.playerId),
      masterName: seat?.masterName ?? entry.playerId,
    };
  });

  return {
    kind,
    round,
    winners,
    tiedTopLabels,
    headlineZh,
    reasonZh: `第 ${round} 回合 · ${reasonText}`,
    viewerWon: winners.some((w) => w.isSelf),
    standings,
  };
}
