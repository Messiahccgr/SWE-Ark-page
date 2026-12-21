export const CARD = { width: 284, height: 128 };
export interface Point { x: number; y: number }
export interface Frame extends Point { id: string; width: number; height: number; count: number; index: number }
export interface LayoutResult {
  positions: Record<string, Point>;
  routes: Record<string, Point[]>;
  frames: Frame[];
  timings?: Record<string, number>;
  paths?: Record<string, { path: string; labelX: number; labelY: number }>;
}

export function sharedRoute(source: Point, target: Point): Point[] {
  const a = { x: source.x + CARD.width / 2, y: source.y + CARD.height / 2 };
  const b = { x: target.x + CARD.width / 2, y: target.y + CARD.height / 2 };
  const dx = b.x - a.x, dy = b.y - a.y;
  const offset = 1 / Math.max(Math.abs(dx) / (CARD.width / 2), Math.abs(dy) / (CARD.height / 2), 0.001);
  return [{ x: a.x + dx * offset, y: a.y + dy * offset }, { x: b.x - dx * offset, y: b.y - dy * offset }];
}

// Round only actual bends. Straight segments retain the router's exact tracks.
export function routePath(points: Point[]): string {
  if (!points.length) return '';
  let path = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1], b = points[i], c = points[i + 1];
    const before = Math.hypot(b.x - a.x, b.y - a.y), after = Math.hypot(c.x - b.x, c.y - b.y);
    if (!before || !after) continue;
    const r = Math.min(10, before / 2, after / 2);
    path += ` L ${b.x - (b.x - a.x) * r / before} ${b.y - (b.y - a.y) * r / before}`;
    path += ` Q ${b.x} ${b.y} ${b.x + (c.x - b.x) * r / after} ${b.y + (c.y - b.y) * r / after}`;
  }
  const end = points[points.length - 1];
  return path + ` L ${end.x} ${end.y}`;
}

export function routeCenter(points: Point[]): Point {
  const lengths = points.slice(1).map((p, i) => Math.hypot(p.x - points[i].x, p.y - points[i].y));
  let remaining = lengths.reduce((a, b) => a + b, 0) / 2;
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] && lengths[i]) {
      const t = remaining / lengths[i];
      return { x: points[i].x + (points[i + 1].x - points[i].x) * t, y: points[i].y + (points[i + 1].y - points[i].y) * t };
    }
    remaining -= lengths[i];
  }
  return points[0] || { x: 0, y: 0 };
}

// Cubic fallback for non-ranking annotations. Sampling and SVG share this geometry.
export function bezierPoints(a: Point, b: Point, direction: 'RIGHT' | 'DOWN'): Point[] {
  const vertical = direction === 'DOWN';
  const start = vertical ? { x: a.x + CARD.width / 2, y: a.y + CARD.height } : { x: a.x + CARD.width, y: a.y + CARD.height / 2 };
  const end = vertical ? { x: b.x + CARD.width / 2, y: b.y } : { x: b.x, y: b.y + CARD.height / 2 };
  const distance = Math.max(50, Math.abs(vertical ? end.y - start.y : end.x - start.x) / 2);
  const c1 = { x: start.x + (vertical ? 0 : distance), y: start.y + (vertical ? distance : 0) };
  const c2 = { x: end.x - (vertical ? 0 : distance), y: end.y - (vertical ? distance : 0) };
  return Array.from({ length: 25 }, (_, i) => {
    const t = i / 24, u = 1 - t;
    return { x: u*u*u*start.x + 3*u*u*t*c1.x + 3*u*t*t*c2.x + t*t*t*end.x,
      y: u*u*u*start.y + 3*u*u*t*c1.y + 3*u*t*t*c2.y + t*t*t*end.y };
  });
}
export function bezierPath(a: Point, b: Point, direction: 'RIGHT' | 'DOWN'): [string, number, number] {
  const points = bezierPoints(a, b, direction), start = points[0], end = points[24];
  const vertical = direction === 'DOWN', distance = Math.max(50, Math.abs(vertical ? end.y - start.y : end.x - start.x) / 2);
  const path = `M ${start.x} ${start.y} C ${start.x + (vertical ? 0 : distance)} ${start.y + (vertical ? distance : 0)} ${end.x - (vertical ? 0 : distance)} ${end.y - (vertical ? distance : 0)} ${end.x} ${end.y}`;
  return [path, points[12].x, points[12].y];
}
