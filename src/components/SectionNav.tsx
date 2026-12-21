import { ArrowDown } from 'lucide-react';
import type { Lang } from '../i18n';

export default function SectionNav({ lang, links }: { lang: Lang; links: [string, string][] }) {
  return (
    <nav className="section-nav" aria-label={lang === 'en' ? 'On this page' : '页内导航'}>
      {links.map(([id, label]) => (
        <button key={id} aria-controls={id} onClick={() => {
          const target = document.getElementById(id);
          if (!target) return;
          target.tabIndex = -1;
          target.focus({ preventScroll: true });
          target.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
        }}>
          {label} <ArrowDown size={13} />
        </button>
      ))}
    </nav>
  );
}
