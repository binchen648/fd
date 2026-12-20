import { resolveEntityImageUrl } from '../../../state/fd-asset-registry';
import { useMemo, useState } from 'react';
import { resolveGrailCeremony, type GrailSeatInfo } from './grail-victory';
import { V3GrailReplayButton, V3GrailVictoryOverlay } from './V3GrailVictoryOverlay';

const SEATS: GrailSeatInfo[] = [
  { id: 'p1', servantImageUrl: resolveEntityImageUrl('servant', 'servant.nero'), name: '你', masterName: '丹·布拉克莫尔', servantName: '尼禄·克劳狄乌斯', servantRevealed: true, isSelf: true },
  { id: 'p2', servantImageUrl: resolveEntityImageUrl('servant', 'servant.iskandar'), name: '韦伯·维尔维特', masterName: '韦伯·维尔维特', servantName: '征服王', servantRevealed: true, isSelf: false },
  { id: 'p3', name: '爱丽丝', masterName: '爱丽丝菲尔', servantRevealed: false, isSelf: false },
  { id: 'p4', name: '芙芙', masterName: '芙芙', servantRevealed: false, isSelf: false },
  { id: 'p5', name: '考列斯', masterName: '考列斯·千界树', servantRevealed: false, isSelf: false },
  { id: 'p6', name: '紫苑', masterName: '紫苑·艾尔特纳姆', servantRevealed: false, isSelf: false },
  { id: 'p7', name: '赛蕾妮可', masterName: '赛蕾妮可·艾斯科', servantRevealed: false, isSelf: false },
];
const VP: Record<string, number> = { p1: 41, p2: 31, p3: 25, p4: 12, p5: 9, p6: 4, p7: 3 };

type Scenario = 'self' | 'other' | 'co' | 'overflow' | 'all';

function buildCeremony(scenario: Scenario) {
  const ranking = SEATS.map((s, i) => ({ playerId: s.id, seat: i + 1, vp: VP[s.id]!, rank: i + 1 }));
  if (scenario === 'other' || scenario === 'overflow') {
    ranking[1]!.vp = ranking[0]!.vp;
    ranking[1]!.rank = 1;
  }
  if (scenario === 'all') {
    return resolveGrailCeremony({
      outcome: { kind: 'co_winners', round: 11, winnerPlayerIds: SEATS.map(s => s.id), reason: 'iliya_heavens_cup' },
      finalRanking: ranking.map(entry => ({ ...entry, rank: 1 })), seats: SEATS, viewerId: 'p1',
    });
  }
  const outcome =
    scenario === 'self'
      ? { kind: 'winner', round: 11, winnerPlayerId: 'p1', tiedTopPlayerIds: [], reason: 'highest_vp' }
      : scenario === 'other'
        ? { kind: 'winner', round: 11, winnerPlayerId: 'p2', tiedTopPlayerIds: ['p1'], reason: 'miyama_tiebreak' }
        : scenario === 'co'
          ? { kind: 'co_winners', round: 11, winnerPlayerIds: ['p1', 'p2'], reason: 'fou_shared_victory' }
          : { kind: 'grail_overflow', round: 11, tiedTopPlayerIds: ['p1', 'p2'], reason: 'unresolved_tie' };
  return resolveGrailCeremony({ outcome, finalRanking: ranking, seats: SEATS, viewerId: 'p1' });
}

/** Browser test — preview the final-battle Holy Grail ceremony with sample data. */
export function GrailVictoryShowcase() {
  const [scenario, setScenario] = useState<Scenario>('self');
  const [open, setOpen] = useState(true);
  const [nonce, setNonce] = useState(0);
  const ceremony = useMemo(() => buildCeremony(scenario), [scenario]);
  const pick = (next: Scenario) => {
    setScenario(next);
    setOpen(true);
    setNonce((n) => n + 1);
  };
  return (
    <div style={{ minHeight: '100vh', background: '#0b0f1a', color: '#e8e4d4', padding: 20 }}>
      <h1 style={{ fontSize: 18 }}>圣杯捧杯动画预览</h1>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" onClick={() => pick('self')}>我捧杯</button>
        <button type="button" onClick={() => pick('other')}>他人捧杯（深山町裁定）</button>
        <button type="button" onClick={() => pick('co')}>共同捧杯</button>
        <button type="button" onClick={() => pick('all')}>七人共同捧杯</button>
        <button type="button" onClick={() => pick('overflow')}>圣杯溢出</button>
      </div>
      {ceremony && open && <V3GrailVictoryOverlay key={nonce} ceremony={ceremony} onClose={() => setOpen(false)} />}
      {ceremony && !open && <V3GrailReplayButton ceremony={ceremony} onOpen={() => setOpen(true)} />}
    </div>
  );
}
