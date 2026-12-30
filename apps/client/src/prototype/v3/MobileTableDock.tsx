import type { ReactNode } from 'react';
import type { ClientAvailableAction, InspectableCard } from '../../state/playtest-fixture-loader';
import { FdImage } from '../../components/FdImage';
import { isHiddenSecretCard } from './f05d/f05d-card-meta';
import './mobile-table.css';

const tabPaths = {
  hand: 'M5 17 1 6l5-2m13 13 4-11-5-2M7 3h10v18H7z M12 8l3 4-3 4-3-4z',
  skills: 'M12 1l3 8 8 3-8 3-3 8-3-8-8-3 8-3z M4 4l1 1m14 14 1 1M4 20l1-1M19 5l1-1',
  master: 'M12 22C3 18 4 11 4 5l8-3 8 3c0 6 1 13-8 17z M12 6l3 5-3 6-3-6z',
  log: 'M6 3h15l-2 14H7M6 3 4 17c-4 0-3 4 0 4h13l2-4M10 8h7m-8 4h6',
};

export function MobileDockIcon({ tab, art }: { tab: keyof typeof tabPaths; art?: string }) {
  return <span className="mt-icon" aria-hidden="true">
    {art ? <FdImage src={art} alt="" /> :
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
        <path d={tabPaths[tab]} />
      </svg>}
  </span>;
}

interface DockProps {
  avatar?: string;
  name: string;
  score: ReactNode;
  mana: ReactNode;
  manaValue: number;
  manaCap?: number;
  seals: number;
  counters: readonly string[];
  onProfile: () => void;
  cards: InspectableCard[];
  entries?: readonly {cardInstanceId: string; faceDown: boolean}[];
  additional: number;
  inspect: (card: InspectableCard) => void;
  cancel?: ClientAvailableAction;
  undo?: ClientAvailableAction;
  confirm?: ClientAvailableAction;
  skip?: ClientAvailableAction;
  pass?: ClientAvailableAction;
  dispatch: (action: ClientAvailableAction) => void;
  pending: boolean;
  decision: ReactNode;
  busy: boolean;
  endLabel?: string;
  endTurn: () => void;
  spectator: boolean;
}

/** Only the owning projection can populate the tray. Keep the map and hand mounted during staging. */
export function MobileTableDock(p: DockProps) {
  const staged = p.cards.length > 0;
  const secondary = staged ? p.cancel : p.undo;
  const pass = p.pass;
  const primary = staged ? p.confirm : p.skip;
  const disabled = p.busy || p.pending || p.spectator;
  return <>
    <button type="button" className="mt-profile" aria-label={['查看' + p.name + '的公开信息', ...p.counters].join('，')} onClick={p.onProfile}>
      {p.avatar && <FdImage src={p.avatar} alt="" />}
      <strong>{p.name}</strong>
      <span className="mt-resources">{p.mana}</span>
      {p.manaCap !== undefined && p.manaCap > 0 &&
        <meter className="mt-meter" aria-hidden="true" min={0} max={p.manaCap} value={p.manaValue} />}
      <span className="mt-totals"><span>战果 {p.score}</span>
        <span className="mt-seals">令咒 {p.seals}</span>
      </span>
      {p.counters.length > 0 && <span className="mt-counters" title={p.counters.join(' · ')}>
        {p.counters.map((label, index) => (
          <span key={index}>
            {label}
            {p.counters.length > 1 && <i aria-hidden="true">{index + 1}/{p.counters.length}</i>}
          </span>
        ))}
      </span>}
    </button>
    <section className="mt-tray v3-commit-tray" aria-label="暂存与行动控制区">
      {p.spectator ? <span>观战模式</span> : p.pending ? <div className="mt-decision">{p.decision}</div> : <>
        {staged && <>
          <div className="mt-summary" aria-live="polite">暂存攻击　{p.cards.length - p.additional}/2{p.additional > 0 && '　追加 ' + p.additional}</div>
          <div className="mt-cards">
            {p.cards.map(card => {
              const face = p.entries?.find(e => e.cardInstanceId === card.instanceId)?.faceDown;
              const hidden = isHiddenSecretCard(card);
              const mode = face === undefined ? '—' : face ? '暗置' : '明置';
              const title = hidden ? '暗置卡牌' : card.name;
              return <button type="button" key={card.instanceId} data-staged-card-id={card.instanceId}
                aria-label={mode + ' · ' + title} onClick={() => p.inspect(card)} disabled={hidden}>
                {!hidden && card.imageUrl && <FdImage src={card.imageUrl} alt="" />}
                <small>{mode}</small><strong>{title}</strong>
              </button>;
            })}
          </div>
        </>}
        {!staged && pass && <button type="button" disabled={disabled} onClick={()=>p.dispatch(pass)}>{pass.label}</button>}
        <div className="mt-actions">
          {secondary && <button type="button" disabled={disabled} onClick={()=>p.dispatch(secondary)}
            data-testid={staged ? 'mobile-action-cancel-staged' : 'mobile-action-undo-step'}>{staged ? '撤回' : secondary.label}</button>}
          {primary ? <button type="button" className="mt-primary" disabled={disabled}
            data-testid={staged ? 'mobile-action-confirm-staged' : 'mobile-dock-quick-action'}
            onClick={()=>p.dispatch(primary)}>{staged ? '确认打出' : primary.label}</button>
            : !staged && p.endLabel && <button type="button" className="mt-primary" disabled={disabled}
              data-testid="mobile-dock-quick-action" onClick={p.endTurn}>{p.endLabel}</button>}
        </div>
        {!staged && !primary && !p.endLabel && !pass && !secondary && <span>等待行动</span>}
      </>}
    </section>
  </>;
}
