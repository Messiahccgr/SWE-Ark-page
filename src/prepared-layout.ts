import type { GraphData } from './types';
import type { LayoutResult } from './diagram';

// A filtered view keeps the original geometry. No graph solver runs when users
// change direction, choose a component, or inspect a PR's neighbourhood.
export function preparedLayout(data: GraphData, direction: 'RIGHT' | 'DOWN', external?: LayoutResult): LayoutResult | undefined {
  if (!data.prepared && !external) return undefined;
  const layout = external || data.prepared?.[direction];
  if (!layout || data.nodes.some(n => !layout.positions[n.id]) || data.edges.some(e => !layout.paths?.[e.id])) {
    throw new Error('预计算文件不完整，请重新生成展示数据');
  }
  if (data.nodes.length === Object.keys(layout.positions).length && data.edges.length === Object.keys(layout.paths || {}).length) return layout;
  return {
    positions: Object.fromEntries(data.nodes.map(n => [n.id, layout.positions[n.id]])),
    routes: Object.fromEntries(data.edges.filter(e => layout.routes[e.id]).map(e => [e.id, layout.routes[e.id]])),
    paths: Object.fromEntries(data.edges.map(e => [e.id, layout.paths![e.id]])),
    // Partial components can split or interleave. Keeping the original boxes
    // would falsely label hidden nodes as visible components.
    frames: [],
  };
}
