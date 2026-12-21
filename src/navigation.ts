import type { Lang } from './i18n';
import { SCOPE_ORDER, type Mode, type ScopeKey } from './types';

export const sections = ['project', 'data', 'verification'] as const;
export type Section = typeof sections[number];
export type AtlasRoute = { product: 'atlas'; mode: Mode; repo?: string; graph?: string; scopeFilter?: ScopeKey | 'all' };
export type Route = AtlasRoute | { product: 'project'; section?: Section } | { product: 'rectify'; bench?: string };
export const standalone = import.meta.env.MODE === 'project';

const modes: Mode[] = ['overview', ...SCOPE_ORDER, 'repository', 'scene', 'relations'];

export function readRoute(): Route {
  if (typeof window === 'undefined') return { product: 'project', section: 'project' };
  const hash = new URLSearchParams(location.hash.slice(1));
  const view = hash.get('view') as Mode | 'project' | null;
  if (hash.get('app') === 'rectify') return { product: 'rectify', bench: hash.get('bench') || '' };
  const graph = hash.get('graph') || '';
  const repo = hash.get('repo') || '';
  if (standalone || view === 'project' || (!view && !graph && !repo && hash.get('app') !== 'atlas')) {
    const section = hash.get('section') as Section;
    return { product: 'project', section: sections.includes(section) ? section : 'project' };
  }
  const mode = view && modes.includes(view) ? view : graph ? 'scene' : repo ? 'repository' : 'overview';
  const scope = hash.get('scope') as ScopeKey;
  return { product: 'atlas', mode, repo, graph, scopeFilter: SCOPE_ORDER.includes(scope) ? scope : 'all' };
}

export function readLang(): Lang {
  if (typeof window === 'undefined') return 'en';
  const param = new URLSearchParams(location.hash.slice(1)).get('lang');
  if (param === 'zh' || param === 'en') return param;
  try { if (localStorage.getItem('trinity-atlas-lang') === 'zh') return 'zh'; } catch { /* private browsing */ }
  return 'en';
}

export function hrefFor(route: Route, lang: Lang) {
  const hash = new URLSearchParams();
  if (route.product === 'rectify') {
    hash.set('app', 'rectify');
    if (route.bench) hash.set('bench', route.bench);
  } else if (route.product === 'project') {
    hash.set('view', 'project');
    if (route.section && route.section !== 'project') hash.set('section', route.section);
  } else {
    hash.set('view', route.mode);
    if (['scene', 'repository', 'relations'].includes(route.mode)) {
      if (route.repo) hash.set('repo', route.repo);
      if (route.mode === 'scene' && route.graph) hash.set('graph', route.graph);
      if (route.scopeFilter && route.scopeFilter !== 'all') hash.set('scope', route.scopeFilter);
    }
  }
  hash.set('lang', lang);
  return '#' + hash;
}

// Resolving the repository for a graph URL, changing filters and switching
// language should refine the current entry without adding extra Back steps.
export function sameDestination(a: Route, b: Route) {
  if (a.product === 'atlas' && b.product === 'atlas') {
    return a.mode === b.mode && (a.mode === 'scene'
      ? !a.graph || a.graph === b.graph
      : !a.repo || a.repo === b.repo);
  }
  if (a.product === 'rectify' && b.product === 'rectify') return (a.bench || '') === (b.bench || '');
  if (a.product === 'project' && b.product === 'project') return (a.section || 'project') === (b.section || 'project');
  return false;
}

export function scrollToSection(section: Section, animate = true) {
  const root = document.getElementById('project');
  if (!root) return;
  const behavior = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'instant';
  if (section === 'project') root.scrollTo({ top: 0, behavior });
  else document.getElementById(section)?.scrollIntoView({ block: 'start', behavior });
}
