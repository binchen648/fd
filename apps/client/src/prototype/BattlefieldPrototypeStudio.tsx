import { FdImage } from '../components/FdImage';
import { useMemo, useState } from 'react';

import { DynamicLocationStage } from './DynamicLocationStage';
import {
  BASE_LOCATIONS_CATALOG,
  buildLocationsForPreset,
  EXTRA_SPAWN_POOL,
  PROTOTYPE_HAND_CARDS,
  PROTOTYPE_OCCUPANTS,
  PROTOTYPE_TEMPLATES,
  type LocationPresetKey,
} from './prototype-dataset';
import { PrototypeHandAndFX } from './PrototypeHandAndFX';
import type {
  CardFlightEffect,
  ParticipantRoleStatus,
  PrototypeCardItem,
  PrototypeLocationNode,
  PrototypeOccupant,
} from './prototype-types';
import './prototype-studio.css';

type CombatDemoMode = 'standard' | 'resolving' | 'defeat-contrast' | 'victory';

const ROLE_LABELS: Record<ParticipantRoleStatus, string> = {
  resident: '驻留',
  participant: '参战中',
  defeated_in_round: '本回合【败北】（禁打新牌·仍参战）',
  victor: '战场胜者',
  eliminated_spectator: 'VP 淘汰（只读观战）',
};

export function BattlefieldPrototypeStudio() {
  const [activeTemplateId, setActiveTemplateId] = useState<string>(PROTOTYPE_TEMPLATES[0]!.id);
  const [presetKey, setPresetKey] = useState<LocationPresetKey>('standard-4');
  const [locations, setLocations] = useState<PrototypeLocationNode[]>(() =>
    buildLocationsForPreset('standard-4'),
  );
  const [handCards, setHandCards] = useState<PrototypeCardItem[]>(() =>
    structuredClone(PROTOTYPE_HAND_CARDS),
  );
  const [mana, setMana] = useState(8);
  const [vp, setVp] = useState(6);
  const [selectedCardId, setSelectedCardId] = useState<string | null>(
    PROTOTYPE_HAND_CARDS[0]!.id,
  );
  const [selectedLocationId, setSelectedLocationId] = useState<string | null>('miyama_town');
  const [inspectedCard, setInspectedCard] = useState<PrototypeCardItem | null>(
    PROTOTYPE_HAND_CARDS[0]!,
  );
  const [dragHoveredLocationId, setDragHoveredLocationId] = useState<string | null>(null);
  const [justLandedLocationId, setJustLandedLocationId] = useState<string | null>(null);
  const [newlySpawnedIds, setNewlySpawnedIds] = useState<Set<string>>(() => new Set());
  const [flights, setFlights] = useState<CardFlightEffect[]>([]);
  const [combatDemoMode, setCombatDemoMode] = useState<CombatDemoMode>('standard');
  const [showGuideDrawer, setShowGuideDrawer] = useState(false);

  const template =
    PROTOTYPE_TEMPLATES.find((item) => item.id === activeTemplateId) ??
    PROTOTYPE_TEMPLATES[0]!;

  // Derive occupant states & location combat statuses according to combatDemoMode
  const derivedOccupants = useMemo<PrototypeOccupant[]>(() => {
    return PROTOTYPE_OCCUPANTS.map((occ) => {
      if (combatDemoMode === 'victory' && occ.playerId === 'p1') {
        return { ...occ, status: 'victor', vp: vp + 4, totalPower: 18 };
      }
      if (combatDemoMode === 'defeat-contrast' && occ.playerId === 'p2') {
        return { ...occ, status: 'defeated_in_round', totalPower: 16 };
      }
      if (occ.isSelf) {
        return { ...occ, vp, mana };
      }
      return occ;
    });
  }, [combatDemoMode, mana, vp]);

  const occupantsById = useMemo(
    () => new Map(derivedOccupants.map((occ) => [occ.playerId, occ])),
    [derivedOccupants],
  );

  const displayLocations = useMemo<PrototypeLocationNode[]>(() => {
    return locations.map((loc) => {
      if (!loc.isBattlefield) return loc;
      if (combatDemoMode === 'resolving') {
        return { ...loc, combatStatus: 'resolving' };
      }
      if (combatDemoMode === 'victory' && loc.id === 'miyama_town') {
        return { ...loc, combatStatus: 'resolved_victory' };
      }
      return loc;
    });
  }, [combatDemoMode, locations]);

  const opponents = derivedOccupants.filter((occ) => !occ.isSelf);
  const selectedLocation =
    displayLocations.find((loc) => loc.id === selectedLocationId) ?? null;

  const applyPreset = (nextPreset: LocationPresetKey) => {
    setPresetKey(nextPreset);
    const nextLocations = buildLocationsForPreset(nextPreset);
    setLocations(nextLocations);
    setNewlySpawnedIds(new Set());
    if (!nextLocations.some((l) => l.id === selectedLocationId)) {
      setSelectedLocationId(nextLocations[0]?.id ?? null);
    }
  };

  const triggerSpawnMark = (id: string) => {
    setNewlySpawnedIds((prev) => new Set(prev).add(id));
    window.setTimeout(() => {
      setNewlySpawnedIds((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }, 650);
  };

  const handleSpawnNextLocation = () => {
    const existingIds = new Set(locations.map((l) => l.id));
    const candidates: PrototypeLocationNode[] = [
      BASE_LOCATIONS_CATALOG.moon_holy_grail!,
      BASE_LOCATIONS_CATALOG.magic_workshop!,
      ...EXTRA_SPAWN_POOL,
    ];
    const nextCandidate = candidates.find((c) => !existingIds.has(c.id));
    let spawned: PrototypeLocationNode;
    if (nextCandidate) {
      spawned = structuredClone(nextCandidate);
    } else {
      const idx = locations.length + 1;
      spawned = {
        id: `sim_rift_${idx}`,
        code: `SIM-${idx}`,
        name: `灵脉裂隙 · 第${idx}区`,
        subtitle: '[原型模拟扩展] 动态生成测试节点',
        category: idx % 2 === 0 ? 'special' : 'battleground',
        isBattlefield: true,
        capacityLabel: '不限 [模拟]',
        occupancyLimit: null,
        contestVp: 2,
        imageUrl: '/assets/fd/cards/situation.png',
        movementLinks: locations[0] ? [{ targetId: locations[0].id, manaCost: 1 }] : [],
        combatStatus: 'calm',
        events: [],
        occupantIds: [],
        playedCards: [],
        isMockExtension: true,
      };
    }
    spawned.spawnedAt = Date.now();
    setLocations((prev) => [...prev, spawned]);
    setSelectedLocationId(spawned.id);
    triggerSpawnMark(spawned.id);
  };

  const handleQuickSpawnMoonGrail = () => {
    if (locations.some((l) => l.id === 'moon_holy_grail')) return;
    const grail = structuredClone(BASE_LOCATIONS_CATALOG.moon_holy_grail!);
    grail.spawnedAt = Date.now();
    setLocations((prev) => [grail, ...prev]);
    setSelectedLocationId(grail.id);
    triggerSpawnMark(grail.id);
  };

  const handleRemoveLocation = (locationId: string) => {
    if (locations.length <= 2) return;
    setLocations((prev) => prev.filter((l) => l.id !== locationId));
    if (selectedLocationId === locationId) {
      setSelectedLocationId(locations.find((l) => l.id !== locationId)?.id ?? null);
    }
  };

  const handleRemoveLastLocation = () => {
    if (locations.length <= 2) return;
    const removable =
      [...locations].reverse().find((l) => l.isMockExtension || l.category === 'special') ??
      locations[locations.length - 1]!;
    handleRemoveLocation(removable.id);
  };

  const handlePlayCardToLocation = (
    card: PrototypeCardItem,
    locationId: string,
    sourceCoords?: { x: number; y: number },
  ) => {
    const targetEl =
      typeof document !== 'undefined'
        ? document.querySelector(`[data-bp-location-id="${locationId}"]`)
        : null;
    const targetRect = targetEl?.getBoundingClientRect();
    const fromX = sourceCoords?.x ?? 560;
    const fromY = sourceCoords?.y ?? 680;
    const toX = targetRect ? targetRect.left + targetRect.width / 2 - 42 : 560;
    const toY = targetRect ? targetRect.top + targetRect.height / 2 - 58 : 320;
    const flightId = `flight-${Date.now()}-${card.id}`;

    setFlights((prev) => [
      ...prev,
      { flightId, card, fromX, fromY, toX, toY, targetLocationId: locationId },
    ]);

    window.setTimeout(() => {
      setFlights((prev) => prev.filter((f) => f.flightId !== flightId));
      setJustLandedLocationId(locationId);
      window.setTimeout(() => {
        setJustLandedLocationId((curr) => (curr === locationId ? null : curr));
      }, 480);
    }, 280);

    setLocations((prev) =>
      prev.map((loc) =>
        loc.id === locationId
          ? { ...loc, playedCards: [...loc.playedCards, card] }
          : loc,
      ),
    );
    setHandCards((prev) => prev.filter((c) => c.id !== card.id));
    setMana((prev) => Math.max(0, prev - (card.cost ?? 0)));
    setSelectedCardId((curr) => (curr === card.id ? null : curr));
  };

  const handleResetDemo = () => {
    setLocations(buildLocationsForPreset(presetKey));
    setHandCards(structuredClone(PROTOTYPE_HAND_CARDS));
    setMana(8);
    setVp(6);
    setSelectedCardId(PROTOTYPE_HAND_CARDS[0]!.id);
    setInspectedCard(PROTOTYPE_HAND_CARDS[0]!);
    setCombatDemoMode('standard');
  };

  const renderOpponentChip = (occ: PrototypeOccupant) => (
    <div
      key={occ.playerId}
      className={`bp-opp-chip status-${occ.status}`}
      title={`${occ.playerName} · ${ROLE_LABELS[occ.status]}`}
    >
      <div className='bp-opp-chip__avatar'>
        <FdImage src={occ.portraitUrl} alt='' />
        <span>{occ.seat}</span>
      </div>
      <div className='bp-opp-chip__info'>
        <strong>
          {occ.playerName}
          <small>{occ.servantName}</small>
        </strong>
        <div className='bp-opp-chip__stats'>
          <b>{occ.vp} VP</b>
          <span>◇{occ.mana}</span>
          <span>令{occ.commandSpells}</span>
          {occ.totalPower !== undefined ? <em>威{occ.totalPower}</em> : null}
        </div>
        <span className='bp-opp-chip__role'>{ROLE_LABELS[occ.status]}</span>
      </div>
    </div>
  );

  const activeCard =
    handCards.find((c) => c.id === selectedCardId) ?? null;

  return (
    <div className={`bp-studio ${template.themeClass}`}>
      {/* Top Exploration Switcher Bar */}
      <header className='bp-toolbar' aria-label='战场视觉原型切换与控制台'>
        <div className='bp-toolbar__brand'>
          <span>FD VISUAL EXPLORATION</span>
          <h1>圣杯战场视觉与动态地点原型台</h1>
        </div>

        <nav className='bp-template-tabs' aria-label='四套战场模板切换'>
          {PROTOTYPE_TEMPLATES.map((item) => (
            <button
              key={item.id}
              type='button'
              aria-pressed={item.id === template.id}
              className={`bp-tpl-tab${item.id === template.id ? ' is-active' : ''}`}
              onClick={() => setActiveTemplateId(item.id)}
            >
              <small>{item.code}</small>
              <strong>{item.title}</strong>
            </button>
          ))}
        </nav>

        <div className='bp-toolbar__controls' aria-label='动态地点数量与战斗状态控制'>
          <div className='bp-ctrl-group' role='group' aria-label='地点数量预设'>
            {(
              [
                ['compact-3', '少量(3)'],
                ['standard-4', '常规(4)'],
                ['grail-5', '含月杯(5)'],
                ['expanded-7', '多地点(7)'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type='button'
                className={presetKey === key && locations.length === Number(label.match(/\d+/)?.[0]) ? 'is-active' : ''}
                onClick={() => applyPreset(key)}
              >
                {label}
              </button>
            ))}
            <button type='button' className='bp-btn-accent' onClick={handleSpawnNextLocation}>
              + 新增地点
            </button>
            <button
              type='button'
              disabled={locations.length <= 2}
              onClick={handleRemoveLastLocation}
            >
              - 移除地点
            </button>
          </div>

          <div className='bp-ctrl-group' role='group' aria-label='战斗状态反馈切换'>
            {(
              [
                ['standard', '交战常态'],
                ['resolving', '结算比拼'],
                ['defeat-contrast', '败北≠淘汰'],
                ['victory', '战果胜利'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type='button'
                className={combatDemoMode === mode ? 'is-active' : ''}
                onClick={() => setCombatDemoMode(mode)}
              >
                {label}
              </button>
            ))}
            <button type='button' onClick={handleResetDemo}>
              ↺ 重置
            </button>
            <button
              type='button'
              aria-expanded={showGuideDrawer}
              onClick={() => setShowGuideDrawer((v) => !v)}
            >
              {showGuideDrawer ? '收起理念' : '设计说明'}
            </button>
          </div>
        </div>
      </header>

      {showGuideDrawer ? (
        <section className='bp-guide-banner' aria-label='当前模板设计理念说明'>
          <div>
            <strong>{template.code} · {template.title}</strong>
            <p>{template.designPhilosophy}</p>
          </div>
          <div>
            <strong>适用战局环境</strong>
            <p>{template.bestForScenario}</p>
          </div>
          <div>
            <strong>规则保真边界</strong>
            <p>
              地点非硬编码四槽（当前在场 {locations.length} 个）；本回合【败北】（P3 卫宫切嗣：禁打新牌但仍参战且保有 15 威力）与整局【VP淘汰】（P7 卧藤门司：只读观战）严格区分。
            </p>
          </div>
        </section>
      ) : null}

      {/* Main Tabletop Workspace — Opponent Framing Adapts to Active Template */}
      <main
        className={`bp-tabletop bp-opponents--${template.opponentPlacement}`}
        aria-label={`当前战场模板：${template.title}`}
      >
        {template.opponentPlacement === 'top-frieze' ? (
          <section className='bp-opp-frieze' aria-label='对手御主席位区'>
            {opponents.map(renderOpponentChip)}
          </section>
        ) : null}

        {template.opponentPlacement === 'split-shoulders' ? (
          <div className='bp-opp-shoulders' aria-label='对手御主左右环翼'>
            <div className='bp-opp-wing'>{opponents.slice(0, 3).map(renderOpponentChip)}</div>
            <div className='bp-opp-wing-badge'>
              <span>ROUND 06 · 行动阶段</span>
              <strong>{template.subtitle}</strong>
            </div>
            <div className='bp-opp-wing'>{opponents.slice(3).map(renderOpponentChip)}</div>
          </div>
        ) : null}

        <div className='bp-arena-row'>
          {template.opponentPlacement === 'left-roster' ? (
            <aside className='bp-opp-roster' aria-label='对手战线名录'>
              <span className='bp-opp-roster__title'>OPPONENTS · 对手席位</span>
              {opponents.map(renderOpponentChip)}
            </aside>
          ) : null}

          {template.opponentPlacement === 'lunar-pillars' ? (
            <aside className='bp-opp-pillar bp-opp-pillar--left' aria-label='左侧对手柱列'>
              {opponents.slice(0, 3).map(renderOpponentChip)}
            </aside>
          ) : null}

          <DynamicLocationStage
            template={template}
            locations={displayLocations}
            occupantsById={occupantsById}
            selectedLocationId={selectedLocationId}
            activeCard={activeCard}
            dragHoveredLocationId={dragHoveredLocationId}
            justLandedLocationId={justLandedLocationId}
            newlySpawnedIds={newlySpawnedIds}
            onSelectLocation={setSelectedLocationId}
            onHoverCard={setInspectedCard}
            onRemoveLocation={handleRemoveLocation}
            onQuickSpawnSpecial={handleQuickSpawnMoonGrail}
          />

          {template.opponentPlacement === 'lunar-pillars' ? (
            <aside className='bp-opp-pillar bp-opp-pillar--right' aria-label='右侧对手柱列'>
              {opponents.slice(3).map(renderOpponentChip)}
            </aside>
          ) : null}
        </div>
      </main>

      <PrototypeHandAndFX
        handCards={handCards}
        selectedCardId={selectedCardId}
        inspectedCard={inspectedCard}
        selectedLocation={selectedLocation}
        locations={displayLocations}
        mana={mana}
        commandSpells={2}
        vp={combatDemoMode === 'victory' ? vp + 4 : vp}
        flights={flights}
        onSelectCard={setSelectedCardId}
        onInspectCard={setInspectedCard}
        onDragHoverLocation={setDragHoveredLocationId}
        onPlayCardToLocation={handlePlayCardToLocation}
      />
    </div>
  );
}
