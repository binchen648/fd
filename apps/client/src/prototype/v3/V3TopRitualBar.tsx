import { FdImage } from '../../components/FdImage';
import type { V3ProjectedCard, V3SeatView, V3TableViewModel } from './v3-contracts';
import { CommandSealCrest, ManaCrystalPip, TarotCardBackSvg } from './V3SvgOrnaments';

interface V3TopRitualBarProps {
  model: V3TableViewModel;
  onInspectCard: (card: V3ProjectedCard, contextLabel?: string) => void;
  onSelectSeat?: (seatId: string) => void;
}

/**
 * Top Ritual Bar — displays ALL 7 players simultaneously visible with clear hierarchy:
 * Name + Power (top), VP + Mana + Command Seals (mid/bottom), Servant Tarot slot (right).
 * On 1280px, switches to compact chrome without shrinking fonts below readable thresholds.
 */
export function V3TopRitualBar({ model, onInspectCard, onSelectSeat }: V3TopRitualBarProps) {
  return (
    <header className="v3-top-bar" aria-label="顶部仪式状态栏与七人席位">
      {/* Left: Round Pennant + Active Situation Card */}
      <div className="v3-top-left">
        <div className="v3-round-pennant" aria-label={`第 ${model.round} 回合 · ${model.phaseLabel}`}>
          <span className="v3-round-pennant__label">R{model.round}</span>
          <span className="v3-round-pennant__phase">{model.phaseLabel}</span>
        </div>

        <button
          type="button"
          className="v3-situation-card-btn"
          onClick={() => onInspectCard(model.activeSituation.card, '本回合激活局势牌')}
          aria-label={`检视当前局势牌 ${model.activeSituation.card.name}`}
        >
          {model.activeSituation.card.imageUrl && (
            <FdImage
              src={model.activeSituation.card.imageUrl}
              alt={model.activeSituation.card.name ?? '局势牌'}
              className="v3-situation-card-btn__art"
            />
          )}
          <div className="v3-situation-card-btn__scrim" />
          <span className="v3-situation-card-btn__title">{model.activeSituation.card.name}</span>
          <span className="v3-situation-card-btn__tag">{model.activeSituation.shortTag}</span>
        </button>
      </div>

      {/* Right: All 7 Player Seats Simultaneously Visible */}
      <div className="v3-opponent-strip is-seven-seats" role="list" aria-label="七人御主席位">
        {model.seats.map((seat) => (
          <SeatCapsule key={seat.id} seat={seat} onSelectSeat={onSelectSeat} />
        ))}
      </div>
    </header>
  );
}

function SeatCapsule({
  seat,
  onSelectSeat,
}: {
  seat: V3SeatView;
  onSelectSeat?: (seatId: string) => void;
}) {
  const visiblePips = 4;
  const filledPips = Math.min(visiblePips, Math.ceil((seat.mana / seat.maxMana) * visiblePips));
  const power = seat.battleState?.totalPower;

  return (
    <div
      role="listitem"
      className={[
        'v3-opp-capsule',
        seat.isSelf ? 'is-self-seat' : '',
        seat.isPriority ? 'is-priority' : '',
        seat.battleState?.battleDefeated ? 'is-defeated' : '',
        seat.eliminated ? 'is-eliminated' : '',
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={() => onSelectSeat?.(seat.id)}
      aria-label={`席位 ${seat.seat} ${seat.displayName}，${seat.vp} 战果，${seat.mana} 魔力${power !== null && power !== undefined ? `，威力 ${power}` : ''}`}
    >
      <div className="v3-opp-capsule__avatar-wrap">
        <FdImage src={seat.masterImageUrl} alt={seat.masterName} className="v3-opp-capsule__avatar" />
        <span className="v3-opp-capsule__seat">{seat.seat}</span>
      </div>

      <div className="v3-opp-capsule__stats">
        {/* Row 1: Primary Identity + Power */}
        <div className="v3-opp-capsule__row-top">
          <span className="v3-opp-capsule__name" title={seat.masterName}>
            {seat.displayName}
          </span>
          {power !== null && power !== undefined ? (
            <span className="v3-opp-capsule__power" title="当前权威合计威力">
              威{power}
            </span>
          ) : (
            <span className="v3-opp-capsule__vp">🏆{seat.vp}</span>
          )}
        </div>

        {/* Row 2: Resources (VP + Mana) */}
        <div className="v3-opp-capsule__mana-row" title={`战果 ${seat.vp} VP · 魔力 ${seat.mana}/${seat.maxMana}`}>
          <span className="v3-opp-capsule__vp-inline">🏆{seat.vp}</span>
          <div className="v3-opp-capsule__pips">
            {Array.from({ length: visiblePips }, (_, idx) => (
              <ManaCrystalPip key={idx} filled={idx < filledPips} />
            ))}
          </div>
          <span className="v3-opp-capsule__mana-num">✦{seat.mana}</span>
        </div>

        {/* Row 3: Command Seals + Status */}
        <div className="v3-opp-capsule__seals">
          {Array.from({ length: seat.commandSpellsMax }, (_, idx) => (
            <CommandSealCrest
              key={idx}
              index={idx}
              active={idx < seat.commandSpellsRemaining}
              size={13}
            />
          ))}
          {seat.battleState?.battleDefeated && (
            <span className="v3-opp-capsule__defeat-pill" title="本回合败北·无胜者资格（仍参战）">
              败北
            </span>
          )}
          {seat.isSelf && !seat.battleState?.battleDefeated && (
            <span className="v3-opp-capsule__self-pill">本家</span>
          )}
        </div>
      </div>

      {/* Right vertical Servant Tarot slot */}
      <div
        className={`v3-opp-capsule__tarot ${seat.servantRevealed ? 'is-revealed' : 'is-hidden'}`}
        title={seat.servantRevealed ? `已真名解放：${seat.servantName}` : '暗置从者（真名未公开）'}
      >
        {seat.servantRevealed && seat.servantImageUrl ? (
          <FdImage
            src={seat.servantImageUrl}
            alt={seat.servantName ?? '已解放从者'}
            className="v3-opp-capsule__servant-art"
          />
        ) : (
          <TarotCardBackSvg compact />
        )}
      </div>
    </div>
  );
}
