import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createMatchRoom } from '@fd/rules/match-room';
import { RemoteMatchRoomClient, type RemoteRoomListener } from '../../state/match-room-client';
import {
  clampBezierPoints,
  clampDragPreviewPosition,
  clampMenuPosition,
  viewportPointToStagePoint,
  viewportRectToStageRect,
} from './vfx/stage-coords';
import { MAX_ACTIVE_MICRO_VFX_ITEMS, MicroVfxController } from './vfx/MicroVfxController';
import { AnimationManager } from './vfx/AnimationManager';
import { V3VfxOverlay } from './vfx/V3VfxOverlay';
import { buildCometGeometry } from './vfx/V3MicroVfxOverlay';
import { BoardTravel } from './BoardSlots';
import { V3LiveRuntimeTable } from './V3LiveRuntimeTable';

const Z_INDEX_MAGIC_LIMIT = 95;

function findHardcodedMagicZIndexViolations(source: string, fileLabel: string): string[] {
  const stripped = source
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
  const violations: string[] = [];
  const regex =
    /(?:\bz-index\s*:\s*['"]?(\d+)['"]?|\bzIndex\s*[:=]\s*['"]?(\d+)['"]?|setProperty\(\s*['"]z-index['"]\s*,\s*['"]?(\d+)['"]?\s*\))/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(stripped)) !== null) {
    const val = Number(match[1] ?? match[2] ?? match[3]);
    if (Number.isFinite(val) && val >= Z_INDEX_MAGIC_LIMIT) {
      violations.push(
        `${fileLabel}: forbidden hardcoded z-index ${val} (>= ${Z_INDEX_MAGIC_LIMIT}); use --v3-z-* tokens from v3-tokens.css`,
      );
    }
  }
  return violations;
}

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectSourceFiles(full));
    } else if (
      /\.(css|ts|tsx)$/.test(entry.name) &&
      !/\.test\.(ts|tsx)$/.test(entry.name) &&
      entry.name !== 'v3-tokens.css'
    ) {
      out.push(full);
    }
  }
  return out;
}

describe('Batch 2: VFX coordinate conversion, z-index guard, broadcast overlay & layout', () => {
  it('converts viewport rects/points accurately under non-1.0 mobile scales (0.65 / 0.8 / 1.25) and clamps drag previews', () => {
    for (const scale of [0.65, 0.8, 1.25]) {
      const transform = {
        scale,
        originLeft: 20,
        originTop: 10,
        logicalWidth: 1120,
        logicalHeight: 630,
      };
      const converted = viewportRectToStageRect(
        { left: 20 + 100 * scale, top: 10 + 50 * scale, width: 80 * scale, height: 120 * scale },
        transform,
      );
      expect(converted.left).toBeCloseTo(100, 4);
      expect(converted.top).toBeCloseTo(50, 4);
      expect(converted.width).toBeCloseTo(80, 4);
      expect(converted.height).toBeCloseTo(120, 4);

      const pt = viewportPointToStagePoint(20 + 200 * scale, 10 + 150 * scale, transform);
      expect(pt.x).toBeCloseTo(200, 4);
      expect(pt.y).toBeCloseTo(150, 4);
    }

    // Drag preview clamping near top-left and bottom-right viewport boundaries
    expect(clampDragPreviewPosition(5, 5, { width: 100, height: 140 }, { width: 800, height: 400 }, 6)).toEqual({
      left: 6,
      top: 6,
    });
    expect(clampDragPreviewPosition(795, 395, { width: 100, height: 140 }, { width: 800, height: 400 }, 6)).toEqual({
      left: 694,
      top: 254,
    });
  });

  it('caps MicroVfxController active queue by evicting oldest items and clamps Bezier arcs on both X and Y axes', () => {
    const controller = new MicroVfxController();
    controller.setSpeed(1);
    controller.setReducedMotion(false);
    for (let i = 0; i < MAX_ACTIVE_MICRO_VFX_ITEMS + 10; i++) {
      controller.emitSkillActivate({
        eventId: `burst-${i}`,
        targetRect: { left: 100, top: 100, width: 60, height: 80 },
      });
    }
    const snap = controller.getSnapshot();
    expect(snap.items.length).toBeLessThanOrEqual(MAX_ACTIVE_MICRO_VFX_ITEMS);
    expect(snap.items.some((item) => item.eventId === 'burst-0')).toBe(false);
    expect(snap.items.some((item) => item.eventId === `burst-${MAX_ACTIVE_MICRO_VFX_ITEMS + 9}`)).toBe(true);
    controller.destroy();

    // Dual-axis Bezier clamp for out-of-bounds start, control, and end points
    const clamped = clampBezierPoints(
      { x1: -40, y1: 10, cx: 1600, cy: -120, x2: 1500, y2: 900 },
      { width: 1120, height: 630 },
      8,
    );
    expect(clamped).toEqual({
      x1: 8,
      y1: 10,
      cx: 1112,
      cy: 8,
      x2: 1112,
      y2: 622,
    });

    // buildCometGeometry keeps control point inside top edge when source & target are near y=0
    const geom = buildCometGeometry(
      { left: 0, top: 2, width: 40, height: 20 },
      { left: 1100, top: 4, width: 40, height: 20 },
      { width: 1120, height: 630 },
    );
    expect(geom.sx).toBeGreaterThanOrEqual(8);
    expect(geom.ex).toBeLessThanOrEqual(1112);
    expect(geom.d).toContain('Q ');
    const [, cyStr] = /Q\s+([-\d.]+)\s+([-\d.]+)/.exec(geom.d) ?? [];
    expect(Number(cyStr)).toBeGreaterThanOrEqual(8);
  });

  it('clamps Portal menu positions near all 4 viewport edges', () => {
    const vp = { width: 1024, height: 600 };
    const menu = { width: 224, height: 180 };

    // Near left & top edge -> flips below anchor and clamps left to margin
    const topLeft = clampMenuPosition({ left: 4, right: 44, top: 10, bottom: 50 }, menu, vp, 10, 8);
    expect(topLeft.left).toBe(10);
    expect(topLeft.top).toBe(58);

    // Near right & bottom edge -> stays above anchor and clamps right within viewport
    const bottomRight = clampMenuPosition({ left: 960, right: 1020, top: 520, bottom: 580 }, menu, vp, 10, 8);
    expect(bottomRight.left).toBe(1024 - 224 - 10);
    expect(bottomRight.top).toBe(520 - 180 - 8);
  });

  it('renders persistent seat "手牌 N · 牌库 M", bottom hand header "手牌 N", and keeps commandRejectionNotice independent', () => {
    const room = createMatchRoom({ roomId: 'batch2-hud', hostClientId: 'host', hostName: '房主', seed: 95 });
    room.selectSeat('host', 1);
    room.manageBotSeat('host', 'fill_all');
    room.startMatch('host');
    const view = structuredClone(room.getProjection('host'));
    const match = view.match!;
    const selfId = view.viewer.playerId!;
    match.priorityPlayerId = selfId;
    match.phase = 'action';
    match.directives = [];
    const chooseLegal = { type: 'choose_target' as const, decisionId: 'dec-b2', min: 1, max: 1, candidates: ['opt-1'] };
    match.view.legalActions = [chooseLegal];
    match.view.pendingDecision = { id: 'dec-b2', min: 1, max: 1, candidates: ['opt-1'] };
    match.interactionWindows = [{
      id: 'dec-b2',
      kind: 'target',
      title: '选择目标',
      controllerId: selfId,
      min: 1,
      max: 1,
      candidates: [{ id: 'opt-1', label: '力量', kind: 'option' }],
      legalActions: [chooseLegal],
    }];

    const client = new RemoteMatchRoomClient({
      clientId: 'host',
      reconnectToken: '',
      roomId: view.roomId,
      httpBaseUrl: '',
      wsBaseUrl: '',
    });
    client.connected = true;
    client.projection = view;
    const send = vi.spyOn(client, 'send').mockImplementation(() => {});
    let receive!: RemoteRoomListener;
    vi.spyOn(client, 'subscribe').mockImplementation((listener) => {
      receive = listener;
      return () => {};
    });

    const { container, rerender, unmount } = render(
      <V3LiveRuntimeTable remoteProjection={view} remoteClient={client} />,
    );

    // Every seat capsule renders persistent 手牌 N · 牌库 M slot
    const pileSlots = container.querySelectorAll('[data-seat-pile-slot]');
    expect(pileSlots.length).toBe(7);
    for (const slot of Array.from(pileSlots)) {
      expect(slot.textContent).toMatch(/手牌 \d+ · 牌库 \d+/);
    }

    // Bottom hand area header permanently displays 手牌 N
    const handHeader = container.querySelector('[data-f05d-hand-header="true"]');
    expect(handHeader).not.toBeNull();
    expect(handHeader!.textContent).toMatch(/手牌 \d+/);

    // Batch 1 contract preserved: commandRejectionNotice survives plain revision bump
    const panel = container.querySelector('.v3-right-log')!;
    const confirm = container.querySelector<HTMLButtonElement>('[data-table-submit="choose_target"]')!;
    fireEvent.click(panel.querySelector('.v3-cand-chip')!);
    fireEvent.click(confirm);
    const reqId = send.mock.calls[0]![0].requestId!;
    act(() => receive({
      type: 'server:error',
      requestId: reqId,
      roomId: view.roomId,
      code: 'command_failed',
      message: '魔力不足',
    }));
    expect(screen.getByRole('alert')).toHaveTextContent('魔力不足');

    const bumped = structuredClone(view);
    bumped.match!.view.revision += 1;
    client.projection = bumped;
    act(() => receive({ type: 'server:projection', roomId: bumped.roomId, version: 2, projection: bumped }));
    rerender(<V3LiveRuntimeTable remoteProjection={bumped} remoteClient={client} />);
    expect(screen.getByRole('alert')).toHaveTextContent('魔力不足');
    unmount();
  });

  it('prevents BoardTravel from re-measuring on unrelated re-renders with stable props and cancels rAF on unmount', () => {
    const rafCallbacks: FrameRequestCallback[] = [];
    const rafSpy = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

    const { rerender, unmount } = render(
      <div className="v3-table-root">
        <BoardTravel scale={1} revision={5} />
      </div>,
    );
    expect(rafSpy).toHaveBeenCalledTimes(1);

    // Re-render with identical scale & revision -> must NOT schedule another reflow measurement
    rerender(
      <div className="v3-table-root">
        <BoardTravel scale={1} revision={5} />
      </div>,
    );
    expect(rafSpy).toHaveBeenCalledTimes(1);

    // Unmounting before rAF fires cancels the pending frame
    unmount();
    expect(cancelSpy).toHaveBeenCalledWith(1);

    rafSpy.mockRestore();
    cancelSpy.mockRestore();
  });

  it('static z-index guard blocks hardcoded magic numbers >= 95 across apps/client/src (with negative-case check)', () => {
    // Negative-case self-check: scanner MUST catch CSS, JSX numeric/string, DOM assignment & setProperty magic numbers
    const sampleBadCss = '.foo { z-index: 95; } .bar { z-index: 96; } .baz { z-index: 100; } .qux { z-index: 4900; } .max { z-index: 100000; }';
    const sampleBadTs = "const s = { zIndex: 1250 }; const s2 = { zIndex: '999' }; el.style.zIndex = '500'; el.style.setProperty('z-index', '300');";
    expect(findHardcodedMagicZIndexViolations(sampleBadCss, 'bad.css')).toHaveLength(5);
    expect(findHardcodedMagicZIndexViolations(sampleBadTs, 'bad.tsx')).toHaveLength(4);

    // Production scan across apps/client/src/
    const srcRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
    const files = collectSourceFiles(srcRoot);
    const violations: string[] = [];
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const rel = path.relative(srcRoot, file);
      violations.push(...findHardcodedMagicZIndexViolations(content, rel));
    }
    expect(violations).toEqual([]);
  });

  it('converts V3VfxOverlay causal arcs under scaled .fd-mobile-stage and caps active causal arcs at 12', () => {
    const manager = new AnimationManager();
    manager.updateSettings({ speed: 1, reduceMotion: false });
    const { container, unmount } = render(
      <div className="fd-mobile-stage" data-mobile-scaled="true" data-mobile-scale="0.5">
        <div data-vfx-anchor="player:p1" />
        <div data-vfx-anchor="player:p2" />
        <V3VfxOverlay manager={manager} />
      </div>,
    );
    const stage = container.querySelector<HTMLElement>('.fd-mobile-stage')!;
    const p1 = container.querySelector<HTMLElement>('[data-vfx-anchor="player:p1"]')!;
    const p2 = container.querySelector<HTMLElement>('[data-vfx-anchor="player:p2"]')!;
    vi.spyOn(stage, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 20, 560, 315));
    vi.spyOn(p1, 'getBoundingClientRect').mockReturnValue(new DOMRect(10 + 50, 20 + 40, 40, 20));
    vi.spyOn(p2, 'getBoundingClientRect').mockReturnValue(new DOMRect(10 + 250, 20 + 100, 40, 20));

    act(() => {
      for (let i = 0; i < 16; i++) {
        manager.dispatchVisualEvents([
          {
            type: 'CAUSAL_LINK',
            id: `arc-${i}`,
            sourcePlayerId: 'p1',
            scope: 'SINGLE',
            targetPlayerIds: ['p2'],
            tone: 'BUFF',
          },
        ]);
      }
    });

    const svg = container.querySelector('.v3-vfx-causal-svg')!;
    expect(svg).not.toBeNull();
    const groups = svg.querySelectorAll('g');
    expect(groups.length).toBeLessThanOrEqual(12);
    // p1 center in viewport = (10+50+20, 20+40+10) = (80, 70); in 0.5-scaled stage = ((80-10)/0.5, (70-20)/0.5) = (140, 100)
    const firstPath = groups[0]!.querySelector('path')!.getAttribute('d')!;
    expect(firstPath).toContain('M 140 100');
    unmount();
  });
});
