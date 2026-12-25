import { useEffect, useRef, useState } from 'react';
import { FdImage } from '../../../components/FdImage';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';
import {
  nextPhase,
  phaseDuration,
  reducedStartPhase,
  type FxFace,
  type FxPhase,
} from '../../fx/card-fx-state';
import { scheduleFx, usePrefersReducedMotion } from '../../fx/fx-runtime';
import { TarotCardBackSvg } from '../V3SvgOrnaments';
import { classifyAttackCardVisibility, toFxCardFront } from './f06b-card-fx-bridge';

/**
 * F06-B: Compact 3D Flippable Battlefield Attack Card.
 * - Reuses `card-fx-state.ts` phase timing (`reveal-out` 280 -> `reveal-in` 320 -> `reveal-shock` 360)
 *   and `fx-runtime.ts` reduced-motion + timer cleanup.
 * - Strictly privacy-safe: when `card` is undefined or hidden (`暗置`), front data is `null`
 *   and ZERO card name / art / rules appear in DOM or ARIA.
 * - For owner face-down (`仅本人`), keeps a subtle owner-only art peek + `暗` badge so the owner
 *   never forgets what they staged face-down, and plays full 3D reveal shockwave when flipped public.
 */
export function V3FlippableAttackCard({
  cardId,
  card,
  isResponseSource = false,
  choiceIndex = -1,
  choiceSelected = false,
  justRevealed = false,
  isRejected = false,
  motion = true,
  settlementLabel,
  onInspect,
  onToggleTarget,
}: {
  cardId: string;
  card: InspectableCard | undefined;
  isResponseSource?: boolean;
  choiceIndex?: number;
  choiceSelected?: boolean;
  justRevealed?: boolean;
  isRejected?: boolean;
  motion?: boolean;
  settlementLabel?: '已发动' | '未发动' | '已提交' | '已放弃' | '不可用';
  onInspect?: (card: InspectableCard) => void;
  onToggleTarget?: (cardId: string) => void;
}) {
  const prefersReduced = usePrefersReducedMotion();
  const reduced = !motion || prefersReduced;

  const vis = classifyAttackCardVisibility(card);
  const front = toFxCardFront(card);
  const targetFace: FxFace = vis === 'public' && front !== null ? 'front' : 'back';

  const [phase, setPhase] = useState<FxPhase>('idle');
  const [shownFace, setShownFace] = useState<FxFace>(targetFace);
  const prevFaceRef = useRef<FxFace>(targetFace);
  const cancelTimerRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const prevFace = prevFaceRef.current;
    prevFaceRef.current = targetFace;

    if (prevFace === targetFace && !justRevealed) return;

    cancelTimerRef.current?.();
    cancelTimerRef.current = null;

    const useReveal = targetFace === 'front' && (justRevealed || prevFace === 'back');
    const firstPhase: FxPhase = useReveal ? 'reveal-out' : 'flip-out';

    if (reduced) {
      setShownFace(targetFace);
      const start = reducedStartPhase(firstPhase);
      setPhase(start);
      if (start !== 'idle') {
        cancelTimerRef.current = scheduleFx(() => setPhase('idle'), 140);
      }
      return;
    }

    const runStep = (current: FxPhase, swapNow: boolean) => {
      setPhase(current);
      if (swapNow) {
        setShownFace(targetFace);
      }
      const dur = phaseDuration(current, false);
      const upcoming = nextPhase(current);
      if (dur <= 0 || upcoming === null) {
        if (current !== 'idle') {
          cancelTimerRef.current = scheduleFx(() => setPhase('idle'), Math.max(0, dur));
        }
        return;
      }
      cancelTimerRef.current = scheduleFx(() => runStep(upcoming.phase, upcoming.swapFace), dur);
    };

    runStep(firstPhase, false);
  }, [targetFace, justRevealed, reduced]);

  useEffect(() => {
    return () => {
      cancelTimerRef.current?.();
      cancelTimerRef.current = null;
    };
  }, []);

  const isHiddenFaceDown = vis === 'hidden';
  const isOwnerFaceDown = vis === 'owner_face_down';
  const ariaLabel = isHiddenFaceDown
    ? '本轮战场出牌：暗置卡'
    : `本轮战场出牌：${front!.name}${isOwnerFaceDown ? '（暗置·仅你可见）' : ''}`;

  const printed = typeof card?.power === 'string' && /^-?\d+$/.test(card.power)
    ? Number(card.power) : card?.power;
  const colorToken = vis === 'public' && shownFace === 'front' && front ? card?.colorTokenAttribute : undefined;
  const current = colorToken ?? (vis === 'public' && shownFace === 'front' && front && card?.printedAttributes
    ? card.keywords?.join('/') || '无属性' : undefined);
  const power = vis === 'public' && shownFace === 'front'
    ? front?.power ?? (typeof printed === 'number' ? printed : undefined)
    : undefined;
  const delta = power !== undefined && typeof printed === 'number' ? power - printed : 0;
  const powerLabel = power === undefined ? undefined
    : `${card?.currentPower !== undefined ? '当前' : '印刷'}威力 ${power}`;

  const choice = choiceIndex >= 0 && (
    <span className="table-choice-number is-attack" aria-hidden="true">{choiceIndex + 1}</span>
  );
  const choiceState = choiceIndex < 0 ? undefined : choiceSelected ? 'selected' : 'legal';
  const classes = [
    'v3-mini-pub-card',
    'v3-f06b-attack-card',
    vis !== 'public' ? 'is-face-down' : 'is-face-up',
    isOwnerFaceDown ? 'is-owner-peek' : '',
    isResponseSource && !isHiddenFaceDown ? 'is-response-source-pulse' : '',
    isRejected ? 'v3-f06b-rejected' : '',
    phase !== 'idle' ? `is-fx-${phase}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const isTargetSelectionMode = choiceIndex >= 0 && Boolean(onToggleTarget);

  // Privacy: hidden opponent cards render as non-inspectable static card back (no private DOM/ARIA)
  // except in explicit target-selection mode where they act as an anonymous target toggle button.
  if (isHiddenFaceDown) {
    if (isTargetSelectionMode && onToggleTarget) {
      return (
        <button
          type="button"
          data-card-id={cardId}
          className={classes}
          data-f06b-face="back"
          data-f06b-phase={phase}
          data-choice={choiceState}
          aria-pressed={choiceSelected}
          onClick={(e) => {
            e.stopPropagation();
            onToggleTarget(cardId);
          }}
          title="本轮战场出牌：暗置卡 · 点击选中目标"
          aria-label="本轮战场出牌：暗置卡 · 点击选中目标"
        >
          {choice}
          <div className="v3-f06b-attack-card__inner">
            <TarotCardBackSvg compact />
            <span className="v3-mini-pub-card__tag">暗</span>
          </div>
        </button>
      );
    }
    return (
      <div
        className={classes}
        data-f06b-face="back"
        data-f06b-phase={phase}
        data-choice={choiceState}
        title="本轮战场出牌：暗置卡"
        aria-label="本轮战场出牌：暗置卡"
      >
        {choice}
        <div className="v3-f06b-attack-card__inner">
          <TarotCardBackSvg compact />
          <span className="v3-mini-pub-card__tag">暗</span>
        </div>
      </div>
    );
  }

  const label = [
    ariaLabel,
    powerLabel,
    current && '当前属性 ' + current,
    isTargetSelectionMode && (choiceSelected ? '已选中为目标' : '点击选中目标'),
  ].filter(Boolean).join(' · ');
  return (
    <button
      type="button"
      data-card-id={cardId}
      data-f06b-face={shownFace}
      data-f06b-phase={phase}
      data-choice={choiceState}
      aria-pressed={isTargetSelectionMode ? choiceSelected : undefined}
      className={classes}
      onClick={(e) => {
        e.stopPropagation();
        if (isTargetSelectionMode && onToggleTarget) {
          onToggleTarget(cardId);
          return;
        }
        if (card && onInspect) onInspect(card);
      }}
      title={label}
      aria-label={label}
    >
      {choice}
      <div className="v3-f06b-attack-card__inner">
        {current && (
          <span
            className={`v3-attribute-badge${colorToken ? ' is-color-token' : ''}`}
            data-attribute={current}
            title={colorToken ? `【颜色】标记：${colorToken}` : undefined}
          >
            {colorToken ? `颜色·${colorToken}` : current}
          </span>
        )}
        {shownFace === 'front' && front?.artUrl ? (
          <FdImage src={front.artUrl} alt={front.name} className="v3-mini-pub-card__art" />
        ) : isOwnerFaceDown && front?.artUrl ? (
          <>
            <FdImage
              src={front.artUrl}
              alt={front.name}
              className="v3-mini-pub-card__art v3-f06b-owner-peek-art"
            />
            <span className="v3-mini-pub-card__tag is-owner-hidden">暗</span>
          </>
        ) : (
          <>
            <TarotCardBackSvg compact />
            {vis !== 'public' && <span className="v3-mini-pub-card__tag">暗</span>}
          </>
        )}
        {phase === 'reveal-shock' && (
          <span className="v3-f06b-reveal-shock" aria-hidden="true" />
        )}
        {settlementLabel && (
          <span
            className={`v3-card-settlement-pill is-${
              settlementLabel === '已发动' || settlementLabel === '已提交'
                ? 'ok'
                : settlementLabel === '未发动' || settlementLabel === '已放弃'
                  ? 'muted'
                  : 'err'
            }`}
          >
            {settlementLabel}
          </span>
        )}
        {power !== undefined && (
          <span
            className={`v3-attack-power is-${delta > 0 ? 'up' : delta < 0 ? 'down' : 'normal'}`}
            aria-label={powerLabel}
          >
            {power}
          </span>
        )}
      </div>
    </button>
  );
}
