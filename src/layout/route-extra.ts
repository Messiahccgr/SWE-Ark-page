import { CARD, type Point, type LayoutResult } from '../diagram.ts';
import { SpatialGrid, bounds, crossesRect, type Rect } from '../canvas/spatial.ts';
import type { InputEdge, Group } from './fast.ts';
interface Port { p: Point; exit: Point }
function ports(p: Point): Port[] {
  return [
    { p: { x: p.x + CARD.width, y: p.y + CARD.height / 2 }, exit: { x: p.x + CARD.width + 16, y: p.y + CARD.height / 2 } },
    { p: { x: p.x, y: p.y + CARD.height / 2 }, exit: { x: p.x - 16, y: p.y + CARD.height / 2 } },
    { p: { x: p.x + CARD.width / 2, y: p.y }, exit: { x: p.x + CARD.width / 2, y: p.y - 16 } },
    { p: { x: p.x + CARD.width / 2, y: p.y + CARD.height }, exit: { x: p.x + CARD.width / 2, y: p.y + CARD.height + 16 } },
  ];
}
// Annotation/context links never influence ranks. Route them through free gutters
// after the development geometry is fixed, using a shared rectangle index.
export function routeExtras(edges: InputEdge[], layout: LayoutResult, groups: Group[]) {
  const extra = edges.filter(e => e.kind !== 'shared' && !layout.routes[e.id]); if (!extra.length) return;
  const grid = new SpatialGrid<string>(), boxes = new Map<string, Rect>();
  for (const [id, position] of Object.entries(layout.positions)) { const box = { ...position, ...CARD }; boxes.set(id, box); grid.insert(id, box); }
  const extents = new Map<string, Rect>();
  for (const g of groups) {
    const box = bounds(g.node_ids.map(id => layout.positions[id])); box.width += CARD.width; box.height += CARD.height;
    for (const id of g.node_ids) extents.set(id, box);
  }
  const clear = (route: Point[]) => {
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1], b = route[i];
      for (const id of grid.query({ x: Math.min(a.x, b.x) - 1, y: Math.min(a.y, b.y) - 1, width: Math.max(2, Math.abs(a.x - b.x) + 2), height: Math.max(2, Math.abs(a.y - b.y) + 2) })) if (crossesRect(a, b, boxes.get(id)!)) return false;
    }
    return true;
  };
  for (const edge of extra) {
    const a = layout.positions[edge.source], b = layout.positions[edge.target]; if (!a || !b) continue;
    const box = extents.get(edge.source)!;
    let best: Point[] | undefined, cost = Infinity;
    const consider = (route: Point[]) => {
      route = route.filter((p,i) => !i || p.x !== route[i-1].x || p.y !== route[i-1].y);
      const length = route.slice(1).reduce((total,p,i) => total + Math.hypot(p.x-route[i].x, p.y-route[i].y), 0);
      if (length >= cost || !clear(route)) return;
      best = route; cost = length;
    };
    for (const p of ports(a)) for (const q of ports(b)) {
      consider([p.p, p.exit, { x: p.exit.x, y: q.exit.y }, q.exit, q.p]);
      consider([p.p, p.exit, { x: q.exit.x, y: p.exit.y }, q.exit, q.p]);
      if (!best) {
        for (const x of [box.x - 24, box.x + box.width + 24]) consider([p.p, p.exit, { x, y: p.exit.y }, { x, y: q.exit.y }, q.exit, q.p]);
        for (const y of [box.y - 24, box.y + box.height + 24]) consider([p.p, p.exit, { x: p.exit.x, y }, { x: q.exit.x, y }, q.exit, q.p]);
      }
    }
    if (best) layout.routes[edge.id] = best;
  }
}
