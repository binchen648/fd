import { FdImage } from '../../components/FdImage';
import { useMobileViewport } from '../../components/MobileLandscapeShell';
import { createPortal } from 'react-dom';
import {
  resolveProjectedCardVisibility,
  type V3ProjectedCard,
} from './v3-contracts';
import { TarotCardBackSvg } from './V3SvgOrnaments';

interface V3CardInspectorPortalProps {
  card: V3ProjectedCard | null;
  contextLabel?: string;
  viewerId: string;
  onClose: () => void;
}

/**
 * Unified top-level CardInspectorPortal.
 * Strictly obeys `resolveProjectedCardVisibility` so opponent face-down cards
 * never expose real art, definitionId, name, or rules text.
 */
export function V3CardInspectorPortal({
  card,
  contextLabel,
  viewerId,
  onClose,
}: V3CardInspectorPortalProps) {
  const { isMobileViewport, overlayRoot } = useMobileViewport();
  if (!card || typeof document === 'undefined') return null;

  const resolved = resolveProjectedCardVisibility(card, viewerId);
  const isOpponentHidden = resolved.visibilityKind === 'opponent_face_down';
  const portalTarget = isMobileViewport && overlayRoot ? overlayRoot : document.body;

  return createPortal(
    <div
      className="v3-portal-layer v3-inspector-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={`卡牌检视：${resolved.displayName}`}
      onClick={onClose}
    >
      <div className="v3-inspector-card" onClick={(event) => event.stopPropagation()}>
        <button
          type="button"
          className="v3-inspector-card__close"
          onClick={onClose}
          aria-label="关闭卡牌检视"
        >
          ✕
        </button>

        <div className="v3-inspector-card__media">
          {isOpponentHidden ? (
            <div className="v3-inspector-card__tarot-wrap">
              <TarotCardBackSvg />
            </div>
          ) : resolved.displayImageUrl ? (
            <FdImage
              src={resolved.displayImageUrl}
              alt={resolved.displayName}
              className="v3-inspector-card__art"
            />
          ) : (
            <div className="v3-inspector-card__tarot-wrap">
              <TarotCardBackSvg />
            </div>
          )}
        </div>

        <div className="v3-inspector-card__details">
          <div className="v3-inspector-card__kicker">
            <span>{contextLabel ?? '卡牌检视'}</span>
            {resolved.badgeText && (
              <span className="v3-inspector-card__badge">{resolved.badgeText}</span>
            )}
            <span className="v3-inspector-card__source">{card.dataSource}</span>
          </div>

          <h3 className="v3-inspector-card__title">{resolved.displayName}</h3>

          {!isOpponentHidden && (
            <div className="v3-inspector-card__stats">
              {resolved.displayAttribute && <span>属性：{resolved.displayAttribute}</span>}
              {resolved.displayCost !== undefined && <span>魔力消耗：{resolved.displayCost}</span>}
              {resolved.displayPower !== undefined && <span>基本威力：{resolved.displayPower}</span>}
            </div>
          )}

          <p className="v3-inspector-card__rules">{resolved.displayRulesZh}</p>
        </div>
      </div>
    </div>,
    portalTarget,
  );
}
