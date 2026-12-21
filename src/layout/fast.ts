import type { ElkNode } from 'elkjs/lib/elk.bundled.js';
import { CARD, type Point } from '../diagram.ts';
export interface InputEdge { id: string; source: string; target: string; kind: string; weight?: number }
export interface Group { id: string; node_ids: string[] }
type Direction = 'RIGHT' | 'DOWN';

function geometry(group: Group, edges: InputEdge[], coordinates: Map<string, Point>, direction: Direction, grid = false, smooth = false): ElkNode {
  const horizontal = direction === 'RIGHT', w = horizontal ? CARD.width : CARD.height, h = horizontal ? CARD.height : CARD.width;
  const transform = (p: Point) => horizontal ? p : { x: p.y, y: p.x };
  const children = group.node_ids.map(id => ({ id, ...CARD, ...transform(coordinates.get(id)!) }));
  const routes = smooth ? [] : edges.map(e => {
    const a = coordinates.get(e.source)!, b = coordinates.get(e.target)!;
    const start = { x: a.x + w, y: a.y + h / 2 }, end = { x: b.x, y: b.y + h / 2 };
    let bends: Point[];
    if (b.x > a.x && (!grid || b.x - a.x <= w + 89)) {
      const x = (start.x + end.x) / 2;
      bends = [{ x, y: start.y }, { x, y: end.y }];
    } else {
      // Every long edge travels in grid gutters, never through intermediate cards.
      const y = a.y - 20, x1 = start.x + 28, x2 = end.x - 28;
      bends = [{ x: x1, y: start.y }, { x: x1, y }, { x: x2, y }, { x: x2, y: end.y }];
    }
    return { id: e.id, sources: [e.source], targets: [e.target], sections: [{ id: e.id + ':route', startPoint: transform(start), bendPoints: bends.map(transform), endPoint: transform(end) }] };
  });
  return { id: group.id, children, edges: routes, width: Math.max(...children.map(n => n.x)) + CARD.width + 48, height: Math.max(...children.map(n => n.y)) + CARD.height + 48 };
}

export function analyticalLayout(group: Group, edges: InputEdge[], direction: Direction): ElkNode | null {
  const ids = group.node_ids;
  // The four-node diamond also has a unique symmetric, crossing-free solution.
  if (ids.length === 4 && edges.length === 4) {
    const out = new Map(ids.map(id => [id, [] as string[]])), incoming = new Map(ids.map(id => [id, [] as string[]]));
    for (const e of edges) { out.get(e.source)!.push(e.target); incoming.get(e.target)!.push(e.source); }
    const root = ids.find(id => !incoming.get(id)!.length && out.get(id)!.length === 2);
    const sink = ids.find(id => !out.get(id)!.length && incoming.get(id)!.length === 2);
    const middle = ids.filter(id => id !== root && id !== sink);
    if (root && sink && middle.length === 2 && middle.every(id => incoming.get(id)!.length === 1 && incoming.get(id)![0] === root && out.get(id)!.length === 1 && out.get(id)![0] === sink)) {
      const w = direction === 'RIGHT' ? CARD.width : CARD.height, h = direction === 'RIGHT' ? CARD.height : CARD.width;
      return geometry(group, edges, new Map([[root, { x: 48, y: 48 + (h + 40) / 2 }], [sink, { x: 48 + (w + 88) * 2, y: 48 + (h + 40) / 2 }], ...middle.map((id, i) => [id, { x: 48 + w + 88, y: 48 + i * (h + 40) }] as [string, Point])]), direction);
    }
  }
  if (edges.length !== ids.length - 1) return null;
  const forward = new Map(ids.map(id => [id, [] as string[]])), backward = new Map(ids.map(id => [id, [] as string[]]));
  for (const e of edges) { forward.get(e.source)!.push(e.target); backward.get(e.target)!.push(e.source); }
  const roots = ids.filter(id => !backward.get(id)!.length), sinks = ids.filter(id => !forward.get(id)!.length);
  const chain = roots.length === 1 && ids.every(id => forward.get(id)!.length <= 1 && backward.get(id)!.length <= 1);
  const reverse = !(roots.length === 1 && ids.every(id => backward.get(id)!.length <= 1));
  if (reverse && !(sinks.length === 1 && ids.every(id => forward.get(id)!.length <= 1))) return null;
  const adj = reverse ? backward : forward, root = (reverse ? sinks : roots)[0];
  if (!root) return null;
  const order = [root], depth = new Map([[root, 0]]);
  for (let i = 0; i < order.length; i++) for (const next of adj.get(order[i])!) {
    if (depth.has(next)) return null;
    depth.set(next, depth.get(order[i])! + 1); order.push(next);
  }
  if (order.length !== ids.length) return null;
  const maxDepth = Math.max(...depth.values());
  if (!chain && maxDepth > 4) return null;
  const widths = new Map<string, number>();
  for (const id of [...order].reverse()) widths.set(id, Math.max(1, adj.get(id)!.reduce((n, c) => n + widths.get(c)!, 0)));
  const horizontal = direction === 'RIGHT', w = horizontal ? CARD.width : CARD.height, h = horizontal ? CARD.height : CARD.width;
  const starts = new Map([[root, 0]]), coords = new Map<string, Point>();
  for (const id of order) {
    const d = depth.get(id)!, start = starts.get(id)!;
    coords.set(id, { x: 48 + (reverse ? maxDepth - d : d) * (w + 88), y: 48 + (start + (widths.get(id)! - 1) / 2) * (h + 40) });
    let next = start;
    for (const child of adj.get(id)!) { starts.set(child, next); next += widths.get(child)!; }
  }
  return geometry(group, edges, coords, direction);
}

export function sugiyamaLayout(group: Group, edges: InputEdge[], direction: Direction): ElkNode {
  const ids = group.node_ids, size = ids.length, index = new Map(ids.map((id, i) => [id, i]));
  const adj: number[][] = Array.from({ length: size }, () => []);
  for (const e of edges) adj[index.get(e.source)!].push(index.get(e.target)!);
  // Iterative DFS reverses only cycle-closing edges; no recursion limit on giant graphs.
  const color = new Uint8Array(size), rank = new Int32Array(size), reversed = new Set<string>();
  for (let root = 0; root < size; root++) {
    if (color[root]) continue;
    const stack = [{ n: root, i: 0 }]; color[root] = 1;
    while (stack.length) {
      const top = stack[stack.length - 1];
      if (top.i === adj[top.n].length) { color[top.n] = 2; stack.pop(); continue; }
      const target = adj[top.n][top.i++];
      if (color[target] === 1) reversed.add(`${top.n}:${target}`);
      else if (!color[target]) { color[target] = 1; stack.push({ n: target, i: 0 }); }
    }
  }
  const incoming: number[][] = Array.from({ length: size }, () => []), outgoing: number[][] = Array.from({ length: size }, () => []);
  const degree = new Int32Array(size);
  for (const e of edges) {
    let a = index.get(e.source)!, b = index.get(e.target)!;
    if (a === b) continue;
    if (reversed.has(`${a}:${b}`)) [a, b] = [b, a];
    outgoing[a].push(b); incoming[b].push(a); degree[b]++;
  }
  const queue = ids.map((_, i) => i).filter(i => degree[i] === 0);
  for (let i = 0; i < queue.length; i++) for (const b of outgoing[queue[i]]) {
    rank[b] = Math.max(rank[b], rank[queue[i]] + 1);
    if (--degree[b] === 0) queue.push(b);
  }
  // Put slack ancestors immediately before their nearest child. Reverse
  // topological order guarantees every forward edge still increases rank.
  for (let i = queue.length - 1; i >= 0; i--) {
    const n = queue[i];
    if (outgoing[n].length) rank[n] = Math.min(...outgoing[n].map(child => rank[child])) - 1;
  }
  const layers: number[][] = [];
  for (let i = 0; i < size; i++) (layers[rank[i]] ??= []).push(i);
  const order = new Float64Array(size);
  layers.forEach(layer => layer.forEach((n, i) => { order[n] = i; }));
  for (let sweep = 0; sweep < 3; sweep++) for (const down of [true, false]) {
    for (let j = 0; j < layers.length; j++) {
      const layer = layers[down ? j : layers.length - 1 - j];
      const scores = new Map(layer.map(n => { const neighbors = (down ? incoming : outgoing)[n]; return [n, neighbors.length ? neighbors.reduce((s, x) => s + order[x], 0) / neighbors.length : order[n]]; }));
      layer.sort((a, b) => scores.get(a)! - scores.get(b)! || a - b);
      layer.forEach((n, i) => { order[n] = i; });
    }
  }
  const horizontal = direction === 'RIGHT', w = horizontal ? CARD.width : CARD.height, h = horizontal ? CARD.height : CARD.width;
  const maxPerCol = size > 100 ? Math.max(16, Math.ceil(Math.sqrt(size * 0.65))) : size;
  const max = Math.min(maxPerCol, Math.max(...layers.map(l => l.length))), coordinates = new Map<string, Point>();
  let column = 0;
  layers.forEach(layer => {
    const columns = Math.ceil(layer.length / maxPerCol), rows = Math.ceil(layer.length / columns);
    layer.forEach((n, i) => {
      const sub = Math.floor(i / rows), row = i % rows;
      const offset = size > 100 ? (max - rows) / 2 : Math.floor((max - rows) / 2);
      coordinates.set(ids[n], { x: 48 + (column + sub) * (w + 88), y: 48 + (row + offset) * (h + 40) + (sub % 2) * 20 });
    });
    column += columns;
  });
  if (size > 100 && max > 1) {
    // Wrapping bounds column populations; normalize row spacing as well so
    // many short ranks cannot turn the atlas into a horizontal needle.
    const points = [...coordinates.values()], width = column * (w + 88) - 88;
    const minY = Math.min(...points.map(p => p.y)), span = Math.max(...points.map(p => p.y)) - minY;
    const spacing = Math.max(1, (width / 1.9 - h) / Math.max(1, span));
    const columnSpacing = Math.max(1, ((span + h) * 1.9 - w) / Math.max(1, width - w));
    for (const p of points) { p.y = 48 + (p.y - minY) * spacing; p.x = 48 + (p.x - 48) * columnSpacing; }
  }
  return geometry(group, edges, coordinates, direction, true, size > 100);
}
