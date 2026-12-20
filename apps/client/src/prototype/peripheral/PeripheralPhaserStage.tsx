import { useEffect, useRef } from 'react';
import type * as PhaserTypes from 'phaser';
import { resolvePublicAssetUrl, type PeripheralRoute } from './peripheral-store';

export interface PeripheralPhaserStageProps {
  route: PeripheralRoute;
  reduceMotion: boolean;
  animationSpeed: number;
  draftStep?: 'master' | 'servant';
}

/**
 * Exact anatomical UV regions (u: 0..1 left-to-right, v: 0..1 top-to-bottom)
 * measured from each 768x1024 RGBA portrait for Fate Visual-Novel Title Screen motion:
 * - Zero fake blinking (100% original crisp eyes & face locked to 0.0px distortion)
 * - 4-6px graceful night-breeze hair-tip & ribbon sway (slow 3.5-4.5s rhythm)
 * - 2-3px subtle upper-chest/shoulder breathing (lower body & skirt 100% anchored)
 * - Subtle magic glow breathing (Rin's jewels, Shirou's circuits, Saber's wind aura, Sakura's petals)
 * - Zero mouse parallax
 */
interface HeroTitleSpec {
  key: string;
  xRatio: number;
  yRatio: number;
  heightRatio: number;
  depth: number;
  targetAlpha: number;
  phase: number;
  /** Locked face & head-core ellipse: [cx, cy, rx, ry] -> 0.0px motion inside */
  faceLock: [number, number, number, number];
  /** Primary hair-tip / side-strand zone: [cx, cy, rx, ry] */
  hairZoneA: [number, number, number, number];
  /** Secondary hair-tip / ahoge / opposite-strand zone: [cx, cy, rx, ry] */
  hairZoneB: [number, number, number, number];
  /** Head accessory / ribbon / bow zone: [cx, cy, rx, ry] */
  ribbonZone: [number, number, number, number];
  /** Upper-chest / shoulder breathing zone: [cx, cy, rx, ry] */
  chestZone: [number, number, number, number];
  /** Magic glow highlight zone: [cx, cy, rx, ry] */
  glowZone: [number, number, number, number];
  /** Glow color tint RGB (0..1) */
  glowTint: [number, number, number];
  /** Glow pulse strength (0..0.35) */
  glowStrength: number;
  /** Hair tip max displacement in UV (~0.0055 = ~5px at 1080p) */
  hairAmp: number;
  /** Ribbon max displacement in UV (~0.0038 = ~3.5px at 1080p) */
  ribbonAmp: number;
  /** Upper-chest breathing vertical lift in UV (~0.0030 = ~2.6px at 1080p) */
  breathAmp: number;
  /** Independent calm breath frequency (rad/s) */
  breathFreq: number;
}

const HERO_TITLE_SPECS: readonly HeroTitleSpec[] = [
  {
    key: 'hero-sakura',
    xRatio: 0.09,
    yRatio: 0.54,
    heightRatio: 0.70,
    depth: 4,
    targetAlpha: 0.88,
    phase: 2.4,
    faceLock: [0.45, 0.21, 0.15, 0.105],
    hairZoneA: [0.20, 0.45, 0.15, 0.19],
    hairZoneB: [0.76, 0.47, 0.15, 0.19],
    ribbonZone: [0.68, 0.175, 0.11, 0.09],
    chestZone: [0.48, 0.42, 0.18, 0.10],
    glowZone: [0.74, 0.56, 0.24, 0.28],
    glowTint: [0.85, 0.55, 1.0],
    glowStrength: 0.18,
    hairAmp: 0.0058,
    ribbonAmp: 0.0038,
    breathAmp: 0.0028,
    breathFreq: 1.05,
  },
  {
    key: 'hero-rin',
    xRatio: 0.455,
    yRatio: 0.62,
    heightRatio: 0.78,
    depth: 4.5,
    targetAlpha: 0.92,
    phase: 0.5,
    faceLock: [0.47, 0.185, 0.16, 0.11],
    hairZoneA: [0.16, 0.44, 0.17, 0.23],
    hairZoneB: [0.86, 0.54, 0.13, 0.15],
    ribbonZone: [0.29, 0.09, 0.10, 0.06],
    chestZone: [0.45, 0.40, 0.18, 0.11],
    glowZone: [0.83, 0.21, 0.16, 0.12],
    glowTint: [1.0, 0.86, 0.92],
    glowStrength: 0.28,
    hairAmp: 0.006,
    ribbonAmp: 0.0036,
    breathAmp: 0.003,
    breathFreq: 1.15,
  },
  {
    key: 'hero-shirou',
    xRatio: 0.225,
    yRatio: 0.60,
    heightRatio: 0.80,
    depth: 5,
    targetAlpha: 0.94,
    phase: 1.8,
    faceLock: [0.50, 0.105, 0.10, 0.07],
    hairZoneA: [0.49, 0.032, 0.11, 0.034],
    hairZoneB: [0.575, 0.075, 0.048, 0.034],
    ribbonZone: [0.42, 0.07, 0.048, 0.032],
    chestZone: [0.50, 0.25, 0.14, 0.09],
    glowZone: [0.24, 0.25, 0.13, 0.11],
    glowTint: [1.0, 0.78, 0.38],
    glowStrength: 0.26,
    hairAmp: 0.0044,
    ribbonAmp: 0.0028,
    breathAmp: 0.0028,
    breathFreq: 1.1,
  },
  {
    key: 'hero-saber',
    xRatio: 0.335,
    yRatio: 0.61,
    heightRatio: 0.86,
    depth: 6,
    targetAlpha: 1.0,
    phase: 1.1,
    faceLock: [0.49, 0.095, 0.10, 0.072],
    hairZoneA: [0.625, 0.145, 0.115, 0.068],
    hairZoneB: [0.55, 0.022, 0.078, 0.03],
    ribbonZone: [0.34, 0.155, 0.088, 0.062],
    chestZone: [0.49, 0.255, 0.15, 0.085],
    glowZone: [0.68, 0.62, 0.28, 0.22],
    glowTint: [1.0, 0.92, 0.65],
    glowStrength: 0.22,
    hairAmp: 0.0058,
    ribbonAmp: 0.004,
    breathAmp: 0.0028,
    breathFreq: 1.06,
  },
];

const HERO_TITLE_VERTEX_SHADER = `
precision mediump float;
uniform mat4 uProjectionMatrix;
attribute vec2 inPosition;
attribute vec2 inTexCoord;
varying vec2 vUv;

void main() {
  vUv = inTexCoord;
  gl_Position = uProjectionMatrix * vec4(inPosition, 0.0, 1.0);
}
`;

/**
 * Option A — Fate Visual-Novel Title Screen Fragment Shader:
 * - Strict Face Lock (0.0px distortion on eyes/nose/mouth/jaw; zero fake blinking)
 * - 4-6px graceful night-breeze hair-tip & ribbon sway (slow, organic travelling wave)
 * - 2-3px calm upper-chest/shoulder breathing (lower body/skirt 100% anchored)
 * - Luminous magic glow breathing on jewels / circuits / aura / petals
 */
const HERO_TITLE_FRAGMENT_SHADER = `
precision mediump float;

uniform sampler2D iChannel0;
uniform float uTime;
uniform float uAlpha;
uniform float uPhase;
uniform vec4 uFaceLock;
uniform vec4 uHairA;
uniform vec4 uHairB;
uniform vec4 uRibbon;
uniform vec4 uChest;
uniform vec4 uGlowZone;
uniform vec3 uGlowTint;
uniform float uGlowStrength;
uniform float uHairAmp;
uniform float uRibbonAmp;
uniform float uBreathAmp;
uniform float uBreathFreq;

varying vec2 vUv;

float ellipseMask(vec2 uv, vec4 rect) {
  vec2 d = (uv - rect.xy) / max(rect.zw, vec2(0.0001));
  float r = length(d);
  return 1.0 - smoothstep(0.28, 1.0, r);
}

void main() {
  vec2 uv = vUv;
  // Phaser uploads WebGL textures with FLIP_Y=true: uv.y=1 is top, uv.y=0 is bottom.
  vec2 topUv = vec2(uv.x, 1.0 - uv.y);

  // 0. Strict face lock: 0.0 inside face ellipse, smoothly rises to 1.0 outside
  vec2 faceD = (topUv - uFaceLock.xy) / max(uFaceLock.zw, vec2(0.0001));
  float outsideFace = smoothstep(0.92, 1.25, length(faceD));

  // 1. Hair tips & side strands (4-6px, slow ~3.8s organic night-breeze travelling wave)
  float mHairA = ellipseMask(topUv, uHairA) * outsideFace;
  float mHairB = ellipseMask(topUv, uHairB) * outsideFace;
  float breezeA = sin(uTime * 1.45 + uPhase + topUv.y * 10.5) * 0.65
                + sin(uTime * 2.25 + uPhase * 1.6 + topUv.x * 8.0) * 0.35;
  float breezeB = sin(uTime * 1.25 + uPhase + 1.3 + topUv.y * 12.0) * 0.68
                + sin(uTime * 1.95 + uPhase * 2.1 - topUv.x * 7.0) * 0.32;

  vec2 hairOffset = vec2(
    (mHairA * breezeA + mHairB * breezeB) * uHairAmp,
    (mHairA * cos(uTime * 1.2 + uPhase + topUv.x * 6.0) + mHairB * cos(uTime * 1.05 + uPhase)) * uHairAmp * 0.28
  );

  // 2. Head accessory / ribbon gentle follow (softer than hair)
  float mRibbon = ellipseMask(topUv, uRibbon) * outsideFace;
  float ribbonWave = sin(uTime * 1.35 + uPhase + 0.65 + topUv.y * 8.0) * 0.72
                   + sin(uTime * 2.1 + uPhase) * 0.28;
  vec2 ribbonOffset = vec2(mRibbon * ribbonWave * uRibbonAmp, mRibbon * ribbonWave * uRibbonAmp * 0.22);

  // 3. Upper-chest / shoulder calm breathing (2-3px vertical lift, 0 lower-body motion)
  float mChest = ellipseMask(topUv, uChest) * outsideFace;
  float breath = sin(uTime * uBreathFreq + uPhase);
  vec2 breathOffset = vec2(0.0, mChest * breath * uBreathAmp);

  vec2 sampleUv = uv + hairOffset + ribbonOffset + breathOffset;
  float inBounds = step(0.001, sampleUv.x) * step(sampleUv.x, 0.999)
                 * step(0.001, sampleUv.y) * step(sampleUv.y, 0.999);

  vec4 tex = texture2D(iChannel0, clamp(sampleUv, 0.0, 1.0)) * inBounds;

  // 4. Subtle Fate magic glow breathing on luminous gems / circuits / aura / petals
  if (uGlowStrength > 0.001 && tex.a > 0.05) {
    float mGlow = ellipseMask(topUv, uGlowZone) * outsideFace;
    float lum = dot(tex.rgb, vec3(0.299, 0.587, 0.114));
    float brightMask = smoothstep(0.42, 0.85, lum);
    float pulse = 0.5 + 0.5 * sin(uTime * 1.65 + uPhase * 1.3);
    tex.rgb += uGlowTint * (mGlow * brightMask * pulse * uGlowStrength);
  }

  float a = tex.a * uAlpha;
  gl_FragColor = vec4(tex.rgb * a, a);
}
`;

interface SharedStageState {
  route: PeripheralRoute;
  reduceMotion: boolean;
  speedMultiplier: number;
  draftStep: 'master' | 'servant';
}

interface HeroHandle {
  spec: HeroTitleSpec;
  shader?: PhaserTypes.GameObjects.Shader;
  image?: PhaserTypes.GameObjects.Image;
  alpha: number;
}

/**
 * Fullscreen Phaser 4 Atmospheric Stage powering FD Peripheral UI (P1–P7).
 * - Rock-steady background & portraits (zero mouse parallax, zero fake blinking)
 * - Fate Visual-Novel Title Screen motion: 4-6px graceful hair/ribbon breeze,
 *   2-3px calm upper-chest breathing, magic glow pulse (jewels/circuits/aura/Grail beam)
 * - Strict face lock (0.0px distortion on eyes/nose/mouth/jaw)
 * - Full `reduceMotion` / `prefers-reduced-motion` static convergence
 */
export function PeripheralPhaserStage({
  route,
  reduceMotion,
  animationSpeed,
  draftStep = 'master',
}: PeripheralPhaserStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const shared = useRef<SharedStageState>({
    route,
    reduceMotion,
    speedMultiplier: animationSpeed,
    draftStep,
  });

  useEffect(() => {
    shared.current.route = route;
    shared.current.reduceMotion = reduceMotion;
    shared.current.speedMultiplier = animationSpeed === 0 ? 0 : animationSpeed;
    shared.current.draftStep = draftStep;
  }, [route, reduceMotion, animationSpeed, draftStep]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    // Skip Phaser boot in headless jsdom environments without real 2D/WebGL canvas support
    try {
      const probe = document.createElement('canvas');
      if (typeof probe.getContext !== 'function' || !probe.getContext('2d')) {
        return;
      }
    } catch {
      return;
    }

    let cancelled = false;
    let game: PhaserTypes.Game | null = null;
    let cleanupResize: (() => void) | null = null;

    void import('phaser').then((mod) => {
      if (cancelled || !hostRef.current) return;
      const Phaser = mod.default ?? mod;

      class FdPeripheralScene extends Phaser.Scene {
        private menuBg?: PhaserTypes.GameObjects.Image;
        private hallBg?: PhaserTypes.GameObjects.Image;
        private draftBg?: PhaserTypes.GameObjects.Image;
        private grailBeamGlow?: PhaserTypes.GameObjects.Graphics;
        private heroes: HeroHandle[] = [];
        private circleWrapper?: PhaserTypes.GameObjects.Container;
        private circleOuter?: PhaserTypes.GameObjects.Graphics;
        private circleInner?: PhaserTypes.GameObjects.Graphics;
        private motes: Array<{
          gfx: PhaserTypes.GameObjects.Arc;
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
          this.load.image('draft-bg', resolvePublicAssetUrl('/assets/fd/peripheral/draft-terrace-bg.jpg'));
          this.load.image('hero-saber', resolvePublicAssetUrl('/assets/fd/peripheral/hero-saber.png'));
          this.load.image('hero-shirou', resolvePublicAssetUrl('/assets/fd/peripheral/hero-shirou.png'));
          this.load.image('hero-rin', resolvePublicAssetUrl('/assets/fd/peripheral/hero-rin.png'));
          this.load.image('hero-sakura', resolvePublicAssetUrl('/assets/fd/peripheral/hero-sakura.png'));
        }

        create() {
          const { width, height } = this.scale;

          this.menuBg = this.add.image(width * 0.5, height * 0.5, 'menu-bg').setDepth(0);
          this.hallBg = this.add.image(width * 0.5, height * 0.5, 'hall-bg').setDepth(0).setAlpha(0);
          this.draftBg = this.add.image(width * 0.5, height * 0.5, 'draft-bg').setDepth(0).setAlpha(0);

          // Distant Mt. Enzo Grail beam soft breathing glow (background depth 1, non-intrusive)
          this.grailBeamGlow = this.add.graphics().setDepth(1).setBlendMode(Phaser.BlendModes.ADD);

          // Floor procedural multi-ring summoning circle (cathedral & contract ritual only)
          this.circleOuter = this.add.graphics();
          this.circleInner = this.add.graphics();
          this.drawMagicCircle(this.circleOuter, 260, 0xd4af37, 0xdc2626, true);
          this.drawMagicCircle(this.circleInner, 178, 0x38bdf8, 0xf4d892, false);
          this.circleWrapper = this.add
            .container(width * 0.5, height * 0.78, [this.circleOuter, this.circleInner])
            .setDepth(3)
            .setAlpha(0);

          // Foreground 4-hero ensemble with Fate Title Screen localized WebGL shader
          const useWebGLShader = this.renderer.type === Phaser.WEBGL && typeof this.add.shader === 'function';
          this.heroes = HERO_TITLE_SPECS.map((spec) => {
            const handle: HeroHandle = { spec, alpha: spec.targetAlpha };
            if (useWebGLShader) {
              const shader = this.add
                .shader(
                  {
                    name: `HeroTitleIdle_${spec.key}`,
                    vertexSource: HERO_TITLE_VERTEX_SHADER,
                    fragmentSource: HERO_TITLE_FRAGMENT_SHADER,
                    setupUniforms: (setUniform: (name: string, value: unknown) => void) => {
                      const staticMode = shared.current.reduceMotion || shared.current.speedMultiplier === 0;
                      setUniform('iChannel0', 0);
                      setUniform('uTime', this.elapsed);
                      setUniform('uAlpha', handle.alpha);
                      setUniform('uPhase', spec.phase);
                      setUniform('uFaceLock', spec.faceLock);
                      setUniform('uHairA', spec.hairZoneA);
                      setUniform('uHairB', spec.hairZoneB);
                      setUniform('uRibbon', spec.ribbonZone);
                      setUniform('uChest', spec.chestZone);
                      setUniform('uGlowZone', spec.glowZone);
                      setUniform('uGlowTint', spec.glowTint);
                      setUniform('uGlowStrength', staticMode ? 0 : spec.glowStrength);
                      setUniform('uHairAmp', staticMode ? 0 : spec.hairAmp);
                      setUniform('uRibbonAmp', staticMode ? 0 : spec.ribbonAmp);
                      setUniform('uBreathAmp', staticMode ? 0 : spec.breathAmp);
                      setUniform('uBreathFreq', spec.breathFreq);
                    },
                  },
                  width * spec.xRatio,
                  height * spec.yRatio,
                  768,
                  1024,
                  [spec.key],
                )
                .setDepth(spec.depth);
              handle.shader = shader;
            } else {
              handle.image = this.add
                .image(width * spec.xRatio, height * spec.yRatio, spec.key)
                .setDepth(spec.depth)
                .setAlpha(spec.targetAlpha);
            }
            return handle;
          });

          // Restrained warm-gold & faint-crimson ambient embers (20 slow specs, calm night atmosphere)
          for (let i = 0; i < 20; i++) {
            const color = i % 3 === 0 ? 0xf5d08a : i % 3 === 1 ? 0xfca5a5 : 0x93c5fd;
            const r = 1.0 + (i % 3) * 0.45;
            const arc = this.add
              .circle(Math.random() * width, Math.random() * height, r, color, 0.16)
              .setDepth(2);
            this.motes.push({
              gfx: arc,
              vx: 2.5 + Math.random() * 5.0, // gentle left-to-right drift matching the hair breeze
              vy: -(5 + Math.random() * 9),
              baseAlpha: 0.09 + Math.random() * 0.14,
              phase: Math.random() * Math.PI * 2,
            });
          }

          this.layoutStage(width, height);
          this.scale.on('resize', (gameSize: PhaserTypes.Structs.Size) => {
            this.layoutStage(gameSize.width, gameSize.height);
          });
        }

        private drawMagicCircle(
          g: PhaserTypes.GameObjects.Graphics,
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
          const fitCover = (img?: PhaserTypes.GameObjects.Image) => {
            if (!img || !img.width || !img.height) return;
            const scale = Math.max(w / img.width, h / img.height);
            img.setScale(scale);
            img.setPosition(w * 0.5, h * 0.5);
          };
          fitCover(this.menuBg);
          fitCover(this.hallBg);
          fitCover(this.draftBg);

          for (const handle of this.heroes) {
            const { spec } = handle;
            const targetH = h * spec.heightRatio;
            const targetW = targetH * (768 / 1024);
            if (handle.shader) {
              handle.shader.setSize(targetW, targetH);
              handle.shader.setPosition(w * spec.xRatio, h * spec.yRatio);
            } else if (handle.image && handle.image.height) {
              handle.image.setScale(targetH / handle.image.height);
              handle.image.setPosition(w * spec.xRatio, h * spec.yRatio);
            }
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
          const rawDt = Math.min(delta / 1000, 0.05);
          const staticMode = cur.reduceMotion || cur.speedMultiplier === 0;
          const dt = staticMode ? 0 : rawDt * cur.speedMultiplier;
          this.elapsed += dt;

          const isMenu = cur.route === 'menu';
          const isTerrace = cur.route === 'draft' || cur.route === 'loading';
          const isHall = !isMenu && !isTerrace;

          // Smooth crossfade between Fuyuki night sky, Cathedral hall, and Moonlit Terrace (stationary)
          const lerpRate = cur.reduceMotion ? 1 : Math.min(1, rawDt * 4.5);
          if (this.menuBg && this.hallBg && this.draftBg) {
            this.menuBg.alpha = Phaser.Math.Linear(this.menuBg.alpha, isMenu ? 1 : 0, lerpRate);
            this.hallBg.alpha = Phaser.Math.Linear(this.hallBg.alpha, isHall ? 1 : 0, lerpRate);
            this.draftBg.alpha = Phaser.Math.Linear(this.draftBg.alpha, isTerrace ? 1 : 0, lerpRate);
          }

          // Distant Mt. Enzo Grail beam calm atmospheric breathing glow (multi-step soft feather, zero hard edge)
          if (this.grailBeamGlow) {
            this.grailBeamGlow.clear();
            if ((isMenu || isTerrace) && !staticMode) {
              const bgAlpha = isMenu ? (this.menuBg?.alpha ?? 0) : (this.draftBg?.alpha ?? 0);
              if (bgAlpha > 0.1) {
                const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 1.15);
                const gx = isMenu ? width * 0.799 : width * 0.78;
                const gy = isMenu ? height * 0.42 : height * 0.36;
                const tint = isTerrace ? 0xf87171 : 0xf5d08a;
                const baseA = (0.012 + pulse * 0.022) * bgAlpha;
                for (let step = 5; step >= 1; step--) {
                  const ratio = step / 5;
                  this.grailBeamGlow.fillStyle(tint, baseA * (1.2 - ratio * 0.7));
                  this.grailBeamGlow.fillEllipse(gx, gy, width * 0.045 * ratio, height * 0.18 * ratio);
                }
              }
            }
          }

          // Foreground 4-hero ensemble: shader-driven localized hair breeze, breathing & magic glow
          for (const handle of this.heroes) {
            const targetA = isMenu ? handle.spec.targetAlpha : 0;
            handle.alpha = Phaser.Math.Linear(handle.alpha, targetA, lerpRate);
            const visible = handle.alpha > 0.01;
            if (handle.shader) {
              handle.shader.setVisible(visible);
            } else if (handle.image) {
              handle.image.setAlpha(handle.alpha);
              handle.image.setVisible(visible);
            }
          }

          // Floor magic circle rotation (cathedral hall & moonlit terrace draft/loading)
          if (this.circleWrapper && this.circleOuter && this.circleInner) {
            const circleTargetAlpha = isMenu ? 0 : isTerrace ? 0.56 : 0.62;
            this.circleWrapper.alpha = Phaser.Math.Linear(this.circleWrapper.alpha, circleTargetAlpha, lerpRate);
            if (!staticMode && circleTargetAlpha > 0) {
              const rotMul = cur.route === 'loading' ? 1.55 : cur.draftStep === 'servant' ? 1.25 : 1;
              this.circleOuter.rotation += dt * 0.14 * rotMul;
              this.circleInner.rotation -= dt * 0.24 * rotMul;
            }
            const baseScale = Math.min(width / 1280, 1.35) * (isTerrace ? 0.94 : 1);
            const cx = isTerrace ? width * 0.36 : width * 0.5;
            const cy = isTerrace ? height * 0.81 : height * 0.78;
            this.circleWrapper.setPosition(cx, cy).setScale(baseScale, baseScale * 0.32);
          }

          // Calm wind-drifting embers / mana stardust (disabled in reduceMotion)
          for (const m of this.motes) {
            if (staticMode) {
              m.gfx.setAlpha(0);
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
            m.gfx.setAlpha(m.baseAlpha * (0.65 + 0.35 * Math.sin(this.elapsed * 1.5 + m.phase)));
          }
        }
      }

      const host = hostRef.current;
      const readHostSize = () => ({
        w: Math.max(1, Math.round(host.clientWidth || window.innerWidth || 1280)),
        h: Math.max(1, Math.round(host.clientHeight || window.innerHeight || 720)),
      });
      const initial = readHostSize();

      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: host,
        width: initial.w,
        height: initial.h,
        transparent: true,
        antialias: true,
        scale: {
          mode: Phaser.Scale.NONE,
        },
        scene: [FdPeripheralScene],
        banner: false,
      });

      const syncCanvasSize = () => {
        if (!game) return;
        const { w, h } = readHostSize();
        if (game.scale.width !== w || game.scale.height !== h) {
          game.scale.resize(w, h);
        }
      };

      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(syncCanvasSize) : null;
      ro?.observe(host);
      window.addEventListener('resize', syncCanvasSize);
      cleanupResize = () => {
        ro?.disconnect();
        window.removeEventListener('resize', syncCanvasSize);
      };
    });

    return () => {
      cancelled = true;
      cleanupResize?.();
      game?.destroy(true);
    };
  }, []);

  return (
    <div
      ref={hostRef}
      className="fd-peri-phaser-stage"
      aria-hidden="true"
      data-phaser-stage="true"
    />
  );
}
