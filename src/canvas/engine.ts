import { CARD, type Frame, type LayoutResult, type Point } from '../diagram.ts';
import {
  branchColor,
  darkTint,
  displayTitle,
  repoColor,
  scenarioScope,
  sceneColor,
  shortRepo,
  type GraphData,
  type GraphNode,
} from '../types.ts';
import { SCOPE_TEXT, TOPOLOGY_SHORT, UI, relationLabel, type Lang } from '../i18n.ts';
import { bounds, crossesRect, intersects, segmentDistance, SpatialGrid, type Rect } from './spatial.ts';
import { wrapText } from '../text-wrap.ts';
import { edgeGeometry, iterateEdgeGeometry, type DrawEdge } from './geometry.ts';

export interface Viewport { x: number; y: number; zoom: number }
export interface Hover { node?: GraphNode; edge?: DrawEdge; x: number; y: number; incoming: number; outgoing: number }
interface Options {
  onNode: (id: string, double: boolean) => void;
  onEdge: (id: string) => void;
  onClear: () => void;
  onHover: (hover: Hover | null) => void;
  onZoom: (zoom: number) => void;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
const monoFont = 'ui-monospace, "SFMono-Regular", Menlo, Consolas, "Noto Sans SC Variable", "Noto Sans SC", monospace';
const font = '"Inter Variable", -apple-system, BlinkMacSystemFont, "Inter", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans SC Variable", "Noto Sans SC", "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", system-ui, sans-serif';

export class CanvasEngine {
  viewport: Viewport = { x: 0, y: 0, zoom: 1 };
  data: GraphData = { nodes: [], edges: [], components: [] };
  layout: LayoutResult = { positions: {}, routes: {}, frames: [] };
  edges: ReturnType<typeof edgeGeometry> = [];
  private nodeGrid = new SpatialGrid<string>();
  private edgeGrid = new SpatialGrid<string>();
  private nodes = new Map<string, GraphNode>();
  private edgeMap = new Map<string, DrawEdge>();
  private incident = new Map<string, DrawEdge[]>();
  private edgePaths = new Map<string, Path2D>();
  private overview: { bitmap: HTMLCanvasElement; scale: number; left: number; top: number } | null = null;
  private backbone = new Set<string>();
  private backboneGrid = new SpatialGrid<string>();
  private selectedNode: string | null = null;
  private selectedEdge: string | null = null;
  private hovered: string | null = null;
  private highlighted: Set<string> | null = null;
  private kinds = new Set(['dev', 'annotation', 'context', 'shared']);
  private showEdgeLabels = true;
  private lang: Lang = 'zh';
  private dark = false;
  private repo = '';
  private multiRepo = false;
  private multiBranch = false;
  private animation = 0;
  private raf = 0;
  private settling = 0;
  private active = false;
  private destroyed = false;
  private width = 1;
  private height = 1;
  private dpr = 1;
  private observer: ResizeObserver;
  private drag: { x: number; y: number; startX: number; startY: number; time: number; vx: number; vy: number; moved: boolean } | null = null;
  private frameLabels: { frame: Frame; box: Rect }[] = [];
  private minimap: { box: Rect; world: Rect; scale: number } | null = null;
  private miniDrag = false;
  private touches = new Map<number, Point>();
  private textCache = new Map<string, string[]>();
  private lastZoom = 0;
  private inspectorOpen = false;
  private setDataMs = 0;
  private dataRevision = 0;
  private loadingData = false;
  private maxDataSliceMs = 0;

  constructor(private canvas: HTMLCanvasElement, private options: Options) {
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(canvas);
    window.addEventListener('resize', this.onResize);
    canvas.addEventListener('wheel', this.wheel, { passive: false });
    canvas.addEventListener('pointerdown', this.down);
    canvas.addEventListener('pointermove', this.move);
    canvas.addEventListener('pointerup', this.up);
    canvas.addEventListener('pointercancel', this.cancel);
    canvas.addEventListener('pointerleave', this.leave);
    canvas.addEventListener('dblclick', this.double);
    this.resize();
  }

  destroy() {
    this.destroyed = true;
    window.removeEventListener('resize', this.onResize);
    this.observer.disconnect();
    cancelAnimationFrame(this.raf);
    cancelAnimationFrame(this.animation);
    clearTimeout(this.settling);
    this.canvas.removeEventListener('wheel', this.wheel);
    this.canvas.removeEventListener('pointerdown', this.down);
    this.canvas.removeEventListener('pointermove', this.move);
    this.canvas.removeEventListener('pointerup', this.up);
    this.canvas.removeEventListener('pointercancel', this.cancel);
    this.canvas.removeEventListener('pointerleave', this.leave);
    this.canvas.removeEventListener('dblclick', this.double);
  }

  private onResize = () => this.resize();
  refreshFonts() { this.textCache.clear(); this.drawSoon(); }

  resize() {
    const rect = this.canvas.getBoundingClientRect(), oldWidth = this.width, oldHeight = this.height;
    const center = this.world({ x: oldWidth / 2, y: oldHeight / 2 });
    this.width = rect.width;
    this.height = rect.height;
    this.dpr = window.devicePixelRatio || 1;
    this.viewport.x = this.width / 2 - center.x * this.viewport.zoom;
    this.viewport.y = this.height / 2 - center.y * this.viewport.zoom;
    if (this.data.nodes.length && oldWidth > 1 && (this.width < oldWidth * 0.75 || this.height < oldHeight * 0.75)) this.fitView(false);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.drawSoon();
  }

  async setData(data: GraphData, layout: LayoutResult, direction: 'RIGHT' | 'DOWN', repo: string, signal?: AbortSignal) {
    const started = performance.now(), revision = ++this.dataRevision, dense = data.edges.length > 8000;
    let slice = started, maxSlice = 0;
    const stale = () => revision !== this.dataRevision || this.destroyed || signal?.aborted;
    const pause = async () => { maxSlice = Math.max(maxSlice, performance.now() - slice); await new Promise(resolve => setTimeout(resolve, 0)); slice = performance.now(); };
    this.loadingData = true;
    this.data = data;
    this.layout = layout;
    this.repo = repo;
    this.hovered = null;
    this.options.onHover(null);
    this.textCache.clear();

    const repos = new Set(data.nodes.map(n => n.repo).filter(Boolean));
    const branches = new Set(data.nodes.map(n => n.branch || '').filter(Boolean));
    this.multiRepo = repos.size > 1;
    this.multiBranch = branches.size > 1;

    this.nodes = new Map(data.nodes.map(n => [n.id, n]));
    this.nodeGrid = new SpatialGrid();
    this.edgeGrid = new SpatialGrid();
    this.incident.clear();
    this.edgePaths.clear();
    this.overview = null;
    for (const n of data.nodes) {
      const p = layout.positions[n.id];
      if (p) this.nodeGrid.insert(n.id, { ...p, ...CARD });
    }
    this.edges = [];
    this.edgeMap = new Map();
    for (const e of iterateEdgeGeometry(data, layout, direction)) {
      this.edges.push(e);
      this.edgeMap.set(e.id, e);
      if (dense && this.edges.length % 1024 === 0 && performance.now() - slice > 8) { await pause(); if (stale()) return; }
    }
    if (dense) { await pause(); if (stale()) return; }
    const counts = new Map<string, number>();
    this.backbone.clear();
    this.backboneGrid = new SpatialGrid();
    const ordered = [...this.edges].sort((a, b) => (b.weight || 1) - (a.weight || 1));
    if (dense) { await pause(); if (stale()) return; }
    let processed = 0;
    for (const e of ordered) {
      const a = counts.get(e.source) || 0, b = counts.get(e.target) || 0;
      if (a < 2 || b < 2 || e.cross_repo || e.cross_branch) {
        this.backbone.add(e.id);
        this.backboneGrid.insert(e.id, e.box);
        counts.set(e.source, a + 1);
        counts.set(e.target, b + 1);
      }
      if (dense && ++processed % 1024 === 0 && performance.now() - slice > 8) { await pause(); if (stale()) return; }
    }
    if (dense) { await pause(); if (stale()) return; }
    processed = 0;
    for (const e of this.edges) {
      if (!dense || this.backbone.has(e.id)) {
        this.edgeGrid.insert(e.id, { x: e.box.x - 2, y: e.box.y - 2, width: e.box.width + 4, height: e.box.height + 4 });
      }
      if (!e.straight) this.edgePaths.set(e.id, new Path2D(e.path));
      for (const id of [e.source, e.target]) {
        let links = this.incident.get(id);
        if (!links) this.incident.set(id, links = []);
        links.push(e);
      }
      if (dense && ++processed % 1024 === 0 && performance.now() - slice > 8) { await pause(); if (stale()) return; }
    }
    this.loadingData = false;
    this.fitView(false);
    this.setDataMs = performance.now() - started;
    this.maxDataSliceMs = Math.max(maxSlice, performance.now() - slice);
  }

  setStyle(
    dark: boolean,
    kinds: Set<string>,
    selectedNode: string | null,
    selectedEdge: string | null,
    highlighted: Set<string> | null,
    inspectorOpen = false,
    showEdgeLabels = true,
    lang: Lang = 'zh',
  ) {
    this.inspectorOpen = inspectorOpen;
    this.showEdgeLabels = showEdgeLabels;
    this.lang = lang;
    if (selectedNode !== this.selectedNode || selectedEdge !== this.selectedEdge) {
      this.hovered = null;
      this.options.onHover(null);
    }
    if (this.dark !== dark || this.kinds !== kinds) this.overview = null;
    this.dark = dark;
    this.kinds = kinds;
    this.selectedNode = selectedNode;
    this.selectedEdge = selectedEdge;
    this.highlighted = highlighted;
    this.drawSoon();
  }

  worldBounds(): Rect {
    const points = Object.values(this.layout.positions);
    if (!points.length) return { x: 0, y: 0, ...CARD };
    const box = bounds(points);
    box.width += CARD.width;
    box.height += CARD.height;
    for (const f of this.layout.frames) {
      const right = Math.max(box.x + box.width, f.x + f.width), bottom = Math.max(box.y + box.height, f.y + f.height);
      box.x = Math.min(box.x, f.x);
      box.y = Math.min(box.y, f.y);
      box.width = right - box.x;
      box.height = bottom - box.y;
    }
    return box;
  }

  fitView(animate = true) { this.fitRect(this.worldBounds(), animate); }
  fitRect(rect: Rect, animate = true) {
    const narrow = this.width < 800;
    const padding = Math.min(this.height * .64, this.height < 420 ? 140 : narrow ? 254 : 215);
    const zoom = clamp(Math.min((this.width - (narrow ? 34 : 80)) / Math.max(1, rect.width), (this.height - padding) / Math.max(1, rect.height), 1.05), 0.001, 2.8);
    this.transition({ x: (this.width - rect.width * zoom) / 2 - rect.x * zoom, y: (this.height - rect.height * zoom) / 2 - rect.y * zoom + padding * .15, zoom }, animate);
  }
  focusNode(id: string) {
    const p = this.layout.positions[id];
    if (p) this.fitRect({ x: p.x - 140, y: p.y - 100, width: CARD.width + 280, height: CARD.height + 200 });
  }
  zoomTo(zoom: number) { if (Number.isFinite(zoom) && zoom > 0) this.zoomBy(clamp(zoom, 0.001, 2.8) / this.viewport.zoom); }
  zoomBy(factor: number) { this.zoomAt({ x: this.width / 2, y: this.height / 2 }, factor); }

  private transition(target: Viewport, animate = true) {
    cancelAnimationFrame(this.animation);
    if (!animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.viewport = target;
      this.drawSoon();
      return;
    }
    const start = { ...this.viewport }, time = performance.now();
    this.interacting();
    const tick = (now: number) => {
      const t = Math.min(1, (now - time) / 220), u = 1 - (1 - t) ** 3;
      this.viewport = { x: start.x + (target.x - start.x) * u, y: start.y + (target.y - start.y) * u, zoom: start.zoom + (target.zoom - start.zoom) * u };
      this.interacting();
      this.drawSoon();
      if (t < 1) this.animation = requestAnimationFrame(tick);
      else this.interacting();
    };
    this.animation = requestAnimationFrame(tick);
  }

  private local(event: MouseEvent | PointerEvent | WheelEvent) { const r = this.canvas.getBoundingClientRect(); return { x: event.clientX - r.left, y: event.clientY - r.top }; }
  private world(p: Point): Point { return { x: (p.x - this.viewport.x) / this.viewport.zoom, y: (p.y - this.viewport.y) / this.viewport.zoom }; }
  private screen(p: Point): Point { return { x: p.x * this.viewport.zoom + this.viewport.x, y: p.y * this.viewport.zoom + this.viewport.y }; }
  private interacting() { this.active = true; clearTimeout(this.settling); this.settling = window.setTimeout(() => { this.active = false; this.drawSoon(); }, 80); }
  private zoomAt(point: Point, factor: number) {
    const p = this.world(point), zoom = clamp(this.viewport.zoom * factor, 0.001, 2.8);
    this.transition({ x: point.x - p.x * zoom, y: point.y - p.y * zoom, zoom });
  }
  private wheel = (event: WheelEvent) => { event.preventDefault(); this.options.onHover(null); this.zoomAt(this.local(event), Math.exp(-clamp(event.deltaY, -150, 150) * 0.004)); };
  private miniAt(p: Point) { const m = this.minimap; return m && p.x >= m.box.x && p.x <= m.box.x + m.box.width && p.y >= m.box.y && p.y <= m.box.y + m.box.height ? m : null; }
  private moveMini(p: Point) {
    const m = this.minimap;
    if (!m) return;
    const x = (p.x - m.box.x - 8) / m.scale + m.world.x, y = (p.y - m.box.y - 8) / m.scale + m.world.y;
    this.viewport.x = this.width / 2 - x * this.viewport.zoom;
    this.viewport.y = this.height / 2 - y * this.viewport.zoom;
    this.interacting();
    this.drawSoon();
  }

  private down = (event: PointerEvent) => {
    if (event.button !== 0) return;
    cancelAnimationFrame(this.animation);
    const p = this.local(event);
    this.canvas.setPointerCapture(event.pointerId);
    if (event.pointerType === 'touch') {
      this.touches.set(event.pointerId, p);
      if (this.touches.size > 1) {
        this.miniDrag = false;
        this.drag = null;
        this.options.onHover(null);
        return;
      }
    }
    if (this.miniAt(p)) { this.miniDrag = true; this.moveMini(p); return; }
    this.drag = { ...p, startX: p.x, startY: p.y, time: performance.now(), vx: 0, vy: 0, moved: false };
  };

  private move = (event: PointerEvent) => {
    const p = this.local(event);
    if (this.touches.has(event.pointerId)) {
      const old = this.touches.get(event.pointerId)!;
      this.touches.set(event.pointerId, p);
      if (this.touches.size === 2) {
        // Keep the world point under the stationary finger fixed during a pinch.
        const anchor = [...this.touches.values()].find(v => v !== p)!;
        const distance = Math.hypot(old.x - anchor.x, old.y - anchor.y);
        if (distance < 2) return;
        const world = this.world(anchor);
        const ratio = Math.hypot(p.x - anchor.x, p.y - anchor.y) / distance;
        const zoom = clamp(this.viewport.zoom * ratio, .001, 2.8);
        this.viewport = { x: anchor.x - world.x * zoom, y: anchor.y - world.y * zoom, zoom };
        this.interacting();
        this.drawSoon();
        return;
      }
      if (!this.drag && !this.miniDrag) return;
    }
    if (this.miniDrag) { this.moveMini(p); return; }
    if (this.drag) {
      const d = this.drag, dt = Math.max(8, performance.now() - d.time), dx = p.x - d.x, dy = p.y - d.y;
      d.moved ||= Math.hypot(p.x - d.startX, p.y - d.startY) > 4;
      d.vx = dx / dt; d.vy = dy / dt; d.x = p.x; d.y = p.y; d.time = performance.now();
      this.viewport.x += dx; this.viewport.y += dy;
      this.options.onHover(null); this.interacting(); this.drawSoon();
      return;
    }
    const hit = this.hit(p), node = hit.node ? this.nodes.get(hit.node) : undefined, edge = hit.edge ? this.edgeMap.get(hit.edge) : undefined;
    const key = hit.node || null;
    if (this.hovered !== key) { this.hovered = key; this.drawSoon(); }
    this.canvas.style.cursor = node || edge || this.frameLabels.some(f => intersects(f.box, { ...p, width: 1, height: 1 })) ? 'pointer' : 'grab';
    const links = node ? this.incident.get(node.id) || [] : [];
    this.options.onHover(
      (node?.id === this.selectedNode && this.inspectorOpen)
        ? null
        : node || edge
          ? {
              node, edge, ...p,
              incoming: links.filter(e => (node?.kind === 'scene' || e.kind === 'dev') && e.target === node?.id).length,
              outgoing: links.filter(e => (node?.kind === 'scene' || e.kind === 'dev') && e.source === node?.id).length,
            }
          : null,
    );
  };

  private up = (event: PointerEvent) => {
    this.touches.delete(event.pointerId);
    if (this.canvas.hasPointerCapture(event.pointerId)) this.canvas.releasePointerCapture(event.pointerId);
    if (this.miniDrag) { this.miniDrag = false; return; }
    const drag = this.drag;
    this.drag = null;
    if (!drag) return;
    if (drag.moved) {
      let vx = drag.vx * 16, vy = drag.vy * 16;
      if (performance.now() - drag.time > 80 || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      const tick = () => {
        vx *= 0.88; vy *= 0.88;
        this.viewport.x += vx; this.viewport.y += vy;
        this.interacting(); this.drawSoon();
        if (Math.hypot(vx, vy) > 0.5) this.animation = requestAnimationFrame(tick);
      };
      this.animation = requestAnimationFrame(tick);
      return;
    }
    const p = this.local(event), frame = this.frameLabels.find(f => intersects(f.box, { ...p, width: 1, height: 1 }));
    if (frame) { this.fitRect(frame.frame); return; }
    const hit = this.hit(p);
    this.hovered = null; this.options.onHover(null); this.drawSoon();
    if (hit.node) this.options.onNode(hit.node, false);
    else if (hit.edge) this.options.onEdge(hit.edge);
    else this.options.onClear();
  };

  private cancel = () => { this.drag = null; this.miniDrag = false; this.touches.clear(); };
  private leave = () => { if (!this.drag) { this.hovered = null; this.options.onHover(null); this.drawSoon(); } };
  private double = (event: MouseEvent) => {
    const p = this.local(event), hit = this.hit(p);
    if (hit.node) { this.hovered = null; this.options.onHover(null); this.options.onNode(hit.node, true); this.focusNode(hit.node); }
    else this.zoomAt(p, 1.8);
  };

  hit(p: Point): { node?: string; edge?: string } {
    if (this.loadingData) return {};
    const world = this.world(p), tolerance = 9 / this.viewport.zoom;
    const nodes = this.nodeGrid.query({ ...world, width: 0.1, height: 0.1 });
    if (nodes.length) return { node: nodes[nodes.length - 1] };
    let distance = tolerance, nearest: string | undefined;
    const candidates = new Set(this.edgeGrid.query({ x: world.x - tolerance, y: world.y - tolerance, width: tolerance * 2, height: tolerance * 2 }));
    for (const node of [this.selectedNode, this.hovered]) if (node) for (const e of this.incident.get(node) || []) candidates.add(e.id);
    for (const id of candidates) {
      const edge = this.edgeMap.get(id)!;
      if (!this.kinds.has(edge.kind)) continue;
      for (let i = 1; i < edge.points.length; i++) {
        const d = segmentDistance(world, edge.points[i - 1], edge.points[i]);
        if (d < distance) { distance = d; nearest = id; }
      }
    }
    return { edge: nearest };
  }

  drawSoon() { if (!this.raf && !this.destroyed) this.raf = requestAnimationFrame(() => { this.raf = 0; this.draw(); }); }

  private wrapped(ctx: CanvasRenderingContext2D, text: string, width: number, lines = 2): string[] {
    const key = `${ctx.font}:${width}:${lines}:${text}`, cached = this.textCache.get(key);
    if (cached) return cached;
    const result = wrapText(text, width, value => ctx.measureText(value).width, lines);
    this.textCache.set(key, result);
    return result;
  }

  private drawTag(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, fg: string, bg: string, borderColor: string, dotColor?: string, maxWidth = 132) {
    ctx.font = `500 10px ${monoFont}`;
    const dotSpace = dotColor ? 9 : 0;
    let label = text;
    const padX = 6;
    while (label.length > 3 && ctx.measureText(label).width + padX * 2 + dotSpace > maxWidth) {
      label = label.slice(0, -2) + '…';
    }
    const w = Math.min(maxWidth, ctx.measureText(label).width + padX * 2 + dotSpace);
    const h = 19;
    ctx.fillStyle = bg;
    ctx.strokeStyle = borderColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 2);
    ctx.fill();
    ctx.stroke();
    if (dotColor) {
      ctx.fillStyle = dotColor;
      ctx.fillRect(x + padX, y + 7, 5, 5);
    }
    ctx.fillStyle = fg;
    ctx.textAlign = 'left';
    ctx.fillText(label, x + padX + dotSpace, y + 13, w - padX * 2 - dotSpace);
    return w;
  }

  private card(ctx: CanvasRenderingContext2D, n: GraphNode, dim: boolean, selected: boolean) {
    const p = this.layout.positions[n.id];
    if (!p) return;
    const z = this.viewport.zoom;
    const t = UI[this.lang];
    const isExternal = Boolean(n.repo && this.repo && n.repo !== this.repo);
    const primaryScope = n.scope || n.scopes?.[0] || scenarioScope(n.scenarios[0]);
    const base =
      n.kind === 'virtual'
        ? '#6B21A8'
        : n.kind === 'decision'
          ? '#B45309'
          : n.kind === 'commit'
            ? '#0369A1'
            : this.multiRepo && n.repo
              ? repoColor(n.repo, this.repo)
              : sceneColor(n.scenarios[0] || '');
    const accent = this.dark ? darkTint(base) : base;
    const ink = this.dark ? '#EDF3FF' : '#101C37';
    const muted = this.dark ? '#A2B1C9' : '#5A6780';

    ctx.globalAlpha = dim ? 0.2 : 1;
    if (z < 0.08 && !selected && !isExternal) {
      // The corner radius is under one screen pixel at this scale.
      ctx.fillStyle = accent;
      ctx.fillRect(p.x, p.y, CARD.width, CARD.height);
      return;
    }
    ctx.fillStyle = this.dark ? '#111D31' : '#FFFFFF';
    if (z < 0.2 || ['virtual', 'decision', 'commit'].includes(n.kind)) {
      ctx.fillStyle = this.dark ? accent + '24' : accent + '0C';
    }
    if (isExternal && z >= 0.2) {
      ctx.fillStyle = this.dark ? '#1B1317' : '#FDF8F9';
    }
    if (z < 0.08) ctx.fillStyle = accent;

    ctx.strokeStyle = selected
      ? accent
      : isExternal
        ? (this.dark ? '#FB718588' : '#9F123966')
        : z < 0.2
          ? accent
          : this.dark ? '#2E4162' : '#C3CFE3';
    ctx.lineWidth = (selected ? 2 : isExternal ? 1.25 : 1) / z;
    ctx.setLineDash(n.kind === 'virtual' && z >= 0.2 ? [5 / z, 4 / z] : []);
    if (z >= 0.5) {
      ctx.shadowColor = this.dark ? '#00000040' : '#101C370E';
      ctx.shadowBlur = (selected ? 10 : 4) * z;
      ctx.shadowOffsetY = 1.5 * z;
    }
    ctx.beginPath();
    ctx.roundRect(p.x, p.y, CARD.width, CARD.height, z < 0.2 ? 12 : 4);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.stroke();
    ctx.setLineDash([]);
    if (z < 0.08) return;

    const label =
      n.kind === 'pr'
        ? `#${n.pr}`
        : n.kind === 'scene'
          ? `${n.scenarios[0]} · ${n.n_prs} PR`
          : n.kind === 'virtual'
            ? (this.lang === 'en' ? '◇ Req.' : '◇ 共同需求')
            : n.kind === 'decision'
              ? (this.lang === 'en' ? '◆ Decision' : '◆ 移植决策')
              : 'Commit';

    if (z < 0.2) {
      ctx.fillStyle = accent;
      ctx.font = `600 ${Math.min(106, 9.5 / z)}px ${monoFont}`;
      ctx.textAlign = 'center';
      ctx.fillText(label, p.x + CARD.width / 2, p.y + CARD.height / 2 + 15, CARD.width - 16);
      ctx.textAlign = 'left';
      return;
    }

    // Crisp 3px left bar
    ctx.fillStyle = accent;
    ctx.fillRect(p.x, p.y + 1, 3.5, CARD.height - 2);

    if (z < 0.48) {
      const badge = this.multiRepo && n.repo ? shortRepo(n.repo) : n.scenarios[0];
      const headerSize = Math.max(23, 9.5 / z);
      const badgeSize = Math.max(20, 7.8 / z);
      ctx.font = `700 ${badgeSize}px ${monoFont}`;
      const badgeWidth = badge ? Math.min(130, Math.max(54, ctx.measureText(badge).width + 16)) : 0;
      const badgeHeight = Math.max(30, badgeSize + 10);
      ctx.fillStyle = accent;
      ctx.font = `700 ${headerSize}px ${monoFont}`;
      ctx.fillText(label, p.x + 14, p.y + 16 + headerSize * 0.85, CARD.width - 34 - badgeWidth);
      if (badge) {
        ctx.fillStyle = accent + (this.dark ? '2A' : '14');
        ctx.beginPath();
        ctx.roundRect(p.x + CARD.width - 12 - badgeWidth, p.y + 12, badgeWidth, badgeHeight, 3);
        ctx.fill();
        ctx.fillStyle = accent;
        ctx.font = `700 ${badgeSize}px ${monoFont}`;
        ctx.textAlign = 'center';
        ctx.fillText(badge, p.x + CARD.width - 12 - badgeWidth / 2, p.y + 12 + badgeHeight / 2 + badgeSize * 0.34, badgeWidth - 10);
        ctx.textAlign = 'left';
      }
      ctx.fillStyle = ink;
      ctx.font = `500 ${Math.max(21, 8 / z)}px ${font}`;
      ctx.fillText(this.wrapped(ctx, displayTitle(n.title), CARD.width - 28, 1)[0] || '', p.x + 14, p.y + CARD.height - 15);
      return;
    }

    // Full Specimen Frame (z >= 0.48)
    ctx.fillStyle = accent;
    ctx.font = `700 13px ${monoFont}`;
    ctx.fillText(label, p.x + 14, p.y + 24, 130);

    const roleTag = n.kind === 'pr' && n.roles.includes('reference') && !n.roles.includes('task')
      ? (this.lang === 'en' ? 'REF' : '参考')
      : '';
    if (roleTag) {
      const numW = ctx.measureText(label).width;
      this.drawTag(ctx, p.x + 20 + numW, p.y + 10, roleTag, muted, this.dark ? '#192A44' : '#F5F7FB', this.dark ? '#344865' : '#DCE2ED', undefined, 50);
    }

    ctx.fillStyle = muted;
    ctx.font = `500 10px ${monoFont}`;
    ctx.textAlign = 'right';
    const topRight =
      n.kind === 'scene'
        ? `${SCOPE_TEXT[primaryScope][this.lang].short} · ${TOPOLOGY_SHORT[n.topology || '']?.[this.lang] || ''}`
        : n.graph_ids.length > 1
          ? t.sharedGraphsTag(n.graph_ids.length)
          : n.date?.slice(0, 10) || '';
    ctx.fillText(topRight, p.x + CARD.width - 12, p.y + 23, 128);
    ctx.textAlign = 'left';

    // Title
    ctx.fillStyle = ink;
    ctx.font = `600 13px ${font}`;
    this.wrapped(ctx, displayTitle(n.title), CARD.width - 28, 2).forEach((line, i) => ctx.fillText(line, p.x + 14, p.y + 50 + i * 19.5));

    // Hairline divider
    ctx.strokeStyle = this.dark ? '#243350' : '#EBE9E2';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p.x + 14, p.y + 88);
    ctx.lineTo(p.x + CARD.width - 12, p.y + 88);
    ctx.stroke();

    // Footer left: Scenario tags
    let x = p.x + 14;
    ctx.font = `600 10px ${monoFont}`;
    const maxBadges = this.multiRepo || this.multiBranch ? 2 : 3;
    for (const code of n.scenarios.slice(0, maxBadges)) {
      const c = sceneColor(code);
      ctx.fillStyle = c + (this.dark ? '24' : '12');
      ctx.strokeStyle = c + (this.dark ? '55' : '40');
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(x, p.y + 97, 27, 19, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = this.dark ? '#EDF3FF' : c;
      ctx.fillText(code, x + 5.5, p.y + 110);
      x += 31;
    }
    if (n.scenarios.length > maxBadges) {
      ctx.fillStyle = muted;
      ctx.font = `500 9.5px ${monoFont}`;
      ctx.fillText(`+${n.scenarios.length - maxBadges}`, x + 1, p.y + 110);
      x += 22;
    }

    // Footer right: Repo or Branch scientific tag
    const availW = Math.max(72, p.x + CARD.width - 12 - x - 6);
    if (n.kind === 'scene') {
      const scopeColorHex = primaryScope === 'cross_repo' ? '#9F1239' : primaryScope === 'cross_branch' ? '#0F766E' : '#1E40AF';
      const pillText = (n.repos?.length || 0) > 1
        ? `${n.repos!.length} ${this.lang === 'en' ? 'repos' : '仓'}`
        : (n.branches?.length || 0) > 1
          ? `${n.branches!.length} ${this.lang === 'en' ? 'br.' : '分支'}`
          : `${n.n_prs || 0} PR`;
      ctx.font = `500 10px ${monoFont}`;
      const estW = Math.min(availW, ctx.measureText(pillText).width + 21);
      this.drawTag(ctx, p.x + CARD.width - 12 - estW, p.y + 97, pillText, this.dark ? '#EDF3FF' : scopeColorHex, scopeColorHex + '14', scopeColorHex + '44', scopeColorHex, availW);
    } else if (isExternal || (this.multiRepo && n.repo)) {
      const repoBase = repoColor(n.repo, this.repo);
      const rColor = this.dark ? darkTint(repoBase) : repoBase;
      const repoLabel = (isExternal ? '↗ ' : '') + shortRepo(n.repo);
      ctx.font = `500 10px ${monoFont}`;
      const estW = Math.min(availW, ctx.measureText(repoLabel).width + 22);
      this.drawTag(
        ctx,
        p.x + CARD.width - 12 - estW,
        p.y + 97,
        repoLabel,
        rColor,
        rColor + (this.dark ? '22' : '10'),
        rColor + (this.dark ? '55' : '40'),
        rColor,
        availW,
      );
    } else if (n.branch) {
      const bColor = branchColor(n.branch, this.dark);
      const isDefault = ['main', 'master', 'trunk'].includes(n.branch.toLowerCase());
      const bg = this.multiBranch && !isDefault ? bColor + (this.dark ? '24' : '12') : (this.dark ? '#18263D' : '#F5F7FB');
      const bd = this.multiBranch && !isDefault ? bColor + (this.dark ? '55' : '42') : (this.dark ? '#324467' : '#DCE2ED');
      const fg = this.multiBranch && !isDefault ? (this.dark ? '#EDF3FF' : bColor) : muted;
      ctx.font = `500 10px ${monoFont}`;
      const estW = Math.min(availW, ctx.measureText(n.branch).width + 22);
      this.drawTag(ctx, p.x + CARD.width - 12 - estW, p.y + 97, n.branch, fg, bg, bd, bColor, availW);
    }
  }

  private drawEdgeBadge(ctx: CanvasRenderingContext2D, e: DrawEdge, occupied: Rect[], emphasized: boolean) {
    const z = this.viewport.zoom;
    const prefix = e.cross_repo ? (this.lang === 'en' ? '↗ Cross-repo · ' : '↗ 跨仓库 · ') : e.cross_branch ? '⎇ ' : '';
    const rel = e.relation ? relationLabel(e.relation, this.lang) : (e.cross_repo ? (this.lang === 'en' ? 'Cross-repo' : '跨仓库') : e.cross_branch ? (this.lang === 'en' ? 'Cross-branch' : '跨分支') : '');
    if (!rel && !e.cross_repo && !e.cross_branch) return;
    const confirmMark = e.confirmation === 'llm' ? ' · LLM' : '';
    const text = `${prefix}${rel}${confirmMark}`;
    const sp = this.screen(e.center);
    if (sp.x < 10 || sp.x > this.width - 10 || sp.y < 52 || sp.y > this.height - 46) return;

    ctx.font = `600 10px ${monoFont}`;
    const w = ctx.measureText(text).width + 12;
    const h = 20;
    const box: Rect = { x: sp.x - w / 2, y: sp.y - h / 2, width: w, height: h };
    // Highlighted edges get first choice of label position. Even those labels
    // must leave the PR titles legible. The inspector always has the full text.
    if (box.x < 4 || box.x + w > this.width - 4 || occupied.some(o => intersects(o, box))) return;
    const worldBox: Rect = { x: (box.x - this.viewport.x) / z, y: (box.y - this.viewport.y) / z, width: box.width / z, height: box.height / z };
    if (this.nodeGrid.query(worldBox).length > 0) return;
    occupied.push({ x: box.x - 4, y: box.y - 3, width: box.width + 8, height: box.height + 6 });

    const bg = this.dark ? '#111D31F2' : '#FFFFFFF5';
    const border = e.cross_repo
      ? (this.dark ? '#FB7185' : '#9F1239')
      : e.cross_branch
        ? (this.dark ? '#2DD4BF' : '#0F766E')
        : (this.dark ? '#3C5276' : '#BCC7D9');
    const fg = e.cross_repo
      ? (this.dark ? '#FDA4AF' : '#9F1239')
      : e.cross_branch
        ? (this.dark ? '#5EEAD4' : '#0F766E')
        : (this.dark ? '#C8D4E9' : '#31405C');

    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = emphasized ? 1.4 : 1;
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.width, box.height, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.fillText(text, sp.x, box.y + 13.5);
    ctx.textAlign = 'left';
  }

  private addCurve(batches: Map<string, Path2D>, edge: DrawEdge) {
    const key = edge.cross_repo ? 'cross_repo' : edge.cross_branch ? 'cross_branch' : edge.kind;
    let path = batches.get(key);
    if (!path) batches.set(key, path = new Path2D());
    path.addPath(this.edgePaths.get(edge.id)!);
  }

  private strokeCurves(ctx: CanvasRenderingContext2D, batches: Map<string, Path2D>, z: number) {
    for (const [key, path] of batches) {
      const isSpecial = key === 'cross_repo' || key === 'cross_branch';
      ctx.lineWidth = (isSpecial ? (z < 0.22 ? 1.1 : 1.65) : (z < 0.22 ? 0.75 : 1.2)) / z;
      ctx.strokeStyle =
        key === 'cross_repo'
          ? (this.dark ? '#FB7185' : '#9F1239')
          : key === 'cross_branch'
            ? (this.dark ? '#2DD4BF' : '#0F766E')
            : key === 'dev'
              ? (this.dark ? '#6B7280' : '#525866')
              : (this.dark ? '#A2B1C9' : '#7A7F8A');
      ctx.setLineDash(
        key === 'cross_repo'
          ? [7 / z, 4 / z]
          : key === 'annotation'
            ? [5 / z, 4 / z]
            : key === 'context'
              ? [2 / z, 4 / z]
              : [],
      );
      ctx.stroke(path);
    }
    ctx.setLineDash([]);
  }

  // At whole-repository scale, rasterizing thousands of curves costs more
  // than drawing every card. Cache only the background. Selection, picking
  // and SVG export still use the original paths and spatial indexes.
  private overviewLayer(zoom: number) {
    if (zoom >= 0.08 || this.edges.length < 2000 || this.edges.length !== this.edgePaths.size) return null;
    const scale = zoom * this.dpr;
    if (this.overview && (this.overview.scale === scale || this.active)) return this.overview;
    if (this.active) return null;
    const box = this.worldBounds();
    const padding = 128, left = box.x - padding, top = box.y - padding;
    const width = Math.ceil((box.width + 2 * padding) * scale), height = Math.ceil((box.height + 2 * padding) * scale);
    if (Math.max(width, height) > 4096 || width * height > 4_000_000) return null;
    const bitmap = document.createElement('canvas');
    bitmap.width = width;
    bitmap.height = height;
    const ctx = bitmap.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
    const batches = new Map<string, Path2D>();
    for (const edge of this.edges) if (this.kinds.has(edge.kind)) this.addCurve(batches, edge);
    this.strokeCurves(ctx, batches, zoom);
    this.overview = { bitmap, scale, left, top };
    return this.overview;
  }

  private draw() {
    if (this.loadingData) return;
    const ctx = this.canvas.getContext('2d');
    if (!ctx || !this.width || !this.height) return;
    const { x, y, zoom: z } = this.viewport;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.width, this.height);
    ctx.fillStyle = this.dark ? '#0B1321' : '#F5F7FB';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.fillStyle = this.dark ? '#243350' : '#C5D0E2';
    const gap = 24;
    for (let xx = ((x % gap) + gap) % gap; xx < this.width; xx += gap) {
      for (let yy = ((y % gap) + gap) % gap; yy < this.height; yy += gap) {
        ctx.fillRect(xx, yy, 1, 1);
      }
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(z, z);
    const visible: Rect = { x: -x / z, y: -y / z, width: this.width / z, height: this.height / z };
    for (const f of this.layout.frames) {
      if (intersects(f, visible)) {
        const comp = this.data.components[f.index];
        const hasCrossRepo = comp?.scopes?.includes('cross_repo') || (comp?.repos?.length || 0) > 1;
        const hasCrossBranch = comp?.scopes?.includes('cross_branch') || (comp?.branches?.length || 0) > 1;
        ctx.fillStyle = this.dark ? '#14171C80' : '#FFFFFF80';
        ctx.strokeStyle = hasCrossRepo
          ? (this.dark ? '#FB718566' : '#9F123955')
          : hasCrossBranch
            ? (this.dark ? '#2DD4BF55' : '#0F766E44')
            : (this.dark ? '#282E3A' : '#C3CFE3');
        ctx.lineWidth = (hasCrossRepo ? 1.3 : 1) / z;
        ctx.beginPath();
        ctx.roundRect(f.x, f.y, f.width, f.height, 4);
        ctx.fill();
        ctx.stroke();
      }
    }

    const activeNode = this.hovered || this.selectedNode;
    const adjacent = activeNode ? this.incident.get(activeNode) || [] : [];
    const related = activeNode ? new Set([activeNode, ...adjacent.flatMap(e => [e.source, e.target])]) : this.highlighted;
    const activeEdges = new Set(adjacent.map(e => e.id));
    // React can restore a selection before the worker has supplied this canvas's geometry.
    if (this.selectedEdge && this.edgeMap.has(this.selectedEdge)) activeEdges.add(this.selectedEdge);

    const batches = new Map<string, Path2D>();
    const straight: DrawEdge[] = [];
    const shown: DrawEdge[] = [];
    const selected: DrawEdge[] = [];
    const layer = this.overviewLayer(z);
    const candidates = layer ? activeEdges
      : new Set([...(this.active && this.edges.length > 4500 ? this.backboneGrid : this.edgeGrid).query(visible), ...activeEdges]);

    for (const id of candidates) {
      const e = this.edgeMap.get(id);
      if (!e || !this.kinds.has(e.kind)) continue;
      if (activeEdges.has(id)) { selected.push(e); continue; }
      if (this.active && this.edges.length > 4500 && !this.backbone.has(id)) continue;
      if (e.kind === 'shared' && e.points.length === 2) { straight.push(e); continue; }
      this.addCurve(batches, e);
      shown.push(e);
    }

    ctx.globalAlpha = activeNode || this.selectedEdge ? 0.14 : z < 0.08 ? 0.24 : this.edges.length > 5000 ? 0.26 : 0.78;
    if (layer) {
      const { bitmap, scale, left, top } = layer;
      ctx.drawImage(bitmap, left, top, bitmap.width / scale, bitmap.height / scale);
    } else {
      this.strokeCurves(ctx, batches, z);
    }
    if (straight.length) {
      ctx.lineWidth = (z < 0.22 ? 0.75 : 1.1) / z;
      ctx.strokeStyle = this.dark ? '#6B7280' : '#7A7F8A';
      ctx.beginPath();
      for (const e of straight) {
        ctx.moveTo(e.points[0].x, e.points[0].y);
        ctx.lineTo(e.points[1].x, e.points[1].y);
      }
      ctx.stroke();
    }

    const arrow = (e: DrawEdge, color: string, strong = false) => {
      if (!e.directed || (z < 0.2 && !strong)) return;
      const end = e.points[e.points.length - 1], previous = e.points[e.points.length - 2];
      const angle = Math.atan2(end.y - previous.y, end.x - previous.x), length = (strong ? 8.5 : 5.8) / z;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(end.x - Math.cos(angle - 0.42) * length, end.y - Math.sin(angle - 0.42) * length);
      ctx.lineTo(end.x - Math.cos(angle + 0.42) * length, end.y - Math.sin(angle + 0.42) * length);
      ctx.closePath();
      ctx.fill();
    };

    if (!this.active && this.edges.length < 5000) {
      for (const e of shown) {
        const col = e.cross_repo
          ? (this.dark ? '#FB7185' : '#9F1239')
          : e.cross_branch
            ? (this.dark ? '#2DD4BF' : '#0F766E')
            : (this.dark ? '#768091' : '#525866');
        arrow(e, col);
      }
    }

    for (const e of selected) {
      const color =
        e.cross_repo
          ? (this.dark ? '#FDA4AF' : '#9F1239')
          : e.kind !== 'dev'
            ? (this.dark ? '#94A3B8' : '#475569')
            : e.target === activeNode
              ? (this.dark ? '#FBBF24' : '#B45309')
              : (this.dark ? '#2DD4BF' : '#0F766E');
      ctx.globalAlpha = 1;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2 / z;
      ctx.setLineDash(e.cross_repo ? [7 / z, 4 / z] : []);
      const path = this.edgePaths.get(e.id);
      if (path) ctx.stroke(path);
      else {
        ctx.beginPath();
        ctx.moveTo(e.points[0].x, e.points[0].y);
        ctx.lineTo(e.points[1].x, e.points[1].y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      arrow(e, color, true);
    }

    for (const id of this.nodeGrid.query(visible)) {
      this.card(ctx, this.nodes.get(id)!, !!related && !related.has(id), id === activeNode);
    }
    ctx.restore();
    ctx.globalAlpha = 1;

    if (this.showEdgeLabels && !this.active) {
      const occupied: Rect[] = [];
      for (const e of selected) if (e.kind !== 'shared') this.drawEdgeBadge(ctx, e, occupied, true);
      if (!selected.length && z >= 0.48 && shown.length <= 140) {
        for (const e of shown) {
          if (e.kind === 'shared') continue;
          if (e.cross_repo || e.cross_branch || (z >= 0.62 && shown.length <= 45)) {
            this.drawEdgeBadge(ctx, e, occupied, false);
          }
        }
      }
    }

    this.frameLabels = [];
    this.drawMinimap(ctx);
    ctx.font = `600 10.5px ${monoFont}`;
    const t = UI[this.lang];
    const rootLabel = !this.layout.frames.length;
    const labeledFrames = rootLabel ? (z < 0.08 ? [{ ...this.worldBounds(), id: 'root', count: this.data.nodes.length, index: 0 }] : []) : this.layout.frames;
    for (const f of labeledFrames) {
      if (!intersects(f, visible)) continue;
      const screenWidth = f.width * z, screenHeight = f.height * z;
      if (!rootLabel && (screenWidth < 120 || screenHeight < 64)) continue;
      const p = this.screen(f), component = this.data.components[f.index];
      const isScene = this.data.nodes[0]?.kind === 'scene';
      const scopeHint = component?.scopes?.includes('cross_repo')
        ? ` · ${SCOPE_TEXT.cross_repo[this.lang].short}`
        : component?.scopes?.includes('cross_branch')
          ? ` · ${SCOPE_TEXT.cross_branch[this.lang].short}`
          : '';
      const text = `${t.componentPrefix(String(f.index + 1).padStart(2, '0'))} · ${isScene ? f.count : component?.n_prs ?? f.count} ${isScene ? t.graphsUnit : 'PR'}${scopeHint}`;
      const width = ctx.measureText(text).width + 18;
      if (!rootLabel && screenWidth < width + 16) continue;
      const labelY = rootLabel ? Math.max(62, p.y + 8) : p.y >= 88 ? p.y - 12 : p.y + 6;
      const box = { x: Math.max(8, p.x + 12), y: labelY, width, height: 22 };
      if (box.y < 58 || box.x + width > this.width - 12 || box.y + box.height > this.height - 12) continue;
      if (!rootLabel && box.x + width > p.x + screenWidth - 8) continue;
      if (this.minimap && intersects(this.minimap.box, box)) continue;
      if (this.frameLabels.some(label => intersects(label.box, box))) continue;
      this.frameLabels.push({ frame: f, box });
      ctx.fillStyle = this.dark ? '#17243BF5' : '#FFFFFFF5';
      ctx.strokeStyle = this.dark ? '#40526D' : '#BCC7D9';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.roundRect(box.x, box.y, width, 22, 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = this.dark ? '#C8D4E9' : '#31405C';
      ctx.fillText(text, box.x + 9, box.y + 14.5);
    }
    const rounded = Math.round(z * 1000) / 10;
    if (rounded !== this.lastZoom) { this.lastZoom = rounded; this.options.onZoom(rounded); }
  }

  private drawMinimap(ctx: CanvasRenderingContext2D) {
    this.minimap = null;
    if (this.data.nodes.length <= 10 || this.width < 800 || this.height < 430) return;
    const world = this.worldBounds(), box = { x: this.width - 190, y: this.height - 172, width: 174, height: 114 };
    const scale = Math.min(158 / world.width, 98 / world.height);
    this.minimap = { world, box, scale };
    ctx.fillStyle = this.dark ? '#111D31F0' : '#FFFFFFF0';
    ctx.strokeStyle = this.dark ? '#2E4162' : '#BCC7D9';
    ctx.beginPath();
    ctx.roundRect(box.x, box.y, box.width, box.height, 4);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.beginPath();
    ctx.rect(box.x + 1, box.y + 1, box.width - 2, box.height - 2);
    ctx.clip();
    for (const n of this.data.nodes) {
      const p = this.layout.positions[n.id];
      if (!p) continue;
      ctx.fillStyle = this.multiRepo && n.repo ? repoColor(n.repo, this.repo) : sceneColor(n.scenarios[0] || '');
      ctx.fillRect(box.x + 8 + (p.x - world.x) * scale, box.y + 8 + (p.y - world.y) * scale, Math.max(1.5, CARD.width * scale), Math.max(1.5, CARD.height * scale));
    }
    const p = this.world({ x: 0, y: 0 });
    ctx.strokeStyle = this.dark ? '#85B2FF' : '#1E40AF';
    ctx.fillStyle = '#1E40AF14';
    ctx.lineWidth = 1.25;
    ctx.fillRect(box.x + 8 + (p.x - world.x) * scale, box.y + 8 + (p.y - world.y) * scale, (this.width / this.viewport.zoom) * scale, (this.height / this.viewport.zoom) * scale);
    ctx.strokeRect(box.x + 8 + (p.x - world.x) * scale, box.y + 8 + (p.y - world.y) * scale, (this.width / this.viewport.zoom) * scale, (this.height / this.viewport.zoom) * scale);
    ctx.restore();
  }

  diagnostics() {
    const engine = this;
    return Object.freeze({
      getViewport: () => ({ ...engine.viewport }),
      getNodeScreenRect: (id: string) => {
        const p = engine.layout.positions[id];
        if (!p) return null;
        const screen = engine.screen(p), canvas = engine.canvas.getBoundingClientRect();
        return { x: screen.x + canvas.x, y: screen.y + canvas.y, width: CARD.width * engine.viewport.zoom, height: CARD.height * engine.viewport.zoom };
      },
      getEdgeMidpointScreen: (id: string) => {
        const e = engine.edgeMap.get(id);
        if (!e) return null;
        const p = engine.screen(e.center), rect = engine.canvas.getBoundingClientRect();
        return { x: p.x + rect.x, y: p.y + rect.y };
      },
      getFrameRects: () => engine.layout.frames.map(f => ({ ...f })),
      getNodeRects: () => engine.data.nodes.filter(n => engine.layout.positions[n.id]).map(n => ({ id: n.id, ...engine.layout.positions[n.id], ...CARD })),
      getEdges: () => engine.edges.map(e => ({ id: e.id, source: e.source, target: e.target, directed: e.directed, points: e.points.map(p => ({ ...p })) })),
      getTimings: () => ({ ...engine.layout.timings, set_data_ms: engine.setDataMs, set_data_max_slice_ms: engine.maxDataSliceMs, indexed_edges: engine.edges.length > 8000 ? engine.backbone.size : engine.edges.length, canvas_paths: engine.edgePaths.size }),
      countOverlaps: () => { let count = 0; for (const [id, p] of Object.entries(engine.layout.positions)) for (const other of engine.nodeGrid.query({ ...p, ...CARD })) if (other > id) count++; return count; },
      countEdgeCrossings: () => {
        let count = 0;
        for (const e of engine.edges) {
          for (const id of engine.nodeGrid.query(e.box)) {
            if (id === e.source || id === e.target) continue;
            const rect = { ...engine.layout.positions[id], ...CARD };
            if (e.points.slice(1).some((p, i) => crossesRect(e.points[i], p, rect))) count++;
          }
        }
        return count;
      },
      fitView: () => engine.fitView(),
      focusNode: (id: string) => engine.focusNode(id),
    });
  }
}

export type CanvasTestAPI = ReturnType<CanvasEngine['diagnostics']>;
declare global { interface Window { __devAtlasCanvas?: CanvasTestAPI } }
