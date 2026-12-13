import { FdImage } from '../../../components/FdImage';
import { useMemo, useState } from 'react';
import { V3LiveRuntimeTable } from '../V3LiveRuntimeTable';
import { resolveCardImageUrl, resolveEntityImageUrl } from '../../../state/fd-asset-registry';
import {
  loadBrowserImportedCandidates,
  loadCompiledCandidatePool,
  parseCandidateAuthoringJson,
  saveBrowserImportedCandidates,
  validateSevenSeatRoster,
  type RosterCandidateEntry,
  type SeatRosterAssignment,
} from './roster-candidate-pool';
import '../v3-tokens.css';
import '../v3-table.css';

function createEmptySevenSeats(): SeatRosterAssignment[] {
  return Array.from({ length: 7 }, (_, i) => ({
    seat: i + 1,
    masterId: '',
    servantId: '',
  }));
}

/**
 * Dedicated Roster Sandbox (`?prototype=roster-sandbox` or `VITE_DEFAULT_MODE=roster-sandbox`).
 * - Pre-match mandatory 7-seat Master + Servant configuration.
 * - Auto-loads all compiled Masters & Servants from `content-library.json` + supports browser-local B-track JSON import.
 * - Launches real 7-player manual hotseat `V3LiveRuntimeTable` with QA sandbox tools (mana adjust, phase jump, local snapshot).
 */
export function V3RosterSandbox() {
  const compiled = useMemo(() => loadCompiledCandidatePool(), []);
  const [imported, setImported] = useState<RosterCandidateEntry[]>(() =>
    loadBrowserImportedCandidates(),
  );
  const [seats, setSeats] = useState<SeatRosterAssignment[]>(() => createEmptySevenSeats());
  const [stage, setStage] = useState<'setup' | 'playing'>('setup');
  const [importError, setImportError] = useState<string | null>(null);
  const [previewCandidate, setPreviewCandidate] = useState<RosterCandidateEntry | null>(null);

  const allMasters = useMemo(
    () => [...compiled.masters, ...imported.filter((e) => e.kind === 'master' && e.initialRoster !== 'replacement_only' && !compiled.replacementOnlyIds.has(e.id))],
    [compiled.masters, compiled.replacementOnlyIds, imported],
  );
  const allServants = useMemo(
    () => [...compiled.servants, ...imported.filter((e) => e.kind === 'servant' && e.initialRoster !== 'replacement_only' && !compiled.replacementOnlyIds.has(e.id))],
    [compiled.servants, compiled.replacementOnlyIds, imported],
  );

  const compiledIdSet = useMemo(
    () => new Set([...compiled.masters.map((m) => m.id), ...compiled.servants.map((s) => s.id)]),
    [compiled],
  );

  const validation = useMemo(
    () => validateSevenSeatRoster(seats, compiledIdSet),
    [compiledIdSet, seats],
  );

  const updateSeat = (seatNum: number, patch: Partial<SeatRosterAssignment>) => {
    setSeats((prev) => prev.map((s) => (s.seat === seatNum ? { ...s, ...patch } : s)));
  };

  const handleQuickFillDefault = () => {
    setSeats(
      Array.from({ length: 7 }, (_, i) => ({
        seat: i + 1,
        masterId: compiled.masters[i]?.id ?? '',
        servantId: compiled.servants[i]?.id ?? '',
      })),
    );
  };

  const handleImportJsonFile = async (file: File | null) => {
    if (!file) return;
    setImportError(null);
    try {
      const text = await file.text();
      const entry = parseCandidateAuthoringJson(text);
      const next = [...imported.filter((e) => e.id !== entry.id), entry];
      setImported(next);
      saveBrowserImportedCandidates(next);
      setPreviewCandidate(entry);
    } catch (err) {
      setImportError(err instanceof Error ? err.message : '候选 JSON 解析失败');
    }
  };

  if (stage === 'playing') {
    return (
      <V3LiveRuntimeTable
        initialStartingServantIds={seats.map((s) => s.servantId)}
        initialStartingMasterIds={seats.map((s) => s.masterId)}
        sandboxMode
        onBackToRosterSetup={() => setStage('setup')}
      />
    );
  }

  return (
    <div
      className="v3-table-root"
      aria-label="FD 主从全量沙盒测试配置台"
      style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(0, 1.35fr) minmax(320px, 0.9fr)',
        gap: 16,
        padding: 20,
        height: '100vh',
        overflow: 'auto',
        background: 'radial-gradient(circle at top, #131828 0%, #090b12 72%)',
        color: '#f1f5f9',
      }}
    >
      {/* Left: Mandatory 7-Seat Roster Builder */}
      <section
        aria-label="七席位主从配置表"
        style={{
          background: 'rgba(13, 16, 26, 0.92)',
          border: '1px solid rgba(201, 164, 92, 0.36)',
          borderRadius: 12,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <div>
            <div style={{ fontSize: 11, letterSpacing: '0.16em', color: '#d4af37' }}>
              FD ROSTER SANDBOX · 独立浏览器本地真机沙盒
            </div>
            <h1 style={{ margin: '4px 0 0', fontSize: 20, color: '#fff8e7' }}>
              开局前请配齐 7 个席位的御主与从者
            </h1>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className="v3-wb-btn is-secondary"
              onClick={handleQuickFillDefault}
            >
              一键填入默认 7 席
            </button>
            <button
              type="button"
              className="v3-wb-btn is-secondary"
              onClick={() => setSeats(createEmptySevenSeats())}
            >
              清空重选
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gap: 10 }}>
          {seats.map((seat) => (
            <div
              key={seat.seat}
              style={{
                display: 'grid',
                gridTemplateColumns: '64px 1fr 1fr',
                gap: 10,
                alignItems: 'center',
                padding: '10px 12px',
                borderRadius: 8,
                background: 'rgba(20, 24, 38, 0.85)',
                border: '1px solid rgba(255, 255, 255, 0.08)',
              }}
            >
              <strong style={{ color: '#f5d07a' }}>P{seat.seat}</strong>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={{ color: '#94a3b8' }}>御主</span>
                <select
                  aria-label={`P${seat.seat} 御主`}
                  value={seat.masterId}
                  onChange={(e) => updateSeat(seat.seat, { masterId: e.currentTarget.value })}
                  style={{
                    background: '#0b0e17',
                    color: '#f8fafc',
                    border: '1px solid rgba(201, 164, 92, 0.35)',
                    borderRadius: 6,
                    padding: '6px 8px',
                  }}
                >
                  <option value="">— 请选择御主 —</option>
                  {allMasters.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} {m.source === 'browser_imported' ? '（未编译候选）' : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span style={{ color: '#94a3b8' }}>从者</span>
                <select
                  aria-label={`P${seat.seat} 从者`}
                  value={seat.servantId}
                  onChange={(e) => updateSeat(seat.seat, { servantId: e.currentTarget.value })}
                  style={{
                    background: '#0b0e17',
                    color: '#f8fafc',
                    border: '1px solid rgba(201, 164, 92, 0.35)',
                    borderRadius: 6,
                    padding: '6px 8px',
                  }}
                >
                  <option value="">— 请选择从者 —</option>
                  {allServants.map((sv) => (
                    <option key={sv.id} value={sv.id}>
                      {sv.name} {sv.servantClass ? `(${sv.servantClass})` : ''}{' '}
                      {sv.source === 'browser_imported' ? '（未编译候选）' : ''}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ))}
        </div>

        {!validation.valid && (
          <div
            role="alert"
            style={{
              padding: '10px 12px',
              borderRadius: 8,
              background: 'rgba(127, 29, 29, 0.35)',
              border: '1px solid rgba(248, 113, 113, 0.5)',
              color: '#fecaca',
              fontSize: 12,
            }}
          >
            <strong>尚不能开局：</strong>
            {validation.errors.slice(0, 3).join('；')}
            {validation.errors.length > 3 ? `（共 ${validation.errors.length} 项）` : ''}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'auto' }}>
          <button
            type="button"
            className="v3-wb-btn is-primary"
            disabled={!validation.valid}
            onClick={() => setStage('playing')}
            style={{ padding: '10px 22px', fontSize: 14 }}
          >
            ✦ 开始 7 人全手动真机测试局
          </button>
        </div>
      </section>

      {/* Right: Candidate Pool & B-Track JSON Importer */}
      <aside
        aria-label="御主与从者候选池"
        style={{
          background: 'rgba(13, 16, 26, 0.92)',
          border: '1px solid rgba(201, 164, 92, 0.36)',
          borderRadius: 12,
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
          overflow: 'auto',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: 16, color: '#f5d07a' }}>御主 / 从者候选池</h2>
          <p style={{ margin: '4px 0 0', fontSize: 12, color: '#94a3b8' }}>
            已自动加载内容包：{compiled.masters.length} 名御主、{compiled.servants.length} 名从者；
            本地额外导入：{imported.length} 名。
          </p>
        </div>

        <label
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 12px',
            borderRadius: 8,
            border: '1px dashed rgba(212, 175, 55, 0.6)',
            background: 'rgba(212, 175, 55, 0.08)',
            cursor: 'pointer',
            fontSize: 12,
          }}
        >
          <span>＋ 导入 B 线候选 JSON（仅存本人浏览器）</span>
          <input
            type="file"
            accept=".json,application/json"
            style={{ display: 'none' }}
            onChange={(e) => void handleImportJsonFile(e.currentTarget.files?.[0] ?? null)}
          />
        </label>

        {importError && (
          <div role="alert" style={{ color: '#fca5a5', fontSize: 12 }}>
            导入失败：{importError}
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          {[...allMasters, ...allServants].map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="v3-cand-chip"
              onClick={() => setPreviewCandidate(entry)}
              style={{
                borderColor:
                  previewCandidate?.id === entry.id
                    ? '#f5d07a'
                    : entry.source === 'browser_imported'
                      ? 'rgba(56, 189, 248, 0.6)'
                      : undefined,
              }}
            >
              {entry.kind === 'master' ? '御主' : '从者'} · {entry.name}
              {entry.source === 'browser_imported' ? ' [候选]' : ''}
            </button>
          ))}
        </div>

        {previewCandidate && (
          <div
            aria-label="候选角色技能预览"
            style={{
              marginTop: 6,
              padding: 12,
              borderRadius: 8,
              background: 'rgba(9, 11, 18, 0.85)',
              border: '1px solid rgba(255, 255, 255, 0.1)',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            {previewCandidate.source === 'compiled_runtime' && (
              <FdImage
                src={resolveEntityImageUrl(previewCandidate.kind, previewCandidate.id)}
                alt={`${previewCandidate.name}概览`}
                loading="lazy"
                style={{ width: 'min(100%, 180px)', height: 'auto', alignSelf: 'center' }}
              />
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ color: '#fff8e7' }}>{previewCandidate.name}</strong>
              <span style={{ fontSize: 11, color: '#94a3b8' }}>
                {previewCandidate.source === 'compiled_runtime'
                  ? '已编译 · 可实机开局'
                  : '浏览器导入 · 预览态'}
              </span>
            </div>
            {previewCandidate.cards.map((c) => (
              <div
                key={c.id}
                style={{
                  padding: '6px 8px',
                  borderRadius: 6,
                  background: 'rgba(255, 255, 255, 0.04)',
                  fontSize: 12,
                }}
              >
                {previewCandidate.source === 'compiled_runtime' && (
                  <FdImage
                    src={resolveCardImageUrl({ definitionId: c.id, cardType: c.cardType })}
                    alt={`${c.name}卡图`}
                    loading="lazy"
                    style={{ width: 'min(100%, 160px)', height: 'auto', display: 'block', margin: '0 auto 8px' }}
                  />
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', color: '#e2e8f0' }}>
                  <strong>{c.name}</strong>
                  <span>
                    {c.cost !== undefined ? `费 ${c.cost} ` : ''}
                    {c.power !== undefined ? `威 ${c.power}` : ''}
                  </span>
                </div>
                {c.printedText && (
                  <p style={{ margin: '4px 0 0', color: '#94a3b8', whiteSpace: 'pre-line' }}>
                    {c.printedText}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </aside>
    </div>
  );
}
