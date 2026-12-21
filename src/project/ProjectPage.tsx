import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight, ArrowUp, ArrowUpRight, BookMarked, Container,
  GitPullRequest, Layers3, Network, ShieldCheck, Split,
} from 'lucide-react';
import { getJson } from '../graph';
import { SCOPE_TEXT, UI, scenarioName, type Lang } from '../i18n';
import { sections, type Section } from '../navigation';
import type { RectifyIndex } from '../rectify';
import { format, SCOPE_INFO, SCOPE_ORDER, type ScopeKey } from '../types';
import ArkIllustration from './ArkIllustration';
import { ACADEMIC_GROUPS, ACADEMIC_SCENARIOS, AUDIT_FALLBACK, SCENARIO_TOPOLOGY } from './case-details';
import { TopologyGlyph } from './MethodFigure';
import { projectText } from './copy';
import snapshot from './snapshot.json';

type Props = {
  lang: Lang;
  onActive: (section: Section) => void;
  onSection: (section: Section) => void;
  onBrowse?: () => void;
  onAudit: () => void;
};

const stats = [
  ['graphs', snapshot.n_graphs, Network],
  ['prs', snapshot.n_prs, GitPullRequest],
  ['repos', snapshot.n_repos, BookMarked],
  ['types', Object.keys(snapshot.scenarios).length, Layers3],
] as const;
const counts: Record<string, number> = snapshot.scenarios;
const date = snapshot.generated_at.slice(0, 10);

function DataSection({ lang }: Pick<Props, 'lang'>) {
  const t = projectText[lang];
  const [scope, setScope] = useState<ScopeKey>('same_branch');
  const ui = UI[lang];
  const tierMax = Math.max(...SCOPE_INFO[scope].scenarios.map(code => counts[code] || 1));

  return (
    <section id="data" className="project-section scenario-index" aria-labelledby="data-title">
      <div className="project-kicker">{t.dataKicker}</div>
      <h2 id="data-title">{t.dataTitle}</h2>
      <p className="section-intro">{t.dataIntro}</p>
      <div className="settings-menu" role="group" aria-label={t.data}>
        {SCOPE_ORDER.map((key, i) => {
          const n = snapshot.scopes[key];
          const pct = ((n / snapshot.n_graphs) * 100).toFixed(1);
          const nScenarios = SCOPE_INFO[key].scenarios.length;
          return (
            <button key={key} className={`tier-selector-card is-${key}`}
              onClick={() => setScope(key)} aria-pressed={scope === key} aria-controls="scenario-list">
              <div className="tier-card-top">
                <strong>{SCOPE_TEXT[key][lang].label}</strong>
                <em className="tier-scenario-pill">{nScenarios} {t.scenariosCountUnit}</em>
              </div>
              <div className="tier-card-metric">
                <b>{format(n)} <span>{ui.graphsUnit}</span></b>
                <small>{pct}% {t.tierShareLabel}</small>
              </div>
              <div className="tier-share-bar" aria-hidden="true">
                <i style={{ width: `${Math.max(4, (n / snapshot.n_graphs) * 100)}%` }} />
              </div>
              <span className="tier-card-note">{t.settingNotes[i]}</span>
            </button>
          );
        })}
      </div>
      <div id="scenario-list" className={`scenario-panorama is-${scope}`}>
        {ACADEMIC_GROUPS[scope].map(group => (
          <div key={group.key} className="scenario-group-block">
            <div className="scenario-group-head">
              <span className="scenario-group-code">{group.key}</span>
              <h3>{group[lang].name}</h3>
              <p>{group[lang].note}</p>
            </div>
            <div className="scenario-bento-grid">
              {group.codes.map(code => {
                const def = ACADEMIC_SCENARIOS[code][lang];
                const topo = SCENARIO_TOPOLOGY[code];
                const count = counts[code] || 0;
                const barPct = Math.max(4, Math.round((count / tierMax) * 100));
                return (
                  <article key={code} className="scenario-card">
                    <div className="scenario-card-head">
                      <span className="scenario-code-pill"><b>{code}</b></span>
                      <strong className="scenario-card-title">{scenarioName(code, lang)}</strong>
                      <span className="scenario-count">{format(count)}</span>
                    </div>
                    <div className="scenario-card-meta">
                      <span className="scenario-topo-tag">
                        <TopologyGlyph kind={topo.kind} />
                        {topo[lang]}
                      </span>
                      <span className="scenario-mini-bar" aria-hidden="true">
                        <i style={{ width: `${barPct}%` }} />
                      </span>
                    </div>
                    <p className="scenario-def">{def}</p>
                  </article>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <p className="project-note"><b>{t.note} · {date}</b> {t.scopeNote}</p>
    </section>
  );
}

function VerificationSection({ lang, onAudit }: Pick<Props, 'lang' | 'onAudit'>) {
  const t = projectText[lang];
  const [audit, setAudit] = useState<Pick<RectifyIndex, 'benchmarks_total' | 'union'>>(AUDIT_FALLBACK);

  useEffect(() => {
    let cancelled = false;
    getJson<RectifyIndex>('./rectify/index.json').then(data => {
      if (!cancelled) setAudit(data);
    }).catch(() => { /* Bundled fallback figures remain available offline. */ });
    return () => { cancelled = true; };
  }, []);

  const u = audit.union;
  const totalUnion = u.tasks || 1;
  const ratePct = ((u.tasks / u.scope) * 100).toFixed(2) + '%';
  const segments = [
    { key: 'split', cls: 'is-split', label: t.auditBarLabels[0], count: u.split_only },
    { key: 'both', cls: 'is-both', label: t.auditBarLabels[1], count: u.both },
    { key: 'harness', cls: 'is-harness', label: t.auditBarLabels[2], count: u.harness_only },
  ];
  const pillarIcons = [Split, Container] as const;

  return (
    <section id="verification" className="project-section" aria-labelledby="verify-title">
      <div className="project-kicker">{t.verifyKicker}</div>
      <h2 id="verify-title">{t.verifyTitle}</h2>
      <p className="verify-bridge">{t.verifyBridge}</p>
      <div className="verify-grid">
        <div className="audit-callout audit-showcase">
          <div className="audit-badge"><ShieldCheck size={15} /> SWE-Rectify</div>
          <h3>{t.auditCardTitle}</h3>
          <dl className="audit-kpi-grid">
            <div>
              <dt>{t.auditKpis[0]}</dt>
              <dd>{audit.benchmarks_total}</dd>
            </div>
            <div>
              <dt>{t.auditKpis[1]}</dt>
              <dd>{format(u.scope)}</dd>
            </div>
            <div className="is-flagged">
              <dt>{t.auditKpis[2]}</dt>
              <dd>{format(u.tasks)} <small>{ratePct}</small></dd>
            </div>
          </dl>
          <div className="audit-breakdown">
            <div className="audit-bar-track" aria-hidden="true">
              {segments.map(seg => (
                <i key={seg.key} className={seg.cls}
                  style={{ width: `${Math.max(3, (seg.count / totalUnion) * 100)}%` }} />
              ))}
            </div>
            <ul className="audit-legend">
              {segments.map(seg => (
                <li key={seg.key}>
                  <i className={seg.cls} aria-hidden="true" />
                  <span>{seg.label}</span>
                  <b>{format(seg.count)}</b>
                </li>
              ))}
            </ul>
          </div>
          <button className="project-primary audit-cta-btn" onClick={onAudit}>
            {t.auditLink} <ArrowUpRight size={17} />
          </button>
        </div>
        <div className="rectify-pillars">
          <div className="resources-side-head">{t.pillarsHeading}</div>
          {t.pillars.map((p, idx) => {
            const Icon = pillarIcons[idx];
            return (
              <article key={p.tag} className="rectify-pillar">
                <div className="rectify-pillar-top">
                  <span className="rectify-pillar-tag"><Icon size={14} /> {p.tag}</span>
                  <em>{p.count}</em>
                </div>
                <h3>{p.title}</h3>
                <p>{p.body}</p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function ProjectPage({ lang, onActive, onSection, onBrowse, onAudit }: Props) {
  const t = projectText[lang];
  const main = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = main.current!;
    const track = () => {
      if (!el.clientHeight) return;
      const y = el.getBoundingClientRect().top + Math.min(160, el.clientHeight * .25);
      const current = [...sections].reverse().find(section => document.getElementById(section)?.getBoundingClientRect().top! <= y);
      onActive(el.scrollHeight - el.scrollTop - el.clientHeight < 4 ? 'verification' : current || 'project');
    };
    const observer = new ResizeObserver(track);
    observer.observe(el);
    el.addEventListener('scroll', track, { passive: true });
    return () => { observer.disconnect(); el.removeEventListener('scroll', track); };
  }, [onActive]);

  return (
    <main id="project" className="project-page" data-testid="project-page" tabIndex={-1} ref={main}>
      <div className="project-width">
        <section className="project-hero" aria-labelledby="project-title">
          <div className="hero-copy">
            <h1 id="project-title">SWE-<em>Ark</em></h1>
            <p className="hero-subtitle">{t.title}</p>
            <p className="hero-intro">{t.intro}</p>
            <div className="hero-actions">
              <button className="project-primary" onClick={onBrowse ?? (() => onSection('data'))}>
                {onBrowse ? t.open : t.preview} <ArrowRight size={18} />
              </button>
            </div>
          </div>
          <div className="hero-art"><ArkIllustration /></div>
        </section>
        <dl className="project-stats" aria-label={t.note + ' ' + date}>
          {stats.map(([key, n, Icon]) => (
            <div key={key}>
              <dt><Icon size={17} /> {t[key]}</dt>
              <dd>{format(n)}</dd>
            </div>
          ))}
        </dl>
        <DataSection lang={lang} />
        <VerificationSection lang={lang} onAudit={onAudit} />
        <footer className="project-footer">
          <strong><img alt="" src="./favicon.svg" width="27" height="24" />SWE-Ark</strong>
          <span>{t.note} · {date}</span>
          <button onClick={() => onSection('project')}>{t.back} <ArrowUp size={15} /></button>
        </footer>
      </div>
    </main>
  );
}
