import type { ClientAvailableAction, InspectableCard } from '../../state/playtest-fixture-loader';

export function V3MasterAttackCards({ cards, actions, onDispatch, onInspect }: {
  cards: InspectableCard[];
  actions: ClientAvailableAction[];
  onDispatch: (action: ClientAvailableAction) => void;
  onInspect: (card: InspectableCard) => void;
}) {
  if (!cards.length) return null;
  return <div className="v3-master-attack-cards" aria-label="御主可打出技能牌">
    {cards.map(card => {
      const action = actions.find(a => a.sourceCardInstanceId === card.instanceId &&
        a.backendCommand?.type === 'stage_attack_card' && !a.backendCommand.faceDown);
      return <div className="v3-master-attack-card" key={card.instanceId}>
        <button type="button" className="v3-master-attack-card__inspect" aria-label={`查看御主技能 ${card.name}`} onClick={() => onInspect(card)}>
          {card.imageUrl && <img src={card.imageUrl} alt="" />}
          <span>{card.name}<small>{card.cost !== undefined ? `费 ${card.cost}` : ''}{card.power !== undefined ? ` · 威 ${card.power}` : ''}</small></span>
        </button>
        <button type="button" className="v3-wb-btn is-secondary" disabled={!action}
          title={action ? undefined : '当前不可暂存；请先满足普通攻击、费用及时点要求'}
          onClick={() => action && onDispatch(action)}>
          {card.requiredAdditionalPlay ? `追加 ${card.name}` : `暂存 ${card.name}`}
        </button>
      </div>;
    })}
  </div>;
}

export function V3StagedAttackCards({ cards }: { cards: InspectableCard[] }) {
  const ordinary = cards.filter(card => !card.requiredAdditionalPlay);
  const additional = cards.filter(card => card.requiredAdditionalPlay);
  return <>
    <div className="v3-commit-tray__notice">普通攻击 {ordinary.length} 张 · 追加 {additional.length} 张（不占普通额度）</div>
    <div className="v3-commit-tray__slots" aria-label="普通攻击暂存">
      {Array.from({ length: Math.max(2, ordinary.length) }, (_, index) => (
        <div className={`v3-commit-slot${ordinary[index] ? '' : ' is-empty'}`} key={index}>
          <span className="v3-commit-slot__letter">{index < 2 ? ['A', 'B'][index] : index + 1}</span>
          <span className="v3-commit-slot__name">{ordinary[index]?.name ?? '点击手牌/技能暂存'}</span>
        </div>
      ))}
    </div>
    <div className="v3-additional-attack-list" aria-label="追加攻击暂存">
      {additional.length ? additional.map(card => <div className="v3-commit-slot" key={card.instanceId}>
        <span className="v3-commit-slot__letter">＋</span><span className="v3-commit-slot__name">{card.name}</span>
      </div>) : <span className="v3-commit-tray__notice">追加牌与普通攻击一同确认</span>}
    </div>
  </>;
}
