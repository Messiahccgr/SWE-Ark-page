import type { ELK, ElkNode } from 'elkjs/lib/elk.bundled.js';
import { CARD, type Point, type Frame, type LayoutResult } from './diagram.ts';
import { associationLayout } from './association-layout.ts';
import { routeExtras } from './layout/route-extra.ts';

import { analyticalLayout, sugiyamaLayout, type InputEdge, type Group } from './layout/fast.ts';
let elkPromise: Promise<ELK> | null = null;
async function getElk(): Promise<ELK> {
  return elkPromise ??= (async () => {
    const g = globalThis as { onmessage?: unknown };
    const prevOnMessage = g.onmessage;
    const mod = await import('elkjs/lib/elk.bundled.js');
    // elk.bundled.js registers a global self.onmessage worker dispatcher on load; restore ours.
    if (g.onmessage !== prevOnMessage) g.onmessage = prevOnMessage ?? null;
    const Ctor = (mod as any).default?.default || (mod as any).default || mod;
    return new Ctor() as ELK;
  })().catch(error => { elkPromise = null; throw error; });
}
interface Block { id: string; index: number; graph: ElkNode; width: number; height: number; count: number }

// Independently laid-out components form a balanced atlas. No synthetic edges.
export function pack(blocks: Block[], ratio: number): Frame[] {
  const gap = 80, ordered = [...blocks].sort((a, b) => b.height - a.height || b.width - a.width || a.index - b.index);
  const maxWidth = Math.max(...blocks.map(b => b.width));
  const area = blocks.reduce((total, b) => total + (b.width + gap) * (b.height + gap), 0);
  let best: Frame[] = [], bestScore = Infinity;
  for (const factor of [0.7, 0.9, 1.1, 1.35, 1.7, 2.1]) {
    const limit = Math.max(maxWidth, Math.sqrt(area * ratio) * factor);
    let skyline = [{ x: 0, width: limit + gap, y: 0 }];
    const placed: Frame[] = [];
    for (const b of ordered) {
      const width = b.width + gap, height = b.height + gap;
      let x = 0, y = Infinity;
      for (let i = 0; i < skyline.length; i++) {
        const candidate = skyline[i].x;
        if (candidate + b.width > limit + 0.01) continue;
        let top = 0, remaining = width;
        for (let j = i; remaining > 0 && j < skyline.length; j++) { top = Math.max(top, skyline[j].y); remaining -= skyline[j].width; }
        if (top < y) { x = candidate; y = top; }
      }
      placed.push({ id: b.id, x, y, width: b.width, height: b.height, count: b.count, index: b.index });
      const next = [{ x, width, y: y + height }];
      for (const segment of skyline) {
        if (segment.x + segment.width <= x || segment.x >= x + width) next.push(segment);
        else {
          if (segment.x < x) next.push({ ...segment, width: x - segment.x });
          if (segment.x + segment.width > x + width) next.push({ ...segment, x: x + width, width: segment.x + segment.width - x - width });
        }
      }
      next.sort((a,b) => a.x - b.x); skyline = [];
      for (const segment of next) { const last = skyline[skyline.length - 1]; if (last && last.y === segment.y) last.width += segment.width; else skyline.push({ ...segment }); }
    }
    const width = Math.max(...placed.map(p => p.x + p.width)), height = Math.max(...placed.map(p => p.y + p.height));
    const score = Math.max(width / ratio, height);
    if (score < bestScore) { best = placed; bestScore = score; }
  }
  return best;
}

// Repeated small motifs share exact ELK geometry after identity-free canonicalization.
// This keeps precision routing while avoiding dozens of identical solves in large repos.
const motifs = new Map<string, ElkNode>();
async function preciseLayout(group: Group, edges: InputEdge[], direction: 'RIGHT' | 'DOWN'): Promise<ElkNode> {
  const incoming = new Map(group.node_ids.map(id => [id, 0])), outgoing = new Map(group.node_ids.map(id => [id, 0]));
  for (const e of edges) { incoming.set(e.target, incoming.get(e.target)! + 1); outgoing.set(e.source, outgoing.get(e.source)! + 1); }
  const ids = [...group.node_ids].sort((a,b) => incoming.get(a)! - incoming.get(b)! || outgoing.get(b)! - outgoing.get(a)! || a.localeCompare(b));
  const numbers = new Map(ids.map((id,i) => [id, i]));
  const orderedEdges = [...edges].sort((a,b) => numbers.get(a.source)! - numbers.get(b.source)! || numbers.get(a.target)! - numbers.get(b.target)! || a.id.localeCompare(b.id));
  const canonicalIds = ids.map((_, i) => `n${i}`), canonicalEdges = orderedEdges.map((e,i) => ({ id: `e${i}`, source: `n${numbers.get(e.source)}`, target: `n${numbers.get(e.target)}` }));
  const key = JSON.stringify([direction, ids.length, canonicalEdges.map(e => [e.source,e.target])]);
  let saved = motifs.get(key);
  if (!saved) {
    const elk = await getElk();
    saved = await elk.layout({
        id: 'motif',
        layoutOptions: {
          'elk.algorithm': 'layered', 'elk.direction': direction, 'elk.edgeRouting': 'ORTHOGONAL',
          'elk.padding': '[top=20,left=20,bottom=20,right=20]',
          'elk.spacing.nodeNode': '46', 'elk.layered.spacing.nodeNodeBetweenLayers': '136',
          'elk.layered.spacing.edgeNodeBetweenLayers': '18', 'elk.spacing.edgeEdge': '12',
          'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
          'elk.layered.crossingMinimization.strategy': 'LAYER_SWEEP',
          'elk.layered.nodePlacement.strategy': 'BRANDES_KOEPF',
          'elk.layered.nodePlacement.bk.fixedAlignment': 'BALANCED',
          'elk.separateConnectedComponents': 'true', 'elk.spacing.componentComponent': '60',
          'elk.randomSeed': '42',
        },
        children: canonicalIds.map(nid => ({
          id: nid, ...CARD, layoutOptions: { 'elk.portConstraints': 'FIXED_POS' },
          ports: direction === 'DOWN' ? [
            { id: nid + ':in', x: CARD.width / 2, y: 0, width: 0, height: 0 },
            { id: nid + ':out', x: CARD.width / 2, y: CARD.height, width: 0, height: 0 },
          ] : [
            { id: nid + ':in', x: 0, y: CARD.height / 2, width: 0, height: 0 },
            { id: nid + ':out', x: CARD.width, y: CARD.height / 2, width: 0, height: 0 },
          ],
        })),
        edges: canonicalEdges.map(e => ({ id: e.id, sources: [e.source + ':out'], targets: [e.target + ':in'] })),
      });
    motifs.set(key, saved);
    if (motifs.size > 128) motifs.delete(motifs.keys().next().value!);
  }
  return { ...saved, id: group.id, children: saved.children?.map(n => ({ ...n, id: ids[Number(n.id.slice(1))] })),
    edges: saved.edges?.map(e => ({ ...e, id: orderedEdges[Number(e.id.slice(1))].id })) };
}

export interface LayoutInput {
  nodes: { id: string }[]; edges: InputEdge[]; direction: 'RIGHT' | 'DOWN';
  relationMode: boolean; components: Group[]; aspectRatio: number;
}
export async function computeLayout({ nodes, edges, direction, relationMode, components, aspectRatio }: LayoutInput) {
    if (!nodes.length) return { positions: {}, routes: {}, frames: [] } as LayoutResult;
    const started = performance.now();
    let chains = 0, associations = 0, fast = 0, precise = 0;
    const groups = components.length ? components : [{ id: 'root', node_ids: nodes.map(n => n.id) }];
    const blocks: Block[] = [];
    const smoothNodes = new Set<string>();
    const membership = new Map(groups.flatMap(g => g.node_ids.map(id => [id, g.id] as const)));
    const groupedEdges = new Map(groups.map(g => [g.id, [] as InputEdge[]]));
    for (const e of edges) {
      const group = membership.get(e.source);
      if (group && group === membership.get(e.target) && (relationMode || e.kind === 'dev')) groupedEdges.get(group)!.push(e);
    }
    for (const [index, group] of groups.entries()) {
      // Annotation/context links do not invent development ranks.
      const layoutEdges = groupedEdges.get(group.id)!;
      const chain = analyticalLayout(group, layoutEdges, direction);
      if (chain) chains++;
      const association = !chain && relationMode;
      // A repository atlas has a total work budget as well as per-component limits.
      // Keep precision on its largest small components; isolated scene views always use ELK.
      const precisionBudget = nodes.length > 2000 && groups.length > 1 ? 8 : Infinity;
      const large = !chain && !association && (group.node_ids.length > 100 || layoutEdges.length > 220 || precise >= precisionBudget);
      if (!chain && !association && !large) precise++;
      if (association) associations++;
      if (large) fast++;
      if (large && group.node_ids.length > 100) for (const id of group.node_ids) smoothNodes.add(id);
      const graph: ElkNode = chain || (association ? associationLayout(group.id, group.node_ids, layoutEdges, direction) : large ? sugiyamaLayout(group, layoutEdges, direction) : await preciseLayout(group, layoutEdges, direction));
      const framed = groups.length > 1;
      blocks.push({ id: group.id, index, graph, width: graph.width! + (framed ? 48 : 0), height: graph.height! + (framed ? 84 : 0), count: group.node_ids.length });
    }
    const routed = performance.now();
    const frames = pack(blocks, Math.max(0.7, Math.min(2.5, aspectRatio || 1.6)));
    const packed = performance.now();
    const result: LayoutResult = { positions: {}, routes: {}, frames: groups.length > 1 ? frames : [] };
    const placement = new Map(frames.map(f => [f.id, f]));
    for (const block of blocks) {
      const frame = placement.get(block.id)!;
      const dx = frame.x + (groups.length > 1 ? 24 : 0), dy = frame.y + (groups.length > 1 ? 60 : 0);
      for (const node of block.graph.children || []) result.positions[node.id] = { x: dx + (node.x || 0), y: dy + (node.y || 0) };
      for (const edge of block.graph.edges || []) {
        const section = edge.sections?.[0];
        if (section) result.routes[edge.id] = [section.startPoint, ...section.bendPoints || [], section.endPoint].map((p: Point) => ({ x: dx + p.x, y: dy + p.y }));
      }
    }
    // Giant Sugiyama components use cubic flow, including their annotations.
    // Keep exact orthogonal routing for analytical and precision components.
    routeExtras(smoothNodes.size ? edges.filter(e => !smoothNodes.has(e.source) || !smoothNodes.has(e.target)) : edges, result, groups);
    return { ...result, timings: { layout_ms: routed - started, pack_ms: packed - routed, routes_ms: performance.now() - packed, chains, associations, fast, layered: groups.length - chains - associations - fast } };
}
