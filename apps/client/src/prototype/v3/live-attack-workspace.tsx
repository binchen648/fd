import type { ClientAvailableAction, InspectableCard } from '../../state/playtest-fixture-loader';

export interface CardStageActions {
  faceUp?: ClientAvailableAction;
  faceDown?: ClientAvailableAction;
  hasDualMode: boolean;
}

/**
 * Pure authoritative lookup of per-card face-up / face-down staging actions.
 * Never infers legality locally; strictly reflects Runtime `availableActions`.
 */
export function resolveCardStageActions(
  actions: ReadonlyArray<ClientAvailableAction>,
  cardInstanceId: string,
): CardStageActions {
  const matching = actions.filter(
    (action) =>
      (action.backendCommand?.type === 'stage_attack_card' || action.backendCommand?.type === 'play_card') &&
      action.sourceCardInstanceId === cardInstanceId,
  );
  const faceUp = matching.find(
    (action) =>
      (action.backendCommand?.type === 'stage_attack_card' || action.backendCommand?.type === 'play_card') &&
      !action.backendCommand.faceDown,
  );
  const faceDown = matching.find(
    (action) =>
      (action.backendCommand?.type === 'stage_attack_card' || action.backendCommand?.type === 'play_card') &&
      Boolean(action.backendCommand.faceDown),
  );
  return {
    faceUp,
    faceDown,
    hasDualMode: Boolean(faceUp && faceDown),
  };
}

export function V3MasterAttackCards({ cards, actions, onDispatch, onInspect }: {
  cards: InspectableCard[];
  actions: ClientAvailableAction[];
  onDispatch: (action: ClientAvailableAction) => void;
  onInspect: (card: InspectableCard) => void;
}) {
  if (!cards.length) return null;
  return <div className="v3-master-attack-cards" aria-label="御主可打出技能牌">
    {cards.map(card => {
      const { faceUp, faceDown, hasDualMode } = resolveCardStageActions(actions, card.instanceId);
      const singleAction = faceUp ?? faceDown;
      return <div className="v3-master-attack-card" key={card.instanceId}>
        <button type="button" className="v3-master-attack-card__inspect" aria-label={`查看御主技能 ${card.name}`} onClick={() => onInspect(card)}>
          {card.imageUrl && <img src={card.imageUrl} alt="" />}
          <span>{card.name}<small>{card.cost !== undefined ? `费 ${card.cost}` : ''}{card.power !== undefined ? ` · 威 ${card.power}` : ''}</small></span>
        </button>
        {hasDualMode ? (
          <div className="v3-master-attack-card__dual">
            <button type="button" className="v3-wb-btn is-secondary" onClick={() => faceUp && onDispatch(faceUp)}>
              明置 {card.name}
            </button>
            <button type="button" className="v3-wb-btn is-secondary" onClick={() => faceDown && onDispatch(faceDown)}>
              暗置 {card.name}
            </button>
          </div>
        ) : (
          <button type="button" className="v3-wb-btn is-secondary" disabled={!singleAction}
            title={singleAction ? undefined : '当前不可暂存；请先满足普通攻击、费用及时点要求'}
            onClick={() => singleAction && onDispatch(singleAction)}>
            {card.requiredAdditionalPlay ? `追加 ${card.name}` : `暂存 ${card.name}`}
          </button>
        )}
      </div>;
    })}
  </div>;
}

export function V3StagedAttackCards({
  cards,
  stagedEntries,
}: {
  cards: InspectableCard[];
  stagedEntries?: ReadonlyArray<{ cardInstanceId: string; faceDown: boolean; slotKind?: 'ordinary' | 'additional' }>;
}) {
  const slotKindById = new Map((stagedEntries ?? []).map(entry => [entry.cardInstanceId, entry.slotKind]));
  const isAdditional = (card: InspectableCard) => {
    const slotKind = slotKindById.get(card.instanceId);
    if (slotKind === 'additional') return true;
    if (slotKind === 'ordinary') return false;
    return Boolean(card.requiredAdditionalPlay);
  };
  const ordinary = cards.filter(card => !isAdditional(card));
  const additional = cards.filter(card => isAdditional(card));
  const faceDownById = new Map((stagedEntries ?? []).map(entry => [entry.cardInstanceId, entry.faceDown]));
  return <>
    <div className="v3-commit-tray__notice">普通攻击 {ordinary.length} 张 · 追加 {additional.length} 张（不占普通额度）</div>
    <div className="v3-commit-tray__slots" aria-label="普通攻击暂存">
      {Array.from({ length: Math.max(2, ordinary.length) }, (_, index) => {
        const card = ordinary[index];
        const hasMode = card ? faceDownById.has(card.instanceId) : false;
        const isFaceDown = card ? Boolean(faceDownById.get(card.instanceId)) : false;
        return (
          <div className={`v3-commit-slot${card ? '' : ' is-empty'}`} key={index}>
            <span className="v3-commit-slot__letter">{index < 2 ? ['A', 'B'][index] : index + 1}</span>
            <span className="v3-commit-slot__name">{card?.name ?? '点击手牌/技能暂存'}</span>
            {hasMode && (
              <span className={`v3-commit-slot__mode ${isFaceDown ? 'is-face-down' : 'is-face-up'}`}>
                {isFaceDown ? '暗置' : '明置'}
              </span>
            )}
          </div>
        );
      })}
    </div>
    <div className="v3-additional-attack-list" aria-label="追加攻击暂存">
      {additional.length ? additional.map(card => {
        const hasMode = faceDownById.has(card.instanceId);
        const isFaceDown = Boolean(faceDownById.get(card.instanceId));
        return (
          <div className="v3-commit-slot" key={card.instanceId}>
            <span className="v3-commit-slot__letter">＋</span>
            <span className="v3-commit-slot__name">{card.name}</span>
            {hasMode && (
              <span className={`v3-commit-slot__mode ${isFaceDown ? 'is-face-down' : 'is-face-up'}`}>
                {isFaceDown ? '暗置' : '明置'}
              </span>
            )}
          </div>
        );
      }) : <span className="v3-commit-tray__notice">追加牌与普通攻击一同确认</span>}
    </div>
  </>;
}
