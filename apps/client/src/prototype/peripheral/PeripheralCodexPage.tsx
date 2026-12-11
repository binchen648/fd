import { useMemo, useState } from 'react';
import { FdImage } from '../../components/FdImage';
import {
  loadRealCodexEntries,
  type CodexCategory,
  type CodexEntry,
} from './peripheral-store';

const CATEGORIES: ReadonlyArray<{ id: CodexCategory; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'master', label: '御主卡' },
  { id: 'servant', label: '从者卡' },
  { id: 'servant_skill', label: '从者技能' },
  { id: 'master_skill', label: '御主技能' },
  { id: 'noble_phantasm', label: '宝具卡' },
  { id: 'event', label: '事件/局势' },
  { id: 'other', label: '其他' },
];

/**
 * P6: Real Compiled Card Codex.
 * Strictly reads `fd-playtest-v1.content-library.json` via `loadRealCodexEntries()`.
 */
export function PeripheralCodexPage({ onBack }: { onBack: () => void }) {
  const allEntries = useMemo(() => loadRealCodexEntries(), []);
  const [category, setCategory] = useState<CodexCategory>('all');
  const [query, setQuery] = useState('');
  const [inspected, setInspected] = useState<CodexEntry | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allEntries.filter((entry) => {
      if (category !== 'all' && entry.category !== category) return false;
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.id.toLowerCase().includes(q) ||
        entry.rulesText.toLowerCase().includes(q) ||
        (entry.ownerName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [allEntries, category, query]);

  return (
    <div className="fd-peri-main" aria-label="卡牌图鉴">
      <div className="fd-peri-header">
        <div>
          <h1 className="fd-peri-title">圣杯战争 · 卡牌图鉴</h1>
          <span style={{ fontSize: 12, color: 'rgba(216,206,186,0.75)' }}>
            真实编译内容包 · 共 {allEntries.length} 条正式档案（当前筛选 {filtered.length} 条）
          </span>
        </div>
        <button type="button" className="fd-peri-btn is-sm" onClick={onBack}>
          返回
        </button>
      </div>

      <div className="fd-peri-panel fd-peri-toolbar">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }} role="tablist" aria-label="图鉴分类">
          {CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              role="tab"
              aria-selected={category === cat.id}
              className={`fd-peri-btn is-sm ${category === cat.id ? 'is-primary' : ''}`}
              onClick={() => setCategory(cat.id)}
            >
              {cat.label}
            </button>
          ))}
        </div>
        <input
          type="search"
          className="fd-peri-input"
          aria-label="搜索卡牌名称或效果"
          placeholder="搜索卡名 / 从者 / 效果关键词…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ minWidth: 220 }}
        />
      </div>

      <div className="fd-peri-codex-grid" role="list" aria-label="图鉴卡牌列表">
        {filtered.slice(0, 120).map((entry) => (
          <button
            key={entry.id}
            type="button"
            role="listitem"
            className="fd-peri-codex-card"
            onClick={() => setInspected(entry)}
          >
            <FdImage src={entry.imageUrl} alt={entry.name} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
              <span className="fd-peri-badge">{entry.categoryLabelZh}</span>
              {entry.power !== undefined && entry.power !== '' && (
                <span style={{ fontSize: 11, color: '#f4d892', fontWeight: 700 }}>威 {entry.power}</span>
              )}
            </div>
            <strong style={{ fontSize: 12.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {entry.name}
            </strong>
          </button>
        ))}
        {filtered.length === 0 && (
          <div className="fd-peri-panel" style={{ gridColumn: '1 / -1', textAlign: 'center', color: '#94a3b8' }}>
            未找到符合「{query}」的正式卡牌。
          </div>
        )}
      </div>

      {inspected && (
        <div
          className="fd-peri-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`卡牌详情：${inspected.name}`}
          onClick={() => setInspected(null)}
        >
          <div className="fd-peri-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(180px, 240px) minmax(0, 1fr)', gap: 18 }}>
              <div style={{ background: '#050812', borderRadius: 8, padding: 8, border: '1px solid rgba(212,175,55,0.4)' }}>
                <FdImage
                  src={inspected.imageUrl}
                  alt={inspected.name}
                  style={{ width: '100%', maxHeight: 340, objectFit: 'contain', display: 'block' }}
                />
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  <span className="fd-peri-badge">{inspected.categoryLabelZh}</span>
                  {inspected.servantClass && <span className="fd-peri-badge is-cyan">{inspected.servantClass}</span>}
                  {inspected.ownerName && <span className="fd-peri-badge">归属：{inspected.ownerName}</span>}
                  {inspected.cost !== undefined && inspected.cost !== '' && (
                    <span className="fd-peri-badge is-cyan">费 {inspected.cost}</span>
                  )}
                  {inspected.power !== undefined && inspected.power !== '' && (
                    <span className="fd-peri-badge">威 {inspected.power}</span>
                  )}
                </div>
                <h2 style={{ margin: 0, fontSize: 22, color: '#f5dfb0' }}>{inspected.name}</h2>
                <div style={{ fontSize: 11.5, color: '#94a3b8' }}>ID: {inspected.id}</div>
                <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.65, whiteSpace: 'pre-line', color: '#e2e8f0' }}>
                  {inspected.rulesText}
                </p>
                <div style={{ marginTop: 'auto', display: 'flex', justifyContent: 'flex-end' }}>
                  <button type="button" className="fd-peri-btn is-sm" onClick={() => setInspected(null)}>
                    关闭检视
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
