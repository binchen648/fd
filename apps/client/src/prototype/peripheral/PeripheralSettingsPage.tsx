import { useState } from 'react';
import type { AnimationSpeed } from '../v3/vfx/vfx-types';
import {
  DEFAULT_PERIPHERAL_SETTINGS,
  type PeripheralSettings,
} from './peripheral-store';

/**
 * P7: Unified Peripheral & In-Match Settings Page.
 * Persists to localStorage and syncs animationSpeed / reduceMotion directly to `vfxDispatcher`.
 */
export function PeripheralSettingsPage({
  settings,
  onSave,
  onBack,
}: {
  settings: PeripheralSettings;
  onSave: (next: PeripheralSettings) => void;
  onBack: () => void;
}) {
  const [draft, setDraft] = useState<PeripheralSettings>(settings);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement),
  );

  const handleSave = () => {
    onSave(draft);
    setSavedToast('设置已保存并同步至对局特效引擎。');
    window.setTimeout(() => setSavedToast(null), 2400);
  };

  const handleReset = () => {
    setDraft(DEFAULT_PERIPHERAL_SETTINGS);
    onSave(DEFAULT_PERIPHERAL_SETTINGS);
    setSavedToast('已恢复默认设置。');
    window.setTimeout(() => setSavedToast(null), 2400);
  };

  const toggleFullscreen = async () => {
    if (typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen?.();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen?.();
        setIsFullscreen(false);
      }
    } catch {
      setSavedToast('当前浏览器环境不允许切换全屏。');
    }
  };

  return (
    <div className="fd-peri-main" aria-label="系统设置">
      <div className="fd-peri-header">
        <h1 className="fd-peri-title">系统设置</h1>
        <button type="button" className="fd-peri-btn is-sm" onClick={onBack}>
          返回
        </button>
      </div>

      {savedToast && (
        <div className="fd-peri-notice" role="status" aria-live="polite">
          ✦ {savedToast}
        </div>
      )}

      <div className="fd-peri-panel" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16, color: '#f4d892' }}>音频接口（预留统一音量契约）</h2>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
            <span>主音量：{draft.masterVolume}%</span>
            <input
              type="range"
              min={0}
              max={100}
              value={draft.masterVolume}
              onChange={(e) => setDraft({ ...draft, masterVolume: Number(e.target.value) })}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
            <span>音效音量：{draft.sfxVolume}%</span>
            <input
              type="range"
              min={0}
              max={100}
              value={draft.sfxVolume}
              onChange={(e) => setDraft({ ...draft, sfxVolume: Number(e.target.value) })}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 13 }}>
            <span>背景音乐：{draft.bgmVolume}%</span>
            <input
              type="range"
              min={0}
              max={100}
              value={draft.bgmVolume}
              onChange={(e) => setDraft({ ...draft, bgmVolume: Number(e.target.value) })}
            />
          </label>
        </section>

        <section style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16, color: '#f4d892' }}>演出与画面显示（实时联动 Phaser & 对局 VFX）</h2>
          <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 13 }}>
            <span>动画倍速</span>
            <select
              className="fd-peri-select"
              aria-label="动画倍速"
              value={draft.animationSpeed}
              onChange={(e) =>
                setDraft({ ...draft, animationSpeed: Number(e.target.value) as AnimationSpeed })
              }
            >
              <option value={0}>关闭特效 (0×)</option>
              <option value={0.5}>慢速 (0.5×)</option>
              <option value={1}>标准 (1×)</option>
              <option value={1.5}>快速 (1.5×)</option>
            </select>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={draft.reduceMotion}
              onChange={(e) => setDraft({ ...draft, reduceMotion: e.target.checked })}
            />
            <span>减少动态效果（关闭视差、粒子与大幅位移）</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={draft.highContrastText}
              onChange={(e) => setDraft({ ...draft, highContrastText: e.target.checked })}
            />
            <span>高对比度文本显示</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={draft.confirmBeforeExit}
              onChange={(e) => setDraft({ ...draft, confirmBeforeExit: e.target.checked })}
            />
            <span>退出房间或游戏前二次确认</span>
          </label>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 4 }}>
            <button type="button" className="fd-peri-btn is-sm" onClick={toggleFullscreen}>
              {isFullscreen ? '退出全屏' : '切换全屏'}
            </button>
          </div>
        </section>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
        <button type="button" className="fd-peri-btn is-sm" onClick={handleReset}>
          恢复默认
        </button>
        <button type="button" className="fd-peri-btn is-sm is-primary" onClick={handleSave}>
          保存设置
        </button>
      </div>
    </div>
  );
}
