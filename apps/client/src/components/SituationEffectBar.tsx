import { useId, useState, type ReactNode } from 'react';
import type { SituationEffectView } from '@fd/rules/match-session';
import type { InspectableCard } from '../state/playtest-fixture-loader';
import { resolveCardImageUrl } from '../state/fd-asset-registry';
import { FdImage } from './FdImage';
import './SituationEffectBar.css';

const STATUS_LABELS: Record<SituationEffectView['status'], string> = {
  active: '本回合',
  resolved: '已结算',
  pending: '结算中',
};

const KIND_LABELS: Record<SituationEffectView['kind'], string> = {
  power: '威力修正',
  restriction: '局势禁令',
  resource: '魔力结算',
  event: '事件配置',
};

function SituationEffectIcon({ kind }: { kind: SituationEffectView['kind'] }) {
  if (kind === 'power') {
    return (
      <svg className="situation-effect-bar__icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M8 1.5L9.7 6.3L14.5 8L9.7 9.7L8 14.5L6.3 9.7L1.5 8L6.3 6.3L8 1.5Z"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === 'restriction') {
    return (
      <svg className="situation-effect-bar__icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <circle cx="8" cy="8" r="5.8" stroke="currentColor" strokeWidth="1.4" />
        <path d="M4.2 11.8L11.8 4.2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
    );
  }
  if (kind === 'resource') {
    return (
      <svg className="situation-effect-bar__icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M8 1.8L13 8L8 14.2L3 8L8 1.8Z"
          stroke="currentColor"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <circle cx="8" cy="8" r="1.6" fill="currentColor" />
      </svg>
    );
  }
  return (
    <svg className="situation-effect-bar__icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <rect x="3" y="2.2" width="10" height="11.6" rx="1.4" stroke="currentColor" strokeWidth="1.35" />
      <path d="M5.5 5.6H10.5M5.5 8.2H10.5M5.5 10.8H8.6" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

// Display importance only; rule order and effect application remain server-owned.
const statusRank = { active: 0, pending: 1, resolved: 2 } as const;
function compareEffects(a: SituationEffectView, b: SituationEffectView): number {
  return statusRank[a.status] - statusRank[b.status] ||
    Number(b.kind === 'restriction') - Number(a.kind === 'restriction');
}

type DetailTarget = { source: string; effectId: string };

export interface SituationEffectBarProps {
  broadcast?: ReactNode;
  card: InspectableCard;
  effects?: SituationEffectView[];
  onInspect: (card: InspectableCard) => void;
}

/**
 * Authoritative public situation effect rail.
 * Consumes `CurrentSituationView.effects` without inferring rules or issuing game commands.
 * Clicking any effect or the source chip opens the original situation card inspector.
 */
export function SituationEffectBar({ card, effects, onInspect, broadcast }: SituationEffectBarProps) {
  const [hovered, setHovered] = useState<DetailTarget | null>(null);
  const [focused, setFocused] = useState<DetailTarget | null>(null);
  const tooltipId = useId();

  if (!effects?.length) return null;

  const current = (target: DetailTarget | null) => target?.source === card.instanceId
    ? effects.find(effect => effect.id === target.effectId)
    : undefined;
  const activeEffect = current(hovered) ?? current(focused);
  const orderedEffects = [...effects].sort(compareEffects);
  const hideDetail = () => { setHovered(null); setFocused(null); };
  const inspect = () => { hideDetail(); onInspect(card); };
  const thumbUrl = resolveCardImageUrl({ definitionId: card.definitionId, cardType: 'situation' });

  return (
    <section
      className="situation-effect-bar"
      aria-label="局势公共效果"
      onMouseLeave={() => setHovered(null)}
      onKeyDown={event => {
        if (event.key === 'Escape' && activeEffect) hideDetail();
      }}
    >
      <button
        type="button"
        className="situation-effect-bar__source"
        title={`${card.name} · 点击查看局势原卡`}
        aria-label={`查看当前局势原卡：${card.name}`}
        onClick={inspect}
      >
        <span className="situation-effect-bar__thumb" aria-hidden="true">
          <FdImage src={thumbUrl} alt="" />
        </span>
        <span className="situation-effect-bar__source-copy">
          <span className="situation-effect-bar__heading">局势效果</span>
          <strong className="situation-effect-bar__card-name">{card.name}</strong>
        </span>
      </button>

      <div className="situation-effect-bar__divider" aria-hidden="true" />

      <ul className="situation-effect-bar__list">
        {orderedEffects.map((effect, index) => {
          const statusLabel = STATUS_LABELS[effect.status];
          const isCurrent = activeEffect?.id === effect.id;
          const startsHistory = index > 0 && effect.status === 'resolved' && orderedEffects[index - 1]?.status !== 'resolved';
          return (
            <li key={effect.id} className={`situation-effect-bar__item${startsHistory ? ' situation-effect-bar__item--history-start' : ''}`}>
              <button
                type="button"
                className={[
                  'situation-effect-bar__effect',
                  `situation-effect-bar__effect--${effect.kind}`,
                  `situation-effect-bar__effect--status-${effect.status}`,
                  isCurrent ? 'is-hovered' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                title={`${effect.detail} · ${statusLabel} · 点击查看原卡`}
                aria-label={`查看${card.name}：${effect.label}（${statusLabel}）`}
                aria-describedby={isCurrent ? tooltipId : undefined}
                onMouseEnter={() => setHovered({ source: card.instanceId, effectId: effect.id })}
                onFocus={() => setFocused({ source: card.instanceId, effectId: effect.id })}
                onBlur={() => setFocused(prev => prev?.effectId === effect.id ? null : prev)}
                onClick={inspect}
              >
                <span className="situation-effect-bar__dot" aria-hidden="true" />
                <SituationEffectIcon kind={effect.kind} />
                <span className="situation-effect-bar__label">{effect.label}</span>
                <small className="situation-effect-bar__status">{statusLabel}</small>
              </button>
            </li>
          );
        })}
      </ul>
      {broadcast}

      {activeEffect && (
        <div
          id={tooltipId}
          role="tooltip"
          className={`situation-effect-bar__popover situation-effect-bar__popover--${activeEffect.kind}`}
        >
          <div className="situation-effect-bar__popover-head">
            <span className="situation-effect-bar__popover-kind">{KIND_LABELS[activeEffect.kind]}</span>
            <strong className="situation-effect-bar__popover-title">{activeEffect.label}</strong>
            <span className={`situation-effect-bar__popover-status is-${activeEffect.status}`}>
              {STATUS_LABELS[activeEffect.status]}
            </span>
          </div>
          <p className="situation-effect-bar__popover-detail">{activeEffect.detail}</p>
          <div className="situation-effect-bar__popover-foot">
            <span>来源：{card.name}</span>
            <span>点击查看完整原卡</span>
          </div>
        </div>
      )}
    </section>
  );
}
