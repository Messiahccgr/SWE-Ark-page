import type { Point } from '../diagram';
export interface Rect { x: number; y: number; width: number; height: number }
export const intersects = (a: Rect, b: Rect) => a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
export function bounds(points: Point[]): Rect {
  let x = Infinity, y = Infinity, right = -Infinity, bottom = -Infinity;
  for (const p of points) { x = Math.min(x, p.x); y = Math.min(y, p.y); right = Math.max(right, p.x); bottom = Math.max(bottom, p.y); }
  return { x, y, width: Math.max(1, right - x), height: Math.max(1, bottom - y) };
}
// Large bounds move to coarser grids instead of allocating thousands of cells.
export class SpatialGrid<T> {
  private levels = new Map<number, Map<string, Set<T>>>();
  private rectangles = new Map<T, Rect>();
  insert(value: T, rect: Rect) {
    let size = 512;
    while (Math.max(rect.width, rect.height) > size * 2) size *= 4;
    let cells = this.levels.get(size); if (!cells) this.levels.set(size, cells = new Map());
    this.rectangles.set(value, rect);
    for (let x = Math.floor(rect.x / size); x <= Math.floor((rect.x + rect.width) / size); x++) for (let y = Math.floor(rect.y / size); y <= Math.floor((rect.y + rect.height) / size); y++) {
      const key = `${x}:${y}`; let bucket = cells.get(key); if (!bucket) cells.set(key, bucket = new Set()); bucket.add(value);
    }
  }
  query(rect: Rect): T[] {
    const found = new Set<T>();
    for (const [size, cells] of this.levels) {
      const x1 = Math.floor(rect.x / size), x2 = Math.floor((rect.x + rect.width) / size), y1 = Math.floor(rect.y / size), y2 = Math.floor((rect.y + rect.height) / size);
      if ((x2 - x1 + 1) * (y2 - y1 + 1) > cells.size * 2) {
        for (const bucket of cells.values()) for (const item of bucket) found.add(item);
      } else for (let x = x1; x <= x2; x++) for (let y = y1; y <= y2; y++) for (const item of cells.get(`${x}:${y}`) || []) found.add(item);
    }
    return [...found].filter(item => intersects(this.rectangles.get(item)!, rect));
  }
}
export function segmentDistance(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy;
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy);
}
// Exact segment/rectangle intersection for diagnostics, excluding shared boundaries.
export function crossesRect(a: Point, b: Point, r: Rect): boolean {
  let lo = 0, hi = 1;
  const left = r.x + 1, right = r.x + r.width - 1, top = r.y + 1, bottom = r.y + r.height - 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - left], [dx, right - a.x], [-dy, a.y - top], [dy, bottom - a.y]]) {
    if (!p) { if (q < 0) return false; }
    else { const t = q / p; if (p < 0) lo = Math.max(lo, t); else hi = Math.min(hi, t); if (lo > hi) return false; }
  }
  return hi >= lo;
}
