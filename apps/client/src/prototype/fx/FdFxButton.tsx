import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { scheduleFx } from './fx-runtime';
import './fx-button.css';

export type FxButtonVariant = 'normal' | 'primary' | 'danger' | 'skill' | 'command-spell';
export type FxButtonStatus = 'idle' | 'pending' | 'success' | 'rejected';

export interface FdFxButtonProps {
  variant?: FxButtonVariant;
  status?: FxButtonStatus;
  disabled?: boolean;
  /** Short text shown under the label for success / rejected feedback. */
  feedback?: string;
  children: ReactNode;
  onClick?: () => void;
  ariaLabel?: string;
}

/**
 * Visual state only. Business clicks are passed straight to React's onClick;
 * pending / success / rejected come from the caller (i.e. the authoritative result).
 */
export function FdFxButton({
  variant = 'normal',
  status = 'idle',
  disabled = false,
  feedback,
  children,
  onClick,
  ariaLabel,
}: FdFxButtonProps) {
  const [keyPressed, setKeyPressed] = useState(false);
  const pending = status === 'pending';
  const blocked = disabled || pending;

  return (
    <button
      type="button"
      className={`fdfx-btn is-${variant} is-status-${status} ${keyPressed ? 'is-pressed' : ''}`}
      data-status={status}
      disabled={disabled}
      aria-disabled={blocked}
      aria-busy={pending || undefined}
      aria-label={ariaLabel}
      onClick={() => {
        if (blocked) return;
        onClick?.();
      }}
      onKeyDown={(e) => {
        if (!blocked && (e.key === ' ' || e.key === 'Enter')) setKeyPressed(true);
      }}
      onKeyUp={() => setKeyPressed(false)}
      onBlur={() => setKeyPressed(false)}
    >
      <span className="fdfx-btn__edge" aria-hidden="true" />
      <span className="fdfx-btn__content">
        {variant === 'command-spell' && <CommandSpellGlyph />}
        {variant === 'skill' && <SkillGlyph />}
        <span className="fdfx-btn__label">{children}</span>
        {pending && <span className="fdfx-btn__spinner" aria-hidden="true" />}
      </span>
      <span className="fdfx-btn__status" role="status" aria-live="polite">
        {status === 'pending' ? '处理中…' : status === 'success' ? (feedback ?? '已确认') : status === 'rejected' ? (feedback ?? '被拒绝') : ''}
      </span>
    </button>
  );
}

/**
 * Helper for the recommended flow: click → pending → await authoritative
 * result → success / rejected feedback → back to idle. Timers are released on unmount.
 */
export function useFxButtonStatus(feedbackMs = 900) {
  const [status, setStatus] = useState<FxButtonStatus>('idle');
  const [feedback, setFeedback] = useState<string | undefined>(undefined);
  const cancelRef = useRef<(() => void) | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      cancelRef.current?.();
    };
  }, []);

  const run = useCallback(
    async (submit: () => Promise<{ ok: true; message?: string } | { ok: false; reason: string }>) => {
      cancelRef.current?.();
      setStatus('pending');
      setFeedback(undefined);
      const result = await submit();
      if (!aliveRef.current) return result;
      setStatus(result.ok ? 'success' : 'rejected');
      setFeedback(result.ok ? result.message : result.reason);
      cancelRef.current = scheduleFx(() => {
        setStatus('idle');
        setFeedback(undefined);
      }, feedbackMs);
      return result;
    },
    [feedbackMs],
  );

  const reset = useCallback(() => {
    cancelRef.current?.();
    setStatus('idle');
    setFeedback(undefined);
  }, []);

  return { status, feedback, run, reset, setStatus };
}

function CommandSpellGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" className="fdfx-btn__glyph">
      <path d="M8 1 C10 4 13 5 15 8 C12 8 10 10 8 15 C6 10 4 8 1 8 C3 5 6 4 8 1 Z" fill="currentColor" />
    </svg>
  );
}

function SkillGlyph() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" className="fdfx-btn__glyph">
      <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2 1.6" />
      <polygon points="8,3.5 12,10.5 4,10.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
    </svg>
  );
}
