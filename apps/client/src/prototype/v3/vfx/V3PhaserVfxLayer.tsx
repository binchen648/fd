import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { animationManager } from './AnimationManager';

export type PhaserVfxEffect =
  | { type: 'CARD_PLAY'; fromSelector?: string; toSelector?: string }
  | { type: 'ABILITY_ACTIVATE'; selector?: string }
  | { type: 'TRUE_NAME_RELEASE'; label?: string }
  | { type: 'COMMAND_SPELL_IGNITE'; selector?: string };

export interface PhaserVfxHandle {
  play: (effect: PhaserVfxEffect) => void;
}

interface SceneController {
  playCardComet: (from: { x: number; y: number }, to: { x: number; y: number }) => void;
  playAbilityCircle: (pos: { x: number; y: number }, color?: number) => void;
  playTrueNameRelease: () => void;
  playCommandSpellIgnite: (pos: { x: number; y: number }) => void;
}

function getCenter(selector?: string, fallbackX = 0.5, fallbackY = 0.5): { x: number; y: number } {
  if (typeof window === 'undefined') return { x: 640, y: 360 };
  if (selector) {
    const el = document.querySelector(selector);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) {
        return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
      }
    }
  }
  return { x: window.innerWidth * fallbackX, y: window.innerHeight * fallbackY };
}

/**
 * Transparent, non-blocking Phaser 4 WebGL VFX layer (`pointer-events: none`)
 * mounted directly over the React tabletop.
 * Dynamically imports Phaser at runtime so headless jsdom tests stay fast and error-free.
 */
export const V3PhaserVfxLayer = forwardRef<PhaserVfxHandle>(function V3PhaserVfxLayer(_props, ref) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const ctrlRef = useRef<SceneController | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof window === 'undefined') return;
    if (typeof navigator !== 'undefined' && navigator.userAgent.includes('jsdom')) return;

    let disposed = false;
    let game: { destroy: (removeCanvas: boolean) => void } | null = null;

    void import('phaser').then(({ default: Phaser }) => {
      if (disposed || !hostRef.current) return;

      class FateVfxScene extends Phaser.Scene implements SceneController {
        constructor() {
          super({ key: 'FateVfxScene' });
        }

        create() {
          if (!this.textures.exists('vfx-spark')) {
            const g = this.add.graphics();
            g.fillStyle(0xffffff, 1);
            g.fillCircle(16, 16, 14);
            g.fillStyle(0xfffbeb, 0.5);
            g.fillCircle(16, 16, 16);
            g.generateTexture('vfx-spark', 32, 32);
            g.destroy();
          }

          if (!this.textures.exists('vfx-star')) {
            const g = this.add.graphics();
            g.fillStyle(0xffffff, 1);
            g.beginPath();
            g.moveTo(24, 0);
            g.lineTo(29, 19);
            g.lineTo(48, 24);
            g.lineTo(29, 29);
            g.lineTo(24, 48);
            g.lineTo(19, 29);
            g.lineTo(0, 24);
            g.lineTo(19, 19);
            g.closePath();
            g.fillPath();
            g.generateTexture('vfx-star', 48, 48);
            g.destroy();
          }
        }

        public playCardComet(from: { x: number; y: number }, to: { x: number; y: number }) {
          if (!this.sys?.isActive()) return;
          const duration = Math.max(240, animationManager.duration(440));
          if (duration <= 0) return;

          const curve = new Phaser.Curves.QuadraticBezier(
            new Phaser.Math.Vector2(from.x, from.y),
            new Phaser.Math.Vector2((from.x + to.x) / 2, Math.min(from.y, tyFallback(to.y)) - 120),
            new Phaser.Math.Vector2(to.x, to.y),
          );

          const head = this.add.image(from.x, from.y, 'vfx-star').setScale(0.75).setTint(0xfde68a);
          head.setBlendMode(Phaser.BlendModes.ADD);

          const emitter = this.add.particles(from.x, from.y, 'vfx-spark', {
            speed: { min: 18, max: 65 },
            scale: { start: 0.45, end: 0 },
            alpha: { start: 0.95, end: 0 },
            lifespan: 380,
            tint: [0xfef08a, 0xfbbf24, 0xf59e0b],
            blendMode: Phaser.BlendModes.ADD,
            frequency: 14,
          });

          const progress = { t: 0 };
          this.tweens.add({
            targets: progress,
            t: 1,
            duration,
            ease: 'Cubic.easeOut',
            onUpdate: () => {
              const pt = curve.getPoint(progress.t);
              head.setPosition(pt.x, pt.y);
              head.setRotation(progress.t * Math.PI * 2);
              emitter.setPosition(pt.x, pt.y);
            },
            onComplete: () => {
              emitter.stop();
              head.destroy();
              this.spawnImpactRing(to.x, to.y, 0xfbbf24, 68);
              this.time.delayedCall(450, () => emitter.destroy());
            },
          });
        }

        public playAbilityCircle(pos: { x: number; y: number }, color = 0x38bdf8) {
          if (!this.sys?.isActive()) return;
          const duration = Math.max(300, animationManager.duration(720));
          if (duration <= 0) return;

          const ring = this.add.graphics({ x: pos.x, y: pos.y });
          ring.setBlendMode(Phaser.BlendModes.ADD);
          ring.lineStyle(2.5, color, 0.95);
          ring.strokeCircle(0, 0, 44);
          ring.lineStyle(1.5, 0xffffff, 0.75);
          ring.strokeCircle(0, 0, 32);

          const pts1 = [0, 120, 240].map((deg) => {
            const rad = Phaser.Math.DegToRad(deg - 90);
            return { x: Math.cos(rad) * 38, y: Math.sin(rad) * 38 };
          });
          const pts2 = [60, 180, 300].map((deg) => {
            const rad = Phaser.Math.DegToRad(deg - 90);
            return { x: Math.cos(rad) * 38, y: Math.sin(rad) * 38 };
          });
          ring.lineStyle(1.4, color, 0.85);
          ring.strokeTriangle(pts1[0]!.x, pts1[0]!.y, pts1[1]!.x, pts1[1]!.y, pts1[2]!.x, pts1[2]!.y);
          ring.strokeTriangle(pts2[0]!.x, pts2[0]!.y, pts2[1]!.x, pts2[1]!.y, pts2[2]!.x, pts2[2]!.y);

          ring.setScale(0.35);
          this.tweens.add({
            targets: ring,
            scale: 1.35,
            angle: 120,
            alpha: 0,
            duration,
            ease: 'Cubic.easeOut',
            onComplete: () => ring.destroy(),
          });

          const motes = this.add.particles(pos.x, pos.y, 'vfx-spark', {
            speed: { min: 40, max: 140 },
            angle: { min: 0, max: 360 },
            scale: { start: 0.42, end: 0 },
            alpha: { start: 0.95, end: 0 },
            lifespan: duration * 0.85,
            tint: [0xe0f2fe, color],
            blendMode: Phaser.BlendModes.ADD,
            emitting: false,
          });
          motes.explode(18, 0, 0);
          this.time.delayedCall(duration + 80, () => motes.destroy());
        }

        public playTrueNameRelease() {
          if (!this.sys?.isActive()) return;
          const duration = Math.max(400, animationManager.duration(1100));
          if (duration <= 0) return;

          const w = this.scale.width;
          const h = this.scale.height;
          const cy = h * 0.36;

          const slash = this.add.graphics();
          slash.setBlendMode(Phaser.BlendModes.ADD);
          slash.fillStyle(0xfef08a, 0.85);
          slash.fillRect(0, cy - 3, w, 6);
          slash.fillStyle(0xf59e0b, 0.35);
          slash.fillRect(0, cy - 18, w, 36);

          this.tweens.add({
            targets: slash,
            scaleY: 0.1,
            alpha: 0,
            duration: duration * 0.6,
            ease: 'Quad.easeOut',
            onComplete: () => slash.destroy(),
          });

          this.playAbilityCircle({ x: w * 0.5, y: cy }, 0xfbbf24);
          const embers = this.add.particles(w * 0.5, cy, 'vfx-spark', {
            x: { min: -w * 0.35, max: w * 0.35 },
            y: { min: -25, max: 25 },
            speedY: { min: -160, max: -50 },
            speedX: { min: -40, max: 40 },
            scale: { start: 0.5, end: 0 },
            alpha: { start: 1, end: 0 },
            lifespan: duration,
            tint: [0xfffbeb, 0xfbbf24, 0xf97316],
            blendMode: Phaser.BlendModes.ADD,
            emitting: false,
          });
          embers.explode(42, 0, 0);
          this.time.delayedCall(duration + 100, () => embers.destroy());
        }

        public playCommandSpellIgnite(pos: { x: number; y: number }) {
          if (!this.sys?.isActive()) return;
          const duration = Math.max(260, animationManager.duration(650));
          if (duration <= 0) return;
          this.spawnImpactRing(pos.x, pos.y, 0xef4444, 78);
          const sparks = this.add.particles(pos.x, pos.y, 'vfx-spark', {
            speed: { min: 55, max: 165 },
            scale: { start: 0.48, end: 0 },
            alpha: { start: 1, end: 0 },
            lifespan: duration,
            tint: [0xfee2e2, 0xef4444, 0xb91c1c],
            blendMode: Phaser.BlendModes.ADD,
            emitting: false,
          });
          sparks.explode(24, 0, 0);
          this.time.delayedCall(duration + 80, () => sparks.destroy());
        }

        private spawnImpactRing(x: number, y: number, color: number, radius: number) {
          const ring = this.add.graphics({ x, y });
          ring.setBlendMode(Phaser.BlendModes.ADD);
          ring.lineStyle(3, color, 0.95);
          ring.strokeCircle(0, 0, radius);
          ring.setScale(0.2);
          this.tweens.add({
            targets: ring,
            scale: 1.25,
            alpha: 0,
            duration: 420,
            ease: 'Cubic.easeOut',
            onComplete: () => ring.destroy(),
          });
        }
      }

      const scene = new FateVfxScene();
      ctrlRef.current = scene;
      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: host,
        width: window.innerWidth,
        height: window.innerHeight,
        transparent: true,
        banner: false,
        audio: { noAudio: true },
        scale: {
          mode: Phaser.Scale.RESIZE,
          autoCenter: Phaser.Scale.NO_CENTER,
        },
        scene: [scene],
      });
    });

    return () => {
      disposed = true;
      ctrlRef.current = null;
      game?.destroy(true);
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      play(effect: PhaserVfxEffect) {
        if (!animationManager.isEnabled()) return;
        const ctrl = ctrlRef.current;
        if (!ctrl) return;

        if (effect.type === 'CARD_PLAY') {
          const from = getCenter(effect.fromSelector, 0.48, 0.86);
          const to = getCenter(effect.toSelector, 0.5, 0.45);
          ctrl.playCardComet(from, to);
        } else if (effect.type === 'ABILITY_ACTIVATE') {
          const pos = getCenter(effect.selector, 0.82, 0.82);
          ctrl.playAbilityCircle(pos, 0x38bdf8);
        } else if (effect.type === 'TRUE_NAME_RELEASE') {
          ctrl.playTrueNameRelease();
        } else if (effect.type === 'COMMAND_SPELL_IGNITE') {
          const pos = getCenter(effect.selector, 0.14, 0.84);
          ctrl.playCommandSpellIgnite(pos);
        }
      },
    }),
    [],
  );

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        pointerEvents: 'none',
        zIndex: 'var(--v3-z-vfx, 52)' as unknown as number,
        overflow: 'clip',
      }}
    />
  );
});

function tyFallback(y: number): number {
  return Number.isFinite(y) ? y : 360;
}
