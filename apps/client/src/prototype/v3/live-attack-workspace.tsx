import { commandKey } from './table-action-owners';
import { FdImage } from '../../components/FdImage';
import type { ClientAvailableAction, InspectableCard } from '../../state/playtest-fixture-loader';

export interface CardStageActions {
  choices: ClientAvailableAction[];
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
  const unique = new Map<string, ClientAvailableAction>();
  for (const action of actions) {
    const cmd = action.backendCommand;
    if ((cmd?.type === 'stage_attack_card' || cmd?.type === 'play_card') && cmd.cardInstanceId === cardInstanceId)
      unique.set(commandKey(action), action);
  }
  const choices = [...unique.values()];
  const chooseForFace = (faceDown: boolean) => {
    const options = choices.filter(action => isFaceDownAction(action) === faceDown);
    // Shortcut gestures stage first; the explicit menu still offers direct play.
    const ordinary=options.filter(({backendCommand})=>!(backendCommand?.type==='stage_attack_card'||backendCommand?.type==='play_card')||(!backendCommand.basicAttackConversion&&backendCommand.cremationMode!=='additional'));
    return ordinary.find(({ backendCommand }) => backendCommand?.type === 'stage_attack_card') ?? ordinary[0] ?? options.find(({backendCommand})=>backendCommand?.type==='stage_attack_card') ?? options[0];
  };
  const faceUp = chooseForFace(false);
  const faceDown = chooseForFace(true);
  return {
    choices,
    faceUp,
    faceDown,
    hasDualMode: Boolean(faceUp && faceDown),
  };
}

export function isFaceDownAction(action: ClientAvailableAction) {
  const cmd = action.backendCommand;
  return Boolean((cmd?.type === 'stage_attack_card' || cmd?.type === 'play_card') && cmd.faceDown);
}

// A drop only supplies a face. Never silently choose a declared attribute
// or treat a direct play as a request to stage (or vice versa).
export function resolveDropChoices(actions: readonly ClientAvailableAction[], cardId: string, mode: 'face_up' | 'face_down') {
  const choices = resolveCardStageActions(actions, cardId).choices.filter(a => isFaceDownAction(a) === (mode === 'face_down'));
  const stage = choices.filter(a => a.backendCommand?.type === 'stage_attack_card');
  return stage.length ? stage : choices;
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
      const { choices,faceUp, faceDown, hasDualMode } = resolveCardStageActions(actions, card.instanceId);
      const cremationExtra=choices.find(a=>a.backendCommand?.type==='stage_attack_card'&&a.backendCommand.cremationMode==='additional');
      const ordinaryCremation=choices.find(a=>a.backendCommand?.type==='stage_attack_card'&&!a.backendCommand.cremationMode&&!a.backendCommand.faceDown);
      const singleAction = faceUp ?? faceDown;
      return <div className="v3-master-attack-card" key={card.instanceId}>
        <button type="button" className="v3-master-attack-card__inspect" aria-label={`查看御主技能 ${card.name}`} onClick={() => onInspect(card)}>
          {card.imageUrl && <FdImage src={card.imageUrl} alt="" />}
          <span>{card.name}<small>{card.cost !== undefined ? `费 ${card.cost}` : ''}{card.power !== undefined ? ` · 威 ${card.power}` : ''}</small></span>
        </button>
        {cremationExtra ? (
          <div className='v3-master-attack-card__dual'>
            {ordinaryCremation&&<button type='button' className='v3-wb-btn is-secondary' onClick={()=>onDispatch(ordinaryCremation)}>{`\u666e\u901a ${card.name} (${card.currentManaCost??1} \u9b54)`}</button>}
            <button type='button' className='v3-wb-btn is-secondary' onClick={()=>onDispatch(cremationExtra)}>{`\u8ffd\u52a0 ${card.name} (${card.cremationAdditionalManaCost??3} \u9b54)`}</button>
          </div>
        ) : hasDualMode ? (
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
  dropTargetState,
  onSlotDropClick,
  compactSummary = false,
  onInspectCard,
}: {
  cards: InspectableCard[];
  stagedEntries?: ReadonlyArray<{ cardInstanceId: string; faceDown: boolean; slotKind?: 'ordinary' | 'additional' }>;
  dropTargetState?: {
    canFaceUp: boolean;
    canFaceDown: boolean;
    isAdditional?: boolean;
    hoveredMode?: 'face_up' | 'face_down' | null;
  } | null;
  onSlotDropClick?: (mode: 'face_up' | 'face_down') => void;
  compactSummary?: boolean;
  onInspectCard?: (card: InspectableCard) => void;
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
  const canDropOrdinary = Boolean(
    dropTargetState && !dropTargetState.isAdditional && (dropTargetState.canFaceUp || dropTargetState.canFaceDown),
  );
  const canDropAdditional = Boolean(
    dropTargetState && dropTargetState.isAdditional && (dropTargetState.canFaceUp || dropTargetState.canFaceDown),
  );
  const firstEmptyIndex = ordinary.length;
  return <>
    {!compactSummary && (
      <div className="v3-commit-tray__notice">普通攻击 {ordinary.length} 张 · 追加 {additional.length} 张（不占普通额度）</div>
    )}
    <div className="v3-commit-tray__slots" aria-label="普通攻击暂存">
      {Array.from({ length: Math.max(2, ordinary.length) }, (_, index) => {
        const card = ordinary[index];
        const hasMode = card ? faceDownById.has(card.instanceId) : false;
        const isFaceDown = card ? Boolean(faceDownById.get(card.instanceId)) : false;
        const isLegalDropSlot = !card && canDropOrdinary && index === firstEmptyIndex;
        const defaultDropMode: 'face_up' | 'face_down' =
          dropTargetState?.canFaceDown && !dropTargetState.canFaceUp ? 'face_down' : 'face_up';
        const slotLetter = index < 2 ? (['A', 'B'][index] as string) : String(index + 1);
        return (
          <div
            className={`v3-commit-slot${card ? ' is-filled fd-vfx-card-selected' : ' is-empty'}${isLegalDropSlot ? ' is-legal-drop' : ''}`}
            key={index}
            data-slot-letter={slotLetter}
            data-staged-card-id={card?.instanceId}
            data-drop-zone={isLegalDropSlot ? 'stage-slot' : undefined}
            data-drop-mode={isLegalDropSlot ? defaultDropMode : undefined}
          >
            {card ? (
              <div className={`v3-commit-slot__thumb ${isFaceDown ? 'is-face-down' : 'is-face-up'}`}>
                {!isFaceDown && card.imageUrl ? (
                  <FdImage src={card.imageUrl} alt="" className="v3-commit-slot__thumb-img" />
                ) : (
                  <span className="v3-commit-slot__thumb-back" aria-hidden="true">✦</span>
                )}
                <span className="v3-commit-slot__corner-badge fd-vfx-ab-badge" aria-label={`普通槽位 ${slotLetter}`}>
                  {slotLetter}
                </span>
              </div>
            ) : (
              <span className="v3-commit-slot__letter">{slotLetter}</span>
            )}
            {isLegalDropSlot && dropTargetState ? (
              <div className="v3-commit-slot__drop-modes">
                {dropTargetState.canFaceUp && (
                  <button
                    type="button"
                    className={`v3-drop-mode-pill is-face-up${dropTargetState.hoveredMode === 'face_up' ? ' is-hovered' : ''}`}
                    data-drop-zone="stage-slot"
                    data-drop-mode="face_up"
                    onClick={() => onSlotDropClick?.('face_up')}
                  >
                    明置入槽
                  </button>
                )}
                {dropTargetState.canFaceDown && (
                  <button
                    type="button"
                    className={`v3-drop-mode-pill is-face-down${dropTargetState.hoveredMode === 'face_down' ? ' is-hovered' : ''}`}
                    data-drop-zone="stage-slot"
                    data-drop-mode="face_down"
                    onClick={() => onSlotDropClick?.('face_down')}
                  >
                    暗置入槽
                  </button>
                )}
              </div>
            ) : card && onInspectCard ? (
              <button
                type="button"
                className="v3-commit-slot__name"
                style={{ border: 'none', background: 'transparent', padding: 0, textAlign: 'left', cursor: 'pointer', color: 'inherit' }}
                onClick={() => onInspectCard(card)}
                title={`点击检视暂存牌：${card.name}`}
              >
                {card.name}
              </button>
            ) : (
              <span className="v3-commit-slot__name">{card?.name ?? '点击或拖拽手牌入槽'}</span>
            )}
            {hasMode && (
              <span className={`v3-commit-slot__mode ${isFaceDown ? 'is-face-down' : 'is-face-up'}`}>
                {isFaceDown ? (
                  <>
                    <span className="v3-commit-slot__lock" aria-hidden="true">🔒</span>
                    <span>暗置</span>
                  </>
                ) : (
                  '明置'
                )}
              </span>
            )}
          </div>
        );
      })}
    </div>
    <div
      className={`v3-additional-attack-list${canDropAdditional ? ' is-legal-additional-drop' : ''}`}
      aria-label="追加攻击暂存"
      data-drop-zone={canDropAdditional ? 'stage-slot' : undefined}
      data-drop-mode={canDropAdditional ? (dropTargetState?.canFaceUp ? 'face_up' : 'face_down') : undefined}
    >
      <div className="v3-additional-slot-head">
        <span className="v3-additional-slot-tag">＋追加打出</span>
        {!compactSummary && <span className="v3-commit-tray__notice">独立槽 · 不占普通 A/B</span>}
      </div>
      {additional.length > 0 && additional.map(card => {
        const hasMode = faceDownById.has(card.instanceId);
        const isFaceDown = Boolean(faceDownById.get(card.instanceId));
        return (
          <div className="v3-commit-slot is-additional-slot" key={card.instanceId} data-staged-card-id={card.instanceId}>
            <span className="v3-commit-slot__letter is-additional">＋</span>
            {onInspectCard ? (
              <button
                type="button"
                className="v3-commit-slot__name"
                style={{ border: 'none', background: 'transparent', padding: 0, textAlign: 'left', cursor: 'pointer', color: 'inherit' }}
                onClick={() => onInspectCard(card)}
                title={`点击检视追加牌：${card.name}`}
              >
                {card.name}
              </button>
            ) : (
              <span className="v3-commit-slot__name">{card.name}</span>
            )}
            {hasMode && (
              <span className={`v3-commit-slot__mode ${isFaceDown ? 'is-face-down' : 'is-face-up'}`}>
                {isFaceDown ? (
                  <>
                    <span className="v3-commit-slot__lock" aria-hidden="true">🔒</span>
                    <span>暗置</span>
                  </>
                ) : (
                  '明置'
                )}
              </span>
            )}
          </div>
        );
      })}
      {canDropAdditional && dropTargetState && (
        <div className="v3-commit-slot__drop-modes">
          {dropTargetState.canFaceUp && (
            <button
              type="button"
              className="v3-drop-mode-pill is-additional"
              data-drop-zone="stage-slot"
              data-drop-mode="face_up"
              onClick={() => onSlotDropClick?.('face_up')}
            >
              ＋明置追加
            </button>
          )}
          {dropTargetState.canFaceDown && (
            <button
              type="button"
              className="v3-drop-mode-pill is-face-down"
              data-drop-zone="stage-slot"
              data-drop-mode="face_down"
              onClick={() => onSlotDropClick?.('face_down')}
            >
              ＋暗置追加
            </button>
          )}
        </div>
      )}
    </div>
  </>;
}
