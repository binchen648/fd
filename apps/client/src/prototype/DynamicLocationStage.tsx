import { FdImage } from '../components/FdImage';
import type { CSSProperties } from 'react';

import { LocationCardNode } from './LocationCardNode';
import type {
  BattlefieldTemplateConfig,
  PrototypeCardItem,
  PrototypeLocationNode,
  PrototypeOccupant,
} from './prototype-types';

export interface DynamicLocationStageProps {
  template: BattlefieldTemplateConfig;
  locations: PrototypeLocationNode[];
  occupantsById: ReadonlyMap<string, PrototypeOccupant>;
  selectedLocationId: string | null;
  activeCard: PrototypeCardItem | null;
  dragHoveredLocationId: string | null;
  justLandedLocationId: string | null;
  newlySpawnedIds: ReadonlySet<string>;
  onSelectLocation: (locationId: string) => void;
  onHoverCard: (card: PrototypeCardItem | null) => void;
  onRemoveLocation: (locationId: string) => void;
  onQuickSpawnSpecial: () => void;
}

function computeDensity(count: number): 'spacious' | 'standard' | 'compact' {
  if (count <= 3) return 'spacious';
  if (count <= 5) return 'standard';
  return 'compact';
}

function isCardLegalForLocation(
  card: PrototypeCardItem | null,
  location: PrototypeLocationNode,
): boolean {
  if (!card) return false;
  if (card.requiresBattlefield && !location.isBattlefield) return false;
  return card.playableTargetCategories.includes(location.category);
}

/**
 * Computes normalized (0..100%) elliptical orbital coordinates for ANY number of locations N.
 */
function computeOrbitalCoordinates(count: number): Array<{ xPct: number; yPct: number }> {
  if (count === 0) return [];
  if (count === 1) return [{ xPct: 50, yPct: 50 }];
  const rx = count >= 6 ? 37 : 34;
  const ry = count >= 6 ? 32 : 30;
  // Sweep starting top-left (-150 deg) clockwise for natural left-to-right reading flow
  const startAngle = (-150 * Math.PI) / 180;
  return Array.from({ length: count }, (_, index) => {
    const theta = startAngle + (index * 2 * Math.PI) / count;
    return {
      xPct: 50 + rx * Math.cos(theta),
      yPct: 50 + ry * Math.sin(theta),
    };
  });
}

export function DynamicLocationStage({
  template,
  locations,
  occupantsById,
  selectedLocationId,
  activeCard,
  dragHoveredLocationId,
  justLandedLocationId,
  newlySpawnedIds,
  onSelectLocation,
  onHoverCard,
  onRemoveLocation,
  onQuickSpawnSpecial,
}: DynamicLocationStageProps) {
  const density = computeDensity(locations.length);
  const strategy = template.layoutStrategy;

  const renderNode = (loc: PrototypeLocationNode, customStyle?: CSSProperties) => (
    <LocationCardNode
      key={loc.id}
      location={loc}
      occupantsById={occupantsById}
      selected={selectedLocationId === loc.id}
      isLegalDropTarget={isCardLegalForLocation(activeCard, loc)}
      isDragHovered={dragHoveredLocationId === loc.id}
      justLanded={justLandedLocationId === loc.id}
      isNewlySpawned={newlySpawnedIds.has(loc.id)}
      density={density}
      style={customStyle}
      onSelectLocation={onSelectLocation}
      onHoverCard={onHoverCard}
      onRemoveLocation={onRemoveLocation}
    />
  );

  // ---- Strategy 1: Symmetrical Classical Sanctum ----
  if (strategy === 'symmetrical') {
    const specialNodes = locations.filter((l) => l.category === 'special');
    const regularNodes = locations.filter((l) => l.category !== 'special');
    const half = Math.ceil(regularNodes.length / 2);
    const leftWing = regularNodes.slice(0, half);
    const rightWing = regularNodes.slice(half);

    return (
      <div className={`bp-stage bp-stage--symmetrical bp-density-${density}`}>
        {specialNodes.length > 0 ? (
          <div className='bp-sym__apex-row' aria-label='特殊领域顶座'>
            {specialNodes.map((loc) => renderNode(loc))}
          </div>
        ) : null}

        <div className='bp-sym__main-row'>
          <div className='bp-sym__wing bp-sym__wing--left'>
            {leftWing.map((loc) => renderNode(loc))}
          </div>

          <aside className='bp-core-crucible' aria-label={template.coreVisualLabel}>
            <span className='bp-core-crucible__eyebrow'>HOLY GRAIL CRUCIBLE</span>
            <strong>{template.coreVisualLabel}</strong>
            <div className='bp-core-crucible__situation'>
              <FdImage src='/assets/fd/cards/perfect-flow.png' alt='' />
              <div>
                <b>当前局势：完美的流动</b>
                <small>准备阶段回蓝 +2 · 魔术攻击于深山町/新都 +2 威力</small>
              </div>
            </div>
            <div className='bp-core-crucible__metrics'>
              <span>在场地点 <b>{locations.length}</b></span>
              <span>交战战区 <b>{locations.filter((l) => l.combatStatus === 'engaged').length}</b></span>
            </div>
          </aside>

          <div className='bp-sym__wing bp-sym__wing--right'>
            {rightWing.map((loc) => renderNode(loc))}
          </div>
        </div>
      </div>
    );
  }

  // ---- Strategy 2: Parametric Orbital Leyline Ring ----
  if (strategy === 'orbital') {
    const coords = computeOrbitalCoordinates(locations.length);
    const coordById = new Map(
      locations.map((loc, idx) => [loc.id, coords[idx] ?? { xPct: 50, yPct: 50 }]),
    );
    const nodeWidth =
      locations.length >= 7 ? '23%' : locations.length >= 5 ? '26%' : '29%';

    return (
      <div className={`bp-stage bp-stage--orbital bp-density-${density}`}>
        <svg
          className='bp-orbital__svg'
          viewBox='0 0 1000 600'
          preserveAspectRatio='none'
          aria-hidden='true'
        >
          <defs>
            <marker
              id='bp-arrow'
              viewBox='0 0 10 10'
              refX='7'
              refY='5'
              markerWidth='6'
              markerHeight='6'
              orient='auto-start-reverse'
            >
              <path d='M 0 1 L 10 5 L 0 9 z' fill='#B89655' />
            </marker>
          </defs>
          {/* Elliptical Leyline Orbit Rings */}
          <ellipse
            cx='500'
            cy='300'
            rx={locations.length >= 6 ? 380 : 350}
            ry={locations.length >= 6 ? 216 : 198}
            fill='none'
            stroke='rgba(184, 150, 85, 0.22)'
            strokeWidth='1.2'
            strokeDasharray='6 6'
          />
          <circle
            cx='500'
            cy='300'
            r='68'
            fill='none'
            stroke='rgba(184, 150, 85, 0.28)'
            strokeWidth='1'
          />
          {/* Dynamic Directed Movement Edges */}
          {locations.flatMap((fromLoc) => {
            const fromPt = coordById.get(fromLoc.id);
            if (!fromPt) return [];
            return fromLoc.movementLinks.map((link) => {
              const toPt = coordById.get(link.targetId);
              if (!toPt) return null;
              const x1 = fromPt.xPct * 10;
              const y1 = fromPt.yPct * 6;
              const x2 = toPt.xPct * 10;
              const y2 = toPt.yPct * 6;
              const mx = (x1 + x2) / 2;
              const my = (y1 + y2) / 2;
              return (
                <g key={`${fromLoc.id}->${link.targetId}`}>
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke='rgba(184, 150, 85, 0.5)'
                    strokeWidth='1.8'
                    markerEnd='url(#bp-arrow)'
                  />
                  <rect
                    x={mx - 22}
                    y={my - 10}
                    width='44'
                    height='20'
                    rx='4'
                    fill='#0E1118'
                    stroke='rgba(184, 150, 85, 0.55)'
                  />
                  <text
                    x={mx}
                    y={my + 4}
                    textAnchor='middle'
                    fill='#E8D4A2'
                    fontSize='11'
                  >
                    费{link.manaCost}
                  </text>
                </g>
              );
            });
          })}
        </svg>

        {/* Compact Central Astrolabe Core (kept small so it never crowds locations) */}
        <div className='bp-orbital__core' aria-label={template.coreVisualLabel}>
          <span className='bp-orbital__sigil'>✧</span>
          <strong>{template.coreVisualLabel}</strong>
          <small>{locations.length} 灵脉节点 · 完美的流动</small>
        </div>

        {locations.map((loc, idx) => {
          const pt = coords[idx]!;
          return renderNode(loc, {
            position: 'absolute',
            left: `${pt.xPct}%`,
            top: `${pt.yPct}%`,
            width: nodeWidth,
            transform: 'translate(-50%, -50%)',
          });
        })}
      </div>
    );
  }

  // ---- Strategy 3: Multi-Location Role-Grouped Tactical Lanes ----
  if (strategy === 'lanes') {
    const battlegrounds = locations.filter((l) => l.isBattlefield);
    const supportZones = locations.filter((l) => !l.isBattlefield);

    return (
      <div className={`bp-stage bp-stage--lanes bp-density-${density}`}>
        <section className='bp-lane bp-lane--primary' aria-label='主战线（战场区）'>
          <header className='bp-lane__header'>
            <span>PRIMARY WARFRONT · 主战线</span>
            <strong>发生战力结算与竞争战果的战场（{battlegrounds.length}）</strong>
            <small>局势：完美的流动（回蓝 +2）</small>
          </header>
          <div
            className='bp-lane__grid'
            style={{
              gridTemplateColumns: `repeat(${Math.max(1, Math.min(5, battlegrounds.length))}, minmax(0, 1fr))`,
            }}
          >
            {battlegrounds.map((loc) => renderNode(loc))}
          </div>
        </section>

        <section className='bp-lane bp-lane--secondary' aria-label='战术支援线（非战场区）'>
          <header className='bp-lane__header'>
            <span>TACTICAL SUPPORT · 后勤与侦查轨</span>
            <strong>非交战功能地点（{supportZones.length}）</strong>
          </header>
          <div
            className='bp-lane__grid'
            style={{
              gridTemplateColumns: `repeat(${Math.max(1, Math.min(4, supportZones.length + 1))}, minmax(0, 1fr))`,
            }}
          >
            {supportZones.map((loc) => renderNode(loc))}
            <aside className='bp-lane-ledger' aria-label={template.coreVisualLabel}>
              <span> DECK & SITUATION</span>
              <strong>局势牌库 7 · 事件牌库 20</strong>
              <small>移动链路自动随启用地点重排，新增战场自动并入上方主战线。</small>
            </aside>
          </div>
        </section>
      </div>
    );
  }

  // ---- Strategy 4: Lunar / Special Domain Focal Stage ----
  const specialDomains = locations.filter((l) => l.category === 'special');
  const earthlyLocations = locations.filter((l) => l.category !== 'special');

  return (
    <div className={`bp-stage bp-stage--domain bp-density-${density}`}>
      <div className='bp-domain__monolith' aria-label={template.coreVisualLabel}>
        <div className='bp-domain__lattice' aria-hidden='true' />
        {specialDomains.length > 0 ? (
          <div
            className='bp-domain__special-grid'
            style={{
              gridTemplateColumns: `repeat(${specialDomains.length}, minmax(0, 1fr))`,
            }}
          >
            {specialDomains.map((loc) => renderNode(loc))}
          </div>
        ) : (
          <div className='bp-domain__dormant'>
            <span className='bp-domain__eclipse' aria-hidden='true' />
            <div>
              <span>LUNAR CELL / REALITY DOMAIN</span>
              <strong>特异领域观测台（当前无特殊地点降临）</strong>
              <p>当启用「月之圣杯」或卡牌展开结界地点时，特殊地点将独立占据此高台。</p>
            </div>
            <button
              type='button'
              className='bp-domain__summon-btn'
              onClick={onQuickSpawnSpecial}
            >
              + 降临「月之圣杯」领域
            </button>
          </div>
        )}
      </div>

      <div className='bp-domain__horizon' aria-label='现世灵脉地平线'>
        <div
          className='bp-domain__earthly-grid'
          style={{
            gridTemplateColumns: `repeat(${Math.max(1, earthlyLocations.length)}, minmax(0, 1fr))`,
          }}
        >
          {earthlyLocations.map((loc) => renderNode(loc))}
        </div>
      </div>
    </div>
  );
}
