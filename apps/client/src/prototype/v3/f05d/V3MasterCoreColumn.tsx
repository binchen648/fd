import { PublicUnlimitedMana } from '../PublicUnlimitedMana';
import { FdImage } from '../../../components/FdImage';
import type { InspectableCard } from '../../../state/playtest-fixture-loader';
import type { MasterSpecialDeckView } from '../../../state/master-special-deck';
import { V3OwnDiscard } from '../own-discard';
import { CommandSealCrest } from '../V3SvgOrnaments';
import type {PresentedResourceCues} from '../presentation-queue';
import { V3PresentedResourceNumber, V3RollingNumber } from '../vfx/V3RollingNumber';

function VpCrestSvg() {
  return (
    <svg viewBox="0 0 16 16" width={12} height={12} aria-hidden="true" className="v3-f05d-vp-svg">
      <path
        d="M4 2.5 H12 V5.5 C12 8.2 10.3 10.2 8 10.7 C5.7 10.2 4 8.2 4 5.5 Z M6.5 10.7 H9.5 V12.5 H11 V14 H5 V12.5 H6.5 Z"
        fill="currentColor"
      />
    </svg>
  );
}

/**
 * F05-D Column ①: Compact Vertical Master Core (164px–210px).
 * Preserves avatar, name, mana + bar, clickable command spells, VP, discard & deck entry.
 */
export function V3MasterCoreColumn({
  masterName,
  presentedResources,
  masterImageUrl,
  mana,
  maxMana = 12,
  manaUnlimited = false,
  commandSpells,
  contestSeals,
  vp,
  pseudoVp,
  discardCardIds,
  opponentDiscard,
  cardsById,
  deckRemaining,
  deckSize,
  masterSpecialDeck,
  ascensionSlot,
  onOpenMasterModal,
  sealTactics = 0,
  masterTactics = 0,
  onOpenTacticGroup,
  onOpenDeckModal,
  onOpenSpecialDeckModal,
  onInspectCard,
}: {
  masterName: string;
  presentedResources?: PresentedResourceCues;
  masterImageUrl?: string;
  mana: number;
  maxMana?: number;
  manaUnlimited?: boolean;
  commandSpells: number;
  contestSeals?: { remaining: number; max: number };
  vp: number;
  pseudoVp?: number;
  discardCardIds: readonly string[];
  opponentDiscard?: React.ReactNode;
  cardsById: ReadonlyMap<string, InspectableCard>;
  deckRemaining?: number;
  deckSize?: number;
  masterSpecialDeck?: MasterSpecialDeckView;
  ascensionSlot?: React.ReactNode;
  onOpenMasterModal: () => void;
  sealTactics?: number;
  masterTactics?: number;
  onOpenTacticGroup?: (group: 'seal' | 'master') => void;
  onOpenDeckModal: () => void;
  onOpenSpecialDeckModal?: () => void;
  onInspectCard: (card: InspectableCard) => void;
}) {
  const manaPct = manaUnlimited ? 100 : Math.min(100, Math.max(0, (mana / maxMana) * 100));

  return (
    <section
      className="v3-f05d-col v3-f05d-master-core v3-wb-master"
      aria-label="御主核心区"
      data-f05d-col="master-core"
    >
      <div className="v3-f05d-master-head">
        <button
          type="button"
          className="v3-f05d-master-avatar-btn"
          onClick={onOpenMasterModal}
          title="点击查看御主能力与令咒详情"
          aria-label={`查看御主 ${masterName} 详情与令咒`}
        >
          {masterImageUrl ? (
            <FdImage
              src={masterImageUrl}
              alt={masterName}
              portraitFallback
              className="v3-f05d-master-avatar v3-master-hud__avatar"
            />
          ) : (
            <span className="v3-f05d-master-avatar-fallback" aria-hidden="true">
              {masterName.slice(0, 1)}
            </span>
          )}
        </button>
        <div className="v3-f05d-master-ident">
          <span className="v3-f05d-master-name" title={masterName}>
            {masterName}
          </span>
          {masterTactics > 0 && onOpenTacticGroup && (
            <button type="button" className="table-master-signal" onClick={() => onOpenTacticGroup('master')}
              aria-label={`查看 ${masterTactics} 项御主可用能力`} title="御主可用能力">✦</button>
          )}
          <div className="v3-master-marks">
          <span
            className="v3-f05d-vp-pill"
            aria-label={pseudoVp && pseudoVp > 0 ? `战果 ${vp}（+${pseudoVp}）` : `战果 ${vp}`}
            title={pseudoVp && pseudoVp > 0 ? '战果（括号内为仅淘汰生效的伪战果）' : undefined}
          >
            <VpCrestSvg />
            {presentedResources ? <V3PresentedResourceNumber value={vp} cue={presentedResources.VP}/> : <V3RollingNumber value={vp} />}
            {pseudoVp && pseudoVp > 0 ? <span className="v3-f05d-pseudo-vp">（+{pseudoVp}）</span> : null}
            <small>战果</small>
          </span>
          {ascensionSlot}
          </div>
        </div>
      </div>

      <div className="v3-f05d-mana-block">
        <div className="v3-f05d-mana-row">
          <span className="v3-f05d-mana-label">魔力</span>
          <span className="v3-mana-header__value v3-f05d-mana-val">
            {manaUnlimited ? <PublicUnlimitedMana /> : <>{presentedResources ? <V3PresentedResourceNumber value={mana} cue={presentedResources.MANA}/> : <V3RollingNumber value={mana} />} / {maxMana}</>}
          </span>
        </div>
        <div className="v3-mana-bar v3-f05d-mana-bar" data-live-balance={presentedResources && !manaUnlimited ? true : undefined}>
          <div className="v3-mana-bar__trail" style={{ width: `${manaPct}%` }} />
          <div className="v3-mana-bar__fill is-liquid" style={{ width: `${manaPct}%` }} />
        </div>
      </div>

      <div
        className="v3-f05d-seals-block"
        role="group"
        aria-label={`令咒（剩余 ${commandSpells}/3）`}
        data-vfx-anchor="command-seals"
      >
        {sealTactics > 0 && onOpenTacticGroup
          ? <button type="button" className="v3-f05d-seals-label table-seal-signal"
              aria-label={`查看 ${sealTactics} 项令咒可用能力`} onClick={() => onOpenTacticGroup('seal')}>令咒 · {sealTactics}</button>
          : <span className="v3-f05d-seals-label">令咒</span>}
        <div className="v3-f05d-seals-list">
          {Array.from({ length: 3 }, (_, idx) => {
            const active = idx < commandSpells;
            return (
              <button
                key={idx}
                type="button"
                className={`v3-f05d-seal-btn ${active ? 'is-active' : 'is-spent'}`}
                data-vfx-anchor={`command-spell:${idx}`}
                onClick={onOpenMasterModal}
                title={active ? `令咒 ${idx + 1}（未消耗，查看印文）` : `令咒 ${idx + 1}（已消耗）`}
                aria-label={`令咒 ${idx + 1}${active ? '未消耗' : '已消耗'}`}
              >
                <CommandSealCrest index={idx} active={active} size={18} />
              </button>
            );
          })}
        </div>
      </div>

      {contestSeals && <div className="v3-f05d-seals-block" role="group"
        aria-label={`争夺令咒（剩余 ${contestSeals.remaining}/${contestSeals.max}）`}>
        <span className="v3-f05d-seals-label">争夺令咒 {contestSeals.remaining}/{contestSeals.max}</span>
      </div>}

      <div className="v3-f05d-master-piles">
        <V3OwnDiscard
          cardIds={discardCardIds}
          cardsById={cardsById}
          onInspect={onInspectCard}
        />
        {opponentDiscard}
        {(deckRemaining !== undefined || deckSize !== undefined) && (
          <button
            type="button"
            className="v3-f05d-pile-btn"
            onClick={onOpenDeckModal}
            data-self-attack-route-zone="deck" style={{ '--pile-depth': Math.min(5, Math.ceil(Math.sqrt(deckRemaining ?? deckSize ?? 0))) } as React.CSSProperties}
            aria-label={`查看牌库 ${deckSize !== undefined && deckRemaining !== undefined ? deckRemaining + '/' + deckSize : deckRemaining ?? deckSize}`}
          >
            牌库 {deckSize !== undefined && deckRemaining !== undefined ? deckRemaining + '/' + deckSize : deckRemaining ?? deckSize}
          </button>
        )}
        {masterSpecialDeck && onOpenSpecialDeckModal && (
          <button
            type="button"
            className="v3-f05d-pile-btn is-special-deck"
            onClick={onOpenSpecialDeckModal}
            data-vfx-anchor="self:special-deck" style={{ '--pile-depth': Math.min(5, Math.ceil(Math.sqrt(masterSpecialDeck.deckRemaining ?? 0))) } as React.CSSProperties}
            aria-label={`查看${masterSpecialDeck.labelZh}（手牌 ${masterSpecialDeck.handCardIds.length}${masterSpecialDeck.deckRemaining !== undefined ? `，牌库 ${masterSpecialDeck.deckRemaining}` : ''}）`}
          >
            ✦ {masterSpecialDeck.labelZh}
            {masterSpecialDeck.handCardIds.length > 0 ? ` 手${masterSpecialDeck.handCardIds.length}` : ''}
            {masterSpecialDeck.deckRemaining !== undefined ? ` · 牌${masterSpecialDeck.deckRemaining}` : ''}
          </button>
        )}
      </div>
    </section>
  );
}
