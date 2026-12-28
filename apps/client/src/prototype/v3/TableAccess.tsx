import { useLayoutEffect, useRef, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useMobileViewport } from '../../components/MobileLandscapeShell';

const motionQuery = '(prefers-reduced-motion: reduce)';
const systemReduced = () => Boolean(window.matchMedia?.(motionQuery).matches);
function subscribeMotion(notify: () => void) {
  const query = window.matchMedia?.(motionQuery);
  query?.addEventListener?.('change', notify);
  return () => query?.removeEventListener?.('change', notify);
}
export function useSystemReducedMotion() {
  return useSyncExternalStore(subscribeMotion, systemReduced, () => false);
}

export function scrollBehaviorFor(el: HTMLElement): ScrollBehavior {
  return el.closest('[data-motion="off"]') || systemReduced() ? 'instant' : 'smooth';
}

// Only select a sibling tab. The collapse button in the same strip is not a tab.
export function tabKey(event: KeyboardEvent<HTMLElement>) {
  const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button[role="tab"]:enabled'));
  const index = tabs.findIndex(tab => tab === event.target);
  if (index < 0) return;
  let next: number;
  switch (event.key) {
    case 'ArrowRight': next = (index + 1) % tabs.length; break;
    case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break;
    case 'Home': next = 0; break;
    case 'End': next = tabs.length - 1; break;
    default: return;
  }
  event.preventDefault();
  tabs[next]?.focus();
  tabs[next]?.click();
}

// Neither cursor movement nor dismissing an action menu may submit a command.
export function menuKey(event: KeyboardEvent<HTMLElement>, close: () => void) {
  if (event.key === 'Tab') {
    // Continue the native tab order at the trigger, not at the end of the body portal.
    close();
    return;
  }
  if (event.key === 'Escape') {
    event.stopPropagation();
    event.preventDefault();
    close();
    return;
  }
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>(
    'button[role^="menuitem"]:enabled',
  ));
  if (!items.length) return;
  const index = items.findIndex(item => item === event.target);
  let next: number;
  switch (event.key) {
    case 'ArrowDown': next = (index + 1) % items.length; break;
    case 'ArrowUp': next = index <= 0 ? items.length - 1 : index - 1; break;
    case 'Home': next = 0; break;
    case 'End': next = items.length - 1; break;
    default: return;
  }
  event.preventDefault();
  items[next]?.focus();
}

// Keep the keyboard inside the active sheet. Only wrap at the edges: native
// PageDown/End scrolling and Tab between controls must continue to work.
export function TableDialog({ label, close, children }: {
  label: string; close: () => void; children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const { isMobileViewport, overlayRoot } = useMobileViewport();
  useLayoutEffect(() => {
    const trigger = document.activeElement;
    // A transient launcher may disappear. On StrictMode effect replay the focused
    // close button then belongs to this dialog, not to an underlying sheet.
    const previous = trigger?.closest<HTMLElement>('.v3-inspector-backdrop');
    const parent = previous !== ref.current ? previous : null;
    if (parent) parent.inert = true;
    ref.current?.querySelector<HTMLElement>('.v3-inspector-card__close')?.focus({ preventScroll: true });
    return () => {
      if (parent) parent.inert = false;
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  const dialogNode = (
    <div className="v3-inspector-backdrop" ref={ref} role="dialog" aria-modal="true"
      aria-label={label} onClick={close} onKeyDown={event => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          event.preventDefault();
          close();
        } else if (event.key === 'Tab') {
          const controls = event.currentTarget.querySelectorAll<HTMLElement>(
            'button:enabled, a[href], select:enabled, input:enabled, summary, [tabindex="0"]:not(:disabled)',
          );
          const first = controls[0], last = controls[controls.length - 1];
          if (event.target === (event.shiftKey ? first : last)) {
            event.preventDefault();
            (event.shiftKey ? last : first)?.focus();
          }
        }
      }}>
      {children}
    </div>
  );
  return isMobileViewport && overlayRoot ? createPortal(dialogNode, overlayRoot) : dialogNode;
}
