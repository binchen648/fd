import { FdImage } from '../FdImage';
import type { ArcaneCardState } from '../../state/arcane-table-adapter';
import type {
  InspectableCard,
  PlaytestClientFixture,
} from '../../state/playtest-fixture-loader';
import { ServantDeckSummary } from '../ServantDeckSummary';
import { ArcaneCard } from './ArcaneCard';
import { PlayerHandTray } from './PlayerHandTray';

export interface ArcaneWorkbenchProps {
  self: PlaytestClientFixture['self'];
  cards: InspectableCard[];
  cardStates?: ReadonlyMap<string, ArcaneCardState>;
  collapsed: boolean;
  focused?: boolean;
  onRequestFocus?: () => void;
  onToggle: () => void;
  onInspect: (card: InspectableCard) => void;
}

export function ArcaneWorkbench({
  self,
  cards,
  cardStates,
  collapsed,
  focused = false,
  onRequestFocus = () => undefined,
  onToggle,
  onInspect,
}: ArcaneWorkbenchProps) {
  const byId = new Map(cards.map((card) => [card.instanceId, card]));
  const servantDeckGuide = self.servantDeckGuideCardId
    ? byId.get(self.servantDeckGuideCardId)
    : undefined;
  const stagedAttackArea = self.stagedAttackArea ?? [];
  const attackArea = self.attackArea ?? [];
  const discard = self.discard ?? [];
  const commandSpells = self.commandSpells ?? [];
  const displayedHand = self.hand.filter((id) => !stagedAttackArea.includes(id));
  const handCards = displayedHand
    .map((id) => byId.get(id))
    .filter((card): card is InspectableCard => Boolean(card));

  const zoneSummary = [
    { label: '御主技能', count: self.masterSkills?.length ?? 0 },
    { label: '令咒', count: commandSpells.length },
    { label: '升华技', count: self.ascensionSkills?.length ?? 0 },
    { label: '从者技能', count: self.skills.length },
    { label: '待确认', count: stagedAttackArea.length },
    { label: '攻击区', count: attackArea.length },
    { label: '手牌', count: handCards.length },
    ...((self.deck.remaining ?? self.deck.size) !== undefined ? [{ label: '牌库', count: self.deck.remaining ?? self.deck.size }] : []),
    { label: '弃牌', count: discard.length },
  ];

  const renderMiniCards = (ids: string[]) =>
    ids
      .map((id) => byId.get(id))
      .filter((card): card is InspectableCard => Boolean(card))
      .map((card) => (
        <ArcaneCard
          key={card.instanceId}
          card={card}
          state={cardStates?.get(card.instanceId)}
          onInspect={onInspect}
          size='micro'
          compact
        />
      ));

  return (
    <section
      className={`workbench master-altar${collapsed ? ' workbench--collapsed' : ''}${
        focused ? ' workbench--focused' : ''
      }`}
      aria-label='本人操作台'
    >
      <button
        type='button'
        className='workbench__toggle'
        onClick={onToggle}
        aria-expanded={!collapsed}
      >
        <span>
          本人操作台 · {self.masterName} / {self.servantName}
        </span>
        <span>{focused && !collapsed ? '操作聚焦' : collapsed ? '展开' : '收起'}</span>
      </button>

      {collapsed ? (
        <div className='workbench__summary' aria-label='本人操作台区域概览'>
          {zoneSummary.map((zone) => (
            <span key={zone.label}>
              <b>{zone.label}</b>
              <strong>{zone.count}</strong>
            </span>
          ))}
        </div>
      ) : (
        <div className='workbench__body'>
          <div className='workbench__identity'>
            <div className='workbench__portraits altar-crest-pair'>
              <figure className='altar-crest altar-crest--master'>
                <span className='altar-crest__avatar'>
                  {self.masterImageUrl ? (
                    <FdImage src={self.masterImageUrl} alt='' />
                  ) : (
                    <div className='workbench__portrait-fallback' aria-hidden='true'>
                      M
                    </div>
                  )}
                </span>
                <figcaption>
                  <small>御主</small>
                  <strong>{self.masterName}</strong>
                </figcaption>
              </figure>
              <figure className='altar-crest altar-crest--servant'>
                <span className='altar-crest__avatar'>
                  {self.servantImageUrl ? (
                    <FdImage src={self.servantImageUrl} alt='' />
                  ) : (
                    <div className='workbench__portrait-fallback' aria-hidden='true'>
                      S
                    </div>
                  )}
                </span>
                <figcaption>
                  <small>从者</small>
                  <strong>{self.servantName}</strong>
                </figcaption>
              </figure>
            </div>
            <details className='workbench__deck-drawer'>
              <summary>牌库构成</summary>
              <div className='workbench__deck-popover at-scroll'>
                {servantDeckGuide ? (
                  <section
                    className='workbench__deck-guide'
                    aria-label='从者牌库说明'
                  >
                    <h3>从者牌库说明</h3>
                    <ArcaneCard
                      card={servantDeckGuide}
                      state={cardStates?.get(servantDeckGuide.instanceId)}
                      onInspect={onInspect}
                      compact
                    />
                  </section>
                ) : null}
                <ServantDeckSummary servantName={self.servantName} deck={self.deck} />
              </div>
            </details>
          </div>

          <div className='workbench__zones'>
            <div className='at-workbench-skills-col at-scroll'>
              <section className='workbench__master-skills workbench__zone--master'>
                <div className='at-zone-group'>
                  <h3>御主本体技能</h3>
                  <div className='card-row'>
                    {renderMiniCards(self.masterSkills ?? [])}
                  </div>
                </div>
                <div className='at-zone-group'>
                  <h3>令咒区 · {commandSpells.length} 张</h3>
                  <div className='card-row card-row--short'>
                    {renderMiniCards(commandSpells)}
                  </div>
                </div>
                <div className='at-zone-group'>
                  <h3>升华技</h3>
                  <div className='card-row card-row--short'>
                    {renderMiniCards(self.ascensionSkills ?? [])}
                  </div>
                </div>
              </section>

              <section className='workbench__zone--servant-skills at-zone-group'>
                <h3>从者技能 · {self.skills.length} 张</h3>
                <div className='card-row'>{renderMiniCards(self.skills)}</div>
              </section>
            </div>

            <PlayerHandTray
              cards={handCards}
              cardStates={cardStates}
              onRequestFocus={onRequestFocus}
              onInspect={onInspect}
            />

            <div className='at-workbench-battle-col at-scroll'>
              <section className='workbench__attack-zone'>
                <div className='at-zone-group'>
                  <h3>待确认攻击 · {stagedAttackArea.length} 张</h3>
                  <div className='card-row card-row--short'>
                    {renderMiniCards(stagedAttackArea)}
                  </div>
                </div>
                <div className='at-zone-group'>
                  <h3>攻击区 · {attackArea.length} 张</h3>
                  <div className='card-row card-row--short'>
                    {renderMiniCards(attackArea)}
                  </div>
                </div>
              </section>

              <section className='workbench__zone--discard at-zone-group'>
                <h3>弃牌堆 · {discard.length} 张</h3>
                <div className='card-row'>{renderMiniCards(discard)}</div>
              </section>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
