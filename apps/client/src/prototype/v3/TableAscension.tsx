import { isHiddenSecretCard } from './f05d/f05d-card-meta';
import { useEffect, useRef, useState } from 'react';
import type { ProjectedVisualEvent } from '@fd/rules/match-session';
import type { ClientAvailableAction, InspectableCard } from '../../state/playtest-fixture-loader';
import './table-ascension.css';

type Status = 'unlocked' | 'ready' | 'used';
const labels: Record<Status, string> = { unlocked:'已解锁', ready:'可发动', used:'已使用' };

function usageKeys(card: InspectableCard) {
  const hits = (card.abilityUsageStates ?? []).filter(a => a.state === 'used_this_round' || a.state === 'exhausted_for_match')
    .map(a => a.abilityId + ':' + a.state);
  if (card.playLifecycle === 'exhausted_for_round' || card.playLifecycle === 'exhausted_for_match') hits.push(card.playLifecycle);
  if (card.zone === 'attack_area') hits.push('attack_area');
  return hits;
}

export function ascensionStatus(card: InspectableCard, actions: readonly ClientAvailableAction[]): Status {
  if (actions.some(action => {
    const cmd = action.backendCommand;
    return cmd && 'cardInstanceId' in cmd && cmd.cardInstanceId === card.instanceId &&
      (cmd.type === 'activate_ability' || cmd.type === 'stage_attack_card' || cmd.type === 'play_card' || cmd.type === 'resolve_response');
  })) return 'ready';
  return usageKeys(card).length ? 'used' : 'unlocked';
}

export function TableAscensionSlot({cards, actions, inspect}: {
  cards: readonly InspectableCard[];
  actions: readonly ClientAvailableAction[];
  inspect: (card: InspectableCard) => void;
}) {
  const visible = cards.filter(card => card.masterSkillKind === 'ascension' && !isHiddenSecretCard(card));
  if (!visible.length) return null;
  return <div className="table-ascension-slot" aria-label="御主升华">
    {visible.map(card => {
      const status = ascensionStatus(card, actions);
      return <button className="table-ascension-token" key={card.instanceId} type="button" data-ascension-status={status}
        aria-label={'查看升华技 '+card.name+'，'+labels[status]} title={card.name+' · '+labels[status]} onClick={() => inspect(card)}>
        <i aria-hidden="true">◇</i> 升华 <small>{labels[status]}</small>
      </button>;
    })}
  </div>;
}

export class AscensionEffectsCursor {
  private seq: number | undefined;
  private seen = new Set<string>();

  ingest(cards: readonly InspectableCard[], events: readonly ProjectedVisualEvent[], cursor: number | undefined) {
    const latest = cursor ?? events.reduce((seq,e) => Math.max(seq,e.seq),0);
    const previous = this.seq;
    const reset = previous !== undefined && latest < previous;
    this.seq = latest;
    if (reset) this.seen.clear();
    let used: InspectableCard | undefined;
    for (const ev of [...events].sort((a,b)=>a.seq-b.seq)) {
      if (ev.kind !== 'master_ascension_used' || ev.seq > latest || this.seen.has(ev.eventId)) continue;
      this.seen.add(ev.eventId);
      if (this.seen.size > 128) this.seen.delete(this.seen.values().next().value!);
      if (previous !== undefined && !reset && ev.seq > previous) used = cards.find(c=>c.instanceId===ev.cardInstanceId) ?? used;
    }
    return { card:used, reset };
  }
}

export function TableAscensionVfx({cardsById, events, latest, playedEvent, speed}: {
  cardsById: ReadonlyMap<string, InspectableCard>;
  events?: readonly ProjectedVisualEvent[];
  playedEvent?: ProjectedVisualEvent;
  latest?: number;
  speed: number;
}) {
  const tracker = useRef(new AscensionEffectsCursor());
  const [pulse,setPulse] = useState<{ cardId:string; serial:number }>();
  const serial = useRef(0);
  useEffect(() => {
    const visible = [...cardsById.values()].filter(card => card.masterSkillKind === 'ascension' && !isHiddenSecretCard(card));
    if (events===undefined) {
      const card = playedEvent && visible.find(c=>c.instanceId===playedEvent.cardInstanceId);
      setPulse(speed && card ? {cardId:card.instanceId,serial:++serial.current} : undefined);
      return;
    }
    const {card,reset} = tracker.current.ingest(visible,events,latest);
    if (reset || !speed) setPulse(undefined);
    else if (card) setPulse({cardId:card.instanceId,serial:++serial.current});
  }, [cardsById,events,latest,playedEvent,speed]);
  useEffect(() => {
    if (!pulse || !speed) return;
    const timer = window.setTimeout(() => setPulse(undefined),660/speed);
    return () => window.clearTimeout(timer);
  }, [pulse,speed]);
  const face = pulse && cardsById.get(pulse.cardId);
  if (!speed || !pulse || !face || isHiddenSecretCard(face)) return null;
  return <div className="table-ascension-vfx" key={pulse.serial} data-vfx="ascension" aria-hidden="true">
    <i /> <span>升华</span> <b>{face.name}</b>
  </div>;
}
