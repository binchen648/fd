import type { ClientPhaseStep, PlaytestClientFixture } from '../../state/playtest-fixture-loader';

export type HudFilterTab = 'overview' | 'move' | 'play' | 'battle';

export interface RoundPhaseTrackProps {
  round: number;
  phase: string;
  phaseTrack: ClientPhaseStep[];
  currentPlayer?: PlaytestClientFixture['players'][number];
  usingNonPriorityView: boolean;
  hasNonPriorityView: boolean;
  activeTab: HudFilterTab;
  onSelectTab: (tab: HudFilterTab) => void;
  onToggleNonPriorityView: () => void;
}

const HUD_TABS: Array<{ id: HudFilterTab; label: string }> = [
  { id: 'overview', label: '总览' },
  { id: 'move', label: '移动' },
  { id: 'play', label: '出牌' },
  { id: 'battle', label: '战斗' },
];

export function RoundPhaseTrack({
  round,
  phase,
  phaseTrack,
  currentPlayer,
  usingNonPriorityView,
  hasNonPriorityView,
  activeTab,
  onSelectTab,
  onToggleNonPriorityView,
}: RoundPhaseTrackProps) {
  return (
    <>
      <header className='phase-rail ritual-compass'>
        <div className='phase-rail__round'>
          <span>ROUND</span>
          <strong>{String(round).padStart(2, '0')}</strong>
        </div>
        <div className='phase-rail__phase'>
          <small>当前阶段</small>
          <strong>{phase}</strong>
        </div>
        <div className='phase-rail__actor'>
          <small>行动者</small>
          <strong>
            {currentPlayer?.name ?? '—'} · {currentPlayer?.servantName ?? '—'}
          </strong>
        </div>
        <nav aria-label='演示状态'>
          <span className='view-mode-label'>
            {usingNonPriorityView ? '非优先视角' : '本人优先视角'}
          </span>
          {hasNonPriorityView ? (
            <button type='button' onClick={onToggleNonPriorityView}>
              {usingNonPriorityView ? '切换至本人优先视角' : '切换至非优先视角'}
            </button>
          ) : null}
          {HUD_TABS.map((tab) => (
            <button
              key={tab.id}
              type='button'
              className={activeTab === tab.id ? 'is-active' : undefined}
              onClick={() => onSelectTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </header>

      {phaseTrack.length ? (
        <section className='phase-track' aria-label='实战阶段流程'>
          {phaseTrack.map((step, index) => (
            <span
              key={step.id}
              className={`phase-track__step is-${step.status}`}
              data-step-index={index}
            >
              {step.label}
            </span>
          ))}
        </section>
      ) : null}
    </>
  );
}
