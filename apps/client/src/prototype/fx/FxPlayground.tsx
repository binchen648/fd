import { useCallback, useRef, useState, type ReactNode } from 'react';
import { FdFxCard, type FdFxCardHandle, type FdFxCardProps, type FxCardFront } from './FdFxCard';
import { FdFxButton, useFxButtonStatus, type FxButtonStatus, type FxButtonVariant } from './FdFxButton';
import type { FxFace, FxGlowTuning, FxPhase, FxStaged } from './card-fx-state';
import { useFxStats, usePrefersReducedMotion } from './fx-runtime';
import { FX_ASSETS } from './fx-assets';
import './fx-playground.css';

/** Demo copy only — not official rule text. */
const STRIKE: FxCardFront = {
  name: '强打',
  typeLabel: '基础 · 力量',
  cost: 1,
  power: 3,
  artUrl: FX_ASSETS.strikeArt,
  text: '示例文本：用于表现层演示的基础攻击牌，不代表正式规则。',
};
const RIDING: FxCardFront = {
  name: '骑乘',
  typeLabel: '从者技能',
  cost: 2,
  power: 4,
  artUrl: FX_ASSETS.ridingArt,
  text: '示例文本：技能就绪时边缘能量流动、局部符文亮起。',
};
const COMMAND: FxCardFront = {
  name: '令咒',
  typeLabel: '御主 · 令咒',
  cost: 0,
  artUrl: FX_ASSETS.commandSpellArt,
  text: '示例文本：令咒类卡牌的激活演出样例。',
};
const KILLER: FxCardFront = {
  name: '冷血杀手',
  typeLabel: '御主技能',
  cost: 3,
  power: 5,
  artUrl: FX_ASSETS.coldKillerArt,
  text: '示例文本：多卡同屏性能测试用卡牌。',
};

type MockOutcome = 'accept' | 'reject';

/** Stand-in for an authoritative Runtime response. Clearly a local demo, never used in real tables. */
function mockAuthoritative(outcome: MockOutcome, reason: string) {
  return new Promise<{ ok: true; message?: string } | { ok: false; reason: string }>((resolve) => {
    setTimeout(() => resolve(outcome === 'accept' ? { ok: true, message: '已确认' } : { ok: false, reason }), 520);
  });
}

export function FxPlayground() {
  const [motion, setMotion] = useState(true);
  const [resetKey, setResetKey] = useState(0);
  const prefersReduced = usePrefersReducedMotion();
  const stats = useFxStats();
  const reduced = !motion || prefersReduced;

  return (
    <div className={`fxpg ${reduced ? 'fdfx-reduced' : ''}`} data-prototype-version="fx-playground">
      <header className="fxpg__header">
        <div>
          <h1>FD 卡牌表现层 Playground</h1>
          <p className="fxpg__sub">React + CSS 3D 实现（方案 B，非 Rive）。演示区的“服务端结果”为本地模拟，仅用于表现层验收。</p>
        </div>
        <div className="fxpg__toolbar">
          <label className="fxpg__toggle">
            <input type="checkbox" checked={motion} onChange={(e) => setMotion(e.target.checked)} />
            动效{prefersReduced ? '（系统已要求减少动态）' : ''}
          </label>
          <button type="button" className="fxpg__plain-btn" onClick={() => setResetKey((k) => k + 1)}>
            全部重置
          </button>
          <span className="fxpg__stat" data-testid="fx-stat-instances">卡牌实例 {stats.mountedInstances}</span>
          <span className="fxpg__stat" data-testid="fx-stat-timers">活动计时器 {stats.activeTimers}</span>
        </div>
      </header>

      <main className="fxpg__grid" key={resetKey}>
        <FlipSection motion={motion} />
        <ActivationSection motion={motion} />
        <InteractionSection motion={motion} />
        <GlowSection motion={motion} />
        <ButtonSection />
        <StressSection motion={motion} />
      </main>
    </div>
  );
}

function Section({ id, title, hint, children }: { id: string; title: string; hint: string; children: ReactNode }) {
  return (
    <section className={`fxpg__section fxpg__section--${id}`} aria-labelledby={`fxpg-${id}`}>
      <header className="fxpg__section-head">
        <h2 id={`fxpg-${id}`}>{title}</h2>
        <p>{hint}</p>
      </header>
      {children}
    </section>
  );
}

function PhaseTag({ phase }: { phase: FxPhase }) {
  return (
    <span className={`fxpg__phase ${phase === 'idle' ? '' : 'is-busy'}`} data-testid="fx-phase">
      phase: {phase}
    </span>
  );
}

/* ---------------- A. Card Flip ---------------- */
function FlipSection({ motion }: { motion: boolean }) {
  const [face, setFace] = useState<FxFace>('front');
  const [phase, setPhase] = useState<FxPhase>('idle');
  const [blocked, setBlocked] = useState(0);
  const [key, setKey] = useState(0);
  const busy = phase !== 'idle';

  const request = (next: FxFace) => {
    if (busy) {
      setBlocked((n) => n + 1);
      return;
    }
    setFace(next);
  };

  return (
    <Section id="flip" title="A · Card Flip" hint="点击卡牌或按钮翻转；翻转中重复触发会被拦截。">
      <div className="fxpg__stage">
        <FdFxCard
          key={key}
          front={STRIKE}
          face={face}
          faceTransition="flip"
          motion={motion}
          width={190}
          onClick={() => request(face === 'front' ? 'back' : 'front')}
          onPhaseChange={setPhase}
        />
      </div>
      <div className="fxpg__controls">
        <button type="button" className="fxpg__plain-btn" onClick={() => request('back')}>Flip</button>
        <button type="button" className="fxpg__plain-btn" onClick={() => request('front')}>Flip Back</button>
        <button
          type="button"
          className="fxpg__plain-btn"
          onClick={() => {
            setFace('front');
            setBlocked(0);
            setKey((k) => k + 1);
          }}
        >
          Reset
        </button>
      </div>
      <div className="fxpg__meta">
        <PhaseTag phase={phase} />
        <span data-testid="fx-flip-face">face: {face}</span>
        <span data-testid="fx-flip-blocked">已拦截重复触发 {blocked} 次</span>
      </div>
    </Section>
  );
}

/* ---------------- C. Activation / Reveal ---------------- */
function ActivationSection({ motion }: { motion: boolean }) {
  const ref = useRef<FdFxCardHandle>(null);
  const [face, setFace] = useState<FxFace>('back');
  const [phase, setPhase] = useState<FxPhase>('idle');
  const [note, setNote] = useState('');
  const [key, setKey] = useState(0);

  const onBlocked = useCallback((_t: string, reason: string) => setNote(`已拦截：${reason}`), []);

  return (
    <Section id="activation" title="C · Activation / Reveal" hint="Reveal（背→正，闪光+冲击波）与普通 Flip 是不同动画；激活四阶段：Charge → Activation → Impact → Settle。">
      <div className="fxpg__stage">
        <FdFxCard
          key={key}
          ref={ref}
          front={RIDING}
          face={face}
          faceTransition="reveal"
          skillReady={face === 'front'}
          motion={motion}
          width={190}
          onPhaseChange={setPhase}
          onTriggerBlocked={onBlocked}
        />
      </div>
      <div className="fxpg__controls">
        <button type="button" className="fxpg__plain-btn" onClick={() => { setNote(''); ref.current?.activate(); }}>Activate</button>
        <button type="button" className="fxpg__plain-btn" onClick={() => { setNote(''); setFace('front'); }} disabled={face === 'front'}>Reveal</button>
        <button type="button" className="fxpg__plain-btn" onClick={() => { setNote(''); ref.current?.impact(); }}>Impact</button>
        <button type="button" className="fxpg__plain-btn" onClick={() => { setFace('back'); setNote(''); setKey((k) => k + 1); }}>Reset</button>
      </div>
      <div className="fxpg__meta">
        <PhaseTag phase={phase} />
        <span data-testid="fx-activation-note">{note || '—'}</span>
      </div>
    </Section>
  );
}

/* ---------------- B. Glow ---------------- */
const GLOW_KEYS: Array<keyof FxGlowTuning> = ['edge', 'highlight', 'sheen', 'energy', 'runes'];
const GLOW_LABEL: Record<string, string> = { edge: '边缘光', highlight: '局部高光', sheen: '插画光泽', energy: '能量流', runes: '符文' };

function GlowSection({ motion }: { motion: boolean }) {
  const [tuning, setTuning] = useState<Required<Pick<FxGlowTuning, 'edge' | 'highlight' | 'sheen' | 'energy' | 'runes'>>>({
    edge: 1,
    highlight: 1,
    sheen: 1,
    energy: 1,
    runes: 1,
  });
  const [selected, setSelected] = useState(false);
  const [skillReady, setSkillReady] = useState(true);
  const [disabled, setDisabled] = useState(false);

  const presets: Array<{ label: string; props: Partial<FdFxCardProps> }> = [
    { label: 'Idle', props: {} },
    { label: 'Hover', props: { forceHover: true } },
    { label: 'Selected', props: { selected: true } },
    { label: 'Skill Ready', props: { skillReady: true } },
    { label: 'Disabled', props: { disabled: true, disabledReason: '魔力不足' } },
  ];

  return (
    <Section id="glow" title="B · Card Glow" hint="五种状态并排对照；右侧卡牌可真实悬停 / 点击选中，并独立调节每层光效强度。">
      <div className="fxpg__glow-row">
        {presets.map((p) => (
          <figure key={p.label} className="fxpg__glow-item">
            <FdFxCard front={RIDING} motion={motion} width={128} glowTuning={tuning} {...p.props} />
            <figcaption>{p.label}</figcaption>
          </figure>
        ))}
      </div>
      <div className="fxpg__glow-lab">
        <FdFxCard
          front={STRIKE}
          motion={motion}
          width={150}
          selected={selected}
          skillReady={skillReady}
          disabled={disabled}
          disabledReason="不可操作"
          glowTuning={tuning}
          onClick={() => setSelected((s) => !s)}
        />
        <div className="fxpg__sliders">
          {GLOW_KEYS.map((k) => (
            <label key={k} className="fxpg__slider">
              <span>{GLOW_LABEL[k]}</span>
              <input
                type="range"
                min={0}
                max={2}
                step={0.1}
                value={tuning[k as keyof typeof tuning]}
                onChange={(e) => setTuning((t) => ({ ...t, [k]: Number(e.target.value) }))}
                aria-label={`${GLOW_LABEL[k]}强度`}
              />
              <output>{tuning[k as keyof typeof tuning].toFixed(1)}×</output>
            </label>
          ))}
          <div className="fxpg__checks">
            <label><input type="checkbox" checked={selected} onChange={(e) => setSelected(e.target.checked)} /> Selected</label>
            <label><input type="checkbox" checked={skillReady} onChange={(e) => setSkillReady(e.target.checked)} /> Skill Ready</label>
            <label><input type="checkbox" checked={disabled} onChange={(e) => setDisabled(e.target.checked)} /> Disabled</label>
          </div>
        </div>
      </div>
    </Section>
  );
}

/* ---------------- D. Interaction ---------------- */
function InteractionSection({ motion }: { motion: boolean }) {
  const ownerRef = useRef<FdFxCardHandle>(null);
  const [staged, setStaged] = useState<FxStaged>('none');
  const [resolving, setResolving] = useState(false);
  const [outcome, setOutcome] = useState<MockOutcome>('accept');
  const [phase, setPhase] = useState<FxPhase>('idle');
  const submit = useFxButtonStatus();

  // Opponent / spectator view only receives front data when it is public.
  const opponentFront = staged === 'face_down' ? null : COMMAND;

  const onSubmit = async () => {
    const result = await submit.run(() => mockAuthoritative(outcome, '魔力不足（演示）'));
    if (result.ok) ownerRef.current?.activate();
    else ownerRef.current?.reject(result.reason);
  };

  return (
    <Section id="interaction" title="D · Card Interaction" hint="明置 / 暗置暂存、结算中、服务端拒绝。左为本人视角，右为对手视角（暗置时不接收正面数据）。">
      <div className="fxpg__dual">
        <figure className="fxpg__glow-item">
          <FdFxCard
            ref={ownerRef}
            front={COMMAND}
            staged={staged}
            resolving={resolving}
            motion={motion}
            width={160}
            onPhaseChange={setPhase}
          />
          <figcaption>本人视角</figcaption>
        </figure>
        <figure className="fxpg__glow-item" data-testid="fx-opponent-view">
          <FdFxCard front={opponentFront} staged={staged} resolving={resolving} motion={motion} width={160} />
          <figcaption>对手视角</figcaption>
        </figure>
      </div>
      <div className="fxpg__controls">
        <button type="button" className={`fxpg__plain-btn ${staged === 'face_up' ? 'is-on' : ''}`} onClick={() => setStaged(staged === 'face_up' ? 'none' : 'face_up')}>Staged Face Up</button>
        <button type="button" className={`fxpg__plain-btn ${staged === 'face_down' ? 'is-on' : ''}`} onClick={() => setStaged(staged === 'face_down' ? 'none' : 'face_down')}>Staged Face Down</button>
        <button type="button" className={`fxpg__plain-btn ${resolving ? 'is-on' : ''}`} onClick={() => setResolving((r) => !r)}>Resolving</button>
        <button type="button" className="fxpg__plain-btn" onClick={() => ownerRef.current?.reject('被服务端拒绝（演示）')}>Rejected</button>
      </div>
      <div className="fxpg__controls fxpg__controls--flow">
        <span className="fxpg__flow-label">模拟权威结果：</span>
        <label><input type="radio" name="fx-outcome" checked={outcome === 'accept'} onChange={() => setOutcome('accept')} /> 接受</label>
        <label><input type="radio" name="fx-outcome" checked={outcome === 'reject'} onChange={() => setOutcome('reject')} /> 拒绝</label>
        <FdFxButton variant="skill" status={submit.status} feedback={submit.feedback} onClick={onSubmit} disabled={resolving}>
          提交发动
        </FdFxButton>
      </div>
      <div className="fxpg__meta">
        <PhaseTag phase={phase} />
      </div>
    </Section>
  );
}

/* ---------------- E. Buttons ---------------- */
const VARIANTS: Array<{ v: FxButtonVariant; label: string }> = [
  { v: 'normal', label: '普通操作' },
  { v: 'primary', label: '确认出牌' },
  { v: 'danger', label: '放弃回合' },
  { v: 'skill', label: '发动技能' },
  { v: 'command-spell', label: '发动令咒' },
];
const FIXED: Array<{ label: string; status: FxButtonStatus; disabled?: boolean }> = [
  { label: 'Disabled', status: 'idle', disabled: true },
  { label: 'Pending', status: 'pending' },
  { label: 'Success', status: 'success' },
  { label: 'Rejected', status: 'rejected' },
];

function InteractiveButton({ variant, label, outcome }: { variant: FxButtonVariant; label: string; outcome: MockOutcome }) {
  const s = useFxButtonStatus();
  return (
    <FdFxButton
      variant={variant}
      status={s.status}
      feedback={s.feedback}
      onClick={() => {
        void s.run(() => mockAuthoritative(outcome, '被拒绝（演示）'));
      }}
    >
      {label}
    </FdFxButton>
  );
}

function ButtonSection() {
  const [outcome, setOutcome] = useState<MockOutcome>('accept');
  return (
    <Section id="buttons" title="E · Interactive Button" hint="第一列可真实悬停 / 按下 / 键盘操作，点击后走 Pending → 结果反馈；其余列为固定状态对照。">
      <div className="fxpg__controls">
        <span className="fxpg__flow-label">模拟权威结果：</span>
        <label><input type="radio" name="fx-btn-outcome" checked={outcome === 'accept'} onChange={() => setOutcome('accept')} /> 接受</label>
        <label><input type="radio" name="fx-btn-outcome" checked={outcome === 'reject'} onChange={() => setOutcome('reject')} /> 拒绝</label>
      </div>
      <div className="fxpg__btn-table" role="table" aria-label="按钮状态对照">
        <div className="fxpg__btn-row is-head" role="row">
          <span role="columnheader">样式</span>
          <span role="columnheader">交互</span>
          {FIXED.map((f) => (
            <span key={f.label} role="columnheader">{f.label}</span>
          ))}
        </div>
        {VARIANTS.map(({ v, label }) => (
          <div key={v} className="fxpg__btn-row" role="row">
            <span role="cell" className="fxpg__btn-name">{v}</span>
            <span role="cell"><InteractiveButton variant={v} label={label} outcome={outcome} /></span>
            {FIXED.map((f) => (
              <span key={f.label} role="cell">
                <FdFxButton variant={v} status={f.status} disabled={f.disabled}>{label}</FdFxButton>
              </span>
            ))}
          </div>
        ))}
      </div>
    </Section>
  );
}

/* ---------------- F. Stress / lifecycle ---------------- */
function StressSection({ motion }: { motion: boolean }) {
  const [mounted, setMounted] = useState(true);
  const refs = useRef<Array<FdFxCardHandle | null>>([]);
  const pool = [STRIKE, RIDING, COMMAND, KILLER];
  return (
    <Section id="stress" title="F · 多卡同屏与资源释放" hint="12 张卡同时渲染（技能就绪循环）；可批量激活，卸载后计时器与实例数应回到 0。">
      <div className="fxpg__controls">
        <button type="button" className="fxpg__plain-btn" onClick={() => setMounted((m) => !m)}>
          {mounted ? '卸载全部' : '重新挂载'}
        </button>
        <button type="button" className="fxpg__plain-btn" disabled={!mounted} onClick={() => refs.current.forEach((r) => r?.activate())}>
          全部激活
        </button>
      </div>
      {mounted && (
        <div className="fxpg__stress">
          {Array.from({ length: 12 }, (_, i) => (
            <FdFxCard
              key={i}
              ref={(r) => {
                refs.current[i] = r;
              }}
              front={pool[i % pool.length]}
              skillReady={i % 3 === 0}
              selected={i % 5 === 0}
              motion={motion}
              width={96}
            />
          ))}
        </div>
      )}
    </Section>
  );
}
