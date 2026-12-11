import { useEffect, useRef } from 'react';
import { resolvePublicAssetUrl, type PeripheralRoute } from './peripheral-store';

export interface PeripheralPhaserStageProps {
  route: PeripheralRoute;
  reduceMotion: boolean;
  animationSpeed: number;
  contractPhase?: 'idle' | 'summoning' | 'linked' | 'complete';
}

interface SharedStageState {
  route: PeripheralRoute;
  reduceMotion: boolean;
  speedMultiplier: number;
  contractPhase: 'idle' | 'summoning' | 'linked' | 'complete';
  pointerNormX: number;
  pointerNormY: number;
}

/**
 * Phaser 4 Fullscreen Atmospheric & Ritual Stage.
 * - `menu`: Winter Fuyuki night sky + independent Shirou (mid-left) & Saber (foreground-left)
 *   breathing, wind shimmer & differential pointer parallax + Grail embers/snow motes.
 * - `lobby` / `room_prep` / `character_select` / `codex` / `settings`:
 *   Gothic summoning cathedral + multi-ring glowing counter-rotating floor magic circle + mana motes.
 * - `contract`: Choreographed summoning ritual (expanding circle, crimson seal burst, contract arc).
 * - Gracefully degrades to CSS backdrop in headless/jsdom environments where Canvas/WebGL is unavailable.
 */
export function PeripheralPhaserStage({
  route,
  reduceMotion,
  animationSpeed,
  contractPhase = 'idle',
}: PeripheralPhaserStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<SharedStageState>({
    route,
    reduceMotion,
    speedMultiplier: animationSpeed <= 0 ? 0 : animationSpeed,
    contractPhase,
    pointerNormX: 0,
    pointerNormY: 0,
  });

  stateRef.current.route = route;
  stateRef.current.reduceMotion = reduceMotion;
  stateRef.current.speedMultiplier = animationSpeed <= 0 ? 0 : animationSpeed;
  stateRef.current.contractPhase = contractPhase;

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (window.innerWidth <= 0 || window.innerHeight <= 0) return;
      stateRef.current.pointerNormX = (e.clientX / window.innerWidth - 0.5) * 2;
      stateRef.current.pointerNormY = (e.clientY / window.innerHeight - 0.5) * 2;
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, []);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || typeof window === 'undefined') return undefined;
    // Skip Phaser boot in jsdom / environments without Canvas 2D context
    try {
      const probe = document.createElement('canvas');
      if (!probe.getContext('2d')) return undefined;
    } catch {
      return undefined;
    }

    const shared = stateRef;
    let cancelled = false;
    let gameInstance: { destroy: (removeCanvas: boolean) => void } | null = null;

    void import('phaser').then((phaserMod) => {
      if (cancelled || !hostRef.current) return;
      const Phaser = phaserMod.default ?? phaserMod;

      class FdPeripheralScene extends Phaser.Scene {
      private menuBg?: Phaser.GameObjects.Image;
      private hallBg?: Phaser.GameObjects.Image;
      private sakura?: Phaser.GameObjects.Image;
      private rin?: Phaser.GameObjects.Image;
      private shirou?: Phaser.GameObjects.Image;
      private saber?: Phaser.GameObjects.Image;
      private circleWrapper?: Phaser.GameObjects.Container;
      private circleOuter?: Phaser.GameObjects.Graphics;
      private circleInner?: Phaser.GameObjects.Graphics;
      private contractFx?: Phaser.GameObjects.Graphics;
      private motes: Array<{
        gfx: Phaser.GameObjects.Arc;
        vx: number;
        vy: number;
        baseAlpha: number;
        phase: number;
      }> = [];
      private elapsed = 0;

      constructor() {
        super('FdPeripheralScene');
      }

      preload() {
        this.load.image('menu-bg', resolvePublicAssetUrl('/assets/fd/peripheral/main-menu-bg.jpg'));
        this.load.image('hall-bg', resolvePublicAssetUrl('/assets/fd/peripheral/lobby-hall-bg.jpg'));
        this.load.image('hero-saber', resolvePublicAssetUrl('/assets/fd/peripheral/hero-saber.png'));
        this.load.image('hero-shirou', resolvePublicAssetUrl('/assets/fd/peripheral/hero-shirou.png'));
        this.load.image('hero-rin', resolvePublicAssetUrl('/assets/fd/peripheral/hero-rin.png'));
        this.load.image('hero-sakura', resolvePublicAssetUrl('/assets/fd/peripheral/hero-sakura.png'));
      }

      create() {
        const { width, height } = this.scale;

        this.menuBg = this.add.image(width * 0.5, height * 0.5, 'menu-bg').setDepth(0);
        this.hallBg = this.add.image(width * 0.5, height * 0.5, 'hall-bg').setDepth(0).setAlpha(0);

        // Floor procedural multi-ring summoning circle (wrapped in non-rotating perspective container)
        this.circleOuter = this.add.graphics();
        this.circleInner = this.add.graphics();
        this.drawMagicCircle(this.circleOuter, 260, 0xd4af37, 0xdc2626, true);
        this.drawMagicCircle(this.circleInner, 178, 0x38bdf8, 0xf4d892, false);
        this.circleWrapper = this.add.container(width * 0.5, height * 0.78, [this.circleOuter, this.circleInner]).setDepth(3).setAlpha(0);

        // Foreground 4-hero ensemble for Main Menu (independent breathing + depth-tiered parallax)
        this.sakura = this.add.image(width * 0.10, height * 0.57, 'hero-sakura').setDepth(4).setAlpha(0.88);
        this.rin = this.add.image(width * 0.45, height * 0.56, 'hero-rin').setDepth(4.5).setAlpha(0.92);
        this.shirou = this.add.image(width * 0.21, height * 0.59, 'hero-shirou').setDepth(5).setAlpha(0.94);
        this.saber = this.add.image(width * 0.33, height * 0.61, 'hero-saber').setDepth(6);

        // Contract ritual dynamic overlay graphics
        this.contractFx = this.add.graphics().setDepth(8);

        // Subtle atmospheric motes (capped at 36 — restrained Fate embers & mana stardust)
        for (let i = 0; i < 36; i++) {
          const isWarm = i % 3 === 0;
          const color = isWarm ? 0xf59e0b : i % 3 === 1 ? 0xef4444 : 0x7dd3fc;
          const r = 1.2 + (i % 4) * 0.7;
          const arc = this.add
            .circle(Math.random() * width, Math.random() * height, r, color, 0.35)
            .setDepth(7);
          this.motes.push({
            gfx: arc,
            vx: (Math.random() - 0.5) * 14,
            vy: -(10 + Math.random() * 22),
            baseAlpha: 0.18 + Math.random() * 0.38,
            phase: Math.random() * Math.PI * 2,
          });
        }

        this.layoutStage(width, height);
        this.scale.on('resize', (gameSize: Phaser.Structs.Size) => {
          this.layoutStage(gameSize.width, gameSize.height);
        });
      }

      private drawMagicCircle(
        g: Phaser.GameObjects.Graphics,
        radius: number,
        primaryColor: number,
        accentColor: number,
        outer: boolean,
      ) {
        g.clear();
        g.lineStyle(2, primaryColor, 0.52);
        g.strokeCircle(0, 0, radius);
        g.lineStyle(1, accentColor, 0.36);
        g.strokeCircle(0, 0, radius * 0.88);
        const points = outer ? 8 : 6;
        for (let i = 0; i < points; i++) {
          const a1 = (i / points) * Math.PI * 2;
          const a2 = ((i + (outer ? 3 : 2)) / points) * Math.PI * 2;
          g.lineStyle(1.2, primaryColor, 0.32);
          g.beginPath();
          g.moveTo(Math.cos(a1) * radius * 0.88, Math.sin(a1) * radius * 0.88);
          g.lineTo(Math.cos(a2) * radius * 0.88, Math.sin(a2) * radius * 0.88);
          g.strokePath();
          g.fillStyle(accentColor, 0.58);
          g.fillCircle(Math.cos(a1) * radius, Math.sin(a1) * radius, 2.4);
        }
      }

      private layoutStage(w: number, h: number) {
        const fitCover = (img?: Phaser.GameObjects.Image) => {
          if (!img || !img.width || !img.height) return;
          const scale = Math.max(w / img.width, h / img.height) * 1.05;
          img.setScale(scale);
          img.setPosition(w * 0.5, h * 0.5);
        };
        fitCover(this.menuBg);
        fitCover(this.hallBg);

        if (this.sakura && this.sakura.height) {
          const s = (h * 0.70) / this.sakura.height;
          this.sakura.setScale(s);
          this.sakura.setPosition(w * 0.085, h * 0.54);
        }
        if (this.rin && this.rin.height) {
          const s = (h * 0.78) / this.rin.height;
          this.rin.setScale(s);
          this.rin.setPosition(w * 0.455, h * 0.62);
        }
        if (this.shirou && this.shirou.height) {
          const s = (h * 0.80) / this.shirou.height;
          this.shirou.setScale(s);
          this.shirou.setPosition(w * 0.225, h * 0.60);
        }
        if (this.saber && this.saber.height) {
          const s = (h * 0.86) / this.saber.height;
          this.saber.setScale(s);
          this.saber.setPosition(w * 0.335, h * 0.61);
        }
        if (this.circleWrapper) {
          const cy = h * 0.78;
          const baseScale = Math.min(w / 1280, 1.35);
          this.circleWrapper.setPosition(w * 0.5, cy).setScale(baseScale, baseScale * 0.34);
        }
      }

      update(_time: number, delta: number) {
        const cur = shared.current;
        const { width, height } = this.scale;
        const dt = (delta / 1000) * (cur.reduceMotion ? 0 : cur.speedMultiplier);
        this.elapsed += dt;

        const isMenu = cur.route === 'menu';
        const isContract = cur.route === 'contract';

        // Smooth crossfade between Fuyuki night sky and Cathedral hall
        const lerpRate = cur.reduceMotion ? 1 : Math.min(1, (delta / 1000) * 4.5);
        if (this.menuBg && this.hallBg) {
          this.menuBg.alpha = Phaser.Math.Linear(this.menuBg.alpha, isMenu ? 1 : 0, lerpRate);
          this.hallBg.alpha = Phaser.Math.Linear(this.hallBg.alpha, isMenu ? 0 : 1, lerpRate);
          const bgOffX = cur.reduceMotion ? 0 : -cur.pointerNormX * 14;
          const bgOffY = cur.reduceMotion ? 0 : -cur.pointerNormY * 8;
          this.menuBg.setPosition(width * 0.5 + bgOffX, height * 0.5 + bgOffY);
          this.hallBg.setPosition(width * 0.5 + bgOffX * 0.8, height * 0.5 + bgOffY * 0.8);
        }

        // Foreground 4-hero ensemble: independent breathing + subtle sway + depth-tiered parallax
        if (this.sakura && this.rin && this.shirou && this.saber) {
          const targetHeroAlpha = isMenu ? 1 : 0;
          this.sakura.alpha = Phaser.Math.Linear(this.sakura.alpha, targetHeroAlpha * 0.88, lerpRate);
          this.rin.alpha = Phaser.Math.Linear(this.rin.alpha, targetHeroAlpha * 0.92, lerpRate);
          this.shirou.alpha = Phaser.Math.Linear(this.shirou.alpha, targetHeroAlpha * 0.94, lerpRate);
          this.saber.alpha = Phaser.Math.Linear(this.saber.alpha, targetHeroAlpha, lerpRate);
          if (this.saber.alpha > 0.02) {
            const px = cur.reduceMotion ? 0 : cur.pointerNormX;
            const py = cur.reduceMotion ? 0 : cur.pointerNormY;
            const breathSakura = cur.reduceMotion ? 0 : Math.sin(this.elapsed * 1.25 + 2.4) * 3.8;
            const breathRin = cur.reduceMotion ? 0 : Math.sin(this.elapsed * 1.55 + 0.5) * 4.2;
            const breathShirou = cur.reduceMotion ? 0 : Math.sin(this.elapsed * 1.4 + 1.8) * 4.5;
            const breathSaber = cur.reduceMotion ? 0 : Math.sin(this.elapsed * 1.75 + 1.1) * 5.2;
            const swaySakura = cur.reduceMotion ? 0 : Math.sin(this.elapsed * 0.72 + 1.2) * 0.006;
            const swayRin = cur.reduceMotion ? 0 : Math.sin(this.elapsed * 0.82 + 2.0) * 0.007;
            const swaySaber = cur.reduceMotion ? 0 : Math.sin(this.elapsed * 0.9) * 0.008;
            this.sakura.setPosition(width * 0.085 + px * 11, height * 0.54 + py * 6 + breathSakura);
            this.sakura.setRotation(swaySakura);
            this.rin.setPosition(width * 0.455 + px * 14, height * 0.62 + py * 7 + breathRin);
            this.rin.setRotation(swayRin);
            this.shirou.setPosition(width * 0.225 + px * 18, height * 0.60 + py * 8 + breathShirou);
            this.saber.setPosition(width * 0.335 + px * 26, height * 0.61 + py * 11 + breathSaber);
            this.saber.setRotation(swaySaber);
          }
        }

        // Cathedral floor magic circle rotation & contract expansion (flat floor perspective)
        if (this.circleWrapper && this.circleOuter && this.circleInner) {
          const circleTargetAlpha = isMenu ? 0 : isContract ? 0.95 : 0.62;
          this.circleWrapper.alpha = Phaser.Math.Linear(this.circleWrapper.alpha, circleTargetAlpha, lerpRate);
          if (!cur.reduceMotion && circleTargetAlpha > 0) {
            const rotMul = isContract ? 2.4 : 1;
            this.circleOuter.rotation += dt * 0.16 * rotMul;
            this.circleInner.rotation -= dt * 0.28 * rotMul;
          }
          const baseScale = Math.min(width / 1280, 1.35) * (isContract ? 1.18 : 1);
          const cy = isContract ? height * 0.66 : height * 0.78;
          this.circleWrapper.setPosition(width * 0.5, cy).setScale(baseScale, baseScale * 0.34);
        }

        // P5 Contract ritual luminous link beam & crimson flash
        if (this.contractFx) {
          this.contractFx.clear();
          if (isContract && (cur.contractPhase === 'linked' || cur.contractPhase === 'complete')) {
            const pulse = cur.reduceMotion ? 0.8 : 0.6 + Math.sin(this.elapsed * 5) * 0.25;
            const y = height * 0.44;
            this.contractFx.lineStyle(3, 0xf4d892, pulse);
            this.contractFx.beginPath();
            this.contractFx.moveTo(width * 0.32, y);
            this.contractFx.lineTo(width * 0.68, y);
            this.contractFx.strokePath();
            this.contractFx.lineStyle(8, 0xef4444, pulse * 0.35);
            this.contractFx.beginPath();
            this.contractFx.moveTo(width * 0.32, y);
            this.contractFx.lineTo(width * 0.68, y);
            this.contractFx.strokePath();
            this.contractFx.fillStyle(0xfef3c7, pulse);
            this.contractFx.fillCircle(width * 0.5, y, cur.contractPhase === 'complete' ? 14 : 9);
          }
        }

        // Floating embers / mana stardust
        for (const m of this.motes) {
          if (cur.reduceMotion) {
            m.gfx.setAlpha(0.12);
            continue;
          }
          m.gfx.x += m.vx * dt;
          m.gfx.y += m.vy * dt;
          if (m.gfx.y < -12) {
            m.gfx.y = height + 12;
            m.gfx.x = Math.random() * width;
          }
          if (m.gfx.x < -12) m.gfx.x = width + 12;
          if (m.gfx.x > width + 12) m.gfx.x = -12;
          m.gfx.setAlpha(m.baseAlpha * (0.65 + 0.35 * Math.sin(this.elapsed * 2 + m.phase)));
        }
      }
    }

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host,
      width: host.clientWidth || window.innerWidth || 1280,
      height: host.clientHeight || window.innerHeight || 720,
      transparent: true,
      backgroundColor: '#060912',
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      audio: { noAudio: true },
      scene: [FdPeripheralScene],
    });
      gameInstance = game;
    });

    return () => {
      cancelled = true;
      try {
        gameInstance?.destroy(true);
      } catch {
        // ignore teardown errors
      }
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className="fd-peri-phaser-stage"
      aria-hidden="true"
      data-phaser-stage="true"
      data-stage-route={route}
    />
  );
}
