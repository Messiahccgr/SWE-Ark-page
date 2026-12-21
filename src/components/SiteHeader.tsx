import { useEffect, useRef, useState } from 'react';
import { Menu, Moon, Sun, X } from 'lucide-react';
import { UI, type Lang } from '../i18n';
import { hrefFor, sections, standalone, type AtlasRoute, type Route, type Section } from '../navigation';
import { projectText } from '../project/copy';

type Props = {
  product: Route['product'];
  active: Section;
  atlas: AtlasRoute;
  lang: Lang;
  theme: 'light' | 'dark';
  onLang: (lang: Lang) => void;
  onTheme: () => void;
  navigate: (route: Route) => void;
};

export default function SiteHeader({ product, active, atlas, lang, theme, onLang, onTheme, navigate }: Props) {
  const t = projectText[lang];
  const ui = UI[lang];
  const [menu, setMenu] = useState(false);
  const header = useRef<HTMLElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!menu) return;
    const outside = (e: Event) => { if (!header.current?.contains(e.target as Node)) setMenu(false); };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setMenu(false); trigger.current?.focus(); }
    };
    const close = () => setMenu(false);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('hashchange', close);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('hashchange', close);
    };
  }, [menu]);

  const go = (route: Route) => {
    setMenu(false);
    navigate(route);
  };

  return (
    <header className="app-header" ref={header}>
      <a className="skip-link" href="#content" onClick={e => {
        e.preventDefault();
        document.getElementById('content')?.focus({ preventScroll: true });
      }}>{t.skip}</a>
      <div className="header-inner">
        <button className="brand" onClick={() => go({ product: 'project' })} aria-label="SWE-Ark">
          <img src="./favicon.svg" alt="" width="37" height="32" />
          SWE-Ark
        </button>
        <button className="menu-toggle icon-button" aria-controls="site-nav" aria-expanded={menu}
          aria-label={menu ? t.close : t.menu} onClick={() => setMenu(!menu)} ref={trigger}>
          {menu ? <X /> : <Menu />}
        </button>
        <nav id="site-nav" className={'site-nav' + (menu ? ' is-open' : '')} aria-label={t.nav}>
          {sections.map(section => {
            const route = { product: 'project', section } as const;
            return (
              <a key={section} href={hrefFor(route, lang)}
                aria-current={product === 'project' && active === section ? 'location' : undefined}
                onClick={e => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  go(route);
                }}>
                {t[section]}
              </a>
            );
          })}
          <span className="header-divider" aria-hidden="true" />
          {!standalone && <button aria-pressed={product === 'atlas'} onClick={() => go(product === 'atlas' ? { product, mode: 'overview' } : atlas)}>{ui.productAtlas}</button>}
          <button aria-pressed={product === 'rectify'} onClick={() => go({ product: 'rectify' })}>{ui.productRectify}</button>
        </nav>
        <div className="site-tools">
          <div className="lang-switch" role="group" aria-label="Language">
            <button lang="en" aria-pressed={lang === 'en'} onClick={() => onLang('en')}>EN</button>
            <button lang="zh-CN" aria-pressed={lang === 'zh'} onClick={() => onLang('zh')}>中文</button>
          </div>
          <button className="icon-button" aria-label={ui.themeToggle} title={ui.themeToggle} onClick={onTheme}>
            {theme === 'light' ? <Moon /> : <Sun />}
          </button>
        </div>
      </div>
    </header>
  );
}
