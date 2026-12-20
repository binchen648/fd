import type { MatchClientState } from '@fd/rules/match-session';
import { currentEventBuffs } from './event-buffs';
import { resolveProjectedTokenImageUrl } from '../../../state/fd-asset-registry';
import { useEffect, useRef, useState } from 'react';
import {
  filterPublicTokens,
  normalizeProjectedTokens,
} from '../f05b/f05b-types';
import { TokenGlyph, tokenStatusText } from '../f05b/V3TokenSystem';
import { vfxDispatcher } from '../vfx/VfxDispatcher';

/**
 * F05-D Column ③-Top: Fixed-height (30–32px) single-row Player Status Rail.
 * - Buff: cyan-blue thin border; Debuff: dark-red thin border; Neutral: dark-gold thin border.
 * - Empty state preserves fixed rail height with a subtle hairline divider (no bulky box or placeholder).
 * - Never wraps onto 2 lines or compresses the hand area below; overflows via horizontal scroll + `+N` popover.
 * - Supports both hover tooltip and click-to-inspect popover; triggers micro-VFX on stack changes.
 */
interface StatusRailProps {
  rawTokens: unknown;
  eventView?: MatchClientState['view'];
  locationLabels?: ReadonlyMap<string,string>;
  ownerPlayerId?: string;
  publicOnly?: boolean;
  maxVisible?: number;
}

export function V3PlayerStatusRail(props: StatusRailProps) {
  // Scope inspection and stack-change animations to this viewer's current seat.
  const scope = (props.publicOnly ? 'public:' : 'self:') + props.ownerPlayerId;
  return <StatusRail key={scope} {...props} />;
}

function StatusRail({ rawTokens, ownerPlayerId, publicOnly, maxVisible = 6, eventView, locationLabels }: StatusRailProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const prevStacksRef = useRef<Map<string, number>>(new Map());
  const initializedRef = useRef(false);
  const [popping, setPopping] = useState<ReadonlySet<string>>(new Set());
  const [inspectedTokenId, setInspectedTokenId] = useState<string | null>(null);
  const [overflowOpen, setOverflowOpen] = useState(false);

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const eventBuffs = currentEventBuffs(eventView,ownerPlayerId,locationLabels);
  const [eventKey,setEventKey] = useState<string | null>(null);
  const selectedEvent = eventBuffs.find(b=>b.key===eventKey);
  const normalized = normalizeProjectedTokens(rawTokens);
  const projected = publicOnly ? filterPublicTokens(normalized) : normalized;
  const tokens = projected ?? [];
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

  function closeInspection() {
    setInspectedTokenId(null);
    setEventKey(null);
    setOverflowOpen(false);
    triggerRef.current?.focus({ preventScroll: true });
  }

  const visible = tokens.slice(0, maxVisible);
  const hiddenCount = Math.max(0, tokens.length - visible.length);
  const inspectedToken = visible.find(tk => tk.id === inspectedTokenId);
  useEffect(() => {
    if (inspectedTokenId && !inspectedToken) setInspectedTokenId(null);
    if (overflowOpen && !hiddenCount) setOverflowOpen(false);
    if (eventKey && !selectedEvent) setEventKey(null);
    if (!inspectedTokenId && !overflowOpen && !eventKey) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeInspection();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [inspectedTokenId, inspectedToken, overflowOpen, hiddenCount, eventKey, selectedEvent?.key]);
  const inspectedTokenImage = inspectedToken && resolveProjectedTokenImageUrl(inspectedToken.id);

  return (
    <div
      ref={containerRef}
      className={`v3-f05d-status-rail ${tokens.length === 0 && !eventBuffs.length ? 'is-empty' : 'is-populated'}`}
      role="region"
      aria-label={publicOnly ? '公开状态与标记' : '本家状态与标记轨'}
      data-f05d-status-rail="true"
      data-token-count={projected?.length}
      data-token-state={projected === undefined ? 'unprojected' : tokens.length ? 'populated' : 'empty'}
      data-token-owner-bar={ownerPlayerId}
    >
      {tokens.length === 0 && !eventBuffs.length ? (
        <div className="v3-f05d-status-rail__empty">
          {projected !== undefined && (
            <span className="v3-f05d-status-rail__empty-text">{publicOnly ? '无公开状态' : '无常驻状态'}</span>
          )}
          <div className="v3-f05d-status-rail__hairline" aria-hidden="true" />
        </div>
      ) : (
        <>
          <div className="v3-f05d-status-rail__track">
            {eventBuffs.map(buff=>(
              <button key={buff.key} type="button" data-event-buff className="v3-f05d-rail-chip is-buff"
                title={[buff.field,...buff.details].join(' · ')} aria-expanded={eventKey===buff.key}
                onClick={e=>{triggerRef.current=e.currentTarget;setInspectedTokenId(null);setOverflowOpen(false);setEventKey(eventKey===buff.key?null:buff.key);}}>
                《{buff.name}》
              </button>
            ))}
            {visible.map((tk) => {
              const tooltip = [tk.labelZh + ' ×' + tk.stacks, tokenStatusText(tk), tk.summaryZh].filter(Boolean).join(' · ');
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
                  onClick={(event) => {
                    triggerRef.current = event.currentTarget;
                    setEventKey(null);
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
                onClick={(event) => {
                  triggerRef.current = event.currentTarget;
                  setInspectedTokenId(null);
                  setEventKey(null);
                  setOverflowOpen((v) => !v);
                }}
              >
                +{hiddenCount}
              </button>
            </div>
          )}

          {selectedEvent && <div className="v3-f05d-rail-popover" role="dialog" aria-label="事件影响">
            <div className="v3-f05d-rail-popover__head"><strong>{selectedEvent.name} · {selectedEvent.field}</strong>
              <button type="button" onClick={closeInspection} aria-label="关闭事件影响">✕</button></div>
            {selectedEvent.details.map((line,i)=><p key={i} className="v3-f05d-rail-popover__desc">{line}</p>)}
          </div>}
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
                  onClick={closeInspection}
                  aria-label="关闭状态详情"
                >
                  ✕
                </button>
              </div>
              {inspectedTokenImage && inspectedToken.visibility === 'owner_only' && (
                <img src={inspectedTokenImage} alt={inspectedToken.labelZh} width={136} />
              )}
              <span className="v3-f05d-rail-popover__meta">{tokenStatusText(inspectedToken)}</span>
              {inspectedToken.summaryZh && (
                <p className="v3-f05d-rail-popover__desc">{inspectedToken.summaryZh}</p>
              )}
            </div>
          )}

          {overflowOpen && hiddenCount > 0 && (
            <div className="v3-f05d-rail-popover is-overflow" role="dialog" aria-label={publicOnly ? '全部公开状态标记' : '全部本家状态标记'}>
              <div className="v3-f05d-rail-popover__head">
                <strong>全部状态标记（{tokens.length}）</strong>
                <button
                  type="button"
                  className="v3-f05d-rail-popover__close"
                  onClick={closeInspection}
                  aria-label="关闭全部状态列表"
                >
                  ✕
                </button>
              </div>
              <div className="v3-f05d-rail-popover__list" tabIndex={0} aria-label="状态列表">
                {tokens.map((tk) => (
                  <div key={tk.id} className={`v3-f05d-rail-popover__row is-${tk.tone}`}>
                    <span className="v3-f05d-rail-popover__row-head">
                      <TokenGlyph iconKey={tk.iconKey} size={11} />
                      <strong>{tk.labelZh}</strong>
                      <span>×{tk.stacks}</span>
                    </span>
                    <span className="v3-f05d-rail-popover__meta">{tokenStatusText(tk)}</span>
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
