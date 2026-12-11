import { useEffect, useRef } from 'react';
import type * as PhaserTypes from 'phaser';
import { resolvePublicAssetUrl, type PeripheralRoute } from './peripheral-store';

export interface PeripheralPhaserStageProps {
  route: PeripheralRoute;
  reduceMotion: boolean;
  animationSpeed: number;
  contractPhase?: 'idle' | 'summoning' | 'linked' | 'complete';
}

/**
 * Exact anatomical UV regions (u: 0..1 left-to-right, v: 0..1 top-to-bottom)
 * measured directly from each 768x1024 RGBA portrait so ONLY hair tips, head
 * accessories, upper-chest breathing, and occasional blinks animate (1-3px).
 * Face/jaw/eyes core is strictly locked to 0.0px deformation.
 */
interface HeroIdleSpec {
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
  /** Left & right eye ellipses for brief natural blink: [cx, cy, rx, ry] */
  eyeLeft: [number, number, number, number];
  eyeRight: [number, number, number, number];
  /** Hair tip max displacement in UV (~0.0018 = ~1.6px at 1080p) */
  hairAmp: number;
  /** Ribbon max displacement in UV (smaller than hair, ~1.0-1.4px) */
  ribbonAmp: number;
  /** Upper-chest breathing vertical lift in UV (~0.0013 = ~1.2px at 1080p) */
  breathAmp: number;
  /** Independent slow breath frequency (rad/s) */
  breathFreq: number;
}

const HERO_IDLE_SPECS: readonly HeroIdleSpec[] = [
  {
    key: 'hero-sakura',
    xRatio: 0.09,
    yRatio: 0.54,
    heightRatio: 0.70,
    depth: 4,
    targetAlpha: 0.88,
    phase: 2.4,
    faceLock: [0.45, 0.21, 0.15, 0.105],
    hairZoneA: [0.20, 0.45, 0.14, 0.18],
    hairZoneB: [0.76, 0.47, 0.14, 0.18],
    ribbonZone: [0.68, 0.175, 0.11, 0.09],
    chestZone: [0.48, 0.42, 0.18, 0.10],
    eyeLeft: [0.39, 0.218, 0.036, 0.017],
    eyeRight: [0.512, 0.194, 0.036, 0.017],
    hairAmp: 0.0024,
    ribbonAmp: 0.0014,
    breathAmp: 0.0014,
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
    eyeLeft: [0.445, 0.172, 0.034, 0.017],
    eyeRight: [0.558, 0.194, 0.032, 0.016],
    hairAmp: 0.0025,
    ribbonAmp: 0.0013,
    breathAmp: 0.0015,
    breathFreq: 1.18,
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
    hairZoneA: [0.49, 0.032, 0.11, 0.032],
    hairZoneB: [0.575, 0.075, 0.045, 0.032],
    ribbonZone: [0.42, 0.07, 0.045, 0.03],
    chestZone: [0.50, 0.25, 0.14, 0.09],
    eyeLeft: [0.495, 0.096, 0.022, 0.01],
    eyeRight: [0.552, 0.103, 0.02, 0.01],
    hairAmp: 0.0016,
    ribbonAmp: 0.001,
    breathAmp: 0.0014,
    breathFreq: 1.12,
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
    hairZoneA: [0.625, 0.145, 0.11, 0.065],
    hairZoneB: [0.55, 0.022, 0.075, 0.028],
    ribbonZone: [0.34, 0.155, 0.085, 0.06],
    chestZone: [0.49, 0.255, 0.15, 0.085],
    eyeLeft: [0.48, 0.096, 0.022, 0.01],
    eyeRight: [0.54, 0.102, 0.02, 0.01],
    hairAmp: 0.0024,
    ribbonAmp: 0.0014,
    breathAmp: 0.0013,
    breathFreq: 1.08,
  },
];

const HERO_IDLE_VERTEX_SHADER = `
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
 * Subtle Fate-style Idle Motion Fragment Shader:
 * - Strict Face Lock (0.0px displacement inside face & head-core ellipse)
 * - 1-3px localized hair-tip & side-strand micro-sway (slow, organic, irregular)
 * - 1-2px head accessory / ribbon subtle follow
 * - 1-1.5px localized upper-chest/shoulder breathing (lower body/skirt 100% static)
 * - Occasional crisp natural blink (4.5-8.5s random interval, ~130ms, skin-sampled lid)
 * - Zero whole-body float, zero skirt wind, zero mouse parallax
 */
const HERO_IDLE_FRAGMENT_SHADER = `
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
uniform vec4 uEyeL;
uniform vec4 uEyeR;
uniform float uHairAmp;
uniform float uRibbonAmp;
uniform float uBreathAmp;
uniform float uBreathFreq;
uniform float uBlink;

varying vec2 vUv;

float ellipseMask(vec2 uv, vec4 rect) {
  vec2 d = (uv - rect.xy) / max(rect.zw, vec2(0.0001));
  float r = length(d);
  return 1.0 - smoothstep(0.35, 1.0, r);
}

void main() {
  vec2 uv = vUv;
  // Phaser uploads WebGL textures with FLIP_Y=true: uv.y=1 is top of head, uv.y=0 is bottom of feet.
  // Convert to top-down coordinates (topUv.y=0 at top, 1 at bottom) for anatomical region masks.
  vec2 topUv = vec2(uv.x, 1.0 - uv.y);

  // 0. Strict face lock: 0.0 inside face ellipse, smoothly rises to 1.0 outside
  vec2 faceD = (topUv - uFaceLock.xy) / max(uFaceLock.zw, vec2(0.0001));
  float outsideFace = smoothstep(0.92, 1.25, length(faceD));

  // 1. Hair tips & side strands ONLY (1-3px, slow irregular rhythm, no whole-head sway)
  float mHairA = ellipseMask(topUv, uHairA) * outsideFace;
  float mHairB = ellipseMask(topUv, uHairB) * outsideFace;
  float slowWindA = sin(uTime * 0.92 + uPhase + topUv.y * 11.0) * 0.62
                  + sin(uTime * 1.53 + uPhase * 1.7 + topUv.x * 9.0) * 0.38;
  float slowWindB = sin(uTime * 0.78 + uPhase + 1.4 + topUv.y * 13.0) * 0.65
                  + sin(uTime * 1.31 + uPhase * 2.1 - topUv.x * 8.0) * 0.35;

  vec2 hairOffset = vec2(
    (mHairA * slowWindA + mHairB * slowWindB) * uHairAmp,
    (mHairA * cos(uTime * 0.84 + uPhase + topUv.x * 7.0) + mHairB * cos(uTime * 0.72 + uPhase)) * uHairAmp * 0.25
  );

  // 2. Head accessory / ribbon micro-follow (smaller amplitude than hair)
  float mRibbon = ellipseMask(topUv, uRibbon) * outsideFace;
  float ribbonWave = sin(uTime * 0.86 + uPhase + 0.7 + topUv.y * 8.0) * 0.7
                   + sin(uTime * 1.42 + uPhase) * 0.3;
  vec2 ribbonOffset = vec2(mRibbon * ribbonWave * uRibbonAmp, mRibbon * ribbonWave * uRibbonAmp * 0.2);

  // 3. Upper-chest / shoulder subtle breathing ONLY (1-1.5px vertical lift, 0 lower-body motion)
  float mChest = ellipseMask(topUv, uChest) * outsideFace;
  float breath = sin(uTime * uBreathFreq + uPhase);
  vec2 breathOffset = vec2(0.0, mChest * breath * uBreathAmp);

  vec2 sampleUv = uv + hairOffset + ribbonOffset + breathOffset;
  float inBounds = step(0.001, sampleUv.x) * step(sampleUv.x, 0.999)
                 * step(0.001, sampleUv.y) * step(sampleUv.y, 0.999);

  vec4 tex = texture2D(iChannel0, clamp(sampleUv, 0.0, 1.0)) * inBounds;

  // 4. Optional natural brief blink (only active for ~140ms every 4.5-8.5s; 0.0 otherwise)
  if (uBlink > 0.01 && tex.a > 0.5) {
    vec2 dL = (topUv - uEyeL.xy) / max(uEyeL.zw, vec2(0.0001));
    vec2 dR = (topUv - uEyeR.xy) / max(uEyeR.zw, vec2(0.0001));
    float inL = 1.0 - smoothstep(0.72, 1.0, length(dL));
    float inR = 1.0 - smoothstep(0.72, 1.0, length(dR));
    if (inL > 0.01 || inR > 0.01) {
      vec4 eye = inL >= inR ? uEyeL : uEyeR;
      float mask = max(inL, inR);
      float topY = eye.y - eye.w;
      float botY = eye.y + eye.w;
      float lidY = mix(topY, botY, uBlink);
      if (topUv.y <= lidY) {
        // Sample character's own eyelid skin tone directly above the eye (convert back to WebGL UV)
        float sampleTopY = topY - eye.w * 0.45;
        vec4 skinSample = texture2D(iChannel0, clamp(vec2(topUv.x, 1.0 - sampleTopY), 0.0, 1.0));
        float lashEdge = smoothstep(lidY - eye.w * 0.28, lidY, topUv.y);
        vec3 closedRgb = mix(skinSample.rgb * 0.96, skinSample.rgb * 0.32, lashEdge * 0.85);
        tex.rgb = mix(tex.rgb, closedRgb, mask * min(1.0, uBlink * 1.4));
      }
    }
  }

  float a = tex.a * uAlpha;
  gl_FragColor = vec4(tex.rgb * a, a);
}
`;

interface SharedStageState {
  route: PeripheralRoute;
  reduceMotion: boolean;
  speedMultiplier: number;
  contractPhase: 'idle' | 'summoning' | 'linked' | 'complete';
}

interface HeroHandle {
  spec: HeroIdleSpec;
  shader?: PhaserTypes.GameObjects.Shader;
  image?: PhaserTypes.GameObjects.Image;
  alpha: number;
  blinkTimer: number;
  blinkProgress: number; // 0 = open, 0..1..0 during brief ~135ms blink
  blinking: boolean;
}

function nextBlinkInterval(seedOffset: number): number {
  return 4.4 + Math.random() * 4.2 + seedOffset * 0.2;
}

/**
 * Fullscreen Phaser 4 Atmospheric Stage powering FD Peripheral UI (P1–P7).
 * - Strictly static background & characters (zero mouse parallax, zero body floating)
 * - Subtle Fate-style idle micro-motion (1-3px localized hair tips, 1-1.5px upper-chest
 *   breathing, 1-1.5px ribbon follow, and low-frequency natural blinks)
 * - Strict face lock (0.0px distortion on eyes/nose/mouth/jaw)
 * - Full `reduceMotion` / `prefers-reduced-motion` static convergence
 */
export function PeripheralPhaserStage({
  route,
  reduceMotion,
  animationSpeed,
  contractPhase = 'idle',
}: PeripheralPhaserStageProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const shared = useRef<SharedStageState>({
    route,
    reduceMotion,
    speedMultiplier: animationSpeed,
    contractPhase,
  });

  useEffect(() => {
    shared.current.route = route;
    shared.current.reduceMotion = reduceMotion;
    shared.current.speedMultiplier = animationSpeed === 0 ? 0 : animationSpeed;
    shared.current.contractPhase = contractPhase;
  }, [route, reduceMotion, animationSpeed, contractPhase]);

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

    void import('phaser').then((mod) => {
      if (cancelled || !hostRef.current) return;
      const Phaser = mod.default ?? mod;

      class FdPeripheralScene extends Phaser.Scene {
        private menuBg?: PhaserTypes.GameObjects.Image;
        private hallBg?: PhaserTypes.GameObjects.Image;
        private heroes: HeroHandle[] = [];
        private circleWrapper?: PhaserTypes.GameObjects.Container;
        private circleOuter?: PhaserTypes.GameObjects.Graphics;
        private circleInner?: PhaserTypes.GameObjects.Graphics;
        private contractFx?: PhaserTypes.GameObjects.Graphics;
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
          this.load.image('hero-saber', resolvePublicAssetUrl('/assets/fd/peripheral/hero-saber.png'));
          this.load.image('hero-shirou', resolvePublicAssetUrl('/assets/fd/peripheral/hero-shirou.png'));
          this.load.image('hero-rin', resolvePublicAssetUrl('/assets/fd/peripheral/hero-rin.png'));
          this.load.image('hero-sakura', resolvePublicAssetUrl('/assets/fd/peripheral/hero-sakura.png'));
        }

        create() {
          const { width, height } = this.scale;

          this.menuBg = this.add.image(width * 0.5, height * 0.5, 'menu-bg').setDepth(0);
          this.hallBg = this.add.image(width * 0.5, height * 0.5, 'hall-bg').setDepth(0).setAlpha(0);

          // Floor procedural multi-ring summoning circle (cathedral & contract ritual only)
          this.circleOuter = this.add.graphics();
          this.circleInner = this.add.graphics();
          this.drawMagicCircle(this.circleOuter, 260, 0xd4af37, 0xdc2626, true);
          this.drawMagicCircle(this.circleInner, 178, 0x38bdf8, 0xf4d892, false);
          this.circleWrapper = this.add
            .container(width * 0.5, height * 0.78, [this.circleOuter, this.circleInner])
            .setDepth(3)
            .setAlpha(0);

          // Foreground 4-hero ensemble with localized WebGL subtle idle shader (static Canvas fallback)
          const useWebGLShader = this.renderer.type === Phaser.WEBGL && typeof this.add.shader === 'function';
          this.heroes = HERO_IDLE_SPECS.map((spec, idx) => {
            const handle: HeroHandle = {
              spec,
              alpha: spec.targetAlpha,
              blinkTimer: 2.2 + idx * 1.7 + Math.random() * 2.4,
              blinkProgress: 0,
              blinking: false,
            };
            if (useWebGLShader) {
              const shader = this.add
                .shader(
                  {
                    name: `HeroSubtleIdle_${spec.key}`,
                    vertexSource: HERO_IDLE_VERTEX_SHADER,
                    fragmentSource: HERO_IDLE_FRAGMENT_SHADER,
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
                      setUniform('uEyeL', spec.eyeLeft);
                      setUniform('uEyeR', spec.eyeRight);
                      setUniform('uHairAmp', staticMode ? 0 : spec.hairAmp);
                      setUniform('uRibbonAmp', staticMode ? 0 : spec.ribbonAmp);
                      setUniform('uBreathAmp', staticMode ? 0 : spec.breathAmp);
                      setUniform('uBreathFreq', spec.breathFreq);
                      setUniform('uBlink', staticMode ? 0 : handle.blinkProgress);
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

          // Contract ritual dynamic overlay graphics
          this.contractFx = this.add.graphics().setDepth(8);

          // Ultra-quiet ambient stardust (capped at 14 faint, slow specks so background never competes)
          for (let i = 0; i < 14; i++) {
            const color = i % 2 === 0 ? 0xf5d08a : 0x93c5fd;
            const r = 1.0 + (i % 2) * 0.5;
            const arc = this.add
              .circle(Math.random() * width, Math.random() * height, r, color, 0.14)
              .setDepth(2);
            this.motes.push({
              gfx: arc,
              vx: (Math.random() - 0.5) * 4.5,
              vy: -(4 + Math.random() * 7),
              baseAlpha: 0.07 + Math.random() * 0.11,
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
          const isContract = cur.route === 'contract';

          // Smooth crossfade between Fuyuki night sky and Cathedral hall (completely stationary)
          const lerpRate = cur.reduceMotion ? 1 : Math.min(1, rawDt * 4.5);
          if (this.menuBg && this.hallBg) {
            this.menuBg.alpha = Phaser.Math.Linear(this.menuBg.alpha, isMenu ? 1 : 0, lerpRate);
            this.hallBg.alpha = Phaser.Math.Linear(this.hallBg.alpha, isMenu ? 0 : 1, lerpRate);
          }

          // Foreground 4-hero ensemble: localized shader micro-motion + independent low-frequency blinks
          for (let i = 0; i < this.heroes.length; i++) {
            const handle = this.heroes[i]!;
            const targetA = isMenu ? handle.spec.targetAlpha : 0;
            handle.alpha = Phaser.Math.Linear(handle.alpha, targetA, lerpRate);
            const visible = handle.alpha > 0.01;

            // Update brief natural blink (4.5-8.5s random interval, ~140ms crisp close-open)
            if (staticMode || !isMenu) {
              handle.blinking = false;
              handle.blinkProgress = 0;
            } else if (handle.blinking) {
              handle.blinkTimer += dt;
              const duration = 0.14;
              if (handle.blinkTimer >= duration) {
                handle.blinking = false;
                handle.blinkProgress = 0;
                handle.blinkTimer = nextBlinkInterval(i);
              } else {
                const t = handle.blinkTimer / duration;
                handle.blinkProgress = Math.sin(t * Math.PI);
              }
            } else {
              handle.blinkTimer -= dt;
              if (handle.blinkTimer <= 0) {
                handle.blinking = true;
                handle.blinkTimer = 0;
                handle.blinkProgress = 0;
              }
            }

            if (handle.shader) {
              handle.shader.setVisible(visible);
            } else if (handle.image) {
              // Canvas fallback remains strictly static (no whole-image floating/scaling)
              handle.image.setAlpha(handle.alpha);
              handle.image.setVisible(visible);
            }
          }

          // Cathedral floor magic circle rotation & contract expansion (non-menu routes only)
          if (this.circleWrapper && this.circleOuter && this.circleInner) {
            const circleTargetAlpha = isMenu ? 0 : isContract ? 0.95 : 0.62;
            this.circleWrapper.alpha = Phaser.Math.Linear(this.circleWrapper.alpha, circleTargetAlpha, lerpRate);
            if (!staticMode && circleTargetAlpha > 0) {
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
              const pulse = staticMode ? 0.8 : 0.6 + Math.sin(this.elapsed * 5) * 0.25;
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

          // Ultra-quiet ambient stardust (disabled in reduceMotion)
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
            m.gfx.setAlpha(m.baseAlpha * (0.7 + 0.3 * Math.sin(this.elapsed * 1.4 + m.phase)));
          }
        }
      }

      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: hostRef.current,
        width: hostRef.current.clientWidth || window.innerWidth || 1280,
        height: hostRef.current.clientHeight || window.innerHeight || 720,
        transparent: true,
        antialias: true,
        scale: {
          mode: Phaser.Scale.RESIZE,
          autoCenter: Phaser.Scale.CENTER_BOTH,
        },
        scene: [FdPeripheralScene],
        banner: false,
      });
    });

    return () => {
      cancelled = true;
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
