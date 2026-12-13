import {SituationEffectBar} from '../SituationEffectBar';
import type {
  ArcaneCardState,
  ArcaneDeckDockViewModel,
  ArcaneLocationViewModel,
} from '../../state/arcane-table-adapter';
import type {
  InspectableCard,
  PlaytestClientFixture,
} from '../../state/playtest-fixture-loader';
import { ArcaneCard } from './ArcaneCard';
import { LocationZone } from './LocationZone';
import type { HudFilterTab } from './RoundPhaseTrack';

export interface BattlefieldBoardProps {
  locations: ArcaneLocationViewModel[];
  playersById: ReadonlyMap<string, PlaytestClientFixture['players'][number]>;
  cardStates: ReadonlyMap<string, ArcaneCardState>;
  situationDeck?: ArcaneDeckDockViewModel;
  eventDeck?: ArcaneDeckDockViewModel;
  situation?: {
    card: InspectableCard;
    effectText: string;
    manaRecovery: number;
    effects?: NonNullable<PlaytestClientFixture['situation']>['effects'];
  };
  activeTab: HudFilterTab;
  onSelectPlayer: (playerId: string) => void;
  onInspect: (card: InspectableCard) => void;
}

export function BattlefieldBoard({
  locations,
  playersById,
  cardStates,
  situationDeck,
  eventDeck,
  situation,
  activeTab,
  onSelectPlayer,
  onInspect,
}: BattlefieldBoardProps) {
  const findLoc = (id: string) => locations.find((loc) => loc.location.id === id);
  const workshop = findLoc('magic_workshop');
  const miyama = findLoc('miyama_town');
  const recon = findLoc('recon');
  const shinto = findLoc('shinto');
  const knownIds = new Set(['magic_workshop', 'miyama_town', 'recon', 'shinto']);
  const extraLocations = locations.filter((loc) => !knownIds.has(loc.location.id));

  return (
    <section
      className={`battlefield battlefield-board at-battlefield--tab-${activeTab}`}
      aria-label='中央地图'
    >
      {/* Background Magic Circle & Fuyuki Leyline SVG Network */}
      <svg
        className='at-leyline-svg'
        viewBox='0 0 1000 500'
        preserveAspectRatio='none'
        aria-hidden='true'
      >
        <defs>
          <radialGradient id='at-nexus-glow' cx='54%' cy='50%' r='42%'>
            <stop offset='0%' stopColor='rgba(147, 51, 234, 0.34)' />
            <stop offset='50%' stopColor='rgba(212, 175, 55, 0.12)' />
            <stop offset='100%' stopColor='rgba(7, 9, 16, 0)' />
          </radialGradient>
        </defs>
        <rect x='0' y='0' width='1000' height='500' fill='url(#at-nexus-glow)' />

        {/* Central Occult Astrolabe Rings */}
        <circle cx='545' cy='250' r='168' fill='none' stroke='rgba(212, 175, 55, 0.18)' strokeWidth='1.5' />
        <circle cx='545' cy='250' r='134' fill='none' stroke='rgba(192, 132, 252, 0.24)' strokeWidth='1' strokeDasharray='8 5' />
        <circle cx='545' cy='250' r='96' fill='none' stroke='rgba(212, 175, 55, 0.26)' strokeWidth='1.2' />
        <polygon
          points='545,105 690,250 545,395 400,250'
          fill='none'
          stroke='rgba(212, 175, 55, 0.16)'
          strokeWidth='1'
        />

        {/* Leyline Conduits connecting Deck Pedestals -> Territories -> Grail Nexus */}
        <path d='M 95 140 C 190 140, 220 120, 295 125' fill='none' stroke='rgba(212, 175, 55, 0.35)' strokeWidth='1.5' />
        <path d='M 95 360 C 190 360, 220 380, 295 375' fill='none' stroke='rgba(212, 175, 55, 0.35)' strokeWidth='1.5' />
        <path d='M 320 135 Q 445 190 545 250' fill='none' stroke='rgba(56, 189, 248, 0.32)' strokeWidth='1.8' strokeDasharray='5 4' />
        <path d='M 320 365 Q 445 310 545 250' fill='none' stroke='rgba(56, 189, 248, 0.32)' strokeWidth='1.8' strokeDasharray='5 4' />
        <path d='M 775 135 Q 655 190 545 250' fill='none' stroke='rgba(212, 175, 55, 0.42)' strokeWidth='2' />
        <path d='M 775 365 Q 655 310 545 250' fill='none' stroke='rgba(212, 175, 55, 0.42)' strokeWidth='2' />
        <line x1='310' y1='115' x2='780' y2='115' stroke='rgba(212, 175, 55, 0.22)' strokeWidth='1.2' />
        <line x1='785' y1='140' x2='785' y2='360' stroke='rgba(192, 132, 252, 0.34)' strokeWidth='1.8' />
      </svg>

      {/* Top Subtle War-Map Crest */}
      <header className='battlefield__header'>
        <span>FATE / DOMINATION · WAR MAP</span>
        <strong>冬木灵脉战域</strong>
        <small>移动费用 1 · 工房容量 4 · 战场人数不限</small>
      </header>

      <div className='at-warmap-grid'>
        {/* Left Pedestal Column: Stacked 3D Deck Pedestals */}
        <div className='at-deck-rail'>
          {situationDeck ? (
            <section
              className='map-deck-cell map-deck-cell--situation'
              aria-label='局势牌库区'
            >
              <span>{situationDeck.areaCode}</span>
              <strong>{situationDeck.title}</strong>
              <b>{situationDeck.count}</b>
              {situationDeck.bottomCard.kind === 'known' ? (
                <small aria-label='局势牌堆底'>
                  牌堆底：{situationDeck.bottomCard.value.name}
                </small>
              ) : null}
            </section>
          ) : null}
          {eventDeck ? (
            <section
              className='map-deck-cell map-deck-cell--event'
              aria-label='事件牌库区'
            >
              <span>{eventDeck.areaCode}</span>
              <strong>{eventDeck.title}</strong>
              {eventDeck.subtitle ? <small>{eventDeck.subtitle}</small> : null}
              <b>{eventDeck.count}</b>
              {eventDeck.bottomCard.kind === 'known' ? (
                <small aria-label='事件牌堆底'>
                  牌堆底：{eventDeck.bottomCard.value.name}
                </small>
              ) : null}
            </section>
          ) : null}
        </div>

        {/* West Territories Wing */}
        <div className='at-war-wing at-war-wing--west'>
          {workshop ? (
            <LocationZone
              locationModel={workshop}
              playersById={playersById}
              cardStates={cardStates}
              onSelectPlayer={onSelectPlayer}
              onInspect={onInspect}
            />
          ) : null}
          {recon ? (
            <LocationZone
              locationModel={recon}
              playersById={playersById}
              cardStates={cardStates}
              onSelectPlayer={onSelectPlayer}
              onInspect={onInspect}
            />
          ) : null}
        </div>

        {/* Central Grail Situation Nexus */}
        <div className='at-war-nexus'>
          {situation ? (
            <section className='situation-strip situation-nexus' aria-label='当前局势牌'>
              <div className='situation-nexus__eyebrow'>
                <span>A2 ACTIVE SITUATION</span>
                <b>回蓝 {situation.manaRecovery}</b>
              </div>
              <div className='situation-nexus__card-row'>
                <ArcaneCard
                  card={situation.card}
                  state={cardStates.get(situation.card.instanceId)}
                  onInspect={onInspect}
                  size='micro'
                  compact
                />
                <div className='situation-strip__copy'>
                  <strong>{situation.card.name}</strong>
                  <p>{situation.effectText}</p>
                </div>
              </div>
              <SituationEffectBar card={situation.card} effects={situation.effects} onInspect={onInspect}/>
            </section>
          ) : (
            <div className='at-grail-core' aria-hidden='true'>
              <span className='at-grail-core__sigil'>✦</span>
              <span>圣杯灵脉中枢</span>
              <small>LEYLINE NEXUS</small>
            </div>
          )}
        </div>

        {/* East Battlegrounds Wing */}
        <div className='at-war-wing at-war-wing--east'>
          {miyama ? (
            <LocationZone
              locationModel={miyama}
              playersById={playersById}
              cardStates={cardStates}
              onSelectPlayer={onSelectPlayer}
              onInspect={onInspect}
            />
          ) : null}
          {shinto ? (
            <LocationZone
              locationModel={shinto}
              playersById={playersById}
              cardStates={cardStates}
              onSelectPlayer={onSelectPlayer}
              onInspect={onInspect}
            />
          ) : null}
          {extraLocations.map((locationModel) => (
            <LocationZone
              key={locationModel.location.id}
              locationModel={locationModel}
              playersById={playersById}
              cardStates={cardStates}
              onSelectPlayer={onSelectPlayer}
              onInspect={onInspect}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
