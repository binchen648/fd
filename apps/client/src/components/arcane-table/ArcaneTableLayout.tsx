import type { ReactNode } from 'react';

export interface ArcaneTableLayoutProps {
  workbenchFocused: boolean;
  workbenchCollapsed: boolean;
  hud: ReactNode;
  seats: ReactNode;
  battlefield: ReactNode;
  decisionDock: ReactNode;
  workbench: ReactNode;
  confirmDock?: ReactNode;
  overlays?: ReactNode;
}

/**
 * Full-viewport 4-track tabletop container that organizes HUD, 7-player seat rail,
 * central battlefield + right decision dock, and bottom player workbench.
 */
export function ArcaneTableLayout({
  workbenchFocused,
  workbenchCollapsed,
  hud,
  seats,
  battlefield,
  decisionDock,
  workbench,
  confirmDock,
  overlays,
}: ArcaneTableLayoutProps) {
  const tableClassName = [
    'match-table',
    workbenchFocused ? 'match-table--workbench-focused' : '',
    workbenchCollapsed ? 'match-table--workbench-collapsed' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <main className={tableClassName}>
      <div className='at-hud-track'>{hud}</div>
      <div className='at-seats-track'>{seats}</div>
      <div className='match-table__layout'>
        {battlefield}
        {decisionDock}
      </div>
      <div className={`at-workbench-track${confirmDock ? ' at-workbench-track--with-confirm' : ''}`}>
        {workbench}
        {confirmDock ?? null}
      </div>
      {overlays ?? null}
    </main>
  );
}
