import { resolveProjectedTokenImageUrl } from '../../../state/fd-asset-registry';
import { useEffect, useRef, useState } from 'react';
import {
  normalizeProjectedTokens,
  type ProjectedPlayerToken,
} from '../f05b/f05b-types';
import { TokenGlyph } from '../f05b/V3TokenSystem';
import { vfxDispatcher } from '../vfx/VfxDispatcher';

/**
 * F05-D Column ③-Top: Fixed-height (30–32px) single-row Player Status Rail.
 * - Buff: cyan-blue thin border; Debuff: dark-red thin border; Neutral: dark-gold thin border.
 * - Empty state preserves fixed rail height with a subtle hairline divider (no bulky box or placeholder).
 * - Never wraps onto 2 lines or compresses the hand area below; overflows via horizontal scroll + `+N` popover.
 * - Supports both hover tooltip and click-to-inspect popover; triggers micro-VFX on stack changes.
 */
export function V3PlayerStatusRail({
  rawTokens,
  ownerPlayerId,
  maxVisible = 6,
}: {
  rawTokens: unknown;
  ownerPlayerId?: string;
  maxVisible?: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prevStacksRef = useRef<Map<string, number>>(new Map());
  const initializedRef = useRef(false);
  const [popping, setPopping] = useState<ReadonlySet<string>>(new Set());
  const [inspectedTokenId, setInspectedTokenId] = useState<string | null>(null);
  const [overflowOpen, setOverflowOpen] = useState(false);

  const tokens = normalizeProjectedTokens(rawTokens) ?? [];
  const signature = `${ownerPlayerId ?? 'self'}::${tokens.map((tk) => `${tk.id}:${tk.stacks}`).join('|')}`;

  useEffect(() => {
    const nextMap = new Map<string, number>();
    const increased: string[] = [];
    for (const tk of tokens) {
      nextMap.set(tk.id, tk.stacks);
      if (initializedRef.current) {
        const prev = prevStacksRef.current.get(tk.id);
        const prevCount = prev ?? 0;
        if (prev === undefined || tk.stacks > prev) increased.push(tk.id);
        if (tk.stacks !== prevCount && typeof document !== 'undefined') {
          const el =
            containerRef.current?.querySelector(`[data-token-id="${tk.id}"]`) ??
            (ownerPlayerId
              ? document.querySelector(`[data-vfx-anchor="player:${ownerPlayerId}"]`)
              : null);
          const rect = el?.getBoundingClientRect();
          if (rect && rect.width > 0 && rect.height > 0) {
            vfxDispatcher.dispatch({
              kind: 'buff_change',
              eventId: `rail-buff:${ownerPlayerId ?? 'self'}:${tk.id}:${prevCount}->${tk.stacks}:${Date.now()}`,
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

  useEffect(() => {
    if (!inspectedTokenId && !overflowOpen) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setInspectedTokenId(null);
        setOverflowOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedTokenId, overflowOpen]);

  const visible = tokens.slice(0, maxVisible);
  const hiddenCount = Math.max(0, tokens.length - visible.length);
  const inspectedToken: ProjectedPlayerToken | undefined = inspectedTokenId
    ? tokens.find((tk) => tk.id === inspectedTokenId)
    : undefined;
  const inspectedTokenImage = inspectedToken && resolveProjectedTokenImageUrl(inspectedToken.id);

  return (
    <div
      ref={containerRef}
      className={`v3-f05d-status-rail ${tokens.length === 0 ? 'is-empty' : 'is-populated'}`}
      role="region"
      aria-label="本家状态与标记轨"
      data-f05d-status-rail="true"
      data-token-count={tokens.length}
      data-token-owner-bar={ownerPlayerId}
    >
      {tokens.length === 0 ? (
        <div className="v3-f05d-status-rail__empty">
          <span className="v3-f05d-status-rail__empty-text">无常驻状态</span>
          <div className="v3-f05d-status-rail__hairline" aria-hidden="true" />
        </div>
      ) : (
        <>
          <div className="v3-f05d-status-rail__track">
            {visible.map((tk) => {
              const toneLabel = tk.tone === 'buff' ? '增益' : tk.tone === 'debuff' ? '减益' : '计数';
              const tooltip = [
                `${tk.labelZh}（${toneLabel} ×${tk.stacks}）`,
                tk.summaryZh ?? null,
                tk.expiresAtRound !== undefined ? `第 ${tk.expiresAtRound} 回合结束到期` : null,
              ]
                .filter(Boolean)
                .join(' · ');
              const isSelected = inspectedTokenId === tk.id;
              return (
                <button
                  key={tk.id}
                  type="button"
                  className={[
                    'v3-f05d-rail-chip',
                    `is-${tk.tone}`,
                    popping.has(tk.id) ? 'is-pop' : '',
                    isSelected ? 'is-inspected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  data-token-id={tk.id}
                  data-token-owner={ownerPlayerId}
                  data-token-tone={tk.tone}
                  title={tooltip}
                  aria-label={`${tk.labelZh} ${tk.stacks} 层`}
                  aria-expanded={isSelected}
                  onClick={() => {
                    setOverflowOpen(false);
                    setInspectedTokenId((curr) => (curr === tk.id ? null : tk.id));
                  }}
                >
                  <TokenGlyph iconKey={tk.iconKey} size={11} />
                  <span className="v3-f05d-rail-chip__name">{tk.labelZh}</span>
                  <span className="v3-f05d-rail-chip__stacks">×{tk.stacks}</span>
                </button>
              );
            })}
          </div>

          {hiddenCount > 0 && (
            <div className="v3-f05d-status-rail__more-wrap">
              <button
                type="button"
                className="v3-f05d-rail-more-btn"
                aria-expanded={overflowOpen}
                aria-label={`展开其余 ${hiddenCount} 枚状态标记`}
                onClick={() => {
                  setInspectedTokenId(null);
                  setOverflowOpen((v) => !v);
                }}
              >
                +{hiddenCount}
              </button>
            </div>
          )}

          {inspectedToken && (
            <div className="v3-f05d-rail-popover" role="dialog" aria-label={`状态详情：${inspectedToken.labelZh}`}>
              <div className="v3-f05d-rail-popover__head">
                <span className={`v3-f05d-rail-popover__title is-${inspectedToken.tone}`}>
                  <TokenGlyph iconKey={inspectedToken.iconKey} size={12} />
                  <strong>{inspectedToken.labelZh}</strong>
                  <small>×{inspectedToken.stacks}</small>
                </span>
                <button
                  type="button"
                  className="v3-f05d-rail-popover__close"
                  onClick={() => setInspectedTokenId(null)}
                  aria-label="关闭状态详情"
                >
                  ✕
                </button>
              </div>
              {inspectedTokenImage && inspectedToken.visibility === 'owner_only' && (
                <img src={inspectedTokenImage} alt={inspectedToken.labelZh} width={136} />
              )}
              <p className="v3-f05d-rail-popover__desc">
                {inspectedToken.summaryZh ?? `受【${inspectedToken.labelZh}】效果影响`}
              </p>
              {inspectedToken.expiresAtRound !== undefined && (
                <span className="v3-f05d-rail-popover__meta">
                  持续至第 {inspectedToken.expiresAtRound} 回合结束
                </span>
              )}
            </div>
          )}

          {overflowOpen && (
            <div className="v3-f05d-rail-popover is-overflow" role="dialog" aria-label="全部本家状态标记">
              <div className="v3-f05d-rail-popover__head">
                <strong>全部状态标记（{tokens.length}）</strong>
                <button
                  type="button"
                  className="v3-f05d-rail-popover__close"
                  onClick={() => setOverflowOpen(false)}
                  aria-label="关闭全部状态列表"
                >
                  ✕
                </button>
              </div>
              <div className="v3-f05d-rail-popover__list">
                {tokens.map((tk) => (
                  <div key={tk.id} className={`v3-f05d-rail-popover__row is-${tk.tone}`}>
                    <span className="v3-f05d-rail-popover__row-head">
                      <TokenGlyph iconKey={tk.iconKey} size={11} />
                      <strong>{tk.labelZh}</strong>
                      <span>×{tk.stacks}</span>
                    </span>
                    {tk.summaryZh && <span className="v3-f05d-rail-popover__row-desc">{tk.summaryZh}</span>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
