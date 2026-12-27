import { manageCloudTraces, flushTelemetryOutbox } from '../../session/telemetry-uploader';
import { useEffect, useState } from 'react';
import { defaultExportSink } from '../../session/telemetry-sink';
import {
  defaultTelemetryStorage,
  MAX_OUTBOX_TRACES,
  type TelemetrySettingsRecord,
} from '../../session/telemetry-storage';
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
  const [savingConsent, setSavingConsent] = useState(false);
  const [telemetrySettings, setTelemetrySettings] = useState<TelemetrySettingsRecord | null>(null);
  const [outboxCount, setOutboxCount] = useState<number>(0);
  const [habitMatches, setHabitMatches] = useState<number>(0);

  useEffect(() => {
    let active = true;
    void (async () => {
      const [ts, count, profile] = await Promise.all([
        defaultTelemetryStorage.loadSettings(),
        defaultTelemetryStorage.countOutbox(),
        defaultTelemetryStorage.loadHabitProfile(),
      ]);
      if (!active) return;
      setTelemetrySettings(ts);
      setOutboxCount(count);
      setHabitMatches(profile?.sampleMatches ?? 0);
    })();
    return () => {
      active = false;
    };
  }, []);

  const handleToggleTelemetry = async (
    field: 'localRecordEnabled' | 'remoteUploadEnabled' | 'onlineRecordEnabled' | 'onlineUploadEnabled',
    checked: boolean,
  ) => {
    setSavingConsent(true);
    try {
      const next = await defaultTelemetryStorage.saveSettings({ [field]: checked });
      setTelemetrySettings(next);
      setCloudMessage('');
      if (checked && (field === 'remoteUploadEnabled' || field === 'onlineUploadEnabled')) {
        void flushTelemetryOutbox({});
      }
    } catch {
      setTelemetrySettings(await defaultTelemetryStorage.loadSettings());
      setCloudMessage('设置保存失败，当前页面已暂停上传。请检查浏览器存储，恢复后重新确认设置。');
    } finally {
      setSavingConsent(false);
    }
  };

  const handleResetTelemetryProfile = async () => {
    setSavingConsent(true);
    try {
      setTelemetrySettings(await defaultTelemetryStorage.resetIdentityAndProfile());
      setHabitMatches(0);
      setSavedToast('已重置匿名 ID 与个人玩法画像。');
      window.setTimeout(() => setSavedToast(null), 2400);
    } catch {
      setTelemetrySettings(await defaultTelemetryStorage.loadSettings());
      setCloudMessage('重置未完成，请检查浏览器存储后重试。');
    } finally {
      setSavingConsent(false);
    }
  };

  const [cloudMessage, setCloudMessage] = useState('');
  const manageCloud = async (method: 'GET' | 'DELETE') => {
    if (method === 'DELETE' && !window.confirm('删除本浏览器凭证对应的全部云端原始战报并关闭上传？本地战报和画像保留，再次开启上传会发送尚未上传的战报。')) return;
    setSavingConsent(true);
    try {
      const count = await manageCloudTraces(method);
      setCloudMessage(count === null ? '本浏览器没有可用的云端管理凭证。'
        : method === 'GET' ? `云端有效战报共 ${count} 局。` : '已关闭上传，云端剩余 0 局。');
    } catch {
      setCloudMessage('未取得云端确认，请检查网络和浏览器存储后重试。');
    } finally {
      setTelemetrySettings(await defaultTelemetryStorage.loadSettings());
      setSavingConsent(false);
    }
  };

  const handleExportTraces = async (scope: 'offline' | 'online') => {
    const mode = scope === 'offline' ? '离线' : '线上';
    const res = await defaultExportSink.downloadTracesFile(undefined, scope);
    setSavedToast(
      res.exported > 0
        ? `已导出 ${res.exported} 局${mode}战报（${res.filename}）。`
        : `当前暂无可导出的完结${mode}战报。`,
    );
    window.setTimeout(() => setSavedToast(null), 2400);
  };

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

        <fieldset disabled={!telemetrySettings || savingConsent}
          style={{ display: 'flex', flexDirection: 'column', gap: 12, border: 0, margin: 0, padding: 0, minWidth: 0 }}>
          <h2 style={{ margin: 0, fontSize: 16, color: '#f4d892' }}>AI 玩法学习与战报</h2>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
            <input
              type="checkbox"
              aria-label="记录本地离线对局以拟合个人风格"
              checked={telemetrySettings?.localRecordEnabled ?? true}
              onChange={(e) => void handleToggleTelemetry('localRecordEnabled', e.target.checked)}
            />
            <span>记录本地离线对局以拟合个人风格（已拟合 {habitMatches} 局）</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
            <input
              type="checkbox"
              aria-label="允许上传离线战报以优化 AI"
              checked={telemetrySettings?.remoteUploadEnabled ?? false}
              onChange={(e) => void handleToggleTelemetry('remoteUploadEnabled', e.target.checked)}
            />
            <span>允许上传离线战报以优化 AI</span>
          </label>
          <label>
            <input type="checkbox" checked={telemetrySettings?.onlineRecordEnabled === true}
              onChange={e => void handleToggleTelemetry('onlineRecordEnabled', e.target.checked)} />
            记录我的线上玩法，供本机 AI 学习
          </label>
          <label>
            <input type="checkbox" checked={telemetrySettings?.onlineUploadEnabled === true}
              disabled={!telemetrySettings?.onlineRecordEnabled}
              onChange={e => void handleToggleTelemetry('onlineUploadEnabled', e.target.checked)} />
            允许上传我的线上战报以优化 AI
          </label>
          <p style={{margin:0,fontSize:13,lineHeight:1.6}}>
            这些开关在本浏览器立即保存。离线记录设置从下次建房或读档生效。本机两类待传战报合计 {outboxCount} / {MAX_OUTBOX_TRACES} 局，可分别导出 .fdtrace.json。仅记录本机真人席位的选择、可见局势和结果，涵盖线上人机、多人及混合房。观战不记录。
            启用上传后会发送本机对应的待传战报及随机风格编号。关闭后停止后续上传，已上传的数据不会自动删除。重置编号会关闭两类上传并清空个人画像，旧战报仍可手动导出。
          </p>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginTop: 4 }}>
            <button
              type="button"
              className="fd-peri-btn is-sm"
              onClick={() => void handleExportTraces('offline')}
            >
              导出离线战报
            </button>
            <button type="button" className="fd-peri-btn is-sm" onClick={() => void handleExportTraces('online')}>
              导出线上战报
            </button>
            <button
              type="button"
              className="fd-peri-btn is-sm"
              onClick={() => void handleResetTelemetryProfile()}
            >
              重置匿名 ID 与个人画像
            </button>
            <button type="button" className="fd-peri-btn is-sm" onClick={() => void manageCloud('GET')}>查看云端数量</button>
            <button type="button" className="fd-peri-btn is-sm" onClick={() => void manageCloud('DELETE')}>删除云端战报</button>
          </div>
          <small>云端战报自接收起保留 90 天，到期停止导出，按小时清理。删除覆盖本浏览器凭证下两种模式和重置编号前的记录，不追溯已发布的汇总。清除浏览器数据会丢失删除凭证。</small>
          <span role="status">{cloudMessage}</span>
        </fieldset>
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
