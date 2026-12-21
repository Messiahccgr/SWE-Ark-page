import { bezierPath, bezierPoints, routeCenter, routePath, sharedRoute, type LayoutResult, type Point } from '../diagram.ts';
import type { GraphData, GraphEdge } from '../types.ts';
import { bounds, type Rect } from './spatial.ts';

export interface DrawEdge extends GraphEdge {
  points: Point[];
  path: string;
  center: Point;
  box: Rect;
  color: string;
  dashed: string | undefined;
  directed: boolean;
  straight: boolean;
}

class RenderEdge implements DrawEdge {
  private sampled?: Point[];
  private extent?: Rect;
  private midpoint?: Point;
  private svg?: string;
  private edge: GraphEdge;
  private a: Point;
  private b: Point;
  private route: Point[] | undefined;
  private direction: 'RIGHT' | 'DOWN';
  constructor(edge: GraphEdge, a: Point, b: Point, route: Point[] | undefined, direction: 'RIGHT' | 'DOWN', preparedPath?: string) {
    this.edge = edge;
    this.a = a;
    this.b = b;
    this.route = route;
    this.direction = direction;
    this.svg = preparedPath;
  }
  get id() { return this.edge.id; }
  get source() { return this.edge.source; }
  get target() { return this.edge.target; }
  get kind() { return this.edge.kind; }
  get relation() { return this.edge.relation; }
  get scenarios() { return this.edge.scenarios; }
  get scopes() { return this.edge.scopes; }
  get graph_ids() { return this.edge.graph_ids; }
  get shared_prs() { return this.edge.shared_prs; }
  get weight() { return this.edge.weight; }
  get cross_repo() { return this.edge.cross_repo; }
  get cross_branch() { return this.edge.cross_branch; }
  get source_repo() { return this.edge.source_repo; }
  get target_repo() { return this.edge.target_repo; }
  get source_branch() { return this.edge.source_branch; }
  get target_branch() { return this.edge.target_branch; }
  get confirmation() { return this.edge.confirmation; }
  get applicability() { return this.edge.applicability; }
  get adaptation_level() { return this.edge.adaptation_level; }
  get rule_id() { return this.edge.rule_id; }
  get directed() { return this.kind !== 'shared'; }
  get color() {
    if (this.cross_repo) return '#9F1239';
    if (this.cross_branch) return '#0F766E';
    return this.kind === 'dev' ? '#525866' : this.kind === 'shared' ? '#64748B' : '#6B7280';
  }
  get dashed() {
    if (this.kind === 'annotation') return '5 4';
    if (this.kind === 'context') return '2 4';
    if (this.cross_repo) return '7 4';
    return undefined;
  }
  get straight() { return this.kind === 'shared' && (!this.route || this.route.length === 2); }
  get points() { return this.sampled ??= this.route || (this.kind === 'shared' ? sharedRoute(this.a, this.b) : bezierPoints(this.a, this.b, this.direction)); }
  get box() { return this.extent ??= bounds(this.points); }
  get center() {
    return this.midpoint ??= this.points.length === 2 ? { x: (this.points[0].x + this.points[1].x) / 2, y: (this.points[0].y + this.points[1].y) / 2 } : routeCenter(this.points);
  }
  get path() { return this.svg ??= (this.route || this.kind === 'shared' ? routePath(this.points) : bezierPath(this.a, this.b, this.direction)[0]); }
}

export function* iterateEdgeGeometry(data: GraphData, layout: LayoutResult, direction: 'RIGHT' | 'DOWN'): Generator<RenderEdge> {
  for (const e of data.edges) {
    const a = layout.positions[e.source], b = layout.positions[e.target];
    if (a && b) yield new RenderEdge(e, a, b, layout.routes[e.id], direction, layout.paths?.[e.id]?.path);
  }
}
export function edgeGeometry(data: GraphData, layout: LayoutResult, direction: 'RIGHT' | 'DOWN') {
  return [...iterateEdgeGeometry(data, layout, direction)];
}
