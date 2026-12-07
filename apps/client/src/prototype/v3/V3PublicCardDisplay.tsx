import { FdImage } from '../../components/FdImage';
import {
  resolveProjectedCardVisibility,
  type V3ProjectedCard,
} from './v3-contracts';
import { TarotCardBackSvg } from './V3SvgOrnaments';

interface V3PublicCardDisplayProps {
  cards: V3ProjectedCard[];
  viewerId: string;
  ownerName: string;
  locationName: string;
  compact?: boolean;
  onInspectCard: (card: V3ProjectedCard, contextLabel?: string) => void;
}

/**
 * Unified PublicCardDisplay for ALL players (including current viewer).
 * Strictly delegates visibility to `resolveProjectedCardVisibility` so opponent
 * face-down cards NEVER leak art, name, definitionId, or rules.
 */
export function V3PublicCardDisplay({
  cards,
  viewerId,
  ownerName,
  locationName,
  compact = false,
  onInspectCard,
}: V3PublicCardDisplayProps) {
  if (!cards.length) return null;

  const visibleSlice = cards.slice(0, 3);
  const overflowCount = cards.length - visibleSlice.length;

  return (
    <div
      className={`v3-public-cards ${compact ? 'is-compact' : ''}`}
      aria-label={`${ownerName} 在 ${locationName} 的公开/攻击区卡牌（共 ${cards.length} 张）`}
    >
      {visibleSlice.map((card) => {
        const resolved = resolveProjectedCardVisibility(card, viewerId);
        const isOpponentHidden = resolved.visibilityKind === 'opponent_face_down';
        const isSelfHidden = resolved.visibilityKind === 'self_face_down';

        return (
          <button
            key={card.instanceId}
            type="button"
            className={[
              'v3-mini-pub-card',
              isOpponentHidden ? 'is-opponent-hidden' : '',
              isSelfHidden ? 'is-self-hidden' : '',
              resolved.visibilityKind === 'public' ? 'is-public' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={(event) => {
              event.stopPropagation();
              onInspectCard(card, `${ownerName} · ${locationName} 攻击区`);
            }}
            aria-label={
              isOpponentHidden
                ? `${ownerName} 的暗置牌（无查看权限）`
                : `${ownerName} 的${isSelfHidden ? '暗置（仅己见）' : '公开'}牌：${resolved.displayName}`
            }
            title={
              isOpponentHidden
                ? '对手暗置牌（受服务端隐藏保护）'
                : `${resolved.displayName}${resolved.displayPower !== undefined ? ` · 威 ${resolved.displayPower}` : ''}`
            }
          >
            {isOpponentHidden ? (
              <TarotCardBackSvg compact />
            ) : (
              <>
                {resolved.displayImageUrl ? (
                  <FdImage
                    src={resolved.displayImageUrl}
                    alt={resolved.displayName}
                    className="v3-mini-pub-card__art"
                  />
                ) : (
                  <span className="v3-mini-pub-card__fallback">{resolved.displayName.slice(0, 2)}</span>
                )}
                {resolved.displayPower !== undefined && !isSelfHidden && (
                  <span className="v3-mini-pub-card__pow">{resolved.displayPower}</span>
                )}
                {isSelfHidden && <span className="v3-mini-pub-card__self-tag">暗</span>}
              </>
            )}
          </button>
        );
      })}
      {overflowCount > 0 && <span className="v3-public-cards__more">+{overflowCount}</span>}
    </div>
  );
}
