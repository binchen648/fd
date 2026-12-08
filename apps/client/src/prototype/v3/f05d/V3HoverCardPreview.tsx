import { createPortal } from 'react-dom';
import { FdImage } from '../../../components/FdImage';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';
import type { F05DSkillDisplayMeta } from './f05d-card-meta';

export interface HoverCardPreviewState {
  card: InspectableCard;
  meta?: F05DSkillDisplayMeta;
  roleTitle?: string;
  anchorRect: { left: number; top: number; right: number; bottom: number };
}

/**
 * F05-D Rev2 Section 3.5: Read-only High-Res Hover Card Preview Overlay.
 * - Strictly `pointer-events: none` so it never blocks card clicks or steals focus.
 * - Positioned above the bottom dock to the left of Column ④, clamped within viewport bounds.
 * - Never displays fake 0 cost/power; only shows fields that authoritatively exist.
 */
export function V3HoverCardPreview({
  preview,
}: {
  preview: HoverCardPreviewState | null;
}) {
  if (!preview || typeof document === 'undefined') return null;

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1920;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 1080;

  const panelW = Math.min(410, Math.max(300, vw - 24));
  const panelH = 268;
  const margin = 12;

  // Prefer placing immediately to the left of Column ④ (or anchor) and above the bottom dock
  const dockEl = document.querySelector('[data-f05d-layout="four-column"]');
  const col4El = document.querySelector('[data-f05d-col="skill-grid"]');
  const dockTop = dockEl ? dockEl.getBoundingClientRect().top : preview.anchorRect.top;
  const col4Left = col4El ? col4El.getBoundingClientRect().left : preview.anchorRect.left;

  let left = col4Left - panelW - margin;
  if (left < margin) {
    left = Math.max(margin, Math.min(vw - panelW - margin, preview.anchorRect.left - panelW / 2));
  }
  let top = dockTop - panelH - margin;
  if (top < margin) {
    top = margin;
  }
  if (top + panelH > vh - margin) {
    top = Math.max(margin, vh - panelH - margin);
  }

  const { card, meta, roleTitle } = preview;
  const badges: Array<{ text: string; tone: string }> = [];
  if (roleTitle) badges.push({ text: roleTitle, tone: 'role' });
  if (meta?.roleBadge) badges.push({ text: meta.roleBadge, tone: meta.isNoblePhantasm ? 'np' : meta.isPassive ? 'passive' : 'tag' });
  if (meta?.manaCostLabel) badges.push({ text: meta.manaCostLabel, tone: 'cost' });
  if (meta?.powerLabel) badges.push({ text: meta.powerLabel, tone: 'power' });

  return createPortal(
    <div
      className="v3-f05d-hover-preview"
      role="tooltip"
      aria-label={`高清卡面检视：${card.name}`}
      data-f05d-hover-preview="true"
      style={{
        left: `${Math.round(left)}px`,
        top: `${Math.round(top)}px`,
        width: `${Math.round(panelW)}px`,
      }}
    >
      <div className="v3-f05d-hover-preview__art">
        {card.imageUrl ? (
          <FdImage src={card.imageUrl} alt={card.name} className="v3-f05d-hover-preview__img" />
        ) : (
          <div className="v3-f05d-hover-preview__fallback">{card.name.slice(0, 2)}</div>
        )}
      </div>
      <div className="v3-f05d-hover-preview__body">
        <div className="v3-f05d-hover-preview__head">
          <div className="v3-f05d-hover-preview__name">{card.name}</div>
          <div className="v3-f05d-hover-preview__type">{card.cardType}</div>
        </div>
        {badges.length > 0 && (
          <div className="v3-f05d-hover-preview__badges">
            {badges.map((b, idx) => (
              <span key={`${b.tone}-${idx}`} className={`v3-f05d-hp-badge is-${b.tone}`}>
                {b.text}
              </span>
            ))}
          </div>
        )}
        {card.effectTiming && (
          <div className="v3-f05d-hover-preview__timing">时机：{card.effectTiming}</div>
        )}
        <p className="v3-f05d-hover-preview__rules">{card.rulesSummaryZh}</p>
        {meta && (
          <div
            className={`v3-f05d-hover-preview__status ${meta.hasLegalAction ? 'is-ready' : meta.isExhausted ? 'is-sealed' : ''}`}
          >
            状态：{meta.availabilityStatusZh}
          </div>
        )}
        <div className="v3-f05d-hover-preview__hint">点击卡面可打开完整弹窗阅读长文本</div>
      </div>
    </div>,
    document.body,
  );
}
