export type ScopeKey = 'same_branch' | 'cross_branch' | 'cross_repo';

// One hub per tier previews that tier before drilling into a single graph; `repository`, `scene` and
// `relations` are drill-in destinations reached from a hub, not top-level navigation entries.
export type Mode = 'overview' | ScopeKey | 'repository' | 'scene' | 'relations';
export const HUB_MODES: ScopeKey[] = ['cross_repo', 'cross_branch', 'same_branch'];

export interface ScopeMeta {
  label: string;
  short: string;
  description: string;
  scenarios: string[];
  n_graphs: number;
  n_prs: number;
  n_repos: number;
}

export interface GraphNode {
  id: string;
  kind: string;
  title: string;
  repo: string;
  pr?: number | null;
  branch?: string;
  date?: string | null;
  nature?: string;
  author?: string;
  labels?: string[];
  roles: string[];
  scenarios: string[];
  scopes?: ScopeKey[];
  graph_ids: string[];
  memberships?: Record<string, { role: string; original_id: string }>;
  scenario?: string;
  scope?: ScopeKey;
  topology?: string;
  n_prs?: number;
  n_nodes?: number;
  repos?: string[];
  branches?: string[];
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  kind: string;
  relation: string;
  scenarios: string[];
  scopes?: ScopeKey[];
  graph_ids: string[];
  shared_prs?: string[];
  weight?: number;
  cross_repo?: boolean;
  cross_branch?: boolean;
  source_repo?: string;
  target_repo?: string;
  source_branch?: string;
  target_branch?: string;
  confirmation?: string;
  applicability?: string;
  adaptation_level?: string;
  rule_id?: string;
}

export interface Component {
  id: string;
  node_ids: string[];
  n_nodes: number;
  n_prs: number;
  scenarios: string[];
  scopes?: ScopeKey[];
  repos?: string[];
  branches?: string[];
  graph_ids: string[];
}

export interface GraphSummary {
  id: string;
  scenario: string;
  scope?: ScopeKey;
  unit?: string;
  topology: string;
  validation_error: string | null;
  repos: string[];
  branches?: string[];
  n_prs: number;
  n_nodes: number;
  n_edges: number;
  path: string;
  detail_path: string;
}

export interface GraphData {
  layout_path?: string;
  id?: string;
  repo?: string;
  scenario?: string;
  scope?: ScopeKey;
  unit?: string;
  topology?: string;
  validation_error?: string | null;
  repos?: string[];
  branches?: string[];
  nodes: GraphNode[];
  edges: GraphEdge[];
  components: Component[];
  graphs?: GraphSummary[];
  prepared?: Record<'RIGHT' | 'DOWN', import('./diagram').LayoutResult>;
}

export interface Repository {
  repo: string;
  n_graphs: number;
  n_prs: number;
  n_nodes: number;
  n_edges: number;
  max_component_nodes: number;
  scenario_counts: Record<string, number>;
  topology_counts: Record<string, number>;
  n_components: number;
  n_shared_prs: number;
  scenarios: string[];
  scopes?: ScopeKey[];
  scope_counts?: Record<ScopeKey, number>;
  n_branches?: number;
  branches?: string[];
  partner_repos?: string[];
  cached?: boolean;
  listing_path?: string;
  cached_path?: string;
  cached_relations_path?: string;
  cached_note?: string;
  path: string;
  relations_path: string;
}

export interface CrossRepoUnit {
  unit: string;
  kind: 'spec' | 'pair';
  label: string;
  repos: string[];
  n_graphs: number;
  n_prs: number;
  scenarios: string[];
  scenario_counts: Record<string, number>;
  graphs: GraphSummary[];
}

export interface Index {
  snapshot: string;
  generated_at: string;
  stage?: 'attributed' | 'draft' | string;
  n_graphs: number;
  n_prs: number;
  n_repos: number;
  n_cross_repo_units?: number;
  scopes?: Record<ScopeKey, ScopeMeta>;
  scenario_scopes?: Record<string, ScopeKey>;
  scenarios: Record<string, number>;
  topologies: Record<string, number>;
  featured: GraphSummary[];
  scenario_names: Record<string, string>;
  cross_repo_units?: CrossRepoUnit[];
  cross_repo_graphs?: GraphSummary[];
  repositories: Repository[];
  graphs?: GraphSummary[];
}

export interface Details {
  id: string;
  nodes: Record<string, Record<string, unknown>>;
  edges: Record<string, Record<string, unknown>[]>;
}

export const SCOPE_ORDER: ScopeKey[] = ['same_branch', 'cross_branch', 'cross_repo'];

// Publication-grade scientific palette (Okabe-Ito / Nature muted discipline):
// Same-branch: Prussian Blue | Cross-branch: Deep Teal | Cross-repo: Crimson Burgundy
export const SCOPE_INFO: Record<ScopeKey, {
  color: string;
  darkColor: string;
  scenarios: string[];
}> = {
  same_branch: {
    color: '#1E40AF',
    darkColor: '#60A5FA',
    scenarios: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D1', 'D2', 'E1', 'E2'],
  },
  cross_branch: {
    color: '#0F766E',
    darkColor: '#2DD4BF',
    scenarios: ['F1', 'F2', 'F3', 'G1', 'G2'],
  },
  cross_repo: {
    color: '#9F1239',
    darkColor: '#FB7185',
    scenarios: ['H1', 'H2', 'J1', 'J2', 'J3'],
  },
};

export const SCENARIO_TO_SCOPE: Record<string, ScopeKey> = Object.fromEntries(
  SCOPE_ORDER.flatMap(scope => SCOPE_INFO[scope].scenarios.map(code => [code, scope]))
) as Record<string, ScopeKey>;

export function scenarioScope(code?: string): ScopeKey {
  if (!code) return 'same_branch';
  return (
    SCENARIO_TO_SCOPE[code] ||
    (code.startsWith('F') || code.startsWith('G')
      ? 'cross_branch'
      : code.startsWith('H') || code.startsWith('J')
        ? 'cross_repo'
        : 'same_branch')
  );
}

// Restrained publication colors grouped strictly by scope tier
export const SCENE_COLORS: Record<string, string> = {
  A1: '#1E40AF', A2: '#1D4ED8',
  B1: '#3730A3', B2: '#312E81',
  C1: '#0369A1', C2: '#0E7490',
  D1: '#6B21A8', D2: '#7E22CE',
  E1: '#B45309', E2: '#C2410C',
  F1: '#0F766E', F2: '#0B776B', F3: '#047857',
  G1: '#115E59', G2: '#15803D',
  H1: '#9F1239', H2: '#BE123C',
  J1: '#881337', J2: '#7F1D1D', J3: '#9A3412',
};

export const sceneColor = (s: string) => SCENE_COLORS[s] || SCOPE_INFO[scenarioScope(s)].color;
// Canvas and exported SVGs need literal RGB values. DOM labels can use the
// same palette with light-dark() so they follow a live theme switch.
const darkTints = new Map<string, string>();
export function darkTint(hex: string) {
  let value = darkTints.get(hex);
  if (!value) {
    value = '#' + [1, 3, 5].map(i => {
      const channel = parseInt(hex.slice(i, i + 2), 16);
      return Math.round(channel * .45 + 255 * .55).toString(16);
    }).join('');
    darkTints.set(hex, value);
  }
  return value;
}

export const sceneInk = (code: string) => {
  const color = sceneColor(code);
  return `light-dark(${color}, ${darkTint(color)})`;
};
export const scopeColor = (scope: ScopeKey, dark = false) => (dark ? SCOPE_INFO[scope].darkColor : SCOPE_INFO[scope].color);

const BRANCH_PALETTE = ['#0F766E', '#B45309', '#1D4ED8', '#9F1239', '#4338CA', '#0369A1', '#7E22CE', '#15803D'];
const REPO_PALETTE = ['#9F1239', '#1E40AF', '#0F766E', '#B45309', '#4338CA', '#0E7490', '#7F1D1D', '#3730A3'];

function hashIndex(value: string, mod: number): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) % mod;
}

export function branchColor(branch: string, dark = false): string {
  if (!branch) return dark ? '#94A3B8' : '#64748B';
  const low = branch.toLowerCase();
  if (low === 'main' || low === 'master' || low === 'trunk' || low === 'develop' || low === 'dev') {
    return dark ? '#CBD5E1' : '#334155';
  }
  const base = BRANCH_PALETTE[hashIndex(low, BRANCH_PALETTE.length)];
  return dark ? darkTint(base) : base;
}

export function repoColor(repo: string, primaryRepo = ''): string {
  if (!repo) return '#64748B';
  if (primaryRepo && repo === primaryRepo) return '#1E40AF';
  return REPO_PALETTE[hashIndex(repo.toLowerCase(), REPO_PALETTE.length)];
}

export function shortRepo(repo: string): string {
  if (!repo) return '';
  const parts = repo.split('/');
  return parts.length === 2 ? parts[1] : repo;
}

// Many PR titles start with a gitmoji (✨, 💥, :bug:). It is decoration rather than content, and it renders
// as a missing-glyph box wherever no emoji font is installed (e.g. headless screenshot hosts). Strip only the
// leading run, and only characters that render as emoji (text symbols such as © or ™ are kept); the raw
// title stays available in the record JSON.
const LEADING_EMOJI = /^(?:\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F|[\p{Emoji_Modifier}\uFE0F\u200D\s]|:[a-z0-9_+-]+:)+/u;
export function displayTitle(title: string): string {
  const cleaned = title.replace(LEADING_EMOJI, '').trim();
  return cleaned || title;
}

export const format = (n: number) => n.toLocaleString('en-US');
