import { forceSimulation, forceLink, forceManyBody, forceX, forceY, type SimulationNodeDatum } from 'd3-force';
import type { ElkNode } from 'elkjs/lib/elk.bundled.js';
import { CARD } from './diagram.ts';
interface Item extends SimulationNodeDatum { id: string }
export function associationLayout(id: string, ids: string[], edges: { id: string; source: string; target: string; weight?: number }[], direction: 'RIGHT' | 'DOWN' = 'RIGHT'): ElkNode {
  const nodes: Item[] = ids.map((id, i) => ({ id, x: Math.cos(i * 2.399963) * Math.sqrt(i) * 180, y: Math.sin(i * 2.399963) * Math.sqrt(i) * 180 }));
  let skeleton = edges;
  if (edges.length > 4000) {
    const counts = new Map<string, number>();
    skeleton = [...edges].sort((a, b) => (b.weight || 1) - (a.weight || 1) || a.id.localeCompare(b.id)).filter(e => {
      const a = counts.get(e.source) || 0, b = counts.get(e.target) || 0;
      if (a >= 6 && b >= 6) return false;
      counts.set(e.source, a + 1); counts.set(e.target, b + 1); return true;
    });
  }
  // Limit quadtree passes for large clusters. Stronger springs compensate for
  // the shorter run, and the grid below guarantees separation at every size.
  const large = ids.length > 1000;
  const simulation = forceSimulation(nodes)
    .force('links', forceLink<Item, { source: string; target: string }>(skeleton.map(e => ({ source: e.source, target: e.target }))).id(n => n.id).distance(380).strength(large ? 0.036 : 0.025))
    .force('charge', forceManyBody<Item>().theta(large ? 1.35 : 1.2).strength(-2200).distanceMax(2000))
    .force('x', forceX<Item>().strength(0.004)).force('y', forceY<Item>().strength(0.004)).stop();
  simulation.tick(large ? 28 : ids.length <= 300 ? 140 : 80);
  // Spatial-hash rectangle separation. Unique cells guarantee a 32px gutter,
  // independent of solver convergence; no quadratic pairwise overlap scan.
  const occupied = new Set<string>(), dx = CARD.width + 32, dy = CARD.height + 32;
  const children = nodes.map(n => {
    let x = Math.round((direction === 'DOWN' ? n.y! : n.x!) / dx);
    let y = Math.round((direction === 'DOWN' ? n.x! : n.y!) / dy);
    const ox = x, oy = y;
    search: for (let r = 0; occupied.has(`${x}:${y}`); r++) {
      for (let a = -r - 1; a <= r + 1; a++) for (const b of [-r - 1, r + 1]) {
        if (!occupied.has(`${ox + a}:${oy + b}`)) { x = ox + a; y = oy + b; break search; }
        if (!occupied.has(`${ox + b}:${oy + a}`)) { x = ox + b; y = oy + a; break search; }
      }
    }
    occupied.add(`${x}:${y}`);
    return { id: n.id, ...CARD, x: x * dx, y: y * dy };
  });
  const minX = Math.min(...children.map(n => n.x)), minY = Math.min(...children.map(n => n.y));
  for (const n of children) { n.x += 24 - minX; n.y += 24 - minY; }
  return { id, children, edges: [], width: Math.max(...children.map(n => n.x)) + CARD.width + 24, height: Math.max(...children.map(n => n.y)) + CARD.height + 24 };
}
