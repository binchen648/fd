import { createPortal } from 'react-dom';
import { FdImage } from '../../../components/FdImage';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';
import {
  isHiddenSecretCard,
  isPortraitOnlyAsset,
  type F05DSkillDisplayMeta,
} from './f05d-card-meta';

export interface HoverCardPreviewState {
  card: InspectableCard;
  meta?: F05DSkillDisplayMeta;
  roleTitle?: string;
  anchorRect: { left: number; top: number; right: number; bottom: number };
}

/**
 * F05-D.1 D1-05: Read-only High-Res Hover/Focus Card Preview Overlay.
 * - Strictly `pointer-events: none` so it never blocks card clicks or steals focus.
 * - Uses `object-fit: contain` inside an obsidian frame so printed card text is NEVER cropped.
 * - Distinguishes full card scans from character portrait-only assets.
 * - Never leaks hidden/face-down card details via DOM, ARIA, or image URLs.
 */
export function V3HoverCardPreview({
  preview,
}: {
  preview: HoverCardPreviewState | null;
}) {
  if (!preview || typeof document === 'undefined') return null;

  const { card, meta, roleTitle } = preview;
  const hidden = isHiddenSecretCard(card);
  const portraitOnly = !hidden && isPortraitOnlyAsset(card);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1920;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 1080;

  const panelW = Math.min(420, Math.max(300, vw - 24));
  const panelH = 276;
  const margin = 12;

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

  const badges: Array<{ text: string; tone: string }> = [];
  if (!hidden) {
    if (roleTitle) badges.push({ text: roleTitle, tone: 'role' });
    if (portraitOnly) badges.push({ text: '角色立绘', tone: 'tag' });
    for (const sb of meta?.semanticBadges ?? []) {
      badges.push({
        text: sb,
        tone: sb === '宝具' ? 'np' : sb === '被动' ? 'passive' : 'tag',
      });
    }
    if (meta?.manaCostLabel) badges.push({ text: meta.manaCostLabel, tone: 'cost' });
    if (meta?.powerLabel) badges.push({ text: meta.powerLabel, tone: 'power' });
  }

  const safeTitle = hidden ? '暗置卡牌' : card.name;
  const safeRules = hidden ? '此牌当前为暗置未公开状态，公开前不展示卡面内容。' : card.rulesSummaryZh;

  return createPortal(
    <div
      className="v3-f05d-hover-preview"
      role="tooltip"
      aria-label={`高清卡面检视：${safeTitle}`}
      data-f05d-hover-preview="true"
      style={{
        left: `${Math.round(left)}px`,
        top: `${Math.round(top)}px`,
        width: `${Math.round(panelW)}px`,
      }}
    >
      <div className="v3-f05d-hover-preview__art">
        {!hidden && card.imageUrl ? (
          <FdImage src={card.imageUrl} alt={safeTitle} className="v3-f05d-hover-preview__img" />
        ) : (
          <div className="v3-f05d-hover-preview__fallback">{hidden ? '暗置' : safeTitle.slice(0, 2)}</div>
        )}
      </div>
      <div className="v3-f05d-hover-preview__body">
        <div className="v3-f05d-hover-preview__head">
          <div className="v3-f05d-hover-preview__name">{safeTitle}</div>
          <div className="v3-f05d-hover-preview__type">{hidden ? '未公开' : card.cardType}</div>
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
        {!hidden && card.effectTiming && (
          <div className="v3-f05d-hover-preview__timing">时机：{card.effectTiming}</div>
        )}
        <p className="v3-f05d-hover-preview__rules">{safeRules}</p>
        {!hidden && meta && (
          <div
            className={`v3-f05d-hover-preview__status ${meta.hasLegalAction ? 'is-ready' : meta.isExhausted ? 'is-sealed' : ''}`}
          >
            状态：{meta.availabilityStatusZh}
          </div>
        )}
        <div className="v3-f05d-hover-preview__hint">点击卡面打开完整检视弹窗（支持滚动长文本）</div>
      </div>
    </div>,
    document.body,
  );
}
