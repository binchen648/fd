import { useLayoutEffect, useState, type RefObject } from 'react';
import type { ProjectedVisualEvent } from '@fd/rules/match-session';
import { isTerminal } from './table-visual-stream';

export const FEEDBACK_MS = 1000;
type Tab = 'abilities' | 'log';

// Only consider the newly consumed, viewer-projected part of the stream.
// A dispatch acknowledgement, animation, activation or pass isn't an effect.
export function isConsoleFeedback(event: ProjectedVisualEvent): boolean {
  if (isTerminal(event)) return event.resolutionStatus === 'resolved' || event.resolutionStatus === 'negated';
  switch (event.kind) {
    case 'resource_delta':
    case 'vp_source_label':
      return Boolean(event.delta);
    case 'skill_effect_feedback':
    case 'master_ascension_used':
    case 'immunity_shield':
    case 'effect_defeat_timing':
    case 'temporary_remove_started':
    case 'temporary_remove_returned':
    case 'card_zone_transition':
    case 'cards_drawn':
    case 'residue_anchored':
    case 'true_name_revealed':
    case 'events_unsealed':
    case 'moon_cell_changed':
    case 'command_spell_used':
      return true;
    default:
      return false;
  }
}

// The user's resting tab is separate from the temporary execution tab. In
// particular a second window must never save the first window as its return tab.
// Feedback does not own focus, the tab, or the availability of any action.
export function useOperationPanel(
  scope: string, windowKey: string | undefined, feedback: boolean, panel: RefObject<HTMLElement>,
) {
  const [resting, setResting] = useState<Tab>();
  const [logDuring, setLogDuring] = useState<string>();
  const executing = windowKey !== undefined;
  const rightCollapsed = !executing && !resting;
  const rightTab = executing ? (logDuring === windowKey ? 'log' : 'abilities') : resting ?? 'abilities';
  const state = executing ? 'S2' : feedback ? 'S3' : resting ? 'S1' : 'S0';

  useLayoutEffect(() => { setResting(undefined); }, [scope]);
  useLayoutEffect(() => {
    setLogDuring(undefined);
    if (windowKey === undefined) return;
    const body = panel.current?.querySelector<HTMLElement>('.v3-right-tab-body');
    if (body) {
      body.scrollTop = 0;
      body.focus({ preventScroll: true });
    }
  }, [scope, windowKey, panel]);

  function setRightTab(tab: Tab) {
    if (executing) setLogDuring(tab === 'log' ? windowKey : undefined);
    else setResting(tab);
  }
  function setRightCollapsed(collapse: boolean) {
    if (!executing) setResting(collapse ? undefined : rightTab);
  }
  return { state, executing, rightCollapsed, docked: !!resting, rightTab, setRightTab, setRightCollapsed };
}
