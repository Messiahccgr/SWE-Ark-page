import { useEffect, useRef, useState } from 'react';
import { Search, X, FolderGit2, GitPullRequest, Network, Globe, LayoutDashboard, SlidersHorizontal, Languages } from 'lucide-react';
import { searchAtlas, type Results } from '../atlas-data';
import { displayTitle, scenarioScope, type GraphNode, type Index } from '../types.ts';
import { SCOPE_TEXT, UI, scenarioName, type Lang } from '../i18n.ts';

export default function CommandPalette({
  index,
  lang,
  localNodes,
  onRepo,
  onScene,
  onPR,
  onOverview,
  onCrossRepoHub,
  onClose,
  onTheme,
  onToggleLang,
  onFocus,
}: {
  index: Index;
  lang: Lang;
  localNodes: GraphNode[];
  onRepo: (repo: string) => void;
  onScene: (id: string, repo?: string) => void;
  onPR: (id: string, repo: string) => void;
  onOverview: () => void;
  onCrossRepoHub: () => void;
  onClose: () => void;
  onTheme: () => void;
  onToggleLang: () => void;
  onFocus?: () => void;
}) {
  const t = UI[lang];
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Results>({ repos: index.repositories, prs: [], graphs: [] });
  const [active, setActive] = useState(0);
  const [error, setError] = useState('');

  const fuzzy = (text: string, q: string) => {
    let i = 0;
    const value = text.toLowerCase();
    for (const char of q.toLowerCase().replace(/\s/g, '')) {
      i = value.indexOf(char, i);
      if (i < 0) return false;
      i++;
    }
    return true;
  };

  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    dialog.current?.querySelector('input')?.focus();
    return () => previous?.focus();
  }, []);

  useEffect(() => {
    let cancelled = false;
    setActive(0);
    setError('');
    const q = query.trim().toLowerCase();
    const localRepos = index.repositories.filter(r => fuzzy(r.repo, q));
    const localPrs = q
      ? localNodes
          .filter(n => n.kind === 'pr' && `${n.id} ${n.title}`.toLowerCase().includes(q))
          .slice(0, 8)
          .map(n => ({ node_id: n.id, repo: n.repo, pr: n.pr!, title: n.title, graph_ids: n.graph_ids }))
      : [];
    const localGraphs = q
      ? [...(index.cross_repo_graphs || []), ...(index.graphs || [])]
          .filter(g => `${g.id} ${g.scenario} ${g.repos.join(' ')}`.toLowerCase().includes(q))
          .slice(0, 8)
      : [];
    const local: Results = { repos: localRepos, prs: localPrs, graphs: localGraphs };
    setResults(local);
    const timer = setTimeout(() => {
      if (!q) return;
      searchAtlas(query)
        .then(value => {
          if (!cancelled) {
            setResults({
              ...value,
              repos: [...new Map([...local.repos, ...value.repos].map(r => [r.repo, r])).values()],
            });
          }
        })
        .catch(e => { if (!cancelled) setError(String(e)); });
    }, 150);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [query, index, localNodes]);

  type GroupKey = 'repo' | 'pr' | 'graph' | 'nav';
  const items: {
    group: GroupKey;
    key: string;
    label: string;
    badge?: string;
    meta: string;
    icon: typeof FolderGit2;
    run: () => void;
  }[] = [
    ...results.repos.slice(0, 12).map(r => {
      const sc = r.scope_counts;
      const scopeHint = sc
        ? `${SCOPE_TEXT.same_branch[lang].short} ${sc.same_branch} · ${SCOPE_TEXT.cross_branch[lang].short} ${sc.cross_branch} · ${SCOPE_TEXT.cross_repo[lang].short} ${sc.cross_repo}`
        : `${r.n_prs} PR`;
      return {
        group: 'repo' as const,
        key: r.repo,
        label: r.repo,
        badge: r.cached ? t.cachedTag : undefined,
        meta: `${r.n_graphs} ${t.graphsUnit} · ${scopeHint}`,
        icon: FolderGit2,
        run: () => onRepo(r.repo),
      };
    }),
    ...results.prs.slice(0, 8).map(p => ({
      group: 'pr' as const,
      key: p.node_id,
      label: `#${p.pr} ${displayTitle(p.title)}`,
      meta: p.repo,
      icon: GitPullRequest,
      run: () => {
        const host = index.repositories.some(r => r.repo === p.repo) ? p.repo : index.repositories[0]?.repo || '';
        onPR(p.node_id, host);
      },
    })),
    ...results.graphs.slice(0, 8).map(g => {
      const sc = g.scope || scenarioScope(g.scenario);
      return {
        group: 'graph' as const,
        key: g.id,
        label: `${g.scenario} · ${scenarioName(g.scenario, lang, index.scenario_names)} · ${g.n_prs} PR`,
        badge: SCOPE_TEXT[sc][lang].short,
        meta: `${g.repos.join(' ↔ ')} · ${g.id}`,
        icon: Network,
        run: () => onScene(g.id, g.repos[0]),
      };
    }),
    ...(!query
      ? [
          { group: 'nav' as const, key: 'overview', label: t.cmdOverview, meta: t.cmdOverviewMeta, icon: LayoutDashboard, run: onOverview },
          { group: 'nav' as const, key: 'cross-repo', label: t.cmdCrossRepo, meta: t.cmdCrossRepoMeta(index.n_cross_repo_units || index.cross_repo_units?.length || 0), icon: Globe, run: onCrossRepoHub },
          { group: 'nav' as const, key: 'lang', label: t.cmdLang, meta: t.cmdLangMeta, icon: Languages, run: onToggleLang },
          { group: 'nav' as const, key: 'theme', label: t.cmdTheme, meta: t.cmdThemeMeta, icon: SlidersHorizontal, run: onTheme },
          ...(onFocus ? [
            { group: 'nav' as const, key: 'focus', label: t.cmdFocus, meta: t.cmdFocusMeta, icon: SlidersHorizontal, run: onFocus },
            { group: 'nav' as const, key: 'export', label: t.cmdExport, meta: t.cmdExportMeta, icon: SlidersHorizontal, run: () => window.dispatchEvent(new Event('atlas-export')) },
          ] : []),
        ]
      : []),
  ];

  useEffect(() => { setActive(n => Math.max(0, Math.min(n, items.length - 1))); }, [items.length]);
  useEffect(() => { document.getElementById(`command-${active}`)?.scrollIntoView({ block: 'nearest' }); }, [active]);
  const choose = (i: number) => { items[i]?.run(); onClose(); };

  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        className="command-palette"
        role="dialog"
        aria-modal="true"
        aria-label="Command Palette"
        ref={dialog}
        onKeyDown={e => {
          if (e.key === 'Escape') onClose();
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive(n => Math.max(0, Math.min(items.length - 1, n + 1))); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive(n => Math.max(0, Math.min(items.length - 1, n - 1))); }
          if (e.key === 'Enter' && e.target instanceof HTMLInputElement) { e.preventDefault(); choose(active); }
          if (e.key === 'Tab') {
            const elements = [...dialog.current!.querySelectorAll<HTMLElement>('button,input')];
            const i = elements.indexOf(document.activeElement as HTMLElement);
            e.preventDefault();
            elements[(i + (e.shiftKey ? -1 : 1) + elements.length) % elements.length]?.focus();
          }
        }}
      >
        <div className="command-input">
          <Search size={17} />
          <input
            aria-label="Search repositories, PRs, or graphs"
            placeholder={t.cmdPlaceholder}
            value={query}
            onChange={e => setQuery(e.target.value)}
            role="combobox"
            aria-expanded="true"
            aria-controls="command-results"
            aria-activedescendant={items[active] ? `command-${active}` : undefined}
          />
          <button aria-label="Close" onClick={onClose}><X size={16} /></button>
        </div>
        <div role="listbox" id="command-results">
          {(['repo', 'pr', 'graph', 'nav'] as const).map(group => {
            const members = items.map((item, i) => ({ item, i })).filter(({ item }) => item.group === group);
            return members.length > 0 && (
              <div role="group" aria-labelledby={`command-group-${group}`} key={group}>
                <h3 className="command-group-heading" id={`command-group-${group}`}>{t.cmdGroups[group]}</h3>
                {members.map(({ item, i }) => {
                  const Icon = item.icon;
                  return (
                    <button role="option" aria-selected={i === active} id={`command-${i}`} key={item.key} onClick={() => choose(i)}>
                      <Icon size={14} aria-hidden="true" />
                      <span>
                        <strong>
                          {item.label}
                          {item.badge && <em className="cmd-badge">{item.badge}</em>}
                        </strong>
                        <small>{item.meta}</small>
                      </span>
                    </button>
                  );
                })}
              </div>
            );
          })}
          {!items.length && <p className="empty-state">{t.cmdEmpty}</p>}
          {error && <p role="alert" className="error-text">{error}</p>}
        </div>
        <footer>{t.cmdFooter} <span>{t.cmdEsc}</span></footer>
      </div>
    </div>
  );
}
