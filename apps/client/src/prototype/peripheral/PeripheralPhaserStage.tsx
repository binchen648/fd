import { useEffect, useRef } from 'react';
import type * as PhaserTypes from 'phaser';
import { resolvePublicAssetUrl, type PeripheralRoute } from './peripheral-store';

export interface PeripheralPhaserStageProps {
  route: PeripheralRoute;
  reduceMotion: boolean;
  animationSpeed: number;
  contractPhase?: 'idle' | 'summoning' | 'linked' | 'complete';
}

interface HeroSpec {
  key: string;
  xRatio: number;
  yRatio: number;
  heightRatio: number;
  depth: number;
  targetAlpha: number;
  phase: number;
  faceX: number;
  faceYTop: number; // 0 = top of image, 1 = bottom of image
  hairWindAmp: number;
  hemWindAmp: number;
  breathAmp: number;
}

const HERO_SPECS: readonly HeroSpec[] = [
  {
    key: 'hero-sakura',
    xRatio: 0.085,
    yRatio: 0.54,
    heightRatio: 0.70,
    depth: 4,
    targetAlpha: 0.88,
    phase: 2.4,
    faceX: 0.48,
    faceYTop: 0.22,
    hairWindAmp: 0.0075,
    hemWindAmp: 0.009,
    breathAmp: 0.0042,
  },
  {
    key: 'hero-rin',
    xRatio: 0.455,
    yRatio: 0.62,
    heightRatio: 0.78,
    depth: 4.5,
    targetAlpha: 0.92,
    phase: 0.5,
    faceX: 0.46,
    faceYTop: 0.20,
    hairWindAmp: 0.0082,
    hemWindAmp: 0.0085,
    breathAmp: 0.0045,
  },
  {
    key: 'hero-shirou',
    xRatio: 0.225,
    yRatio: 0.60,
    heightRatio: 0.80,
    depth: 5,
    targetAlpha: 0.94,
    phase: 1.8,
    faceX: 0.50,
    faceYTop: 0.14,
    hairWindAmp: 0.0052,
    hemWindAmp: 0.0105,
    breathAmp: 0.0048,
  },
  {
    key: 'hero-saber',
    xRatio: 0.335,
    yRatio: 0.61,
    heightRatio: 0.86,
    depth: 6,
    targetAlpha: 1.0,
    phase: 1.1,
    faceX: 0.49,
    faceYTop: 0.14,
    hairWindAmp: 0.0078,
    hemWindAmp: 0.011,
    breathAmp: 0.0052,
  },
];

const HERO_ALIVE_VERTEX_SHADER = `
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
 * WebGL Fragment Shader for organic Hair Wind + Chest Breathing + Garment Hem Sway
 * without distorting the character's face or moving the scene with the mouse.
 */
const HERO_ALIVE_FRAGMENT_SHADER = `
precision mediump float;

uniform sampler2D iChannel0;
uniform float uTime;
uniform float uAlpha;
uniform float uPhase;
uniform vec2 uFaceCenter;
uniform float uHairWind;
uniform float uHemWind;
uniform float uBreath;

varying vec2 vUv;

void main() {
  vec2 uv = vUv;
  float vTop = uv.y;

  // Protect the character's face box so eyes/nose/mouth never warp
  vec2 faceDelta = (uv - uFaceCenter) * vec2(1.0, 1.35);
  float faceProtect = smoothstep(0.085, 0.175, length(faceDelta));

  // 1. Chest / torso breathing (upper torso lifts & expands gently while feet stay anchored)
  float breathWave = sin(uTime * 1.65 + uPhase);
  float torsoZone = smoothstep(0.16, 0.30, vTop) * (1.0 - smoothstep(0.52, 0.74, vTop));
  float upperLift = (1.0 - smoothstep(0.45, 0.85, vTop));
  float dyBreath = -breathWave * uBreath * upperLift;
  float dxBreath = (uv.x - 0.5) * breathWave * uBreath * 0.55 * torsoZone;

  // 2. Flowing hair & ribbon breeze (upper/side hair strands outside the face protection radius)
  float hairZone = (1.0 - smoothstep(0.36, 0.62, vTop)) * faceProtect;
  float hairWave1 = sin(uTime * 2.45 + uPhase + vTop * 13.5 + uv.x * 4.0);
  float hairWave2 = sin(uTime * 4.2 + uPhase * 1.7 + vTop * 21.0 - uv.x * 7.5);
  float dxHair = (hairWave1 * 0.72 + hairWave2 * 0.28) * uHairWind * hairZone;
  float dyHair = cos(uTime * 2.1 + uPhase + uv.x * 9.0) * uHairWind * 0.32 * hairZone;

  // 3. Lower cloak / dress / skirt hem gentle wind sway
  float hemZone = smoothstep(0.55, 0.86, vTop);
  float hemWave = sin(uTime * 1.85 + uPhase * 0.8 + vTop * 7.5 + uv.x * 3.0);
  float dxHem = hemWave * uHemWind * hemZone;

  vec2 sampleUv = uv + vec2(dxBreath + dxHair + dxHem, dyBreath + dyHair);

  // Prevent edge-smearing outside [0, 1]
  float inBounds = step(0.001, sampleUv.x) * step(sampleUv.x, 0.999)
                 * step(0.001, sampleUv.y) * step(sampleUv.y, 0.999);

  vec4 tex = texture2D(iChannel0, clamp(sampleUv, 0.0, 1.0)) * inBounds;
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
  spec: HeroSpec;
  shader?: PhaserTypes.GameObjects.Shader;
  image?: PhaserTypes.GameObjects.Image;
  alpha: number;
}

/**
 * Fullscreen Phaser 4 Atmospheric Stage powering FD Peripheral UI (P1–P7).
 * - Rock-steady background (no mouse movement)
 * - WebGL GPU Hair-Wind + Torso Breathing + Hem Sway shader for all 4 Main Menu heroes
 * - Cathedral floor flat-perspective counter-rotating summoning circle & P5 contract beam
 * - Graceful Canvas 2D fallback & jsdom skip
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

          // Floor procedural multi-ring summoning circle (wrapped in non-rotating perspective container)
          this.circleOuter = this.add.graphics();
          this.circleInner = this.add.graphics();
          this.drawMagicCircle(this.circleOuter, 260, 0xd4af37, 0xdc2626, true);
          this.drawMagicCircle(this.circleInner, 178, 0x38bdf8, 0xf4d892, false);
          this.circleWrapper = this.add
            .container(width * 0.5, height * 0.78, [this.circleOuter, this.circleInner])
            .setDepth(3)
            .setAlpha(0);

          // Foreground 4-hero ensemble with WebGL Hair-Wind + Torso Breathing shader (Canvas fallback supported)
          const useWebGLShader = this.renderer.type === Phaser.WEBGL && typeof this.add.shader === 'function';
          this.heroes = HERO_SPECS.map((spec) => {
            const handle: HeroHandle = { spec, alpha: spec.targetAlpha };
            if (useWebGLShader) {
              const shader = this.add
                .shader(
                  {
                    name: `HeroAlive_${spec.key}`,
                    vertexSource: HERO_ALIVE_VERTEX_SHADER,
                    fragmentSource: HERO_ALIVE_FRAGMENT_SHADER,
                    setupUniforms: (setUniform: (name: string, value: unknown) => void) => {
                      setUniform('iChannel0', 0);
                      setUniform('uTime', this.elapsed);
                      setUniform('uAlpha', handle.alpha);
                      setUniform('uPhase', spec.phase);
                      setUniform('uFaceCenter', [spec.faceX, spec.faceYTop]);
                      setUniform('uHairWind', shared.current.reduceMotion ? 0 : spec.hairWindAmp);
                      setUniform('uHemWind', shared.current.reduceMotion ? 0 : spec.hemWindAmp);
                      setUniform('uBreath', shared.current.reduceMotion ? 0 : spec.breathAmp);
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
          const dt = (delta / 1000) * (cur.reduceMotion ? 0 : cur.speedMultiplier);
          this.elapsed += dt;

          const isMenu = cur.route === 'menu';
          const isContract = cur.route === 'contract';

          // Smooth crossfade between Fuyuki night sky and Cathedral hall (rock-steady, zero mouse shift)
          const lerpRate = cur.reduceMotion ? 1 : Math.min(1, (delta / 1000) * 4.5);
          if (this.menuBg && this.hallBg) {
            this.menuBg.alpha = Phaser.Math.Linear(this.menuBg.alpha, isMenu ? 1 : 0, lerpRate);
            this.hallBg.alpha = Phaser.Math.Linear(this.hallBg.alpha, isMenu ? 0 : 1, lerpRate);
          }

          // Foreground 4-hero ensemble: shader-driven hair wind & breathing (Canvas fallback uses subtle scaleY/Y)
          for (const handle of this.heroes) {
            const targetA = isMenu ? handle.spec.targetAlpha : 0;
            handle.alpha = Phaser.Math.Linear(handle.alpha, targetA, lerpRate);
            const visible = handle.alpha > 0.01;
            if (handle.shader) {
              handle.shader.setVisible(visible);
            } else if (handle.image) {
              handle.image.setAlpha(handle.alpha);
              handle.image.setVisible(visible);
              if (visible && !cur.reduceMotion && handle.image.height) {
                const breath = Math.sin(this.elapsed * 1.65 + handle.spec.phase);
                const baseScale = (height * handle.spec.heightRatio) / handle.image.height;
                handle.image.setScale(baseScale * (1 + breath * 0.004), baseScale * (1 + breath * 0.009));
                handle.image.setPosition(
                  width * handle.spec.xRatio,
                  height * handle.spec.yRatio - breath * 2.5,
                );
              }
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
