import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import SiteHeader from './components/SiteHeader';
import ProjectPage from './project/ProjectPage';
import { UI, type Lang } from './i18n';
import { projectText } from './project/copy';
import {
  hrefFor, readLang, readRoute, sameDestination, scrollToSection, standalone,
  type AtlasRoute, type Route, type Section,
} from './navigation';

const Atlas = import.meta.env.MODE === 'project' ? null : lazy(() => import('./Atlas'));
const RectifyView = lazy(() => import('./components/RectifyView'));

function Audit({ lang, bench, onBench }: { lang: Lang; bench: string; onBench: (slug: string) => void }) {
  const [error, setError] = useState('');
  const [version, retry] = useState(0);
  return (
    <div className="studio-body">
      <RectifyView key={version} lang={lang} bench={bench} onBench={onBench} onError={setError} />
      {error && <div className="error-banner" role="alert">
        {error}
        <button onClick={() => { setError(''); retry(n => n + 1); }}>{UI[lang].retry}</button>
        <button onClick={() => { setError(''); onBench(''); }}>{UI[lang].productRectify}</button>
      </div>}
    </div>
  );
}

export default function App() {
  const [route, setRoute] = useState(readRoute);
  const [lang, setLang] = useState(readLang);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try { return localStorage.getItem('dev-atlas-theme') === 'dark' ? 'dark' : 'light'; }
    catch { return 'light'; }
  });
  const [active, setActive] = useState<Section>('project');
  const [atlasKey, resetAtlas] = useState(0);
  const lastAtlas = useRef<AtlasRoute>({ product: 'atlas', mode: 'overview' });
  const [projectVisited, markVisited] = useState(route.product === 'project');
  const jump = useRef<Section | undefined>(route.product === 'project' ? route.section : undefined);
  const { product } = route;
  const t = projectText[lang];
  const ui = UI[lang];

  useLayoutEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('trinity-atlas-lang', lang);
      localStorage.setItem('dev-atlas-theme', theme);
    } catch { /* storage may be disabled */ }
  }, [lang, theme]);

  useLayoutEffect(() => {
    const href = hrefFor(route, lang);
    if (href !== location.hash && (location.hash || route.product !== 'project' || (route.section && route.section !== 'project'))) {
      if (sameDestination(readRoute(), route)) history.replaceState(null, '', href);
      else history.pushState(null, '', href);
    }
    if (route.product === 'atlas') lastAtlas.current = route;
    if (route.product === 'project' && jump.current) {
      scrollToSection(jump.current, false);
      jump.current = undefined;
    }
    const label = route.product === 'project' ? t.title
      : route.product === 'rectify' ? [ui.productRectify, route.bench].filter(Boolean).join(' · ')
      : [ui.productAtlas, route.mode === 'overview' ? '' : ui.nav[route.mode], route.repo && ['scene', 'repository', 'relations'].includes(route.mode) ? route.repo : ''].filter(Boolean).join(' · ');
    document.title = 'SWE-Ark · ' + label;
  }, [route, product, lang, t, ui]);

  useEffect(() => {
    const restore = () => {
      const next = readRoute();
      if (next.product === 'project') {
        markVisited(true);
        if (product === 'project' || !projectVisited) jump.current = next.section || 'project';
      }
      if (next.product === 'atlas') resetAtlas(n => n + 1);
      setLang(readLang());
      setRoute(next);
    };
    window.addEventListener('hashchange', restore);
    return () => window.removeEventListener('hashchange', restore);
  }, [product, projectVisited]);

  const navigate = (next: Route) => {
    if (next.product === 'project') {
      markVisited(true);
      if (product === 'project') scrollToSection(next.section || 'project');
      else jump.current = next.section || 'project';
    }
    if (next.product === 'atlas') resetAtlas(n => n + 1);
    setRoute(next);
  };
  const syncAtlas = useCallback((next: AtlasRoute) => setRoute(current => current.product === 'atlas' ? next : current), []);
  const toggleTheme = () => setTheme(v => v === 'light' ? 'dark' : 'light');
  const toggleLang = () => setLang(v => v === 'zh' ? 'en' : 'zh');

  return (
    <div className={'app is-' + product}>
      <SiteHeader {...{ product, active, lang, theme, navigate }} atlas={lastAtlas.current}
        onLang={setLang} onTheme={toggleTheme} />
      <div className="page-content" id="content" tabIndex={-1}>
        {/* Retain the reader's scroll position and scenario selection when returning from a graph. */}
        {projectVisited && (
          <div className="project-container" hidden={product !== 'project'}>
            <ProjectPage lang={lang} onActive={setActive}
              onSection={section => navigate({ product: 'project', section })}
              onAudit={() => navigate({ product: 'rectify' })}
              onBrowse={standalone ? undefined : () => navigate({ product: 'atlas', mode: 'overview' })} />
          </div>
        )}
        <Suspense fallback={<div className="initial-loading" role="status"><LoaderCircle className="spin" /> {ui.loadingTitle}</div>}>
          {route.product === 'atlas' && Atlas && <Atlas key={atlasKey} initial={route} {...{ lang, theme, toggleTheme, toggleLang }} onChange={syncAtlas} />}
          {route.product === 'rectify' && <Audit lang={lang} bench={route.bench || ''} onBench={bench => navigate({ product: 'rectify', bench })} />}
        </Suspense>
      </div>
    </div>
  );
}
