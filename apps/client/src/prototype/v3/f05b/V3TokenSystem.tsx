import { useEffect, useRef, useState, type RefObject } from 'react';
import { vfxDispatcher } from '../vfx/VfxDispatcher';
import {
  filterCardAttachedTokens,
  filterPublicTokens,
  normalizeProjectedTokens,
  resolveTokenIconKey,
  type ProjectedCardToken,
  type ProjectedPlayerToken,
  type TokenIconKey,
} from './f05b-types';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';

/** Whitelist-only crisp inline SVG glyphs matching FD obsidian + antique-gold style. */
export function TokenGlyph({ iconKey, size = 11 }: { iconKey?: string; size?: number }) {
  const key: TokenIconKey = resolveTokenIconKey(iconKey);
  const common = {
    viewBox: '0 0 16 16',
    width: size,
    height: size,
    className: 'v3-f05b-glyph',
    'aria-hidden': true as const,
  };
  switch (key) {
    case 'reaction':
      return (
        <svg {...common}>
          <path d="M9.5 1.5 L3.5 9 H8 L6.5 14.5 L12.5 7 H8 Z" fill="currentColor" />
        </svg>
      );
    case 'ruler':
      return (
        <svg {...common}>
          <path d="M8 1.5 L10 5 L14.5 8 L10 11 L8 14.5 L6 11 L1.5 8 L6 5 Z" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="8" cy="8" r="2" fill="currentColor" />
        </svg>
      );
    case 'shield':
      return (
        <svg {...common}>
          <path d="M8 1.5 L13.5 3.8 V8.2 C13.5 11.4 11 13.6 8 14.8 C5 13.6 2.5 11.4 2.5 8.2 V3.8 Z" fill="none" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      );
    case 'flame':
      return (
        <svg {...common}>
          <path d="M8.5 1.5 C10.8 4.2 12.8 6.4 12.8 9.2 A4.8 4.8 0 1 1 3.2 9.2 C3.2 7.1 4.4 5.4 5.6 4.2 C5.6 5.6 6.4 6.5 7.2 6.8 C6.8 4.8 7.5 3 8.5 1.5 Z" fill="currentColor" />
        </svg>
      );
    case 'mana':
      return (
        <svg {...common}>
          <polygon points="8,1.5 13,8 8,14.5 3,8" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <circle cx="8" cy="8" r="1.8" fill="currentColor" />
        </svg>
      );
    case 'power':
      return (
        <svg {...common}>
          <path d="M3 13 L12.5 3.5 M9.5 3.5 H12.5 V6.5 M5.5 9.5 L7.5 11.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      );
    case 'seal':
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.2" strokeDasharray="2.5 1.5" />
          <polygon points="8,4 11.2,10 4.8,10" fill="none" stroke="currentColor" strokeWidth="1.2" />
        </svg>
      );
    case 'curse':
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="5.5" fill="none" stroke="currentColor" strokeWidth="1.3" />
          <path d="M5 5 L11 11 M11 5 L5 11" stroke="currentColor" strokeWidth="1.3" />
        </svg>
      );
    case 'star':
      return (
        <svg {...common}>
          <path d="M8 1.5 L9.8 5.8 L14.5 6.2 L11 9.2 L12 13.8 L8 11.4 L4 13.8 L5 9.2 L1.5 6.2 L6.2 5.8 Z" fill="currentColor" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <polygon points="8,2.5 13.5,8 8,13.5 2.5,8" fill="currentColor" />
        </svg>
      );
  }
}

/**
 * Triggers a single short pop (<= 1.15x, 280ms) ONLY when a token appears or its stacks change.
 * Anchors strictly by stable `ownerPlayerId` (or local container ref) — never global token-id query.
 * Gracefully no-ops if anchor DOM is absent; cleans up timeout on unmount.
 */
function useTokenPopIds(
  tokens: readonly ProjectedPlayerToken[] | undefined,
  ownerPlayerId?: string,
  containerRef?: RefObject<HTMLElement | null>,
): ReadonlySet<string> {
  const prevStacksRef = useRef<Map<string, number>>(new Map());
  const initializedRef = useRef(false);
  const [popping, setPopping] = useState<ReadonlySet<string>>(new Set());
  const signature = `${ownerPlayerId ?? 'anon'}::${(tokens ?? []).map((tk) => `${tk.id}:${tk.stacks}`).join('|')}`;

  useEffect(() => {
    const nextMap = new Map<string, number>();
    const increased: string[] = [];
    for (const tk of tokens ?? []) {
      nextMap.set(tk.id, tk.stacks);
      if (initializedRef.current) {
        const prev = prevStacksRef.current.get(tk.id);
        const prevCount = prev ?? 0;
        if (prev === undefined || tk.stacks > prev) {
          increased.push(tk.id);
        }
        if (tk.stacks !== prevCount && typeof document !== 'undefined') {
          let el: Element | null = null;
          if (ownerPlayerId) {
            el =
              containerRef?.current?.querySelector(
                `[data-token-owner="${ownerPlayerId}"][data-token-id="${tk.id}"]`,
              ) ??
              document.querySelector(
                `[data-token-owner="${ownerPlayerId}"][data-token-id="${tk.id}"]`,
              ) ??
              document.querySelector(`[data-vfx-anchor="player:${ownerPlayerId}"]`);
          } else {
            el =
              containerRef?.current?.querySelector(`[data-token-id="${tk.id}"]`) ??
              containerRef?.current?.querySelector(`[data-card-token-id="${tk.id}"]`) ??
              null;
          }
          const rect = el?.getBoundingClientRect();
          if (rect && rect.width > 0 && rect.height > 0) {
            vfxDispatcher.dispatch({
              kind: 'buff_change',
              eventId: `buff:${ownerPlayerId ?? 'local'}:${tk.id}:${prevCount}->${tk.stacks}:${Date.now()}`,
              playerId: ownerPlayerId,
              tokenId: tk.id,
              targetRect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
              prevStacks: prevCount,
              nextStacks: tk.stacks,
              tone: tk.tone,
            });
          }
        }
      }
    }
    prevStacksRef.current = nextMap;
    initializedRef.current = true;

    if (increased.length === 0) return undefined;
    setPopping(new Set(increased));
    const timer = window.setTimeout(() => setPopping(new Set()), 290);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  return popping;
}

function useEscClose(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);
}

function TokenChip({
  token,
  ownerPlayerId,
  compact = false,
  iconBadge = false,
  popping = false,
}: {
  token: ProjectedPlayerToken;
  ownerPlayerId?: string;
  compact?: boolean;
  iconBadge?: boolean;
  popping?: boolean;
}) {
  const shortLabel = compact && token.labelZh.length > 4 ? `${token.labelZh.slice(0, 3)}…` : token.labelZh;
  const toneLabel = token.tone === 'buff' ? '增益' : token.tone === 'debuff' ? '减益' : '印记';
  const tooltip = [
    token.labelZh,
    `层数 ${token.stacks}`,
    token.expiresAtRound !== undefined ? `第 ${token.expiresAtRound} 回合结束到期` : null,
    token.summaryZh ?? null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <span
      className={[
        'v3-f05b-token-chip',
        `is-${token.tone}`,
        compact ? 'is-compact' : '',
        iconBadge ? 'is-icon-badge' : '',
        token.visibility === 'owner_only' ? 'is-private' : '',
        popping ? 'is-pop' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      tabIndex={iconBadge ? 0 : undefined}
      data-token-id={token.id}
      data-token-owner={ownerPlayerId}
      data-token-visibility={token.visibility}
      title={tooltip}
      aria-label={`${token.labelZh} ${token.stacks} 层${token.visibility === 'owner_only' ? '（私有）' : ''}${token.summaryZh ? `，${token.summaryZh}` : ''}`}
    >
      <TokenGlyph iconKey={token.iconKey} size={iconBadge ? 13 : compact ? 10 : 11} />
      {!iconBadge && <span className="v3-f05b-token-chip__label">{shortLabel}</span>}
      <span className="v3-f05b-token-chip__stacks">×{token.stacks}</span>
      {iconBadge && (
        <span className="v3-f05b-token-hover-card" role="tooltip">
          <strong className="v3-f05b-token-hover-card__title">
            <span>{token.labelZh}</span> · {toneLabel}（×{token.stacks}）
          </strong>
          <span className="v3-f05b-token-hover-card__desc">
            {token.summaryZh ?? `受【${token.labelZh}】效果影响`}
          </span>
          {token.expiresAtRound !== undefined && (
            <span className="v3-f05b-token-hover-card__exp">
              持续至第 {token.expiresAtRound} 回合结束
            </span>
          )}
        </span>
      )}
    </span>
  );
}

/**
 * U-02: Dedicated fixed-height self status/token bar in bottom workbench.
 * Strictly separated from physical Zone 2 residual cards.
 * Distinguishes `tokens === undefined` (not projected) from `tokens.length === 0` (authoritative empty).
 */
export function V3SelfStatusTokenBar({
  rawTokens,
  ownerPlayerId,
  maxVisible = 4,
}: {
  rawTokens: unknown;
  ownerPlayerId?: string;
  maxVisible?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const tokens = normalizeProjectedTokens(rawTokens);
  const popping = useTokenPopIds(tokens, ownerPlayerId, containerRef);
  const [overflowOpen, setOverflowOpen] = useState(false);
  useEscClose(overflowOpen, () => setOverflowOpen(false));

  // Authoritative contract: undefined means not projected — do NOT render fake empty state.
  if (tokens === undefined) return null;

  const visible = tokens.slice(0, maxVisible);
  const hiddenCount = Math.max(0, tokens.length - visible.length);

  return (
    <div
      ref={containerRef}
      className="v3-f05b-u02-bar"
      role="region"
      aria-label="U-02 本家状态与标记条"
      data-token-state={tokens.length === 0 ? 'empty' : 'populated'}
      data-token-owner-bar={ownerPlayerId}
    >
      <span className="v3-f05b-u02-bar__kicker">状态</span>
      {tokens.length === 0 ? (
        <span className="v3-f05b-u02-bar__empty">无状态标记</span>
      ) : (
        <div className="v3-f05b-u02-bar__list">
          {visible.map((tk) => (
            <TokenChip key={tk.id} token={tk} ownerPlayerId={ownerPlayerId} iconBadge popping={popping.has(tk.id)} />
          ))}
          {hiddenCount > 0 && (
            <div className="v3-f05b-overflow-anchor">
              <button
                type="button"
                className="v3-f05b-more-btn"
                aria-expanded={overflowOpen}
                aria-label={`展开其余 ${hiddenCount} 枚状态标记`}
                onClick={() => setOverflowOpen((v) => !v)}
              >
                +{hiddenCount}
              </button>
              {overflowOpen && (
                <div className="v3-f05b-popover is-up" role="dialog" aria-label="全部本家状态标记">
                  <div className="v3-f05b-popover__head">
                    <span>全部状态标记（{tokens.length}）</span>
                    <button type="button" className="v3-f05b-popover__close" onClick={() => setOverflowOpen(false)} aria-label="关闭">
                      ✕
                    </button>
                  </div>
                  <div className="v3-f05b-popover__items">
                    {tokens.map((tk) => (
                      <div key={tk.id} className="v3-f05b-popover__token-row">
                        <TokenChip token={tk} />
                        {tk.summaryZh && <span className="v3-f05b-popover__summary">{tk.summaryZh}</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * U-02 Top 7-seat public token strip:
 * - Defense-in-depth visibility === 'public' filter.
 * - Max 2 compact chips + '+N' popover, zero extra seat header height.
 */
export function V3SeatPublicTokenStrip({
  rawTokens,
  playerLabel,
  ownerPlayerId,
  maxVisible = 2,
}: {
  rawTokens: unknown;
  playerLabel: string;
  ownerPlayerId?: string;
  maxVisible?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const normalized = normalizeProjectedTokens(rawTokens);
  const publicTokens = filterPublicTokens(normalized);
  const popping = useTokenPopIds(publicTokens, ownerPlayerId, containerRef);
  const [overflowOpen, setOverflowOpen] = useState(false);
  useEscClose(overflowOpen, () => setOverflowOpen(false));

  if (!publicTokens || publicTokens.length === 0) return null;

  const visible = publicTokens.slice(0, maxVisible);
  const hiddenCount = Math.max(0, publicTokens.length - visible.length);

  return (
    <div
      ref={containerRef}
      className="v3-f05b-seat-tokens"
      aria-label={`${playerLabel} 公开标记`}
      data-token-owner-bar={ownerPlayerId}
    >
      {visible.map((tk) => (
        <TokenChip key={tk.id} token={tk} ownerPlayerId={ownerPlayerId} compact popping={popping.has(tk.id)} />
      ))}
      {hiddenCount > 0 && (
        <div className="v3-f05b-overflow-anchor">
          <button
            type="button"
            className="v3-f05b-more-btn is-compact"
            aria-expanded={overflowOpen}
            aria-label={`展开 ${playerLabel} 其余 ${hiddenCount} 枚公开标记`}
            onClick={(e) => {
              e.stopPropagation();
              setOverflowOpen((v) => !v);
            }}
          >
            +{hiddenCount}
          </button>
          {overflowOpen && (
            <div
              className="v3-f05b-popover is-down"
              role="dialog"
              aria-label={`${playerLabel} 全部公开标记`}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="v3-f05b-popover__head">
                <span>{playerLabel} · 公开标记（{publicTokens.length}）</span>
                <button type="button" className="v3-f05b-popover__close" onClick={() => setOverflowOpen(false)} aria-label="关闭">
                  ✕
                </button>
              </div>
              <div className="v3-f05b-popover__items">
                {publicTokens.map((tk) => (
                  <div key={tk.id} className="v3-f05b-popover__token-row">
                    <TokenChip token={tk} />
                    {tk.summaryZh && <span className="v3-f05b-popover__summary">{tk.summaryZh}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Card-attached token badge (bottom-right corner).
 * - Never obscures top-left mana cost / power or central rules text.
 * - Max scale 1.15x single pop on increase; no continuous pulse.
 * - Defense-in-depth: never renders for unrevealed opponent face-down cards.
 */
export function V3CardTokenCornerBadge({
  card,
  isOwnerOrSelf,
}: {
  card: Pick<InspectableCard, 'visibility' | 'tokens'> & { faceDown?: boolean };
  isOwnerOrSelf: boolean;
}) {
  const containerRef = useRef<HTMLSpanElement | null>(null);
  const attached: ProjectedCardToken[] | undefined = filterCardAttachedTokens(card, isOwnerOrSelf);
  const popping = useTokenPopIds(attached, undefined, containerRef);

  if (!attached || attached.length === 0) return null;

  return (
    <span ref={containerRef} className="v3-f05b-card-token-corner" aria-label="卡牌附着标记">
      {attached.map((tk) => (
        <span
          key={tk.id}
          className={[
            'v3-f05b-card-token-badge',
            `is-${tk.tone}`,
            popping.has(tk.id) ? 'is-pop' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          data-card-token-id={tk.id}
          title={tk.summaryZh ?? `${tk.labelZh} ×${tk.stacks}`}
        >
          <TokenGlyph iconKey={tk.iconKey} size={10} />
          <span>{tk.labelZh}</span>
          <span className="v3-f05b-card-token-badge__stacks">×{tk.stacks}</span>
        </span>
      ))}
    </span>
  );
}
