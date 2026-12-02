import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export interface OverlayShellProps {
  ariaLabel: string;
  role?: 'dialog' | 'alertdialog';
  backdropClassName?: string;
  backdropTestId?: string;
  panelClassName?: string;
  closeOnBackdrop?: boolean;
  onClose: () => void;
  children: ReactNode;
}

const FOCUSABLE_SELECTOR = [
  'button:not([disabled])',
  '[href]',
  'input:not([disabled])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

/**
 * Accessible ceremonial modal portal with scroll lock, initial focus placement,
 * Tab focus trap, Escape dismissal, and trigger focus restoration on close.
 */
export function OverlayShell({
  ariaLabel,
  role = 'dialog',
  backdropClassName = 'at-modal-backdrop',
  backdropTestId,
  panelClassName = 'at-modal-panel',
  closeOnBackdrop = true,
  onClose,
  children,
}: OverlayShellProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const triggerElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const panel = panelRef.current;
    if (panel) {
      const firstFocusable = panel.querySelector<HTMLElement>(FOCUSABLE_SELECTOR);
      if (firstFocusable) {
        firstFocusable.focus();
      } else {
        panel.focus();
      }
    }

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onCloseRef.current();
        return;
      }

      if (event.key !== 'Tab' || !panelRef.current) return;
      const focusables = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)].filter(
        (element) => {
          if (element.hasAttribute('hidden') || element.getAttribute('aria-hidden') === 'true') {
            return false;
          }
          const style = window.getComputedStyle(element);
          return style.display !== 'none' && style.visibility !== 'hidden';
        },
      );
      if (focusables.length === 0) {
        event.preventDefault();
        panelRef.current.focus();
        return;
      }
      const first = focusables[0]!;
      const last = focusables[focusables.length - 1]!;
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
      if (triggerElement && triggerElement.isConnected && typeof triggerElement.focus === 'function') {
        triggerElement.focus();
      }
    };
  }, []);

  return createPortal(
    <div
      className={backdropClassName}
      data-testid={backdropTestId}
      onMouseDown={(event) => {
        if (closeOnBackdrop && event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        ref={panelRef}
        className={panelClassName}
        role={role}
        aria-modal='true'
        aria-label={ariaLabel}
        tabIndex={-1}
      >
        {children}
      </section>
    </div>,
    document.body,
  );
}
