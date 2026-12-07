import { FdImage } from '../../components/FdImage';
import {
  forwardRef,
  useCallback,
  useEffect,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import {
  canTrigger,
  computeGlow,
  effectiveFace,
  isFaceTransition,
  nextPhase,
  phaseDuration,
  reducedStartPhase,
  type FxFace,
  type FxFaceTransition,
  type FxGlowTuning,
  type FxGuardResult,
  type FxInputs,
  type FxPhase,
  type FxStaged,
  type FxTrigger,
} from './card-fx-state';
import { registerFxInstance, scheduleFx, usePrefersReducedMotion } from './fx-runtime';
import './fx-card.css';

/** Only data the current viewer is allowed to see. Pass `null` for hidden cards. */
export interface FxCardFront {
  name: string;
  typeLabel: string;
  cost?: number;
  power?: number;
  artUrl?: string;
  text: string;
}

export interface FdFxCardProps {
  front: FxCardFront | null;
  face?: FxFace;
  staged?: FxStaged;
  selected?: boolean;
  disabled?: boolean;
  disabledReason?: string;
  skillReady?: boolean;
  resolving?: boolean;
  /** Force the hover look (e.g. playground / keyboard focus driven by parent). */
  forceHover?: boolean;
  /** How a change of the `face` prop is animated. */
  faceTransition?: FxFaceTransition;
  glowTuning?: FxGlowTuning;
  /** Global animation switch; combined with prefers-reduced-motion. */
  motion?: boolean;
  width?: number;
  className?: string;
  onClick?: () => void;
  onPhaseChange?: (phase: FxPhase) => void;
  onTriggerBlocked?: (trigger: FxTrigger, reason: string) => void;
}

export interface FdFxCardHandle {
  /** Play the activation演出. Call ONLY after Runtime accepted the command. */
  activate: () => FxGuardResult;
  /** Short impact pulse only. */
  impact: () => FxGuardResult;
  /** Server rejection feedback. Never plays success visuals. */
  reject: (reason?: string) => FxGuardResult;
  getPhase: () => FxPhase;
}

const SPARK_COUNT = 8;
const ACTIVATION_PHASES: FxPhase[] = ['charge', 'activation', 'impact', 'settle'];

export const FdFxCard = forwardRef<FdFxCardHandle, FdFxCardProps>(function FdFxCard(props, ref) {
  const {
    front,
    face = 'front',
    staged = 'none',
    selected = false,
    disabled = false,
    disabledReason,
    skillReady = false,
    resolving = false,
    forceHover,
    faceTransition = 'flip',
    glowTuning,
    motion = true,
    width = 200,
    className,
    onClick,
    onPhaseChange,
    onTriggerBlocked,
  } = props;

  const prefersReduced = usePrefersReducedMotion();
  const reduced = !motion || prefersReduced;

  const canShowFront = front !== null;
  const target = effectiveFace({ face, staged, canShowFront });

  const [phase, setPhaseState] = useState<FxPhase>('idle');
  const [shownFace, setShownFace] = useState<FxFace>(target);
  const [hoverInternal, setHoverInternal] = useState(false);
  const [rejectReason, setRejectReason] = useState<string | null>(null);

  const phaseRef = useRef<FxPhase>('idle');
  const shownFaceRef = useRef<FxFace>(target);
  const targetRef = useRef<FxFace>(target);
  const pendingRejectRef = useRef<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  targetRef.current = target;
  shownFaceRef.current = shownFace;

  const setPhase = useCallback((p: FxPhase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);

  useEffect(() => registerFxInstance(), []);

  useEffect(() => {
    onPhaseChange?.(phase);
  }, [phase]); // intentionally only on phase change

  // Hidden data must disappear immediately, never animate out.
  useEffect(() => {
    if (!canShowFront && shownFace === 'front') setShownFace('back');
  }, [canShowFront, shownFace]);

  // Phase chain. Each step owns exactly one timer, released on unmount / change.
  useEffect(() => {
    if (phase === 'idle') return undefined;
    return scheduleFx(() => {
      const next = nextPhase(phase);
      if (next.swapFace) setShownFace(targetRef.current);
      if (next.phase === 'idle' && phase === 'rejected') setRejectReason(null);
      setPhase(next.phase);
    }, phaseDuration(phase, reduced));
  }, [phase, reduced, setPhase]);

  // Idle reconcile: queued rejection first, then align shown face with React data.
  useEffect(() => {
    if (phase !== 'idle') return;
    if (pendingRejectRef.current !== null) {
      setRejectReason(pendingRejectRef.current);
      pendingRejectRef.current = null;
      setPhase('rejected');
      return;
    }
    if (shownFace === target) return;
    if (faceTransition === 'none' || reduced || (shownFace === 'front' && !canShowFront)) {
      setShownFace(target);
      return;
    }
    setPhase(faceTransition === 'reveal' && target === 'front' ? 'reveal-out' : 'flip-out');
  }, [phase, shownFace, target, faceTransition, reduced, canShowFront, setPhase]);

  const inputs: FxInputs = {
    hovered: (forceHover ?? hoverInternal) && !disabled,
    selected,
    disabled,
    skillReady,
    resolving,
    staged,
    face,
    canShowFront,
  };
  const inputsRef = useRef(inputs);
  inputsRef.current = inputs;

  const start = useCallback(
    (p: FxPhase) => {
      const s = reduced ? reducedStartPhase(p) : p;
      if (s !== 'idle') setPhase(s);
    },
    [reduced, setPhase],
  );

  useImperativeHandle(
    ref,
    () => ({
      activate: () => {
        const g = canTrigger('activate', phaseRef.current, inputsRef.current, shownFaceRef.current);
        if (!g.ok) {
          onTriggerBlocked?.('activate', g.reason);
          return g;
        }
        start('charge');
        return g;
      },
      impact: () => {
        const g = canTrigger('impact', phaseRef.current, inputsRef.current, shownFaceRef.current);
        if (!g.ok) {
          onTriggerBlocked?.('impact', g.reason);
          return g;
        }
        start('impact');
        return g;
      },
      reject: (reason = '操作被服务端拒绝') => {
        const p = phaseRef.current;
        if (isFaceTransition(p)) {
          pendingRejectRef.current = reason;
          return { ok: true };
        }
        // Rejection interrupts any success演出 instantly.
        setRejectReason(reason);
        if (p === 'rejected' || ACTIVATION_PHASES.includes(p)) {
          setPhase('idle');
          pendingRejectRef.current = reason;
          return { ok: true };
        }
        setPhase('rejected');
        return { ok: true };
      },
      getPhase: () => phaseRef.current,
    }),
    [onTriggerBlocked, setPhase, start],
  );

  const glow = computeGlow(phase, inputs, glowTuning);

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = rootRef.current;
    if (!el || disabled || reduced) return;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return;
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    el.style.setProperty('--fx-tilt-x', `${(-py * 8).toFixed(2)}deg`);
    el.style.setProperty('--fx-tilt-y', `${(px * 8).toFixed(2)}deg`);
    el.style.setProperty('--fx-light-x', `${((px + 0.5) * 100).toFixed(1)}%`);
    el.style.setProperty('--fx-light-y', `${((py + 0.5) * 100).toFixed(1)}%`);
  };
  const resetTilt = () => {
    const el = rootRef.current;
    if (!el) return;
    el.style.setProperty('--fx-tilt-x', '0deg');
    el.style.setProperty('--fx-tilt-y', '0deg');
  };

  const interactive = Boolean(onClick) && !disabled;
  const handleKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!interactive) return;
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick?.();
    }
  };

  const renderFront = shownFace === 'front' && front !== null;
  const style = {
    '--fdfx-w': `${width}px`,
    '--fx-edge': glow.edge,
    '--fx-highlight': glow.highlight,
    '--fx-sheen': glow.sheen,
    '--fx-energy': glow.energy,
    '--fx-runes': glow.runes,
    '--fx-danger': glow.danger,
  } as CSSProperties;

  const label = renderFront ? `${front.name}，${front.typeLabel}` : '背面朝上的卡牌';
  const statusText = [
    staged === 'face_up' ? '明置暂存' : null,
    staged === 'face_down' ? '暗置暂存' : null,
    resolving ? '结算中' : null,
    selected ? '已选中' : null,
    skillReady && !disabled ? '技能可发动' : null,
    disabled ? (disabledReason ?? '不可操作') : null,
    phase === 'rejected' || rejectReason ? `被拒绝：${rejectReason ?? ''}` : null,
  ]
    .filter(Boolean)
    .join('，');

  return (
    <div
      ref={rootRef}
      className={[
        'fdfx-card',
        inputs.hovered ? 'is-hover' : '',
        selected ? 'is-selected' : '',
        disabled ? 'is-disabled' : '',
        skillReady && !disabled ? 'is-skill-ready' : '',
        resolving ? 'is-resolving' : '',
        reduced ? 'is-reduced' : '',
        className ?? '',
      ]
        .filter(Boolean)
        .join(' ')}
      style={style}
      data-phase={phase}
      data-face={shownFace}
      data-staged={staged}
      role={onClick ? 'button' : 'group'}
      tabIndex={interactive ? 0 : undefined}
      aria-disabled={onClick ? disabled : undefined}
      aria-pressed={onClick ? selected : undefined}
      aria-label={statusText ? `${label}（${statusText}）` : label}
      onClick={interactive ? onClick : undefined}
      onKeyDown={handleKey}
      onPointerEnter={() => setHoverInternal(true)}
      onPointerLeave={() => {
        setHoverInternal(false);
        resetTilt();
      }}
      onPointerMove={handlePointerMove}
      onFocus={() => setHoverInternal(true)}
      onBlur={() => setHoverInternal(false)}
    >
      <div className="fdfx-card__lift">
        <div className="fdfx-card__shake">
          <div className="fdfx-card__flipper">
            <span className="fdfx-glow fdfx-glow--edge" aria-hidden="true" />
            <span className="fdfx-glow fdfx-glow--energy" aria-hidden="true" />
            <span className="fdfx-glow fdfx-glow--danger" aria-hidden="true" />
            {renderFront ? <FrontFace front={front} /> : <BackFace />}
            <span className="fdfx-card__flash" aria-hidden="true" />
          </div>
        </div>
        {phase === 'impact' && !reduced && (
          <span className="fdfx-sparks" aria-hidden="true">
            {Array.from({ length: SPARK_COUNT }, (_, i) => (
              <span key={i} className="fdfx-spark" style={{ '--i': i } as CSSProperties} />
            ))}
          </span>
        )}
        {phase === 'reveal-shock' && <span className="fdfx-shockwave" aria-hidden="true" />}
        <div className="fdfx-chips" aria-hidden="true">
          {staged === 'face_up' && <span className="fdfx-chip is-face-up">明置</span>}
          {staged === 'face_down' && (
            <span className="fdfx-chip is-face-down">
              <LockGlyph /> 暗置
            </span>
          )}
          {resolving && <span className="fdfx-chip is-resolving">结算中</span>}
          {disabled && <span className="fdfx-chip is-disabled">{disabledReason ?? '不可用'}</span>}
          {rejectReason && <span className="fdfx-chip is-rejected">{rejectReason}</span>}
        </div>
      </div>
    </div>
  );
});

function FrontFace({ front }: { front: FxCardFront }) {
  return (
    <div className="fdfx-face fdfx-face--front">
      <span className="fdfx-front__frame" aria-hidden="true" />
      <header className="fdfx-front__head">
        {front.cost !== undefined && <span className="fdfx-front__cost">{front.cost}</span>}
        <span className="fdfx-front__name">{front.name}</span>
      </header>
      <div className="fdfx-front__art">
        {front.artUrl ? <FdImage src={front.artUrl} alt="" draggable={false} /> : <span className="fdfx-front__art-empty" />}
        <span className="fdfx-front__sheen" aria-hidden="true" />
        <span className="fdfx-front__highlight" aria-hidden="true" />
        <RuneRing className="fdfx-front__runes" />
      </div>
      <div className="fdfx-front__type">
        <span>{front.typeLabel}</span>
        {front.power !== undefined && <span className="fdfx-front__power">威 {front.power}</span>}
      </div>
      <p className="fdfx-front__text">{front.text}</p>
    </div>
  );
}

function BackFace() {
  const uid = useId().replace(/:/g, '');
  return (
    <div className="fdfx-face fdfx-face--back">
      <svg viewBox="0 0 200 300" className="fdfx-back__svg" aria-hidden="true">
        <defs>
          <linearGradient id={`${uid}-bg`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#15131c" />
            <stop offset="55%" stopColor="#0b0a10" />
            <stop offset="100%" stopColor="#1c1214" />
          </linearGradient>
          <radialGradient id={`${uid}-core`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(222,186,112,0.55)" />
            <stop offset="100%" stopColor="rgba(222,186,112,0)" />
          </radialGradient>
        </defs>
        <rect x="3" y="3" width="194" height="294" rx="12" fill={`url(#${uid}-bg)`} stroke="#8f7240" strokeWidth="3" />
        <rect x="14" y="14" width="172" height="272" rx="7" fill="none" stroke="rgba(201,164,92,0.45)" strokeWidth="1.2" />
        <path d="M100 30 L112 42 L100 54 L88 42 Z M100 246 L112 258 L100 270 L88 258 Z" fill="rgba(201,164,92,0.6)" />
        <circle className="fdfx-back__breath" cx="100" cy="150" r="58" fill={`url(#${uid}-core)`} />
        <circle cx="100" cy="150" r="52" fill="none" stroke="#c9a45c" strokeWidth="1.4" strokeDasharray="5 4" />
        <circle cx="100" cy="150" r="38" fill="none" stroke="rgba(201,164,92,0.6)" strokeWidth="1" />
        <polygon points="100,104 132,150 100,196 68,150" fill="none" stroke="#dcc082" strokeWidth="1.6" />
        <polygon points="100,122 118,150 100,178 82,150" fill="rgba(122,28,34,0.55)" stroke="#a8343c" strokeWidth="1" />
        <circle cx="100" cy="150" r="6" fill="#e5c784" />
      </svg>
    </div>
  );
}

function RuneRing({ className }: { className: string }) {
  const ticks = useMemo(() => Array.from({ length: 12 }, (_, i) => i * 30), []);
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <circle cx="50" cy="50" r="40" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="2 3" />
      <circle cx="50" cy="50" r="30" fill="none" stroke="currentColor" strokeWidth="0.8" />
      {ticks.map((deg) => (
        <path
          key={deg}
          d="M50 6 l2.5 5 l-2.5 3 l-2.5 -3 Z"
          fill="currentColor"
          transform={`rotate(${deg} 50 50)`}
        />
      ))}
      <polygon points="50,28 69,61 31,61" fill="none" stroke="currentColor" strokeWidth="0.9" />
    </svg>
  );
}

function LockGlyph() {
  return (
    <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
      <rect x="2" y="5.2" width="8" height="5.8" rx="1.2" fill="currentColor" />
      <path d="M3.8 5.2 V3.8 a2.2 2.2 0 0 1 4.4 0 V5.2" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}
