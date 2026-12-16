import { useId } from 'react';
import type { MatchRoomProjection } from '@fd/rules/match-room';

type Pool = NonNullable<MatchRoomProjection['eventPool']>;
const supportedIds = [
  'event-set.moon_holy_grail',
  'event-set.witch_on_the_holy_night',
  'event-set.midsummer',
] as const;

export function canOfferEventPool(pool: Pool | undefined, id: string) {
  return supportedIds.some(allowed => allowed === id) && Boolean(pool?.options.some(option => option.id === id));
}

export function EventPoolPicker({pool, canEdit, pendingId, error, onSelect}: {
  pool?: Pool;
  canEdit: boolean;
  pendingId?: string;
  error?: string;
  onSelect: (id: string) => void;
}) {
  const heading = useId();
  const description = useId();
  const options = supportedIds.flatMap(id => {
    const known = pool?.options.find(option => option.id === id);
    return known ? [known] : [];
  });
  const editable = canEdit && pool?.editable === true;
  const selected = options.find(option => option.id === pool?.selectedId);
  return (
    <section className="fd-peri-panel fd-peri-event-pool" aria-labelledby={heading}>
      <div className="fd-peri-event-pool__header">
        <div>
          <p className="fd-peri-event-pool__eyebrow">圣杯战争 · 房间设定</p>
          <h2 id={heading}>事件牌池</h2>
        </div>
        <span className="fd-peri-event-pool__status" role="status">
          {selected ? '已选 · ' + selected.name : pool ? '未选用本期牌池' : '暂不可设置'}
        </span>
      </div>
      <p id={description} className="fd-peri-event-pool__help">
        {!pool ? '当前房间未提供牌池设置，原有开局流程不受影响。'
          : !options.length ? '当前房间没有提供本期牌池，仍可沿用房间现有设置。'
            : editable ? '开始选人后锁定。未调整时沿用房间现有设置。'
              : '仅房主可在选人前更改；全员使用同一套事件牌。'}
      </p>
      {!!options.length && (
        <ul className="fd-peri-event-pool__choices" aria-label="本期牌池" aria-describedby={description}>
          {options.map((option, index) => {
            const chosen = selected?.id === option.id;
            const pending = pendingId === option.id;
            const content = (
              <>
                <span className="fd-peri-event-pool__seal" aria-hidden="true">
                  <svg viewBox="0 0 28 28" width="28" height="28" fill="none" stroke="currentColor">
                    <circle cx="14" cy="14" r="11" strokeOpacity=".45"/>
                    <path d="M14 3 22 14 14 25 6 14Z" strokeOpacity=".65"/>
                    {index === 0 ? <path d="M12 8a6 6 0 1 0 8 8 7 7 0 0 1-8-8Z" />
                      : index === 1 ? <path d="m14 8 1.5 4.5L20 14l-4.5 1.5L14 20l-1.5-4.5L8 14l4.5-1.5Z"/>
                        : <><circle cx="14" cy="14" r="3"/><path d="M14 5v5m0 8v5M5 14h5m8 0h5"/></>}
                  </svg>
                </span>
                <span className="fd-peri-event-pool__entry">
                  <strong>{option.name}</strong>
                  <span>牌库 {option.cardCount} 张</span>
                </span>
                {chosen && <span className="fd-peri-event-pool__stamp" aria-hidden="true">已选</span>}
                {pending && <span className="fd-peri-event-pool__stamp is-syncing" aria-hidden="true">同步中</span>}
              </>
            );
            return (
              <li key={option.id}>
                {editable ? (
                  <button type="button" className="fd-peri-event-pool__choice"
                    aria-pressed={chosen} aria-label={option.name + ' · 牌库 ' + option.cardCount + ' 张'}
                    aria-disabled={pendingId ? true : undefined} onClick={() => !pendingId && !chosen && onSelect(option.id)}>
                    {content}
                  </button>
                ) : <div className="fd-peri-event-pool__choice is-readonly" data-selected={chosen || undefined}>{content}</div>}
              </li>
            );
          })}
        </ul>
      )}
      {pendingId && <p className="fd-peri-event-pool__sync" role="status">等待房间确认…</p>}
      {error && <p className="fd-peri-event-pool__error" role="alert">{error}</p>}
    </section>
  );
}
