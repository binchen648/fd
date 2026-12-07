import { FdImage } from '../components/FdImage';
import type { CSSProperties } from 'react';

import type {
  ParticipantRoleStatus,
  PrototypeCardItem,
  PrototypeEventItem,
  PrototypeLocationNode,
  PrototypeOccupant,
  ZoneCombatStatus,
} from './prototype-types';

export interface LocationCardNodeProps {
  location: PrototypeLocationNode;
  occupantsById: ReadonlyMap<string, PrototypeOccupant>;
  selected: boolean;
  isLegalDropTarget: boolean;
  isDragHovered: boolean;
  justLanded: boolean;
  isNewlySpawned: boolean;
  density: 'spacious' | 'standard' | 'compact';
  style?: CSSProperties;
  onSelectLocation: (locationId: string) => void;
  onHoverCard: (card: PrototypeCardItem | null) => void;
  onRemoveLocation?: (locationId: string) => void;
}

const COMBAT_STATUS_META: Record<
  ZoneCombatStatus,
  { symbol: string; label: string; className: string }
> = {
  calm: { symbol: '○', label: '平稳驻留', className: 'is-calm' },
  engaged: { symbol: '⚔', label: '交战锁定', className: 'is-engaged' },
  resolving: { symbol: '◈', label: '战力结算中', className: 'is-resolving' },
  resolved_victory: { symbol: '♛', label: '胜负已分', className: 'is-victory' },
};

const ROLE_BADGE_META: Record<
  ParticipantRoleStatus,
  { icon: string; text: string; className: string }
> = {
  resident: { icon: '●', text: '驻留', className: 'role-resident' },
  participant: { icon: '⚔', text: '参战', className: 'role-participant' },
  defeated_in_round: { icon: '✕', text: '本回合败北·仍参战', className: 'role-defeated' },
  victor: { icon: '♛', text: '胜者', className: 'role-victor' },
  eliminated_spectator: { icon: '⊘', text: '已淘汰·观战', className: 'role-eliminated' },
};

function eventToInspectableCard(event: PrototypeEventItem): PrototypeCardItem {
  return {
    id: event.id,
    name: event.name,
    cardType: `战场事件牌 · +${event.rewardVp} VP`,
    attribute: '特殊',
    timing: '战斗结算 / 事件',
    keywords: ['事件牌', `战果 +${event.rewardVp}`],
    rulesTextZh: event.summaryZh,
    imageUrl: event.imageUrl,
    playableTargetCategories: [],
  };
}

export function LocationCardNode({
  location,
  occupantsById,
  selected,
  isLegalDropTarget,
  isDragHovered,
  justLanded,
  isNewlySpawned,
  density,
  style,
  onSelectLocation,
  onHoverCard,
  onRemoveLocation,
}: LocationCardNodeProps) {
  const statusMeta = COMBAT_STATUS_META[location.combatStatus];
  const nodeClasses = [
    'bp-loc',
    `bp-loc--${location.category}`,
    `bp-loc--density-${density}`,
    `bp-loc--${statusMeta.className}`,
    selected ? 'is-selected' : '',
    isLegalDropTarget ? 'is-drop-legal' : '',
    isDragHovered ? 'is-drop-hovered' : '',
    justLanded ? 'is-just-landed' : '',
    isNewlySpawned ? 'is-spawning' : '',
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <article
      data-bp-location-id={location.id}
      aria-label={`地点：${location.name}`}
      style={style}
      className={nodeClasses}
      onClick={() => onSelectLocation(location.id)}
    >
      {location.imageUrl ? (
        <FdImage className='bp-loc__bg' src={location.imageUrl} alt='' />
      ) : null}
      <span className='bp-loc__scrim' aria-hidden='true' />
      <span className='bp-loc__frame' aria-hidden='true' />

      {/* Restrained Landing Pulse + 6 Fading Motes on Card Play */}
      {justLanded ? (
        <span className='bp-loc__landing-fx' aria-hidden='true'>
          <span className='bp-loc__landing-ring' />
          <i className='bp-mote bp-mote--1' />
          <i className='bp-mote bp-mote--2' />
          <i className='bp-mote bp-mote--3' />
          <i className='bp-mote bp-mote--4' />
          <i className='bp-mote bp-mote--5' />
          <i className='bp-mote bp-mote--6' />
        </span>
      ) : null}

      <header className='bp-loc__head'>
        <div className='bp-loc__title-group'>
          <div className='bp-loc__eyebrow'>
            <span className='bp-loc__code'>{location.code}</span>
            <span className={`bp-loc__type-pill ${location.isBattlefield ? 'is-bf' : 'is-non-bf'}`}>
              {location.category === 'special'
                ? '✦ 特殊领域'
                : location.isBattlefield
                  ? '战场'
                  : '非战场'}
            </span>
            {location.isMockExtension ? (
              <span className='bp-loc__mock-tag'>模拟扩展</span>
            ) : null}
          </div>
          <h3>{location.name}</h3>
          {density !== 'compact' ? <p className='bp-loc__sub'>{location.subtitle}</p> : null}
        </div>

        <div className='bp-loc__badges'>
          <span className={`bp-loc__combat-badge ${statusMeta.className}`}>
            <b aria-hidden='true'>{statusMeta.symbol}</b>
            {location.isBattlefield ? statusMeta.label : '非交战区'}
          </span>
          <span className='bp-loc__cap'>{location.capacityLabel}</span>
          {location.contestVp !== undefined ? (
            <span className='bp-loc__vp'>竞争 +{location.contestVp} VP</span>
          ) : null}
          {location.reconVp !== undefined ? (
            <span className='bp-loc__vp'>侦查 +{location.reconVp} VP</span>
          ) : null}
          {onRemoveLocation && location.isMockExtension ? (
            <button
              type='button'
              className='bp-loc__remove-btn'
              title='移除此模拟地点'
              aria-label={`移除地点 ${location.name}`}
              onClick={(event) => {
                event.stopPropagation();
                onRemoveLocation(location.id);
              }}
            >
              ×
            </button>
          ) : null}
        </div>
      </header>

      <div className='bp-loc__body'>
        {/* Terrain / Workshop Bonus Slots */}
        {location.slots?.length ? (
          <div className='bp-loc__slots' aria-label={location.slotGroupLabel ?? '地点修正槽'}>
            <span className='bp-loc__section-label'>{location.slotGroupLabel}</span>
            <div className='bp-loc__slot-list'>
              {location.slots.map((slot, index) => {
                const occ = slot.occupantPlayerId
                  ? occupantsById.get(slot.occupantPlayerId)
                  : undefined;
                return (
                  <span
                    key={`${location.id}-slot-${index}`}
                    className={`bp-slot${occ ? ' is-filled' : ''}`}
                  >
                    <b>{slot.bonusLabel}</b>
                    <small>{occ ? `P${occ.seat}` : '空'}</small>
                  </span>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Event Cards */}
        {location.events.length ? (
          <div className='bp-loc__events'>
            <span className='bp-loc__section-label'>驻场事件</span>
            <div className='bp-loc__event-list'>
              {location.events.map((ev) => (
                <button
                  key={ev.id}
                  type='button'
                  className='bp-event-chip'
                  onClick={(e) => {
                    e.stopPropagation();
                    onHoverCard(eventToInspectableCard(ev));
                  }}
                  onMouseEnter={() => onHoverCard(eventToInspectableCard(ev))}
                >
                  <FdImage src={ev.imageUrl} alt='' />
                  <span>
                    <strong>{ev.name}</strong>
                    <small>+{ev.rewardVp} VP</small>
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>

      {/* Occupant Presence & Multi-Cue Combat Status */}
      <footer className='bp-loc__footer'>
        <div className='bp-loc__occupants'>
          {location.occupantIds.length === 0 ? (
            <span className='bp-loc__empty-occ'>尚无御主驻留</span>
          ) : (
            location.occupantIds.map((id) => {
              const occ = occupantsById.get(id);
              if (!occ) return null;
              const roleMeta = ROLE_BADGE_META[occ.status];
              return (
                <span
                  key={occ.playerId}
                  className={`bp-occ-pill ${roleMeta.className}${occ.isSelf ? ' is-self' : ''}`}
                  title={`${occ.playerName}（${occ.servantName}）— ${roleMeta.text}`}
                >
                  <FdImage src={occ.portraitUrl} alt='' />
                  <span className='bp-occ-pill__meta'>
                    <strong>
                      {occ.isSelf ? '你' : occ.playerName}
                      {occ.totalPower !== undefined ? ` · 威${occ.totalPower}` : ''}
                    </strong>
                    <small>
                      {roleMeta.icon} {roleMeta.text}
                    </small>
                  </span>
                </span>
              );
            })
          )}
        </div>

        {/* Cards Played into this Location during Prototype Interaction */}
        {location.playedCards.length > 0 ? (
          <div className='bp-loc__played' aria-label={`${location.name}已打出卡牌`}>
            {location.playedCards.map((card, idx) => (
              <span
                key={`${card.id}-${idx}`}
                className='bp-played-tag'
                onMouseEnter={() => onHoverCard(card)}
              >
                ✦ {card.name}
                {card.power !== undefined ? ` (威${card.power})` : ''}
              </span>
            ))}
          </div>
        ) : null}

        {isLegalDropTarget ? (
          <span className='bp-loc__drop-hint'>
            {isDragHovered ? '✦ 松开以部署卡牌至此区域' : '◇ 合法目标区域'}
          </span>
        ) : null}
      </footer>
    </article>
  );
}
