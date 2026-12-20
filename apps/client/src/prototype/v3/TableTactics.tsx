import './table-tactic-details.css';
import { FdImage } from '../../components/FdImage';
import type { ClientAvailableAction, InspectableCard } from '../../state/playtest-fixture-loader';
import { interactionFace } from './target-choice-display';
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
  effect?: string;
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
      const card = cardId && (!action.sourceCardInstanceId || action.sourceCardInstanceId === cardId)
        ? interactionFace(cards.get(cardId), action.ownerPlayerId) : undefined;
      const event = cmd.type === 'activate_ability' ? cmd.eventSource : undefined;
      const hidden = Boolean(cardId && !card && !event);
      const group = cmd.type === 'use_ruler_seal_binding' || (cardId && sealIds.has(cardId)) || card?.cardType === '令咒'
        ? 'seal' : cardId && (masterIds.has(cardId) || card?.masterSkillKind) ? 'master' : 'card';
      const attack = event?.attackInstanceId ? interactionFace(cards.get(event.attackInstanceId), action.ownerPlayerId) : undefined;
      const context = event ? [event.name, locations?.get(event.locationId),
        attack?.name].filter(Boolean) : [];
      // The adapters already format the authorized ability clause, not the
      // whole card. Split only the known heading for typography; never parse
      // printed rules for a fee or a condition (a card may have many skills).
      const heading = card && '发动「' + card.name + '」';
      const hasClause = heading && action.label.startsWith(heading + '：');
      const effect = hasClause ? action.abilityLabel?.trim() || action.label.slice(heading.length + 1).trim() : undefined;
      // Event action sources are virtual, not hidden physical cards. Do not use
      // the generic action label (which can contain the virtual source/ability ID).
      const title = event && !card ? '发动事件' : effect ? card?.name : action.abilityLabel ?? action.label;
      return [{ key: commandKey(action), group, source, cardId, card, action, effect,
        label: hidden ? '暗置牌的可用行动' : [title, ...context].join(' · ') }];
    }),
  );
  const totals = new Map<string, number>();
  const seen = new Map<string, number>();
  const effectCounts = new Map<string, number>();
  for (const entry of entries) {
    if (!entry.card || !entry.effect) continue;
    const k = JSON.stringify([entry.group,entry.label,entry.effect]);
    effectCounts.set(k,(effectCounts.get(k) ?? 0)+1);
  }
  for (const {group, label} of entries) {
    const key = group + ':' + label;
    totals.set(key, (totals.get(key) ?? 0) + 1);
  }
  return entries.map(entry => {
    const key = entry.group + ':' + entry.label;
    if ((totals.get(key) ?? 0) <= 1) return entry;
    if (entry.card && entry.effect && effectCounts.get(JSON.stringify([entry.group,entry.label,entry.effect])) === 1) {
      return {...entry,label:entry.label+' · '+entry.effect};
    }
    const ordinal = (seen.get(key) ?? 0) + 1;
    seen.set(key, ordinal);
    return { ...entry, label: entry.label + ' · 选项 ' + ordinal };
  });
}

// A normal-play price (currentManaCost / cost) is not an activation
// quote. This contract supplies variable bounds only, with no currency.
function tacticFacts(entry: TacticEntry, variables?: Readonly<Record<string, number>>) {
  const { minTargets: min, maxTargets: max, backendCommand: cmd } = entry.action;
  const facts: string[] = [];
  if (min !== undefined && max !== undefined) {
    facts.push('目标 ' + (min === max ? min : min + '～' + max));
  } else if (min !== undefined) facts.push('目标至少 ' + min);
  else if (max !== undefined) facts.push('目标至多 ' + max);
  if (cmd?.type === 'activate_ability' && cmd.variableCosts?.length) {
    const amounts = cmd.variableCosts.map(cost => {
      const selected = variables?.[cost.name] ?? cost.min;
      return Math.min(cost.max, Math.max(cost.min, selected));
    });
    facts.push('本次选择 ' + amounts.join(' / '));
  }
  return facts.join(' · ');
}

export function TacticDetails({ entry, variables }: {
  entry: TacticEntry;
  variables?: Readonly<Record<string, number>>;
}) {
  if (!interactionFace(entry.card, entry.action.ownerPlayerId)) return null;
  const facts = tacticFacts(entry, variables);
  if (!entry.effect && !facts) return null;
  return (
    <span className="table-tactic-details">
      {entry.effect && <span className="table-tactic-effect">{entry.effect}</span>}
      {facts && <span className="table-tactic-facts">{facts}</span>}
    </span>
  );
}

const sourceLabels = { skills: '前往技能区', special: '翻开专属牌区', residual: '前往留场牌' };

export function TacticLink({ entry, onLocate }: { entry: TacticEntry; onLocate: (entry: TacticEntry) => void }) {
  if (entry.source === 'phase' || !entry.card || !interactionFace(entry.card, entry.action.ownerPlayerId)) return null;
  return (
    <button type="button" className="table-tactic-link" onClick={() => onLocate(entry)}
      aria-description={[entry.effect, tacticFacts(entry)].filter(Boolean).join('；') || undefined}
      aria-label={sourceLabels[entry.source] + '：' + entry.label}>
      {entry.card?.imageUrl ? <FdImage alt="" src={entry.card.imageUrl} /> : <span aria-hidden="true" className="table-tactic-placeholder">✦</span>}
      <span className="table-tactic-label">
        {!entry.effect && entry.card.name !== entry.label && <small>{entry.card.name}</small>}
        <strong>{entry.label}</strong>
        <TacticDetails entry={entry} />
      </span>
      <span className="table-tactic-locate" aria-hidden="true">↗</span>
    </button>
  );
}
