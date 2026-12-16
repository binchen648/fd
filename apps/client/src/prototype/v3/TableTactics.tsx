import { FdImage } from '../../components/FdImage';
import type { ClientAvailableAction, InspectableCard } from '../../state/playtest-fixture-loader';
import { isHiddenSecretCard } from './f05d/f05d-card-meta';
import { commandKey, type routeTableActions } from './table-action-owners';

export const tacticGroups = [
  ['seal', '令咒'],
  ['master', '御主'],
  ['card', '卡牌'],
] as const;
export type TacticGroup = typeof tacticGroups[number][0];
export type TacticSource = 'phase' | 'skills' | 'special' | 'residual';
export interface TacticEntry {
  key: string;
  group: TacticGroup;
  source: TacticSource;
  cardId?: string;
  card?: InspectableCard;
  label: string;
  action: ClientAvailableAction;
}

export function buildTactics(
  owners: Pick<ReturnType<typeof routeTableActions>, TacticSource>,
  cards: ReadonlyMap<string, InspectableCard>,
  sealIds: ReadonlySet<string>,
  masterIds: ReadonlySet<string>,
  locations?: ReadonlyMap<string, string>,
): TacticEntry[] {
  const entries: TacticEntry[] = (['phase', 'skills', 'special', 'residual'] as const).flatMap(source =>
    owners[source].flatMap(action => {
      const cmd = action.backendCommand;
      if (cmd?.type !== 'activate_ability' && cmd?.type !== 'use_ruler_seal_binding') return [];
      const cardId = 'cardInstanceId' in cmd ? cmd.cardInstanceId : action.sourceCardInstanceId;
      const projected = cardId ? cards.get(cardId) : undefined;
      const hidden = projected && isHiddenSecretCard(projected);
      const card = hidden ? undefined : projected;
      const group = cmd.type === 'use_ruler_seal_binding' || (cardId && sealIds.has(cardId)) || card?.cardType === '令咒'
        ? 'seal' : cardId && (masterIds.has(cardId) || card?.masterSkillKind) ? 'master' : 'card';
      const event = cmd.type === 'activate_ability' ? cmd.eventSource : undefined;
      const attack = event?.attackInstanceId ? cards.get(event.attackInstanceId) : undefined;
      const context = !hidden && event ? [event.name, locations?.get(event.locationId),
        attack && !isHiddenSecretCard(attack) ? attack.name : undefined].filter(Boolean) : [];
      return [{ key: commandKey(action), group, source, cardId, card, action,
        label: hidden ? '暗置牌的可用行动' : [action.abilityLabel ?? action.label, ...context].join(' · ') }];
    }),
  );
  const totals = new Map<string, number>();
  const seen = new Map<string, number>();
  for (const {group, label} of entries) {
    const key = group + ':' + label;
    totals.set(key, (totals.get(key) ?? 0) + 1);
  }
  return entries.map(entry => {
    const key = entry.group + ':' + entry.label;
    if ((totals.get(key) ?? 0) <= 1) return entry;
    const ordinal = (seen.get(key) ?? 0) + 1;
    seen.set(key, ordinal);
    return { ...entry, label: entry.label + ' · 选项 ' + ordinal };
  });
}

const sourceLabels = { skills: '前往技能区', special: '翻开专属牌区', residual: '前往留场牌' };

export function TacticLink({ entry, onLocate }: { entry: TacticEntry; onLocate: (entry: TacticEntry) => void }) {
  if (entry.source === 'phase') return null;
  return (
    <button type="button" className="table-tactic-link" onClick={() => onLocate(entry)}
      aria-label={sourceLabels[entry.source] + '：' + entry.label}>
      {entry.card?.imageUrl ? <FdImage alt="" src={entry.card.imageUrl} /> : <span aria-hidden="true" className="table-tactic-placeholder">✦</span>}
      <span className="table-tactic-label">
        {entry.card && entry.card.name !== entry.label && <small>{entry.card.name}</small>}
        <strong>{entry.label}</strong>
      </span>
      <span className="table-tactic-locate" aria-hidden="true">↗</span>
    </button>
  );
}
