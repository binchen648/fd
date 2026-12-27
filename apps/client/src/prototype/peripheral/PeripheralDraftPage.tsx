import { useEffect, useMemo, useRef, useState } from 'react';
import {
  getMasterSaintQuartz,
  nextSaintQuartzOptionCost,
  type SaintQuartzPurchaseOption,
} from '@fd/rules/core/saint-quartz';
import type { RoomDraftProjection } from '@fd/rules/match-room';
import { FdImage } from '../../components/FdImage';
import { resolveCardImageUrl, resolveEntityImageUrl } from '../../state/fd-asset-registry';
import { compiledDraftAscension, type CandidateCardSummary, type RosterCandidateEntry } from '../v3/sandbox/roster-candidate-pool';

export interface PeripheralDraftPageProps {
  masters: readonly RosterCandidateEntry[];
  servants: readonly RosterCandidateEntry[];
  /** Authoritative MatchRoom draft projection (both local MatchRoom & remote WebSocket). */
  draft: RoomDraftProjection;
  pending?: boolean;
  notice?: string | null;
  reduceMotion: boolean;
  animationSpeed: number;
  onPickMaster: (masterId: string) => void;
  onPickServant: (servantId: string) => void;
  onBuySaintQuartz?: (option: SaintQuartzPurchaseOption) => void;
  onBackToPrep: () => void;
  onDissolveRoom?: () => void;
}

function formatCardTypeLabel(card: CandidateCardSummary): string {
  const t = card.cardType.toLowerCase();
  if (t.includes('noble') || card.name.includes('宝具')) return '宝具';
  if (t.includes('command_spell')) return '令咒';
  if (t.includes('master_overview')) return '御主卡';
  if (t.includes('servant_overview')) return '从者卡';
  if (t.includes('master_skill')) return '御主技能';
  if (t.includes('servant_skill')) return '从者技能';
  return '专属卡牌';
}

function isOverviewCard(card: CandidateCardSummary): boolean {
  return card.cardType.toLowerCase().includes('overview');
}

// Even a legacy server must never make an unverified ascension look like an opening skill.
function isRegularCard(card: CandidateCardSummary) {
  const id = card.id;
  if (id.startsWith('master.') && id.endsWith('.skill.ascension')) return false;
  // These are created only by Gravity Circle, not dealt with the starting Apostles.
  return id !== 'master.u-olga-marie.skill.np-muramasa' &&
    id !== 'master.u-olga-marie.skill.np-rasputin' && id !== 'master.u-olga-marie.skill.np-douman';
}

interface InspectModalState {
  previewId?: string;
  title: string;
  subtitle: string;
  imageUrl: string;
  cost?: number | string;
  power?: number | string;
  rulesText: string;
}

/**
 * Authoritative Two-Step Holy Grail Draft Screen:
 * Strictly driven by `RoomDraftProjection` from `MatchRoom` (local or WebSocket server).
 * Step 1: Draw Master (3 choose 1 from disjoint server-dealt pool)
 * Step 2: Draw Servant (N choose 1 from disjoint server-dealt pool)
 */
export function PeripheralDraftPage({
  masters,
  servants,
  draft,
  pending = false,
  notice,
  reduceMotion,
  animationSpeed,
  onPickMaster,
  onPickServant,
  onBuySaintQuartz,
  onBackToPrep,
  onDissolveRoom,
}: PeripheralDraftPageProps) {
  const myDraft = draft.myDraft;
  const step: 'master' | 'servant' = myDraft?.stage === 'pick_servant' ? 'servant' : 'master';

  const masterById = useMemo(() => new Map(masters.map((m) => [m.id, m])), [masters]);
  const servantById = useMemo(() => new Map(servants.map((s) => [s.id, s])), [servants]);

  const masterChoices = useMemo(
    () =>
      (myDraft?.masterChoices ?? [])
        .map((id) => masterById.get(id))
        .filter((e): e is RosterCandidateEntry => Boolean(e)),
    [myDraft?.masterChoices, masterById],
  );

  const servantChoices = useMemo(
    () =>
      (myDraft?.servantChoices ?? [])
        .map((id) => servantById.get(id))
        .filter((e): e is RosterCandidateEntry => Boolean(e)),
    [myDraft?.servantChoices, servantById],
  );

  const lockedMaster = myDraft?.lockedMasterId ? masterById.get(myDraft.lockedMasterId) ?? null : null;

  const [selectedMasterId, setSelectedMasterId] = useState<string>(() => masterChoices[0]?.id ?? '');
  const [selectedServantId, setSelectedServantId] = useState<string>(() => servantChoices[0]?.id ?? '');
  const [revealedCount, setRevealedCount] = useState<number>(reduceMotion ? 99 : 0);
  const [inspectCard, setInspectCard] = useState<InspectModalState | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(() =>
    draft.deadlineAt === null ? 0 : Math.max(0, Math.ceil((draft.deadlineAt - Date.now()) / 1000)),
  );

  const revealTimersRef = useRef<number[]>([]);

  useEffect(() => {
    if (masterChoices.length > 0 && !masterChoices.some((m) => m.id === selectedMasterId)) {
      setSelectedMasterId(masterChoices[0]!.id);
    }
  }, [masterChoices, selectedMasterId]);

  useEffect(() => {
    if (servantChoices.length > 0 && !servantChoices.some((s) => s.id === selectedServantId)) {
      setSelectedServantId(servantChoices[0]!.id);
    }
  }, [servantChoices, selectedServantId]);

  useEffect(() => {
    const deadline = draft.deadlineAt;
    if (deadline === null) return;
    const tick = () => setRemainingSec(Math.max(0, Math.ceil((deadline - Date.now()) / 1000)));
    tick();
    const id = window.setInterval(tick, 500);
    return () => window.clearInterval(id);
  }, [draft.deadlineAt]);

  const activeChoices = step === 'master' ? masterChoices : servantChoices;
  const activeSelectedId = step === 'master' ? selectedMasterId : selectedServantId;
  const focusedEntry = useMemo(
    () => activeChoices.find((c) => c.id === activeSelectedId) ?? activeChoices[0] ?? null,
    [activeChoices, activeSelectedId],
  );

  // Staggered card flip reveal choreography
  useEffect(() => {
    for (const tid of revealTimersRef.current) window.clearTimeout(tid);
    revealTimersRef.current = [];

    if (reduceMotion || animationSpeed === 0) {
      setRevealedCount(activeChoices.length);
      return;
    }

    setRevealedCount(0);
    const scale = 1 / (animationSpeed || 1);
    const timers: number[] = [];
    activeChoices.forEach((_, idx) => {
      const tid = window.setTimeout(() => {
        setRevealedCount((prev) => Math.max(prev, idx + 1));
      }, Math.round((200 + idx * 130) * scale));
      timers.push(tid);
    });
    revealTimersRef.current = timers;

    return () => {
      for (const tid of timers) window.clearTimeout(tid);
    };
  }, [step, activeChoices.length, reduceMotion, animationSpeed]);

  const ascension = myDraft?.stage === 'pick_master' && focusedEntry
    ? compiledDraftAscension(focusedEntry, draft.masterCatalogueHash) : undefined;
  const selectedCard = useRef<HTMLButtonElement>(null);
  const closeInspect = useRef<HTMLButtonElement>(null);
  const rulesRegion = useRef<HTMLDivElement>(null);
  useEffect(() => {
    setInspectCard(null);
    selectedCard.current?.focus({ preventScroll: true });
  }, [step, myDraft?.playerId, ascension?.id]);

  // Restore the same card on close; do not tab through to confirmation behind the modal.
  useEffect(() => {
    if (!inspectCard) return undefined;
    const opener = document.activeElement;
    closeInspect.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setInspectCard(null);
      }
      if (e.key !== 'Tab') return;
      const first = rulesRegion.current;
      const last = closeInspect.current;
      const focused = document.activeElement;
      if (e.shiftKey ? focused !== last : focused !== first) {
        e.preventDefault();
        (e.shiftKey ? last : first)?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, [inspectCard]);

  const detailCards = useMemo(() => {
    if (!focusedEntry) return [];
    const regular = focusedEntry.cards.filter(isRegularCard);
    const nonOverview = regular.filter((c) => !isOverviewCard(c));
    return nonOverview.length > 0 ? nonOverview : regular;
  }, [focusedEntry]);

  return (
    <main className="fd-draft-shell" aria-label={step === 'master' ? '抽取御主界面' : '抽取从者界面'}>
      {/* Top Ritual Stepper Bar */}
      <header className="fd-draft-header">
        <div className="fd-draft-stepper" aria-label="选人流程步骤">
          <span aria-current={step === 'master' ? 'step' : undefined} className={`fd-draft-step ${step === 'master' ? 'is-current' : 'is-done'}`}>
            <span className="fd-draft-step__num">01</span>
            <span>抽取御主（{draft.masterChoiceCount}选1）</span>
          </span>
          <span className="fd-draft-step__sep" aria-hidden="true">
            ──
          </span>
          <span aria-current={step === 'servant' ? 'step' : undefined} className={`fd-draft-step ${step === 'servant' ? 'is-current' : ''}`}>
            <span className="fd-draft-step__num">02</span>
            <span>抽取从者（{draft.servantChoiceCount}选1）</span>
          </span>
          <span className="fd-draft-step__sep" aria-hidden="true">
            ──
          </span>
          <span className="fd-draft-step">
            <span className="fd-draft-step__num">03</span>
            <span>七席集结（{draft.lockedCount}/7）</span>
          </span>
        </div>

        <div className="fd-draft-header__right">
          {draft.deadlineAt === null ? <span className="fd-peri-badge is-cyan">选人不限时</span> : <span className={`fd-peri-badge ${remainingSec <= 15 ? 'is-crimson' : 'is-cyan'}`} aria-label="选人剩余倒计时">
            {remainingSec > 0 ? `剩余 ${remainingSec} 秒 · 超时自动锁定` : '时间到 · 等待房间确认'}
          </span>}

          {step === 'servant' && lockedMaster && (
            <button
              type="button"
              className="fd-draft-locked-pill"
              title="点击检视已契约御主卡面"
              onClick={() =>
                setInspectCard({
                  title: lockedMaster.name,
                  subtitle: '已契约御主 · MASTER',
                  imageUrl: resolveEntityImageUrl('master', lockedMaster.id),
                  rulesText:
                    lockedMaster.cards.filter(isRegularCard)
                      .map((c) => `【${c.name}】${c.printedText}`)
                      .filter(Boolean)
                      .join('\n\n') || `御主：${lockedMaster.name}`,
                })
              }
            >
              <FdImage
                src={resolveEntityImageUrl('master', lockedMaster.id)}
                alt={lockedMaster.name}
                className="fd-draft-locked-pill__thumb"
              />
              <span className="fd-draft-locked-pill__meta">
                <span className="fd-draft-locked-pill__kicker">已选御主</span>
                <strong>{lockedMaster.name}</strong>
              </span>
            </button>
          )}

          {onDissolveRoom && <button type="button" className="fd-peri-btn is-sm is-danger" onClick={onDissolveRoom}>解散房间</button>}
          <button type="button" className="fd-peri-btn is-sm" onClick={onBackToPrep}>
            返回大厅
          </button>
        </div>
      </header>

      {/* Main Split Stage: Left Fanned Deal + Right Full Card & Skill Inspector */}
      <div className="fd-draft-body">
        <section className="fd-draft-stage" aria-label="候选卡牌区">
          <div className="fd-draft-stage__heading">
            <span className="fd-peri-badge is-cyan">
              {step === 'master'
                ? '御主候选 · 仅自己可见'
                : '从者候选 · 真名保密'}
            </span>
            <h1 className="fd-draft-stage__title">
              {step === 'master' ? '择一御主 · 确立魔术师身份' : '呼唤英灵 · 择一从者缔结契约'}
            </h1>
            <p className="fd-draft-stage__sub">
              {step === 'master'
                ? '点选卡牌查看能力。锁定后不能更换御主。'
                : '点选卡牌查看技能与宝具。确认后等待其他御主。'}
            </p>
          </div>

          <div
            className={`fd-draft-fan is-count-${activeChoices.length}`}
            role="radiogroup"
            aria-label={step === 'master' ? '御主候选卡' : '从者候选卡'}
          >
            {activeChoices.map((entry, idx) => {
              const isRevealed = idx < revealedCount;
              const isSelected = focusedEntry?.id === entry.id;
              const mid = (activeChoices.length - 1) / 2;
              const offset = idx - mid;
              const fanAngle = activeChoices.length <= 3 ? offset * 3.2 : offset * 2.4;
              const fanDrop = Math.abs(offset) * (activeChoices.length <= 3 ? 10 : 7);

              return (
                <button
                  key={`${step}-${entry.id}`}
                  type="button"
                  role="radio"
                  ref={isSelected ? selectedCard : undefined}
                  aria-checked={isSelected}
                  tabIndex={isSelected ? 0 : -1}
                  aria-disabled={pending}
                  onKeyDown={(event) => {
                    const direction = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1
                      : ['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : 0;
                    if (!direction || pending) return;
                    event.preventDefault();
                    const next = (idx + direction + activeChoices.length) % activeChoices.length;
                    const button = event.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next];
                    button?.focus();
                    button?.click();
                  }}
                  aria-label={`${entry.kind === 'master' ? '御主' : '从者'} ${entry.name}`}
                  className={`fd-draft-card ${isRevealed ? 'is-revealed' : ''} ${isSelected ? 'is-selected' : ''}`}
                  style={
                    {
                      '--fan-angle': `${fanAngle}deg`,
                      '--fan-drop': `${fanDrop}px`,
                      '--deal-delay': `${idx * 75}ms`,
                    } as React.CSSProperties
                  }
                  onClick={() => {
                    if (pending) return;
                    if (step === 'master') setSelectedMasterId(entry.id);
                    else setSelectedServantId(entry.id);
                  }}
                >
                  <div className="fd-draft-card__inner">
                    <div className="fd-draft-card__back" aria-hidden="true">
                      <div className="fd-draft-card__back-crest">✦</div>
                      <span className="fd-draft-card__back-label">
                        {step === 'master' ? 'MASTER' : 'SERVANT'}
                      </span>
                    </div>

                    <div className="fd-draft-card__front">
                      <div className="fd-draft-card__art-wrap">
                        <FdImage
                          src={resolveEntityImageUrl(entry.kind, entry.id)}
                          alt={entry.name}
                          className="fd-draft-card__art"
                        />
                      </div>
                      <div className="fd-draft-card__caption">
                        <span className="fd-draft-card__role">
                          {entry.kind === 'master'
                            ? draft.mode === 'saint_quartz_3x'
                              ? `御主 · 圣晶石 ${getMasterSaintQuartz(entry.id)}`
                              : '御主'
                            : (entry.servantClass ?? 'SERVANT')}
                        </span>
                        <strong className="fd-draft-card__name">{entry.name}</strong>
                      </div>
                      {isSelected && <span className="fd-draft-card__seal">✦ 已选中</span>}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {step === 'servant' && draft.mode === 'saint_quartz_3x' && myDraft && (() => {
            const quartz = myDraft.saintQuartz ?? 0;
            const purchased = myDraft.purchased ?? { extra_servant: 0, extra_mana: 0, pseudo_vp: 0 };
            const poolRemaining = draft.remainingServantPoolCount ?? 0;
            const servantCost = nextSaintQuartzOptionCost(purchased, 'extra_servant');
            const manaCost = nextSaintQuartzOptionCost(purchased, 'extra_mana');
            const pseudoCost = nextSaintQuartzOptionCost(purchased, 'pseudo_vp');
            return (
              <div
                className="fd-peri-panel fd-saint-quartz-shop"
                role="region"
                aria-label="圣晶石消费"
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 10,
                  padding: '10px 14px',
                  marginBottom: 10,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                  <strong style={{ color: '#f4d892' }}>✦ 圣晶石：{quartz}</strong>
                  {purchased.extra_mana > 0 && (
                    <span className="fd-peri-badge is-cyan">开局魔力 +{purchased.extra_mana}</span>
                  )}
                  {purchased.pseudo_vp > 0 && (
                    <span className="fd-peri-badge is-gold">伪战果 +{purchased.pseudo_vp}（仅淘汰生效）</span>
                  )}
                </div>
                {onBuySaintQuartz && (
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="fd-peri-btn is-sm"
                      disabled={pending || quartz < servantCost || poolRemaining <= 0}
                      onClick={() => onBuySaintQuartz('extra_servant')}
                    >
                      {poolRemaining <= 0 ? '从者池已空' : `再抽 1 名从者（${servantCost} 石）`}
                    </button>
                    <button
                      type="button"
                      className="fd-peri-btn is-sm"
                      disabled={pending || quartz < manaCost}
                      onClick={() => onBuySaintQuartz('extra_mana')}
                    >
                      开局魔力 +1（{manaCost} 石）
                    </button>
                    <button
                      type="button"
                      className="fd-peri-btn is-sm"
                      disabled={pending || quartz < pseudoCost}
                      onClick={() => onBuySaintQuartz('pseudo_vp')}
                    >
                      伪战果 +1（{pseudoCost} 石）
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          <div className="fd-draft-actions">
            {pending ? <span role="status">正在确认契约…</span> : notice && <span role="alert">{notice}</span>}
            {step === 'master' ? (
              <button
                type="button"
                className="fd-peri-btn is-primary"
                disabled={!focusedEntry || pending}
                onClick={() => focusedEntry && onPickMaster(focusedEntry.id)}
              >
                ✦ 锁定御主「{focusedEntry?.name ?? ''}」· 抽取从者
              </button>
            ) : (
              <button
                type="button"
                className="fd-peri-btn is-primary"
                disabled={!focusedEntry || pending}
                onClick={() => focusedEntry && onPickServant(focusedEntry.id)}
              >
                ✦ 确认从者「{focusedEntry?.name ?? ''}」· 进入加载大厅
              </button>
            )}
          </div>
        </section>

        {/* Right Panel: Selected Character Full Details & Real Skill/NP Cards */}
        <aside className="fd-peri-panel fd-draft-inspector" aria-label="候选角色技能详情">
          {focusedEntry && (
            <>
              <div className="fd-draft-inspector__head">
                <button
                  type="button"
                  className="fd-draft-inspector__portrait-btn"
                  title="点击放大检视完整卡面"
                  onClick={() =>
                    setInspectCard({
                      title: focusedEntry.name,
                      subtitle:
                        focusedEntry.kind === 'master'
                          ? '御主总览卡 · MASTER'
                          : `从者总览卡 · ${focusedEntry.servantClass ?? 'SERVANT'}`,
                      imageUrl: resolveEntityImageUrl(focusedEntry.kind, focusedEntry.id),
                      rulesText:
                        focusedEntry.cards
                          .filter(isOverviewCard)
                          .map((c) => c.printedText)
                          .filter(Boolean)
                          .join('\n') ||
                        `角色：${focusedEntry.name}（共 ${detailCards.length} 张专属技能/令咒/宝具卡）`,
                    })
                  }
                >
                  <FdImage
                    src={resolveEntityImageUrl(focusedEntry.kind, focusedEntry.id)}
                    alt={focusedEntry.name}
                    className="fd-draft-inspector__portrait"
                  />
                  <span className="fd-draft-inspector__zoom-hint">放大</span>
                </button>
                <div className="fd-draft-inspector__meta">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span className="fd-peri-badge is-cyan">
                      {focusedEntry.kind === 'master' ? '御主 · MASTER' : (focusedEntry.servantClass ?? 'SERVANT')}
                    </span>
                    <span className="fd-peri-badge">专属卡 {detailCards.length} 张</span>
                  </div>
                  <h2 className="fd-draft-inspector__name">{focusedEntry.name}</h2>
                  <p className="fd-draft-inspector__tip">点击下方卡牌查看完整卡面与规则。</p>
                </div>
              </div>

              {ascension && (
                <button
                  type="button"
                  className="fd-draft-skill-item fd-draft-ascension"
                  aria-label={`预览升华技：${ascension.name}`}
                  aria-describedby="draft-ascension-note"
                  onClick={() => setInspectCard({
                    previewId: ascension.id,
                    title: ascension.name,
                    subtitle: `${focusedEntry.name} · 升华技 · 解锁后可用`,
                    imageUrl: resolveCardImageUrl({ definitionId: ascension.id, cardType: ascension.cardType }),
                    cost: ascension.cost,
                    power: ascension.power,
                    rulesText: ascension.printedText || '以正式卡面印文为准。',
                  })}
                >
                  <FdImage
                    src={resolveCardImageUrl({ definitionId: ascension.id, cardType: ascension.cardType })}
                    alt=""
                    className="fd-draft-skill-item__thumb"
                  />
                  <span className="fd-draft-skill-item__body">
                    <span className="fd-draft-skill-item__top">
                      <strong className="fd-draft-skill-item__name">{ascension.name}</strong>
                      <span className="fd-peri-badge">升华技</span>
                    </span>
                    <span id="draft-ascension-note">仅供预览 · 对局中解锁后可用</span>
                  </span>
                </button>
              )}
              <div className="fd-draft-skill-list" role="list" aria-label="角色技能与宝具列表">
                {detailCards.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    role="listitem"
                    className="fd-draft-skill-item"
                    onClick={() =>
                      setInspectCard({
                        title: card.name,
                        subtitle: `${focusedEntry.name} · ${formatCardTypeLabel(card)}`,
                        imageUrl: resolveCardImageUrl({ definitionId: card.id, cardType: card.cardType }),
                        cost: card.cost,
                        power: card.power,
                        rulesText: card.printedText || '以正式卡面印文为准。',
                      })
                    }
                  >
                    <FdImage
                      src={resolveCardImageUrl({ definitionId: card.id, cardType: card.cardType })}
                      alt={card.name}
                      className="fd-draft-skill-item__thumb"
                    />
                    <div className="fd-draft-skill-item__body">
                      <div className="fd-draft-skill-item__top">
                        <strong className="fd-draft-skill-item__name">{card.name}</strong>
                        <span className="fd-draft-skill-item__tags">
                          <span className="fd-peri-badge">{formatCardTypeLabel(card)}</span>
                          {card.cost !== undefined && <span className="fd-peri-badge is-cyan">费 {card.cost}</span>}
                          {card.power !== undefined && <span className="fd-peri-badge is-crimson">威 {card.power}</span>}
                        </span>
                      </div>
                      <p className="fd-draft-skill-item__text">{card.printedText || '以正式卡面印文为准。'}</p>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </aside>
      </div>

      {/* Full-Resolution Card Inspector Modal */}
      {inspectCard && (!inspectCard.previewId || inspectCard.previewId === ascension?.id) && (
        <div
          className="fd-peri-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`检视卡面：${inspectCard.title}`}
          onClick={() => setInspectCard(null)}
        >
          <div className="fd-peri-modal fd-draft-zoom-modal" onClick={(e) => e.stopPropagation()}>
            <div className="fd-draft-zoom-modal__art-col">
              <FdImage src={inspectCard.imageUrl} alt={inspectCard.title} className="fd-draft-zoom-modal__art" />
            </div>
            <div className="fd-draft-zoom-modal__info">
              <span className="fd-peri-badge is-cyan">{inspectCard.subtitle}</span>
              <h2 style={{ margin: 0, color: '#f5dfb0', fontSize: 22 }}>{inspectCard.title}</h2>
              {(inspectCard.cost !== undefined || inspectCard.power !== undefined) && (
                <div style={{ display: 'flex', gap: 8 }}>
                  {inspectCard.cost !== undefined && (
                    <span className="fd-peri-badge is-cyan">魔力消耗：{inspectCard.cost}</span>
                  )}
                  {inspectCard.power !== undefined && (
                    <span className="fd-peri-badge is-crimson">基础威力：{inspectCard.power}</span>
                  )}
                </div>
              )}
              <div ref={rulesRegion} className="fd-draft-zoom-modal__rules" role="region" aria-label="卡牌印文" tabIndex={0}>
                {inspectCard.rulesText}
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'auto' }}>
                <button ref={closeInspect} type="button" className="fd-peri-btn is-sm is-primary" onClick={() => setInspectCard(null)}>
                  关闭检视
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
